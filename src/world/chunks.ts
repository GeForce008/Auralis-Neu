// Auralis Neu – Chunking: Welt in 96-m-Zellen, statische Objekte pro
// Zelle+Material zu EINER gemergten Geometrie (Vertex-Colors = Tint).
// Dadurch kostet die ganze Stadt nur wenige Dutzend Draw Calls statt
// hunderte Einzelobjekte. Zellen weiter als 240 m werden ausgeblendet (Nebel deckt den Übergang).
// Objekt-y ist ein Offset über dem Terrain (0 = steht auf dem Boden).
//
// Innenräume (v0.7.0): Möbel-Teile (interior=true im Katalog) werden pro
// Gebäude getrennt gemergt (nur 'planks' + 'plain' = max. 2 Draw Calls je
// Haus) und nur gezeichnet, wenn der Spieler nah/drin ist: Radius 34 m,
// höchstens die 4 nächsten Gebäude. So bleibt das Draw-Call-Budget (<150)
// auch in der Stadtmitte sicher. Ein einziges Punktlicht wandert zum
// nächsten Kamin/Kerzenlicht (kein Licht-Wildwuchs, keine Recompiles).
//
// Ladezeit (v1.1.3, gemessen): Der Chunk-Bau war ~94 % der CPU-Ladezeit
// (22,4 Mio. Vertices, davon 20,4 Mio. Flora aus ~396.000 kleinen
// Geometrie-Teilen). Zwei Hebel, ohne Qualitätsverlust:
// 1. Direkt-Merge: statt jeden Teil zu klonen, per Matrix zu transformieren
//    und danach per mergeGeometries erneut zu kopieren (3 Durchläufe +
//    hunderttausende Wegwerf-Objekte), werden die Teile in EINEM Durchlauf
//    transformiert in vorallokierte Arrays geschrieben. Ergebnis ist
//    vertexgleich (RotY + Uniform-Scale wie bisher, Tint/Welt-UV inklusive).
//    Passt ein Teil nicht ins Schema (kein Index, Zusatz-Attribute),
//    fällt die Materialgruppe auf den alten Klon+Merge-Weg zurück.
// 2. Priorität + Streaming: Zellen um den Ankunftspunkt (Sichtweite +
//    Reserve) werden synchron gebaut, der Rest in kleinen Zeitscheiben
//    danach, immer die nächste Zelle zum Spieler zuerst. Die Welt ist
//    dadurch spielbereit, lange bevor die fernste Zelle gemergt ist –
//    Sichtweite/Flora-Dichte bleiben unverändert, nichts wird gekürzt.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CATALOG, buildGeometry, istPbrTyp, weltUv } from './catalog';
import { floraSpots, pathGeometry, pathMaterialKey, riverWaterGeometry, type FloraSpot } from './landscape';
import type { GameMap } from './mapformat';
import type { Terrain } from './terrain';
import type { ResourceLoader } from './loader';

/**
 * Unnötige Attribute aus gemergter Geometrie entfernen (RAM/VRAM):
 * Materialien ohne Textur (plain/emissive/glas) brauchen keine UVs –
 * das sind 8 Byte pro Vertex weniger bei Millionen Vertices.
 * 'flora' behält UVs (Wind-Shader nutzt uv.y als Halmhöhe).
 */
function attributeAusduennen(geo: THREE.BufferGeometry, matKey: string): void {
  if (matKey === 'plain' || matKey === 'emissive' || matKey === 'glas') {
    geo.deleteAttribute('uv');
  }
}

const OHNE_UV = new Set(['plain', 'emissive', 'glas']);

/** Ein zu mergendes Geometrie-Teil mit seiner Welt-Transformation
 *  (nur RotY + Uniform-Scale, wie Objekte/Flora in der Welt stehen). */
interface MergeEintrag {
  geo: THREE.BufferGeometry;
  x: number; y: number; z: number;
  ry: number; cos: number; sin: number; s: number;
  /** Farb-Tint (Flora), 1 = unverändert. */
  tint: number;
  /** Weltbasierte UVs (verbindbare Segment-Typen, siehe catalog.weltUv). */
  weltUv: boolean;
}

