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

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CATALOG, buildGeometry, weltUv } from './catalog';
import { floraSpots, pathGeometry, pathMaterialKey, riverWaterGeometry } from './landscape';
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

  constructor(loader: ResourceLoader) {
    this.loader = loader;
    this.group.name = 'chunks';
    this.interiorLight.name = 'innenraum-licht';
    this.group.add(this.interiorLight);
  }

  build(map: GameMap, terrain: Terrain): void {
    this.dispose();
    // Zelle für Zelle bauen (v0.7.0, Speicher): Früher lagen erst ALLE
    // Geometrie-Klone der ganzen Welt gleichzeitig im RAM und danach
    // zusätzlich die gemergten Meshes – Spitzenverbrauch doppelt so hoch
    // wie nötig (Browser-Tab konnte beim Laden sterben). Jetzt: Objekte
    // und Flora nur als Referenzen je Zelle gruppieren, dann je Zelle
    // klonen -> mergen -> Klone freigeben. Spitzenverbrauch = fertige
    // Welt + eine Zelle.
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const zellKey = (x: number, z: number) =>
      `${Math.floor((x + map.size / 2) / CELL_SIZE)},${Math.floor((z + map.size / 2) / CELL_SIZE)}`;

    const objekteJeZelle = new Map<string, typeof map.objects>();
    for (const obj of map.objects) {
      const key = zellKey(obj.x, obj.z);
      const arr = objekteJeZelle.get(key) ?? [];
      arr.push(obj);
      objekteJeZelle.set(key, arr);
    }
    // Flora-Streuung (Gras/Büsche/Blumen/Farn/Schilf/Pilze) in dieselben
    // Zellen mergen – tausende Halme, aber keine Extra-Draw-Calls.
    const floraKinds: Record<string, string> = {
      gras: 'gras-bueschel', busch: 'busch', blumen: 'blumenwiese',
      farn: 'farn', schilf: 'schilf', pilze: 'pilze',
    };
    const spots = floraSpots(map, terrain, this.floraDichte);
    const floraJeZelle = new Map<string, typeof spots>();
    for (const spot of spots) {
      const key = zellKey(spot.x, spot.z);
      const arr = floraJeZelle.get(key) ?? [];
      arr.push(spot);
      floraJeZelle.set(key, arr);
    }

    const zellKeys = new Set([...objekteJeZelle.keys(), ...floraJeZelle.keys()]);
    for (const key of zellKeys) {
      const [cx, cz] = key.split(',').map(Number);
      const byMat = new Map<string, THREE.BufferGeometry[]>();
      const sammeln = (ziel: Map<string, THREE.BufferGeometry[]>,
        matKey: string, geo: THREE.BufferGeometry) => {
        const arr = ziel.get(matKey) ?? [];
        arr.push(geo);
        ziel.set(matKey, arr);
      };

      for (const obj of objekteJeZelle.get(key) ?? []) {
        const y = terrain.heightAt(obj.x, obj.z) + obj.y;
        e.set(0, obj.ry, 0); q.setFromEuler(e);
        v.set(obj.x, y, obj.z); sc.setScalar(obj.s);
        m.compose(v, q, sc);
        const innenByMat = new Map<string, THREE.BufferGeometry[]>();
        // Segment-Typen (Mauer/Zaun/…): weltbasierte UVs, damit benachbarte
        // Segmente optisch zu einem Stück verschmelzen (kein Muster-Neustart
        // an der Naht). Objekte bleiben einzeln in den Map-Daten.
        const verbindbar = CATALOG[obj.type]?.verbindbar !== undefined;
        for (const part of buildGeometry(obj.type)) {
          const clone = part.geometry.clone().applyMatrix4(m);
          if (verbindbar && part.materialKey !== 'plain'
            && part.materialKey !== 'emissive' && part.materialKey !== 'glas') {
            weltUv(clone, obj.ry);
          }
          sammeln(part.interior ? innenByMat : byMat, part.materialKey, clone);
        }
        if (innenByMat.size > 0) {
          const meshes: THREE.Mesh[] = [];
          for (const [matKey, geos] of innenByMat) {
            const merged = mergeGeometries(geos, false);
            for (const g of geos) g.dispose();
            if (!merged) throw new Error(`Merge fehlgeschlagen: Innenraum ${obj.id}, Material ${matKey}`);
            attributeAusduennen(merged, matKey);
            merged.computeBoundingSphere();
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
            lightPos = new THREE.Vector3(lx, ly, lz).applyMatrix4(m);
          }
          this.interiors.push({
            id: obj.id, center: new THREE.Vector3(obj.x, y, obj.z),
            meshes, lightPos, visible: false,
          });
        }
        this.objectCount++;
      }

      for (const spot of floraJeZelle.get(key) ?? []) {
        e.set(0, spot.ry, 0); q.setFromEuler(e);
        v.set(spot.x, spot.y - 0.04, spot.z); sc.setScalar(spot.scale);
        m.compose(v, q, sc);
        for (const part of buildGeometry(floraKinds[spot.kind])) {
          const clone = part.geometry.clone().applyMatrix4(m);
          // Farbvariation pro Büschel über Vertex-Colors
          const colAttr = clone.attributes.color as THREE.BufferAttribute;
          for (let i = 0; i < colAttr.count; i++) {
            colAttr.setXYZ(i, colAttr.getX(i) * spot.tint,
              colAttr.getY(i) * spot.tint, colAttr.getZ(i) * spot.tint);
          }
          sammeln(byMat, part.materialKey, clone);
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
      for (const [matKey, geos] of byMat) {
        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        geos.length = 0; // Klon-Arrays sofort freigeben (RAM-Spitze senken)
        if (!merged) throw new Error(`Merge fehlgeschlagen: Zelle ${key}, Material ${matKey}`);
        attributeAusduennen(merged, matKey);
        merged.computeBoundingSphere();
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
    }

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
    const halb = CELL_SIZE / 2;
    for (const cell of this.cells.values()) {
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
  } {
    let active = 0;
    for (const c of this.cells.values()) if (c.visible) active++;
    let visibleInteriors = 0;
    for (const i of this.interiors) if (i.visible) visibleInteriors++;
    return {
      cells: this.cells.size, activeCells: active,
      mergedMeshes: this.mergedMeshCount, objects: this.objectCount,
      interiors: this.interiors.length, visibleInteriors,
    };
  }

  /** Alle gemergten Geometrien wirklich freigeben (Map-Wechsel). */
  dispose(): void {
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