/**
 * Direkt-Merge in einem Durchlauf. Gibt null zurück, wenn ein Teil nicht
 * ins Standardschema passt (position/normal/uv/color + Index) – dann
 * übernimmt der alte Weg, damit nie Daten verloren gehen.
 */
function direktMergen(eintraege: MergeEintrag[], matKey: string): THREE.BufferGeometry | null {
  const uvBraucht = !OHNE_UV.has(matKey);
  let vertsGesamt = 0, indexGesamt = 0;
  for (const e of eintraege) {
    const g = e.geo;
    if (!g.index) return null;
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') return null;
    }
    const pos = g.attributes.position, nor = g.attributes.normal;
    const col = g.attributes.color, uv = g.attributes.uv;
    if (!pos || !nor || !col || (uvBraucht && !uv)) return null;
    if (pos.itemSize !== 3 || nor.itemSize !== 3 || col.itemSize !== 3
      || (uv && uv.itemSize !== 2)) return null;
    if (!(pos.array instanceof Float32Array) || !(nor.array instanceof Float32Array)
      || !(col.array instanceof Float32Array)
      || (uvBraucht && !(uv!.array instanceof Float32Array))) return null;
    vertsGesamt += pos.count;
    indexGesamt += g.index.count;
  }

  const posOut = new Float32Array(vertsGesamt * 3);
  const norOut = new Float32Array(vertsGesamt * 3);
  const colOut = new Float32Array(vertsGesamt * 3);
  const uvOut = uvBraucht ? new Float32Array(vertsGesamt * 2) : null;
  const idxOut = new Uint32Array(indexGesamt);
  let vOff = 0, iOff = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const e of eintraege) {
    const g = e.geo;
    const sp = g.attributes.position.array as Float32Array;
    const sn = g.attributes.normal.array as Float32Array;
    const scol = g.attributes.color.array as Float32Array;
    const suv = uvBraucht ? (g.attributes.uv.array as Float32Array) : null;
    const count = g.attributes.position.count;
    const { cos, sin, s, x: ox, y: oy, z: oz, tint } = e;
    for (let i = 0; i < count; i++) {
      const j = i * 3, o = (vOff + i) * 3;
      const lx = sp[j], ly = sp[j + 1], lz = sp[j + 2];
      // RotY wie THREE.Matrix4.makeRotationY: x' = cos·x + sin·z,
      // z' = −sin·x + cos·z (vertexgleich zum alten applyMatrix4-Weg).
      const wx = ox + (lx * cos + lz * sin) * s;
      const wy = oy + ly * s;
      const wz = oz + (-lx * sin + lz * cos) * s;
      posOut[o] = wx; posOut[o + 1] = wy; posOut[o + 2] = wz;
      if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
      if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
      const nx = sn[j], nz = sn[j + 2];
      norOut[o] = nx * cos + nz * sin;
      norOut[o + 1] = sn[j + 1];
      norOut[o + 2] = -nx * sin + nz * cos;
      colOut[o] = scol[j] * tint;
      colOut[o + 1] = scol[j + 1] * tint;
      colOut[o + 2] = scol[j + 2] * tint;
      if (uvOut && suv) {
        const uo = (vOff + i) * 2;
        if (e.weltUv) {
          // Wie catalog.weltUv auf der Weltposition (Achsen aus ry).
          uvOut[uo] = (wx * cos - wz * sin) / 2.4;
          uvOut[uo + 1] = Math.abs(sn[j + 1]) > 0.5
            ? (wx * sin + wz * cos) / 2.4 : wy / 2.4;
        } else {
          uvOut[uo] = suv[i * 2];
          uvOut[uo + 1] = suv[i * 2 + 1];
        }
      }
    }
    const sIdx = g.index!.array;
    for (let k = 0; k < sIdx.length; k++) idxOut[iOff + k] = sIdx[k] + vOff;
    vOff += count;
    iOff += sIdx.length;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norOut, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colOut, 3));
  if (uvOut) geo.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
  geo.setIndex(new THREE.BufferAttribute(idxOut, 1));
  // Bounding-Sphere aus der mitgeführten Box (Radius etwas großzügig =
  // Culling zeichnet im Zweifel eine Zelle mehr, nie eine zu wenig).
  // Spart einen zweiten Durchlauf über alle Vertices.
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
  const radius = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius);
  return geo;
}

/** Alter Weg (Klon + Matrix + mergeGeometries) als Fallback. */
function klassischMergen(eintraege: MergeEintrag[]): THREE.BufferGeometry | null {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(),
    eul = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const geos: THREE.BufferGeometry[] = [];
  for (const e of eintraege) {
    eul.set(0, e.ry, 0); q.setFromEuler(eul);
    v.set(e.x, e.y, e.z); sc.setScalar(e.s);
    m.compose(v, q, sc);
    const clone = e.geo.clone().applyMatrix4(m);
    if (e.weltUv) weltUv(clone, e.ry);
    if (e.tint !== 1) {
      const col = clone.attributes.color as THREE.BufferAttribute;
      const arr = col.array as Float32Array;
      for (let i = 0; i < arr.length; i++) arr[i] *= e.tint;
    }
    geos.push(clone);
  }
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (merged) merged.computeBoundingSphere();
  return merged;
}

function eintraegeMergen(
  eintraege: MergeEintrag[], matKey: string, kontext: string,
): THREE.BufferGeometry {
  const merged = direktMergen(eintraege, matKey) ?? klassischMergen(eintraege);
  if (!merged) throw new Error(`Merge fehlgeschlagen: ${kontext}, Material ${matKey}`);
  attributeAusduennen(merged, matKey);
  return merged;
}

export const CELL_SIZE = 192;
export const VIEW_DISTANCE = 285;
/** Innenräume nur in diesem Radius um den Spieler zeichnen. */
export const INTERIOR_DISTANCE = 44;
/** Höchstens so viele Innenräume gleichzeitig (Draw-Call-Budget). */
export const INTERIOR_MAX = 6;

interface Cell {
  key: string;
  center: THREE.Vector3;
  meshes: THREE.Mesh[];
  visible: boolean;
}

interface Interior {
  id: string;
  center: THREE.Vector3;
  meshes: THREE.Mesh[];
  /** Weltposition der Lichtquelle (Kamin/Kerzen), falls vorhanden. */
  lightPos: THREE.Vector3 | null;
  visible: boolean;
}

/** Eine noch zu bauende Zelle (Streaming-Warteschlange). */
interface ZellAuftrag {
  key: string;
  cx: number; cz: number;
  objekte: GameMap['objects'];
  spots: FloraSpot[];
}

export interface ChunkBuildOpts {
  /** Ankunftspunkt: Zellen darum zuerst bauen (Standard: Map-Spawn). */
  x?: number;
  z?: number;
  /** Zellen jenseits der Sichtweite + Reserve erst nach dem Start
   *  in Zeitscheiben streamen statt alles synchron zu bauen. */
  streamen?: boolean;
  /** Wird gerufen, wenn auch die letzte gestreamte Zelle steht. */
  onFertig?: () => void;
}

export class ChunkManager {
  group = new THREE.Group();
  private cells = new Map<string, Cell>();
  private interiors: Interior[] = [];
  /** Ein Punktlicht für den nächsten Innenraum (Kamin/Kerzen). */
  private interiorLight = new THREE.PointLight(0xffa64d, 0, 17, 1.8);
  private loader: ResourceLoader;
  objectCount = 0;
  mergedMeshCount = 0;
  floraCount = 0;
  /** Sichtweite in Metern (Einstellungen, Standard VIEW_DISTANCE). */
  viewDistance = VIEW_DISTANCE;
  /** Flora-Anzeige-Dichte (Einstellungen, 1 = Standard). */
  floraDichte = 1.35;
  /** Schattenwurf nur bis hierher (folgt der Schattenreichweite). */
  schattenWeite = 103;
  private extraMeshes: THREE.Mesh[] = [];
  // Streaming-Zustand: Generation entwertet geplante Scheiben bei
  // Map-Wechsel/Rebuild, damit nie Zellen einer alten Welt auftauchen.
  private generation = 0;
  private warteschlange: ZellAuftrag[] = [];
  private streamKontext: { map: GameMap; terrain: Terrain } | null = null;
  private onFertig: (() => void) | null = null;
  private fertigWarter: (() => void)[] = [];
  private zellenGesamt = 0;
  private letzteSpielerPos: THREE.Vector3 | null = null;

  constructor(loader: ResourceLoader) {
    this.loader = loader;
    this.group.name = 'chunks';
    this.interiorLight.name = 'innenraum-licht';
    this.group.add(this.interiorLight);
  }

  /** Zellen, die noch gestreamt werden (0 = Welt komplett). */
  get ausstehend(): number { return this.warteschlange.length; }

  /** Löst auf, sobald alle Zellen gebaut sind (Benchmark wartet darauf,
   *  damit er keine halb gestreamte Welt misst). */
  wennFertig(): Promise<void> {
    if (this.warteschlange.length === 0) return Promise.resolve();
    return new Promise((resolve) => this.fertigWarter.push(resolve));
  }

  private fertigMelden(): void {
    const warter = this.fertigWarter;
    this.fertigWarter = [];
    for (const resolve of warter) resolve();
  }

  build(map: GameMap, terrain: Terrain, opts: ChunkBuildOpts = {}): void {
    this.dispose();
    const gen = this.generation;
    // Zelle für Zelle bauen (v0.7.0, Speicher): Früher lagen erst ALLE
    // Geometrie-Klone der ganzen Welt gleichzeitig im RAM und danach
    // zusätzlich die gemergten Meshes – Spitzenverbrauch doppelt so hoch
    // wie nötig (Browser-Tab konnte beim Laden sterben). Jetzt: Objekte
    // und Flora nur als Referenzen je Zelle gruppieren, dann je Zelle
    // mergen. Spitzenverbrauch = fertige Welt + eine Zelle.
    const zellKey = (x: number, z: number) =>
      `${Math.floor((x + map.size / 2) / CELL_SIZE)},${Math.floor((z + map.size / 2) / CELL_SIZE)}`;

    const objekteJeZelle = new Map<string, GameMap['objects']>();
    for (const obj of map.objects) {
      const key = zellKey(obj.x, obj.z);
      const arr = objekteJeZelle.get(key) ?? [];
      arr.push(obj);
      objekteJeZelle.set(key, arr);
    }
    // Flora-Streuung (Gras/Büsche/Blumen/Farn/Schilf/Pilze) in dieselben
    // Zellen mergen – tausende Halme, aber keine Extra-Draw-Calls.
    const spots = floraSpots(map, terrain, this.floraDichte);
    const floraJeZelle = new Map<string, FloraSpot[]>();
    for (const spot of spots) {
      const key = zellKey(spot.x, spot.z);
      const arr = floraJeZelle.get(key) ?? [];
      arr.push(spot);
      floraJeZelle.set(key, arr);
    }

    // Aufträge nach Abstand der Zellfläche zum Ankunftspunkt sortieren:
    // was der Spieler zuerst sieht, steht zuerst.
    const px = opts.x ?? map.spawn.x, pz = opts.z ?? map.spawn.z;
    const auftraege: (ZellAuftrag & { dist: number })[] = [];
    for (const key of new Set([...objekteJeZelle.keys(), ...floraJeZelle.keys()])) {
      const [cx, cz] = key.split(',').map(Number);
      const centerX = -map.size / 2 + (cx + 0.5) * CELL_SIZE;
      const centerZ = -map.size / 2 + (cz + 0.5) * CELL_SIZE;
      const dx = Math.max(Math.abs(px - centerX) - CELL_SIZE / 2, 0);
      const dz = Math.max(Math.abs(pz - centerZ) - CELL_SIZE / 2, 0);
      auftraege.push({
        key, cx, cz,
        objekte: objekteJeZelle.get(key) ?? [],
        spots: floraJeZelle.get(key) ?? [],
        dist: Math.hypot(dx, dz),
      });
    }
    auftraege.sort((a, b) => a.dist - b.dist);
    this.zellenGesamt = auftraege.length;

    // Wege/Flüsse sind weltweite Meshes (nicht zellbar) und am Spawn
    // sofort sichtbar: synchron bauen, bevor gestreamt wird.
    this.wegeUndFluesseBauen(map, terrain);

    // Priorität: alles in Sichtweite + Reserve (Bewegung/Kamera) steht
    // vor dem Spielstart, der Rest streamt danach in Zeitscheiben.
    const grenze = opts.streamen ? this.viewDistance + 72 : Infinity;
    const rest: ZellAuftrag[] = [];
    for (const auftrag of auftraege) {
      if (auftrag.dist <= grenze) this.baueZelle(auftrag, map, terrain);
      else rest.push(auftrag);
    }
    this.warteschlange = rest;
    this.streamKontext = rest.length ? { map, terrain } : null;
    this.onFertig = opts.onFertig ?? null;
    if (rest.length > 0) {
      setTimeout(() => this.streamScheibe(gen), 0);
    } else if (this.onFertig) {
      const cb = this.onFertig;
      this.onFertig = null;
      cb();
    }
  }

  /** Eine Streaming-Scheibe: nächste Zellen zum Spieler, ~8 ms Budget
   *  (mindestens eine Zelle, damit es auch bei dichten Zellen vorangeht). */
  private streamScheibe(gen: number): void {
    if (gen !== this.generation || !this.streamKontext) return;
    const { map, terrain } = this.streamKontext;
    const start = performance.now();
    // Repriorisieren: Teleport/Laufen ändert, was als Nächstes sichtbar wird.
    const p = this.letzteSpielerPos;
    if (p) {
      const distZu = (a: ZellAuftrag) => {
        const centerX = -map.size / 2 + (a.cx + 0.5) * CELL_SIZE;
        const centerZ = -map.size / 2 + (a.cz + 0.5) * CELL_SIZE;
        const dx = Math.max(Math.abs(p.x - centerX) - CELL_SIZE / 2, 0);
        const dz = Math.max(Math.abs(p.z - centerZ) - CELL_SIZE / 2, 0);
        return Math.hypot(dx, dz);
      };
      this.warteschlange.sort((a, b) => distZu(a) - distZu(b));
    }
    do {
      const auftrag = this.warteschlange.shift()!;
      try {
        this.baueZelle(auftrag, map, terrain);
      } catch (err) {
        // Eine kaputte Zelle darf nicht die ganze Welt blockieren.
        console.error(`[Auralis] Chunk-Zelle ${auftrag.key} fehlgeschlagen:`, err);
      }
    } while (this.warteschlange.length > 0 && performance.now() - start < 8);
    if (gen !== this.generation) return;
    if (this.warteschlange.length > 0) {
      setTimeout(() => this.streamScheibe(gen), 0);
    } else {
      this.streamKontext = null;
      const cb = this.onFertig;
      this.onFertig = null;
      this.fertigMelden();
      cb?.();
    }
  }

  private baueZelle(auftrag: ZellAuftrag, map: GameMap, terrain: Terrain): void {
    const { key, cx, cz } = auftrag;
    const byMat = new Map<string, MergeEintrag[]>();
    const sammeln = (ziel: Map<string, MergeEintrag[]>,
      matKey: string, eintrag: MergeEintrag) => {
      const arr = ziel.get(matKey) ?? [];
      arr.push(eintrag);
      ziel.set(matKey, arr);
    };

    for (const obj of auftrag.objekte) {
      // PBR-Objekte (v1.7.1) rendert pbr-modelle.ts als glTF; die
      // Katalog-Geometrie ist nur die Editor-Vorschau – kein Doppelbild.
      if (istPbrTyp(obj.type)) { this.objectCount++; continue; }
      const y = terrain.heightAt(obj.x, obj.z) + obj.y;
      const cos = Math.cos(obj.ry), sin = Math.sin(obj.ry);
      const innenByMat = new Map<string, MergeEintrag[]>();
      // Segment-Typen (Mauer/Zaun/…): weltbasierte UVs, damit benachbarte
      // Segmente optisch zu einem Stück verschmelzen (kein Muster-Neustart
      // an der Naht). Objekte bleiben einzeln in den Map-Daten.
      const verbindbar = CATALOG[obj.type]?.verbindbar !== undefined;
      for (const part of buildGeometry(obj.type)) {
        sammeln(part.interior ? innenByMat : byMat, part.materialKey, {
          geo: part.geometry, x: obj.x, y, z: obj.z, ry: obj.ry, cos, sin,
          s: obj.s, tint: 1,
          weltUv: verbindbar && !OHNE_UV.has(part.materialKey),
        });
      }
      if (innenByMat.size > 0) {
        const meshes: THREE.Mesh[] = [];
        for (const [matKey, eintraege] of innenByMat) {
          const merged = eintraegeMergen(eintraege, matKey, `Innenraum ${obj.id}`);
          const mesh = new THREE.Mesh(merged, this.loader.material(matKey));
          mesh.castShadow = false; // Möbel-Schatten sparen den Schatten-Pass
          mesh.receiveShadow = true;
          mesh.visible = false;    // Gating schaltet nah/drin ein
          mesh.name = `innen-${obj.id}-${matKey}`;
          meshes.push(mesh);
          this.group.add(mesh);
          this.mergedMeshCount++;
        }
        innenByMat.clear();
        const entry = CATALOG[obj.type];
        let lightPos: THREE.Vector3 | null = null;
        if (entry?.interiorLight) {
          const [lx, ly, lz] = entry.interiorLight;
          lightPos = new THREE.Vector3(
            obj.x + (lx * cos + lz * sin) * obj.s,
            y + ly * obj.s,
            obj.z + (-lx * sin + lz * cos) * obj.s);
        }
        this.interiors.push({
          id: obj.id, center: new THREE.Vector3(obj.x, y, obj.z),
          meshes, lightPos, visible: false,
        });
      }
      this.objectCount++;
    }

    const floraKinds: Record<string, string> = {
      gras: 'gras-bueschel', busch: 'busch', blumen: 'blumenwiese',
      farn: 'farn', schilf: 'schilf', pilze: 'pilze',
    };
    for (const spot of auftrag.spots) {
      const cos = Math.cos(spot.ry), sin = Math.sin(spot.ry);
      for (const part of buildGeometry(floraKinds[spot.kind])) {
        sammeln(byMat, part.materialKey, {
          geo: part.geometry, x: spot.x, y: spot.y - 0.04, z: spot.z,
          ry: spot.ry, cos, sin, s: spot.scale, tint: spot.tint, weltUv: false,
        });
      }
      this.floraCount++;
    }

    const cell: Cell = {
      key,
      center: new THREE.Vector3(
        -map.size / 2 + (cx + 0.5) * CELL_SIZE, 0,
        -map.size / 2 + (cz + 0.5) * CELL_SIZE),
      meshes: [], visible: true,
    };
    for (const [matKey, eintraege] of byMat) {
      const merged = eintraegeMergen(eintraege, matKey, `Zelle ${key}`);
      const mesh = new THREE.Mesh(merged, this.loader.material(matKey));
      // Kein Schattenwurf für Glas (Licht fällt durchs Fenster),
      // Leuchtendes, Flora und bodennahe Materialien (Gras/Erde/Sand/
      // Pflaster werfen praktisch keinen sichtbaren Schatten, kosten
      // aber je einen Schatten-Pass-Draw-Call pro Zelle).
      mesh.castShadow = !['emissive', 'flora', 'glas', 'grass', 'dirt', 'sand', 'cobble']
        .includes(matKey);
      mesh.userData.schatten = mesh.castShadow;
      mesh.receiveShadow = matKey !== 'glas';
      if (matKey === 'glas') mesh.renderOrder = 3; // nach Wasser (2)
      mesh.name = `chunk-${key}-${matKey}`;
      cell.meshes.push(mesh);
      this.group.add(mesh);
      this.mergedMeshCount++;
    }
    byMat.clear();
    this.cells.set(key, cell);
    // Gestreamte Zelle gleich korrekt ein-/ausblenden (nicht erst beim
    // nächsten Sichtbarkeits-Takt 0,3 s später).
    if (this.letzteSpielerPos) this.zellSichtbarkeit(cell, this.letzteSpielerPos);
  }

  private wegeUndFluesseBauen(map: GameMap, terrain: Terrain): void {
    // Wege: Bänder auf dem Terrain (Pflaster/Dirt/Sand), pro Material
    // zu EINEM Mesh gemergt (4 Wege = max. 3 Draw Calls statt 4+).
    const wegeByMat = new Map<string, THREE.BufferGeometry[]>();
    for (const path of map.paths ?? []) {
      const key = pathMaterialKey(path);
      const arr = wegeByMat.get(key) ?? [];
      arr.push(pathGeometry(path, terrain));
      wegeByMat.set(key, arr);
    }
    for (const [key, geos] of wegeByMat) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!merged) throw new Error(`Merge fehlgeschlagen: Wege ${key}`);
      if (geos.length > 1) for (const g of geos) g.dispose();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, this.loader.pathMaterial(key));
      mesh.receiveShadow = true;
      mesh.name = `wege-${key}`;
      mesh.renderOrder = 1;
      this.group.add(mesh);
      this.extraMeshes.push(mesh);
      this.mergedMeshCount++;
    }
    // Flüsse: animierte Wasserfläche (Shader, Zeit via loader.timeUniform),
    // alle Flüsse in EIN Mesh gemergt (1 Draw Call).
    const flussGeos = (map.rivers ?? []).map((river) => riverWaterGeometry(river, terrain));
    if (flussGeos.length > 0) {
      const merged = flussGeos.length === 1 ? flussGeos[0] : mergeGeometries(flussGeos, false);
      if (!merged) throw new Error('Merge fehlgeschlagen: Flüsse');
      if (flussGeos.length > 1) for (const g of flussGeos) g.dispose();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, this.loader.material('wasser'));
      mesh.name = 'fluesse';
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.extraMeshes.push(mesh);
      this.mergedMeshCount++;
    }
  }

  /** Sichtbarkeit + Schatten einer Zelle nach Abstand zum Spieler. */
  private zellSichtbarkeit(cell: Cell, playerPos: THREE.Vector3): void {
    const halb = CELL_SIZE / 2;
    const dx = Math.max(Math.abs(playerPos.x - cell.center.x) - halb, 0);
    const dz = Math.max(Math.abs(playerPos.z - cell.center.z) - halb, 0);
    const d = Math.hypot(dx, dz); // 0 = Spieler steht in der Zelle
    const vis = d <= this.viewDistance;
    if (vis !== cell.visible) {
      cell.visible = vis;
      for (const mesh of cell.meshes) mesh.visible = vis;
    }
    const schatten = vis && d <= this.schattenWeite; // Schattenkamera ±46 m, Diagonale ~65 m
    for (const mesh of cell.meshes) {
      const soll = schatten && mesh.userData.schatten === true;
      if (mesh.castShadow !== soll) mesh.castShadow = soll;
    }
  }

  /**
   * Sichtbarkeit nach exaktem Abstand zur Zellfläche (Rechteck statt
   * Kreis-Näherung über die Zellmitte): Eckzellen, deren nächste Kante
   * schon jenseits der Sichtweite liegt, werden nicht mehr gezeichnet.
   * Schatten nur, wenn die Zelle die Schattenkamera (±46 m um den
   * Spieler, Diagonale ~65 m + Sonnenwinkel-Reserve) erreichen kann –
   * das spart den Schatten-Pass für die meisten sichtbaren Zellen,
   * ohne dass ein sichtbarer Schatten fehlt.
   */
  updateVisibility(playerPos: THREE.Vector3): void {
    if (!this.letzteSpielerPos) this.letzteSpielerPos = new THREE.Vector3();
    this.letzteSpielerPos.copy(playerPos);
    for (const cell of this.cells.values()) {
      this.zellSichtbarkeit(cell, playerPos);
    }
    this.updateInteriors(playerPos);
  }

  /**
   * Innenraum-Gating: nur die nächsten INTERIOR_MAX Gebäude im Radius
   * INTERIOR_DISTANCE zeigen ihre Möbel. Das eine Punktlicht sitzt am
   * nächsten Kamin/Kerzenlicht und erlischt, wenn keins in der Nähe ist.
   */
  private updateInteriors(playerPos: THREE.Vector3): void {
    if (this.interiors.length === 0) {
      this.interiorLight.intensity = 0;
      return;
    }
    const sortiert = this.interiors
      .map((innen) => ({
        innen,
        d: Math.hypot(playerPos.x - innen.center.x, playerPos.z - innen.center.z),
      }))
      .sort((a, b) => a.d - b.d);
    sortiert.forEach(({ innen, d }, rang) => {
      const vis = d <= INTERIOR_DISTANCE && rang < INTERIOR_MAX;
      if (vis !== innen.visible) {
        innen.visible = vis;
        for (const mesh of innen.meshes) mesh.visible = vis;
      }
    });
    let best: { pos: THREE.Vector3; d: number } | null = null;
    for (const { innen } of sortiert.slice(0, INTERIOR_MAX)) {
      if (!innen.lightPos || !innen.visible) continue;
      const d = Math.hypot(playerPos.x - innen.lightPos.x, playerPos.z - innen.lightPos.z);
      if (d <= 30 && (!best || d < best.d)) best = { pos: innen.lightPos, d };
    }
    if (best) {
      this.interiorLight.position.copy(best.pos);
      // Drinnen voll, draußen vor Fenster/Tür sanft abfallend
      this.interiorLight.intensity = 30 * Math.min(1, Math.max(0.25, 1.15 - best.d / 26));
    } else {
      this.interiorLight.intensity = 0;
    }
  }

  stats(): {
    cells: number; activeCells: number; mergedMeshes: number; objects: number;
    interiors: number; visibleInteriors: number;
    ausstehend: number; zellenGesamt: number;
  } {
    let active = 0;
    for (const c of this.cells.values()) if (c.visible) active++;
    let visibleInteriors = 0;
    for (const i of this.interiors) if (i.visible) visibleInteriors++;
    return {
      cells: this.cells.size, activeCells: active,
      mergedMeshes: this.mergedMeshCount, objects: this.objectCount,
      interiors: this.interiors.length, visibleInteriors,
      ausstehend: this.warteschlange.length, zellenGesamt: this.zellenGesamt,
    };
  }

  /** Alle gemergten Geometrien wirklich freigeben (Map-Wechsel).
   *  Bricht auch laufendes Streaming ab (Generation++). */
  dispose(): void {
    this.generation++;
    this.warteschlange = [];
    this.streamKontext = null;
    this.onFertig = null;
    this.zellenGesamt = 0;
    this.fertigMelden();
    let n = 0;
    for (const cell of this.cells.values()) {
      for (const mesh of cell.meshes) {
        mesh.geometry.dispose();
        this.group.remove(mesh);
        n++;
      }
    }
    for (const innen of this.interiors) {
      for (const mesh of innen.meshes) {
        mesh.geometry.dispose();
        this.group.remove(mesh);
        n++;
      }
    }
    this.interiors = [];
    this.interiorLight.intensity = 0;
    for (const mesh of this.extraMeshes) {
      mesh.geometry.dispose();
      this.group.remove(mesh);
      n++;
    }
    this.extraMeshes = [];
    if (n > 0) this.loader.noteGeometryDisposed(n);
    this.cells.clear();
    this.objectCount = 0;
    this.mergedMeshCount = 0;
    this.floraCount = 0;
  }
}
