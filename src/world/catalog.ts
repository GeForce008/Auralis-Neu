// Auralis Neu – Objekt-Katalog.
// Jeder Typ baut EINMAL eine prozedurale Geometrie aus Primitiven (Box/Zylinder/
// Kegel/Kugel/Prisma), aufgeteilt nach Material-Slot. Die Chunks klonen diese
// Teile, transformieren sie und mergen sie pro Zelle+Material zu einem Mesh.
// Farb-Tints stehen als Vertex-Colors in der Geometrie, damit ein Material
// (Textur-Set) viele Farbvarianten abdeckt, ohne neue Draw Calls zu kosten.
//
// Material-Keys: Name eines Textur-Sets (siehe TEXTURE_SETS) oder die
// Spezial-Materialien 'plain' (nur Vertex-Farbe), 'emissive' (Laternen/Feuer)
// und 'glas' (durchsichtiges Fensterglas, nachts warm leuchtend, loader.ts).
// v1.1.1: Lava (in 'emissive') und Spinnennetz-Fäden (in 'glas') tragen
// eindeutige Tint-Marker (LAVA_TINT/NETZ_TINT unten), an denen der Loader
// seine prozeduralen Shader erkennt. So bleiben Draw Calls, Schatten-
// Ausschluss (chunks.ts) und Editor-Vorschau exakt wie bisher – kein
// zusätzliches Material, keine neue Texturdatei.
// v1.2.0 Grafik-Überarbeitung: Farb-Tints gedeckt/verwittert statt
// Bonbon (Dächer Ton/Schiefer/Stroh grau-braun, Putz Greige, Holz
// dunkler, Laub tiefes Oliv/Tannengrün, Marktstände Leinen statt
// Zirkus-Streifen). Geometrie, Kollision und Draw Calls unverändert.
// Frontseite jedes Gebäudes ist lokal +Z (Tür/Fenster dort), Boden ist y=0.
//
// Begehbare Gebäude (v0.7.0): Wände sind Segmente mit echten Tür- und
// Fensteröffnungen (schale()/ringWand()), die Tür steht offen, dahinter liegt
// ein eingerichteter Innenraum. Möbel-Teile tragen interior=true und werden
// von den Chunks nur in der Nähe gezeichnet (Distanz-Gating, chunks.ts).
// Kollision kommt aus ColliderSpecs (Wand-Segmente mit Türlücke + Möbel),
// die build() in p.colliders sammelt; collidersForType() liefert sie an
// collision.ts. Kein Voll-Kreis mehr ums Haus, keine Phantom-Kollisionen.

import * as THREE from 'three';
import { HOLZBRUECKE, STEINBRUECKE, brueckenDeckSlope, brueckenDeckY } from './bruecke';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const TEXTURE_SETS = [
  'grass', 'dirt', 'cobble', 'stone', 'brick', 'plaster', 'planks', 'roof',
  'sand', 'moss', 'thatch', 'felsboden',
] as const;
export type TextureSet = (typeof TEXTURE_SETS)[number];

export interface CatalogPart {
  geometry: THREE.BufferGeometry;
  materialKey: string;
  /** Innenraum-Möbel: Chunks zeichnen das nur in der Nähe (Gating). */
  interior?: boolean;
}

/** Kollisions-Körper in Objekt-lokalen Koordinaten (Meter, ry = Drehung um Y).
 *  Entweder Box (w×d) oder Kreis (r). Wird von collision.ts in die Welt
 *  transformiert (Position + ry + Skalierung des Map-Objekts). */
export interface ColliderSpec {
  x: number; z: number;
  w?: number; d?: number; r?: number; ry?: number;
  /** Optionale Höhen-Spanne lokal (v1.1.6, Brücken): Kollision wirkt nur,
   *  wenn die Füße des Spielers/NPCs in [y0-0,55, y1] liegen – Geländer
   *  hält einen auf dem Deck, darunter kommt man durch. Ohne y0/y1 wie
   *  bisher immer (Wände, Möbel). */
  y0?: number; y1?: number;
}

/** Innenraum-Grundriss lokal (für „Spieler ist drinnen“-Erkennung, Kamera). */
export interface RaumSpec {
  cx?: number; cz?: number;
  w?: number; d?: number; r?: number;
}

export interface CatalogEntry {
  /** Deutscher Anzeigename (Editor/UI). */
  name: string;
  category: 'Gebäude' | 'Natur' | 'Deko' | 'Befestigung' | 'Hafen' | 'Ruinen' | 'PBR-Modelle';
  /** Kollisionsradius in Metern (0 = keine Kollision, z. B. Tor-Durchgang).
   *  Gilt nur, wenn der Typ keine ColliderSpecs liefert (siehe colliders). */
  footprint: number;
  /** Ungefähre Gesamthöhe in Metern. */
  height: number;
  /** Gebäude ist betretbar (offene Tür, eingerichteter Innenraum). */
  enterable?: boolean;
  /** Grundriss des Innenraums (nur bei enterable). */
  raum?: RaumSpec;
  /** Lokale Position der Innen-Lichtquelle (Kamin/Kerzen), falls vorhanden. */
  interiorLight?: [number, number, number];
  /** Segment-Typ (Mauer/Zaun/Ruinenmauer/Busch): Länge entlang lokal X in
   *  Metern. Benachbarte Segmente verschmelzen optisch zu einem Stück:
   *  weltbasierte UVs (kein Muster-Neustart an der Naht), Geometrie füllt
   *  die Segmentlänge exakt (+2 cm Überlappung, Endkappen innen versteckt),
   *  Editor rastet neue Segmente an Enden gleicher Typen ein. Die Objekte
   *  bleiben einzelne Datenobjekte (auswählbar/verschiebbar). */
  verbindbar?: number;
  /** Von build() gefüllt (Wand-Segmente + Möbel). Nicht von Hand pflegen:
   *  schale()/ringWand()/Möbel-Helfer tragen hier ein, ende() übernimmt. */
  colliders?: ColliderSpec[];
  build: () => CatalogPart[];
}

// ---------- Geometrie-Helfer ----------

function tint(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function scaleUv(geo: THREE.BufferGeometry, su: number, sv: number): THREE.BufferGeometry {
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}

interface PartOpts { ry?: number; rx?: number; rz?: number; innen?: boolean }

class Parts {
  list: CatalogPart[] = [];
  /** Kollisions-Körper, die die Bau-Helfer einsammeln (lokale Koordinaten). */
  colliders: ColliderSpec[] = [];
  add(geo: THREE.BufferGeometry, materialKey: string, hex: number,
      x = 0, y = 0, z = 0, o: PartOpts = {}): this {
    // mergeGeometries braucht einheitlich indizierte Geometrien
    // (Prisma/Ikosaeder kommen ohne Index)
    if (!geo.index) {
      geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
    }
    if (o.rx) geo.rotateX(o.rx);
    if (o.rz) geo.rotateZ(o.rz);
    if (o.ry) geo.rotateY(o.ry);
    geo.translate(x, y, z);
    this.list.push({ geometry: tint(geo, hex), materialKey, interior: o.innen === true });
    return this;
  }
  box(w: number, h: number, d: number, mat: string, hex: number,
      x = 0, y = 0, z = 0, o: PartOpts = {}): this {
    const g = scaleUv(new THREE.BoxGeometry(w, h, d), Math.max(w, d) / 1.7, h / 1.7);
    return this.add(g, mat, hex, x, y, z, o);
  }
  cyl(rt: number, rb: number, h: number, mat: string, hex: number,
      x = 0, y = 0, z = 0, seg = 12, o: PartOpts = {}): this {
    const g = scaleUv(new THREE.CylinderGeometry(rt, rb, h, seg < 12 ? Math.round(seg * 1.5) : seg), (2 * Math.PI * rb) / 1.7, h / 1.7);
    return this.add(g, mat, hex, x, y, z, o);
  }
  cone(r: number, h: number, mat: string, hex: number,
       x = 0, y = 0, z = 0, seg = 12, o: PartOpts = {}): this {
    const g = scaleUv(new THREE.ConeGeometry(r, h, seg < 12 ? Math.round(seg * 1.5) : seg), (2 * Math.PI * r) / 1.7, h / 1.7);
    return this.add(g, mat, hex, x, y, z, o);
  }
  sph(r: number, mat: string, hex: number, x = 0, y = 0, z = 0,
      sx = 1, sy = 1, sz = 1, o: PartOpts = {}): this {
    const g = new THREE.SphereGeometry(r, 16, 11); // v1.11 runde Deko
    g.scale(sx, sy, sz);
    return this.add(g, mat, hex, x, y, z, o);
  }
  /** Satteldach-Prisma: First entlang Z, Traufe bei y=0, Giebel an ±Z. */
  prism(w: number, h: number, d: number, mat: string, hex: number,
        x = 0, y = 0, z = 0, o: PartOpts = {}): this {
    const hw = w / 2, hd = d / 2;
    // Ecken: A/B Traufe links vorn/hinten, C/D Traufe rechts, E/F First vorn/hinten
    const A = [-hw, 0, hd], B = [-hw, 0, -hd], C = [hw, 0, hd], D = [hw, 0, -hd];
    const E = [0, h, hd], F = [0, h, -hd];
    const tris: number[][] = [
      A, E, F, A, F, B,       // linke Dachfläche
      C, D, F, C, F, E,       // rechte Dachfläche
      A, C, E,                // Giebel vorn
      D, B, F,                // Giebel hinten
      A, B, D, A, D, C,       // Unterseite (gegen Durchsehen von unten)
    ];
    const pos = new Float32Array(tris.flat());
    const uvArr = new Float32Array(tris.length * 2);
    for (let i = 0; i < tris.length; i++) {
      uvArr[i * 2] = (tris[i][0] + tris[i][2]) / 1.7;
      uvArr[i * 2 + 1] = (tris[i][1] + Math.abs(tris[i][0])) / 1.7;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    // Index wie bei den Primitiven, sonst schlägt mergeGeometries fehl
    g.setIndex(Array.from({ length: tris.length }, (_, i) => i));
    g.computeVertexNormals();
    return this.add(g, mat, hex, x, y, z, o);
  }
}


// ---------- Bäume & Flora (v0.4.0: organische Geometrie statt Kugel/Kegel) ----------

/** Deterministischer Hash für Kronen-Verformung (kein Zufall pro Bau). */
function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (Math.round(x * 37) * 374761393 + Math.round(y * 37) * 668265263
    + Math.round(z * 37) * 2246822519 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/**
 * Laub-Cluster: Ikosaeder (Detail 1), Ecken unregelmäßig verformt,
 * unten abgeflacht, Vertex-Farben von dunkel unten zu hell oben.
 * Sieht aus wie echtes Blattwerk statt glatter Polygon-Kugel.
 */
function laubCluster(r: number, dunkel: number, hell: number, seed: number,
                     sx = 1, sy = 0.82, sz = 1): THREE.BufferGeometry {
  // v1.2.0: Verschmolzene Vertices = weiche, organische
  // Krone statt facettierter Low-Poly-Kugel (Kinder-Look). Die
  // Verformung hängt nur an der Position, doppelte Vertices bekommen
  // denselben Hash – Verschmelzen ist deshalb nahtlos.
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, r > 1.4 ? 2 : 1)); // v1.8.0: große Kronen feiner
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = hash3(v.x / r, v.y / r, v.z / r, seed);
    const f = 0.74 + n * 0.58; // v1.8.0: unregelmäßigere Silhouette statt Klumpen
    v.multiplyScalar(f);
    if (v.y < -r * 0.35) v.y = -r * 0.35 + (v.y + r * 0.35) * 0.35;
    pos.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
  }
  g.computeVertexNormals();
  const cd = new THREE.Color(dunkel), ch = new THREE.Color(hell), c = new THREE.Color();
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / (r * sy);
    const t = Math.max(0, Math.min(1, y * 0.5 + 0.55));
    const fleck = 0.72 + hash3(pos.getX(i), pos.getY(i), pos.getZ(i), seed + 7) * 0.5; // v1.8.0: Blatt-Flecken
    c.copy(cd).lerp(ch, t).multiplyScalar(fleck);
    const patch = hash3(pos.getX(i) * 0.7, pos.getY(i) * 0.7, pos.getZ(i) * 0.7, seed + 21);
    if (patch > 0.82) c.lerp(new THREE.Color(0x6b6a35), 0.45); // Olive/Trockenlaub
    if (y < -0.25) c.multiplyScalar(0.72); // dunkler Unterwuchs
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  // UVs fürs Moos-Textur-Set skalieren (Detail im Blattwerk)
  return scaleUv(g, 2.2, 2.2);
}

class TreeParts extends Parts {
  /** Ast/Stammstück von A nach B (verjüngt). */
  limb(ax: number, ay: number, az: number, bx: number, by: number, bz: number,
       r0: number, r1: number, mat: string, hex: number): this {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const g = scaleUv(new THREE.CylinderGeometry(r1, r0, len, 8), 1.2, len / 2.2);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), dir.normalize());
    g.applyQuaternion(q);
    g.translate(ax, ay, az);
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    this.list.push({ geometry: tint(g, hex), materialKey: mat });
    return this;
  }
  /** Laub-Cluster an Position (Material moss = Blatt-Detail, Tint = Naturgrün). */
  laub(r: number, dunkel: number, hell: number, seed: number,
       x: number, y: number, z: number, sx = 1, sy = 0.82, sz = 1): this {
    const g = laubCluster(r, dunkel, hell, seed, sx, sy, sz);
    g.translate(x, y, z);
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    this.list.push({ geometry: g, materialKey: 'moss' }); // v1.11: Laub 1024er PBR statt Farbklumpen
    return this;
  }
  /** Wurzeln: flache, auslaufende Ansätze rund um den Stammfuß. */
  wurzeln(r: number, hex: number, n = 5): this {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.45;
      this.limb(Math.sin(a) * r * 0.4, 0.55, Math.cos(a) * r * 0.4,
        Math.sin(a) * r * 2.1, -0.08, Math.cos(a) * r * 2.1,
        r * 0.42, r * 0.1, 'planks', hex);
    }
    return this;
  }
}

/** Laubbaum-Krone aus 8–10 Clustern in natürlichen Grüntönen. */
function krone(p: TreeParts, cx: number, cy: number, cz: number, r: number,
               dunkel: number, hell: number, seed: number): void {
  p.laub(r, dunkel, hell, seed, cx, cy, cz, 1.08, 0.85, 1.02);
  const ring: [number, number, number, number][] = [
    [0.78, -0.28, 0.3, 0.62], [-0.74, -0.2, -0.34, 0.58], [0.3, -0.34, 0.78, 0.55],
    [-0.36, -0.3, 0.72, 0.52], [0.62, 0.24, -0.55, 0.55], [0.08, 0.52, -0.12, 0.6],
  ];
  ring.forEach(([dx, dy, dz, s], i) => {
    p.laub(r * s, dunkel, hell, seed + i * 13 + 1,
      cx + dx * r, cy + dy * r, cz + dz * r, 1.05, 0.8, 1);
  });
}

// ---------- Wiederkehrende Bauteile ----------

const HOLZ_DUNKEL = 0x5a3f28;
const HOLZ = 0x84643f;

/**
 * Fenster mit echtem Glas (v0.7.0): Holzrahmen als vier Leisten, durchsichtige
 * Scheibe ('glas', nachts warm leuchtend), Kreuzsprosse, Fensterbank.
 * Sitzt in einer Wandöffnung von schale() (Öffnung = w+0,1 × h+0,1) oder auf
 * solider Wand (Obergeschoss/Giebel) – dann sieht man die Wand durchs Glas,
 * was wie eine dunkle Scheibe wirkt. Front = Richtung ry.
 */
function fenster(p: Parts, x: number, y: number, z: number, ry = 0, w = 0.7, h = 0.95): void {
  const fx = Math.sin(ry), fz = Math.cos(ry);          // Front-Richtung
  const rx = Math.cos(ry), rz = -Math.sin(ry);         // rechts entlang der Wand
  const at = (u: number, v: number, yy: number): [number, number, number] =>
    [x + rx * u + fx * v, yy, z + rz * u + fz * v];
  // Rahmen-Leisten (decken die Öffnungskanten ab)
  for (const s of [-1, 1]) {
    const [lx, ly, lz] = at(s * (w / 2 + 0.045), 0, y);
    p.box(0.11, h + 0.2, 0.16, 'planks', HOLZ_DUNKEL, lx, ly, lz, { ry });
    const [tx, ty, tz] = at(0, 0, y + s * (h / 2 + 0.045));
    p.box(w + 0.2, 0.11, 0.16, 'planks', HOLZ_DUNKEL, tx, ty, tz, { ry });
  }
  // Scheibe in Wandmitte + Sprossen
  const [gx, gy, gz] = at(0, -0.02, y);
  p.box(w, h, 0.035, 'glas', 0xb9c8cc, gx, gy, gz, { ry });
  p.box(0.055, h, 0.07, 'planks', HOLZ_DUNKEL, gx, gy, gz, { ry });
  p.box(w, 0.055, 0.07, 'planks', HOLZ_DUNKEL, gx, gy, gz, { ry });
  // Fensterbank
  const [bx, by, bz] = at(0, 0.05, y - h / 2 - 0.13);
  p.box(w + 0.3, 0.09, 0.26, 'stone', 0x9a958c, bx, by, bz, { ry });
}

/**
 * Offene Tür in einer Wandöffnung (v0.7.0): Stein-/Holzrahmen, Schwelle und
 * ein Türblatt, das nach innen an die Wand geschwenkt ist – der Durchgang
 * bleibt frei und blockiert nicht (kein Collider auf dem Blatt).
 * (x,z) = Öffnungsmitte in der Wandebene, Front = Richtung ry.
 * seite: -1 = Scharnier links (Standard), +1 = Scharnier rechts.
 */
function tuerOffen(p: Parts, x: number, z: number, ry = 0, w = 1.2, h = 2.25,
                   seite: -1 | 1 = -1, blattHex = 0x5d3f27): void {
  const fx = Math.sin(ry), fz = Math.cos(ry);
  const rx = Math.cos(ry), rz = -Math.sin(ry);
  // Rahmen: zwei Pfosten + Sturz + Schwelle
  for (const s of [-1, 1])
    p.box(0.16, h + 0.1, 0.42, 'stone', 0x9a958c,
          x + rx * s * (w / 2 + 0.05), (h + 0.1) / 2, z + rz * s * (w / 2 + 0.05), { ry });
  p.box(w + 0.42, 0.2, 0.42, 'stone', 0x8f8a82, x, h + 0.08, z, { ry });
  p.box(w + 0.2, 0.09, 0.55, 'stone', 0xa39d94, x, 0.045, z, { ry });
  // Blatt: Scharnier an einer Seite, ~108° nach innen geschwenkt
  const hx = x + rx * seite * (w / 2), hz = z + rz * seite * (w / 2);
  const schwenk = 1.88; // rad, etwas über 90° = liegt fast an der Innenwand
  const dirRy = ry + (seite < 0 ? schwenk : Math.PI - schwenk);
  const dx = Math.cos(dirRy), dz = -Math.sin(dirRy);   // Blatt-Richtung ab Scharnier
  const cx = hx + dx * (w / 2), cz = hz + dz * (w / 2);
  p.box(w, h - 0.06, 0.07, 'planks', blattHex, cx, h / 2, cz, { ry: dirRy, innen: true });
  for (const yy of [h * 0.28, h * 0.74])
    p.box(w * 0.92, 0.11, 0.1, 'plain', 0x2e2a26, cx, yy, cz, { ry: dirRy, innen: true });
  p.sph(0.055, 'plain', 0xc9a227,
        hx + dx * (w - 0.14), h * 0.5, hz + dz * (w - 0.14), 1, 1, 1, { innen: true });
}

/** Doppelflügel-Tür, beide Blätter nach innen offen (Scheune/Kirche/Kapelle). */
function tuerDoppelOffen(p: Parts, x: number, z: number, ry = 0, w = 3.4, h = 3.3,
                         blattHex = 0x6e4530): void {
  const rx = Math.cos(ry), rz = -Math.sin(ry);
  const fluegel = w / 2;
  tuerOffen(p, x - rx * fluegel / 2, z - rz * fluegel / 2, ry, fluegel, h, -1, blattHex);
  tuerOffen(p, x + rx * fluegel / 2, z + rz * fluegel / 2, ry, fluegel, h, 1, blattHex);
}

function fachwerkBalken(p: Parts, w: number, h: number, d: number,
                        tuerAt?: number, tuerW = 1.3): void {
  const hw = w / 2, hd = d / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    p.box(0.24, h, 0.24, 'planks', HOLZ_DUNKEL, sx * hw, h / 2, sz * hd);
  for (const y of [0.18, h - 0.18]) {
    if (y < 1 && tuerAt !== undefined) {
      // Unterer Front-Balken mit Lücke an der Tür (sonst Stolperbalken)
      const links = tuerAt - tuerW / 2, rechts = tuerAt + tuerW / 2;
      const lw = links + hw, rw = hw - rechts;
      if (lw > 0.1) p.box(lw, 0.24, 0.14, 'planks', HOLZ_DUNKEL, -hw + lw / 2, y, hd + 0.02);
      if (rw > 0.1) p.box(rw, 0.24, 0.14, 'planks', HOLZ_DUNKEL, rechts + rw / 2, y, hd + 0.02);
    } else {
      p.box(w + 0.1, 0.24, 0.14, 'planks', HOLZ_DUNKEL, 0, y, hd + 0.02);
    }
    p.box(w + 0.1, 0.24, 0.14, 'planks', HOLZ_DUNKEL, 0, y, -hd - 0.02);
    p.box(0.14, 0.24, d + 0.1, 'planks', HOLZ_DUNKEL, hw + 0.02, y, 0);
    p.box(0.14, 0.24, d + 0.1, 'planks', HOLZ_DUNKEL, -hw - 0.02, y, 0);
  }
}

function schornstein(p: Parts, x: number, y: number, z: number): void {
  p.box(0.65, 1.7, 0.65, 'brick', 0xb08a76, x, y, z);
  p.box(0.85, 0.22, 0.85, 'stone', 0x8f8a82, x, y + 0.92, z);
  p.box(0.5, 0.1, 0.5, 'plain', 0x1c1a18, x, y + 1.05, z);
}


// ---------- Bauteile v0.5.0 (Ultra-Realismus, neue Typen) ----------

/** Kantiger Stein/Brocken (Ikosaeder Detail 0, deterministisch verformt, ~20 Dreiecke). */
function stein(p: Parts, r: number, mat: string, hex: number,
               x: number, y: number, z: number,
               sx = 1, sy = 0.72, sz = 0.92, ry = 0, seed = 5): void {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const f = 0.84 + hash3(v.x / r, v.y / r, v.z / r, seed) * 0.34;
    pos.setXYZ(i, v.x * f * sx, v.y * f * sy, v.z * f * sz);
  }
  g.computeVertexNormals();
  p.add(scaleUv(g, 1.4, 1.4), mat, hex, x, y, z, { ry });
}

/** Großer Felsblock (Ikosaeder Detail 1, facettiert verformt, ~80 Dreiecke). */
function felsBlock(p: Parts, r: number, mat: string, hex: number,
                   x: number, y: number, z: number,
                   sx = 1, sy = 1, sz = 1, ry = 0, seed = 9): void {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const f = 0.8 + hash3(v.x / r, v.y / r, v.z / r, seed) * 0.44;
    pos.setXYZ(i, v.x * f * sx, v.y * f * sy, v.z * f * sz);
  }
  g.computeVertexNormals();
  p.add(scaleUv(g, 2.4, 2.4), mat, hex, x, y, z, { ry });
}

/** Dunkles (unbeleuchtetes) Fenster mit Rahmen, Sprosse und Fensterbank. */
function fensterDunkel(p: Parts, x: number, y: number, z: number, ry = 0,
                       w = 0.7, h = 0.95, rahmen = HOLZ_DUNKEL): void {
  p.box(w + 0.18, h + 0.18, 0.1, 'planks', rahmen, x, y, z, { ry });
  const dx = Math.sin(ry) * 0.045, dz = Math.cos(ry) * 0.045;
  p.box(w, h, 0.1, 'plain', 0x232b31, x + dx, y, z + dz, { ry });
  p.box(0.06, h, 0.12, 'planks', rahmen, x + dx, y, z + dz, { ry });
  p.box(w, 0.06, 0.12, 'planks', rahmen, x + dx, y, z + dz, { ry });
  p.box(w + 0.3, 0.1, 0.24, 'stone', 0x9a958c,
        x + Math.sin(ry) * 0.06, y - h / 2 - 0.12, z + Math.cos(ry) * 0.06, { ry });
}

/** Leuchtendes Fenster mit Fensterläden (gedecktes Grün/Grau). */
function fensterLaeden(p: Parts, x: number, y: number, z: number, ry = 0,
                       ladenHex = 0x51665a): void {
  fenster(p, x, y, z, ry);
  const px = Math.cos(ry), pz = -Math.sin(ry);
  for (const s of [-1, 1]) {
    p.box(0.42, 1.05, 0.07, 'planks', ladenHex,
          x + px * s * 0.68 + Math.sin(ry) * 0.03, y, z + pz * s * 0.68 + Math.cos(ry) * 0.03, { ry });
    p.box(0.42, 0.09, 0.09, 'planks', HOLZ_DUNKEL,
          x + px * s * 0.68 + Math.sin(ry) * 0.05, y + 0.32, z + pz * s * 0.68 + Math.cos(ry) * 0.05, { ry });
  }
}

/** Blumenkasten unter einem Fenster (Front = Richtung ry). */
function blumenkasten(p: Parts, x: number, y: number, z: number, ry = 0): void {
  const dx = Math.sin(ry), dz = Math.cos(ry);
  const px = Math.cos(ry), pz = -Math.sin(ry);
  p.box(0.95, 0.24, 0.3, 'planks', 0x7d5c3d, x + dx * 0.16, y, z + dz * 0.16, { ry });
  stein(p, 0.34, 'plain', 0x406334, x + dx * 0.16, y + 0.16, z + dz * 0.16, 1.5, 0.55, 0.75, ry, 31);
  const farben = [0xa84e5c, 0xe0d6c2, 0xd98a4a];
  for (let i = -1; i <= 1; i++)
    p.box(0.13, 0.13, 0.13, 'plain', farben[i + 1],
          x + dx * 0.2 + px * i * 0.3, y + 0.3, z + dz * 0.2 + pz * i * 0.3, { ry: ry + i * 0.5 });
}

/** Bretter über Fenster/Tür (verlassen/kaputt), leicht schief genagelt. */
function bretter(p: Parts, x: number, y: number, z: number, ry = 0,
                 w = 1.05, n = 3): void {
  const dx = Math.sin(ry), dz = Math.cos(ry);
  for (let i = 0; i < n; i++) {
    const yy = y + (i - (n - 1) / 2) * 0.34;
    p.box(w, 0.26, 0.07, 'planks', i % 2 ? 0x8a7a62 : 0x77664e,
          x + dx * 0.1, yy, z + dz * 0.1, { ry, rz: (i % 2 ? -1 : 1) * 0.09 });
  }
  p.box(w * 1.12, 0.24, 0.07, 'planks', 0x6e5c46,
        x + dx * 0.13, y, z + dz * 0.13, { ry, rz: 0.62 });
}

/** Schutt-/Geröllhaufen aus kleinen Steinen (deterministisch). */
function schutt(p: Parts, cx: number, cz: number, n: number, spread: number,
                seed: number, mat = 'stone', hex = 0x8d8a84): void {
  for (let i = 0; i < n; i++) {
    const a = hash3(i, seed, 1, seed) * Math.PI * 2;
    const r = hash3(i, seed, 2, seed) * spread;
    const s = 0.16 + hash3(i, seed, 3, seed) * 0.3;
    stein(p, s, mat, i % 3 ? hex : 0x7a766e,
          cx + Math.sin(a) * r, s * 0.42, cz + Math.cos(a) * r,
          1.15, 0.68, 0.95, a, seed + i);
  }
}

/** Kristall (gestreckter Oktaeder) mit warm leuchtendem Kern. */
function kristall(p: Parts, x: number, y: number, z: number, h: number, r: number,
                  hex = 0x9a86c8, rz = 0, ry = 0): void {
  const g = new THREE.OctahedronGeometry(r, 0);
  g.scale(1, h / (2 * r), 1);
  p.add(g, 'plain', hex, x, y, z, { rz, ry });
  const kern = new THREE.OctahedronGeometry(r * 0.45, 0);
  kern.scale(1, h / (2 * r) * 0.8, 1);
  p.add(kern, 'emissive', 0xffc978, x, y, z, { rz, ry });
}

/** Dachgaube auf einer ±X-Dachfläche (sx = Seite), Fenster zeigt nach ±X. */
function gaube(p: Parts, sx: number, y: number, z: number, dachHex: number): void {
  const ry = sx * Math.PI / 2;
  p.box(1.15, 1.25, 1.5, 'plaster', 0xd3c3a4, sx * 3.55, y, z);
  p.prism(1.65, 0.75, 1.9, 'roof', dachHex, sx * 3.55, y + 0.62, z, { ry: Math.PI / 2 });
  fenster(p, sx * 4.14, y + 0.05, z, ry, 0.55, 0.75);
}

/** Moos-/Efeufleck flach an einer Wand (Front = Richtung ry). */
function moosFleck(p: Parts, x: number, y: number, z: number, r: number,
                   ry = 0, seed = 41): void {
  stein(p, r, 'moss', 0x4e6638, x, y, z, 1.25, 1.35, 0.32, ry, seed);
}

/** Laterne an Wand/ Pfosten: Käfig + warmes Licht + Kappe. */
function wandLaterne(p: Parts, x: number, y: number, z: number): void {
  p.box(0.34, 0.44, 0.34, 'emissive', 0xffd9a0, x, y, z);
  p.box(0.42, 0.07, 0.42, 'plain', 0x2b2e33, x, y - 0.26, z);
  p.cone(0.36, 0.3, 'plain', 0x2b2e33, x, y + 0.36, z, 4, { ry: Math.PI / 4 });
}

/** Holzstapel (Scheite in Reihen) an Position, Achse entlang Z. */
function holzStapel(p: Parts, x: number, z: number, ry = 0): void {
  const px = Math.cos(ry), pz = -Math.sin(ry);
  for (let reihe = 0; reihe < 3; reihe++)
    for (let i = 0; i < 4 - (reihe === 2 ? 1 : 0); i++) {
      const off = (i - 1.5 + reihe * 0.25) * 0.34;
      p.cyl(0.15, 0.15, 1.15, 'planks', reihe % 2 ? 0x8a6844 : 0x7d5c3d,
            x + px * off, 0.18 + reihe * 0.29, z + pz * off, 6,
            { rx: Math.PI / 2, ry });
    }
}

// ---------- Begehbare Gebäude (v0.7.0): Schale, Ringwand, Möbel ----------

/** Fenster-Öffnung in einer Wand: at = Mitte entlang der Wand, y = Mitte Höhe. */
interface FensterOeffnung { at: number; y: number; w?: number; h?: number }

interface SchaleSpec {
  /** Außenmaße der Wände (Meter), Mitte optional verschoben (cx/cz). */
  w: number; d: number; cx?: number; cz?: number;
  /** Wandoberkante (Wand läuft von y=0 bis hier). */
  wandTop: number;
  mat: string; hex: number;
  /** Wandstärke (Standard 0,34). */
  t?: number;
  /** Türöffnung in der Frontwand (+Z): at = Mitte, w/h = Öffnung. */
  tuer?: { at: number; w: number; h: number };
  fensterVorn?: FensterOeffnung[];
  fensterHinten?: FensterOeffnung[];
  /** at = z-Position des Fensters. */
  fensterLinks?: FensterOeffnung[];
  fensterRechts?: FensterOeffnung[];
  /** Sockelstreifen außen (mit Lücke an der Tür), null = keiner. */
  sockel?: { h: number; mat: string; hex: number } | null;
  /** Innenboden-Platte (Oberkante y=0,1), null = keiner. */
  boden?: { mat: string; hex: number } | null;
}

interface Oeffnung { at: number; w: number; y0: number; y1: number; tuer?: boolean }

/**
 * Eine Wand als Segmente mit Öffnungen bauen + Collider eintragen.
 * Wandmitte (x,z), Achse entlang lokal X, gedreht um ry. Kollision deckt die
 * ganze Wand ab außer der Türlücke – durchs Fenster klettert niemand (2D),
 * durch die Tür geht es frei durch. Keine Phantom-Kollision daneben.
 */
function wand(p: Parts, x: number, z: number, ry: number, len: number,
              top: number, t: number, mat: string, hex: number,
              oeffnungen: Oeffnung[]): void {
  const cos = Math.cos(ry), sin = Math.sin(ry);
  const seg = (at0: number, at1: number, y0: number, y1: number, kollision: boolean) => {
    const l = at1 - at0, h = y1 - y0;
    if (l < 0.03 || h < 0.03) return;
    const at = (at0 + at1) / 2;
    const wx = x + at * cos, wz = z - at * sin;
    p.box(l, h, t, mat, hex, wx, y0 + h / 2, wz, { ry });
    if (kollision) p.colliders.push({ x: wx, z: wz, w: l, d: t, ry });
  };
  // Intervall-Sweep: Öffnungen dürfen sich überlagern (Fenster über der Tür).
  // Für jeden Abschnitt zwischen zwei Öffnungskanten wird die Wand als
  // Komplement der dort offenen Höhenbereiche gebaut.
  const punkte = new Set<number>([-len / 2, len / 2]);
  for (const o of oeffnungen) {
    punkte.add(Math.max(-len / 2, o.at - o.w / 2));
    punkte.add(Math.min(len / 2, o.at + o.w / 2));
  }
  const xs = [...punkte].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], mitte = (a + b) / 2;
    const offen = oeffnungen
      .filter((o) => mitte > o.at - o.w / 2 && mitte < o.at + o.w / 2)
      .map((o) => [o.y0, o.y1] as [number, number])
      .sort((p, q) => p[0] - q[0]);
    let y = 0;
    for (const [y0, y1] of offen) {
      // Wandstück unter der Öffnung; Kollision nur, wenn es in Körperhöhe liegt
      if (y0 > y) seg(a, b, y, Math.min(y0, top), y < 2.0);
      y = Math.max(y, y1);
    }
    if (y < top) seg(a, b, y, top, y < 2.0);
  }
}

/**
 * Rechteckige Gebäudeschale: vier Wände mit Tür-/Fensteröffnungen, Sockel
 * außen, Innenboden. Das Dach/OG setzt der jeweilige Typ selbst obendrauf.
 * Fenster-Öffnungen sind etwas größer als die Scheibe, fenster() rahmt sie.
 */
function schale(p: Parts, s: SchaleSpec): void {
  const cx = s.cx ?? 0, cz = s.cz ?? 0, t = s.t ?? 0.34;
  const hw = s.w / 2, hd = s.d / 2;
  const fo = (f: FensterOeffnung): Oeffnung => ({
    at: f.at, w: (f.w ?? 0.7) + 0.1, y0: f.y - (f.h ?? 0.95) / 2 - 0.05,
    y1: f.y + (f.h ?? 0.95) / 2 + 0.05,
  });
  const vorn: Oeffnung[] = (s.fensterVorn ?? []).map(fo);
  if (s.tuer) vorn.push({ at: s.tuer.at, w: s.tuer.w, y0: 0, y1: s.tuer.h, tuer: true });
  wand(p, cx, cz + hd - t / 2, 0, s.w, s.wandTop, t, s.mat, s.hex, vorn);
  wand(p, cx, cz - hd + t / 2, 0, s.w, s.wandTop, t, s.mat, s.hex,
       (s.fensterHinten ?? []).map(fo));
  // Seitenwände zwischen Front/Rückwand; at = z-Position -> Wandachse -Z bei ry=π/2
  const seite = (liste?: FensterOeffnung[]): Oeffnung[] =>
    (liste ?? []).map((f) => ({ ...fo(f), at: -(f.at - cz) }));
  wand(p, cx + hw - t / 2, cz, Math.PI / 2, s.d - 2 * t, s.wandTop, t, s.mat, s.hex,
       seite(s.fensterRechts));
  wand(p, cx - hw + t / 2, cz, Math.PI / 2, s.d - 2 * t, s.wandTop, t, s.mat, s.hex,
       seite(s.fensterLinks));
  if (s.sockel) {
    const { h, mat, hex } = s.sockel;
    const st = 0.42; // Streifenstärke, steht außen vor der Wand
    // Front mit Türlücke
    const tuerAt = s.tuer ? cx + s.tuer.at : 0, tuerW = s.tuer ? s.tuer.w + 0.3 : 0;
    const linksW = (tuerAt - tuerW / 2) - (cx - hw - 0.2);
    const rechtsW = (cx + hw + 0.2) - (tuerAt + tuerW / 2);
    if (!s.tuer || linksW > 0.1)
      p.box(s.tuer ? linksW : s.w + 0.4, h, st, mat, hex,
            s.tuer ? cx - hw - 0.2 + linksW / 2 : cx, h / 2, cz + hd + 0.1);
    if (s.tuer && rechtsW > 0.1)
      p.box(rechtsW, h, st, mat, hex, tuerAt + tuerW / 2 + rechtsW / 2, h / 2, cz + hd + 0.1);
    p.box(s.w + 0.4, h, st, mat, hex, cx, h / 2, cz - hd - 0.1);
    p.box(st, h, s.d + 0.4, mat, hex, cx + hw + 0.1, h / 2, cz);
    p.box(st, h, s.d + 0.4, mat, hex, cx - hw - 0.1, h / 2, cz);
  }
  if (s.boden) {
    // Platte bis unter die Wände, Oberkante 0,1 über dem Gelände
    p.box(s.w - 0.2, 0.14, s.d - 0.2, s.boden.mat, s.boden.hex, cx, 0.03, cz);
  }
}

/**
 * Runde Turmwand aus Segmenten (Wachturm/Windmühle/Leuchtturm/Ruininturm):
 * unteres Band mit Türlücke an +Z, darüber voller Ring als Sturz.
 * Collider je Segment außer an der Tür.
 */
function ringWand(p: Parts, r: number, yBase: number, yTop: number,
                  mat: string, hex: number, tuerW: number, tuerTop: number,
                  segmente = 14): void {
  const t = 0.38;
  const schritt = (Math.PI * 2) / segmente;
  const chord = 2 * r * Math.sin(schritt / 2) + 0.12;
  const tuerHalbWinkel = Math.asin(Math.min(0.95, (tuerW / 2 + 0.1) / r));
  for (let i = 0; i < segmente; i++) {
    const a = i * schritt;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    const winkelZuTuer = Math.min(a, Math.PI * 2 - a);
    const istTuer = winkelZuTuer < tuerHalbWinkel + schritt / 2;
    if (!istTuer || tuerTop <= yBase) {
      p.box(chord, yTop - yBase, t, mat, hex, x, (yBase + yTop) / 2, z, { ry: a });
      p.colliders.push({ x, z, w: chord, d: t, ry: a });
    } else if (tuerTop < yTop) {
      // Sturz über der Tür, keine Kollision (Durchgang bleibt frei)
      p.box(chord, yTop - tuerTop, t, mat, hex, x, (tuerTop + yTop) / 2, z, { ry: a });
    }
  }
}

/** Runder Innenboden (Turm), Oberkante y=0,12. */
function bodenScheibe(p: Parts, r: number, mat: string, hex: number): void {
  p.cyl(r, r, 0.14, mat, hex, 0, 0.05, 0, 18);
}

/** build() abschließen: gesammelte Collider am Katalog-Eintrag ablegen. */
function ende(p: Parts, type: string): CatalogPart[] {
  CATALOG[type].colliders = p.colliders;
  return p.list;
}

// ----- Möbel (innen=true, nur 'planks' + 'plain' = max. 2 Draw Calls je Haus) -----

/** Lokalen Offset (u=rechts, v=vorne) um (x,z) drehen. */
function rotXZ(x: number, z: number, ry: number, u: number, v: number): [number, number] {
  return [x + u * Math.cos(ry) + v * Math.sin(ry), z - u * Math.sin(ry) + v * Math.cos(ry)];
}

function tisch(p: Parts, x: number, z: number, ry = 0, w = 1.7, d = 0.95): void {
  p.box(w, 0.09, d, 'planks', 0x8a6844, x, 0.76, z, { ry, innen: true });
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const [lx, lz] = rotXZ(x, z, ry, su * (w / 2 - 0.12), sv * (d / 2 - 0.12));
    p.box(0.1, 0.72, 0.1, 'planks', HOLZ_DUNKEL, lx, 0.38, lz, { ry, innen: true });
  }
  p.colliders.push({ x, z, w, d, ry });
}

function stuhl(p: Parts, x: number, z: number, ry = 0): void {
  p.box(0.46, 0.07, 0.44, 'planks', 0x7d5c3d, x, 0.47, z, { ry, innen: true });
  const [bx, bz] = rotXZ(x, z, ry, 0, -0.2);
  p.box(0.46, 0.62, 0.06, 'planks', 0x7d5c3d, bx, 0.82, bz, { ry, innen: true });
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const [lx, lz] = rotXZ(x, z, ry, su * 0.18, sv * 0.17);
    p.box(0.06, 0.45, 0.06, 'planks', HOLZ_DUNKEL, lx, 0.23, lz, { ry, innen: true });
  }
}

function bank(p: Parts, x: number, z: number, ry = 0, w = 1.8): void {
  p.box(w, 0.08, 0.42, 'planks', 0x8a6844, x, 0.47, z, { ry, innen: true });
  for (const s of [-1, 1]) {
    const [lx, lz] = rotXZ(x, z, ry, s * (w / 2 - 0.15), 0);
    p.box(0.1, 0.45, 0.38, 'planks', HOLZ_DUNKEL, lx, 0.23, lz, { ry, innen: true });
  }
  p.colliders.push({ x, z, w, d: 0.42, ry });
}

/** Kirchenbank mit Rückenlehne (Front = ry-Richtung). */
function kirchenbank(p: Parts, x: number, z: number, ry = 0, w = 3.0): void {
  p.box(w, 0.09, 0.5, 'planks', 0x7d5c3d, x, 0.48, z, { ry, innen: true });
  const [bx, bz] = rotXZ(x, z, ry, 0, -0.28);
  p.box(w, 0.75, 0.08, 'planks', 0x6e5138, bx, 0.85, bz, { ry, innen: true });
  for (const s of [-1, 1]) {
    const [lx, lz] = rotXZ(x, z, ry, s * (w / 2 - 0.12), 0);
    p.box(0.12, 0.95, 0.62, 'planks', HOLZ_DUNKEL, lx, 0.48, lz, { ry, innen: true });
  }
  p.colliders.push({ x, z, w, d: 0.72, ry });
}

function bett(p: Parts, x: number, z: number, ry = 0, deckeHex = 0x7a4a3a): void {
  // Länge 2,1 entlang lokal Z, Kopfende bei -Z
  p.box(1.15, 0.32, 2.1, 'planks', 0x6e5138, x, 0.28, z, { ry, innen: true });
  p.box(1.05, 0.18, 1.95, 'plain', 0xe3dac6, x, 0.52, z, { ry, innen: true });
  const [dx, dz] = rotXZ(x, z, ry, 0, 0.28);
  p.box(1.08, 0.12, 1.35, 'plain', deckeHex, dx, 0.6, dz, { ry, innen: true });
  const [kx, kz] = rotXZ(x, z, ry, 0, -0.78);
  p.box(0.72, 0.16, 0.42, 'plain', 0xf0e9d8, kx, 0.64, kz, { ry, innen: true });
  const [hx, hz] = rotXZ(x, z, ry, 0, -1.05);
  p.box(1.15, 0.95, 0.09, 'planks', HOLZ_DUNKEL, hx, 0.62, hz, { ry, innen: true });
  p.colliders.push({ x, z, w: 1.15, d: 2.1, ry });
}

function regal(p: Parts, x: number, z: number, ry = 0, w = 1.7): void {
  for (const s of [-1, 1]) {
    const [lx, lz] = rotXZ(x, z, ry, s * (w / 2 - 0.05), 0);
    p.box(0.09, 1.95, 0.42, 'planks', HOLZ_DUNKEL, lx, 1.02, lz, { ry, innen: true });
  }
  const buchFarben = [0x8e3b34, 0x3a5064, 0x5c7247, 0xa08a56, 0x6e4a63, 0xa8684a];
  for (let ebene = 0; ebene < 4; ebene++) {
    const y = 0.18 + ebene * 0.52;
    p.box(w, 0.07, 0.42, 'planks', 0x7d5c3d, x, y, z, { ry, innen: true });
    if (ebene < 3) {
      let u = -w / 2 + 0.18;
      let i = ebene * 3;
      while (u < w / 2 - 0.22) {
        const bw = 0.09 + ((i * 37) % 5) * 0.018;
        const [bx, bz] = rotXZ(x, z, ry, u, 0.02);
        p.box(bw, 0.34 + ((i * 53) % 4) * 0.035, 0.28, 'plain',
              buchFarben[i % buchFarben.length], bx, y + 0.22, bz, { ry, innen: true });
        u += bw + 0.035; i++;
      }
    }
  }
  p.colliders.push({ x, z, w, d: 0.45, ry });
}

/** Kamin an einer Wand, Feueröffnung zeigt in ry-Richtung. */
function kamin(p: Parts, x: number, z: number, ry = 0): void {
  const steinHex = [0x8d8880, 0x7e7a72, 0x99938a];
  // Rauchfang-Brust (läuft nach oben schmaler weiter)
  p.box(1.55, 1.5, 0.72, 'plain', steinHex[0], x, 0.75, z, { ry, innen: true });
  const [ox, oz] = rotXZ(x, z, ry, 0, -0.08);
  p.box(1.15, 1.6, 0.55, 'plain', steinHex[1], ox, 2.3, oz, { ry, innen: true });
  // Feueröffnung dunkel + Glut + Flammen + Scheite
  const [fx, fz] = rotXZ(x, z, ry, 0, 0.3);
  p.box(0.95, 0.85, 0.2, 'plain', 0x241d18, fx, 0.55, fz, { ry, innen: true });
  p.box(0.8, 0.14, 0.16, 'plain', 0xff7a2a, fx, 0.2, fz, { ry, innen: true });
  p.cone(0.3, 0.72, 'plain', 0xff8c3a, fx, 0.58, fz, 8, { ry, innen: true });
  p.cone(0.17, 0.52, 'plain', 0xffd23a, fx, 0.52, fz, 8, { ry, innen: true });
  for (const s of [-1, 1]) {
    const [lx, lz] = rotXZ(x, z, ry, s * 0.18, 0.34);
    p.cyl(0.07, 0.07, 0.62, 'planks', 0x4c3520, lx, 0.2, lz, 7,
          { rz: Math.PI / 2, ry, innen: true });
  }
  // Sims + Steinplatte davor
  const [sx, sz] = rotXZ(x, z, ry, 0, 0.06);
  p.box(1.75, 0.1, 0.88, 'planks', HOLZ_DUNKEL, sx, 1.56, sz, { ry, innen: true });
  const [px, pz] = rotXZ(x, z, ry, 0, 0.62);
  p.box(1.7, 0.07, 0.65, 'plain', steinHex[2], px, 0.13, pz, { ry, innen: true });
  p.colliders.push({ x, z, w: 1.55, d: 0.85, ry });
}

function theke(p: Parts, x: number, z: number, ry = 0, w = 3.6): void {
  p.box(w, 1.02, 0.75, 'planks', 0x7d5c3d, x, 0.56, z, { ry, innen: true });
  p.box(w + 0.25, 0.09, 0.95, 'planks', 0xa87f57, x, 1.12, z, { ry, innen: true });
  // Krüge auf der Theke
  for (let i = 0; i < Math.floor(w / 0.9); i++) {
    const [kx, kz] = rotXZ(x, z, ry, -w / 2 + 0.55 + i * 0.9, 0.12);
    p.cyl(0.09, 0.11, 0.24, 'plain', i % 2 ? 0xb8b0a0 : 0x8a9a8e, kx, 1.29, kz, 8,
          { innen: true });
  }
  p.colliders.push({ x, z, w: w + 0.2, d: 0.95, ry });
}

function truhe(p: Parts, x: number, z: number, ry = 0): void {
  p.box(1.05, 0.55, 0.58, 'planks', 0x6e5138, x, 0.38, z, { ry, innen: true });
  p.box(1.1, 0.16, 0.62, 'planks', 0x7d5c3d, x, 0.73, z, { ry, innen: true });
  p.box(0.14, 0.2, 0.06, 'plain', 0xc9a227, x, 0.62, z, { ry, innen: true });
  p.colliders.push({ x, z, w: 1.05, d: 0.6, ry });
}

function kisteInnen(p: Parts, x: number, z: number, ry = 0, s = 0.72): void {
  p.box(s, s, s, 'planks', 0x9a7a52, x, 0.1 + s / 2, z, { ry, innen: true });
  p.box(s + 0.06, 0.09, s + 0.06, 'planks', HOLZ_DUNKEL, x, 0.1 + s, z, { ry, innen: true });
  p.colliders.push({ x, z, w: s, d: s, ry });
}

function fassInnen(p: Parts, x: number, z: number): void {
  p.cyl(0.36, 0.4, 0.95, 'planks', 0x8a6844, x, 0.58, z, 11, { innen: true });
  p.cyl(0.41, 0.41, 0.07, 'plain', 0x2e2a26, x, 0.82, z, 11, { innen: true });
  p.cyl(0.41, 0.41, 0.07, 'plain', 0x2e2a26, x, 0.34, z, 11, { innen: true });
  p.colliders.push({ x, z, r: 0.42 });
}

function kerze(p: Parts, x: number, y: number, z: number): void {
  p.cyl(0.045, 0.055, 0.22, 'plain', 0xf0e9d8, x, y + 0.11, z, 7, { innen: true });
  p.cone(0.035, 0.13, 'plain', 0xffc93a, x, y + 0.29, z, 6, { innen: true });
}

function teppich(p: Parts, x: number, z: number, ry = 0, w = 2.6, d = 1.8,
                 hex = 0x8e3b34): void {
  p.box(w, 0.035, d, 'plain', hex, x, 0.12, z, { ry, innen: true });
  p.box(w - 0.35, 0.04, d - 0.35, 'plain', 0xa08a56, x, 0.125, z, { ry, innen: true });
}

/** Leiter, lehnt in ry-Richtung an der Wand (Fuß bei x,z). */
function leiter(p: Parts, x: number, z: number, ry = 0, h = 3.0): void {
  for (const s of [-1, 1]) {
    const [lx, lz] = rotXZ(x, z, ry, s * 0.24, 0.22);
    p.box(0.07, h, 0.07, 'planks', HOLZ_DUNKEL, lx, h / 2, lz,
          { ry, rx: -0.16, innen: true });
  }
  for (let i = 0; i < Math.floor(h / 0.42); i++) {
    const y = 0.35 + i * 0.42;
    const [lx, lz] = rotXZ(x, z, ry, 0, 0.22 - (y / h) * 0.44);
    p.box(0.52, 0.06, 0.06, 'planks', HOLZ, lx, y, lz, { ry, innen: true });
  }
}

/** Deckenbalken quer über den Raum (innen). */
function deckenbalken(p: Parts, cx: number, cz: number, w: number, d: number,
                      y: number): void {
  const n = Math.max(2, Math.round(d / 1.7));
  for (let i = 0; i < n; i++) {
    const z = cz - d / 2 + ((i + 0.5) / n) * d;
    p.box(w - 0.5, 0.2, 0.24, 'planks', HOLZ_DUNKEL, cx, y, z, { innen: true });
  }
}

/** Mühlstein auf Holzgestell (Wind-/Wassermühle). */
function muhlstein(p: Parts, x: number, z: number, ry = 0): void {
  p.box(1.7, 0.75, 1.7, 'planks', 0x7d5c3d, x, 0.48, z, { ry, innen: true });
  p.cyl(0.78, 0.78, 0.3, 'plain', 0x9a958c, x, 1.02, z, 16, { innen: true });
  p.cyl(0.16, 0.16, 0.5, 'planks', HOLZ_DUNKEL, x, 1.3, z, 8, { innen: true });
  const [tx, tz] = rotXZ(x, z, ry, 0, 0);
  p.cone(0.55, 0.8, 'planks', 0xa87f57, tx, 1.95, tz, 4, { ry: ry + Math.PI / 4, innen: true });
  p.colliders.push({ x, z, w: 1.7, d: 1.7, ry });
}

function saecke(p: Parts, x: number, z: number): void {
  p.sph(0.52, 'plain', 0xcabfa2, x, 0.48, z, 0.95, 0.85, 0.95, { innen: true });
  p.sph(0.46, 'plain', 0xb8a888, x + 0.75, 0.44, z + 0.25, 0.95, 0.82, 0.95, { innen: true });
  p.sph(0.44, 'plain', 0xc2b498, x + 0.35, 1.05, z + 0.1, 0.95, 0.8, 0.95, { innen: true });
  p.colliders.push({ x: x + 0.35, z: z + 0.1, r: 0.85 });
}

function altar(p: Parts, x: number, z: number, ry = 0): void {
  p.box(2.3, 1.0, 1.0, 'plain', 0xa8a294, x, 0.6, z, { ry, innen: true });
  p.box(2.55, 0.14, 1.2, 'plain', 0x8f8a82, x, 1.17, z, { ry, innen: true });
  p.box(1.7, 0.06, 0.8, 'plain', 0xf0e9d8, x, 1.27, z, { ry, innen: true });
  const [kx, kz] = rotXZ(x, z, ry, 0, -0.18);
  p.box(0.09, 0.85, 0.09, 'plain', 0xc9a227, kx, 1.72, kz, { ry, innen: true });
  p.box(0.5, 0.09, 0.09, 'plain', 0xc9a227, kx, 1.88, kz, { ry, innen: true });
  for (const s of [-1, 1]) {
    const [cx2, cz2] = rotXZ(x, z, ry, s * 0.85, 0.1);
    kerze(p, cx2, 1.24, cz2);
  }
  p.colliders.push({ x, z, w: 2.55, d: 1.2, ry });
}

// ---------- v1.1.1: Spinnennetz & Lava (echte Geometrie statt Flächen) ----------

/** Tint-Marker für den Lava-Shader in loader.ts (tiefrot, sonst nirgends
 *  in 'emissive' verwendet; Flammen/Glut sind deutlich gelber). Im Editor
 *  erscheint die Lava damit als rot glühende Fläche – gute Vorschau. */
const LAVA_TINT = 0xff2a00;
/** Tint-Marker für den Netz-Shader in loader.ts (warmes Weiß; Fenster-
 *  glas ist bläulich, Buntglas gesättigt). Editor: helle Fäden in 'glas'. */
const NETZ_TINT = 0xf2ead8;

/** Dünner Faden/Stab von A nach B (4-seitig, offen – 8 Dreiecke). */
function faden(p: Parts, ax: number, ay: number, az: number,
               bx: number, by: number, bz: number,
               r: number, mat: string, hex: number): void {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 0.001) return;
  const g = new THREE.CylinderGeometry(r, r, len, 4, 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate(ax, ay, az);
  p.add(g, mat, hex);
}

/**
 * Radnetz (v1.1.1): 12 radiale Speichen + 6 konzentrische Fangringe, die
 * zwischen den Speichen durchhängen (Sag zur Mitte), dazu Rahmenfaden,
 * Ankerfäden nach außen, eine gerissene Stelle mit baumelndem Faden,
 * Tautropfen, Beutebündel und Spinne mit 8 zweigliedrigen Beinen.
 * Kein Rechteck mehr – nur Fäden ('glas' + NETZ_TINT, loader.ts macht
 * sie seidig-hell statt nachts leuchtend wie Fensterglas).
 */
function spinnenNetz(p: Parts): void {
  const SPEICHEN = 12;
  const cy = 1.82;                       // Netzmitte (Höhe)
  const ringF = [0.16, 0.30, 0.45, 0.61, 0.78, 0.94];
  const winkel: number[] = [], aussen: number[] = [];
  for (let i = 0; i < SPEICHEN; i++) {
    winkel.push((i / SPEICHEN) * Math.PI * 2 + (hash3(i, 3, 7, 601) - 0.5) * 0.15);
    aussen.push(0.9 + hash3(i, 5, 11, 607) * 0.18);
  }
  // Punkt auf Speiche i bei Radius-Anteil f (Ellipse, leicht schüsselförmig)
  const punkt = (i: number, f: number): [number, number, number] => {
    const a = winkel[i % SPEICHEN], o = aussen[i % SPEICHEN];
    return [
      Math.cos(a) * 1.58 * f * o + 0.06 * (1 - f),
      cy + Math.sin(a) * 1.46 * f * o + 0.05 * (1 - f),
      -0.1 * (1 - f * f) + (hash3(i, Math.round(f * 20), 13, 613) - 0.5) * 0.05 * f,
    ];
  };
  const hub = punkt(0, 0);
  for (let i = 0; i < SPEICHEN; i++) {   // Speichen + Ankerfäden
    const [ex, ey, ez] = punkt(i, 1);
    faden(p, hub[0], hub[1], hub[2], ex, ey, ez, 0.013, 'glas', NETZ_TINT);
    if (i % 2 === 0) {
      const ax = ex * 1.34, ay = Math.max(0.04, cy + (ey - cy) * 1.34);
      faden(p, ex, ey, ez, ax, ay, ez - 0.12, 0.011, 'glas', NETZ_TINT);
    }
  }
  for (let r = 0; r <= ringF.length; r++) {  // Fangringe + Rahmen (r = außen)
    const f = r < ringF.length ? ringF[r] : 1;
    for (let i = 0; i < SPEICHEN; i++) {
      // Gerissene Stelle: außen rechts fehlen zwei Ringstücke
      if (i === 1 && r >= 5) continue;
      const [x0, y0, z0] = punkt(i, f);
      const [x1, y1, z1] = punkt(i + 1, f);
      // Durchhang: Zwischenpunkt näher an der Mitte (echter Sag)
      const am = (winkel[i] + winkel[(i + 1) % SPEICHEN]
        + (i + 1 === SPEICHEN ? Math.PI * 2 : 0)) / 2;
      const fm = f * (r === ringF.length ? 0.985 : 0.915);
      const mx = Math.cos(am) * 1.58 * fm, my = cy + Math.sin(am) * 1.46 * fm;
      const mz = (z0 + z1) / 2 - 0.015;
      const rad = r === ringF.length ? 0.013 : 0.0095;
      faden(p, x0, y0, z0, mx, my, mz, rad, 'glas', NETZ_TINT);
      faden(p, mx, my, mz, x1, y1, z1, rad, 'glas', NETZ_TINT);
    }
  }
  // Baumelnder Faden an der gerissenen Stelle
  const [rx, ry, rz] = punkt(1, 0.78);
  faden(p, rx, ry, rz, rx + 0.14, ry - 0.42, rz + 0.05, 0.008, 'glas', NETZ_TINT);
  faden(p, rx + 0.14, ry - 0.42, rz + 0.05, rx + 0.05, ry - 0.78, rz + 0.1,
        0.008, 'glas', NETZ_TINT);
  p.add(new THREE.OctahedronGeometry(0.055, 0), 'glas', NETZ_TINT,
        hub[0], hub[1], hub[2]);                                 // Nabe
  for (let i = 0; i < 12; i++) {                                 // Tautropfen
    const [x, y, z] = punkt((i * 5) % SPEICHEN, ringF[i % ringF.length]);
    p.add(new THREE.OctahedronGeometry(0.02 + (i % 3) * 0.007, 0),
          'glas', NETZ_TINT, x, y - 0.02, z + 0.015);
  }
  // Eingesponnenes Beutebündel links unten
  p.sph(0.14, 'plain', 0xcfc8b8, -0.88, 1.12, 0.04, 0.82, 1.3, 0.82);
  faden(p, -0.88, 1.3, 0.04, -0.95, 1.62, 0.0, 0.008, 'glas', NETZ_TINT);
  // Spinne rechts unter der Mitte, Kopf nach unten, 8 Beine ans Netz
  const sx = 0.56, sy = 1.42, sz = 0.1;
  p.sph(0.175, 'plain', 0x35302c, sx + 0.05, sy + 0.13, sz, 0.95, 1.05, 1.3);
  p.sph(0.105, 'plain', 0x2a2622, sx - 0.03, sy - 0.1, sz + 0.02, 1, 0.9, 1.15);
  p.sph(0.07, 'plain', 0x6e3a2e, sx + 0.05, sy + 0.2, sz + 0.13, 1, 0.8, 0.6);
  for (const seite of [-1, 1]) for (let i = 0; i < 4; i++) {
    const ox = sx + seite * 0.1, oy = sy + 0.12 - i * 0.11;
    const kx = sx + seite * (0.42 + (i === 1 || i === 2 ? 0.14 : 0));
    const ky = oy + (i < 2 ? 0.34 - i * 0.1 : -0.28 - (i - 2) * 0.14);
    const fx = kx + seite * 0.3, fy = ky + (i < 2 ? 0.3 : -0.42);
    faden(p, ox, oy, sz, kx, ky, sz + 0.04, 0.017, 'plain', 0x2a2622);
    faden(p, kx, ky, sz + 0.04, fx, fy, 0.01, 0.012, 'plain', 0x2a2622);
  }
}

/** Lava-Oberfläche See: polar vernetzte Scheibe mit Relief (Blasen/
 *  Krustenwellen), Rand sinkt ins Krustenbett. Muster macht der Shader. */
function lavaSeeFlaeche(): THREE.BufferGeometry {
  const RINGE = 9, SEG = 36, R = 3.18;
  const pos: number[] = [0, 0.43, 0], uv: number[] = [0.5, 0.5], idx: number[] = [];
  for (let r = 1; r <= RINGE; r++) {
    const f = r / RINGE;
    for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * Math.PI * 2;
      const x = Math.cos(a) * R * f, z = Math.sin(a) * R * f;
      const welle = (0.035 * Math.sin(a * 3 + f * 5.2)
        + 0.024 * Math.sin(a * 7 - f * 9.1)) * Math.sin(Math.PI * Math.min(1, f + 0.12));
      pos.push(x, 0.42 - 0.12 * f * f * f + welle, z);
      uv.push(x / (2 * R) + 0.5, z / (2 * R) + 0.5);
    }
  }
  for (let s = 0; s < SEG; s++) idx.push(0, 1 + ((s + 1) % SEG), 1 + s);
  for (let r = 0; r < RINGE - 1; r++) {
    const i0 = 1 + r * SEG, i1 = i0 + SEG;
    for (let s = 0; s < SEG; s++) {
      const s1 = (s + 1) % SEG;
      idx.push(i0 + s, i1 + s1, i1 + s, i0 + s, i0 + s1, i1 + s1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Lava-Oberfläche Fluss: Segment 8,62 × 2,5 m, Mitte leicht gewölbt,
 *  Relief periodisch in X (Naht zum Nachbarsegment ohne Stufe). */
function lavaFlussFlaeche(): THREE.BufferGeometry {
  const NX = 44, NZ = 10, L = 8.62, B = 2.5;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let ix = 0; ix <= NX; ix++) {
    const x = -L / 2 + (ix / NX) * L;
    for (let iz = 0; iz <= NZ; iz++) {
      const z = -B / 2 + (iz / NZ) * B;
      const quer = 1 - (z / (B / 2)) ** 2;
      const welle = 0.03 * Math.sin((2 * Math.PI * 3 * x) / L + z * 2.1)
        + 0.02 * Math.sin((2 * Math.PI * 7 * x) / L - z * 3.7);
      pos.push(x, 0.33 + 0.075 * quer + welle * (0.4 + 0.6 * quer), z);
      uv.push(ix / NX, iz / NZ);
    }
  }
  for (let ix = 0; ix < NX; ix++) for (let iz = 0; iz < NZ; iz++) {
    const a = ix * (NZ + 1) + iz, b = a + NZ + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Dunkle Krustenplatten, die auf der Lava treiben (flache Brocken). */
function lavaPlatten(p: Parts, platten: [number, number, number, number][]): void {
  const farben = [0x241f1c, 0x2e2822, 0x1c1815, 0x2a211a];
  platten.forEach(([x, z, r, y], i) => {
    stein(p, r, 'plain', farben[i % farben.length], x, y, z,
          1.25, 0.13, 0.95, i * 1.37, 701 + i * 17);
  });
}

/** Glühende Blasen-Dome auf der Lava (Shader färbt sie hell). */
function lavaBlasen(p: Parts, blasen: [number, number, number, number][]): void {
  // Tint-Variante 0xff3800: noch im Marker-Bereich, Shader erkennt
  // daran die Dome und färbt sie heller als die Fläche (loader.ts).
  for (const [x, z, r, y] of blasen)
    p.sph(r, 'emissive', 0xff3800, x, y, z, 1, 0.42, 1);
}

/**
 * Fischerboot-Segel (v1.1.3): geblähte, segmentierte Fläche statt
 * flacher Tafel-Box. Gitter 12×9 (u: Mast→Heck, v: Fuß→Kopf) mit
 * Bauch zur Leeseite (+X, max. ~0,45 m), leichter Verwindung oben,
 * gewölbtem Achterliek und Fußrundung. Fünf Tuchbahnen: Nahtlinien
 * dunkler in den Vertex-Farben + leichte Wellen zwischen den Nähten
 * in der Geometrie + dünne Nahtkordeln (faden) auf beiden Seiten,
 * dazu Liektau an allen Kanten, rotes Fußband und ein Flicken.
 * Beidseitig gebaut (Vorder-/Rückseite + Kantenstreifen), weil das
 * 'plain'-Material einseitig ist – von Backbord darf kein Loch sein.
 * Vertex-Farben stehen direkt in der Geometrie, deshalb direkt in
 * p.list statt über p.add (das würde mit einem Tint überschreiben).
 * Maße wie die alte Box: z -2,02..0,42, y 2,18..5,10 (Mast z=0,55,
 * Baum y≈1,95) – Fußabdruck/Kollision unverändert.
 */
function segelFlaeche(p: Parts): void {
  const NU = 12, NV = 9, BAHNEN = 5;
  const punkt = (u: number, v: number, seite: number): [number, number, number] => {
    const zVorn = 0.42 - 0.08 * v;                       // Vorliek am Mast
    const zHinten = -2.02 + 0.38 * v - 0.12 * Math.sin(Math.PI * v);
    const z = zVorn + (zHinten - zVorn) * u;
    const bauchU = Math.pow(Math.sin(Math.PI * u), 0.8);
    const bauchV = Math.sin(Math.PI * (0.12 + 0.76 * v));
    let x = 0.04 + 0.40 * bauchU * bauchV
      + 0.018 * Math.sin(v * BAHNEN * Math.PI * 2) * Math.sin(Math.PI * u)
      + (v - 0.5) * u * 0.10;                            // Verwindung
    x += seite * 0.018;                                  // Tuchdicke
    const y = 2.18 + v * 2.92 + 0.10 * Math.sin(Math.PI * u) * (1 - v) * (1 - v);
    return [x, y, z];
  };
  const creme = new THREE.Color(0xd6c8ac);
  const rot = new THREE.Color(0x7e3a34);
  const farbe = (u: number, v: number): THREE.Color => {
    const bahn = Math.min(BAHNEN - 1, Math.floor(v * BAHNEN));
    // Jede Tuchbahn minimal anders getönt, Nahtlinie dunkler.
    let f = 0.93 + hash3(bahn, 4, 9, 733) * 0.09;
    const nahtAbstand = Math.abs(v * BAHNEN - Math.round(v * BAHNEN));
    if (nahtAbstand < 0.09) f *= 0.72 + nahtAbstand * 2.4;
    const c = (v < 0.16 ? rot : creme).clone().multiplyScalar(f);
    if (Math.abs(v - 0.16) < 0.012) c.multiplyScalar(0.7); // Band-Naht
    // Aufgenähter Flicken (grauer, mit dunklerem Rand).
    if (u > 0.56 && u < 0.78 && v > 0.52 && v < 0.72) {
      const rand = u < 0.585 || u > 0.755 || v < 0.545 || v > 0.695;
      c.setHex(0xd9cfb4).multiplyScalar(rand ? 0.68 : 0.92);
    }
    return c;
  };
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  // seite +1 = Leeseite (+X), -1 = Luvseite; Index-Offset je Seite.
  const offsets: number[] = [];
  for (const seite of [1, -1]) {
    offsets.push(pos.length / 3);
    for (let iv = 0; iv <= NV; iv++) {
      for (let iu = 0; iu <= NU; iu++) {
        const u = iu / NU, v = iv / NV;
        pos.push(...punkt(u, v, seite));
        uv.push(u, v);
        const c = farbe(u, v);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  const id = (seiteIdx: number, iu: number, iv: number) =>
    offsets[seiteIdx] + iv * (NU + 1) + iu;
  for (let iv = 0; iv < NV; iv++) {
    for (let iu = 0; iu < NU; iu++) {
      // Leeseite: Normale +X; Luvseite umgekehrt gewickelt.
      idx.push(id(0, iu, iv), id(0, iu + 1, iv), id(0, iu, iv + 1));
      idx.push(id(0, iu + 1, iv), id(0, iu + 1, iv + 1), id(0, iu, iv + 1));
      idx.push(id(1, iu, iv), id(1, iu, iv + 1), id(1, iu + 1, iv));
      idx.push(id(1, iu + 1, iv), id(1, iu, iv + 1), id(1, iu + 1, iv + 1));
    }
  }
  // Kantenstreifen rundum (schließt die Tuchdicke, kein offener Spalt).
  const randPunkte: [number, number][] = [];
  for (let iu = 0; iu <= NU; iu++) randPunkte.push([iu, 0]);
  for (let iv = 1; iv <= NV; iv++) randPunkte.push([NU, iv]);
  for (let iu = NU - 1; iu >= 0; iu--) randPunkte.push([iu, NV]);
  for (let iv = NV - 1; iv >= 1; iv--) randPunkte.push([0, iv]);
  for (let i = 0; i < randPunkte.length; i++) {
    const [au, av] = randPunkte[i];
    const [bu, bv] = randPunkte[(i + 1) % randPunkte.length];
    idx.push(id(0, au, av), id(1, au, av), id(0, bu, bv));
    idx.push(id(1, au, av), id(1, bu, bv), id(0, bu, bv));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  p.list.push({ geometry: g, materialKey: 'plain' });
  // Nahtkordeln auf beiden Seiten entlang der Bahn-Nähte.
  for (let b = 1; b < BAHNEN; b++) {
    const v = b / BAHNEN;
    for (const seite of [1, -1]) {
      for (let iu = 0; iu < 8; iu++) {
        const [ax, ay, az] = punkt(iu / 8, v, seite * 2.2);
        const [bx, by, bz] = punkt((iu + 1) / 8, v, seite * 2.2);
        faden(p, ax, ay, az, bx, by, bz, 0.011, 'plain', 0xc9b995);
      }
    }
  }
  // Liektau an Fuß, Achterliek, Kopf und Vorliek + Mastbändsel.
  const kante = (punkte: [number, number][], r: number, hex: number) => {
    for (let i = 0; i + 1 < punkte.length; i++) {
      const [ax, ay, az] = punkt(punkte[i][0], punkte[i][1], 0);
      const [bx, by, bz] = punkt(punkte[i + 1][0], punkte[i + 1][1], 0);
      faden(p, ax, ay, az, bx, by, bz, r, 'plain', hex);
    }
  };
  const laengs = (v: number): [number, number][] =>
    Array.from({ length: 9 }, (_, i) => [i / 8, v]);
  const quer = (u: number): [number, number][] =>
    Array.from({ length: 8 }, (_, i) => [u, i / 7]);
  kante(laengs(0), 0.017, 0xb8a888);
  kante(laengs(1), 0.017, 0xb8a888);
  kante(quer(1), 0.017, 0xb8a888);
  kante(quer(0), 0.017, 0xb8a888);
  for (const v of [0.15, 0.5, 0.85]) {
    const [x, y, z] = punkt(0, v, 0);
    faden(p, x, y, z, 0, y, 0.55, 0.012, 'plain', 0x8a7a5c);
  }
}

// ---------- Katalog ----------

export const CATALOG: Record<string, CatalogEntry> = {
  haus: {
    name: 'Fachwerkhaus', category: 'Gebäude', footprint: 4.1, height: 6.4,
    enterable: true, raum: { w: 7, d: 6 }, interiorLight: [2.3, 1.1, -1.9],
    build() {
      const p = new Parts();
      schale(p, {
        w: 7, d: 6, wandTop: 3.6, mat: 'plaster', hex: 0xd8c8ac,
        tuer: { at: -1.6, w: 1.25, h: 2.25 },
        fensterVorn: [{ at: 0.1, y: 2.2 }, { at: 1.7, y: 2.2 }],
        fensterHinten: [{ at: -1.8, y: 2.2 }, { at: 1.8, y: 2.2 }],
        fensterLinks: [{ at: 0, y: 2.2 }], fensterRechts: [{ at: 0, y: 2.2 }],
        sockel: { h: 0.5, mat: 'stone', hex: 0x8f8a82 },
        boden: { mat: 'planks', hex: 0x9a7a54 },
      });
      fachwerkBalken(p, 7, 3.1, 6, -1.6, 1.45);
      p.prism(8.2, 2.6, 7.2, 'roof', 0x8a4a38, 0, 3.6, 0);              // Dach
      p.box(0.3, 0.24, 7.3, 'planks', HOLZ_DUNKEL, 0, 6.24, 0);         // Firstbalken
      tuerOffen(p, -1.6, 3.0, 0, 1.25, 2.25);
      fenster(p, 1.7, 2.2, 3.02); fenster(p, 0.1, 2.2, 3.02);
      fenster(p, -1.8, 2.2, -3.02, Math.PI); fenster(p, 1.8, 2.2, -3.02, Math.PI);
      fenster(p, 3.52, 2.2, 0, Math.PI / 2); fenster(p, -3.52, 2.2, 0, -Math.PI / 2);
      fenster(p, 0, 4.6, 3.62, 0, 0.55, 0.7);                           // Giebelfenster
      schornstein(p, 2.2, 5.6, -1.2);
      p.box(1.6, 0.18, 0.9, 'stone', 0xa39d94, -1.6, 0.09, 3.7);        // Stufe
      // Innenraum: Kamin, Tisch, Bett, Regal
      deckenbalken(p, 0, 0, 7, 6, 3.42);
      kamin(p, 2.3, -2.42, 0);
      teppich(p, 0.5, 0.4, 0, 2.8, 2.0);
      tisch(p, 0.5, -0.5, 0, 1.8, 1.0);
      stuhl(p, 0.0, 0.35, Math.PI); stuhl(p, 1.05, 0.35, Math.PI);
      stuhl(p, 0.5, -1.35, 0);
      kerze(p, 0.5, 0.81, -0.5);
      bett(p, -2.55, -1.55, 0, 0x5c7247);
      regal(p, -3.08, 0.9, Math.PI / 2, 1.7);
      truhe(p, 2.75, 2.05, 0);
      kisteInnen(p, -2.85, 2.15, 0.3, 0.62);
      return ende(p, 'haus');
    },
  },
  haus2: {
    name: 'Stadthaus (zweistöckig)', category: 'Gebäude', footprint: 4.6, height: 9.2,
    enterable: true, raum: { w: 8, d: 7 }, interiorLight: [3.1, 1.1, -1.6],
    build() {
      const p = new Parts();
      schale(p, {
        w: 8, d: 7, wandTop: 3.7, mat: 'brick', hex: 0xc4a08a,
        tuer: { at: 0, w: 1.4, h: 2.5 },
        fensterVorn: [{ at: -2.6, y: 2.2 }, { at: 2.6, y: 2.2 }],
        fensterHinten: [{ at: -2.4, y: 2.2 }, { at: 2.4, y: 2.2 }],
        fensterLinks: [{ at: 0, y: 2.2 }], fensterRechts: [{ at: 1.4, y: 2.2 }],
        sockel: { h: 0.5, mat: 'stone', hex: 0x87827a },
        boden: { mat: 'planks', hex: 0x8a6c48 },
      });
      p.box(8.3, 0.28, 7.3, 'planks', HOLZ_DUNKEL, 0, 3.82, 0);         // Gesims (= EG-Decke)
      p.box(7.8, 2.9, 6.8, 'plaster', 0xd3c3a4, 0, 5.4, 0);             // OG Putz
      fachwerkBalken(p, 7.8, 2.9, 6.8);
      p.prism(9.2, 3.1, 8.2, 'roof', 0x3a444e, 0, 6.85, 0);             // Schieferdach
      p.box(0.3, 0.24, 8.3, 'planks', HOLZ_DUNKEL, 0, 9.98, 0);
      tuerOffen(p, 0, 3.5, 0, 1.4, 2.5);
      p.box(2.4, 0.16, 1.1, 'planks', HOLZ, 0, 2.85, 3.9, { rx: 0.32 }); // Vordach
      fenster(p, -2.6, 2.2, 3.52); fenster(p, 2.6, 2.2, 3.52);
      fenster(p, -2.6, 5.5, 3.42); fenster(p, 0, 5.5, 3.42); fenster(p, 2.6, 5.5, 3.42);
      fenster(p, -2.4, 5.5, -3.42, Math.PI); fenster(p, 2.4, 5.5, -3.42, Math.PI);
      fenster(p, 3.92, 5.5, 0, Math.PI / 2); fenster(p, -3.92, 5.5, 0, -Math.PI / 2);
      // Balkon OG vorn
      p.box(3.4, 0.16, 1.1, 'planks', HOLZ, 0, 4.05, 3.95);
      p.box(3.4, 0.1, 0.1, 'planks', HOLZ_DUNKEL, 0, 4.95, 4.45);
      for (let i = -3; i <= 3; i++) p.box(0.08, 0.85, 0.08, 'planks', HOLZ_DUNKEL, i * 0.52, 4.55, 4.45);
      schornstein(p, -2.6, 8.9, -1.4);
      p.box(2, 0.18, 1, 'stone', 0xa39d94, 0, 0.09, 4.1);
      fenster(p, -2.4, 2.2, -3.52, Math.PI); fenster(p, 2.4, 2.2, -3.52, Math.PI);
      fenster(p, -4.02, 2.2, 0, -Math.PI / 2); fenster(p, 4.02, 2.2, 1.4, Math.PI / 2);
      // Innenraum EG: Gaststube mit Theke, Tischen und Kamin
      deckenbalken(p, 0, 0, 8, 7, 3.52);
      theke(p, -0.6, -2.75, 0, 4.6);
      regal(p, -0.6, -3.22, 0, 3.4);
      kamin(p, 3.55, -1.6, -Math.PI / 2);
      tisch(p, -2.4, 0.9, 0, 1.5, 0.95);
      stuhl(p, -2.85, 1.75, Math.PI); stuhl(p, -1.95, 1.75, Math.PI);
      stuhl(p, -2.4, 0.05, 0);
      kerze(p, -2.4, 0.81, 0.9);
      tisch(p, 2.35, 1.15, 0, 1.5, 0.95);
      stuhl(p, 1.9, 2.0, Math.PI); stuhl(p, 2.8, 2.0, Math.PI);
      bank(p, 2.35, 0.3, 0, 1.5);
      fassInnen(p, -3.45, -2.7); fassInnen(p, -3.45, -1.8);
      teppich(p, 0, 1.6, 0, 2.2, 2.6, 0x6e3a4a);
      return ende(p, 'haus2');
    },
  },
  kirche: {
    name: 'Kirche', category: 'Gebäude', footprint: 6.2, height: 17,
    enterable: true, raum: { cz: 1.7, w: 9, d: 22.8 }, interiorLight: [0, 1.7, -5.6],
    build() {
      const p = new Parts();
      // Kirchenschiff: Wände mit hohen Glasfenstern, Durchgang zum Turm vorn
      schale(p, {
        w: 9, d: 15, wandTop: 7.1, mat: 'stone', hex: 0xb5aea2, t: 0.45,
        tuer: { at: 0, w: 2.2, h: 3.6 },
        fensterHinten: [{ at: 0, y: 4.4, w: 1.4, h: 3.4 }],
        fensterLinks: [-5, -1.7, 1.7, 5].map((at) => ({ at, y: 4.1, w: 0.95, h: 2.9 })),
        fensterRechts: [-5, -1.7, 1.7, 5].map((at) => ({ at, y: 4.1, w: 0.95, h: 2.9 })),
        sockel: { h: 0.6, mat: 'stone', hex: 0x7e7a72 },
        boden: { mat: 'plain', hex: 0x8d8880 },
      });
      p.prism(10.2, 3.6, 16.2, 'roof', 0x3d4754, 0, 7.1, 0);
      // Turm vorn (+Z) als Vorhalle: Portal offen, Durchgang ins Schiff
      schale(p, {
        w: 4.6, d: 4.6, cz: 8.6, wandTop: 12, mat: 'stone', hex: 0xa8a195, t: 0.45,
        tuer: { at: 0, w: 1.8, h: 3.2 },
        fensterVorn: [{ at: 0, y: 9.6, w: 1.1, h: 2.2 }],
        fensterHinten: [{ at: 0, y: 1.8, w: 2.2, h: 3.6 }],
        sockel: { h: 0.6, mat: 'stone', hex: 0x7e7a72 },
        boden: { mat: 'plain', hex: 0x8d8880 },
      });
      p.box(5.2, 0.5, 5.2, 'stone', 0x8f8a82, 0, 12.2, 8.6);
      p.cone(3.6, 5.2, 'roof', 0x38434f, 0, 15.05, 8.6, 4, { ry: Math.PI / 4 });
      p.sph(0.32, 'plain', 0xc9a227, 0, 17.9, 8.6);
      p.box(0.12, 1.1, 0.12, 'plain', 0xc9a227, 0, 18.5, 8.6);          // Kreuz
      p.box(0.7, 0.12, 0.12, 'plain', 0xc9a227, 0, 18.62, 8.6);
      fenster(p, 0, 9.6, 10.92, 0, 1.1, 2.2);                           // Turmfenster
      p.cyl(0.95, 0.95, 0.14, 'plain', 0xe8e2d2, 0, 11.1, 10.95, 20, { rx: Math.PI / 2 }); // Uhr
      p.box(0.09, 0.75, 0.06, 'plain', 0x22201e, 0, 11.32, 11.05);
      p.box(0.6, 0.09, 0.06, 'plain', 0x22201e, 0.24, 11.1, 11.05);
      tuerDoppelOffen(p, 0, 10.9, 0, 1.8, 3.2, 0x4c3520);               // Portal offen
      for (const z of [-5, -1.7, 1.7, 5]) {                             // hohe Fenster
        fenster(p, 4.52, 4.1, z, Math.PI / 2, 0.95, 2.9);
        fenster(p, -4.52, 4.1, z, -Math.PI / 2, 0.95, 2.9);
      }
      fenster(p, 0, 4.4, -7.52, Math.PI, 1.4, 3.4);                     // Chorfenster
      for (const sx of [-1, 1]) for (const z of [-6.8, 6.8]) {          // Strebepfeiler
        p.box(0.9, 4.6, 0.9, 'stone', 0x99938a, sx * 4.8, 2.3, z);
        p.colliders.push({ x: sx * 4.8, z, w: 0.9, d: 0.9 });
      }
      // Innenraum: Bänke, Mittelgang, Altar, Kerzen, Turmdecke über der Vorhalle
      p.box(4.2, 0.16, 4.2, 'planks', 0x7d5c3d, 0, 6.6, 8.6, { innen: true });
      deckenbalken(p, 0, 0, 9, 15, 6.85);
      teppich(p, 0, -0.6, 0, 1.9, 12.5, 0x7a2e35);
      for (const z of [4.2, 2.2, 0.2, -1.8]) {
        kirchenbank(p, -2.45, z, 0, 3.1);
        kirchenbank(p, 2.45, z, 0, 3.1);
      }
      altar(p, 0, -6.15, 0);
      for (const sx of [-1, 1]) {
        p.cyl(0.07, 0.16, 1.35, 'plain', 0x3c4046, sx * 1.9, 0.78, -5.3, 8, { innen: true });
        kerze(p, sx * 1.9, 1.46, -5.3);
        p.colliders.push({ x: sx * 1.9, z: -5.3, r: 0.2 });
      }
      truhe(p, -3.7, -6.4, 0.2);
      regal(p, 3.95, 5.6, -Math.PI / 2, 1.6);
      return ende(p, 'kirche');
    },
  },
  turm: {
    name: 'Wachturm', category: 'Befestigung', footprint: 2.7, height: 13.5,
    enterable: true, raum: { r: 2.82 }, interiorLight: [-1.1, 1.3, -0.9],
    build() {
      const p = new Parts();
      // Unterer Ring mit Türlücke, darüber der Schaft (Boden = Decke der Stube)
      ringWand(p, 2.82, 0, 3.5, 'stone', 0xa39d92, 1.3, 2.4, 14);
      bodenScheibe(p, 2.62, 'planks', 0x8a6c48);
      p.cyl(2.5, 2.72, 6.0, 'stone', 0xa39d92, 0, 6.5, 0, 14);
      p.cyl(2.92, 2.92, 0.28, 'stone', 0x8f8a82, 0, 3.56, 0, 14);       // Band über der Stube
      p.cyl(3.1, 2.7, 1.1, 'stone', 0x8f8a82, 0, 10.05, 0, 14);         // Kranz
      for (let i = 0; i < 10; i++) {                                    // Zinnen
        const a = (i / 10) * Math.PI * 2;
        p.box(0.85, 0.85, 0.4, 'stone', 0x99938a, Math.sin(a) * 2.95, 11.0, Math.cos(a) * 2.95, { ry: a });
      }
      p.cone(3.3, 3.4, 'roof', 0x7a4232, 0, 12.9, 0, 14);
      p.sph(0.22, 'plain', 0xc9a227, 0, 14.75, 0);
      p.box(0.08, 1.5, 0.08, 'planks', HOLZ_DUNKEL, 0, 15.3, 0);        // Fahnenmast
      p.box(1.15, 0.62, 0.05, 'plain', 0x8e2f35, 0.6, 15.75, 0);        // Fahne
      tuerOffen(p, 0, 2.82, 0, 1.3, 2.4);
      fenster(p, 0, 6.4, 2.56, 0, 0.55, 1.0);
      fenster(p, 2.56, 7.8, 0, Math.PI / 2, 0.55, 1.0);
      fenster(p, -2.56, 5.2, 0, -Math.PI / 2, 0.55, 1.0);
      // Wachstube: Tisch, Bett, Kisten, Leiter nach oben
      p.cyl(2.6, 2.6, 0.14, 'planks', 0x7d5c3d, 0, 3.4, 0, 16, { innen: true });
      tisch(p, -1.1, -0.9, 0.4, 1.35, 0.85);
      stuhl(p, -0.55, -0.15, Math.PI + 0.4);
      kerze(p, -1.1, 0.81, -0.9);
      bett(p, 1.35, -1.05, 0.5, 0x4a5a6e);
      kisteInnen(p, 1.75, 1.05, 0.3, 0.66);
      fassInnen(p, -1.95, 0.95);
      leiter(p, -2.05, -0.35, -Math.PI / 2, 3.3);
      return ende(p, 'turm');
    },
  },
  mauer: {
    name: 'Stadtmauer (Segment)', category: 'Befestigung', footprint: 2.4, height: 5.2,
    verbindbar: 8.6,
    build() {
      // Segmentlänge 8,6 m = Abstand der Segmente in der Welt. Geometrie
      // füllt sie exakt (+2 cm Überlappung): keine Lücke, Endkappen liegen
      // im Nachbarn versteckt, Zinnen laufen periodisch durch (6 je
      // Segment, Versatz halbe Periode) – die Reihe wirkt wie ein Stück.
      const p = new Parts();
      p.box(8.62, 4.4, 1.7, 'stone', 0xa8a195, 0, 2.2, 0);
      p.box(8.62, 0.35, 2.3, 'stone', 0x8f8a82, 0, 4.55, 0);            // Wehrgang
      p.box(8.62, 0.14, 1.9, 'planks', HOLZ, 0, 4.78, 0);
      for (let i = 0; i < 6; i++)                                       // Zinnen vorn
        p.box(0.8, 0.75, 0.38, 'stone', 0x99938a, -3.583 + i * (8.6 / 6), 5.2, 0.92);
      p.box(8.62, 0.55, 0.3, 'stone', 0x99938a, 0, 5.1, -0.95);         // Rückbrüstung
      // Kollision exakt als Mauer-Box (vorher Kreis: Enden waren durchlässig)
      p.colliders.push({ x: 0, z: 0, w: 8.6, d: 1.7 });
      return ende(p, 'mauer');
    },
  },
  tor: {
    name: 'Stadttor', category: 'Befestigung', footprint: 0, height: 8.6,
    build() {
      const p = new Parts();
      for (const sx of [-1, 1]) {
        p.box(2.4, 7.6, 2.6, 'stone', 0xa39d92, sx * 3.4, 3.8, 0);      // Pfeiler
        p.box(2.9, 0.5, 3.1, 'stone', 0x8f8a82, sx * 3.4, 7.85, 0);
        p.cone(2.2, 2.2, 'roof', 0x7a4232, sx * 3.4, 9.2, 0, 4, { ry: Math.PI / 4 });
        fenster(p, sx * 3.4, 5.6, 1.32, 0, 0.5, 0.9);
        // Offene Torflügel nach innen geklappt
        p.box(2.1, 3.6, 0.16, 'planks', 0x5d3f27, sx * 2.15, 1.8, -1.5, { ry: sx * 1.15 });
        p.box(2.1, 0.3, 0.2, 'plain', 0x2e2a26, sx * 2.15, 2.9, -1.5, { ry: sx * 1.15 });
      }
      p.box(9.4, 1.9, 2.7, 'stone', 0xa8a195, 0, 6.9, 0);               // Torbogen-Balken
      p.prism(10.4, 1.7, 3.6, 'roof', 0x7a4232, 0, 7.85, 0, { ry: Math.PI / 2 });
      p.box(1.5, 1.1, 0.14, 'plain', 0x8e2f35, 0, 6.9, 1.42);           // Wappenschild
      p.box(1.1, 0.75, 0.16, 'plain', 0xc9a227, 0, 6.9, 1.43);
      for (let i = 0; i < 7; i++)                                       // Fallgitter-Zähne oben
        p.box(0.12, 0.85, 0.12, 'plain', 0x2e2a26, -1.8 + i * 0.6, 5.55, 0.9);
      // Pfeiler + offene Torflügel kollidieren, Durchgang in der Mitte frei
      for (const sx of [-1, 1]) {
        p.colliders.push({ x: sx * 3.4, z: 0, w: 2.4, d: 2.6 });
        p.colliders.push({ x: sx * 2.15, z: -1.5, w: 2.1, d: 0.22, ry: sx * 1.15 });
      }
      return ende(p, 'tor');
    },
  },
  baum: {
    name: 'Laubbaum', category: 'Natur', footprint: 0.55, height: 7.5,
    build() {
      const p = new TreeParts();
      p.wurzeln(0.42, 0x5d4630);
      p.limb(0, -0.1, 0, 0.12, 2.2, 0.05, 0.46, 0.3, 'planks', 0x6b4f36);
      p.limb(0.12, 2.1, 0.05, 0.3, 3.6, 0.1, 0.29, 0.17, 'planks', 0x6b4f36);
      p.limb(0.22, 3.1, 0.08, 1.5, 4.4, 0.55, 0.16, 0.07, 'planks', 0x654a33);
      p.limb(0.18, 3.3, 0.06, -1.35, 4.6, -0.4, 0.15, 0.07, 'planks', 0x654a33);
      p.limb(0.28, 3.55, 0.1, 0.45, 5.0, -0.9, 0.13, 0.06, 'planks', 0x654a33);
      p.limb(1.5, 4.4, 0.55, 2.1, 5.2, 0.9, 0.07, 0.035, 'planks', 0x5d4630);
      p.limb(-1.35, 4.6, -0.4, -1.9, 5.4, -0.7, 0.07, 0.035, 'planks', 0x5d4630);
      krone(p, 0.25, 5.6, 0.05, 2.05, 0x2f5226, 0x5c7f3e, 11);
      return p.list;
    },
  },
  kiefer: {
    name: 'Kiefer', category: 'Natur', footprint: 0.5, height: 10,
    build() {
      const p = new TreeParts();
      p.wurzeln(0.38, 0x54402e);
      p.limb(0, -0.1, 0, 0.25, 3.4, 0.1, 0.4, 0.24, 'planks', 0x5f4632);
      p.limb(0.25, 3.3, 0.1, 0.55, 6.4, 0.2, 0.23, 0.12, 'planks', 0x5f4632);
      p.limb(0.4, 5.2, 0.16, 2.0, 6.1, 0.7, 0.11, 0.05, 'planks', 0x57402e);
      p.limb(0.34, 5.7, 0.14, -1.7, 6.6, -0.5, 0.1, 0.05, 'planks', 0x57402e);
      p.limb(0.48, 6.2, 0.19, 0.7, 7.6, -1.3, 0.09, 0.04, 'planks', 0x57402e);
      // Schirmkrone aus flachen Clustern (kein Kegel)
      p.laub(2.3, 0x24402c, 0x3f6840, 21, 0.55, 7.6, 0.2, 1.15, 0.42, 1.05);
      p.laub(1.55, 0x24402c, 0x466e44, 34, 2.15, 6.9, 0.85, 1.1, 0.45, 1);
      p.laub(1.45, 0x203a28, 0x3c623e, 47, -1.75, 7.3, -0.6, 1.1, 0.45, 1);
      p.laub(1.3, 0x24402c, 0x3f6840, 59, 0.75, 8.15, -1.25, 1.05, 0.45, 1);
      p.laub(1.15, 0x2a4a30, 0x4e7448, 71, 0.45, 8.6, 0.35, 1, 0.5, 0.95);
      return p.list;
    },
  },
  fels: {
    name: 'Felsbrocken', category: 'Natur', footprint: 1.5, height: 2.2,
    build() {
      const p = new Parts();
      const g = new THREE.IcosahedronGeometry(1.55, 0);
      g.scale(1.15, 0.78, 0.95);
      p.add(scaleUv(g, 1.6, 1.6), 'stone', 0xcfccc2, 0, 0.95, 0, { ry: 0.6 });
      const g2 = new THREE.IcosahedronGeometry(0.85, 0);
      g2.scale(1, 0.75, 1.1);
      p.add(scaleUv(g2, 1, 1), 'stone', 0xdbd7cc, 1.35, 0.45, 0.55, { ry: 2.1 });
      const g3 = new THREE.IcosahedronGeometry(0.55, 0);
      p.add(g3, 'stone', 0xbdb9ae, -1.25, 0.3, 0.8, { ry: 1.2 });
      return p.list;
    },
  },
  lehmgrube: {
    name: 'Lehmgrube (Lehm abbauen)', category: 'Natur', footprint: 2.2, height: 1.4,
    build() {
      const p = new Parts();
      // Sichtbare Lehmgrube (v1.7.2): ausgehobene Mulde mit braunen
      // Lehmwänden, Lehmhaufen, Schaufel, Eimern und Holzstegen.
      // Sammel-Knoten hängt an diesem Objekt (sammeln.ts: lehm).
      p.cyl(2.6, 2.9, 0.3, 'dirt', 0x6e5138, 0, 0.12, 0, 14);          // Grubenrand
      p.cyl(2.1, 1.7, 0.5, 'dirt', 0x7d5a3c, 0, 0.32, 0, 14);          // Lehmwand
      p.cyl(1.55, 1.55, 0.12, 'plain', 0x5d4630, 0, 0.42, 0, 14);      // feuchter Grund
      p.cyl(0.9, 0.9, 0.08, 'plain', 0x4a5a58, 0.3, 0.5, 0.2, 12);     // Pfütze
      for (const [x, z, s] of [[2.3, 1.1, 0.85], [-2.2, 1.4, 0.7], [1.6, -2.2, 0.95], [-1.8, -1.9, 0.6]] as const) {
        p.cone(s, s * 0.9, 'dirt', 0x8a6544, x, 0.35 + s * 0.4, z, 10); // Lehmhaufen
        p.sph(s * 0.45, 'plain', 0x75543a, x + s * 0.5, 0.42, z + 0.3, 1, 0.7, 1);
      }
      for (let i = 0; i < 5; i++)                                       // Holzsteg in die Grube
        p.box(1.1, 0.09, 0.34, 'planks', HOLZ, -0.4 + i * 0.18, 0.62 - i * 0.07, 1.85 - i * 0.3);
      p.cyl(0.04, 0.04, 1.8, 'planks', HOLZ, 1.9, 0.95, -0.8, 6, { rz: 0.55 }); // Schaufel
      p.box(0.34, 0.46, 0.07, 'plain', 0x8a929c, 2.42, 0.28, -0.8, { rz: 0.3 });
      p.cyl(0.3, 0.24, 0.5, 'planks', 0x8a6844, -2.5, 0.55, -0.4, 10); // Eimer voll Lehm
      p.cyl(0.27, 0.27, 0.1, 'plain', 0x7d5a3c, -2.5, 0.82, -0.4, 10);
      p.cyl(0.3, 0.24, 0.5, 'planks', 0x7d5c3d, -2.85, 0.55, 0.25, 10);
      p.box(0.14, 1.6, 0.14, 'planks', HOLZ_DUNKEL, 2.7, 0.8, 2.2);    // Schild
      p.box(1.1, 0.48, 0.09, 'planks', 0x9a7a52, 2.7, 1.45, 2.2, { ry: -0.5 });
      p.colliders.push({ x: 0, z: 0, r: 1.15 });
      return ende(p, 'lehmgrube');
    },
  },
  lampe: {
    name: 'Straßenlaterne', category: 'Deko', footprint: 0.28, height: 3.6,
    build() {
      const p = new Parts();
      p.cyl(0.3, 0.42, 0.5, 'stone', 0x8f8a82, 0, 0.25, 0, 8);
      p.cyl(0.07, 0.1, 2.7, 'plain', 0x2b2e33, 0, 1.8, 0, 8);
      p.box(0.52, 0.66, 0.52, 'emissive', 0xffd9a0, 0, 3.35, 0);
      p.box(0.62, 0.09, 0.62, 'plain', 0x2b2e33, 0, 3.03, 0);
      p.cone(0.52, 0.45, 'plain', 0x2b2e33, 0, 3.9, 0, 4, { ry: Math.PI / 4 });
      p.sph(0.09, 'plain', 0xc9a227, 0, 4.18, 0);
      return p.list;
    },
  },
  brunnen: {
    name: 'Marktbrunnen', category: 'Deko', footprint: 2.0, height: 3.4,
    build() {
      const p = new Parts();
      p.cyl(2.0, 2.15, 0.95, 'stone', 0xa39d92, 0, 0.48, 0, 14);
      p.cyl(1.78, 1.78, 0.1, 'plain', 0x2a5568, 0, 0.98, 0, 14);        // Wasser (über dem Rand sichtbar)
      p.cyl(2.14, 2.05, 0.2, 'stone', 0x8f8a82, 0, 0.92, 0, 14);        // Rand
      for (const sx of [-1, 1]) p.box(0.22, 2.5, 0.22, 'planks', HOLZ_DUNKEL, sx * 1.55, 1.9, 0);
      p.cyl(0.11, 0.11, 3.3, 'planks', HOLZ, 0, 2.95, 0, 8, { rz: Math.PI / 2 }); // Welle
      p.prism(4.3, 1.15, 2.7, 'roof', 0x7a4232, 0, 3.25, 0, { ry: Math.PI / 2 });
      p.box(0.05, 0.85, 0.05, 'plain', 0x3a342c, 0, 2.5, 0);            // Seil
      p.cyl(0.26, 0.2, 0.42, 'planks', HOLZ, 0, 1.95, 0, 10);           // Eimer
      return p.list;
    },
  },
  kiste: {
    name: 'Holzkiste', category: 'Deko', footprint: 0.72, height: 1.05,
    build() {
      const p = new Parts();
      p.box(1.05, 1.05, 1.05, 'planks', 0x9a7a52, 0, 0.53, 0);
      for (const y of [0.1, 0.95]) {
        p.box(1.13, 0.16, 1.13, 'planks', HOLZ_DUNKEL, 0, y, 0);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.16, 1.1, 0.16, 'planks', HOLZ_DUNKEL, sx * 0.5, 0.55, sz * 0.5);
      p.box(1.3, 0.14, 0.2, 'planks', HOLZ_DUNKEL, 0, 0.53, 0.55, { rz: 0.72 });
      return p.list;
    },
  },
  fass: {
    name: 'Fass', category: 'Deko', footprint: 0.52, height: 1.1,
    build() {
      const p = new Parts();
      p.cyl(0.42, 0.42, 1.05, 'planks', 0x8a6844, 0, 0.53, 0, 12);
      p.cyl(0.475, 0.475, 0.5, 'planks', 0x96754e, 0, 0.53, 0, 12);     // Bauch
      for (const y of [0.16, 0.53, 0.9])
        p.cyl(0.49, 0.49, 0.09, 'plain', 0x33302c, 0, y, 0, 12);        // Reifen
      p.cyl(0.4, 0.4, 0.06, 'planks', 0xa37f55, 0, 1.07, 0, 12);
      return p.list;
    },
  },
  zaun: {
    name: 'Holzzaun (Segment)', category: 'Deko', footprint: 1.3, height: 1.25,
    verbindbar: 4.1,
    build() {
      // Segmentlänge 4,1 m: Pfosten periodisch (4 je Segment, kein
      // Doppelpfosten an der Naht), Riegel füllen die Länge + Überlappung.
      const p = new Parts();
      for (let i = 0; i < 4; i++) {
        const x = -1.5375 + i * 1.025;
        p.box(0.16, 1.25, 0.16, 'planks', HOLZ_DUNKEL, x, 0.62, 0);
        p.cone(0.15, 0.24, 'planks', HOLZ_DUNKEL, x, 1.36, 0, 4, { ry: Math.PI / 4 });
      }
      p.box(4.12, 0.16, 0.09, 'planks', HOLZ, 0, 0.98, 0.1);
      p.box(4.12, 0.16, 0.09, 'planks', HOLZ, 0, 0.48, 0.1);
      p.colliders.push({ x: 0, z: 0, w: 4.1, d: 0.28 });
      return ende(p, 'zaun');
    },
  },
  marktstand: {
    name: 'Marktstand', category: 'Deko', footprint: 2.1, height: 3.1,
    build() {
      const p = new Parts();
      p.box(3.6, 1.05, 1.5, 'planks', HOLZ, 0, 0.53, 0.35);             // Theke
      p.box(3.8, 0.12, 1.7, 'planks', 0x9a7a52, 0, 1.12, 0.35);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.16, 2.9, 0.16, 'planks', HOLZ_DUNKEL, sx * 1.85, 1.45, sz * 1.05);
      // Gestreifte Markise (rot/weiß), leicht geneigt
      for (let i = 0; i < 6; i++)
        p.box(0.72, 0.07, 2.9, 'plain', i % 2 ? 0xd9cbb2 : 0x7e3a34,
              -1.8 + i * 0.72, 3.05, 0, { rx: 0.18 });
      p.box(4.3, 0.34, 0.06, 'plain', 0x7e3a34, 0, 2.72, 1.42);         // Volant
      // Waren: Kisten + bunte Kugeln (Obst)
      p.box(0.8, 0.4, 0.8, 'planks', 0x9a7a52, -1.2, 1.38, 0.35);
      p.box(0.8, 0.4, 0.8, 'planks', 0x9a7a52, 0.1, 1.38, 0.35);
      p.box(0.8, 0.4, 0.8, 'planks', 0x9a7a52, 1.35, 1.38, 0.35);
      const obst = [0xb04a3c, 0xc98a3e, 0x6d8a44];
      for (let k = 0; k < 3; k++)
        for (let i = 0; i < 5; i++)
          p.sph(0.14, 'plain', obst[k], -1.45 + k * 1.28 + (i % 3) * 0.26,
                1.68 + Math.floor(i / 3) * 0.2, 0.2 + (i % 2) * 0.3);
      p.cyl(0.34, 0.28, 0.7, 'planks', 0x8a6844, -2.25, 0.35, 0.9, 10); // Fass daneben
      // Theke + Pfosten kollidieren, dahinter kann der Händler stehen
      p.colliders.push({ x: 0, z: 0.35, w: 3.6, d: 1.5 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.colliders.push({ x: sx * 1.85, z: sz * 1.05, r: 0.14 });
      p.colliders.push({ x: -2.25, z: 0.9, r: 0.38 });
      return ende(p, 'marktstand');
    },
  },
  schmiede: {
    name: 'Schmiede', category: 'Gebäude', footprint: 2.8, height: 4.6,
    enterable: true, raum: { w: 5.6, d: 4.6 }, interiorLight: [-1.5, 1.2, -0.2],
    build() {
      const p = new Parts();
      p.box(5.6, 0.16, 4.6, 'cobble', 0x9b978f, 0, 0.08, 0);           // Bodenplatte
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        p.box(0.26, 3.1, 0.26, 'planks', HOLZ_DUNKEL, sx * 2.55, 1.9, sz * 2.0);
        p.colliders.push({ x: sx * 2.55, z: sz * 2.0, r: 0.2 });
      }
      p.prism(6.4, 1.7, 5.4, 'roof', 0x6e4a3a, 0, 3.45, 0);
      p.box(2.0, 1.5, 1.5, 'stone', 0x8d8880, -1.5, 1.1, -1.1);         // Esse
      p.box(1.1, 0.85, 0.3, 'plain', 0x241d18, -1.5, 0.95, -0.32);      // Feuerloch
      p.box(0.85, 0.55, 0.2, 'emissive', 0xff8c3a, -1.5, 0.85, -0.28);  // Glut
      p.box(0.7, 2.4, 0.7, 'brick', 0xa87f6d, -1.5, 3.6, -1.1);         // Schornstein
      p.box(0.9, 0.2, 0.9, 'stone', 0x8f8a82, -1.5, 4.85, -1.1);
      p.colliders.push({ x: -1.5, z: -1.1, w: 2.0, d: 1.5 });
      // Amboss auf Baumstumpf
      p.cyl(0.42, 0.48, 0.65, 'planks', 0x6e4f33, 0.6, 0.68, 0.3, 10);
      p.box(1.15, 0.34, 0.42, 'plain', 0x3c4046, 0.6, 1.18, 0.3);
      p.cone(0.2, 0.65, 'plain', 0x3c4046, 1.42, 1.18, 0.3, 8, { rz: -Math.PI / 2 });
      p.colliders.push({ x: 0.6, z: 0.3, r: 0.58 });
      // Werkbank + Fässer + Waffengestell
      p.box(2.4, 0.16, 0.9, 'planks', HOLZ, 1.6, 1.05, -1.6);
      p.box(2.2, 0.85, 0.7, 'planks', 0x7d5c3d, 1.6, 0.55, -1.6);
      p.colliders.push({ x: 1.6, z: -1.6, w: 2.4, d: 0.9 });
      p.cyl(0.42, 0.42, 1.0, 'planks', 0x8a6844, 2.5, 0.85, 1.2, 12);   // Wasserfass
      p.cyl(0.38, 0.38, 0.08, 'plain', 0x2e5f73, 2.5, 1.36, 1.2, 12);
      p.colliders.push({ x: 2.5, z: 1.2, r: 0.46 });
      for (let i = 0; i < 3; i++)                                       // Schwerter im Gestell
        p.box(0.07, 1.25, 0.16, 'plain', 0xb9c2cc, -2.5 + i * 0.35, 1.0, 1.75, { rz: 0.16 });
      p.box(1.3, 0.12, 0.3, 'planks', HOLZ_DUNKEL, -2.15, 0.45, 1.8);
      p.colliders.push({ x: -2.15, z: 1.8, w: 1.3, d: 0.4 });
      // Ruheecke des Schmieds (innen, wird nah gezeichnet)
      bett(p, 1.55, 1.55, Math.PI / 2, 0x5a4a3a);
      truhe(p, -0.4, -1.85, 0);
      return ende(p, 'schmiede');
    },
  },
  // ---------- Stufe 2: Wald, Hafen, Ruinen (bestehende Typen unverändert) ----------
  'haus-klein': {
    name: 'Hütte', category: 'Gebäude', footprint: 2.9, height: 5.2,
    enterable: true, raum: { w: 4.8, d: 4.0 }, interiorLight: [1.85, 1.1, 0.75],
    build() {
      const p = new Parts();
      schale(p, {
        w: 4.8, d: 4.0, wandTop: 2.9, mat: 'planks', hex: 0xa87f57,
        tuer: { at: -1.1, w: 1.1, h: 2.05 },
        fensterVorn: [{ at: 1.25, y: 1.85, w: 0.6, h: 0.75 }],
        fensterHinten: [{ at: -1.2, y: 1.85, w: 0.6, h: 0.75 }],
        fensterLinks: [{ at: 0.3, y: 1.85, w: 0.6, h: 0.75 }],
        fensterRechts: [{ at: 0, y: 1.85, w: 0.6, h: 0.75 }],
        sockel: { h: 0.4, mat: 'stone', hex: 0x8f8a82 },
        boden: { mat: 'planks', hex: 0x8a6c48 },
      });
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.24, 2.6, 0.24, 'planks', HOLZ_DUNKEL, sx * 2.4, 1.65, sz * 2.0);
      p.prism(5.9, 1.8, 5.0, 'thatch', 0xa68d58, 0, 2.9, 0);            // Strohdach
      p.box(0.26, 0.2, 5.1, 'thatch', 0xa9873f, 0, 4.72, 0);
      tuerOffen(p, -1.1, 2.0, 0, 1.1, 2.05);
      fenster(p, 1.25, 1.85, 2.02, 0, 0.6, 0.75);
      fenster(p, 2.42, 1.85, 0, Math.PI / 2, 0.6, 0.75);
      fenster(p, -1.2, 1.85, -2.02, Math.PI, 0.6, 0.75);
      fenster(p, -2.42, 1.85, 0.3, -Math.PI / 2, 0.6, 0.75);
      schornstein(p, 1.5, 4.15, -0.9);
      p.box(1.7, 0.16, 0.85, 'planks', HOLZ, -1.1, 0.08, 2.55);        // Stufe
      p.cyl(0.34, 0.3, 0.75, 'planks', 0x8a6844, 2.05, 0.38, 2.3, 10);  // Eimer
      // Innenraum: Bett, Tisch, kleiner Kamin, Regal
      deckenbalken(p, 0, 0, 4.8, 4.0, 2.72);
      bett(p, -1.55, -0.85, 0, 0x8e5a34);
      tisch(p, 0.85, -1.05, 0, 1.35, 0.85);
      stuhl(p, 0.85, -0.25, Math.PI);
      kerze(p, 0.85, 0.81, -1.05);
      kamin(p, 2.02, 0.75, -Math.PI / 2);
      regal(p, -0.15, -1.72, 0, 1.35);
      truhe(p, -1.95, 0.9, Math.PI / 2);
      return ende(p, 'haus-klein');
    },
  },
  scheune: {
    name: 'Scheune', category: 'Gebäude', footprint: 4.9, height: 7.4,
    enterable: true, raum: { w: 8.8, d: 6.8 }, interiorLight: [0, 2.1, 0.6],
    build() {
      const p = new Parts();
      schale(p, {
        w: 8.8, d: 6.8, wandTop: 4.25, mat: 'planks', hex: 0x9c5a41,
        tuer: { at: 0, w: 3.4, h: 3.3 },
        fensterHinten: [{ at: -2.6, y: 2.7, w: 0.65, h: 0.85 },
                       { at: 2.6, y: 2.7, w: 0.65, h: 0.85 }],
        fensterLinks: [{ at: 1.4, y: 2.7, w: 0.65, h: 0.85 }],
        fensterRechts: [{ at: -1.4, y: 2.7, w: 0.65, h: 0.85 }],
        sockel: { h: 0.45, mat: 'stone', hex: 0x87827a },
        boden: { mat: 'plain', hex: 0x7a6a52 },
      });
      for (let i = -3; i <= 3; i++) {                                   // Ständer (nicht im Tor)
        if (Math.abs(i * 1.35) < 1.9) continue;
        p.box(0.26, 3.9, 0.18, 'planks', HOLZ_DUNKEL, i * 1.35, 2.35, 3.45);
      }
      p.prism(10.1, 3.0, 8.0, 'thatch', 0x9c814f, 0, 4.25, 0);
      p.box(0.3, 0.24, 8.1, 'thatch', 0x9c7c3c, 0, 7.28, 0);
      tuerDoppelOffen(p, 0, 3.4, 0, 3.4, 3.3, 0x6e4530);                // Scheunentor offen
      fenster(p, 0, 5.15, 4.02, 0, 0.75, 0.9);                          // Heuboden-Luke
      fenster(p, 4.42, 2.7, -1.4, Math.PI / 2, 0.65, 0.85);
      fenster(p, -4.42, 2.7, 1.4, -Math.PI / 2, 0.65, 0.85);
      fenster(p, -2.6, 2.7, -3.42, Math.PI, 0.65, 0.85);
      fenster(p, 2.6, 2.7, -3.42, Math.PI, 0.65, 0.85);
      p.box(3.2, 0.18, 1.4, 'stone', 0xa39d94, 0, 0.09, 4.2);           // Rampe/Platte
      // Innenraum: Heuballen, Kisten, Stallabteil, Heuboden mit Leiter
      deckenbalken(p, 0, 0, 8.8, 6.8, 4.05);
      p.box(8.0, 0.14, 1.9, 'planks', 0x8a6844, 0, 2.75, -2.35, { innen: true }); // Heuboden
      for (const x of [-3.4, -1.2, 1.2, 3.4])
        p.box(0.18, 2.75, 0.18, 'planks', HOLZ_DUNKEL, x, 1.38, -1.5, { innen: true });
      leiter(p, 2.6, -1.15, Math.PI, 2.8);
      for (const [x, z, ry] of [[-3.3, -2.2, 0.3], [-2.2, -2.5, 1.2], [3.5, 2.2, 0.7]] as const) {
        p.cyl(0.72, 0.72, 1.15, 'plain', 0xa68d58, x, 0.82, z, 12,
              { rz: Math.PI / 2, ry, innen: true });
        p.colliders.push({ x, z, r: 0.8 });
      }
      kisteInnen(p, 3.7, -2.5, 0.2, 0.85);
      kisteInnen(p, 2.75, -2.65, -0.15, 0.7);
      fassInnen(p, -3.85, 2.45); fassInnen(p, -3.0, 2.6);
      // Stallabteil links mit Zaun und Stroh
      for (let i = 0; i < 4; i++)
        p.box(0.12, 1.05, 0.12, 'planks', HOLZ_DUNKEL, -4.0 + i * 0.85, 0.62, 0.6, { innen: true });
      p.box(2.7, 0.12, 0.08, 'planks', HOLZ, -2.72, 1.05, 0.6, { innen: true });
      p.box(2.7, 0.12, 0.08, 'planks', HOLZ, -2.72, 0.55, 0.6, { innen: true });
      p.colliders.push({ x: -2.72, z: 0.6, w: 2.7, d: 0.18 });
      p.box(2.4, 0.22, 2.2, 'plain', 0xa08a56, -2.9, 0.2, -0.75, { innen: true }); // Stroh
      // Laterne am Mittelbalken
      p.box(0.3, 0.4, 0.3, 'plain', 0xffd9a0, 0, 2.6, 0.6, { innen: true });
      p.box(0.05, 1.3, 0.05, 'plain', 0x2b2e33, 0, 3.45, 0.6, { innen: true });
      truhe(p, 3.9, 0.4, -Math.PI / 2);
      return ende(p, 'scheune');
    },
  },
  windmuehle: {
    name: 'Windmühle', category: 'Gebäude', footprint: 3.1, height: 15,
    enterable: true, raum: { r: 2.8 }, interiorLight: [1.45, 1.35, 0.95],
    build() {
      const p = new Parts();
      // Sockel-Ring + unterer Turmring mit Türlücke, darüber konischer Schaft
      ringWand(p, 3.02, 0, 0.7, 'stone', 0x8f8a82, 1.5, 0.7, 16);
      ringWand(p, 2.8, 0.7, 3.4, 'plaster', 0xcdbb9c, 1.25, 2.3, 16);
      bodenScheibe(p, 2.62, 'planks', 0x8a6c48);
      p.cyl(2.15, 2.62, 5.2, 'plaster', 0xcdbb9c, 0, 6.0, 0, 14);       // Schaft oben
      p.cyl(2.5, 2.3, 0.45, 'planks', HOLZ_DUNKEL, 0, 8.75, 0, 14);     // Galerie
      p.cone(2.85, 3.3, 'thatch', 0xb28c46, 0, 10.6, 0, 14);            // Strohkegel
      p.sph(0.24, 'plain', 0xc9a227, 0, 12.45, 0);
      tuerOffen(p, 0, 2.8, 0, 1.25, 2.3);
      fenster(p, 0, 4.6, 2.48, 0, 0.55, 0.8);
      fenster(p, 2.32, 6.6, 0.9, Math.PI / 2.6, 0.55, 0.8);
      fenster(p, -2.5, 3.2, -0.6, -Math.PI / 1.8, 0.55, 0.8);
      // Flügelkreuz vorn (+Z), Achse bei y=10.2
      p.cyl(0.34, 0.34, 1.1, 'planks', HOLZ_DUNKEL, 0, 10.2, 2.35, 10, { rx: Math.PI / 2 });
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + i * Math.PI / 2;
        const dx = Math.cos(a), dy = Math.sin(a);
        p.box(0.18, 5.6, 0.14, 'planks', HOLZ_DUNKEL, dx * 2.7, 10.2 + dy * 2.7, 2.85, { rz: a - Math.PI / 2 });
        p.box(1.25, 4.3, 0.07, 'plain', 0xd6c8ac, dx * 3.35 - dy * 0.62, 10.2 + dy * 3.35 + dx * 0.62, 2.8, { rz: a - Math.PI / 2 });
        for (let k = 0; k < 4; k++)
          p.box(1.3, 0.1, 0.1, 'planks', HOLZ, dx * (1.8 + k * 1.05) - dy * 0.62, 10.2 + dy * (1.8 + k * 1.05) + dx * 0.62, 2.86, { rz: a - Math.PI / 2 });
      }
      p.box(0.14, 3.4, 0.14, 'planks', HOLZ_DUNKEL, 0, 7.6, -3.1, { rx: 0.5 }); // Sterz-Balken
      // Innenraum: Mühlstein, Mehlsäcke, Tisch, Leiter
      p.cyl(2.58, 2.58, 0.14, 'planks', 0x7d5c3d, 0, 3.3, 0, 16, { innen: true });
      muhlstein(p, -0.55, -1.15, 0.3);
      saecke(p, 1.55, -1.35);
      tisch(p, 1.45, 0.95, -0.5, 1.25, 0.8);
      kerze(p, 1.45, 0.81, 0.95);
      fassInnen(p, -2.0, 0.85);
      leiter(p, -2.15, -0.5, -Math.PI / 2, 3.2);
      return ende(p, 'windmuehle');
    },
  },
  'brunnen-klein': {
    name: 'Ziehbrunnen (klein)', category: 'Deko', footprint: 1.15, height: 3.4,
    build() {
      const p = new Parts();
      p.cyl(1.05, 1.18, 0.85, 'moss', 0x9aa08e, 0, 0.43, 0, 12);
      p.cyl(0.88, 0.88, 0.08, 'plain', 0x1e3d4a, 0, 0.82, 0, 12);
      p.cyl(1.16, 1.08, 0.16, 'stone', 0x8f8a82, 0, 0.88, 0, 12);
      for (const sx of [-1, 1]) p.box(0.18, 2.15, 0.18, 'planks', HOLZ_DUNKEL, sx * 1.0, 1.45, 0);
      p.cyl(0.09, 0.09, 2.2, 'planks', HOLZ, 0, 2.35, 0, 8, { rz: Math.PI / 2 });
      p.prism(2.9, 0.85, 1.9, 'thatch', 0xa08a56, 0, 2.55, 0, { ry: Math.PI / 2 });
      p.box(0.04, 0.7, 0.04, 'plain', 0x3a342c, 0, 1.95, 0);
      p.cyl(0.2, 0.16, 0.34, 'planks', HOLZ, 0, 1.45, 0, 10);
      p.cyl(0.3, 0.34, 0.55, 'planks', 0x8a6844, 1.35, 0.28, 0.75, 10); // Eimer daneben
      return p.list;
    },
  },
  'eiche-alt': {
    name: 'Alte Eiche', category: 'Natur', footprint: 0.95, height: 11.5,
    build() {
      const p = new TreeParts();
      p.wurzeln(0.85, 0x54402e, 6);
      p.limb(0, -0.15, 0, 0.18, 2.6, 0.08, 0.95, 0.62, 'planks', 0x5e4630);
      p.limb(0.18, 2.5, 0.08, 0.42, 4.6, 0.15, 0.6, 0.36, 'planks', 0x5e4630);
      p.limb(0.35, 4.0, 0.13, 2.3, 5.9, 0.8, 0.3, 0.13, 'planks', 0x57402e);
      p.limb(0.3, 4.3, 0.12, -2.1, 6.2, -0.7, 0.28, 0.12, 'planks', 0x57402e);
      p.limb(0.42, 4.55, 0.15, 0.7, 6.8, -1.7, 0.24, 0.1, 'planks', 0x57402e);
      p.limb(0.38, 4.4, 0.14, -0.5, 6.4, 1.8, 0.22, 0.1, 'planks', 0x57402e);
      p.limb(2.3, 5.9, 0.8, 3.2, 7.0, 1.2, 0.12, 0.05, 'planks', 0x54402e);
      p.limb(-2.1, 6.2, -0.7, -3.0, 7.3, -1.1, 0.11, 0.05, 'planks', 0x54402e);
      krone(p, 0.35, 8.0, 0.1, 3.0, 0x2c4d24, 0x56763a, 101);
      p.laub(0.8, 0x3d5c2e, 0x71924c, 131, 0.78, 2.4, 0.6, 0.6, 1.2, 0.6); // Moos
      return p.list;
    },
  },
  birke: {
    name: 'Birke', category: 'Natur', footprint: 0.42, height: 9.5,
    build() {
      const p = new TreeParts();
      p.wurzeln(0.3, 0x8a8578, 4);
      p.limb(0, -0.1, 0, 0.14, 3.2, 0.06, 0.3, 0.18, 'plain', 0xe9e6da);
      p.limb(0.14, 3.1, 0.06, 0.34, 5.6, 0.12, 0.17, 0.09, 'plain', 0xe9e6da);
      for (const y of [0.7, 1.55, 2.6, 3.6, 4.55]) {
        const t = y / 5.6;
        p.cyl(0.3 - t * 0.17, 0.31 - t * 0.17, 0.15, 'plain', 0x2e2c28,
          0.14 * Math.min(1, y / 3.2) + Math.max(0, y - 3.2) * 0.08, y, 0.05, 9);
      }
      p.limb(0.3, 5.2, 0.11, 1.35, 6.5, 0.55, 0.08, 0.035, 'plain', 0xdfdccf);
      p.limb(0.26, 5.45, 0.1, -1.1, 6.8, -0.4, 0.07, 0.035, 'plain', 0xdfdccf);
      // Hängende, helle Krone
      p.laub(1.7, 0x4a7038, 0x7a9a54, 201, 0.3, 7.3, 0.1, 0.92, 1.12, 0.9);
      p.laub(1.15, 0x527a3e, 0x82a05a, 214, 1.45, 6.6, 0.6, 0.9, 1.05, 0.9);
      p.laub(1.05, 0x446a34, 0x749452, 227, -1.15, 6.9, -0.45, 0.9, 1.05, 0.9);
      p.laub(0.95, 0x527a3e, 0x8aa862, 239, 0.35, 8.6, -0.15, 0.85, 1, 0.85);
      return p.list;
    },
  },
  tanne: {
    name: 'Tanne', category: 'Natur', footprint: 0.5, height: 11.5,
    build() {
      const p = new TreeParts();
      p.wurzeln(0.4, 0x4c3a2a);
      p.limb(0, -0.1, 0, 0.06, 4.5, 0.03, 0.42, 0.22, 'planks', 0x54402e);
      p.limb(0.06, 4.4, 0.03, 0.12, 9.8, 0.06, 0.21, 0.05, 'planks', 0x54402e);
      // Etagen aus flachen, unregelmäßigen Nadel-Clustern (hängende Zweige)
      const etagen: [number, number][] = [
        [2.0, 2.5], [3.3, 2.25], [4.6, 2.0], [5.9, 1.72], [7.1, 1.42], [8.2, 1.1], [9.2, 0.78],
      ];
      etagen.forEach(([y, r], i) => {
        const dx = (hash3(i, 3, 5, 301) - 0.5) * 0.35;
        const dz = (hash3(i, 8, 2, 301) - 0.5) * 0.35;
        p.laub(r, 0x1e3d2a, 0x365e3e, 301 + i * 17, dx, y, dz, 1.12, 0.34, 1.05);
        p.laub(r * 0.62, 0x22452e, 0x3e6842, 401 + i * 19,
          dx + r * 0.55, y - 0.22, dz + r * 0.3, 1.05, 0.36, 1);
        p.laub(r * 0.55, 0x1c3826, 0x33583a, 501 + i * 23,
          dx - r * 0.6, y - 0.18, dz - r * 0.28, 1.05, 0.36, 1);
      });
      p.laub(0.5, 0x2a5236, 0x46704a, 601, 0.12, 10.15, 0.06, 0.8, 1.15, 0.8);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.13;
        p.sph(0.12, 'plain', 0x6e4f33, Math.sin(a) * 1.5, 2.9 + (i % 3) * 1.1, Math.cos(a) * 1.5, 0.8, 1.5, 0.8);
      }
      return p.list;
    },
  },
  busch: {
    name: 'Busch', category: 'Natur', footprint: 0.75, height: 1.8,
    verbindbar: 1.7, // als Hecke aneinander rastbar, Kronen überlappen
    build() {
      const p = new TreeParts();
      p.laub(0.95, 0x2c4d26, 0x4f7038, 701, 0, 0.82, 0, 1.18, 0.78, 1.08);
      p.laub(0.66, 0x33572b, 0x587a40, 714, 0.78, 0.62, 0.38, 1.05, 0.8, 1);
      p.laub(0.6, 0x27451f, 0x4a6c34, 727, -0.74, 0.68, -0.32, 1.05, 0.8, 1);
      p.laub(0.52, 0x3a6130, 0x5f7f42, 739, 0.12, 1.28, -0.28, 1, 0.8, 0.95);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.83;
        p.sph(0.045, 'plain', 0x6e2a33, Math.sin(a) * 0.98, 0.78 + (i % 3) * 0.3, Math.cos(a) * 0.92);
      }
      return p.list;
    },
  },
  blumenbeet: {
    name: 'Blumenbeet', category: 'Natur', footprint: 0.85, height: 0.75,
    build() {
      const p = new Parts();
      p.cyl(1.35, 1.5, 0.34, 'dirt', 0x7a5c3e, 0, 0.17, 0, 14);
      for (let i = 0; i < 10; i++) {                                    // Randsteine
        const a = (i / 10) * Math.PI * 2;
        p.sph(0.24, 'moss', 0x9aa08e, Math.sin(a) * 1.45, 0.16, Math.cos(a) * 1.45, 1.15, 0.7, 0.9);
      }
      p.sph(0.95, 'plain', 0x406334, 0, 0.42, 0, 1.25, 0.45, 1.25);     // Grünpolster
      const farben = [0xb45f68, 0xcfa14e, 0xd8d2c4, 0x8e62a8, 0xb04a3c];
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4, r = 0.35 + (i % 4) * 0.28;
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        p.cyl(0.025, 0.03, 0.34, 'plain', 0x3f6e30, x, 0.55, z, 5);
        p.sph(0.11, 'plain', farben[i % farben.length], x, 0.76, z, 1, 0.75, 1);
      }
      return p.list;
    },
  },
  pilze: {
    name: 'Pilzgruppe', category: 'Natur', footprint: 0.45, height: 0.85,
    build() {
      const p = new Parts();
      p.cyl(0.85, 1.0, 0.16, 'moss', 0x677a48, 0, 0.08, 0, 12);         // Moospolster
      const stellen: [number, number, number][] = [[0, 0, 1], [0.55, 0.3, 0.72], [-0.5, 0.35, 0.6], [0.25, -0.5, 0.5], [-0.35, -0.4, 0.42]];
      for (const [x, z, s] of stellen) {
        p.cyl(0.11 * s, 0.15 * s, 0.5 * s, 'plain', 0xe6dcc4, x, 0.32 * s, z, 8);
        p.sph(0.34 * s, 'plain', 0x8e352c, x, 0.62 * s, z, 1, 0.55, 1); // Kappe
        p.sph(0.06 * s, 'plain', 0xf2ead6, x + 0.13 * s, 0.76 * s, z + 0.08 * s);
        p.sph(0.045 * s, 'plain', 0xf2ead6, x - 0.16 * s, 0.72 * s, z - 0.05 * s);
      }
      return p.list;
    },
  },
  baumstumpf: {
    name: 'Baumstumpf', category: 'Natur', footprint: 0.68, height: 0.95,
    build() {
      const p = new Parts();
      p.cyl(0.58, 0.74, 0.85, 'planks', 0x6e5138, 0, 0.43, 0, 11);
      p.cyl(0.57, 0.57, 0.07, 'planks', 0xc9a877, 0, 0.88, 0, 11);      // Schnittfläche
      p.cyl(0.38, 0.38, 0.08, 'planks', 0x9a7a52, 0, 0.89, 0, 11);      // Jahresring
      p.cyl(0.18, 0.18, 0.09, 'planks', 0xc9a877, 0, 0.9, 0, 11);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + 0.5;
        p.box(1.05, 0.3, 0.38, 'planks', 0x6e5138, Math.sin(a) * 0.72, 0.15, Math.cos(a) * 0.72, { ry: a, rz: 0.15 });
      }
      p.sph(0.42, 'moss', 0x5a7240, 0.5, 0.42, 0.42, 0.7, 0.85, 0.7);
      p.cyl(0.05, 0.07, 0.24, 'plain', 0xe6dcc4, -0.48, 0.3, 0.5, 7);   // Pilz am Stumpf
      p.sph(0.16, 'plain', 0x9c6a44, -0.48, 0.46, 0.5, 1, 0.55, 1);
      return p.list;
    },
  },
  steinkreis: {
    name: 'Steinkreis', category: 'Ruinen', footprint: 0, height: 3.1,
    build() {
      const p = new Parts();
      // Fußabdruck 0: Mitte ist echt offen/begehbar (wie Tor-Durchgang).
      p.cyl(2.1, 2.3, 0.18, 'moss', 0x8d9682, 0, 0.09, 0, 16);          // Altarplatte
      p.box(1.7, 0.55, 1.0, 'moss', 0x99a18e, 0, 0.45, 0, { ry: 0.35 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const h = 2.1 + ((i * 37) % 10) / 10;                           // 2.1..3.0, deterministisch
        p.box(0.95, h, 0.55, 'moss', i % 2 ? 0x8d9682 : 0x9aa48e,
              Math.sin(a) * 4.3, h / 2, Math.cos(a) * 4.3, { ry: a, rz: (i % 3 - 1) * 0.045 });
      }
      p.box(1.5, 0.5, 0.8, 'moss', 0x848e7a, 3.1, 0.25, 2.6, { ry: 0.9 }); // umgefallener Stein
      return p.list;
    },
  },
  'ruine-mauer': {
    name: 'Ruinenmauer', category: 'Ruinen', footprint: 2.2, height: 4.9,
    verbindbar: 8.6, // weltbasierte UVs + Editor-Rastung wie Stadtmauer
    build() {
      const p = new Parts();
      // Gebrochene Mauer entlang X mit Fensteröffnung in der Mitte
      p.box(2.6, 4.3, 0.9, 'moss', 0x9aa08e, -2.9, 2.15, 0);
      p.box(1.7, 3.1, 0.9, 'moss', 0x8d9682, -0.85, 1.55, 0);
      p.box(2.4, 1.15, 0.9, 'moss', 0x99a18e, 1.15, 0.58, 0);           // unter dem Fenster
      p.box(1.1, 2.5, 0.9, 'moss', 0x8d9682, 2.85, 1.25, 0);
      p.box(0.9, 1.5, 0.9, 'moss', 0x848e7a, 3.9, 0.75, 0.15, { ry: 0.12 });
      p.box(2.3, 0.75, 0.95, 'moss', 0x9aa48e, 1.2, 3.55, 0, { rz: -0.06 }); // Sturz über Fenster
      p.box(1.0, 0.7, 0.95, 'moss', 0x8d9682, -3.6, 4.55, 0, { rz: 0.1 });
      for (let i = 0; i < 6; i++)                                       // Schutt
        p.sph(0.34 + (i % 3) * 0.13, 'moss', 0x8d9682, -3.4 + i * 1.35, 0.22, 0.95 + (i % 2) * 0.55, 1.2, 0.65, 0.95);
      p.sph(0.75, 'plain', 0x44683a, -2.2, 3.9, 0.3, 1.25, 0.55, 0.8);  // Bewuchs oben
      p.sph(0.55, 'plain', 0x3a5c30, 2.9, 2.45, -0.25, 1.1, 0.5, 0.75);
      // Kollision auf den Mauersegmenten (Fensterloch bleibt zu: Brüstung)
      p.colliders.push(
        { x: -2.9, z: 0, w: 2.6, d: 0.9 }, { x: -0.85, z: 0, w: 1.7, d: 0.9 },
        { x: 1.15, z: 0, w: 2.4, d: 0.9 }, { x: 2.85, z: 0, w: 1.1, d: 0.9 },
        { x: 3.9, z: 0.15, w: 0.9, d: 0.95, ry: 0.12 });
      return ende(p, 'ruine-mauer');
    },
  },
  'ruine-saeule': {
    name: 'Ruinensäule', category: 'Ruinen', footprint: 0.95, height: 4.3,
    build() {
      const p = new Parts();
      p.box(1.7, 0.45, 1.7, 'moss', 0x8d9682, 0, 0.23, 0);
      p.cyl(0.72, 0.8, 0.4, 'moss', 0x99a18e, 0, 0.65, 0, 12);
      p.cyl(0.55, 0.63, 2.9, 'moss', 0xa4ab98, 0, 2.3, 0, 12);          // Schaft (abgebrochen)
      for (let i = 0; i < 8; i++) {                                     // Kanneluren-Andeutung
        const a = (i / 8) * Math.PI * 2;
        p.box(0.09, 2.85, 0.09, 'moss', 0x8d9682, Math.sin(a) * 0.6, 2.3, Math.cos(a) * 0.6, { ry: a });
      }
      p.box(0.85, 0.55, 0.8, 'moss', 0x99a18e, 0.12, 3.95, -0.05, { ry: 0.3, rz: 0.07 }); // Bruchkante
      p.cyl(0.56, 0.56, 1.5, 'moss', 0x9aa48e, 1.65, 0.56, 0.7, 12, { rz: Math.PI / 2, ry: 0.5 }); // gefallene Trommel
      p.box(1.25, 0.4, 1.25, 'moss', 0x8d9682, -1.5, 0.2, 0.9, { ry: 0.45 }); // Kapitell am Boden
      p.sph(0.5, 'plain', 0x44683a, -0.55, 0.35, -0.55, 1.2, 0.6, 1);
      return p.list;
    },
  },
  'ruine-bogen': {
    name: 'Ruinenbogen', category: 'Ruinen', footprint: 0, height: 6,
    build() {
      const p = new Parts();
      // Fußabdruck 0: Durchgang unter dem Bogen ist echt offen (wie Stadttor).
      for (const sx of [-1, 1]) {
        p.box(1.35, 3.6, 1.15, 'moss', 0x99a18e, sx * 2.35, 1.8, 0);
        p.box(1.65, 0.45, 1.4, 'moss', 0x8d9682, sx * 2.35, 0.23, 0);
        p.box(1.6, 0.4, 1.35, 'moss', 0xa4ab98, sx * 2.35, 3.78, 0);
      }
      for (let i = 0; i < 7; i++) {                                     // Bogen aus Keilsteinen
        const a = Math.PI * (0.08 + i * 0.14);
        p.box(1.05, 0.85, 1.1, 'moss', i % 2 ? 0x9aa48e : 0x8d9682,
              Math.cos(a) * 2.35, 3.95 + Math.sin(a) * 1.55, 0, { rz: a - Math.PI / 2 });
      }
      p.box(0.8, 0.6, 0.9, 'moss', 0x848e7a, 3.6, 0.3, 1.15, { ry: 0.7 }); // Schutt
      p.sph(0.42, 'moss', 0x8d9682, -3.5, 0.24, 0.95, 1.2, 0.65, 0.95);
      p.sph(0.65, 'plain', 0x44683a, 2.35, 4.25, 0.25, 1.15, 0.5, 0.8);
      for (const sx of [-1, 1])
        p.colliders.push({ x: sx * 2.35, z: 0, w: 1.65, d: 1.4 });
      return ende(p, 'ruine-bogen');
    },
  },
  grabstein: {
    name: 'Grabstein', category: 'Ruinen', footprint: 0.5, height: 1.75,
    build() {
      const p = new Parts();
      p.box(1.15, 0.28, 0.75, 'moss', 0x848e7a, 0, 0.14, 0);
      p.box(0.92, 1.05, 0.2, 'moss', 0x9aa48e, 0, 0.78, -0.12, { rx: -0.05 });
      p.cyl(0.46, 0.46, 0.2, 'moss', 0x9aa48e, 0, 1.3, -0.17, 12, { rx: Math.PI / 2 - 0.05 }); // Rundkopf
      p.box(0.1, 0.55, 0.06, 'moss', 0x767f6e, 0, 0.92, 0.0);          // Kreuz-Relief
      p.box(0.36, 0.1, 0.06, 'moss', 0x767f6e, 0, 1.0, 0.0);
      p.sph(0.55, 'plain', 0x3a5c30, 0, 0.2, 0.42, 1.35, 0.42, 0.8);   // Grabhügel-Grün
      p.sph(0.09, 'plain', 0xd8d2c4, -0.3, 0.38, 0.5);
      p.sph(0.08, 'plain', 0xb45f68, 0.28, 0.36, 0.55);
      return p.list;
    },
  },
  steg: {
    name: 'Hafensteg', category: 'Hafen', footprint: 0, height: 3,
    build() {
      const p = new Parts();
      // Fußabdruck 0: Deck ist begehbar (Längsachse Z, Front +Z = Wasserende).
      p.box(2.5, 0.22, 9.0, 'planks', 0x84643f, 0, 1.12, 0);            // Deck
      for (let i = 0; i < 7; i++)
        p.box(2.56, 0.07, 0.5, 'planks', HOLZ_DUNKEL, 0, 1.25, -3.9 + i * 1.3);
      for (const sx of [-1, 1]) for (const z of [-4.1, -1.4, 1.4, 4.1])
        p.cyl(0.17, 0.2, 2.3, 'planks', 0x5d4430, sx * 1.12, 0.05, z, 8); // Pfähle ins Wasser
      for (const sx of [-1, 1]) {                                       // Poller
        p.cyl(0.15, 0.18, 0.55, 'plain', 0x2b2e33, sx * 1.0, 1.5, 3.9, 8);
        p.cyl(0.15, 0.18, 0.55, 'plain', 0x2b2e33, sx * 1.0, 1.5, -3.9, 8);
      }
      p.cyl(0.3, 0.26, 0.7, 'planks', 0x8a6844, -0.75, 1.58, -2.6, 10); // Fass auf dem Steg
      p.box(0.8, 0.55, 0.8, 'planks', 0x9a7a52, 0.7, 1.5, 1.9);         // Kiste
      p.box(0.09, 1.15, 0.09, 'planks', HOLZ_DUNKEL, 1.08, 1.8, 4.25);  // Laternenpfahl
      p.box(0.34, 0.42, 0.34, 'emissive', 0xffd9a0, 1.08, 2.52, 4.25);
      p.cone(0.34, 0.3, 'plain', 0x2b2e33, 1.08, 2.86, 4.25, 4, { ry: Math.PI / 4 });
      return p.list;
    },
  },
  boot: {
    name: 'Fischerboot', category: 'Hafen', footprint: 2.3, height: 6.2,
    build() {
      const p = new Parts();
      // Bug zeigt +Z. Rumpf aus Boden, Bordwänden und V-förmigem Bug.
      p.box(2.3, 0.55, 5.4, 'planks', 0x7d5c3d, 0, 0.62, -0.5);
      for (const sx of [-1, 1]) {
        p.box(0.22, 1.0, 5.6, 'planks', 0x8e4a38, sx * 1.22, 1.15, -0.5, { rz: sx * 0.16 });
        p.box(0.3, 0.16, 5.7, 'planks', HOLZ_DUNKEL, sx * 1.32, 1.68, -0.5, { rz: sx * 0.16 });
        p.box(0.22, 1.0, 2.3, 'planks', 0x8e4a38, sx * 0.72, 1.15, 3.05, { ry: sx * 0.52, rz: sx * 0.16 });
      }
      p.box(2.55, 1.05, 0.24, 'planks', 0x8e4a38, 0, 1.15, -3.32);      // Heckspiegel
      p.box(2.2, 0.14, 0.7, 'planks', HOLZ, 0, 1.28, -2.2);             // Sitzbänke
      p.box(2.2, 0.14, 0.7, 'planks', HOLZ, 0, 1.28, 0.9);
      p.cyl(0.09, 0.13, 4.6, 'planks', HOLZ_DUNKEL, 0, 3.55, 0.55, 8);  // Mast
      p.cyl(0.06, 0.06, 3.1, 'planks', HOLZ_DUNKEL, 0, 1.95, -0.85, 7, { rx: Math.PI / 2 - 0.1 }); // Baum
      segelFlaeche(p); // Segel: gebläht/segmentiert mit Nähten (v1.1.3)
      p.box(0.05, 0.42, 0.85, 'plain', 0x8e2f35, 0, 5.95, 0.15);        // Wimpel
      p.cyl(0.34, 0.28, 0.62, 'planks', 0x8a6844, -0.62, 1.2, -2.85, 10); // Fass im Heck
      p.sph(0.52, 'plain', 0x9aa48e, 0.55, 1.12, 1.85, 1, 0.55, 1.25);  // Netzballen
      p.box(0.12, 1.15, 0.34, 'planks', HOLZ, 0, 0.75, -3.62, { rx: 0.25 }); // Ruderblatt
      return p.list;
    },
  },
  kran: {
    name: 'Hafenkran', category: 'Hafen', footprint: 2.4, height: 9.7,
    build() {
      const p = new Parts();
      p.cyl(1.7, 1.95, 0.8, 'stone', 0x8f8a82, 0, 0.4, 0, 12);         // Sockel
      p.box(2.5, 0.5, 2.5, 'planks', HOLZ_DUNKEL, 0, 1.0, 0);           // Drehkranz
      for (const sx of [-1, 1])                                         // A-Bock
        p.box(0.34, 6.4, 0.34, 'planks', HOLZ_DUNKEL, sx * 0.95, 4.1, -0.4, { rz: sx * 0.17 });
      p.box(2.3, 0.3, 0.3, 'planks', HOLZ_DUNKEL, 0, 6.9, -0.4);
      p.box(0.36, 8.6, 0.36, 'planks', 0x7d5c3d, 0, 6.15, 1.85, { rx: 0.72 }); // Ausleger nach +Z
      p.box(0.1, 5.6, 0.1, 'plain', 0x3a342c, 0, 7.35, 1.55, { rx: -0.62 });   // Abspannseil
      p.cyl(0.55, 0.55, 0.5, 'planks', HOLZ, 0, 1.75, -1.05, 12, { rz: Math.PI / 2 }); // Winde
      p.box(0.05, 4.6, 0.05, 'plain', 0x3a342c, 0, 6.6, 4.55);          // Lastseil
      p.box(1.15, 1.15, 1.15, 'planks', 0x9a7a52, 0, 3.75, 4.55, { ry: 0.25 }); // hängende Kiste
      p.box(1.23, 0.18, 1.23, 'planks', HOLZ_DUNKEL, 0, 4.28, 4.55, { ry: 0.25 });
      p.sph(0.14, 'plain', 0x2b2e33, 0, 4.5, 4.55);                     // Haken
      p.box(1.5, 1.6, 1.5, 'stone', 0x87827a, 0, 1.9, -1.85);           // Gegengewicht
      return p.list;
    },
  },
  netzgestell: {
    name: 'Netzgestell', category: 'Hafen', footprint: 1.1, height: 2.6,
    build() {
      const p = new Parts();
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.14, 2.7, 0.14, 'planks', HOLZ_DUNKEL, sx * 1.9, 1.25, sz * 0.42, { rx: sz * 0.3 });
      p.cyl(0.07, 0.07, 4.3, 'planks', HOLZ, 0, 2.52, 0, 8, { rz: Math.PI / 2 }); // Querbalken
      for (let i = 0; i < 9; i++)                                       // Netz: senkrechte Fäden
        p.box(0.035, 1.85, 0.035, 'plain', 0xcfc4a8, -1.8 + i * 0.45, 1.55, 0.02 * (i % 2));
      for (let i = 0; i < 5; i++)                                       // Netz: waagerechte Fäden
        p.box(3.7, 0.035, 0.035, 'plain', 0xbfb294, 0, 0.75 + i * 0.42, 0.01);
      for (let i = 0; i < 7; i++)                                       // Korkschwimmer
        p.sph(0.11, 'plain', 0xc98a4a, -1.65 + i * 0.55, 2.42, 0.06);
      for (let i = 0; i < 5; i++)                                       // Bleigewichte unten
        p.sph(0.07, 'plain', 0x4a4e55, -1.5 + i * 0.75, 0.58, 0);
      p.cyl(0.36, 0.3, 0.75, 'planks', 0x8a6844, 2.35, 0.38, 0.55, 10); // Fischfass
      return p.list;
    },
  },
  leuchtturm: {
    name: 'Leuchtturm', category: 'Hafen', footprint: 2.6, height: 16.4,
    enterable: true, raum: { r: 2.05 }, interiorLight: [0.95, 1.35, -0.55],
    build() {
      const p = new Parts();
      // Felssockel + unteres weißes Band als Ring mit Türlücke
      ringWand(p, 2.95, 0, 0.65, 'moss', 0x8d9682, 1.5, 0.65, 14);
      ringWand(p, 2.05, 0.65, 3.7, 'plaster', 0xd8cdb4, 1.2, 2.2, 14);
      bodenScheibe(p, 1.9, 'planks', 0x8a6c48);
      p.cyl(1.72, 1.9, 1.0, 'plaster', 0xd8cdb4, 0, 4.2, 0, 14);        // Band weiß oben
      p.cyl(1.5, 1.72, 3.0, 'plaster', 0x8e352c, 0, 6.2, 0, 14);
      p.cyl(1.32, 1.5, 3.0, 'plaster', 0xd8cdb4, 0, 9.2, 0, 14);
      p.cyl(1.18, 1.32, 2.2, 'plaster', 0x8e352c, 0, 11.8, 0, 14);
      p.cyl(1.85, 1.65, 0.42, 'stone', 0x6e6a62, 0, 13.1, 0, 14);       // Galerie
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        p.box(0.07, 0.75, 0.07, 'plain', 0x2b2e33, Math.sin(a) * 1.78, 13.68, Math.cos(a) * 1.78);
      }
      p.cyl(1.82, 1.82, 0.08, 'plain', 0x2b2e33, 0, 14.08, 0, 14);
      p.cyl(0.92, 0.92, 1.25, 'emissive', 0xffe2a8, 0, 13.95, 0, 12);   // Leuchtfeuer
      p.cone(1.45, 1.5, 'plain', 0x33383f, 0, 15.3, 0, 12);
      p.sph(0.17, 'plain', 0xc9a227, 0, 16.18, 0);
      tuerOffen(p, 0, 2.05, 0, 1.2, 2.2);
      fenster(p, 0, 6.2, 1.62, 0, 0.5, 0.8);
      fenster(p, 1.42, 9.2, 0.35, Math.PI / 1.7, 0.5, 0.8);
      fenster(p, -1.28, 11.8, -0.3, -Math.PI / 1.7, 0.5, 0.8);
      // Wärterstube: Bett, Tisch, Regal, Leiter
      p.cyl(1.88, 1.88, 0.14, 'planks', 0x7d5c3d, 0, 3.6, 0, 14, { innen: true });
      bett(p, -0.85, -0.75, 0.35, 0x3a5064);
      tisch(p, 0.95, -0.55, -0.4, 1.1, 0.75);
      kerze(p, 0.95, 0.81, -0.55);
      regal(p, 0.15, -1.55, 0, 1.15);
      kisteInnen(p, 1.3, 0.85, 0.4, 0.58);
      leiter(p, -1.5, 0.45, -Math.PI / 2, 3.5);
      // v0.9.0 Aufwertung: Wärter-Anbau, Öl-Fässer, Kisten, Zaun, Steinweg,
      // Flaggenmast (Wimpel dynamisch in leben.ts), Möwen-Nistplatz.
      p.box(3.6, 2.5, 3.0, 'plaster', 0xcdbb9c, -4.35, 1.25, -1.1);        // Anbau
      p.prism(4.1, 1.35, 3.5, 'roof', 0x6e3830, -4.35, 2.5, -1.1, { ry: Math.PI / 2 });
      p.box(0.95, 1.85, 0.12, 'planks', 0x5d4030, -4.35, 0.95, 0.46);       // Anbau-Tür
      fenster(p, -5.6, 1.55, 0.46, 0, 0.6, 0.8);
      p.box(0.55, 1.15, 0.55, 'brick', 0xa87f6d, -5.5, 3.6, -1.9);          // Anbau-Schornstein
      p.colliders.push({ x: -4.35, z: -1.1, w: 3.6, d: 3.0 });
      for (const [x, z] of [[3.4, 1.6], [4.25, 1.1], [3.75, 2.45]] as const) {
        p.cyl(0.4, 0.44, 1.0, 'planks', 0x6e5138, x, 0.5, z, 11);           // Öl-Fässer
        p.cyl(0.46, 0.46, 0.09, 'plain', 0x33302c, x, 0.82, z, 11);
        p.colliders.push({ x, z, r: 0.48 });
      }
      p.box(1.0, 1.0, 1.0, 'planks', 0x9a7a52, 3.2, 0.5, -1.5, { ry: 0.35 });
      p.box(0.8, 0.8, 0.8, 'planks', 0xa37f55, 3.05, 1.4, -1.45, { ry: -0.15 });
      p.colliders.push({ x: 3.2, z: -1.5, w: 1.0, d: 1.0, ry: 0.35 });
      for (let i = 0; i < 6; i++) {                                         // Steinweg zur Tür
        p.cyl(0.62, 0.7, 0.14, 'cobble', 0x9b978f, (i % 2 ? 0.35 : -0.3), 0.07, 3.1 + i * 1.05, 9);
      }
      for (let i = 0; i < 7; i++) {                                         // Zaun zur Klippe
        const a = -0.7 + i * 0.34;
        p.box(0.13, 1.0, 0.13, 'planks', HOLZ_DUNKEL,
              Math.sin(a) * 5.6, 0.5, Math.cos(a) * 5.6, { ry: a });
        if (i < 6) {
          const a2 = a + 0.17;
          p.box(1.95, 0.11, 0.07, 'planks', HOLZ,
                Math.sin(a2) * 5.6, 0.82, Math.cos(a2) * 5.6, { ry: a2 });
        }
      }
      p.box(0.13, 3.4, 0.13, 'planks', HOLZ_DUNKEL, 0, 15.1, 0);            // Flaggenmast oben
      p.sph(0.55, 'plain', 0xd8cdb4, 1.9, 13.35, 0.9, 1.2, 0.4, 1);        // Möwen-Nest
      p.sph(0.16, 'plain', 0xf2ecda, 1.75, 13.6, 0.85);
      p.sph(0.14, 'plain', 0xe8e2d4, 2.1, 13.58, 1.0);
      return ende(p, 'leuchtturm');
    },
  },
  wellenbrecher: {
    name: 'Wellenbrecher', category: 'Hafen', footprint: 2.6, height: 2.0,
    build() {
      const p = new Parts();
      // Reihe aus Felsbloecken entlang X
      const stellen: [number, number, number][] = [[-3.2, 0.2, 1.25], [-1.7, -0.35, 1.5], [-0.1, 0.3, 1.65], [1.55, -0.3, 1.45], [3.1, 0.25, 1.2]];
      for (const [x, z, r] of stellen) {
        const g = new THREE.IcosahedronGeometry(r, 0);
        g.scale(1.15, 0.72, 0.95);
        p.add(scaleUv(g, 1.7, 1.7), 'moss', 0x8d9682, x, r * 0.52, z, { ry: x * 0.7 });
      }
      p.box(1.5, 0.9, 1.1, 'stone', 0x9b978f, -2.45, 1.15, 0.55, { ry: 0.4, rz: 0.12 }); // Betonblock
      p.box(1.3, 0.8, 1.0, 'stone', 0x8f8a82, 2.35, 1.05, -0.5, { ry: -0.3, rz: -0.1 });
      p.sph(0.55, 'plain', 0x44683a, 0.4, 1.72, 0.35, 1.3, 0.45, 0.9);  // Grasbüschel oben
      return p.list;
    },
  },
  zelt: {
    name: 'Lagerzelt', category: 'Deko', footprint: 1.7, height: 2.65,
    build() {
      const p = new Parts();
      p.prism(3.1, 2.15, 3.6, 'plain', 0xb8a888, 0, 0.12, 0);           // Zeltkörper (First entlang Z)
      p.prism(3.24, 0.5, 3.74, 'plain', 0x9c8a68, 0, 0.02, 0);          // Saum
      p.box(0.95, 1.55, 0.1, 'plain', 0x3a3428, 0, 0.9, 1.83);          // Eingang dunkel
      p.box(0.5, 1.5, 0.08, 'plain', 0xcabfa2, 0.62, 0.88, 1.86, { rz: -0.14 }); // Klappe
      p.cyl(0.05, 0.05, 2.6, 'planks', HOLZ_DUNKEL, 0, 1.35, 1.95, 7);  // Zeltstangen
      p.cyl(0.05, 0.05, 2.6, 'planks', HOLZ_DUNKEL, 0, 1.35, -1.95, 7);
      p.box(0.06, 0.06, 4.0, 'planks', HOLZ_DUNKEL, 0, 2.42, 0);        // Firststange
      for (const sx of [-1, 1]) for (const sz of [-1, 1])               // Abspannseile
        p.box(0.035, 2.0, 0.035, 'plain', 0x8a7a5c, sx * 1.95, 0.62, sz * 1.55, { rz: sx * 0.72 });
      p.cyl(0.3, 0.3, 1.5, 'plain', 0x7a4a4a, 1.55, 0.3, 1.5, 9, { rz: Math.PI / 2, ry: 0.4 }); // Schlafsack-Rolle
      p.box(0.75, 0.55, 0.5, 'planks', 0x9a7a52, -1.6, 0.28, 1.45, { ry: 0.3 }); // Vorratskiste
      return p.list;
    },
  },
  lagerfeuer: {
    name: 'Lagerfeuer', category: 'Deko', footprint: 0.95, height: 1.75,
    build() {
      const p = new Parts();
      p.cyl(0.95, 1.1, 0.16, 'dirt', 0x4a3a2c, 0, 0.08, 0, 12);         // Ascheplatz
      for (let i = 0; i < 9; i++) {                                     // Steinring
        const a = (i / 9) * Math.PI * 2;
        p.sph(0.24, 'stone', 0x8d8a84, Math.sin(a) * 0.88, 0.18, Math.cos(a) * 0.88, 1.15, 0.75, 0.95);
      }
      for (let i = 0; i < 5; i++) {                                     // Scheite
        const a = i * 1.26;
        p.cyl(0.09, 0.11, 1.05, 'planks', 0x4a3423, Math.sin(a) * 0.28, 0.3, Math.cos(a) * 0.28, 7, { rx: Math.cos(a) * 0.85, rz: Math.sin(a) * 0.85 });
      }
      p.cone(0.42, 1.05, 'emissive', 0xff7a2e, 0, 0.82, 0, 9);          // Flammen
      p.cone(0.27, 0.8, 'emissive', 0xffa63d, 0.16, 0.78, 0.1, 8);
      p.cone(0.17, 0.58, 'emissive', 0xffd23d, -0.08, 0.72, -0.06, 8);
      for (let i = 0; i < 3; i++) {                                     // Dreibein + Kessel
        const a = i * 2.1 + 0.5;
        p.cyl(0.04, 0.05, 1.9, 'planks', HOLZ_DUNKEL, Math.sin(a) * 0.52, 0.85, Math.cos(a) * 0.52, 6, { rx: Math.cos(a) * 0.42, rz: -Math.sin(a) * 0.42 });
      }
      p.cyl(0.3, 0.24, 0.38, 'plain', 0x2e2a26, 0, 1.28, 0, 10);
      p.cyl(0.27, 0.3, 1.8, 'planks', 0x6e5138, 1.8, 0.28, 0.55, 9, { rz: Math.PI / 2, ry: 0.35 }); // Sitzstamm
      return p.list;
    },
  },
  wegweiser: {
    name: 'Wegweiser', category: 'Deko', footprint: 0.42, height: 3.3,
    build() {
      const p = new Parts();
      p.cyl(0.55, 0.7, 0.4, 'moss', 0x8d9682, 0, 0.2, 0, 10);
      p.box(0.2, 2.7, 0.2, 'planks', HOLZ_DUNKEL, 0, 1.55, 0);
      p.cone(0.34, 0.42, 'planks', HOLZ_DUNKEL, 0, 3.05, 0, 4, { ry: Math.PI / 4 });
      const schilder: [number, number][] = [[2.55, 0.5], [2.1, -2.2], [1.68, 2.7]];
      for (const [y, ry] of schilder) {
        const dx = Math.sin(ry), dz = Math.cos(ry);
        p.box(1.55, 0.3, 0.08, 'planks', 0x9a7a52, dx * 0.72, y, dz * 0.72, { ry });
        p.cone(0.21, 0.42, 'planks', 0x9a7a52, dx * 1.62, y, dz * 1.62, 4, { ry, rz: -Math.PI / 2 });
        p.box(1.1, 0.09, 0.1, 'plain', 0x4a3826, dx * 0.72, y, dz * 0.72, { ry }); // Schriftzeile
      }
      p.box(0.36, 0.44, 0.36, 'emissive', 0xffd9a0, 0.42, 2.32, 0.3);   // Laterne am Pfosten
      p.box(0.44, 0.07, 0.44, 'plain', 0x2b2e33, 0.42, 2.58, 0.3);
      return p.list;
    },
  },
  karren: {
    name: 'Handkarren', category: 'Deko', footprint: 1.35, height: 1.95,
    build() {
      const p = new Parts();
      p.box(1.7, 0.16, 2.7, 'planks', HOLZ, 0, 0.92, 0);                // Ladefläche (Deichsel +Z)
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 4; i++)                                     // Seitenlatten
          p.box(0.09, 0.62, 0.12, 'planks', HOLZ_DUNKEL, sx * 0.82, 1.28, -1.2 + i * 0.8);
        p.box(0.09, 0.14, 2.7, 'planks', HOLZ_DUNKEL, sx * 0.82, 1.6, 0);
        p.cyl(0.68, 0.68, 0.13, 'planks', 0x6e4f33, sx * 0.95, 0.68, -0.35, 14, { rz: Math.PI / 2 }); // Rad
        p.cyl(0.7, 0.7, 0.07, 'plain', 0x33302c, sx * 0.95, 0.68, -0.35, 14, { rz: Math.PI / 2 });    // Eisenreifen
        p.cyl(0.16, 0.16, 0.2, 'planks', HOLZ_DUNKEL, sx * 0.95, 0.68, -0.35, 8, { rz: Math.PI / 2 });
        p.box(0.1, 0.1, 1.9, 'planks', HOLZ_DUNKEL, sx * 0.62, 0.62, 2.05, { rx: 0.32 }); // Deichsel
        p.box(0.1, 0.85, 0.1, 'planks', HOLZ_DUNKEL, sx * 0.7, 0.45, 1.15, { rx: -0.18 }); // Stützbein
      }
      p.box(1.7, 0.62, 0.12, 'planks', HOLZ, 0, 1.28, -1.32);           // Rückwand
      p.sph(0.85, 'thatch', 0xa68d58, 0, 1.42, -0.35, 0.95, 0.62, 1.45); // Heuladung
      p.box(0.8, 0.55, 0.8, 'planks', 0x9a7a52, -0.35, 1.28, 0.95, { ry: 0.2 });
      return p.list;
    },
  },
  heuballen: {
    name: 'Heuballen', category: 'Deko', footprint: 0.85, height: 1.5,
    build() {
      const p = new Parts();
      p.cyl(0.75, 0.75, 1.25, 'thatch', 0xd0af62, 0, 0.75, 0, 14, { rz: Math.PI / 2 });
      for (const x of [-0.42, 0, 0.42])                                 // Bindungen
        p.cyl(0.77, 0.77, 0.09, 'thatch', 0xa9873f, x, 0.75, 0, 14, { rz: Math.PI / 2 });
      p.cyl(0.5, 0.5, 0.06, 'thatch', 0x9c814f, 0.64, 0.75, 0, 14, { rz: Math.PI / 2 }); // Stirnring
      p.cyl(0.26, 0.26, 0.07, 'thatch', 0xd8bc76, 0.65, 0.75, 0, 12, { rz: Math.PI / 2 });
      return p.list;
    },
  },
  bank: {
    name: 'Holzbank', category: 'Deko', footprint: 0.75, height: 1.05,
    build() {
      const p = new Parts();
      for (let i = 0; i < 3; i++)
        p.box(2.3, 0.09, 0.2, 'planks', HOLZ, 0, 0.52, -0.24 + i * 0.24); // Sitzlatten
      for (let i = 0; i < 2; i++)
        p.box(2.3, 0.2, 0.08, 'planks', HOLZ, 0, 0.82 + i * 0.3, -0.42 - i * 0.05, { rx: -0.16 }); // Rückenlehne
      for (const sx of [-1, 1]) {
        p.box(0.14, 0.52, 0.62, 'plain', 0x2b2e33, sx * 1.0, 0.26, 0);  // Eisengestell
        p.box(0.14, 1.05, 0.12, 'plain', 0x2b2e33, sx * 1.0, 0.62, -0.42, { rx: -0.16 });
        p.box(0.14, 0.09, 0.72, 'planks', HOLZ_DUNKEL, sx * 1.0, 0.74, -0.02); // Armlehne
      }
      return p.list;
    },
  },
  fackelstaender: {
    name: 'Fackelständer', category: 'Deko', footprint: 0.45, height: 2.6,
    build() {
      const p = new Parts();
      for (let i = 0; i < 3; i++) {                                     // Dreibein
        const a = i * 2.1 + 0.4;
        p.cyl(0.045, 0.055, 1.85, 'plain', 0x2b2e33, Math.sin(a) * 0.3, 0.88, Math.cos(a) * 0.3, 6, { rx: Math.cos(a) * 0.34, rz: -Math.sin(a) * 0.34 });
      }
      p.cyl(0.34, 0.16, 0.34, 'plain', 0x3c4046, 0, 1.82, 0, 10);       // Feuerschale
      p.sph(0.26, 'emissive', 0xff8c3a, 0, 2.02, 0, 1, 0.55, 1);        // Glut
      p.cone(0.2, 0.62, 'emissive', 0xffa63d, 0, 2.32, 0, 8);           // Flamme
      p.cone(0.11, 0.42, 'emissive', 0xffd23d, 0.07, 2.28, 0.05, 7);
      return p.list;
    },
  },
  'gras-bueschel': {
    name: 'Grasbüschel', category: 'Natur', footprint: 0, height: 0.85,
    build() {
      const p = new Parts();
      const farben = [0x435e30, 0x4f6c36, 0x5c7a3e, 0x3a542c, 0x677f42];
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4, r = 0.12 + (i % 4) * 0.13;
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        const h = 0.55 + (i % 5) * 0.11;
        const g = new THREE.ConeGeometry(0.085, h, 5);
        g.scale(1, 1, 0.42);
        p.add(g, 'flora', farben[i % farben.length], x, h / 2, z,
          { rx: Math.cos(a) * 0.34, rz: -Math.sin(a) * 0.34 });
      }
      return p.list;
    },
  },
  schilf: {
    name: 'Schilf', category: 'Natur', footprint: 0, height: 1.9,
    build() {
      const p = new Parts();
      for (let i = 0; i < 8; i++) {
        const a = i * 2.1, r = 0.1 + (i % 3) * 0.16;
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        const h = 1.35 + (i % 4) * 0.2;
        p.cyl(0.022, 0.034, h, 'flora', i % 2 ? 0x4e6634 : 0x5a723c, x, h / 2, z, 5,
          { rx: Math.cos(a) * 0.1, rz: -Math.sin(a) * 0.1 });
        if (i % 2 === 0)
          p.cyl(0.055, 0.07, 0.42, 'plain', 0x5a3f28, x + Math.sin(a) * 0.08, h + 0.12, z + Math.cos(a) * 0.08, 7);
        const blatt = new THREE.ConeGeometry(0.05, h * 0.8, 4);
        blatt.scale(1, 1, 0.35);
        p.add(blatt, 'flora', 0x5f7a42, x + 0.14, h * 0.4, z, { rz: -0.42 });
      }
      return p.list;
    },
  },
  farn: {
    name: 'Farn', category: 'Natur', footprint: 0, height: 0.9,
    build() {
      const p = new Parts();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.3;
        const g = new THREE.ConeGeometry(0.16, 1.05, 5);
        g.scale(1, 1, 0.3);
        p.add(g, 'flora', i % 2 ? 0x32542c : 0x3e6634,
          Math.sin(a) * 0.34, 0.42, Math.cos(a) * 0.34,
          { rx: Math.cos(a) * 0.85, rz: -Math.sin(a) * 0.85 });
      }
      p.sph(0.3, 'moss', 0x4e6638, 0, 0.18, 0, 1.15, 0.55, 1.15);
      return p.list;
    },
  },
  blumenwiese: {
    name: 'Blumenwiese', category: 'Natur', footprint: 0, height: 0.8,
    build() {
      const p = new Parts();
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = 0.15 + (i % 4) * 0.2;
        const g = new THREE.ConeGeometry(0.06, 0.62, 5);
        g.scale(1, 1, 0.42);
        p.add(g, 'flora', i % 2 ? 0x4f6c36 : 0x5c7a3e,
          Math.sin(a) * r, 0.31, Math.cos(a) * r,
          { rx: Math.cos(a) * 0.3, rz: -Math.sin(a) * 0.3 });
      }
      const farben = [0xcfc8d0, 0xd8b45c, 0xb45f78, 0xd8d2c4, 0xc47a4a];
      for (let i = 0; i < 8; i++) {
        const a = i * 1.9 + 0.6, r = 0.2 + (i % 3) * 0.26;
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        p.cyl(0.018, 0.024, 0.5, 'flora', 0x435e30, x, 0.25, z, 4);
        p.sph(0.085, 'plain', farben[i % farben.length], x, 0.55, z, 1, 0.72, 1);
        p.sph(0.04, 'plain', 0xcfa14e, x, 0.6, z);
      }
      return p.list;
    },
  },
  bruecke: {
    name: 'Holzbrücke (begehbar)', category: 'Deko', footprint: 0, height: 3.6,
    build() {
      // v1.1.6 komplett neu: durchgehendes Bohlen-Deck im Bogen,
      // Längsträger, Pfahljoche mit Streben, Geländer (oben+mitte+
      // Diagonalen), Stein-Widerlager mit Flügelmauern und Rampen als
      // Uferanschluss. Maße/Profil nur aus bruecke.ts (Deck = Bodenhöhe).
      const spec = HOLZBRUECKE;
      const p = new TreeParts();
      const deckY = (z: number) => brueckenDeckY(spec, z);
      const neigung = (z: number) => -Math.atan(brueckenDeckSlope(spec, z));
      // Deck: Querbohlen, eng an eng, Farbwechsel wie echtes Holz
      const bohlen = [0x84643f, 0x7d5a38, 0x8f6c46, 0x755234];
      for (let i = 0; i <= 24; i++) {
        const z = -spec.deckHalfZ + (i / 24) * spec.deckHalfZ * 2;
        p.box(3.5, 0.16, 0.5, 'planks', bohlen[i % bohlen.length],
          0, deckY(z) - 0.08, z, { rx: neigung(z) });
      }
      // Längsträger unter dem Deck + Querbalken an den Geländerpfosten
      for (const sx of [-1, 1])
        for (let i = 0; i < 8; i++) {
          const z = -5.43 + i * 1.55;
          p.box(0.28, 0.44, 1.62, 'planks', HOLZ_DUNKEL,
            sx * 1.25, deckY(z) - 0.38, z, { rx: neigung(z) });
        }
      for (let i = 0; i <= 8; i++) {
        const z = -spec.deckHalfZ + i * 1.55;
        p.box(3.65, 0.22, 0.26, 'planks', 0x5d4430, 0, deckY(z) - 0.3, z);
      }
      // Geländer: Pfosten, Handlauf + Mittelholm im Bogen, Diagonalen
      for (const sx of [-1, 1]) {
        for (let i = 0; i <= 8; i++) {
          const z = -spec.deckHalfZ + i * 1.55;
          const endePfosten = i === 0 || i === 8;
          const w = endePfosten ? 0.26 : 0.16;
          p.box(w, 1.3, w, 'planks', HOLZ_DUNKEL,
            sx * 1.62, deckY(z) + 0.5, z);
          if (endePfosten) {
            p.box(0.4, 0.12, 0.4, 'planks', 0x54381f,
              sx * 1.62, deckY(z) + 1.2, z);
            wandLaterne(p, sx * 1.62, deckY(z) + 1.52, z);
          }
        }
        for (let i = 0; i < 8; i++) {
          const z = -spec.deckHalfZ + (i + 0.5) * 1.55;
          p.box(0.2, 0.15, 1.66, 'planks', 0x7d5636,
            sx * 1.62, deckY(z) + spec.railHeight, z, { rx: neigung(z) });
          p.box(0.1, 0.12, 1.62, 'planks', HOLZ_DUNKEL,
            sx * 1.62, deckY(z) + 0.55, z, { rx: neigung(z) });
          // Diagonale im Feld (abwechselnd steigend/fallend)
          p.box(0.08, 0.1, 1.78, 'planks', 0x5a3f28,
            sx * 1.62, deckY(z) + 0.55, z,
            { rx: (i % 2 ? 1 : -1) * 0.52 + neigung(z) });
        }
        // Geländer-Kollision nur auf Deckhöhe (höhenbewusst, v1.1.6):
        // oben hält es einen auf der Brücke, unten kommt man durch.
        p.colliders.push({
          x: sx * 1.62, z: 0, w: 0.32, d: spec.deckHalfZ * 2,
          y0: spec.deckEndY - 0.2, y1: spec.deckCrownY + spec.railHeight + 0.3,
        });
      }
      // Pfahljoche: je 2 Hauptpfähle + 2 schräge Außenpfähle, Holm,
      // X-Streben quer und Längsstreben zwischen den Jochen
      for (const jz of [-5.0, -2.4, 2.4, 5.0]) {
        const top = deckY(jz) - 0.55;
        for (const sx of [-1, 1]) {
          p.cyl(0.19, 0.23, top + 1.9, 'planks', 0x5d4430,
            sx * 1.25, (top - 1.9) / 2, jz, 9);
          p.cyl(0.15, 0.18, top + 1.9, 'planks', 0x54402e,
            sx * 1.72, (top - 1.9) / 2, jz, 8, { rz: -sx * 0.1 });
          p.colliders.push({ x: sx * 1.25, z: jz, r: 0.3, y0: -2, y1: top - 0.1 });
          p.colliders.push({ x: sx * 1.72, z: jz, r: 0.26, y0: -2, y1: top - 0.1 });
        }
        p.box(3.95, 0.26, 0.32, 'planks', HOLZ_DUNKEL, 0, top + 0.05, jz);
        p.limb(-1.25, -0.5, jz, 1.25, top - 0.15, jz, 0.09, 0.09, 'planks', 0x5a3f28);
        p.limb(1.25, -0.5, jz, -1.25, top - 0.15, jz, 0.09, 0.09, 'planks', 0x5a3f28);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.limb(sx * 1.25, -0.4, sz * 2.4, sx * 1.25, deckY(sz * 5.0) - 0.75, sz * 5.0,
          0.08, 0.08, 'planks', 0x5a3f28);
      // Widerlager + Flügelmauern + Rampen (Uferanschluss)
      for (const sz of [-1, 1]) {
        p.box(4.4, 1.9, 1.6, 'stone', 0x8f8a82, 0, 0.35, sz * 6.6);
        p.box(4.55, 0.24, 1.75, 'moss', 0x99a18e, 0, 1.32, sz * 6.6);
        for (const sx of [-1, 1]) {
          p.box(0.65, 1.6, 2.9, 'moss', 0x8d9682,
            sx * 2.2, 0.3, sz * 7.0, { ry: -sx * sz * 0.38 });
          stein(p, 0.55, 'moss', 0x848e7a, sx * 2.55, -0.15, sz * 6.1,
            1.15, 0.65, 0.95, sx * sz, 601 + sx + sz);
        }
        // Rampen-Bohlen folgen dem Rampenprofil bis fast auf den Boden
        for (let i = 0; i < 7; i++) {
          const z = sz * (spec.deckHalfZ + 0.24 + i * 0.47);
          p.box(3.5, 0.16, 0.5, 'planks', bohlen[(i + 1) % bohlen.length],
            0, deckY(z) - 0.08, z, { rx: neigung(z) });
        }
        p.colliders.push({
          x: 0, z: sz * 6.6, w: 4.4, d: 1.6, y0: -1.2, y1: spec.deckEndY - 0.45,
        });
      }
      moosFleck(p, 2.24, 0.75, 6.6, 0.7, Math.PI / 2, 607);
      moosFleck(p, -2.24, 0.6, -6.6, 0.65, -Math.PI / 2, 613);
      return ende(p, 'bruecke');
    },
  },
  // ---------- v0.5.0 Ultra-Realismus (neue Typen, Bestand unverändert) ----------
  'haus-fachwerk-gross': {
    name: 'Großes Fachwerkhaus', category: 'Gebäude', footprint: 5.4, height: 10.6,
    enterable: true, raum: { w: 9, d: 7.6 }, interiorLight: [3.55, 1.1, -1.8],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 9, d: 7.6, wandTop: 3.55, mat: 'plaster', hex: 0xead9ba,
        tuer: { at: -2.2, w: 1.35, h: 2.45 },
        fensterVorn: [{ at: 1.15, y: 2.15 }, { at: 3.45, y: 2.15 }],
        fensterHinten: [{ at: 0, y: 2.15 }],
        fensterLinks: [{ at: 0, y: 2.15 }], fensterRechts: [{ at: 0, y: 2.15 }],
        sockel: { h: 0.55, mat: 'stone', hex: 0x8f8a82 },
        boden: { mat: 'planks', hex: 0x9a7a54 },
      });
      // Auskragendes OG auf Balkenköpfen
      for (let i = -4; i <= 4; i++) {
        p.box(0.24, 0.3, 0.55, 'planks', HOLZ_DUNKEL, i * 1.05, 3.68, 3.95);
        p.box(0.24, 0.3, 0.55, 'planks', HOLZ_DUNKEL, i * 1.05, 3.68, -3.95);
      }
      p.box(9.5, 0.32, 8.1, 'planks', HOLZ_DUNKEL, 0, 3.9, 0);         // Schwelle OG (= EG-Decke)
      p.box(9.5, 2.75, 8.1, 'plaster', 0xd8c8ac, 0, 5.42, 0);          // OG
      // Fachwerk: Ständer, Riegel, Streben (vorn/hinten/Seiten)
      for (const sz of [-1, 1]) {
        for (let i = -2; i <= 2; i++) {
          if (!(sz === 1 && i === -1))                                  // nicht in der Tür
            p.box(0.24, 3.0, 0.16, 'planks', HOLZ_DUNKEL, i * 2.2, 2.05, sz * 3.84);
          p.box(0.24, 2.75, 0.16, 'planks', HOLZ_DUNKEL, i * 2.32, 5.42, sz * 4.09);
        }
        for (const y of [0.72, 3.42, 4.22, 6.62]) {
          if (sz === 1 && y === 0.72) {
            // Unterer Front-Riegel mit Türlücke
            p.box(1.55, 0.24, 0.16, 'planks', HOLZ_DUNKEL, -3.95, y, 3.84);
            p.box(6.15, 0.24, 0.16, 'planks', HOLZ_DUNKEL, 1.62, y, 3.84);
          } else {
            p.box(9.6, 0.24, 0.16, 'planks', HOLZ_DUNKEL, 0, y, sz * (y < 3.8 ? 3.84 : 4.09));
          }
        }
        for (const sx of [-1, 1])                                       // Diagonalstreben OG
          p.box(1.7, 0.2, 0.14, 'planks', HOLZ_DUNKEL, sx * 3.55, 5.42, sz * 4.1, { rz: sx * 0.72 });
      }
      for (const sx of [-1, 1]) for (const zz of [-2.6, 0, 2.6]) {
        p.box(0.16, 3.0, 0.24, 'planks', HOLZ_DUNKEL, sx * 4.54, 2.05, zz);
        p.box(0.16, 2.75, 0.24, 'planks', HOLZ_DUNKEL, sx * 4.79, 5.42, zz);
      }
      p.prism(11.0, 3.5, 9.5, 'roof', 0x7d4434, 0, 6.8, 0);             // Dach
      p.box(0.32, 0.26, 9.6, 'planks', HOLZ_DUNKEL, 0, 10.34, 0);       // First
      gaube(p, 1, 7.85, -1.9, 0x7d4434); gaube(p, -1, 7.85, 1.9, 0x7d4434);
      schornstein(p, 1.9, 9.5, -2.4);
      tuerOffen(p, -2.2, 3.8, 0, 1.35, 2.45);
      // Vordach auf Pfosten + Stufe + Laterne
      for (const sx of [-1, 1]) {
        p.box(0.18, 2.7, 0.18, 'planks', HOLZ_DUNKEL, -2.2 + sx * 1.15, 1.35, 5.05);
        p.colliders.push({ x: -2.2 + sx * 1.15, z: 5.05, r: 0.16 });
      }
      p.box(3.0, 0.14, 1.7, 'roof', 0x7a4232, -2.2, 2.92, 4.55, { rx: 0.3 });
      p.box(2.0, 0.18, 1.0, 'stone', 0xa39d94, -2.2, 0.09, 4.45);
      wandLaterne(p, -0.85, 2.45, 4.05);
      fensterLaeden(p, 1.15, 2.15, 3.84); fensterLaeden(p, 3.45, 2.15, 3.84);
      blumenkasten(p, 1.15, 1.48, 3.9); blumenkasten(p, 3.45, 1.48, 3.9);
      for (const x of [-3.45, -1.15, 1.15, 3.45]) fensterLaeden(p, x, 5.5, 4.09);
      blumenkasten(p, -1.15, 4.83, 4.15); blumenkasten(p, 1.15, 4.83, 4.15);
      fenster(p, -2.3, 5.5, -4.09, Math.PI); fenster(p, 2.3, 5.5, -4.09, Math.PI);
      fenster(p, 0, 2.15, -3.84, Math.PI);
      fenster(p, 4.79, 5.5, -1.3, Math.PI / 2); fenster(p, 4.79, 5.5, 1.3, Math.PI / 2);
      fenster(p, -4.79, 5.5, 0, -Math.PI / 2);
      fenster(p, 4.54, 2.15, 0, Math.PI / 2); fenster(p, -4.54, 2.15, 0, -Math.PI / 2);
      fenster(p, 0, 8.15, 4.78, 0, 0.6, 0.8);                           // Giebelfenster
      holzStapel(p, 5.15, 2.6, Math.PI / 2);
      p.cyl(0.4, 0.44, 0.95, 'planks', 0x8a6844, 3.9, 0.48, 4.5, 10);   // Fass
      p.laub(0.85, 0x2f5226, 0x63904a, 811, -4.6, 0.72, 4.35, 1.25, 0.72, 0.95); // Hecke
      p.laub(0.7, 0x33572b, 0x587a40, 823, 4.75, 0.6, 4.2, 1.15, 0.7, 0.9);
      // Innenraum EG: große Gaststube mit langer Tafel und Kamin
      deckenbalken(p, 0, 0, 9, 7.6, 3.38);
      kamin(p, 4.02, -1.8, -Math.PI / 2);
      tisch(p, 0.9, 0.1, 0, 3.2, 1.1);
      bank(p, 0.9, 1.05, 0, 3.0);
      bank(p, 0.9, -0.85, 0, 3.0);
      kerze(p, 0.1, 0.81, 0.1); kerze(p, 1.7, 0.81, 0.1);
      theke(p, -2.7, -3.05, 0, 3.4);
      regal(p, 1.6, -3.42, 0, 2.6);
      bett(p, -3.85, 1.15, Math.PI / 2, 0x7a4a3a);
      fassInnen(p, 3.85, 2.85); fassInnen(p, 3.0, 3.05);
      teppich(p, -0.6, 2.2, 0, 2.6, 1.7, 0x5c4a6e);
      return ende(p, 'haus-fachwerk-gross');
    },
  },
  'haus-stein': {
    name: 'Steinhaus', category: 'Gebäude', footprint: 4.7, height: 9.1,
    enterable: true, raum: { w: 8, d: 6.8 }, interiorLight: [2.4, 1.1, -2.35],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 8, d: 6.8, wandTop: 5.45, mat: 'stone', hex: 0xb0a894, t: 0.42,
        tuer: { at: -1.9, w: 1.35, h: 2.6 },
        fensterVorn: [{ at: 1.4, y: 2.3 }, { at: 3.1, y: 2.3 },
                      { at: -1.9, y: 4.55, w: 0.6, h: 0.8 },
                      { at: 1.4, y: 4.55, w: 0.6, h: 0.8 },
                      { at: 3.1, y: 4.55, w: 0.6, h: 0.8 }],
        fensterHinten: [{ at: -2.2, y: 2.6 }, { at: 2.2, y: 2.6 }],
        fensterLinks: [{ at: 0.8, y: 3.4, w: 0.6, h: 0.8 }],
        fensterRechts: [{ at: 0, y: 2.6 }],
        sockel: { h: 0.6, mat: 'stone', hex: 0x7e7a72 },
        boden: { mat: 'planks', hex: 0x8a6c48 },
      });
      p.box(8.35, 0.34, 7.15, 'stone', 0x8f8a82, 0, 5.55, 0);          // Traufgesims
      // Eckquader (heller, abwechselnd)
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        for (let i = 0; i < 5; i++)
          p.box(0.62, 0.72, 0.62, 'stone', i % 2 ? 0xc2bba8 : 0xa39d8e,
                sx * 3.98, 1.05 + i * 0.98, sz * 3.38);
      p.prism(9.3, 2.9, 8.1, 'roof', 0x3d4754, 0, 5.72, 0);             // Schieferdach
      p.box(0.3, 0.24, 8.2, 'stone', 0x6e6a62, 0, 8.66, 0);
      gaube(p, 1, 6.55, 0, 0x3d4754);
      schornstein(p, -2.0, 8.0, -1.6);
      // Rundbogen-Portal: Steinbogen über der offenen Tür
      p.add(new THREE.TorusGeometry(0.82, 0.19, 8, 16, Math.PI), 'stone', 0x99938a,
            -1.9, 2.62, 3.42);
      tuerOffen(p, -1.9, 3.4, 0, 1.35, 2.6, -1, 0x4c3520);
      p.box(2.2, 0.18, 1.1, 'stone', 0xa39d94, -1.9, 0.09, 4.15);
      wandLaterne(p, -0.55, 2.6, 3.62);
      fensterLaeden(p, 1.4, 2.3, 3.42, 0, 0x5c6650); fensterLaeden(p, 3.1, 2.3, 3.42, 0, 0x5c6650);
      fenster(p, -1.9, 4.55, 3.42, 0, 0.6, 0.8); fenster(p, 1.4, 4.55, 3.42, 0, 0.6, 0.8);
      fenster(p, 3.1, 4.55, 3.42, 0, 0.6, 0.8);
      blumenkasten(p, 1.4, 1.63, 3.48); blumenkasten(p, 3.1, 1.63, 3.48);
      fenster(p, -2.2, 2.6, -3.42, Math.PI); fenster(p, 2.2, 2.6, -3.42, Math.PI);
      fenster(p, 4.02, 2.6, 0, Math.PI / 2); fenster(p, -4.02, 3.4, 0.8, -Math.PI / 2, 0.6, 0.8);
      fenster(p, 0, 6.9, 4.08, 0, 0.55, 0.75);
      // Efeu an der Ecke + Steinplattenweg
      moosFleck(p, 3.75, 1.5, 3.48, 0.85, 0, 43);
      moosFleck(p, 3.35, 2.9, 3.48, 0.65, 0, 47);
      p.laub(0.62, 0x2c4d26, 0x5c8a44, 831, 4.35, 0.55, 3.3, 1, 0.75, 1);
      for (let i = 0; i < 3; i++)
        p.box(1.25, 0.1, 0.85, 'cobble', 0x9b978f, -1.9 + (i % 2) * 0.14 - 0.07, 0.05, 5.05 + i * 0.95);
      holzStapel(p, -4.55, -1.6, Math.PI / 2);
      // Innenraum: hoher Raum mit Galerie hinten, Kamin, Tisch, Bett
      deckenbalken(p, 0, 0.9, 8, 4.6, 3.55);
      p.box(7.2, 0.14, 1.7, 'planks', 0x8a6844, 0, 3.62, -2.45, { innen: true }); // Galerie
      for (const x of [-3.2, -1.1, 1.1, 3.2])
        p.box(0.16, 3.62, 0.16, 'planks', HOLZ_DUNKEL, x, 1.81, -1.68, { innen: true });
      leiter(p, -3.35, -1.25, Math.PI, 3.6);
      kamin(p, 2.4, -2.85, 0);
      teppich(p, 0.1, -0.3, 0, 3.0, 2.2, 0x6e3a34);
      tisch(p, 0.1, -0.55, 0, 1.9, 1.0);
      stuhl(p, -0.45, 0.35, Math.PI); stuhl(p, 0.65, 0.35, Math.PI);
      stuhl(p, 0.1, -1.4, 0);
      kerze(p, 0.1, 0.81, -0.55);
      bett(p, -2.95, -1.95, 0, 0x3a5064);
      regal(p, -3.62, 1.05, Math.PI / 2, 1.8);
      truhe(p, 3.45, 2.35, 0.1);
      fassInnen(p, 3.5, -0.4);
      return ende(p, 'haus-stein');
    },
  },
  'haus-holzhuette': {
    name: 'Blockhütte', category: 'Gebäude', footprint: 3.7, height: 6.1,
    enterable: true, raum: { w: 5.8, d: 4.8 }, interiorLight: [2.05, 1.1, 0.9],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 5.8, d: 4.8, wandTop: 3.35, mat: 'planks', hex: 0x8a6844,
        tuer: { at: -1.35, w: 1.15, h: 2.15 },
        fensterVorn: [{ at: 1.45, y: 2.05, w: 0.65, h: 0.8 }],
        fensterHinten: [{ at: -1.4, y: 2.05, w: 0.6, h: 0.75 }],
        fensterLinks: [{ at: 0.4, y: 2.05, w: 0.6, h: 0.75 }],
        fensterRechts: [{ at: -0.6, y: 2.05, w: 0.6, h: 0.75 }],
        sockel: { h: 0.45, mat: 'stone', hex: 0x87827a },
        boden: { mat: 'planks', hex: 0x9a7a54 },
      });
      // Blockbohlen-Kurse außen, an Tür/Fenstern ausgespart
      const kurs = (y: number, hex: number, z: number, loecher: [number, number][]) => {
        let cursor = -3.07;
        for (const [a, b] of loecher) {
          if (a > cursor) p.box(a - cursor, 0.34, 0.18, 'planks', hex, (cursor + a) / 2, y, z);
          cursor = Math.max(cursor, b);
        }
        if (cursor < 3.07) p.box(3.07 - cursor, 0.34, 0.18, 'planks', hex, (cursor + 3.07) / 2, y, z);
      };
      const kursSeite = (y: number, hex: number, x: number, loecher: [number, number][]) => {
        let cursor = -2.57;
        for (const [a, b] of loecher) {
          if (a > cursor) p.box(0.18, 0.34, a - cursor, 'planks', hex, x, y, (cursor + a) / 2);
          cursor = Math.max(cursor, b);
        }
        if (cursor < 2.57) p.box(0.18, 0.34, 2.57 - cursor, 'planks', hex, x, y, (cursor + 2.57) / 2);
      };
      for (let i = 0; i < 7; i++) {
        const y = 0.68 + i * 0.42, hex = i % 2 ? 0x96754e : 0x7d5c3d;
        const vorn: [number, number][] = [];
        if (y < 2.35) vorn.push([-2.05, -0.65]);                        // Tür
        if (y > 1.45 && y < 2.65) vorn.push([0.95, 1.95]);             // Fenster
        kurs(y, hex, 2.44, vorn);
        kurs(y, hex, -2.44, y > 1.45 && y < 2.65 ? [[-1.9, -0.9]] : []);
        kursSeite(y, hex, 2.94, y > 1.45 && y < 2.65 ? [[-1.1, -0.1]] : []);
        kursSeite(y, hex, -2.94, y > 1.45 && y < 2.65 ? [[-0.1, 0.9]] : []);
      }
      p.prism(5.8, 1.55, 4.8, 'planks', 0x8a6844, 0, 3.35, 0);          // Giebel
      p.prism(7.1, 1.95, 6.2, 'thatch', 0xa08a56, 0, 3.5, 0);           // Strohdach
      p.box(0.28, 0.22, 6.3, 'thatch', 0x9c7c3c, 0, 5.48, 0);
      stein(p, 0.75, 'moss', 0x5a7240, 2.45, 4.28, 1.4, 1.25, 0.3, 1.05, 0.4, 53); // Moos im Stroh
      schornstein(p, 1.7, 4.85, -1.1);
      // Veranda vorn
      p.box(5.6, 0.18, 1.7, 'planks', HOLZ, 0, 0.05, 3.35);
      for (const sx of [-1, 1]) {
        p.box(0.2, 2.35, 0.2, 'planks', HOLZ_DUNKEL, sx * 2.6, 1.62, 4.05);
        p.colliders.push({ x: sx * 2.6, z: 4.05, r: 0.16 });
        p.box(0.14, 0.75, 1.55, 'planks', HOLZ_DUNKEL, sx * 2.72, 0.58, 3.35);
        p.colliders.push({ x: sx * 2.72, z: 3.35, w: 0.16, d: 1.55 });
      }
      p.box(6.1, 0.13, 2.1, 'thatch', 0xa9873f, 0, 2.98, 3.45, { rx: 0.26 });
      tuerOffen(p, -1.35, 2.4, 0, 1.15, 2.15);
      fenster(p, 1.45, 2.05, 2.56, 0, 0.65, 0.8);
      blumenkasten(p, 1.45, 1.42, 2.62);
      fenster(p, 3.06, 2.05, -0.6, Math.PI / 2, 0.6, 0.75);
      fenster(p, -1.4, 2.05, -2.56, Math.PI, 0.6, 0.75);
      fenster(p, -3.06, 2.05, 0.4, -Math.PI / 2, 0.6, 0.75);
      wandLaterne(p, -0.35, 2.35, 2.72);
      // Hackklotz mit Axt + Holzstapel + Bank auf der Veranda
      p.cyl(0.42, 0.48, 0.62, 'planks', 0x6e5138, 3.55, 0.31, 2.9, 10);
      p.box(0.08, 0.95, 0.08, 'planks', HOLZ, 3.62, 1.0, 2.9, { rz: -0.5 });
      p.box(0.3, 0.24, 0.07, 'plain', 0x4a4e55, 3.42, 0.72, 2.9, { rz: -0.5 });
      holzStapel(p, -3.55, 0.6, Math.PI / 2);
      p.box(1.7, 0.12, 0.45, 'planks', HOLZ, 1.9, 0.5, 3.75);
      p.box(1.7, 0.5, 0.1, 'planks', HOLZ, 1.9, 0.88, 3.98, { rx: -0.14 });
      p.colliders.push({ x: 1.9, z: 3.8, w: 1.7, d: 0.55 });
      // Innenraum: Bett, Tisch, Kamin, Regal, Holzvorrat
      deckenbalken(p, 0, 0, 5.8, 4.8, 3.18);
      bett(p, -1.85, -1.15, 0, 0x6e4a3a);
      tisch(p, 0.95, -1.15, 0, 1.5, 0.9);
      stuhl(p, 0.95, -0.35, Math.PI);
      kerze(p, 0.95, 0.81, -1.15);
      kamin(p, 2.48, 0.9, -Math.PI / 2);
      regal(p, 0.35, -2.02, 0, 1.5);
      truhe(p, -2.25, 1.55, 0.1);
      teppich(p, 0.2, 0.55, 0, 2.4, 1.6, 0x7a5a34);
      return ende(p, 'haus-holzhuette');
    },
  },
  'haus-kaputt': {
    name: 'Zerstörtes Haus', category: 'Gebäude', footprint: 4.3, height: 6.9,
    enterable: true, raum: { w: 7.5, d: 6.4 },
    build() {
      const p = new TreeParts();
      // Sockel als Streifen mit Lücke an der Tür, Bodenplatte innen
      p.box(2.2, 0.5, 0.42, 'stone', 0x7a766e, -2.9, 0.25, 3.1);
      p.box(5.4, 0.5, 0.42, 'stone', 0x7a766e, 1.3, 0.25, 3.1);
      p.box(7.6, 0.5, 0.42, 'stone', 0x7a766e, 0, 0.25, -3.1);
      p.box(0.42, 0.5, 6.6, 'stone', 0x7a766e, -3.65, 0.25, 0);
      p.box(0.42, 0.5, 6.6, 'stone', 0x7a766e, 3.65, 0.25, 0);
      p.box(7.0, 0.14, 5.9, 'planks', 0x7a6a52, 0, 0.03, 0);
      // Wände als Segmente: Türöffnung links, Loch in der Front rechts,
      // Rückwand halb eingestürzt. Collider exakt auf den Segmenten.
      p.box(0.85, 3.1, 0.42, 'plaster', 0xd8c8a8, -3.32, 2.05, 3.0);
      p.box(2.7, 3.1, 0.42, 'plaster', 0xd8c8a8, -0.4, 2.05, 3.0);
      p.box(1.15, 1.0, 0.42, 'plaster', 0xd8c8a8, -2.35, 3.1, 3.0);    // Sturz über Tür
      p.box(2.3, 1.45, 0.42, 'plaster', 0xc9b691, 2.55, 1.22, 3.0);
      p.box(0.42, 3.1, 6.2, 'plaster', 0xd0bf9e, -3.55, 2.05, 0);
      p.box(0.42, 2.2, 6.2, 'plaster', 0xc4b28e, 3.55, 1.6, 0, { rz: 0.035 });
      p.box(4.4, 2.4, 0.42, 'plaster', 0xcdbb98, -1.5, 1.7, -3.0);
      p.box(2.4, 1.1, 0.42, 'plaster', 0xbfab84, 2.4, 1.05, -3.0, { rz: -0.05 });
      p.colliders.push(
        { x: -3.32, z: 3.0, w: 0.85, d: 0.42 }, { x: -0.4, z: 3.0, w: 2.7, d: 0.42 },
        { x: 2.55, z: 3.0, w: 2.3, d: 0.42 },
        { x: -3.55, z: 0, w: 0.42, d: 6.2 }, { x: 3.55, z: 0, w: 0.42, d: 6.2 },
        { x: -1.5, z: -3.0, w: 4.4, d: 0.42 }, { x: 2.4, z: -3.0, w: 2.4, d: 0.42 });
      // Fachwerk-Reste, teils verkohlt und schief
      for (const x of [-3.5, -1.4, 0.75])
        p.box(0.24, 3.15, 0.16, 'planks', HOLZ_DUNKEL, x, 2.05, 3.24);
      p.box(4.8, 0.24, 0.16, 'planks', 0x3a2e22, -1.4, 3.55, 3.24, { rz: 0.045 });
      p.box(0.22, 3.4, 0.22, 'planks', 0x2e241a, 1.55, 1.85, 3.15, { rz: 0.34 }); // schiefer Ständer
      // Risse in der Front
      p.box(0.09, 1.9, 0.06, 'plain', 0x4a4034, -2.85, 2.5, 3.23, { rz: 0.28 });
      p.box(0.08, 1.3, 0.06, 'plain', 0x4a4034, -0.35, 2.9, 3.23, { rz: -0.4 });
      // Dach: linke Fläche halb intakt, rechte eingestürzt (schiefe Balken)
      p.box(4.9, 0.2, 7.3, 'roof', 0x96503c, -2.05, 4.95, 0, { rz: 0.62 });
      p.box(2.3, 0.12, 3.1, 'plain', 0x2e241a, -3.0, 4.5, 1.35, { rz: 0.62 }); // Loch im Dach
      p.box(4.2, 0.18, 5.0, 'roof', 0x6e3e2e, 2.1, 3.45, -0.85, { rz: -1.05, ry: 0.1 }); // eingestürzt
      for (let i = 0; i < 5; i++)                                       // offene Sparren rechts
        p.box(4.3, 0.15, 0.15, 'planks', i % 2 ? 0x2e241a : HOLZ_DUNKEL,
              1.8, 4.35 - i * 0.06, -2.7 + i * 1.35, { rz: -0.72 + (i % 3) * 0.09 });
      p.box(0.3, 0.26, 7.4, 'planks', 0x3a2e22, -0.15, 6.35, 0, { rz: 0.1, rx: 0.05 }); // First, gekippt
      p.box(0.22, 4.6, 0.22, 'planks', HOLZ_DUNKEL, 0.9, 2.1, 3.9, { rx: 0.72, rz: 0.18 }); // gefallener Balken
      p.box(0.2, 3.6, 0.2, 'planks', 0x4c3a28, -2.6, 1.5, 4.15, { rx: 0.95, rz: -0.3 });
      // Schornstein-Stumpf + umgestürzte Teile
      p.box(0.7, 1.5, 0.7, 'brick', 0x9c7a64, -1.7, 5.9, -1.5, { rz: 0.07 });
      p.box(0.8, 0.55, 0.8, 'brick', 0x8f6f5a, 2.9, 0.32, 4.3, { ry: 0.6, rz: 0.2 });
      // Tür hängt schief offen, Fenster dunkel/zerbrochen
      p.box(1.0, 2.1, 0.14, 'planks', 0x4c3520, -3.15, 1.28, 3.55, { ry: -1.15, rz: 0.09 });
      fensterDunkel(p, 0.05, 2.35, 3.24);
      bretter(p, 0.05, 2.35, 3.24, 0, 0.95, 2);
      fensterDunkel(p, -3.79, 2.35, -0.8, -Math.PI / 2, 0.6, 0.8);
      // Schutt innen + davor, Dachziegel-Brocken, Moos, Pfütze
      schutt(p, 1.8, 1.2, 9, 2.1, 61);
      schutt(p, 0.6, 4.6, 8, 2.6, 67);
      for (let i = 0; i < 5; i++)
        p.box(0.55, 0.09, 0.42, 'roof', 0x7d4434, -1.8 + i * 0.95, 0.12, 4.9 - (i % 2) * 0.7,
              { ry: i * 0.7, rz: (i % 3 - 1) * 0.16 });
      moosFleck(p, -3.3, 1.1, 3.24, 0.8, 0, 71);
      p.cyl(0.95, 1.05, 0.06, 'plain', 0x33424c, 2.6, 0.06, 5.3, 12);   // Pfütze
      p.laub(0.6, 0x33572b, 0x4f7038, 841, 3.95, 0.5, 2.9, 1.1, 0.7, 1);
      // Innenraum: umgestürzter Tisch, kaputtes Bett, Truhe, Schutt
      p.box(1.7, 0.09, 0.95, 'planks', 0x7a6a52, -0.6, 0.42, -0.6, { ry: 0.4, rz: 0.22, innen: true });
      p.box(0.09, 0.75, 0.09, 'planks', HOLZ_DUNKEL, -1.25, 0.45, -0.95, { rz: 0.5, innen: true });
      p.colliders.push({ x: -0.6, z: -0.6, w: 1.7, d: 0.95, ry: 0.4 });
      bett(p, -2.55, -1.95, 0.12, 0x5a5248);
      truhe(p, 2.9, -2.35, -0.3);
      kisteInnen(p, 2.95, 1.9, 0.5, 0.66);
      p.box(0.9, 0.5, 0.7, 'plain', 0x8d8a84, 1.15, 0.32, 1.35, { ry: 0.7, innen: true });
      p.colliders.push({ x: 1.15, z: 1.35, r: 0.55 });
      return ende(p, 'haus-kaputt');
    },
  },
  'haus-verlassen': {
    name: 'Verlassenes Haus', category: 'Gebäude', footprint: 4.0, height: 6.4,
    build() {
      const p = new TreeParts();
      // Bewusst NICHT betretbar: Tür und Fenster sind vernagelt (Geschichte).
      // Trotzdem echte Wand-Kollision statt Voll-Kreis.
      schale(p, {
        w: 6.9, d: 5.9, wandTop: 3.5, mat: 'plaster', hex: 0xcac0aa,
        sockel: { h: 0.5, mat: 'moss', hex: 0x8d9682 }, boden: null,
      });
      fachwerkBalken(p, 6.9, 3.0, 5.9);
      // Durchhängendes Dach, leicht gekippt, Moos + fehlende Ziegel
      p.prism(8.1, 2.5, 7.1, 'roof', 0x8a5a44, 0, 3.5, 0, { rz: 0.028 });
      p.box(0.3, 0.22, 7.2, 'planks', 0x4c3a28, 0.08, 6.02, 0, { rz: 0.028 });
      stein(p, 0.95, 'moss', 0x4e6638, 2.75, 4.62, 1.6, 1.3, 0.3, 1.1, 0.5, 73);
      stein(p, 0.8, 'moss', 0x527a3e, -2.75, 4.5, -1.2, 1.25, 0.3, 1.05, 1.9, 79);
      p.box(1.5, 0.1, 1.9, 'plain', 0x3a342c, 2.75, 4.72, -1.7, { rz: -0.57 }); // Loch
      schornstein(p, 2.1, 5.35, -1.3);
      // Tür und alle Fenster vernagelt, nichts leuchtet
      p.box(1.3, 2.3, 0.16, 'stone', 0x8d9682, -1.7, 1.4, 2.98);
      p.box(1.05, 2.1, 0.15, 'planks', 0x5d4a34, -1.7, 1.32, 3.04);
      bretter(p, -1.7, 1.45, 3.1, 0, 1.5, 3);
      fensterDunkel(p, 1.35, 2.2, 2.98); bretter(p, 1.35, 2.2, 2.98);
      fensterDunkel(p, 3.05, 2.2, 2.98, 0, 0.6, 0.8); bretter(p, 3.05, 2.2, 2.98, 0, 0.9, 2);
      fensterDunkel(p, 3.48, 2.2, -0.7, Math.PI / 2); bretter(p, 3.48, 2.2, -0.7, Math.PI / 2);
      fensterDunkel(p, -3.48, 2.2, 0.6, -Math.PI / 2); bretter(p, -3.48, 2.2, 0.6, -Math.PI / 2, 0.95, 2);
      fensterDunkel(p, 0, 4.45, 3.58, 0, 0.5, 0.65); bretter(p, 0, 4.45, 3.58, 0, 0.8, 2);
      // Efeu frisst die Ecke, Ranken, überwucherter Vorgarten
      moosFleck(p, 3.25, 1.3, 3.0, 1.05, 0, 83);
      moosFleck(p, 2.8, 2.85, 3.0, 0.8, 0, 89);
      moosFleck(p, 3.5, 2.2, 2.2, 0.9, Math.PI / 2, 97);
      p.limb(3.3, 0.1, 3.1, 2.75, 3.3, 3.05, 0.07, 0.03, 'planks', 0x4c5a38);
      p.limb(3.35, 0.1, 2.9, 3.55, 2.6, 1.9, 0.06, 0.03, 'planks', 0x44542f);
      p.laub(1.0, 0x2c4d26, 0x5c8a44, 851, -3.7, 0.8, 3.2, 1.3, 0.8, 1);
      p.laub(0.8, 0x33572b, 0x56763a, 859, 0.6, 0.62, 3.75, 1.35, 0.72, 0.9);
      p.laub(0.65, 0x27451f, 0x4a6c34, 863, -1.75, 0.5, 4.05, 1.2, 0.65, 0.85);
      // Kaputter Zaun + umgefallenes Schild davor
      for (let i = 0; i < 4; i++)
        p.box(0.15, 1.05 - (i === 2 ? 0.45 : 0), 0.15, 'planks', 0x77664e,
              -3.3 + i * 1.15, 0.45, 5.15, { rz: (i % 3 - 1) * 0.13 });
      p.box(3.6, 0.13, 0.08, 'planks', 0x8a7a62, -1.6, 0.72, 5.2, { rz: -0.1 });
      p.box(0.14, 1.5, 0.14, 'planks', 0x6e5c46, 2.9, 0.55, 4.9, { rz: 0.42 });
      p.box(1.05, 0.42, 0.07, 'planks', 0x9a8a6e, 3.25, 1.12, 4.9, { rz: 0.42, ry: -0.2 });
      schutt(p, -3.6, -2.4, 5, 1.1, 101, 'moss', 0x8d9682);
      return ende(p, 'haus-verlassen');
    },
  },
  'ruine-turm': {
    name: 'Turmruine', category: 'Ruinen', footprint: 3.0, height: 8.8,
    enterable: true, raum: { r: 2.62 }, interiorLight: [0.35, 0.9, -0.5],
    build() {
      const p = new TreeParts();
      ringWand(p, 3.05, 0, 0.8, 'moss', 0x8d9682, 1.5, 0.8, 14);       // Sockel-Ring
      ringWand(p, 2.62, 0.8, 3.3, 'moss', 0x9aa48e, 1.15, 2.35, 14);   // Schaft unten, Türlücke
      bodenScheibe(p, 2.45, 'plain', 0x7e7a72);
      p.cyl(2.35, 2.55, 4.1, 'moss', 0x9aa48e, 0, 5.35, 0, 14);        // Schaft oben
      p.cyl(2.62, 2.45, 0.5, 'moss', 0x848e7a, 0, 3.4, 0, 14);         // Gesimsband
      p.cyl(1.95, 1.95, 0.25, 'plain', 0x24221e, 0, 7.25, 0, 14);      // dunkles Inneres oben
      // Abgebrochene Krone: ungleiche Zinnen-/Mauerreste
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2 + 0.25;
        const h = [1.5, 0.7, 1.15, 0.45, 1.35, 0.85, 0.3, 1.05, 0.6, 1.45, 0.9][i];
        p.box(1.15, h, 0.62, 'moss', i % 2 ? 0x99a18e : 0x8d9682,
              Math.sin(a) * 2.28, 7.35 + h / 2, Math.cos(a) * 2.28,
              { ry: a, rz: (i % 3 - 1) * 0.05 });
      }
      // Türöffnung offen mit Sturz, Fensterlöcher dunkel
      p.box(1.6, 0.4, 0.45, 'moss', 0x99a18e, 0, 2.62, 2.62, { rz: 0.04 });
      fensterDunkel(p, 0, 5.1, 2.48, 0, 0.55, 1.05, 0x6e7763);
      fensterDunkel(p, 2.48, 6.1, 0.3, Math.PI / 2, 0.5, 0.9, 0x6e7763);
      fensterDunkel(p, -2.55, 4.2, -0.5, -Math.PI / 2, 0.5, 0.9, 0x6e7763);
      // Riss + Efeu + Schutt + gefallene Blöcke
      p.box(0.1, 3.4, 0.08, 'plain', 0x3f4638, 1.55, 4.6, 2.05, { ry: 0.65, rz: 0.16 });
      moosFleck(p, -1.9, 2.2, 1.95, 1.0, -0.75, 103);
      moosFleck(p, 2.15, 1.4, 1.55, 0.8, 0.95, 107);
      p.limb(-2.2, 0.1, 1.7, -1.55, 3.9, 2.15, 0.07, 0.03, 'planks', 0x4c5a38);
      schutt(p, 2.9, 2.2, 8, 1.5, 109, 'moss', 0x8d9682);
      schutt(p, -2.6, -2.0, 6, 1.3, 113, 'moss', 0x848e7a);
      stein(p, 0.85, 'moss', 0x99a18e, 3.35, 0.5, -0.6, 1.2, 0.75, 0.95, 0.7, 127);
      stein(p, 0.62, 'moss', 0x8d9682, -3.2, 0.38, 1.1, 1.1, 0.7, 1, 2.1, 131);
      p.laub(0.7, 0x33572b, 0x63904a, 871, -2.95, 0.55, 2.35, 1.2, 0.7, 1);
      // Innenraum: Truhe, kaputter Tisch, Kerze, Schutt
      truhe(p, 1.25, -1.25, -0.4);
      p.box(1.35, 0.09, 0.8, 'planks', 0x7a6a52, -1.15, 0.5, -0.85,
            { ry: -0.35, rz: -0.18, innen: true });
      p.colliders.push({ x: -1.15, z: -0.85, w: 1.35, d: 0.8, ry: -0.35 });
      p.box(0.55, 0.42, 0.55, 'plain', 0x8d8a84, 0.35, 0.32, -0.5, { ry: 0.5, innen: true });
      kerze(p, 0.35, 0.53, -0.5);
      p.colliders.push({ x: 0.35, z: -0.5, r: 0.42 });
      kisteInnen(p, -1.7, 1.15, 0.4, 0.6);
      return ende(p, 'ruine-turm');
    },
  },
  'ruine-tempel': {
    name: 'Tempelruine', category: 'Ruinen', footprint: 5.6, height: 8.2,
    build() {
      const p = new TreeParts();
      // Dreistufige Plattform, Front +Z
      p.box(11.6, 0.45, 9.6, 'moss', 0x8d9682, 0, 0.23, 0);
      p.box(10.6, 0.45, 8.6, 'moss', 0x99a18e, 0, 0.68, 0);
      p.box(9.6, 0.45, 7.6, 'moss', 0xa4ab98, 0, 1.13, 0);
      for (let i = 0; i < 3; i++)                                       // Treppe vorn
        p.box(3.4, 0.32, 0.85, 'moss', 0x99a18e, 0, 0.16 + i * 0.34, 5.15 - i * 0.62);
      const saeule = (x: number, z: number, h: number, bruch = false) => {
        p.box(1.05, 0.35, 1.05, 'moss', 0x8d9682, x, 1.53, z);
        p.cyl(0.42, 0.5, h, 'moss', 0xb2b8a4, x, 1.7 + h / 2, z, 10);
        p.cyl(0.52, 0.46, 0.3, 'moss', 0x99a18e, x, 1.85 + h, z, 10);
        if (!bruch) p.box(1.1, 0.32, 1.1, 'moss', 0xa4ab98, x, 2.15 + h, z);
        else stein(p, 0.42, 'moss', 0xa4ab98, x + 0.08, 2.05 + h, z, 1, 0.6, 1, 0.4, 137);
      };
      // Frontsäulen: zwei tragen noch den Giebel, eine gebrochen, eine fehlt
      saeule(-4.1, 3.1, 3.9); saeule(-1.4, 3.1, 3.9);
      saeule(1.4, 3.1, 1.7, true); saeule(4.1, 3.1, 3.9);
      saeule(-4.1, -3.1, 2.6, true); saeule(-1.4, -3.1, 3.9);
      saeule(1.4, -3.1, 3.9); saeule(4.1, -3.1, 1.15, true);
      saeule(-4.1, 0, 3.9); saeule(4.1, 0, 2.1, true);
      // Architrav + Giebel (teils erhalten), Rückwand-Rest der Cella
      p.box(6.4, 0.55, 1.0, 'moss', 0xa4ab98, -2.75, 6.28, 3.1);
      p.box(2.2, 0.55, 1.0, 'moss', 0x99a18e, 4.0, 6.28, 3.1, { rz: -0.03 });
      p.prism(6.9, 1.5, 1.15, 'moss', 0xaeb49e, -2.75, 6.56, 3.1);
      p.box(9.6, 0.5, 0.95, 'moss', 0x99a18e, 0, 6.28, -3.1);
      p.box(6.8, 3.6, 0.6, 'moss', 0x9aa48e, 0, 3.15, -2.35);
      p.box(2.0, 1.6, 0.6, 'moss', 0x8d9682, -3.6, 2.15, -2.35, { rz: 0.05 });
      // Altar + kopflose Statue + Feuerschalen
      p.box(2.2, 1.05, 1.15, 'moss', 0xa4ab98, 0, 1.88, 0.4);
      p.box(2.5, 0.28, 1.4, 'moss', 0x8d9682, 0, 2.52, 0.4);
      p.box(1.15, 0.5, 1.15, 'moss', 0x99a18e, 0, 1.6, -1.35);
      p.cone(0.52, 1.9, 'moss', 0xb8bda8, 0, 2.8, -1.35, 10);           // Gewand
      p.cyl(0.3, 0.42, 0.85, 'moss', 0xb8bda8, 0, 4.05, -1.35, 10);     // Torso ohne Kopf
      p.box(0.95, 0.24, 0.3, 'moss', 0xaeb49e, 0.55, 3.95, -1.3, { rz: -0.5 }); // Armrest
      stein(p, 0.34, 'moss', 0xb8bda8, 1.15, 1.55, -0.5, 0.9, 1.05, 0.95, 0.8, 139); // gefallener Kopf
      for (const sx of [-1, 1]) {
        p.cyl(0.34, 0.2, 0.85, 'stone', 0x7a766e, sx * 2.2, 1.78, 1.85, 9);
        p.cone(0.3, 0.55, 'emissive', 0xff8c3a, sx * 2.2, 2.45, 1.85, 8);
      }
      // Gefallene Säulentrommeln + Schutt + Bewuchs
      p.cyl(0.46, 0.46, 1.6, 'moss', 0xa4ab98, 3.1, 1.82, 1.6, 12, { rz: Math.PI / 2, ry: 0.5 });
      p.cyl(0.46, 0.46, 1.25, 'moss', 0x99a18e, 4.35, 0.48, 4.6, 12, { rz: Math.PI / 2, ry: -0.35 });
      schutt(p, -3.8, 4.9, 7, 1.5, 149, 'moss', 0x8d9682);
      p.laub(0.75, 0x33572b, 0x63904a, 877, -5.15, 0.6, -3.4, 1.25, 0.7, 1);
      moosFleck(p, -4.1, 4.6, 3.62, 0.62, 0, 151);
      return p.list;
    },
  },
  'friedhof-grabmal': {
    name: 'Grabmal (Mausoleum)', category: 'Ruinen', footprint: 2.7, height: 6.1,
    build() {
      const p = new TreeParts();
      p.box(4.6, 0.5, 4.0, 'moss', 0x848e7a, 0, 0.25, 0);
      p.box(3.9, 2.9, 3.3, 'moss', 0x9aa48e, 0, 1.95, -0.25);           // Gruftkörper
      for (const sx of [-1, 1]) {                                       // Ecksäulen vorn
        p.cyl(0.24, 0.28, 2.9, 'moss', 0xaeb49e, sx * 1.78, 1.95, 1.55, 10);
        p.box(0.66, 0.3, 0.66, 'moss', 0x8d9682, sx * 1.78, 3.55, 1.55);
        p.box(0.66, 0.32, 0.66, 'moss', 0x8d9682, sx * 1.78, 0.66, 1.55);
      }
      p.box(4.5, 0.45, 4.1, 'moss', 0x8d9682, 0, 3.62, 0);              // Gebälk
      p.prism(4.9, 1.35, 4.5, 'stone', 0x6e6a62, 0, 3.85, 0);           // Steindach
      p.box(0.13, 0.95, 0.13, 'stone', 0x9aa48e, 0, 5.55, 2.05);        // Kreuz am Giebel
      p.box(0.62, 0.13, 0.13, 'stone', 0x9aa48e, 0, 5.68, 2.05);
      // Eisentor, dahinter dunkle Gruft + schwaches Licht
      p.box(1.7, 2.55, 0.18, 'plain', 0x191713, 0, 1.78, 1.42);
      p.box(0.5, 0.7, 0.1, 'emissive', 0xffb84d, 0, 1.35, 1.5);
      for (let i = 0; i < 7; i++)
        p.box(0.055, 2.5, 0.055, 'plain', 0x2b2e33, -0.78 + i * 0.26, 1.78, 1.58);
      for (const y of [0.75, 1.8, 2.85])
        p.box(1.75, 0.09, 0.07, 'plain', 0x2b2e33, 0, y, 1.6);
      p.cyl(0.88, 0.88, 0.12, 'moss', 0xa4ab98, 0, 3.18, 1.45, 14, { rx: Math.PI / 2 }); // Bogen
      for (let i = 0; i < 2; i++)
        p.box(2.4 - i * 0.5, 0.24, 0.8, 'moss', 0x99a18e, 0, 0.12 + i * 0.24, 2.55 - i * 0.55);
      // Obelisken + Grabsteine daneben, tote Hecke, Laternen
      for (const sx of [-1, 1]) {
        p.box(0.72, 0.85, 0.72, 'moss', 0x8d9682, sx * 2.95, 0.43, 1.35);
        p.cone(0.42, 2.15, 'moss', 0xa4ab98, sx * 2.95, 1.93, 1.35, 4, { ry: Math.PI / 4 });
        p.box(0.72, 1.0, 0.16, 'moss', 0x99a18e, sx * 2.8, 0.55, -0.9, { rz: sx * 0.06 });
        wandLaterne(p, sx * 1.35, 1.15, 2.35);
        p.box(0.09, 1.0, 0.09, 'plain', 0x2b2e33, sx * 1.35, 0.5, 2.35);
      }
      p.laub(0.8, 0x2c4d26, 0x527a3e, 881, -2.6, 0.62, -1.9, 1.35, 0.72, 0.95);
      moosFleck(p, 1.95, 2.3, 1.42, 0.7, 0, 157);
      schutt(p, 2.5, 2.9, 5, 0.9, 163, 'moss', 0x8d9682);
      // Gruft bleibt verschlossen (Eisentor), Kollision als Box statt Kreis
      p.colliders.push({ x: 0, z: -0.25, w: 3.9, d: 3.3 });
      for (const sx of [-1, 1]) p.colliders.push({ x: sx * 2.95, z: 1.35, r: 0.52 });
      return ende(p, 'friedhof-grabmal');
    },
  },
  'friedhof-kapelle': {
    name: 'Friedhofskapelle', category: 'Gebäude', footprint: 3.5, height: 11.1,
    enterable: true, raum: { w: 5.6, d: 7.6 }, interiorLight: [0, 1.6, -2.6],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 5.6, d: 7.6, wandTop: 4.4, mat: 'stone', hex: 0xaaa294, t: 0.4,
        tuer: { at: 0, w: 1.45, h: 2.7 },
        fensterHinten: [{ at: 0, y: 3.1, w: 1.0, h: 2.2 }],
        fensterLinks: [-2.4, 0.2, 2.6].map((at) => ({ at, y: 2.9, w: 0.7, h: 1.9 })),
        fensterRechts: [-2.4, 0.2, 2.6].map((at) => ({ at, y: 2.9, w: 0.7, h: 1.9 })),
        sockel: { h: 0.5, mat: 'moss', hex: 0x848e7a },
        boden: { mat: 'plain', hex: 0x8d8880 },
      });
      p.prism(6.5, 2.7, 8.5, 'roof', 0x3a444e, 0, 4.4, 0);
      // Glockentürmchen vorn auf dem First
      p.box(1.5, 1.9, 1.5, 'stone', 0x9a958a, 0, 7.35, 2.9);
      fensterDunkel(p, 0, 7.55, 3.68, 0, 0.55, 1.0, 0x55504a);
      p.cone(1.35, 1.9, 'roof', 0x3c4854, 0, 9.25, 2.9, 4, { ry: Math.PI / 4 });
      p.box(0.1, 0.95, 0.1, 'plain', 0xc9a227, 0, 10.55, 2.9);
      p.box(0.55, 0.1, 0.1, 'plain', 0xc9a227, 0, 10.68, 2.9);
      // Portal offen + Buntglas-Fenster (farbig getönte Scheiben)
      p.add(new THREE.TorusGeometry(0.85, 0.18, 8, 16, Math.PI), 'stone', 0x8f8a82,
            0, 2.72, 3.84);
      tuerDoppelOffen(p, 0, 3.8, 0, 1.45, 2.7, 0x4c3520);
      fenster(p, 0, 5.35, 4.28, 0, 0.8, 1.5);
      p.box(0.34, 0.5, 0.05, 'glas', 0xc26a7a, -0.2, 5.6, 4.3);
      p.box(0.34, 0.5, 0.05, 'glas', 0x6a8ac2, 0.2, 5.05, 4.3);
      for (const sx of [-1, 1]) for (const z of [-2.4, 0.2, 2.6]) {
        fenster(p, sx * 2.82, 2.9, z, sx * Math.PI / 2, 0.7, 1.9);
        p.box(0.55, 3.1, 0.85, 'stone', 0x99938a, sx * 2.95, 1.8, z - 1.3); // Strebepfeiler
        p.colliders.push({ x: sx * 2.95, z: z - 1.3, w: 0.55, d: 0.85 });
      }
      fenster(p, 0, 3.1, -3.82, Math.PI, 1.0, 2.2);
      // Gräber + Eisenzaun-Stücke + Weg
      for (const [x, z, rz] of [[-3.9, 2.2, 0.07], [-4.2, 0.2, -0.05], [3.95, 1.4, 0.1], [4.15, -1.2, 0]] as const) {
        p.box(0.78, 1.1, 0.17, 'moss', 0x99a18e, x, 0.58, z, { ry: x > 0 ? -0.35 : 0.35, rz });
        p.box(0.95, 0.22, 1.5, 'moss', 0x677a48, x, 0.11, z + 0.55, { ry: x > 0 ? -0.35 : 0.35 });
      }
      for (let i = 0; i < 5; i++)
        p.box(0.06, 1.05, 0.06, 'plain', 0x2b2e33, -2.6 + i * 0.5, 0.53, 5.6);
      p.box(2.3, 0.08, 0.06, 'plain', 0x2b2e33, -1.6, 0.92, 5.6);
      for (let i = 0; i < 3; i++)
        p.box(1.35, 0.1, 0.9, 'cobble', 0x8d8a84, (i % 2) * 0.16 - 0.08, 0.05, 4.75 + i * 0.95);
      wandLaterne(p, 1.25, 2.5, 3.95);
      moosFleck(p, -2.82, 1.2, 3.1, 0.85, -Math.PI / 2, 167);
      p.laub(0.72, 0x2c4d26, 0x527a3e, 887, 3.3, 0.58, 3.6, 1.2, 0.72, 1);
      // Innenraum: Bänke, Altar, Kerzen
      deckenbalken(p, 0, 0, 5.6, 7.6, 4.2);
      teppich(p, 0, -0.2, 0, 1.5, 6.4, 0x5c3a4a);
      for (const z of [1.9, 0.3, -1.3]) {
        kirchenbank(p, -1.5, z, 0, 1.9);
        kirchenbank(p, 1.5, z, 0, 1.9);
      }
      altar(p, 0, -3.05, 0);
      for (const sx of [-1, 1]) {
        p.cyl(0.06, 0.14, 1.25, 'plain', 0x3c4046, sx * 1.55, 0.73, -2.45, 8, { innen: true });
        kerze(p, sx * 1.55, 1.36, -2.45);
        p.colliders.push({ x: sx * 1.55, z: -2.45, r: 0.18 });
      }
      return ende(p, 'friedhof-kapelle');
    },
  },
  teleporter: {
    name: 'Teleporter (Steinkreis)', category: 'Ruinen', footprint: 3.3, height: 4.9,
    build() {
      const p = new TreeParts();
      // Zwei Plattform-Stufen mit Runenring
      p.cyl(3.5, 3.8, 0.42, 'moss', 0x8d9682, 0, 0.21, 0, 18);
      p.cyl(2.75, 3.0, 0.42, 'cobble', 0x9b978f, 0, 0.62, 0, 18);
      p.cyl(2.15, 2.15, 0.1, 'stone', 0x6e6a72, 0, 0.87, 0, 18);
      for (let i = 0; i < 14; i++) {                                    // leuchtende Runen
        const a = (i / 14) * Math.PI * 2;
        p.box(0.34, 0.07, 0.16, 'emissive', 0xffc978,
              Math.sin(a) * 1.82, 0.95, Math.cos(a) * 1.82, { ry: a });
      }
      for (let i = 0; i < 3; i++)                                       // Stufen vorn
        p.box(1.9 - i * 0.35, 0.26, 0.7, 'moss', 0x99a18e, 0, 0.13 + i * 0.27, 3.95 - i * 0.55);
      // Fünf Menhire, einer umgestürzt
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.63;
        const x = Math.sin(a) * 3.35, z = Math.cos(a) * 3.35;
        if (i === 3) {
          felsBlock(p, 1.05, 'moss', 0x8d9682, x, 0.55, z, 0.62, 0.55, 1.5, a, 173);
        } else {
          felsBlock(p, 1.25, 'moss', i % 2 ? 0x99a18e : 0x8d9682, x, 1.85, z,
                    0.58, 1.55, 0.42, a, 179 + i * 7);
          p.box(0.3, 0.5, 0.08, 'emissive', 0xffc978,
                Math.sin(a) * 2.92, 2.15, Math.cos(a) * 2.92, { ry: a }); // Rune am Stein
        }
      }
      // Kristall-Cluster an drei Punkten + schwebender Hauptkristall
      const cluster = (x: number, z: number, s: number) => {
        stein(p, 0.5 * s, 'stone', 0x6e6a72, x, 0.95, z, 1.2, 0.55, 1.1, x, 181);
        kristall(p, x, 1.55 * s, z, 1.5 * s, 0.3 * s, 0x9a86c8, 0.14, x);
        kristall(p, x + 0.42 * s, 1.25 * s, z + 0.18 * s, 0.95 * s, 0.2 * s, 0x86a8c8, 0.42, z);
        kristall(p, x - 0.4 * s, 1.18 * s, z - 0.12 * s, 0.8 * s, 0.17 * s, 0xb49ad8, -0.38, x + z);
      };
      cluster(-2.05, -1.35, 1); cluster(2.1, -1.25, 0.85); cluster(1.95, 1.65, 0.7);
      p.cyl(0.55, 0.75, 0.65, 'stone', 0x6e6a72, 0, 1.22, 0, 10);      // Sockel Mitte
      kristall(p, 0, 2.85, 0, 2.5, 0.52, 0xa892d4, 0.06, 0.4);         // schwebt über dem Sockel
      kristall(p, 0.85, 2.15, 0.5, 0.85, 0.18, 0x86a8c8, 0.5, 1.1);    // Splitter in der Luft
      kristall(p, -0.8, 2.45, -0.45, 0.7, 0.15, 0xb49ad8, -0.45, 2.2);
      schutt(p, -3.4, 2.6, 6, 1.1, 191, 'moss', 0x8d9682);
      p.laub(0.62, 0x33572b, 0x63904a, 893, 3.75, 0.5, 2.5, 1.2, 0.68, 1);
      moosFleck(p, -2.95, 0.55, 1.85, 0.75, 0.9, 193);
      return p.list;
    },
  },
  'hoehle-eingang': {
    name: 'Höhleneingang', category: 'Natur', footprint: 3.9, height: 8.0,
    build() {
      const p = new TreeParts();
      // Felswand aus Blöcken mit dunkler Öffnung (Front +Z)
      felsBlock(p, 2.3, 'stone', 0x7d7a74, -3.35, 2.2, -1.15, 1.0, 1.35, 0.9, 0.4, 197);
      felsBlock(p, 2.3, 'stone', 0x86827c, 3.4, 2.25, -1.2, 0.95, 1.4, 0.9, 2.2, 199);
      felsBlock(p, 2.6, 'stone', 0x7a766e, 0, 5.85, -1.25, 1.7, 0.78, 0.95, 0.15, 211);
      felsBlock(p, 1.7, 'stone', 0x8d8a84, -4.35, 1.15, 0.55, 1.0, 0.95, 0.9, 1.1, 223);
      felsBlock(p, 1.6, 'stone', 0x807c76, 4.45, 1.0, 0.45, 1.05, 0.85, 0.9, 2.8, 227);
      felsBlock(p, 1.9, 'moss', 0x8d9682, -1.9, 6.35, -1.15, 1.25, 0.62, 0.95, 0.7, 229);
      felsBlock(p, 1.7, 'moss', 0x99a18e, 2.15, 6.2, -1.2, 1.15, 0.58, 0.9, 1.9, 233);
      // Höhleninneres: dunkler Gang, nach hinten verjüngt
      p.box(3.5, 4.1, 0.4, 'plain', 0x0d0c0a, 0, 2.05, -2.35);         // Rückwand schwarz
      p.box(3.05, 3.85, 0.25, 'plain', 0x12100d, 0, 1.95, -0.55);       // dunkle Öffnung
      p.box(0.5, 4.1, 3.4, 'stone', 0x4c4a46, -1.85, 2.05, -0.75, { ry: 0.16 });
      p.box(0.5, 4.1, 3.4, 'stone', 0x454341, 1.85, 2.05, -0.75, { ry: -0.16 });
      p.box(4.1, 0.6, 3.6, 'stone', 0x3f3d3a, 0, 4.25, -0.8);          // Decke
      p.box(3.9, 0.22, 3.9, 'dirt', 0x4a3d2f, 0, 0.11, -0.55);         // Höhlenboden
      // Stalaktiten + Kristall-Glimmen tief innen
      for (const [x, h] of [[-1.25, 1.15], [-0.35, 1.55], [0.55, 1.0], [1.3, 1.35]] as const)
        p.cone(0.24, h, 'stone', 0x6e6a62, x, 4.0 - h / 2, 0.55, 7, { rx: Math.PI });
      kristall(p, -1.35, 0.75, -1.75, 1.15, 0.22, 0x86a8c8, 0.3, 0.5);
      kristall(p, 1.45, 0.6, -1.9, 0.9, 0.18, 0x9a86c8, -0.35, 1.4);
      // Geröll, Knochen, Moos, toter Busch, Pfadsteine
      schutt(p, -2.3, 1.9, 8, 1.5, 239);
      schutt(p, 2.5, 1.7, 7, 1.4, 241);
      for (let i = 0; i < 3; i++)
        p.cyl(0.05, 0.06, 0.85, 'plain', 0xe2dcc8, -0.9 + i * 0.55, 0.14, 1.55 - i * 0.22, 6,
              { rz: Math.PI / 2, ry: i * 0.65 });
      stein(p, 0.3, 'plain', 0xe8e2d2, 0.95, 0.24, 1.35, 0.9, 0.85, 1.05, 0.5, 243); // Schädel-Andeutung
      moosFleck(p, -3.55, 3.6, 0.75, 0.95, -0.5, 247);
      moosFleck(p, 3.7, 3.1, 0.65, 0.8, 0.55, 251);
      p.limb(4.15, 0.05, 1.65, 4.45, 1.25, 1.8, 0.09, 0.04, 'planks', 0x5d4a38);
      p.limb(4.38, 0.85, 1.75, 5.05, 1.6, 1.45, 0.045, 0.02, 'planks', 0x54432f);
      p.limb(4.4, 1.0, 1.78, 3.95, 1.85, 2.1, 0.04, 0.018, 'planks', 0x54432f);
      for (let i = 0; i < 3; i++)
        stein(p, 0.5, 'stone', 0x8d8a84, (i % 2) * 0.5 - 0.25, 0.14, 2.7 + i * 1.0, 1.25, 0.32, 0.95, i, 257 + i);
      p.laub(0.85, 0x2c4d26, 0x527a3e, 897, -4.35, 0.65, 2.1, 1.25, 0.7, 1);
      return p.list;
    },
  },
  'lager-zeltplatz': {
    name: 'Zeltplatz (Lager)', category: 'Deko', footprint: 3.8, height: 2.9,
    build() {
      const p = new TreeParts();
      p.cyl(4.4, 4.7, 0.14, 'dirt', 0x7a6248, 0, 0.07, 0, 18);         // festgetretener Platz
      const zeltBau = (x: number, z: number, ry: number, hex: number, s = 1) => {
        const dx = Math.sin(ry), dz = Math.cos(ry);
        p.prism(2.7 * s, 1.95 * s, 3.2 * s, 'plain', hex, x, 0.1, z, { ry });
        p.prism(2.82 * s, 0.42 * s, 3.32 * s, 'plain', 0x8a7a5c, x, 0.02, z, { ry });
        p.box(0.85 * s, 1.4 * s, 0.09, 'plain', 0x33291c,
              x + dx * 1.62 * s, 0.82 * s, z + dz * 1.62 * s, { ry });
        p.box(0.48 * s, 1.35 * s, 0.07, 'plain', hex,
              x + dx * 1.66 * s + Math.cos(ry) * 0.55 * s, 0.8 * s,
              z + dz * 1.66 * s - Math.sin(ry) * 0.55 * s, { ry, rz: -0.13 });
        p.cyl(0.045, 0.045, 2.35 * s, 'planks', HOLZ_DUNKEL,
              x + dx * 1.75 * s, 1.2 * s, z + dz * 1.75 * s, 6);
        p.cyl(0.045, 0.045, 2.35 * s, 'planks', HOLZ_DUNKEL,
              x - dx * 1.75 * s, 1.2 * s, z - dz * 1.75 * s, 6);
      };
      zeltBau(-2.85, -1.7, 0.85, 0xa89a78);
      zeltBau(2.95, -1.55, -0.95, 0x8a9478, 0.92);
      zeltBau(0.25, -3.35, 0.12, 0xb08a68, 0.85);
      // Lagerfeuer in der Mitte
      p.cyl(0.85, 0.98, 0.16, 'dirt', 0x453729, 0, 0.16, 0.35, 12);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        stein(p, 0.23, 'stone', 0x8d8a84, Math.sin(a) * 0.82, 0.24, 0.35 + Math.cos(a) * 0.82, 1.15, 0.72, 0.95, a, 263 + i);
      }
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.4;
        p.cyl(0.085, 0.105, 0.95, 'planks', 0x4a3423, Math.sin(a) * 0.24, 0.34, 0.35 + Math.cos(a) * 0.24, 7,
              { rx: Math.cos(a) * 0.8, rz: Math.sin(a) * 0.8 });
      }
      p.cone(0.4, 1.0, 'emissive', 0xff7a2e, 0, 0.85, 0.35, 9);
      p.cone(0.24, 0.72, 'emissive', 0xffd23d, 0.12, 0.78, 0.42, 8);
      for (const [x, z, ry] of [[-1.75, 1.15, 0.5], [1.8, 1.3, -0.45], [0.1, 2.35, 0.05]] as const)
        p.cyl(0.26, 0.29, 2.1, 'planks', 0x6e5138, x, 0.3, z, 9, { rz: Math.PI / 2, ry });
      // Vorräte, Trockengestell, Laternenpfahl, Holzvorrat
      p.box(0.85, 0.62, 0.85, 'planks', 0x9a7a52, -3.55, 0.38, 1.35, { ry: 0.3 });
      p.box(0.7, 0.5, 0.7, 'planks', 0xa37f55, -3.45, 0.95, 1.3, { ry: -0.15 });
      p.cyl(0.4, 0.44, 0.92, 'planks', 0x8a6844, 3.65, 0.53, 1.15, 11);
      stein(p, 0.5, 'plain', 0xb8a888, 3.15, 0.36, 2.15, 0.95, 0.78, 0.95, 0.4, 271); // Sack
      for (const sx of [-1, 1]) p.box(0.11, 1.65, 0.11, 'planks', HOLZ_DUNKEL, 3.15 + sx * 1.05, 0.83, -3.15);
      p.cyl(0.04, 0.04, 2.25, 'planks', HOLZ, 3.15, 1.6, -3.15, 6, { rz: Math.PI / 2 });
      p.box(0.72, 0.95, 0.06, 'plain', 0xcabfa2, 2.7, 1.08, -3.15, { rz: 0.05 });   // Wäsche
      p.box(0.55, 0.75, 0.06, 'plain', 0x8a6a5c, 3.62, 1.18, -3.15, { rz: -0.06 });
      p.box(0.12, 2.5, 0.12, 'planks', HOLZ_DUNKEL, -1.55, 1.25, 2.75);
      p.box(0.85, 0.1, 0.1, 'planks', HOLZ_DUNKEL, -1.2, 2.42, 2.75);
      wandLaterne(p, -0.85, 2.05, 2.75);
      holzStapel(p, -3.9, -0.35, 0.4);
      p.cyl(0.28, 0.28, 1.45, 'plain', 0x6e5a4a, 1.95, 0.32, 3.15, 9, { rz: Math.PI / 2, ry: 0.35 }); // Schlafsack
      return p.list;
    },
  },
  'marktstand-gross': {
    name: 'Großer Marktstand', category: 'Deko', footprint: 3.3, height: 4.2,
    build() {
      const p = new Parts();
      // L-Theke + Rückregal
      p.box(5.6, 1.05, 1.5, 'planks', HOLZ, 0, 0.53, 1.15);
      p.box(5.85, 0.13, 1.75, 'planks', 0x9a7a52, 0, 1.12, 1.15);
      p.box(1.5, 1.05, 3.4, 'planks', HOLZ, -2.55, 0.53, -0.35);
      p.box(5.4, 0.12, 0.85, 'planks', HOLZ, 0, 1.55, -1.75);          // Regal hinten
      p.box(5.4, 0.12, 0.85, 'planks', HOLZ, 0, 2.25, -1.75);
      for (const sx of [-1, 1]) p.box(0.16, 2.4, 0.16, 'planks', HOLZ_DUNKEL, sx * 2.6, 1.2, -1.75);
      for (const [x, z] of [[-2.95, 1.95], [2.95, 1.95], [-2.95, -1.95], [2.95, -1.95], [0, 1.95]] as const)
        p.box(0.19, 3.35, 0.19, 'planks', HOLZ_DUNKEL, x, 1.68, z);
      // Gestreiftes Zeltdach (zwei Flächen, First entlang X)
      for (const sz of [-1, 1]) {
        p.box(6.9, 0.09, 2.75, 'plain', 0xd6c8ac, 0, 3.72, sz * 1.13, { rx: sz * 0.42 });
        for (let i = 0; i < 5; i++)
          p.box(0.72, 0.11, 2.75, 'plain', 0x7c4236, -2.75 + i * 1.38, 3.74, sz * 1.13, { rx: sz * 0.42 });
      }
      p.box(7.0, 0.16, 0.24, 'planks', HOLZ_DUNKEL, 0, 4.28, 0);
      p.box(6.9, 0.42, 0.06, 'plain', 0x7c4236, 0, 3.05, 2.32);        // Volant vorn
      // Waren auf der Theke: Kisten mit Obst/Gemüse/Brot
      const ware: [number, number][] = [[0xa84e44, -2.15], [0xbc7c3e, -0.75], [0x6d8a44, 0.65], [0xa68d58, 2.05]];
      for (const [hex, x] of ware) {
        p.box(1.15, 0.42, 0.95, 'planks', 0x9a7a52, x, 1.4, 1.15);
        for (let i = 0; i < 6; i++)
          stein(p, 0.17, 'plain', hex, x - 0.36 + (i % 3) * 0.36, 1.68 + Math.floor(i / 3) * 0.16,
                0.95 + (i % 2) * 0.38, 1, 0.85, 1, i * 0.8, 277 + i);
      }
      for (let i = 0; i < 5; i++)                                       // Töpfe/Krüge im Regal
        p.cyl(0.17, 0.23, 0.5, 'plain', [0xa8684a, 0x8a9a8e, 0x9a7a52, 0x7a8a9c, 0xa8684a][i],
              -2.1 + i * 1.05, 1.86, -1.75, 9);
      for (let i = 0; i < 4; i++)                                       // Stoffballen oben
        p.cyl(0.19, 0.19, 1.15, 'plain', [0x7a5a6e, 0x5c6e7a, 0x8a7a4c, 0x6e4a3e][i],
              -1.8 + i * 1.2, 2.5, -1.75, 9, { rz: Math.PI / 2 });
      // Waage, Schild, Laternen, Fässer/Säcke daneben
      p.box(0.09, 1.05, 0.09, 'plain', 0x3c4046, 2.85, 1.72, 0.55);
      p.box(1.15, 0.07, 0.07, 'plain', 0x3c4046, 2.85, 2.26, 0.55, { rz: 0.07 });
      for (const sx of [-1, 1]) {
        p.box(0.04, 0.42, 0.04, 'plain', 0x3c4046, 2.85 + sx * 0.52, 2.02, 0.55);
        p.cyl(0.27, 0.16, 0.1, 'plain', 0xc9a227, 2.85 + sx * 0.52, 1.8, 0.55, 10);
      }
      p.box(1.7, 0.55, 0.08, 'planks', 0x9a7a52, -1.5, 2.78, 2.0, { rx: 0.08 }); // Schild
      p.box(1.3, 0.13, 0.1, 'plain', 0x4a3826, -1.5, 2.78, 2.02, { rx: 0.08 });
      wandLaterne(p, -2.95, 2.85, 2.12); wandLaterne(p, 2.95, 2.85, 2.12);
      p.cyl(0.44, 0.48, 1.0, 'planks', 0x8a6844, 3.55, 0.5, 1.5, 11);
      stein(p, 0.55, 'plain', 0xb8a888, 3.5, 0.4, 0.35, 0.95, 0.8, 0.95, 0.5, 283);
      stein(p, 0.48, 'plain', 0xa89a78, -3.6, 0.36, 1.7, 0.95, 0.78, 0.95, 1.2, 293);
      p.colliders.push(
        { x: 0, z: 1.15, w: 5.6, d: 1.5 }, { x: -2.55, z: -0.35, w: 1.5, d: 3.4 },
        { x: 0, z: -1.75, w: 5.4, d: 0.85 }, { x: 3.55, z: 1.5, r: 0.5 });
      return ende(p, 'marktstand-gross');
    },
  },
  'brunnen-gross': {
    name: 'Großer Springbrunnen', category: 'Deko', footprint: 3.2, height: 5.7,
    build() {
      const p = new Parts();
      p.cyl(3.35, 3.6, 0.35, 'cobble', 0x9b978f, 0, 0.18, 0, 18);      // Pflasterring
      p.cyl(2.85, 3.05, 1.05, 'stone', 0xa8a195, 0, 0.72, 0, 16);      // Beckenwand
      p.cyl(3.08, 2.92, 0.26, 'stone', 0x8f8a82, 0, 1.32, 0, 16);      // Beckenrand
      p.cyl(2.62, 2.62, 0.1, 'plain', 0x2a5568, 0, 1.28, 0, 16);       // Wasser
      for (let i = 0; i < 8; i++) {                                     // Randpfeilerchen
        const a = (i / 8) * Math.PI * 2 + 0.39;
        p.box(0.34, 0.62, 0.34, 'stone', 0x99938a, Math.sin(a) * 2.98, 1.55, Math.cos(a) * 2.98, { ry: a });
        stein(p, 0.19, 'stone', 0xa8a195, Math.sin(a) * 2.98, 1.98, Math.cos(a) * 2.98, 1, 0.95, 1, a, 307 + i);
      }
      // Mittelsäule mit oberer Schale
      p.cyl(0.62, 0.85, 0.7, 'stone', 0x99938a, 0, 1.55, 0, 12);
      p.cyl(0.34, 0.46, 1.7, 'stone', 0xa8a195, 0, 2.7, 0, 12);
      p.cyl(0.52, 0.4, 0.35, 'stone', 0x8f8a82, 0, 3.62, 0, 12);
      p.cyl(1.45, 0.75, 0.55, 'stone', 0xa8a195, 0, 4.0, 0, 16);       // obere Schale
      p.cyl(1.32, 1.32, 0.09, 'plain', 0x357a9c, 0, 4.3, 0, 16);
      p.cyl(0.2, 0.3, 0.75, 'stone', 0x99938a, 0, 4.62, 0, 10);
      stein(p, 0.3, 'plain', 0xc9a227, 0, 5.18, 0, 0.85, 1.15, 0.85, 0.4, 311); // vergoldete Spitze
      // Wasserspeier + fallende Wasserfäden
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.78;
        const dx = Math.sin(a), dz = Math.cos(a);
        stein(p, 0.3, 'stone', 0x8f8a82, dx * 0.52, 3.15, dz * 0.52, 0.85, 0.95, 1.05, a, 313 + i);
        p.box(0.13, 1.85, 0.13, 'plain', 0x9fc8dc, dx * 1.28, 3.32, dz * 1.28,
              { rx: dz * 0.24, rz: -dx * 0.24 });
        p.box(0.1, 0.75, 0.1, 'plain', 0x9fc8dc, dx * 0.78, 2.72, dz * 0.78,
              { rx: dz * 0.3, rz: -dx * 0.3 });
      }
      p.cone(0.16, 0.65, 'plain', 0xb8d8e8, 0, 5.35, 0, 8);             // Fontäne oben
      // Bänke + Laternen rundherum angedeutet
      for (const sx of [-1, 1]) {
        p.box(1.9, 0.14, 0.55, 'planks', HOLZ, sx * 3.85, 0.55, 0, { ry: Math.PI / 2 });
        p.box(0.5, 0.5, 0.45, 'stone', 0x8f8a82, sx * 3.85, 0.25, -0.65);
        p.box(0.5, 0.5, 0.45, 'stone', 0x8f8a82, sx * 3.85, 0.25, 0.65);
      }
      return p.list;
    },
  },
  'laterne-strasse': {
    name: 'Straßenlaterne (Doppelarm)', category: 'Deko', footprint: 0.32, height: 4.7,
    build() {
      const p = new Parts();
      p.cyl(0.42, 0.58, 0.55, 'stone', 0x8f8a82, 0, 0.28, 0, 10);      // Steinsockel
      p.cyl(0.2, 0.3, 0.5, 'plain', 0x2b2e33, 0, 0.78, 0, 10);         // Eisenfuß
      p.cyl(0.075, 0.11, 3.1, 'plain', 0x2b2e33, 0, 2.5, 0, 9);        // Mast
      p.cyl(0.16, 0.16, 0.18, 'plain', 0x3c4046, 0, 1.75, 0, 9);       // Zierringe
      p.cyl(0.14, 0.14, 0.16, 'plain', 0x3c4046, 0, 3.35, 0, 9);
      p.box(0.85, 0.07, 0.07, 'plain', 0x2b2e33, 0, 2.95, 0);          // Leiterstange
      stein(p, 0.13, 'plain', 0xc9a227, 0, 4.62, 0, 1, 1.1, 1, 0.3, 317); // Spitze
      p.cone(0.17, 0.34, 'plain', 0x2b2e33, 0, 4.32, 0, 8);
      for (const sx of [-1, 1]) {
        // Geschwungener Arm aus drei Segmenten
        p.box(0.85, 0.09, 0.09, 'plain', 0x2b2e33, sx * 0.45, 4.12, 0, { rz: sx * 0.24 });
        p.box(0.7, 0.08, 0.08, 'plain', 0x2b2e33, sx * 1.08, 4.32, 0, { rz: sx * -0.1 });
        p.box(0.5, 0.07, 0.07, 'plain', 0x2b2e33, sx * 0.62, 3.78, 0, { rz: sx * 0.78 }); // Strebe
        p.box(0.06, 0.34, 0.06, 'plain', 0x2b2e33, sx * 1.38, 4.12, 0);
        // Laternenkäfig mit Glas, Rahmen und Kappe
        p.box(0.46, 0.58, 0.46, 'emissive', 0xffd9a0, sx * 1.38, 3.68, 0);
        for (const cx of [-1, 1]) for (const cz of [-1, 1])
          p.box(0.06, 0.64, 0.06, 'plain', 0x2b2e33, sx * 1.38 + cx * 0.24, 3.68, cz * 0.24);
        p.box(0.58, 0.08, 0.58, 'plain', 0x2b2e33, sx * 1.38, 3.36, 0);
        p.cone(0.48, 0.4, 'plain', 0x2b2e33, sx * 1.38, 4.16, 0, 4, { ry: Math.PI / 4 });
        stein(p, 0.08, 'plain', 0xc9a227, sx * 1.38, 3.28, 0, 1, 1, 1, 0, 331);
      }
      return p.list;
    },
  },
  'garten-zaun-tor': {
    name: 'Gartenzaun mit Tor', category: 'Deko', footprint: 0, height: 1.75,
    build() {
      const p = new TreeParts();
      // Fußabdruck 0: Tordurchgang in der Mitte ist offen (wie Stadttor).
      const latten = (x0: number, n: number) => {
        for (let i = 0; i < n; i++) {
          const x = x0 + i * 0.42;
          p.box(0.17, 1.28, 0.06, 'planks', i % 2 ? 0xd8d2c2 : 0xcfc8b4, x, 0.66, 0);
          p.cone(0.13, 0.22, 'planks', 0xd8d2c2, x, 1.4, 0, 4, { ry: Math.PI / 4 });
        }
        p.box(n * 0.42 + 0.15, 0.13, 0.07, 'planks', 0xb8b09a, x0 + (n - 1) * 0.21, 1.05, -0.07);
        p.box(n * 0.42 + 0.15, 0.13, 0.07, 'planks', 0xb8b09a, x0 + (n - 1) * 0.21, 0.42, -0.07);
      };
      latten(-3.55, 6); latten(1.45, 6);
      for (const sx of [-1, 1]) {                                       // Torpfosten
        p.box(0.26, 1.62, 0.26, 'planks', HOLZ_DUNKEL, sx * 1.05, 0.81, 0);
        stein(p, 0.19, 'planks', HOLZ_DUNKEL, sx * 1.05, 1.76, 0, 1, 0.95, 1, 0.4, 337);
        p.box(0.26, 1.45, 0.26, 'planks', HOLZ_DUNKEL, sx * 3.95, 0.73, 0);
      }
      // Halb offenes Tor (um den linken Pfosten geschwenkt)
      const torRy = -0.62, hx = -1.05;
      const tx = (d: number) => hx + Math.cos(torRy) * d;
      const tz = (d: number) => -Math.sin(torRy) * d;
      for (let i = 0; i < 4; i++) {
        const d = 0.32 + i * 0.42;
        p.box(0.17, 1.22, 0.06, 'planks', 0xd8d2c2, tx(d), 0.64, tz(d), { ry: torRy });
        p.cone(0.13, 0.2, 'planks', 0xd8d2c2, tx(d), 1.34, tz(d), 4, { ry: torRy + Math.PI / 4 });
      }
      p.box(1.85, 0.13, 0.07, 'planks', HOLZ_DUNKEL, tx(0.95), 1.02, tz(0.95), { ry: torRy });
      p.box(1.85, 0.13, 0.07, 'planks', HOLZ_DUNKEL, tx(0.95), 0.4, tz(0.95), { ry: torRy });
      p.box(1.95, 0.12, 0.06, 'planks', HOLZ_DUNKEL, tx(0.95), 0.71, tz(0.95), { ry: torRy, rz: 0.36 });
      stein(p, 0.09, 'plain', 0x2b2e33, tx(1.78), 0.85, tz(1.78), 1, 1, 1, 0, 347); // Griff
      // Rosenranken am rechten Pfosten + Hecke + Plattenweg
      p.limb(1.12, 0.05, 0.16, 0.92, 1.55, 0.2, 0.045, 0.025, 'planks', 0x44542f);
      p.laub(0.5, 0x2f5226, 0x63904a, 907, 1.05, 1.45, 0.18, 0.95, 0.85, 0.8);
      for (let i = 0; i < 5; i++)
        p.box(0.13, 0.13, 0.13, 'plain', 0xa84e5c, 0.82 + (i % 3) * 0.24, 1.25 + Math.floor(i / 3) * 0.35,
              0.42, { ry: i * 0.7 });
      p.laub(0.85, 0x2c4d26, 0x5c8a44, 911, -2.9, 0.62, -0.75, 1.7, 0.75, 0.85);
      p.laub(0.8, 0x33572b, 0x56763a, 919, 2.95, 0.58, -0.75, 1.6, 0.72, 0.85);
      for (let i = 0; i < 3; i++)
        p.box(1.15, 0.09, 0.8, 'cobble', 0x9b978f, (i % 2) * 0.14 - 0.07, 0.045, 0.75 + i * 0.9);
      p.cyl(0.3, 0.24, 0.55, 'plain', 0xa8684a, -1.65, 0.28, 0.75, 10); // Blumentopf
      p.laub(0.42, 0x3a6130, 0x5f7f42, 929, -1.65, 0.72, 0.75, 1, 0.75, 1);
      // Zaunsegmente + Pfosten + halb offenes Tor; Durchgang daneben frei
      p.colliders.push(
        { x: -2.5, z: 0, w: 3.0, d: 0.22 }, { x: 2.5, z: 0, w: 3.0, d: 0.22 },
        { x: -1.05, z: 0, r: 0.17 }, { x: 1.05, z: 0, r: 0.17 },
        { x: tx(0.95), z: tz(0.95), w: 1.9, d: 0.14, ry: torRy });
      return ende(p, 'garten-zaun-tor');
    },
  },
  heuschober: {
    name: 'Heuschober', category: 'Deko', footprint: 2.3, height: 5.7,
    build() {
      const p = new Parts();
      p.cyl(2.15, 2.45, 0.3, 'dirt', 0x8a7350, 0, 0.15, 0, 14);        // Untergrund
      // Geschichteter Heukegel (drei Lagen, Stroh-Textur)
      p.cyl(1.55, 2.25, 1.5, 'thatch', 0xa68d58, 0, 1.0, 0, 14);
      p.cyl(0.95, 1.62, 1.35, 'thatch', 0xd4b46a, 0.06, 2.35, -0.04, 14);
      p.cone(1.05, 1.7, 'thatch', 0x9c814f, 0.1, 3.8, -0.06, 14);
      for (const [r, y] of [[2.02, 1.32], [1.42, 2.62], [0.82, 3.62]] as const)
        p.cyl(r, r + 0.12, 0.22, 'thatch', 0xa9873f, 0.03, y, -0.02, 14); // Schichtkanten
      p.box(0.14, 1.5, 0.14, 'planks', HOLZ_DUNKEL, 0.1, 4.95, -0.06, { rz: 0.05 }); // Mittelpfahl
      // Leiter + Heugabel + loses Heu
      for (const sx of [-1, 1])
        p.box(0.09, 3.3, 0.09, 'planks', HOLZ_DUNKEL, 1.55 + sx * 0.28, 1.5, 1.55, { rx: 0.42, ry: 0.78 });
      for (let i = 0; i < 5; i++)
        p.box(0.62, 0.07, 0.07, 'planks', HOLZ, 1.55, 0.55 + i * 0.58, 2.12 - i * 0.26, { ry: 0.78 });
      p.box(0.06, 1.9, 0.06, 'planks', HOLZ, -2.15, 0.95, 1.35, { rz: 0.38 });
      for (const s of [-1, 1])
        p.box(0.04, 0.5, 0.04, 'plain', 0x8a8f96, -2.52 + s * 0.11, 1.95, 1.35, { rz: 0.38 });
      for (let i = 0; i < 6; i++) {
        const a = i * 1.13 + 0.4;
        stein(p, 0.42, 'thatch', i % 2 ? 0xd4b46a : 0xa68d58,
              Math.sin(a) * 2.55, 0.2, Math.cos(a) * 2.55, 1.3, 0.45, 1.05, a, 349 + i);
      }
      p.cyl(0.62, 0.62, 1.0, 'thatch', 0xd0af62, -2.9, 0.62, -0.9, 12, { rz: Math.PI / 2, ry: 0.5 }); // Ballen
      return p.list;
    },
  },
  wassermuehle: {
    name: 'Wassermühle', category: 'Gebäude', footprint: 5.1, height: 9.5,
    enterable: true, raum: { cx: -0.6, w: 6.6, d: 5.6 }, interiorLight: [-3.15, 1.1, -0.8],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 6.6, d: 5.6, cx: -0.6, wandTop: 3.95, mat: 'stone', hex: 0xa8a08e, t: 0.4,
        tuer: { at: -1.7, w: 1.3, h: 2.4 },
        fensterVorn: [{ at: 1.3, y: 2.6 }],
        fensterHinten: [{ at: 0, y: 2.6 }, { at: 2.0, y: 2.6 }],
        fensterLinks: [{ at: 0, y: 3.4 }],
        sockel: { h: 0.55, mat: 'stone', hex: 0x87827a },
        boden: { mat: 'plain', hex: 0x8d8880 },
      });
      p.box(6.9, 0.3, 5.9, 'planks', HOLZ_DUNKEL, -0.6, 4.08, 0);      // Decke EG
      p.box(6.4, 2.3, 5.4, 'plaster', 0xcdbb9c, -0.6, 5.38, 0);        // OG Putz/Fachwerk
      for (const x of [-3.6, -0.6, 2.4]) {
        p.box(0.24, 2.3, 0.16, 'planks', HOLZ_DUNKEL, x, 5.38, 2.74);
        p.box(0.24, 2.3, 0.16, 'planks', HOLZ_DUNKEL, x, 5.38, -2.74);
      }
      p.box(6.5, 0.24, 0.16, 'planks', HOLZ_DUNKEL, -0.6, 6.42, 2.74);
      p.prism(7.6, 2.6, 6.7, 'roof', 0x7e5a44, -0.6, 6.53, 0);         // Dach (First Z)
      p.box(0.3, 0.24, 6.8, 'planks', HOLZ_DUNKEL, -0.6, 9.16, 0);
      schornstein(p, -2.2, 8.35, -1.5);
      tuerOffen(p, -2.3, 2.8, 0, 1.3, 2.4);
      fensterLaeden(p, 0.7, 2.6, 2.82); fenster(p, -2.3, 5.55, 2.74, 0, 0.65, 0.85);
      fenster(p, 0.9, 5.55, 2.74, 0, 0.65, 0.85);
      fenster(p, -0.6, 7.55, 3.38, 0, 0.55, 0.72);
      fenster(p, -0.6, 2.6, -2.82, Math.PI); fenster(p, 1.4, 2.6, -2.82, Math.PI);
      fenster(p, -3.92, 3.4, 0, -Math.PI / 2);
      wandLaterne(p, -1.15, 2.7, 2.98);
      // Mühlrad an der +X-Seite (zwei Kränze, Speichen, Schaufeln)
      const radX = 3.65, radY = 2.85, radR = 2.55;
      p.cyl(0.22, 0.22, 1.9, 'planks', HOLZ_DUNKEL, 2.95, radY, 0, 9, { rz: Math.PI / 2 }); // Achse
      p.cyl(0.48, 0.48, 1.15, 'planks', 0x6e4f33, radX, radY, 0, 10, { rz: Math.PI / 2 });  // Nabe
      for (const xo of [-0.48, 0.48]) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          p.box(0.16, 1.42, 0.24, 'planks', HOLZ_DUNKEL,
                radX + xo, radY + Math.sin(a) * radR, Math.cos(a) * radR, { rx: -a });
        }
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.26;
          p.box(0.13, radR, 0.13, 'planks', HOLZ,
                radX + xo, radY + Math.sin(a) * radR / 2, Math.cos(a) * radR / 2, { rx: -a + Math.PI / 2 });
        }
      }
      for (let i = 0; i < 12; i++) {                                    // Schaufelbretter
        const a = (i / 12) * Math.PI * 2 + 0.26;
        p.box(1.05, 0.62, 0.09, 'planks', i % 2 ? 0x8a6844 : 0x7d5c3d,
              radX, radY + Math.sin(a) * (radR - 0.18), Math.cos(a) * (radR - 0.18), { rx: -a });
      }
      // Stützgerüst + Mühlgraben mit Wasser + Schütz
      for (const sz of [-1, 1]) {
        p.box(0.26, 3.1, 0.26, 'planks', HOLZ_DUNKEL, 4.45, 1.55, sz * 1.15, { rz: 0.14 });
        p.box(0.2, 2.4, 0.2, 'planks', HOLZ_DUNKEL, 4.35, 2.2, sz * 0.55, { rx: sz * 0.5 });
      }
      p.box(0.3, 0.3, 2.9, 'planks', HOLZ_DUNKEL, 4.28, 3.05, 0);
      p.box(2.3, 0.85, 8.6, 'stone', 0x8d9682, 3.7, 0.42, 0);          // Grabenwände (Block)
      p.box(1.75, 0.16, 8.7, 'plain', 0x2a5568, 3.7, 0.9, 0);          // Wasser im Graben
      p.box(2.0, 1.5, 0.22, 'planks', 0x6e5138, 3.7, 1.35, -3.55);     // Schütztafel
      for (const sx of [-1, 1]) p.box(0.2, 2.2, 0.2, 'planks', HOLZ_DUNKEL, 3.7 + sx * 1.0, 1.1, -3.55);
      p.box(1.5, 0.14, 0.5, 'plain', 0x9fc8dc, 3.7, 0.98, 2.85);       // Schaum unter dem Rad
      // Mehlsäcke, Fässer, Karre-Rest
      stein(p, 0.52, 'plain', 0xcabfa2, -3.55, 0.42, 3.15, 0.95, 0.82, 0.95, 0.4, 353);
      stein(p, 0.46, 'plain', 0xb8a888, -2.75, 0.38, 3.35, 0.95, 0.8, 0.95, 1.1, 359);
      p.cyl(0.42, 0.46, 0.95, 'planks', 0x8a6844, 1.85, 0.48, 3.2, 11);
      moosFleck(p, 2.72, 1.15, 1.9, 0.8, Math.PI / 2, 367);
      // Mühlgraben + Radgerüst blockieren (nicht durchs Wasser laufen)
      p.colliders.push({ x: 3.7, z: 0, w: 2.3, d: 8.6 });
      // Innenraum: Mühlstein, Säcke, Tisch, Herd, Regal
      deckenbalken(p, -0.6, 0, 6.6, 5.6, 3.78);
      muhlstein(p, 0.85, -1.15, 0.15);
      saecke(p, -3.15, -2.0);
      tisch(p, -2.2, -0.1, 0, 1.5, 0.9);
      stuhl(p, -1.3, -0.1, -Math.PI / 2);
      kerze(p, -2.2, 0.81, -0.1);
      kamin(p, -3.55, -0.8, Math.PI / 2);
      regal(p, -0.7, -2.42, 0, 2.0);
      fassInnen(p, 1.95, 1.95); fassInnen(p, 1.15, 2.15);
      truhe(p, 1.9, 0.55, -Math.PI / 2);
      return ende(p, 'wassermuehle');
    },
  },
  steinbruecke: {
    name: 'Steinbrücke (begehbar)', category: 'Deko', footprint: 0, height: 4.3,
    build() {
      // v1.1.6 komplett neu UND jetzt wirklich begehbar (war vorher
      // kein Deck in terrain.groundAt): Pflaster-Fahrbahn im Bogen,
      // Brüstung mit Decksteinen, Bogenring aus Keilsteinen, zwei
      // Strompfeiler mit Eisbrecher-Nasen, Widerlager + Flügelmauern
      // + Rampen als Uferanschluss, Laternen Mitte + Enden.
      const spec = STEINBRUECKE;
      const p = new TreeParts();
      const deckY = (z: number) => brueckenDeckY(spec, z);
      const neigung = (z: number) => -Math.atan(brueckenDeckSlope(spec, z));
      // Fahrbahn: Tragkörper + Pflaster + Bordsteine, durchgehend
      for (let i = 0; i < 11; i++) {
        const z = -6.0 + i * 1.2;
        p.box(4.35, 0.6, 1.3, 'stone', 0x99938a,
          0, deckY(z) - 0.42, z, { rx: neigung(z) });
        p.box(3.55, 0.14, 1.3, 'cobble', i % 2 ? 0x9b978f : 0xa39d92,
          0, deckY(z) - 0.07, z, { rx: neigung(z) });
        for (const sx of [-1, 1])
          p.box(0.34, 0.2, 1.3, 'stone', 0x8f8a82,
            sx * 1.82, deckY(z) - 0.02, z, { rx: neigung(z) });
      }
      // Brüstung: Wand + Decksteine im Bogen, Pfosten an Enden/Mitte
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 11; i++) {
          const z = -6.0 + i * 1.2;
          p.box(0.42, 0.88, 1.3, 'stone', i % 2 ? 0xa8a195 : 0x9d978c,
            sx * 2.0, deckY(z) + 0.44, z, { rx: neigung(z) });
          p.box(0.58, 0.18, 1.34, 'stone', 0x8f8a82,
            sx * 2.0, deckY(z) + spec.railHeight, z, { rx: neigung(z) });
        }
        for (const pz of [-spec.deckHalfZ, 0, spec.deckHalfZ]) {
          p.box(0.62, 1.35, 0.62, 'stone', 0xa39d94,
            sx * 2.0, deckY(pz) + 0.55, pz);
          p.box(0.78, 0.16, 0.78, 'moss', 0x99a18e,
            sx * 2.0, deckY(pz) + 1.3, pz);
          p.box(0.14, 0.75, 0.14, 'plain', 0x2b2e33,
            sx * 2.0, deckY(pz) + 1.72, pz);
          wandLaterne(p, sx * 2.0, deckY(pz) + 2.28, pz);
        }
        // Brüstungs-Kollision nur auf Deckhöhe (höhenbewusst)
        p.colliders.push({
          x: sx * 2.0, z: 0, w: 0.5, d: spec.deckHalfZ * 2,
          y0: spec.deckEndY - 0.2, y1: spec.deckCrownY + spec.railHeight + 0.3,
        });
      }
      // Stirnwände + Bogenring aus Keilsteinen an beiden Seiten
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 11; i++) {
          const z = -6.0 + i * 1.2;
          p.box(0.34, 1.15, 1.3, 'moss', i % 2 ? 0x8d9682 : 0x99a18e,
            sx * 2.02, deckY(z) - 1.05, z, { rx: neigung(z) });
        }
        for (let i = 0; i < 13; i++) {
          const a = Math.PI * (0.04 + i * 0.077);
          p.box(0.42, 1.0, 0.82, 'stone', i % 2 ? 0xa8a195 : 0x8f8a82,
            sx * 2.06, 0.15 + Math.sin(a) * 1.72, Math.cos(a) * 5.1,
            { rx: a - Math.PI / 2 });
        }
      }
      p.box(4.5, 0.42, 1.0, 'moss', 0x848e7a, 0, deckY(0) - 0.85, 0);
      // Strompfeiler mit Eisbrecher-Nasen (spitz gegen die Strömung)
      for (const pz of [-3.1, 3.1]) {
        const top = deckY(pz) - 0.7;
        p.box(4.1, top + 1.9, 1.15, 'moss', 0x8d9682,
          0, (top - 1.9) / 2, pz);
        p.box(4.35, 0.3, 1.4, 'stone', 0x99938a, 0, top + 0.05, pz);
        for (const sx of [-1, 1]) {
          const nase = new THREE.CylinderGeometry(0.02, 0.85, top + 1.9, 4);
          nase.rotateY(Math.PI / 4);
          nase.scale(1, 1, 0.72);
          p.add(nase, 'moss', 0x99a18e, sx * 2.35, (top - 1.9) / 2, pz);
          stein(p, 0.6, 'moss', 0x848e7a, sx * 2.7, -0.35, pz + 1.1,
            1.15, 0.6, 0.95, sx, 619 + pz);
        }
        p.colliders.push({
          x: 0, z: pz, w: 4.6, d: 1.3, y0: -2.2, y1: top - 0.15,
        });
      }
      // Widerlager + Flügelmauern + Pflaster-Rampen (Uferanschluss)
      for (const sz of [-1, 1]) {
        p.box(4.8, 2.3, 1.9, 'stone', 0x99938a, 0, 0.4, sz * 7.0);
        p.box(4.95, 0.26, 2.05, 'moss', 0x99a18e, 0, 1.58, sz * 7.0);
        for (const sx of [-1, 1]) {
          p.box(0.7, 1.9, 3.4, 'moss', 0x8d9682,
            sx * 2.55, 0.35, sz * 7.4, { ry: -sx * sz * 0.36 });
          stein(p, 0.65, 'moss', 0x848e7a, sx * 2.9, -0.2, sz * 6.3,
            1.15, 0.62, 0.95, sx * sz, 631 + sx + sz);
        }
        for (let i = 0; i < 7; i++) {
          const z = sz * (spec.deckHalfZ + 0.26 + i * 0.5);
          p.box(3.9, 0.2, 0.56, 'cobble', i % 2 ? 0x9b978f : 0xa39d92,
            0, deckY(z) - 0.1, z, { rx: neigung(z) });
          for (const sx of [-1, 1])
            p.box(0.4, 0.55, 0.56, 'stone', 0xa8a195,
              sx * 2.0, deckY(z) + 0.12, z, { rx: neigung(z) });
        }
        p.colliders.push({
          x: 0, z: sz * 7.0, w: 4.8, d: 1.9, y0: -1.4, y1: spec.deckEndY - 0.45,
        });
      }
      moosFleck(p, 2.22, 0.9, 4.6, 0.8, Math.PI / 2, 641);
      moosFleck(p, -2.22, 0.75, -4.2, 0.7, -Math.PI / 2, 643);
      return ende(p, 'steinbruecke');
    },
  },
  klippe: {
    name: 'Felsklippe', category: 'Natur', footprint: 3.5, height: 9.8,
    build() {
      const p = new TreeParts();
      // Geschichtete Felswand: große Blöcke, nach oben verjüngt, Bänder dazwischen
      felsBlock(p, 3.1, 'stone', 0x7d7a74, 0, 2.1, -0.6, 1.35, 1.05, 0.95, 0.3, 397);
      felsBlock(p, 2.6, 'stone', 0x86827c, -0.5, 4.6, -0.75, 1.3, 1.0, 0.9, 1.7, 401);
      felsBlock(p, 2.05, 'stone', 0x7a766e, 0.25, 6.8, -0.85, 1.28, 0.95, 0.85, 2.9, 409);
      felsBlock(p, 1.45, 'moss', 0x8d9682, -0.3, 8.55, -0.95, 1.3, 0.72, 0.85, 0.9, 419);
      felsBlock(p, 1.7, 'stone', 0x8d8a84, -3.6, 1.25, 0.5, 1.05, 0.95, 0.95, 2.1, 421);
      felsBlock(p, 1.5, 'stone', 0x807c76, 3.75, 1.05, 0.35, 1.1, 0.85, 0.9, 1.2, 431);
      for (const [y, w, hex] of [[3.35, 6.7, 0x6e6a62], [5.75, 5.5, 0x8f8a82], [7.75, 4.3, 0x6e6a62]] as const)
        p.box(w, 0.42, 2.25, 'stone', hex, -0.15, y, -0.65, { rz: 0.025 }); // Schichtbänder
      // Vorsprünge / Gesimse an der Front
      stein(p, 1.05, 'stone', 0x8d8a84, -2.15, 3.95, 1.15, 1.35, 0.5, 0.95, 0.5, 433);
      stein(p, 0.9, 'stone', 0x99938a, 1.95, 5.9, 0.95, 1.3, 0.48, 0.9, 2.0, 439);
      stein(p, 0.75, 'moss', 0x99a18e, -1.35, 7.35, 0.75, 1.25, 0.45, 0.85, 1.1, 443);
      // Gras oben + Büsche auf Gesimsen + kleine Kiefer am Fuß
      p.laub(1.55, 0x3d6130, 0x5f7f42, 937, -0.3, 9.35, -0.95, 1.45, 0.38, 0.95);
      p.laub(0.62, 0x33572b, 0x63904a, 941, -2.2, 4.45, 1.25, 1.15, 0.6, 0.9);
      p.laub(0.55, 0x2c4d26, 0x5c8a44, 947, 2.0, 6.35, 1.0, 1.1, 0.58, 0.85);
      p.limb(3.15, 0.05, 1.9, 3.3, 1.9, 2.0, 0.17, 0.09, 'planks', 0x54402e);
      p.laub(1.15, 0x24402c, 0x3f6840, 953, 3.35, 2.65, 2.05, 1.15, 0.45, 1.05);
      p.laub(0.85, 0x2a4a30, 0x466e44, 967, 3.3, 3.35, 2.0, 1.05, 0.45, 0.95);
      // Geröllhalde am Fuß
      schutt(p, -1.9, 2.55, 9, 2.0, 449);
      schutt(p, 2.3, 2.35, 8, 1.8, 457);
      stein(p, 0.95, 'stone', 0x86827c, 0.4, 0.55, 3.15, 1.2, 0.72, 0.95, 0.8, 461);
      moosFleck(p, -3.15, 2.9, 0.95, 0.95, -0.65, 463);
      return p.list;
    },
  },
  felsbogen: {
    name: 'Felsbogen (Natur)', category: 'Natur', footprint: 0, height: 7.0,
    build() {
      const p = new TreeParts();
      // Fußabdruck 0: Durchgang unter dem Bogen ist offen (wie Ruinenbogen).
      felsBlock(p, 1.9, 'stone', 0x7d7a74, -3.05, 1.95, 0, 0.85, 1.45, 0.95, 0.5, 467);
      felsBlock(p, 1.85, 'stone', 0x86827c, 3.1, 1.9, 0.1, 0.82, 1.42, 0.92, 2.4, 479);
      felsBlock(p, 1.35, 'stone', 0x8d8a84, -3.55, 0.8, 0.95, 1.0, 0.8, 0.9, 1.3, 487);
      felsBlock(p, 1.25, 'stone', 0x807c76, 3.65, 0.72, -0.85, 1.05, 0.75, 0.9, 2.9, 491);
      // Bogen aus überlappenden Blöcken
      const bogen: [number, number, number][] = [
        [-2.55, 4.15, 1.35], [-1.45, 5.05, 1.45], [0, 5.5, 1.55],
        [1.5, 5.05, 1.45], [2.6, 4.1, 1.35],
      ];
      bogen.forEach(([x, y, r], i) => {
        felsBlock(p, r, i === 2 ? 'moss' : 'stone', i % 2 ? 0x86827c : 0x7a766e,
                  x, y, (i % 2) * 0.18 - 0.09, 1.05, 0.72, 0.92, i * 0.85, 499 + i * 11);
      });
      p.laub(1.25, 0x3d6130, 0x5f7f42, 971, 0.15, 6.35, 0, 1.5, 0.36, 0.9); // Gras auf dem Bogen
      p.laub(0.6, 0x33572b, 0x63904a, 977, -2.5, 5.05, 0.35, 1.1, 0.55, 0.85);
      p.limb(2.75, 4.55, 0.3, 2.95, 5.9, 0.4, 0.11, 0.06, 'planks', 0x54402e); // Zwergkiefer
      p.laub(0.85, 0x24402c, 0x3f6840, 983, 3.0, 6.25, 0.42, 1.15, 0.45, 1);
      schutt(p, -3.9, 2.0, 6, 1.2, 503);
      schutt(p, 4.0, 1.8, 6, 1.2, 509);
      moosFleck(p, -3.5, 2.7, 0.95, 0.85, -0.5, 521);
      moosFleck(p, 3.55, 3.1, 0.85, 0.75, 0.55, 523);
      for (let i = 0; i < 3; i++)
        stein(p, 0.48, 'stone', 0x8d8a84, (i % 2) * 0.45 - 0.22, 0.13, -1.9 + i * 1.85, 1.25, 0.3, 0.95, i, 529 + i);
      return p.list;
    },
  },
  'toter-baum': {
    name: 'Toter Baum', category: 'Natur', footprint: 0.72, height: 8.4,
    build() {
      const p = new TreeParts();
      p.wurzeln(0.62, 0x4c3d2e, 6);
      // Verdrehter, hohler Stamm (graues Totholz)
      p.limb(0, -0.12, 0, 0.22, 2.3, 0.08, 0.62, 0.42, 'planks', 0x7a6e5e);
      p.limb(0.22, 2.2, 0.08, -0.12, 4.4, -0.05, 0.41, 0.26, 'planks', 0x847662);
      p.limb(-0.12, 4.3, -0.05, 0.28, 6.3, 0.12, 0.25, 0.12, 'planks', 0x7a6e5e);
      p.limb(0.28, 6.2, 0.12, 0.05, 7.9, 0.02, 0.11, 0.035, 'planks', 0x6e6252);
      p.cyl(0.3, 0.34, 0.16, 'plain', 0x1e1a14, 0.12, 1.55, 0.48, 10, { rx: Math.PI / 2 - 0.18 }); // Höhle
      // Kahle Äste mit feinen Zweigen
      const aeste: [number, number, number, number, number, number, number][] = [
        [0.05, 3.6, 0.02, 2.15, 5.0, 0.75, 0.17], [-0.05, 4.15, -0.03, -2.0, 5.6, -0.65, 0.15],
        [0.1, 4.9, 0.05, 1.55, 6.7, -0.95, 0.12], [0.02, 5.45, 0.08, -1.5, 7.0, 0.7, 0.11],
        [2.15, 5.0, 0.75, 3.05, 6.05, 1.15, 0.07], [-2.0, 5.6, -0.65, -2.95, 6.7, -1.05, 0.065],
        [1.55, 6.7, -0.95, 2.25, 7.8, -1.45, 0.055], [-1.5, 7.0, 0.7, -2.2, 8.05, 1.05, 0.05],
        [0.18, 2.75, 0.06, 1.35, 3.45, -0.85, 0.13],
      ];
      for (const [ax, ay, az, bx, by, bz, r] of aeste) {
        p.limb(ax, ay, az, bx, by, bz, r, r * 0.42, 'planks', 0x6e6252);
        p.limb(bx, by, bz, bx + (bx - ax) * 0.34, by + 0.62, bz + (bz - az) * 0.34,
               r * 0.4, 0.018, 'planks', 0x5d5244);
      }
      p.limb(0.16, 3.05, 0.05, -1.05, 3.7, 0.95, 0.14, 0.09, 'planks', 0x847662); // abgebrochener Stumpf
      stein(p, 0.16, 'planks', 0xc9b691, -1.08, 3.72, 0.98, 0.75, 0.75, 0.75, 0.6, 541); // Bruchfläche
      // Krähe auf einem Ast
      p.box(0.34, 0.24, 0.2, 'plain', 0x1e2026, 2.32, 5.32, 0.86, { ry: 0.7, rz: 0.18 });
      stein(p, 0.13, 'plain', 0x24262e, 2.48, 5.52, 0.98, 1, 0.95, 1, 0.4, 547);
      p.cone(0.05, 0.2, 'plain', 0x3c4046, 2.62, 5.5, 1.05, 6, { rz: -1.35, ry: 0.7 });
      p.box(0.42, 0.05, 0.16, 'plain', 0x1e2026, 2.05, 5.18, 0.72, { ry: 0.7, rz: -0.35 });
      // Gefallener Stamm, Pilze, Moos am Fuß
      p.cyl(0.3, 0.36, 3.1, 'planks', 0x6e6252, 1.85, 0.32, 1.85, 9, { rz: Math.PI / 2, ry: 0.62 });
      p.cyl(0.07, 0.1, 0.3, 'plain', 0xe6dcc4, -0.62, 0.32, 0.55, 7);
      stein(p, 0.2, 'plain', 0x9c6a44, -0.62, 0.52, 0.55, 1, 0.55, 1, 0.4, 563);
      moosFleck(p, -0.42, 0.75, 0.42, 0.5, -0.7, 557);
      p.laub(0.55, 0x33572b, 0x5c8a44, 991, -1.15, 0.42, -0.85, 1.15, 0.62, 0.95);
      return p.list;
    },
  },
  'pilz-gross': {
    name: 'Riesenpilz', category: 'Natur', footprint: 1.15, height: 4.4,
    build() {
      const p = new TreeParts();
      p.cyl(1.55, 1.85, 0.28, 'moss', 0x5a7240, 0, 0.14, 0, 14);       // Moosring
      // Dicker Stiel mit Ring (Velum) und Knolle
      p.cyl(0.62, 0.95, 2.5, 'plain', 0xe6dcc4, 0, 1.45, 0, 12);
      p.cyl(0.95, 1.12, 0.55, 'plain', 0xdccdaa, 0, 0.35, 0, 12);
      p.cone(0.92, 0.55, 'plain', 0xf0e6cc, 0, 2.18, 0, 12, { rx: Math.PI }); // Ring
      moosFleck(p, 0.72, 0.85, 0.42, 0.42, 0.9, 563);
      // Hut: gewölbt, Lamellen unten, helle Flecken oben
      p.cyl(1.95, 1.55, 0.34, 'plain', 0xe8dcc0, 0, 2.92, 0, 16);      // Lamellen-Scheibe
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        p.box(0.07, 0.16, 1.15, 'plain', 0xd8c8a4,
              Math.sin(a) * 1.25, 2.8, Math.cos(a) * 1.25, { ry: a });
      }
      p.sph(2.05, 'plain', 0xa8483c, 0, 3.02, 0, 1, 0.52, 1);          // Hut
      p.sph(1.55, 'plain', 0xb85444, 0.25, 3.42, -0.2, 1, 0.42, 1);    // hellere Kuppe
      const flecken: [number, number, number, number][] = [
        [0.85, 3.78, 0.55, 0.34], [-1.05, 3.62, 0.75, 0.28], [0.15, 4.02, -0.85, 0.3],
        [-0.55, 3.95, -0.35, 0.22], [1.45, 3.38, -0.65, 0.24], [-1.5, 3.3, -0.55, 0.2],
      ];
      for (const [x, y, z, r] of flecken)
        stein(p, r, 'plain', 0xf2ead6, x, y, z, 1.15, 0.32, 1.05, x, 569);
      // Leuchtende Sporen unter dem Hut + kleine Pilze ringsum
      for (let i = 0; i < 6; i++) {
        const a = i * 1.13 + 0.4;
        p.box(0.11, 0.11, 0.11, 'emissive', 0xffd9a0,
              Math.sin(a) * 1.45, 2.62 - (i % 3) * 0.22, Math.cos(a) * 1.45, { ry: a });
      }
      const kleine: [number, number, number][] = [[1.75, 0.9, 0.85], [-1.65, 1.15, 0.65], [0.85, -1.7, 0.55], [-1.35, -1.25, 0.45]];
      for (const [x, z, s] of kleine) {
        p.cyl(0.2 * s, 0.3 * s, 0.85 * s, 'plain', 0xe6dcc4, x, 0.42 * s, z, 9);
        stein(p, 0.58 * s, 'plain', s > 0.7 ? 0xa8483c : 0xb8684a, x, 0.92 * s, z, 1, 0.55, 1, x, 571);
        stein(p, 0.12 * s, 'plain', 0xf2ead6, x + 0.2 * s, 1.18 * s, z + 0.12 * s, 1.1, 0.35, 1, x, 577);
      }
      for (let i = 0; i < 7; i++) {                                     // Gras am Fuß
        const a = i * 0.95 + 0.3;
        const g = new THREE.ConeGeometry(0.09, 0.62, 5);
        g.scale(1, 1, 0.42);
        p.add(g, 'flora', i % 2 ? 0x4f6c36 : 0x5c7a3e,
              Math.sin(a) * 1.55, 0.31, Math.cos(a) * 1.55,
              { rx: Math.cos(a) * 0.3, rz: -Math.sin(a) * 0.3 });
      }
      return p.list;
    },
  },
  // ---------- v0.9.0: Salzbucht-Hafen + Leben (eigene prozedurale Typen) ----------
  galeone: {
    name: 'Galeone (Großschiff)', category: 'Hafen', footprint: 0, height: 20.6,
    build() {
      const p = new Parts();
      const rumpf = 0x5d4030, rumpfHell = 0x7d5c3d, gold = 0xc9a227;
      const segel = 0xd6c8ac, rot = 0x8e2f35;
      // Seil/Tau zwischen zwei Punkten (dünner Zylinder)
      const seil = (a: [number, number, number], b: [number, number, number], r = 0.035) => {
        const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        const g = new THREE.CylinderGeometry(r, r, len, 5);
        g.applyQuaternion(new THREE.Quaternion()
          .setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
        const mid = va.add(vb).multiplyScalar(0.5);
        g.translate(mid.x, mid.y, mid.z);
        p.add(g, 'plain', 0x3a342c);
      };
      // Rumpf: Segmente mit Breitenprofil (Heck breit, Bug spitz), Bug = +Z.
      // Deck bei y=4,62 (begehbar, terrain.groundAt), Wasserlinie ~y=0,8.
      const profil: [number, number][] = [ // [z, halbe Breite]
        [-13, 3.1], [-11, 3.55], [-8, 3.8], [-4, 3.95], [0, 4.0],
        [4, 3.9], [8, 3.5], [11, 2.6], [13, 1.1],
      ];
      for (let i = 0; i < profil.length - 1; i++) {
        const [z0, w0] = profil[i], [z1, w1] = profil[i + 1];
        const w = (w0 + w1) / 2, zc = (z0 + z1) / 2, len = (z1 - z0) + 0.25;
        const ry = Math.atan2(w1 - w0, z1 - z0);
        p.box(w * 2, 2.6, len, 'planks', rumpf, 0, 3.15, zc, { ry });       // Oberrumpf
        p.box(w * 1.72, 1.9, len, 'planks', 0x4a3423, 0, 1.05, zc, { ry }); // Unterrumpf
        p.box(w * 2 + 0.14, 0.34, len, 'plain', rot, 0, 4.32, zc, { ry });  // Zierband
        p.box(w * 2 + 0.1, 0.16, len, 'plain', gold, 0, 4.02, zc, { ry });  // Goldlinie
        // Schanzkleid (Reling) beidseitig, Lücke mittschiffs zum Einsteigen
        for (const sx of [-1, 1]) {
          const gap = zc > -2.2 && zc < 2.2;
          if (!gap) {
            p.box(0.24, 1.15, len, 'planks', rumpfHell, sx * (w - 0.12), 5.2, zc, { ry });
            p.box(0.4, 0.16, len, 'planks', HOLZ_DUNKEL, sx * (w - 0.12), 5.85, zc, { ry });
            p.colliders.push({ x: sx * (w - 0.12), z: zc, w: 0.5, d: len, ry });
          }
        }
      }
      p.box(6.9, 0.24, 25.6, 'planks', 0x84643f, 0, 4.55, 0);               // Deck
      for (let i = 0; i < 9; i++)                                           // Decksplanken-Linien
        p.box(0.09, 0.05, 25.2, 'planks', HOLZ_DUNKEL, -3.2 + i * 0.8, 4.69, 0);
      // Kanonenluken + Rohre beidseitig
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
        const z = -8.5 + i * 3.1;
        const w = z < -6 ? 3.72 : z > 6 ? 3.55 : 3.98;
        p.box(0.14, 0.85, 0.95, 'plain', 0x241a12, sx * w, 3.35, z);
        p.box(0.1, 0.98, 1.08, 'plain', gold, sx * (w - 0.03), 3.35, z);
        p.cyl(0.11, 0.15, 1.15, 'plain', 0x2b2e33, sx * (w + 0.35), 3.35, z, 8,
              { rz: Math.PI / 2 });
      }
      // Heckkastell (erhöhtes Achterdeck + Kapitänskajüte mit Fenstern)
      p.box(6.6, 1.7, 4.6, 'planks', rumpfHell, 0, 5.5, -10.7);
      p.box(6.9, 0.22, 4.9, 'planks', HOLZ_DUNKEL, 0, 6.42, -10.7);
      p.box(6.2, 0.18, 0.3, 'plain', gold, 0, 6.15, -8.35);
      for (let i = 0; i < 4; i++)
        fenster(p, -2.25 + i * 1.5, 5.55, -8.38, 0, 0.85, 1.05);
      p.box(1.15, 2.0, 0.14, 'planks', 0x4a3423, 0, 5.35, -8.36);           // Kajütentür
      p.colliders.push({ x: 0, z: -8.45, w: 6.6, d: 0.5 });
      for (const sx of [-1, 1]) {                                           // Heck-Laternen
        p.box(0.16, 1.5, 0.16, 'planks', HOLZ_DUNKEL, sx * 2.9, 7.1, -12.9);
        p.box(0.44, 0.56, 0.44, 'emissive', 0xffd9a0, sx * 2.9, 7.95, -12.9);
        p.cone(0.42, 0.4, 'plain', 0x2b2e33, sx * 2.9, 8.42, -12.9, 4, { ry: Math.PI / 4 });
      }
      p.box(0.14, 2.6, 0.14, 'planks', HOLZ_DUNKEL, 0, 7.6, -13.1);         // Heckflaggenmast
      // Treppen aufs Achterdeck (beidseitig) + Backdeck am Bug
      for (const sx of [-1, 1]) for (let i = 0; i < 5; i++)
        p.box(1.25, 0.16, 0.42, 'planks', HOLZ, sx * 2.45, 4.95 + i * 0.36, -6.9 - i * 0.38);
      p.box(4.6, 0.95, 3.6, 'planks', rumpfHell, 0, 5.15, 11.1);            // Backdeck
      p.box(4.9, 0.2, 3.9, 'planks', HOLZ_DUNKEL, 0, 5.72, 11.1);
      for (let i = 0; i < 4; i++)
        p.box(1.15, 0.15, 0.4, 'planks', HOLZ, 0, 4.92 + i * 0.24, 8.7 + i * 0.36);
      p.colliders.push({ x: 0, z: 12.9, w: 3.4, d: 0.5 });
      // Bugfigur (goldene Galionsfigur) + Bugspriet + Anker
      p.cyl(0.13, 0.19, 5.6, 'planks', HOLZ_DUNKEL, 0, 6.6, 14.6, 8, { rx: 1.12 });
      p.sph(0.34, 'plain', gold, 0, 5.15, 13.15, 0.8, 1.25, 0.9);
      p.sph(0.2, 'plain', gold, 0, 5.85, 13.3);
      for (const sx of [-1, 1]) {
        p.box(1.15, 0.55, 0.1, 'plain', gold, sx * 0.62, 5.55, 12.95, { rz: sx * 0.55, ry: sx * 0.3 });
        p.box(0.14, 1.7, 0.14, 'plain', 0x2b2e33, sx * 3.35, 3.5, 9.6, { rz: sx * 0.12 }); // Anker
        p.box(1.0, 0.14, 0.14, 'plain', 0x2b2e33, sx * 3.35, 4.25, 9.6);
        p.cone(0.3, 0.62, 'plain', 0x2b2e33, sx * 3.05, 2.72, 9.6, 8, { rz: 0.8 });
        p.cone(0.3, 0.62, 'plain', 0x2b2e33, sx * 3.65, 2.72, 9.6, 8, { rz: -0.8 });
        seil([sx * 3.35, 4.4, 9.6], [sx * 2.6, 5.9, 10.6], 0.045);          // Ankertau
      }
      // Decksladung, Ladeluken, Spill, Steuerrad, Deckskanonen
      for (const [x, z, s, ry] of [[-2.2, 2.6, 1.15, 0.2], [2.3, 3.4, 1.0, -0.3],
                                   [-2.4, -4.6, 1.05, 0.5], [2.2, -5.4, 0.9, 0.1]] as const) {
        p.box(s, s, s, 'planks', 0x9a7a52, x, 4.67 + s / 2, z, { ry });
        p.box(s + 0.08, 0.14, s + 0.08, 'planks', HOLZ_DUNKEL, x, 4.72 + s, z, { ry });
        p.colliders.push({ x, z, w: s, d: s, ry });
      }
      for (const [x, z] of [[2.6, 1.8], [-2.7, -2.8], [2.7, -3.6]] as const) {
        p.cyl(0.44, 0.48, 1.05, 'planks', 0x8a6844, x, 5.2, z, 11);
        p.cyl(0.5, 0.5, 0.09, 'plain', 0x33302c, x, 5.55, z, 11);
        p.colliders.push({ x, z, r: 0.52 });
      }
      p.box(2.6, 0.5, 2.2, 'planks', HOLZ_DUNKEL, 0, 4.92, 6.4);            // Ladeluke
      for (let i = 0; i < 4; i++)
        p.box(2.7, 0.12, 0.3, 'planks', HOLZ, 0, 5.22, 5.6 + i * 0.55);
      p.colliders.push({ x: 0, z: 6.4, w: 2.6, d: 2.2 });
      p.cyl(0.55, 0.7, 1.15, 'planks', HOLZ_DUNKEL, 0, 5.25, -3.2, 10);     // Ankerspill
      p.colliders.push({ x: 0, z: -3.2, r: 0.72 });
      p.cyl(0.62, 0.62, 0.12, 'planks', HOLZ, 0, 6.05, -7.6, 12, { rx: Math.PI / 2 }); // Steuerrad
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        p.box(0.09, 1.5, 0.09, 'planks', HOLZ_DUNKEL,
              Math.cos(a) * 0.0, 6.05, -7.6, { rz: a });
      }
      p.box(0.7, 1.0, 0.5, 'planks', HOLZ_DUNKEL, 0, 5.15, -7.6);
      p.colliders.push({ x: 0, z: -7.6, r: 0.55 });
      for (const sx of [-1, 1]) for (const z of [-5.8, 5.6]) {              // Deckskanonen
        p.box(0.75, 0.5, 1.15, 'planks', 0x6e4f33, sx * 3.05, 4.95, z);
        p.cyl(0.13, 0.19, 1.7, 'plain', 0x2b2e33, sx * 3.55, 5.35, z, 9, { rz: Math.PI / 2 });
        for (const dz of [-0.38, 0.38])
          p.cyl(0.24, 0.24, 0.12, 'planks', HOLZ_DUNKEL, sx * 3.05, 4.85, z + dz, 9,
                { rz: Math.PI / 2 });
        p.colliders.push({ x: sx * 3.05, z, w: 0.85, d: 1.25 });
      }
      // Masten mit Rahsegeln (gerefft gesetzt), Mars, Wanten + Stage
      const masten: [number, number, number][] = [ // [z, Höhe, Segelbreite]
        [4.6, 18.6, 7.6], [-0.6, 20.4, 8.6], [-6.4, 16.4, 6.4],
      ];
      for (const [mz, top, breite] of masten) {
        p.cyl(0.17, 0.3, top - 4.4, 'planks', HOLZ_DUNKEL, 0, (top + 4.4) / 2, mz, 9);
        p.cyl(0.09, 0.13, 2.6, 'planks', HOLZ_DUNKEL, 0, top + 0.7, mz, 7);
        p.cyl(1.05, 1.15, 0.28, 'planks', HOLZ_DUNKEL, 0, top - 4.6, mz, 10); // Mars
        p.colliders.push({ x: 0, z: mz, r: 0.42 });
        const rahen: [number, number][] = [
          [top - 1.6, breite * 0.72], [top - 5.4, breite], [top - 9.6, breite * 1.08],
        ];
        for (const [ry2, rb] of rahen) {
          if (ry2 < 8.6) continue;
          p.cyl(0.07, 0.07, rb, 'planks', HOLZ_DUNKEL, 0, ry2, mz, 7, { rz: Math.PI / 2 });
          // Segel: drei leicht gewölbte Bahnen, unten gerefft (kürzer)
          const sh = 2.9;
          for (let sIdx = -1; sIdx <= 1; sIdx++) {
            p.box(rb / 3 - 0.04, sh, 0.07, 'plain', segel,
                  sIdx * rb / 3, ry2 - sh / 2 - 0.12, mz + 0.34 - Math.abs(sIdx) * 0.17,
                  { ry: sIdx * 0.16, rx: 0.05 });
          }
          p.box(rb * 0.96, 0.42, 0.09, 'plain', rot, 0, ry2 - sh - 0.05, mz + 0.3);
          seil([-rb / 2, ry2, mz], [0, top + 1.6, mz], 0.028);
          seil([rb / 2, ry2, mz], [0, top + 1.6, mz], 0.028);
        }
        // Wanten (Strickleitern angedeutet: 3 Taue je Seite + Sprossen)
        for (const sx of [-1, 1]) {
          for (let k = -1; k <= 1; k++)
            seil([0, top - 4.5, mz], [sx * 3.7, 5.8, mz + k * 1.15], 0.03);
          for (let sIdx = 1; sIdx <= 6; sIdx++) {
            const u = sIdx / 7;
            p.box(0.05, 0.05, 2.3 * (1 - u * 0.55), 'plain', 0x3a342c,
                  sx * 3.7 * (1 - u), 5.8 + (top - 10.3) * u, mz);
          }
        }
      }
      // Stage: Bugspriet–Fockmast–Großmast–Heck + Klüversegel
      seil([0, 8.3, 16.9], [0, 19.9, 4.6], 0.04);
      seil([0, 19.9, 4.6], [0, 21.7, -0.6], 0.04);
      seil([0, 21.7, -0.6], [0, 17.7, -6.4], 0.04);
      seil([0, 17.7, -6.4], [0, 8.6, -13.1], 0.04);
      p.box(0.07, 4.6, 3.4, 'plain', segel, 0, 11.6, 11.8, { rx: 0.62 });   // Klüver
      p.box(0.07, 3.6, 4.4, 'plain', segel, 0, 12.4, -9.6, { rx: -0.5 });   // Besan
      p.cyl(0.06, 0.06, 5.2, 'planks', HOLZ_DUNKEL, 0, 14.3, -9.3, 7, { rx: 1.05 });
      return ende(p, 'galeone');
    },
  },
  kai: {
    name: 'Kai (Segment 12 m)', category: 'Hafen', footprint: 0, height: 4.6,
    build() {
      const p = new Parts();
      // Stein-Kaimauer, Deck Oberkante y=0,95 (begehbar, terrain.groundAt),
      // Wasserkante lokal -X, Stadtseite +X, Länge 12 m entlang Z.
      p.box(7, 1.7, 12.06, 'stone', 0x8d8880, 0, 0.08, 0);
      for (let i = 0; i < 6; i++)                                           // Deckplatten
        p.box(7.3, 0.24, 2.02, 'stone', i % 2 ? 0xa8a29a : 0x9b968e, 0, 0.86, -5 + i * 2);
      p.box(0.5, 0.34, 12.06, 'stone', 0xa39d94, -3.45, 0.82, 0);           // Kantenstein
      p.box(0.28, 0.5, 12.06, 'planks', HOLZ_DUNKEL, -3.62, 0.32, 0);       // Reibbalken
      for (const z of [-4.4, 0, 4.4]) {                                     // Poller
        p.cyl(0.19, 0.24, 0.72, 'plain', 0x2b2e33, -3.05, 1.3, z, 9);
        p.cyl(0.27, 0.27, 0.16, 'plain', 0x2b2e33, -3.05, 1.68, z, 9);
        p.colliders.push({ x: -3.05, z, r: 0.3 });
      }
      for (const z of [-2.4, 2.4])                                          // Fender (Reifen)
        p.cyl(0.52, 0.52, 0.3, 'plain', 0x24262a, -3.72, 0.28, z, 12, { rz: Math.PI / 2 });
      // Kai-Laterne mit Wimpel (dynamisch: leben.ts liest x=2,6 / y=4,35)
      p.cyl(0.34, 0.44, 0.5, 'stone', 0x8f8a82, 2.6, 1.2, 0, 9);
      p.box(0.16, 3.1, 0.16, 'planks', HOLZ_DUNKEL, 2.6, 2.95, 0);
      p.box(0.42, 0.52, 0.42, 'emissive', 0xffd9a0, 2.6, 4.15, 0);
      p.cone(0.46, 0.42, 'plain', 0x2b2e33, 2.6, 4.62, 0, 4, { ry: Math.PI / 4 });
      p.colliders.push({ x: 2.6, z: 0, r: 0.34 });
      // Taurolle + Kiste am Rand
      p.cyl(0.55, 0.6, 0.3, 'plain', 0x8a7a5c, 1.9, 1.12, 4.6, 12);
      p.cyl(0.3, 0.34, 0.34, 'plain', 0x77664c, 1.9, 1.14, 4.6, 10);
      p.box(0.95, 0.95, 0.95, 'planks', 0x9a7a52, 2.35, 1.45, -4.5, { ry: 0.3 });
      p.colliders.push({ x: 2.35, z: -4.5, w: 0.95, d: 0.95, ry: 0.3 });
      return ende(p, 'kai');
    },
  },
  gangway: {
    name: 'Gangway (Schiffssteg)', category: 'Hafen', footprint: 0, height: 4.8,
    build() {
      const p = new Parts();
      // Rampe entlang +Z: unten y=0,95 (Kai) → oben y=4,62 (Schiffsdeck).
      const len = 13.6, rise = 3.67, ang = Math.atan2(rise, 13);
      p.box(1.7, 0.18, len, 'planks', 0x84643f, 0, 2.72, 0, { rx: -ang });
      for (let i = 0; i < 11; i++) {                                        // Trittleisten
        const u = -6 + i * 1.2;
        p.box(1.74, 0.09, 0.24, 'planks', HOLZ_DUNKEL, 0,
              2.82 + u * Math.tan(ang), u, { rx: -ang });
      }
      for (const sx of [-1, 1]) {                                           // Geländer + Tau
        for (let i = 0; i < 5; i++) {
          const u = -6 + i * 3;
          p.box(0.1, 1.05, 0.1, 'planks', HOLZ_DUNKEL, sx * 0.82,
                3.25 + u * Math.tan(ang), u);
        }
        p.box(0.07, 0.07, len, 'plain', 0x8a7a5c, sx * 0.82, 3.78, 0, { rx: -ang });
        p.box(0.16, 0.3, len, 'planks', HOLZ_DUNKEL, sx * 0.88, 2.62, 0, { rx: -ang });
      }
      for (const u of [-3.5, 1.5])                                          // Stützböcke
        for (const sx of [-1, 1])
          p.box(0.16, 2.72 + u * Math.tan(ang), 0.16, 'planks', HOLZ_DUNKEL,
                sx * 0.7, (2.72 + u * Math.tan(ang)) / 2, u, { rz: sx * 0.14 });
      return p.list;
    },
  },
  lagerhaus: {
    name: 'Lagerhaus (Hafen)', category: 'Hafen', footprint: 6.4, height: 10.4,
    enterable: true, raum: { w: 12.2, d: 8.2 }, interiorLight: [0, 2.6, 0],
    build() {
      const p = new Parts();
      schale(p, {
        w: 13, d: 9, wandTop: 5.4, mat: 'planks', hex: 0x8a6a4e,
        tuer: { at: 0, w: 3.6, h: 3.8 },
        fensterVorn: [{ at: -4.6, y: 3.4 }, { at: 4.6, y: 3.4 },
                      { at: -4.6, y: 1.9, w: 0.6, h: 0.8 }, { at: 4.6, y: 1.9, w: 0.6, h: 0.8 }],
        fensterHinten: [{ at: -3.8, y: 3.4 }, { at: 0, y: 3.6 }, { at: 3.8, y: 3.4 }],
        fensterLinks: [{ at: 0, y: 3.4 }],
        fensterRechts: [{ at: 0, y: 3.4 }],
        sockel: { h: 0.6, mat: 'stone', hex: 0x87827a },
        boden: { mat: 'plain', hex: 0x7a6a52 },
      });
      for (let i = -4; i <= 4; i++) {                                       // Ständer
        if (Math.abs(i * 1.55) < 2.1) continue;
        p.box(0.3, 5.2, 0.2, 'planks', HOLZ_DUNKEL, i * 1.55, 2.7, 4.56);
      }
      p.prism(14.6, 4.4, 10.6, 'roof', 0x6e4a3a, 0, 5.4, 0);
      p.box(0.34, 0.26, 10.7, 'planks', HOLZ_DUNKEL, 0, 9.86, 0);
      p.prism(3.2, 1.5, 1.4, 'roof', 0x6e4a3a, 0, 6.9, 4.9);                // Ladeluke-Gaube
      p.box(1.7, 1.9, 0.14, 'planks', 0x5d4030, 0, 7.15, 5.45);             // Lukentür
      p.box(0.24, 0.24, 3.4, 'planks', HOLZ_DUNKEL, 0, 8.55, 6.2);          // Kranbalken
      p.box(0.05, 3.4, 0.05, 'plain', 0x3a342c, 0, 6.8, 7.7);              // Lastseil
      p.box(1.05, 1.05, 1.05, 'planks', 0x9a7a52, 0, 4.6, 7.7, { ry: 0.25 }); // hängende Kiste
      p.sph(0.13, 'plain', 0x2b2e33, 0, 5.28, 7.7);
      tuerDoppelOffen(p, 0, 4.5, 0, 3.6, 3.8, 0x5d4030);
      fenster(p, -4.6, 3.4, 4.52, 0); fenster(p, 4.6, 3.4, 4.52, 0);
      fenster(p, -4.6, 1.9, 4.52, 0, 0.6, 0.8); fenster(p, 4.6, 1.9, 4.52, 0, 0.6, 0.8);
      fenster(p, -3.8, 3.4, -4.52, Math.PI); fenster(p, 0, 3.6, -4.52, Math.PI);
      fenster(p, 3.8, 3.4, -4.52, Math.PI);
      fenster(p, 6.52, 3.4, 0, Math.PI / 2); fenster(p, -6.52, 3.4, 0, -Math.PI / 2);
      p.box(2.6, 0.7, 0.12, 'planks', 0x9a7a52, 3.4, 4.55, 4.62);           // Schild
      p.box(1.9, 0.16, 0.14, 'plain', 0x4a3826, 3.4, 4.55, 4.64);
      wandLaterne(p, -2.6, 3.3, 4.75); wandLaterne(p, 2.6, 3.3, 4.75);
      p.box(4.4, 0.2, 1.8, 'stone', 0xa39d94, 0, 0.1, 5.3);                 // Laderampe
      // Innen: Warenreihen (Kisten/Fässer/Säcke), Balken, Laterne
      deckenbalken(p, 0, 0, 13, 9, 5.15);
      for (const [x, z] of [[-5.2, -3.2], [-3.9, -3.3], [-5.1, -1.8], [5.2, -3.2],
                            [3.9, -3.3], [-5.4, 2.6], [5.4, 2.6], [4.2, 3.1]] as const)
        kisteInnen(p, x, z, x * 0.12, 1.05);
      for (const [x, z] of [[-4.5, -3.2], [4.6, -2.2], [-5.3, 0.6], [5.3, 0.4],
                            [-3.2, 3.3], [3.1, -3.4]] as const)
        fassInnen(p, x, z);
      for (const [x, z] of [[-2.2, -3.5], [2.3, 3.4], [-4.8, 3.4]] as const) {
        p.sph(0.62, 'plain', 0xb8a37e, x, 0.55, z, 1, 0.85, 1, { innen: true });
        p.colliders.push({ x, z, r: 0.66 });
      }
      p.box(0.34, 0.46, 0.34, 'plain', 0xffd9a0, 0, 3.1, 0, { innen: true });
      p.box(0.05, 1.9, 0.05, 'plain', 0x2b2e33, 0, 4.2, 0, { innen: true });
      return ende(p, 'lagerhaus');
    },
  },
  salzpfanne: {
    name: 'Salzpfanne', category: 'Hafen', footprint: 0, height: 1.5,
    build() {
      const p = new Parts();
      // Flaches Becken mit weißer Salzkruste, Holzrand, Laufsteg, Salzheaps.
      p.box(14.6, 2.6, 10.6, 'dirt', 0x8a7a5e, 0, -1.05, 0);              // Sockel/Schürze (Hang)
      p.box(13.6, 0.22, 9.6, 'plain', 0xf4f1e6, 0, 0.28, 0);               // Salzkruste
      p.box(5.5, 0.1, 3.6, 'plain', 0x9fc8d4, -3.4, 0.4, 1.8);             // Sole-Lache
      p.box(4.2, 0.1, 2.8, 'plain', 0xb8d4dc, 3.8, 0.4, -2.2);
      for (const sz of [-1, 1]) {
        p.box(14.2, 0.62, 0.34, 'planks', HOLZ_DUNKEL, 0, 0.42, sz * 5.0);
        p.colliders.push({ x: 0, z: sz * 5.0, w: 14.2, d: 0.4 });
      }
      for (const sx of [-1, 1]) {
        p.box(0.34, 0.62, 10.2, 'planks', HOLZ_DUNKEL, sx * 7.0, 0.42, 0);
        p.colliders.push({ x: sx * 7.0, z: 0, w: 0.4, d: 10.2 });
      }
      for (let i = 0; i < 7; i++)                                           // Randpfosten
        for (const sz of [-1, 1])
          p.box(0.2, 0.95, 0.2, 'planks', HOLZ, -6.6 + i * 2.2, 0.5, sz * 5.0);
      p.box(13.4, 0.14, 1.15, 'planks', 0x84643f, 0, 0.62, 0);              // Laufsteg
      for (let i = 0; i < 9; i++)
        p.box(0.24, 0.07, 1.2, 'planks', HOLZ_DUNKEL, -6 + i * 1.5, 0.72, 0);
      for (const [x, z, s] of [[-5.2, -3.2, 1.15], [0.4, 3.3, 0.9], [5.4, 2.9, 1.3],
                               [-1.8, -3.5, 0.75], [3.2, -0.2, 0.65]] as const) {
        p.cone(s, s * 1.05, 'plain', 0xf8f5ec, x, 0.4 + s * 0.5, z, 11); // Salzhaufen
        p.cone(s * 0.55, s * 0.6, 'plain', 0xffffff, x + s * 0.5, 0.4 + s * 0.28, z + 0.4, 9);
      }
      // Rechen + Eimer + Schubkarre am Rand
      p.cyl(0.04, 0.04, 2.3, 'planks', HOLZ, 6.2, 0.85, 4.2, 6, { rz: 0.5 });
      p.box(0.95, 0.09, 0.12, 'planks', HOLZ_DUNKEL, 6.75, 0.22, 4.2);
      p.cyl(0.3, 0.24, 0.5, 'planks', 0x8a6844, -6.3, 0.65, 4.3, 10);
      p.box(1.25, 0.42, 0.8, 'planks', 0x7d5c3d, -5.6, 0.62, -4.2, { rz: 0.06 });
      p.cone(0.42, 0.5, 'plain', 0xf8f5ec, -5.6, 1.0, -4.2, 9);
      p.cyl(0.3, 0.3, 0.1, 'planks', HOLZ_DUNKEL, -6.35, 0.32, -4.2, 10, { rx: Math.PI / 2 });
      return ende(p, 'salzpfanne');
    },
  },
  salzberg: {
    name: 'Salzberg', category: 'Hafen', footprint: 2.7, height: 3.4,
    build() {
      const p = new Parts();
      p.cyl(3.3, 3.7, 0.35, 'sand', 0xd8c8a4, 0, 0.14, 0, 14);             // Salz-Platz
      p.cone(2.65, 2.9, 'plain', 0xf6f2e6, 0, 1.72, 0, 13);          // Hauptberg
      p.cone(1.5, 1.7, 'plain', 0xffffff, 0.35, 2.55, 0.3, 11);
      p.cone(1.15, 1.25, 'plain', 0xefe9da, 2.5, 0.85, 1.5, 10);     // Nebenheap
      p.cone(0.85, 0.95, 'plain', 0xf8f5ec, -2.6, 0.68, 1.2, 9);
      for (const [x, z, ry] of [[2.9, -0.9, 0.4], [2.2, -1.7, -0.3], [-2.9, -1.3, 0.9]] as const) {
        p.sph(0.52, 'plain', 0xcabfa2, x, 0.45, z, 1, 0.88, 1);            // Salzsäcke
        p.cyl(0.16, 0.2, 0.3, 'plain', 0xa89a78, x, 0.98, z, 8);
        void ry;
      }
      p.cyl(0.04, 0.04, 1.9, 'planks', HOLZ, 1.75, 1.05, 1.9, 6, { rz: 0.55 }); // Schaufel
      p.box(0.34, 0.46, 0.07, 'plain', 0x8a929c, 2.28, 0.32, 1.9, { rz: 0.3 });
      p.box(0.14, 1.7, 0.14, 'planks', HOLZ_DUNKEL, -1.9, 0.85, 2.7);       // Schild
      p.box(1.15, 0.5, 0.09, 'planks', 0x9a7a52, -1.9, 1.55, 2.7, { ry: 0.4 });
      p.box(0.8, 0.14, 0.11, 'plain', 0x4a3826, -1.9, 1.55, 2.72, { ry: 0.4 });
      return p.list;
    },
  },
  warenstapel: {
    name: 'Warenstapel (Kisten/Fässer)', category: 'Hafen', footprint: 1.7, height: 2.6,
    build() {
      const p = new Parts();
      const kiste = (x: number, y: number, z: number, s: number, ry: number) => {
        p.box(s, s, s, 'planks', 0x9a7a52, x, y, z, { ry });
        p.box(s + 0.08, 0.15, s + 0.08, 'planks', HOLZ_DUNKEL, x, y + s / 2, z, { ry });
        p.box(s + 0.08, 0.15, s + 0.08, 'planks', HOLZ_DUNKEL, x, y - s / 2 + 0.08, z, { ry });
      };
      kiste(-0.75, 0.58, 0.3, 1.15, 0.15);
      kiste(0.55, 0.52, -0.35, 1.0, -0.25);
      kiste(-0.55, 1.68, 0.15, 0.95, -0.1);
      kiste(1.35, 0.45, 0.75, 0.85, 0.5);
      for (const [x, z] of [[1.15, -1.05], [0.35, -1.25], [-1.55, -0.75]] as const) {
        p.cyl(0.44, 0.44, 1.08, 'planks', 0x8a6844, x, 0.55, z, 11);
        p.cyl(0.5, 0.5, 0.1, 'plain', 0x33302c, x, 0.9, z, 11);
        p.cyl(0.5, 0.5, 0.1, 'plain', 0x33302c, x, 0.22, z, 11);
      }
      p.sph(0.55, 'plain', 0xb8a37e, -1.5, 0.48, 0.85, 1, 0.85, 1);         // Sack
      p.sph(0.46, 'plain', 0xa8906a, -0.95, 0.42, 1.25, 1, 0.82, 1);
      p.sph(0.62, 'plain', 0x9aa48e, 0.95, 1.35, -0.95, 1, 0.6, 1.2);       // Netzballen
      p.box(2.9, 0.1, 2.5, 'planks', HOLZ_DUNKEL, 0, 0.06, 0);              // Palette
      p.colliders.push({ x: -0.4, z: 0.1, w: 2.6, d: 2.2 });
      return ende(p, 'warenstapel');
    },
  },
  wimpelkette: {
    name: 'Wimpelkette', category: 'Deko', footprint: 0, height: 3.9,
    build() {
      const p = new Parts();
      // Zwei Pfosten (x=±4,5), durchhängende Leine – Wimpel selbst sind
      // dynamisch (leben.ts, flattern im Wind), hier nur Gerüst + Leine.
      for (const sx of [-1, 1]) {
        p.cyl(0.36, 0.42, 0.85, 'planks', 0x8a6844, sx * 4.5, 0.43, 0, 10); // Fass-Sockel
        p.box(0.15, 3.7, 0.15, 'planks', HOLZ_DUNKEL, sx * 4.5, 1.95, 0);
        p.sph(0.13, 'plain', 0xc9a227, sx * 4.5, 3.88, 0);
        p.colliders.push({ x: sx * 4.5, z: 0, r: 0.46 });
      }
      for (let i = 0; i < 12; i++) {
        const u0 = -4.5 + i * 0.75, u1 = u0 + 0.75;
        const y0 = 3.72 - (1 - (u0 / 4.5) ** 2) * 0.55;
        const y1 = 3.72 - (1 - (u1 / 4.5) ** 2) * 0.55;
        p.box(0.78, 0.04, 0.04, 'plain', 0x8a7a5c, (u0 + u1) / 2, (y0 + y1) / 2, 0,
              { rz: Math.atan2(y1 - y0, 0.75) });
      }
      return ende(p, 'wimpelkette');
    },
  },
  fahnenmast: {
    name: 'Fahnenmast', category: 'Deko', footprint: 0.55, height: 7.9,
    build() {
      const p = new Parts();
      // Fahnen selbst dynamisch (leben.ts: y=7,35 groß, y=6,55 klein).
      p.cyl(0.85, 1.05, 0.55, 'stone', 0x8f8a82, 0, 0.28, 0, 10);
      p.cyl(0.55, 0.7, 0.5, 'stone', 0x9b978f, 0, 0.78, 0, 10);
      p.cyl(0.09, 0.14, 6.9, 'planks', HOLZ_DUNKEL, 0, 4.35, 0, 8);
      p.sph(0.17, 'plain', 0xc9a227, 0, 7.95, 0);
      p.box(0.9, 0.09, 0.09, 'planks', HOLZ_DUNKEL, 0, 6.9, 0);
      wandLaterne(p, 0.55, 6.45, 0);
      for (const sx of [-1, 1]) {
        p.box(1.5, 0.14, 0.42, 'planks', HOLZ, sx * 1.35, 0.55, 0);         // Bänke
        p.box(0.14, 0.55, 0.4, 'plain', 0x2b2e33, sx * 1.9, 0.28, 0);
        p.box(0.14, 0.55, 0.4, 'plain', 0x2b2e33, sx * 0.8, 0.28, 0);
      }
      p.box(2.6, 0.16, 1.5, 'cobble', 0x9b978f, 0, 0.08, 0);
      return p.list;
    },
  },
  fischgestell: {
    name: 'Fischgestell (Trockenfisch)', category: 'Hafen', footprint: 1.2, height: 2.7,
    build() {
      const p = new Parts();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        p.box(0.14, 2.7, 0.14, 'planks', HOLZ_DUNKEL, sx * 2.1, 1.25, sz * 0.45, { rx: sz * 0.3 });
        p.colliders.push({ x: sx * 2.1, z: sz * 0.45, r: 0.16 });
      }
      for (const y of [2.45, 1.65]) {
        p.cyl(0.06, 0.06, 4.7, 'planks', HOLZ, 0, y, 0, 7, { rz: Math.PI / 2 });
        for (let i = 0; i < 8; i++) {                                       // Fische am Haken
          const x = -1.95 + i * 0.56;
          p.box(0.035, 0.3, 0.035, 'plain', 0x8a7a5c, x, y - 0.16, 0);
          p.sph(0.13, 'plain', i % 2 ? 0xb8c8cc : 0x9ab8c4, x, y - 0.55, 0, 0.45, 1.55, 0.8);
          p.cone(0.11, 0.24, 'plain', 0x7c9aa8, x, y - 0.92, 0, 6, { rx: Math.PI });
        }
      }
      p.box(0.95, 0.55, 0.75, 'planks', 0x9a7a52, 2.55, 0.3, 0.5, { ry: 0.3 });
      p.cyl(0.38, 0.32, 0.78, 'planks', 0x8a6844, -2.6, 0.4, 0.55, 10);
      return ende(p, 'fischgestell');
    },
  },
  boje: {
    name: 'Seeboje', category: 'Hafen', footprint: 0.85, height: 2.2,
    build() {
      const p = new Parts();
      p.cyl(0.75, 0.95, 0.85, 'plain', 0x7e3a34, 0, 0.42, 0, 11);
      p.cyl(0.78, 0.78, 0.3, 'plain', 0xd8cdb4, 0, 0.72, 0, 11);
      p.cone(0.62, 0.95, 'plain', 0x7e3a34, 0, 1.32, 0, 11);
      p.box(0.1, 0.85, 0.1, 'plain', 0x2b2e33, 0, 2.05, 0);
      p.sph(0.2, 'emissive', 0xffd9a0, 0, 2.55, 0);
      p.cone(0.3, 0.32, 'plain', 0x2b2e33, 0, 2.85, 0, 4, { ry: Math.PI / 4 });
      return p.list;
    },
  },

  // ---------- v1.0.0 Strang C: Dungeons, Aschenreich, Handelsstadt, Dörfer ----------
  // Alle Typen nutzen vorhandene Textur-Sets bzw. plain/emissive/glas,
  // keine neuen Binärdateien. Kollision wie üblich aus Colliders/Fußabdruck.
  'dungeon-wand': {
    name: 'Dungeonwand (Segment)', category: 'Ruinen', footprint: 2.2, height: 5.6,
    verbindbar: 8.6,
    build() {
      const p = new Parts();
      p.box(8.62, 5.6, 1.2, 'stone', 0x6e6a66, 0, 2.8, 0);
      p.box(8.62, 0.5, 1.5, 'stone', 0x59554f, 0, 0.25, 0);            // Sockel
      p.box(8.62, 0.45, 1.45, 'stone', 0x7d7972, 0, 5.38, 0);          // Gesims
      for (const sx of [-1, 1])                                        // Pilaster
        p.box(0.7, 5.6, 1.55, 'stone', 0x7d7972, sx * 3.95, 2.8, 0);
      p.box(8.62, 0.22, 1.34, 'stone', 0x59554f, 0, 3.6, 0);           // Zierband
      p.colliders.push({ x: 0, z: 0, w: 8.62, d: 1.55 });
      return ende(p, 'dungeon-wand');
    },
  },
  'hoehlen-wand': {
    name: 'Höhlenwand (Segment)', category: 'Natur', footprint: 2.4, height: 6.2,
    verbindbar: 8.6,
    build() {
      const p = new Parts();
      const bloecke: [number, number, number][] = [
        [-3.4, 2.5, 2.2], [-1.2, 3.1, 2.5], [1.1, 2.8, 2.3], [3.4, 2.4, 2.1],
      ];
      bloecke.forEach(([x, r, y], i) =>
        felsBlock(p, r, 'stone', i % 2 ? 0x6b655c : 0x756e63, x, y, 0,
                  1.05, 1.25, 0.72, i * 1.1, 401 + i * 13));
      schutt(p, -2.4, 1.5, 6, 1.5, 419);
      schutt(p, 2.6, 1.4, 5, 1.3, 421);
      p.colliders.push({ x: 0, z: 0, w: 8.62, d: 2.6 });
      return ende(p, 'hoehlen-wand');
    },
  },
  'eis-wand': {
    name: 'Eiswand (Segment)', category: 'Natur', footprint: 2.2, height: 5.8,
    verbindbar: 8.6,
    build() {
      const p = new Parts();
      p.box(8.62, 5.8, 1.3, 'plain', 0xa9c9dc, 0, 2.9, 0);
      p.box(8.62, 0.7, 1.6, 'plain', 0xdcecf4, 0, 5.5, 0);             // Schneekappe
      for (let i = 0; i < 7; i++) {                                    // Eiszapfen vorn
        const x = -3.6 + i * 1.2, h = 0.9 + ((i * 37) % 4) * 0.32;
        p.cone(0.17, h, 'plain', 0xcfe6f2, x, 5.15 - h / 2, 0.78, 7, { rx: Math.PI });
      }
      for (const sx of [-1, 1])
        stein(p, 0.85, 'plain', 0xbfd9e8, sx * 3.6, 0.55, 0.85, 1.2, 0.75, 1, sx, 431);
      p.colliders.push({ x: 0, z: 0, w: 8.62, d: 1.7 });
      return ende(p, 'eis-wand');
    },
  },
  'lava-see': {
    name: 'Lava-See', category: 'Natur', footprint: 3.4, height: 0.5,
    build() {
      // v1.1.1: Relief-Oberfläche + Lava-Shader (loader.ts: Krusten-
      // platten, helle Adern, Blasen, Fließen/Pulsieren über uTime).
      const p = new Parts();
      p.cyl(3.5, 3.75, 0.36, 'plain', 0x2a2320, 0, 0.16, 0, 18);       // Krustenbett
      p.add(lavaSeeFlaeche(), 'emissive', LAVA_TINT);                  // Lava
      lavaPlatten(p, [
        [-1.7, -0.9, 0.66, 0.42], [1.15, -1.75, 0.55, 0.4], [2.05, 0.75, 0.72, 0.4],
        [-0.45, 1.85, 0.58, 0.4], [-2.25, 1.05, 0.48, 0.39], [0.35, 0.25, 0.44, 0.45],
        [1.55, 2.0, 0.42, 0.38], [-1.25, -2.2, 0.46, 0.38],
      ]);
      lavaBlasen(p, [
        [-0.8, 0.65, 0.3, 0.42], [1.7, -0.55, 0.24, 0.41], [0.15, -1.35, 0.2, 0.42],
        [-2.0, -1.7, 0.18, 0.39], [2.45, 1.55, 0.17, 0.38], [-0.25, 2.45, 0.16, 0.38],
      ]);
      for (let i = 0; i < 10; i++) {                                   // Obsidian-Rand
        const a = (i / 10) * Math.PI * 2 + 0.3;
        stein(p, 0.42 + (i % 3) * 0.13, 'plain', i % 2 ? 0x1e2028 : 0x262a36,
              Math.sin(a) * 3.62, 0.3, Math.cos(a) * 3.62, 1.15, 0.8, 1, a, 433 + i);
      }
      p.colliders.push({ x: 0, z: 0, r: 3.45 });
      return ende(p, 'lava-see');
    },
  },
  'lava-fluss': {
    name: 'Lava-Fluss (Segment)', category: 'Natur', footprint: 2.0, height: 0.6,
    verbindbar: 8.6,
    build() {
      // v1.1.1: wie Lava-See, Relief + Shader; Muster ist weltbasiert
      // und fließt über Segmentnähte durch (kein Muster-Neustart).
      const p = new Parts();
      p.box(8.62, 0.3, 3.3, 'plain', 0x2a2320, 0, 0.15, 0);            // Bett
      p.add(lavaFlussFlaeche(), 'emissive', LAVA_TINT);                // Lava
      lavaPlatten(p, [
        [-3.55, -0.62, 0.62, 0.4], [-1.85, 0.68, 0.55, 0.4], [-0.25, -0.78, 0.7, 0.39],
        [1.45, 0.6, 0.52, 0.41], [3.05, -0.55, 0.66, 0.4], [0.7, -0.1, 0.42, 0.44],
        [-2.8, 0.25, 0.4, 0.43],
      ]);
      lavaBlasen(p, [
        [-2.45, -0.35, 0.22, 0.41], [-0.95, 0.3, 0.18, 0.42], [0.95, -0.45, 0.24, 0.41],
        [2.35, 0.35, 0.17, 0.42], [3.85, -0.15, 0.15, 0.4], [-3.95, 0.45, 0.14, 0.4],
      ]);
      for (const sz of [-1, 1]) for (let i = 0; i < 5; i++)            // Uferbrocken
        stein(p, 0.4 + (i % 3) * 0.1, 'plain', i % 2 ? 0x23252e : 0x2c2620,
              -3.6 + i * 1.8, 0.28, sz * (1.62 + (i % 2) * 0.22),
              1.25, 0.72, 1, i + sz, 443 + i);
      p.colliders.push({ x: 0, z: 0, w: 8.62, d: 3.3 });
      return ende(p, 'lava-fluss');
    },
  },
  'obsidian-fels': {
    name: 'Obsidian-Fels', category: 'Natur', footprint: 1.7, height: 3.4,
    build() {
      const p = new Parts();
      felsBlock(p, 1.75, 'plain', 0x1e2028, 0, 1.45, 0, 1, 1.25, 0.9, 0.4, 449);
      felsBlock(p, 1.0, 'plain', 0x262a36, 1.25, 0.8, 0.55, 1, 1.1, 0.9, 2.1, 457);
      for (let i = 0; i < 3; i++)                                      // Glutrisse
        p.box(0.09, 1.5 - i * 0.3, 0.09, 'emissive', 0xff7a2a,
              -0.55 + i * 0.55, 1.25, 1.32 - i * 0.16, { rz: 0.22 - i * 0.18 });
      schutt(p, 0, 1.7, 5, 1.2, 461, 'plain', 0x2c2f38);
      return p.list;
    },
  },
  'asche-haufen': {
    name: 'Aschehaufen', category: 'Natur', footprint: 1.15, height: 1.0,
    build() {
      const p = new Parts();
      stein(p, 1.15, 'plain', 0x8d8880, 0, 0.34, 0, 1.25, 0.5, 1.1, 0.3, 463);
      stein(p, 0.7, 'plain', 0x6e6a66, 0.85, 0.26, 0.45, 1.15, 0.5, 1, 1.4, 467);
      for (let i = 0; i < 4; i++)
        p.sph(0.11, 'emissive', 0xff8c3a, -0.5 + i * 0.34, 0.62, 0.3 - (i % 2) * 0.5);
      return p.list;
    },
  },
  'eis-kristall': {
    name: 'Eis-Kristall', category: 'Natur', footprint: 1.0, height: 2.9,
    build() {
      const p = new Parts();
      stein(p, 0.85, 'plain', 0xdcecf4, 0, 0.3, 0, 1.3, 0.55, 1.15, 0.2, 469);
      const spitze = (x: number, z: number, h: number, r: number, rz: number) => {
        const g = new THREE.OctahedronGeometry(r, 0);
        g.scale(1, h / (2 * r), 1);
        p.add(g, 'plain', 0xbfe0f2, x, h / 2 + 0.15, z, { rz });
        const kern = new THREE.OctahedronGeometry(r * 0.42, 0);
        kern.scale(1, h / (2 * r) * 0.8, 1);
        p.add(kern, 'emissive', 0x9ad4ff, x, h / 2 + 0.15, z, { rz });
      };
      spitze(0, 0, 2.9, 0.42, 0.08);
      spitze(0.62, 0.3, 1.8, 0.3, 0.42);
      spitze(-0.58, -0.22, 1.45, 0.26, -0.38);
      return p.list;
    },
  },
  sarkophag: {
    name: 'Sarkophag', category: 'Ruinen', footprint: 1.35, height: 1.25,
    build() {
      const p = new Parts();
      p.box(2.6, 0.32, 1.35, 'stone', 0x7d7972, 0, 0.16, 0);           // Sockel
      p.box(2.35, 0.72, 1.12, 'stone', 0x8d8880, 0, 0.66, 0);          // Kasten
      p.box(2.5, 0.2, 1.26, 'stone', 0x9a958c, 0, 1.1, 0);             // Deckel
      p.box(0.16, 0.1, 0.85, 'plain', 0xc9a227, 0.55, 1.24, 0);        // Goldkreuz
      p.box(0.55, 0.1, 0.16, 'plain', 0xc9a227, 0.55, 1.24, 0);
      for (const sz of [-1, 1]) for (let i = 0; i < 3; i++)            // Reliefplatten
        p.box(0.55, 0.45, 0.07, 'brick', 0xa88a76, -0.75 + i * 0.75, 0.66, sz * 0.58);
      p.colliders.push({ x: 0, z: 0, w: 2.6, d: 1.35 });
      return ende(p, 'sarkophag');
    },
  },
  'knochen-haufen': {
    name: 'Knochenhaufen', category: 'Ruinen', footprint: 0.85, height: 0.8,
    build() {
      const p = new Parts();
      for (let i = 0; i < 6; i++)
        p.cyl(0.05, 0.065, 0.95, 'plain', 0xe2dcc8,
              (i % 3 - 1) * 0.34, 0.14 + Math.floor(i / 3) * 0.16,
              (i % 2 ? 0.28 : -0.24), 6, { rz: Math.PI / 2, ry: i * 0.62 });
      stein(p, 0.3, 'plain', 0xe8e2d2, 0.55, 0.3, 0.42, 0.9, 0.85, 1.05, 0.5, 479);
      for (const sx of [-1, 1])                                        // Augenhöhlen
        p.sph(0.07, 'plain', 0x1c1a18, 0.55 + sx * 0.13, 0.36, 0.68);
      return p.list;
    },
  },
  'kanal-rohr': {
    name: 'Kanalrohr', category: 'Deko', footprint: 1.85, height: 3.6,
    build() {
      const p = new Parts();
      p.cyl(1.65, 1.65, 6.2, 'brick', 0x8a7462, 0, 1.7, -0.6, 16, { rx: Math.PI / 2 });
      p.cyl(1.85, 1.85, 0.55, 'stone', 0x7d7972, 0, 1.7, 2.45, 16, { rx: Math.PI / 2 });
      p.cyl(1.42, 1.42, 0.2, 'plain', 0x14181a, 0, 1.7, 2.62, 16, { rx: Math.PI / 2 });
      p.box(2.2, 0.14, 1.7, 'emissive', 0x4a7a3a, 0, 0.16, 3.1);       // Giftbrühe
      moosFleck(p, -1.45, 2.5, 1.6, 0.7, -0.7, 487);
      moosFleck(p, 1.5, 1.1, 0.9, 0.6, 0.8, 491);
      p.colliders.push({ x: 0, z: -0.4, w: 3.4, d: 6.4 });
      return ende(p, 'kanal-rohr');
    },
  },
  'kanal-einstieg': {
    name: 'Kanaleinstieg (Gitter)', category: 'Deko', footprint: 0, height: 0.35,
    build() {
      const p = new Parts();
      p.cyl(1.65, 1.8, 0.3, 'stone', 0x8d8880, 0, 0.15, 0, 16);
      p.cyl(1.32, 1.32, 0.34, 'plain', 0x14181a, 0, 0.17, 0, 16);      // dunkler Schacht
      for (let i = -2; i <= 2; i++)                                    // Gitterstäbe
        p.box(2.5, 0.09, 0.14, 'plain', 0x3c4046, 0, 0.36, i * 0.5);
      p.box(0.14, 0.09, 2.5, 'plain', 0x3c4046, 0, 0.4, 0);
      return p.list;
    },
  },
  'gift-lache': {
    name: 'Giftlache', category: 'Natur', footprint: 1.55, height: 0.35,
    build() {
      const p = new Parts();
      p.cyl(1.6, 1.75, 0.22, 'moss', 0x4d6b3a, 0, 0.11, 0, 14);
      p.cyl(1.38, 1.38, 0.24, 'emissive', 0x5da83a, 0, 0.16, 0, 14);
      for (let i = 0; i < 5; i++)
        p.sph(0.16 + (i % 3) * 0.06, 'emissive', 0x8fd45a,
              Math.sin(i * 2.2) * 0.8, 0.3, Math.cos(i * 2.2) * 0.8, 1, 0.62, 1);
      p.colliders.push({ x: 0, z: 0, r: 1.5 });
      return ende(p, 'gift-lache');
    },
  },
  'erz-ader': {
    name: 'Erzader (Gold/Kupfer)', category: 'Natur', footprint: 1.45, height: 2.3,
    build() {
      const p = new Parts();
      felsBlock(p, 1.5, 'stone', 0x6e675e, 0, 0.95, 0, 1.1, 1.05, 0.9, 0.6, 499);
      kristall(p, -0.55, 1.15, 1.05, 1.05, 0.24, 0xd8a83a, 0.35, 0.4); // Gold
      kristall(p, 0.45, 0.85, 1.18, 0.85, 0.2, 0xb87333, -0.3, 1.2);   // Kupfer
      kristall(p, 0.05, 1.75, 0.95, 0.7, 0.16, 0xe8c85a, 0.1, 2.0);
      schutt(p, 0, 1.8, 5, 1.1, 503);
      return p.list;
    },
  },
  spinnennetz: {
    name: 'Spinnennetz', category: 'Deko', footprint: 0, height: 3.8,
    build() {
      // v1.1.1: echtes Radnetz aus Fäden (spinnenNetz), keine
      // leuchtenden Glas-Rechtecke mehr.
      const p = new Parts();
      spinnenNetz(p);
      return p.list;
    },
  },
  stalagmit: {
    name: 'Stalagmit', category: 'Natur', footprint: 0.95, height: 3.6,
    build() {
      const p = new Parts();
      p.cone(0.85, 3.6, 'stone', 0x7d766c, 0, 1.8, 0, 9);
      p.cone(0.55, 2.2, 'stone', 0x8d867c, 0.85, 1.1, 0.4, 8, { rz: -0.1 });
      p.cone(0.42, 1.5, 'stone', 0x6e675e, -0.75, 0.75, -0.3, 8, { rz: 0.12 });
      schutt(p, 0, 0.9, 4, 0.9, 509);
      return p.list;
    },
  },
  'feuer-schale': {
    name: 'Feuerschale', category: 'Deko', footprint: 0.85, height: 1.9,
    build() {
      const p = new Parts();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        p.box(0.11, 1.15, 0.11, 'plain', 0x2e2a26,
              Math.sin(a) * 0.5, 0.55, Math.cos(a) * 0.5, { ry: a, rz: 0.28 });
      }
      p.cyl(0.92, 0.55, 0.42, 'stone', 0x6e6a66, 0, 1.22, 0, 12);      // Schale
      p.cyl(0.78, 0.78, 0.14, 'emissive', 0xff7a2a, 0, 1.42, 0, 12);   // Glut
      p.cone(0.42, 0.95, 'emissive', 0xff8c3a, 0, 1.9, 0, 8);          // Flamme
      p.cone(0.22, 0.68, 'emissive', 0xffd23a, 0.08, 1.82, 0.05, 7);
      p.colliders.push({ x: 0, z: 0, r: 0.8 });
      return ende(p, 'feuer-schale');
    },
  },
  auktionshaus: {
    name: 'Auktionshaus', category: 'Gebäude', footprint: 6.6, height: 11.5,
    enterable: true, raum: { w: 13, d: 9 }, interiorLight: [0, 2.4, 0],
    build() {
      const p = new Parts();
      schale(p, {
        w: 13, d: 9, wandTop: 5.6, mat: 'brick', hex: 0xc0a184, t: 0.42,
        tuer: { at: 0, w: 3.2, h: 3.8 },
        fensterVorn: [{ at: -4.8, y: 3.3, w: 1.0, h: 1.9 }, { at: 4.8, y: 3.3, w: 1.0, h: 1.9 }],
        fensterHinten: [{ at: -4, y: 3.3 }, { at: 0, y: 3.3 }, { at: 4, y: 3.3 }],
        fensterLinks: [{ at: -2, y: 3.3 }, { at: 2, y: 3.3 }],
        fensterRechts: [{ at: -2, y: 3.3 }, { at: 2, y: 3.3 }],
        sockel: { h: 0.65, mat: 'stone', hex: 0x87827a },
        boden: { mat: 'cobble', hex: 0xa39d94 },
      });
      p.prism(14.8, 4.6, 10.8, 'roof', 0x38434f, 0, 5.6, 0);           // Schieferdach
      p.box(0.36, 0.28, 10.9, 'planks', HOLZ_DUNKEL, 0, 10.28, 0);
      // Säulen-Vorhalle + Giebel + Goldmünzen-Schild
      for (const sx of [-5.4, -2.7, 2.7, 5.4]) {
        p.cyl(0.42, 0.5, 5.2, 'stone', 0xb5aea2, sx, 2.6, 6.1, 12);
        p.box(1.15, 0.4, 1.15, 'stone', 0x9a958c, sx, 0.2, 6.1);
        p.box(1.15, 0.4, 1.15, 'stone', 0x9a958c, sx, 5.4, 6.1);
        p.colliders.push({ x: sx, z: 6.1, r: 0.55 });
      }
      p.box(13.4, 0.55, 2.6, 'stone', 0xa8a195, 0, 5.85, 5.6);         // Architrav
      p.prism(8.6, 2.0, 2.4, 'stone', 0xb5aea2, 0, 6.12, 5.6);         // Giebel
      p.cyl(0.95, 0.95, 0.18, 'emissive', 0xffd23a, 0, 6.85, 6.95, 18,
            { rx: Math.PI / 2 });                                       // Goldmünze
      p.box(5.4, 0.85, 0.14, 'planks', 0x5d4030, 0, 4.75, 4.62);       // Schild
      p.box(4.6, 0.2, 0.16, 'plain', 0xffd23a, 0, 4.75, 4.64);
      tuerDoppelOffen(p, 0, 4.5, 0, 3.2, 3.8, 0x4c3520);
      fenster(p, -4.8, 3.3, 4.52, 0, 1.0, 1.9); fenster(p, 4.8, 3.3, 4.52, 0, 1.0, 1.9);
      fenster(p, -4, 3.3, -4.52, Math.PI); fenster(p, 0, 3.3, -4.52, Math.PI);
      fenster(p, 4, 3.3, -4.52, Math.PI);
      fenster(p, 6.52, 3.3, -2, Math.PI / 2); fenster(p, 6.52, 3.3, 2, Math.PI / 2);
      fenster(p, -6.52, 3.3, -2, -Math.PI / 2); fenster(p, -6.52, 3.3, 2, -Math.PI / 2);
      wandLaterne(p, -2.4, 3.6, 4.8); wandLaterne(p, 2.4, 3.6, 4.8);
      p.box(6.4, 0.22, 2.4, 'stone', 0xa39d94, 0, 0.11, 5.6);          // Treppenpodest
      // Innen: Auktionstisch, Bieterbänke, Regale, Truhen
      deckenbalken(p, 0, 0, 13, 9, 5.32);
      theke(p, 0, -3.35, 0, 6.4);
      regal(p, -5.9, -1.5, Math.PI / 2, 3.6);
      regal(p, 5.9, -1.5, -Math.PI / 2, 3.6);
      for (const z of [0.6, 2.3]) { bank(p, -2.6, z, 0, 3.4); bank(p, 2.6, z, 0, 3.4); }
      truhe(p, -4.9, -3.6, 0.15); truhe(p, 4.9, -3.6, -0.1);
      kisteInnen(p, -5.4, 3.5, 0.3, 0.9); kisteInnen(p, 5.4, 3.5, -0.2, 0.9);
      teppich(p, 0, 0.9, 0, 2.4, 6.4, 0x6e3a4a);
      return ende(p, 'auktionshaus');
    },
  },
  saegewerk: {
    name: 'Sägewerk', category: 'Gebäude', footprint: 4.4, height: 5.6,
    build() {
      const p = new Parts();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {            // Pfosten
        p.box(0.32, 3.9, 0.32, 'planks', HOLZ_DUNKEL, sx * 4.3, 1.95, sz * 2.9);
        p.colliders.push({ x: sx * 4.3, z: sz * 2.9, r: 0.26 });
      }
      p.box(9.2, 3.4, 0.24, 'planks', 0x8a6a4e, 0, 1.7, -2.95);        // Rückwand
      p.colliders.push({ x: 0, z: -2.95, w: 9.2, d: 0.3 });
      p.prism(10.2, 2.1, 7.6, 'thatch', 0x97855e, 0, 3.9, 0);          // Dach
      p.box(0.3, 0.24, 7.7, 'planks', HOLZ_DUNKEL, 0, 6.04, 0);
      // Sägetisch mit Kreissägeblatt + Stamm
      p.box(4.6, 0.85, 1.5, 'planks', 0x7d5c3d, 0, 0.45, 0.2);
      p.box(4.9, 0.14, 1.8, 'planks', 0xa87f57, 0, 0.95, 0.2);
      p.cyl(0.95, 0.95, 0.09, 'plain', 0xb8bcc2, 0, 1.45, 0.2, 22, { rx: Math.PI / 2 });
      p.cyl(0.2, 0.2, 0.2, 'plain', 0x3c4046, 0, 1.45, 0.2, 10, { rx: Math.PI / 2 });
      for (let i = 0; i < 12; i++) {                                   // Zähne
        const a = (i / 12) * Math.PI * 2;
        p.box(0.13, 0.22, 0.09, 'plain', 0x9aa0a8,
              Math.cos(a) * 0.98, 1.45 + Math.sin(a) * 0.98, 0.2, { rz: a });
      }
      p.cyl(0.34, 0.38, 4.2, 'planks', 0x8a6844, -1.6, 1.32, 0.95, 10,
            { rz: Math.PI / 2 });                                       // Stamm auf dem Tisch
      p.colliders.push({ x: 0, z: 0.2, w: 4.9, d: 1.9 });
      holzStapel(p, -3.4, 2.2, 0.2);
      holzStapel(p, 3.5, 2.1, -0.15);
      p.colliders.push({ x: -3.4, z: 2.2, r: 1.0 }, { x: 3.5, z: 2.1, r: 1.0 });
      for (let i = 0; i < 4; i++)                                      // Bretterstapel
        p.box(3.4, 0.13, 0.85, 'planks', i % 2 ? 0x9a7a52 : 0xa87f57,
              3.1, 0.16 + i * 0.17, -1.9, { ry: 0.06 * (i - 1) });
      p.colliders.push({ x: 3.1, z: -1.9, w: 3.4, d: 0.95 });
      stein(p, 0.8, 'plain', 0xd8c49a, -3.2, 0.3, -1.8, 1.3, 0.55, 1.1, 0.4, 521); // Sägemehl
      return ende(p, 'saegewerk');
    },
  },
  'marktstand-stoff': {
    name: 'Marktstand (Stoffe)', category: 'Deko', footprint: 2.1, height: 3.1,
    build() {
      const p = new Parts();
      p.box(3.6, 1.05, 1.5, 'planks', HOLZ, 0, 0.53, 0.35);
      p.box(3.8, 0.12, 1.7, 'planks', 0x9a7a52, 0, 1.12, 0.35);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.16, 2.9, 0.16, 'planks', HOLZ_DUNKEL, sx * 1.85, 1.45, sz * 1.05);
      for (let i = 0; i < 6; i++)                                      // grün/goldene Markise
        p.box(0.72, 0.07, 2.9, 'plain', i % 2 ? 0xcbb98e : 0x3a5a44,
              -1.8 + i * 0.72, 3.05, 0, { rx: 0.18 });
      p.box(4.3, 0.34, 0.06, 'plain', 0x3a5a44, 0, 2.72, 1.42);
      const stoffe = [0x5d466e, 0x3a5064, 0xa84e5c, 0xc2a05c, 0x4e703e];
      stoffe.forEach((hex, i) =>                                       // Stoffballen
        p.cyl(0.19, 0.19, 1.25, 'plain', hex, -1.35 + i * 0.68, 1.42, 0.35, 9,
              { rx: Math.PI / 2 }));
      p.box(0.9, 0.5, 0.7, 'planks', 0x9a7a52, 2.3, 0.25, 0.8, { ry: 0.3 });
      p.colliders.push({ x: 0, z: 0.35, w: 3.6, d: 1.5 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.colliders.push({ x: sx * 1.85, z: sz * 1.05, r: 0.14 });
      return ende(p, 'marktstand-stoff');
    },
  },
  'marktstand-fisch': {
    name: 'Marktstand (Fisch)', category: 'Hafen', footprint: 2.1, height: 3.1,
    build() {
      const p = new Parts();
      p.box(3.6, 1.05, 1.5, 'planks', 0x8a7a62, 0, 0.53, 0.35);
      p.box(3.8, 0.12, 1.7, 'planks', 0xb8a888, 0, 1.12, 0.35);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.16, 2.9, 0.16, 'planks', HOLZ_DUNKEL, sx * 1.85, 1.45, sz * 1.05);
      for (let i = 0; i < 6; i++)                                      // blau/weiße Markise
        p.box(0.72, 0.07, 2.9, 'plain', i % 2 ? 0xd8d5c8 : 0x37586e,
              -1.8 + i * 0.72, 3.05, 0, { rx: 0.18 });
      p.box(4.3, 0.34, 0.06, 'plain', 0x37586e, 0, 2.72, 1.42);
      for (let k = 0; k < 3; k++) {                                    // Fischkisten
        p.box(0.95, 0.32, 0.8, 'planks', 0xa8906c, -1.25 + k * 1.25, 1.34, 0.35);
        for (let i = 0; i < 3; i++)
          p.sph(0.13, 'plain', i % 2 ? 0xb8c8cc : 0x8fb0c0,
                -1.5 + k * 1.25 + i * 0.28, 1.56, 0.3 + (i % 2) * 0.22, 1.9, 0.55, 0.7);
      }
      p.cyl(0.36, 0.3, 0.78, 'planks', 0x7d6a4e, -2.3, 0.39, 0.85, 10); // Salzfass
      p.colliders.push({ x: 0, z: 0.35, w: 3.6, d: 1.5 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.colliders.push({ x: sx * 1.85, z: sz * 1.05, r: 0.14 });
      p.colliders.push({ x: -2.3, z: 0.85, r: 0.4 });
      return ende(p, 'marktstand-fisch');
    },
  },

  // ---------- v1.5.0 Strand A: Häuservielfalt + Gasthaus/Gildenhaus ----------
  // Alle begehbar (offene Tür, Innenraum, Collider aus schale()/Möbeln),
  // Front lokal +Z. Logik dazu: src/game/gasthaus-gilde.ts.
  gasthaus: {
    name: 'Gasthaus (Taverne mit Zimmern)', category: 'Gebäude', footprint: 5.8, height: 10.4,
    enterable: true, raum: { w: 10, d: 8 }, interiorLight: [3.9, 1.2, -2.0],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 10, d: 8, wandTop: 3.6, mat: 'plaster', hex: 0xe6d3ae,
        tuer: { at: -2.6, w: 1.5, h: 2.55 },
        fensterVorn: [{ at: 0.6, y: 2.2 }, { at: 3.4, y: 2.2 }],
        fensterHinten: [{ at: -2.5, y: 2.2 }, { at: 2.5, y: 2.2 }],
        fensterLinks: [{ at: 0, y: 2.2 }], fensterRechts: [{ at: 0, y: 2.2 }],
        sockel: { h: 0.55, mat: 'stone', hex: 0x8f8a82 },
        boden: { mat: 'planks', hex: 0x9a7a54 },
      });
      // OG mit Zimmern (Fenster mit Läden + Blumenkästen), Fachwerk-Front
      p.box(10.4, 0.34, 8.4, 'planks', HOLZ_DUNKEL, 0, 3.77, 0);
      p.box(10.4, 2.7, 8.4, 'plaster', 0xdbc7a2, 0, 5.29, 0);
      for (let i = -2; i <= 2; i++)
        p.box(0.24, 2.7, 0.16, 'planks', HOLZ_DUNKEL, i * 2.5, 5.29, 4.24);
      for (const y of [4.1, 6.45]) p.box(10.5, 0.24, 0.16, 'planks', HOLZ_DUNKEL, 0, y, 4.24);
      for (const x of [-3.75, -1.25, 1.25, 3.75]) {
        fensterLaeden(p, x, 5.45, 4.24, 0, 0x6e4a34);
        blumenkasten(p, x, 4.78, 4.3);
      }
      fenster(p, -2.5, 5.45, -4.24, Math.PI); fenster(p, 2.5, 5.45, -4.24, Math.PI);
      p.prism(11.8, 3.4, 9.8, 'roof', 0x74402f, 0, 6.64, 0);
      p.box(0.32, 0.26, 9.9, 'planks', HOLZ_DUNKEL, 0, 10.08, 0);
      gaube(p, 1, 7.9, -2.0, 0x74402f); gaube(p, -1, 7.9, 2.0, 0x74402f);
      schornstein(p, 2.4, 9.3, -2.6); schornstein(p, -3.0, 9.3, 2.2);
      tuerOffen(p, -2.6, 4.0, 0, 1.5, 2.55, -1, 0x5d3f27);
      fensterLaeden(p, 0.6, 2.2, 4.04); fensterLaeden(p, 3.4, 2.2, 4.04);
      blumenkasten(p, 0.6, 1.53, 4.1); blumenkasten(p, 3.4, 1.53, 4.1);
      fenster(p, -2.5, 2.2, -4.04, Math.PI); fenster(p, 2.5, 2.2, -4.04, Math.PI);
      fenster(p, 5.04, 2.2, 0, Math.PI / 2); fenster(p, -5.04, 2.2, 0, -Math.PI / 2);
      // Wirtshausschild: Pfosten + Ausleger + hängendes Schild mit Krug
      p.box(0.18, 3.6, 0.18, 'planks', HOLZ_DUNKEL, -4.6, 1.8, 5.6);
      p.box(1.5, 0.14, 0.14, 'planks', HOLZ_DUNKEL, -3.95, 3.45, 5.6);
      p.colliders.push({ x: -4.6, z: 5.6, r: 0.18 });
      for (const sx of [-1, 1]) p.box(0.04, 0.42, 0.04, 'plain', 0x2e2a26, -3.55 + sx * 0.3, 3.2, 5.6);
      p.box(0.95, 0.85, 0.07, 'planks', 0x6e4a34, -3.55, 2.62, 5.6);
      p.cyl(0.17, 0.2, 0.4, 'plain', 0xd8c9a8, -3.55, 2.6, 5.68, 10, { rx: Math.PI / 2 });
      p.sph(0.16, 'plain', 0xf2ead2, -3.55, 2.86, 5.68, 1, 0.5, 0.4); // Schaum
      wandLaterne(p, -1.35, 2.6, 4.22); wandLaterne(p, -3.85, 2.6, 4.22);
      // Terrasse vorn: Holzdeck, Pfosten, zwei Außentische mit Bänken
      p.box(7.6, 0.16, 2.6, 'planks', 0x8a6844, 0.8, 0.08, 5.35);
      for (const x of [-2.7, 0.8, 4.3]) {
        p.box(0.16, 2.6, 0.16, 'planks', HOLZ_DUNKEL, x, 1.3, 6.5);
        p.colliders.push({ x, z: 6.5, r: 0.15 });
      }
      p.box(7.8, 0.12, 2.9, 'roof', 0x7a4232, 0.8, 2.72, 5.45, { rx: 0.16 });
      for (const x of [-0.9, 2.6]) {
        p.box(1.5, 0.09, 0.9, 'planks', 0x8a6844, x, 0.82, 5.4);
        p.box(1.5, 0.08, 0.34, 'planks', 0x7d5c3d, x, 0.5, 6.15);
        p.box(1.5, 0.08, 0.34, 'planks', 0x7d5c3d, x, 0.5, 4.68);
        p.cyl(0.09, 0.11, 0.24, 'plain', 0xb8b0a0, x + 0.4, 0.99, 5.4, 8);
        p.colliders.push({ x, z: 5.4, w: 1.6, d: 1.9 });
      }
      // Stall-Anbau rechts (Pferde der Gäste): offene Seite, Heu, Tränke
      p.box(0.16, 2.5, 5.2, 'planks', 0x7d5c3d, 7.6, 1.25, 0.6);
      p.box(2.8, 2.5, 0.16, 'planks', 0x7d5c3d, 6.3, 1.25, -1.95);
      p.box(3.1, 0.14, 5.7, 'thatch', 0x9a8a62, 6.35, 2.72, 0.6, { rz: 0.18 });
      for (const z of [-1.7, 2.9]) {
        p.box(0.16, 2.5, 0.16, 'planks', HOLZ_DUNKEL, 5.05, 1.25, z);
        p.colliders.push({ x: 5.05, z, r: 0.15 });
      }
      p.colliders.push({ x: 7.6, z: 0.6, w: 0.2, d: 5.2 });
      p.box(1.7, 0.55, 0.6, 'planks', 0x8a6844, 6.9, 0.3, 2.4);       // Tränke
      p.box(1.55, 0.08, 0.46, 'plain', 0x2a5568, 6.9, 0.56, 2.4);     // Wasser
      p.sph(0.62, 'plain', 0xc9b878, 6.7, 0.42, -0.9, 1.15, 0.72, 1); // Heu
      holzStapel(p, -5.6, -2.4, Math.PI / 2);
      p.laub(0.8, 0x2f5226, 0x63904a, 841, -5.4, 0.66, 4.4, 1.25, 0.72, 0.95);
      // Innenraum: Gaststube + Theke + Kamin + Zimmer-Ecke
      deckenbalken(p, 0, 0, 10, 8, 3.42);
      kamin(p, 4.55, -2.0, -Math.PI / 2);
      theke(p, -1.2, -3.35, 0, 5.2);
      regal(p, 3.4, -3.62, 0, 2.4);
      tisch(p, 1.6, 0.6, 0, 2.6, 1.05); bank(p, 1.6, 1.45, 0, 2.4); bank(p, 1.6, -0.25, 0, 2.4);
      tisch(p, -3.3, 1.1, 0.2, 1.7, 0.95); stuhl(p, -3.9, 1.95, Math.PI); stuhl(p, -2.7, 0.3, 0);
      kerze(p, 1.0, 0.81, 0.6); kerze(p, 2.2, 0.81, 0.6); kerze(p, -3.3, 0.81, 1.1);
      bett(p, -4.1, -2.6, Math.PI / 2, 0x6e3a34);
      fassInnen(p, 4.35, 2.9); fassInnen(p, 3.55, 3.15); truhe(p, -4.35, 3.1, 0.1);
      teppich(p, -0.4, 2.4, 0, 3.2, 1.9, 0x6e3a34);
      return ende(p, 'gasthaus');
    },
  },
  gildenhaus: {
    name: 'Gildenhaus (Säulenportal, Banner)', category: 'Gebäude', footprint: 6.2, height: 11.2,
    enterable: true, raum: { w: 11, d: 8.5 }, interiorLight: [0, 1.6, -2.6],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 11, d: 8.5, wandTop: 4.3, mat: 'stone', hex: 0xb5ab96, t: 0.42,
        tuer: { at: 0, w: 2.2, h: 3.1 },
        fensterVorn: [{ at: -3.9, y: 2.6 }, { at: 3.9, y: 2.6 }],
        fensterHinten: [{ at: -3.4, y: 2.6 }, { at: 0, y: 2.6 }, { at: 3.4, y: 2.6 }],
        fensterLinks: [{ at: 0, y: 2.6 }], fensterRechts: [{ at: 0, y: 2.6 }],
        sockel: { h: 0.7, mat: 'stone', hex: 0x7e7a72 },
        boden: { mat: 'cobble', hex: 0x9b978f },
      });
      // Säulenportal + Giebel + Treppe
      for (const x of [-2.5, -1.25, 1.25, 2.5]) {
        p.cyl(0.3, 0.36, 4.1, 'stone', 0xc2bba8, x, 2.05, 5.35, 14);
        p.box(0.85, 0.3, 0.85, 'stone', 0xa39d8e, x, 0.15, 5.35);
        p.box(0.8, 0.28, 0.8, 'stone', 0xa39d8e, x, 4.24, 5.35);
        p.colliders.push({ x, z: 5.35, r: 0.4 });
      }
      p.box(6.6, 0.45, 1.5, 'stone', 0xa39d8e, 0, 4.6, 5.35);          // Architrav
      p.prism(7.0, 1.5, 1.7, 'stone', 0xb5ab96, 0, 4.82, 5.35); // Giebel-Dreieck zeigt nach +Z (Front)
      p.sph(0.42, 'plain', 0xc9a227, 0, 5.45, 6.22, 1, 1, 0.35);       // Wappenscheibe
      for (let i = 0; i < 3; i++)
        p.box(4.6 - i * 0.5, 0.16, 0.62, 'stone', 0xa39d94, 0, 0.08 + i * 0.15, 5.95 - i * 0.55);
      tuerDoppelOffen(p, 0, 4.25, 0, 2.2, 3.1, 0x4c3520);
      // Banner beidseits des Portals (Gildenfarben Gold/Blau)
      for (const sx of [-1, 1]) {
        p.box(1.7, 0.1, 0.1, 'planks', HOLZ_DUNKEL, sx * 3.9, 4.35, 4.45);
        p.box(1.25, 2.3, 0.06, 'plain', sx < 0 ? 0x2c425e : 0x6e3a34, sx * 3.9, 3.12, 4.48);
        p.box(1.25, 0.34, 0.07, 'plain', 0xc9a227, sx * 3.9, 2.05, 4.48);
        p.sph(0.3, 'plain', 0xc9a227, sx * 3.9, 3.45, 4.54, 1, 1, 0.3);
      }
      fenster(p, -3.9, 2.6, 4.29, 0, 0.85, 1.5); fenster(p, 3.9, 2.6, 4.29, 0, 0.85, 1.5);
      for (const x of [-3.4, 0, 3.4]) fenster(p, x, 2.6, -4.29, Math.PI, 0.85, 1.5);
      fenster(p, 5.54, 2.6, 0, Math.PI / 2, 0.85, 1.5);
      fenster(p, -5.54, 2.6, 0, -Math.PI / 2, 0.85, 1.5);
      wandLaterne(p, -1.55, 2.9, 4.45); wandLaterne(p, 1.55, 2.9, 4.45);
      // OG + Dach mit Gauben und First-Schmuck
      p.box(11.4, 0.36, 8.9, 'stone', 0x8f8a82, 0, 4.48, 0);
      p.box(11.4, 2.5, 8.9, 'plaster', 0xdcc9a4, 0, 5.91, 0);
      for (const x of [-4.2, -2.1, 0, 2.1, 4.2]) fenster(p, x, 6.05, 4.49, 0, 0.65, 0.95);
      for (const x of [-3.15, 3.15]) fenster(p, x, 6.05, -4.49, Math.PI, 0.65, 0.95);
      p.prism(12.8, 3.2, 10.3, 'roof', 0x3d4754, 0, 7.16, 0);
      p.box(0.34, 0.28, 10.4, 'stone', 0x6e6a62, 0, 10.4, 0);
      for (const z of [-3.6, 0, 3.6]) p.sph(0.2, 'plain', 0xc9a227, 0, 10.72, z);
      gaube(p, 1, 8.3, -2.2, 0x3d4754); gaube(p, -1, 8.3, 2.2, 0x3d4754);
      schornstein(p, -3.4, 9.6, -2.8);
      moosFleck(p, -5.15, 1.4, 4.32, 0.8, 0, 53);
      p.laub(0.75, 0x2c4d26, 0x5c8a44, 851, 5.9, 0.62, 4.6, 1.15, 0.72, 0.95);
      p.laub(0.75, 0x2c4d26, 0x5c8a44, 853, -5.9, 0.62, 4.6, 1.15, 0.72, 0.95);
      // Innenraum: Versammlungssaal, lange Tafel, Schatztruhen, Aktenregale
      deckenbalken(p, 0, 0, 11, 8.5, 4.05);
      tisch(p, 0, -0.4, 0, 5.4, 1.3);
      bank(p, 0, 0.75, 0, 5.0); bank(p, 0, -1.55, 0, 5.0);
      stuhl(p, -3.2, -0.4, Math.PI / 2); stuhl(p, 3.2, -0.4, -Math.PI / 2);
      kerze(p, -1.8, 0.81, -0.4); kerze(p, 0, 0.81, -0.4); kerze(p, 1.8, 0.81, -0.4);
      regal(p, -3.6, -3.82, 0, 2.8); regal(p, 0.2, -3.82, 0, 2.8); regal(p, 3.9, -3.82, 0, 2.2);
      truhe(p, -4.7, 2.9, 0.15); truhe(p, 4.7, 2.9, -0.15); truhe(p, 4.7, 1.7, 0);
      teppich(p, 0, 2.6, 0, 4.2, 2.2, 0x2c425e);
      kamin(p, -5.05, -2.2, Math.PI / 2);
      return ende(p, 'gildenhaus');
    },
  },
  'haus-reihenhaus': {
    name: 'Reihenhaus (schmal, hoch)', category: 'Gebäude', footprint: 3.6, height: 11.6,
    enterable: true, raum: { w: 5, d: 7 }, interiorLight: [1.5, 1.1, -2.2],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 5, d: 7, wandTop: 3.3, mat: 'brick', hex: 0xa87a68,
        tuer: { at: -1.1, w: 1.15, h: 2.35 },
        fensterVorn: [{ at: 1.2, y: 2.0 }],
        fensterHinten: [{ at: 0, y: 2.0 }],
        fensterLinks: [{ at: 1.2, y: 2.0 }], fensterRechts: [{ at: -1.2, y: 2.0 }],
        sockel: { h: 0.5, mat: 'stone', hex: 0x7e7a72 },
        boden: { mat: 'planks', hex: 0x8a6c48 },
      });
      // Zwei Obergeschosse, jedes leicht auskragend (Stadt-Charakter)
      p.box(5.3, 2.6, 7.3, 'plaster', 0xe2cfae, 0, 4.6, 0);
      p.box(5.55, 2.5, 7.55, 'plaster', 0xd8c49c, 0, 7.15, 0);
      for (const [y, z] of [[4.75, 3.69], [7.3, 3.82]] as const)
        for (const x of [-1.35, 1.35]) {
          fensterLaeden(p, x, y, z, 0, 0x51665a);
          blumenkasten(p, x, y - 0.67, z + 0.06);
        }
      fenster(p, -1.35, 4.75, -3.69, Math.PI); fenster(p, 1.35, 7.3, -3.82, Math.PI);
      p.prism(6.6, 3.1, 8.6, 'roof', 0x5c4a3e, 0, 8.4, 0);
      p.box(0.3, 0.24, 8.7, 'planks', HOLZ_DUNKEL, 0, 11.54, 0);
      schornstein(p, 1.2, 10.6, -2.2);
      tuerOffen(p, -1.1, 3.5, 0, 1.15, 2.35);
      fensterLaeden(p, 1.2, 2.0, 3.54, 0, 0x51665a);
      blumenkasten(p, 1.2, 1.33, 3.6);
      fenster(p, 0, 2.0, -3.54, Math.PI);
      fenster(p, 2.54, 2.0, -1.2, Math.PI / 2); fenster(p, -2.54, 2.0, 1.2, -Math.PI / 2);
      wandLaterne(p, -0.15, 2.45, 3.68);
      for (let i = 0; i < 3; i++)
        p.box(1.05, 0.09, 0.7, 'cobble', 0x9b978f, -1.1 + (i % 2) * 0.12, 0.05, 4.15 + i * 0.8);
      p.cyl(0.36, 0.4, 0.85, 'planks', 0x8a6844, 2.05, 0.43, 3.95, 10);
      p.colliders.push({ x: 2.05, z: 3.95, r: 0.42 });
      deckenbalken(p, 0, 0, 5, 7, 3.12);
      kamin(p, 1.95, -2.4, -Math.PI / 2);
      tisch(p, 0.4, 0.6, 0, 1.7, 0.95); stuhl(p, -0.1, 1.45, Math.PI); stuhl(p, 0.9, -0.25, 0);
      kerze(p, 0.4, 0.81, 0.6);
      bett(p, -1.55, -2.5, 0, 0x3a5064);
      regal(p, -2.12, 0.8, Math.PI / 2, 1.6);
      teppich(p, 0.2, 2.3, 0, 2.2, 1.5, 0x5c4a6e);
      return ende(p, 'haus-reihenhaus');
    },
  },
  'haus-fischer': {
    name: 'Fischerhaus auf Pfählen', category: 'Gebäude', footprint: 3.9, height: 6.4,
    enterable: true, raum: { w: 6, d: 5 }, interiorLight: [1.9, 1.1, 1.2],
    build() {
      const p = new TreeParts();
      // Pfähle + Plattform (Haus sitzt über dem Wasser/Ufer)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        p.cyl(0.16, 0.19, 1.5, 'planks', 0x5d4630, sx * 2.7, 0.35, sz * 2.2, 9);
        p.colliders.push({ x: sx * 2.7, z: sz * 2.2, r: 0.2 });
      }
      p.box(6.6, 0.22, 5.9, 'planks', 0x8a6844, 0, 0.95, 0.35);
      schale(p, {
        w: 6, d: 5, cz: -0.3, wandTop: 3.85, mat: 'planks', hex: 0x9a7d5c,
        tuer: { at: -1.4, w: 1.15, h: 2.3 },
        fensterVorn: [{ at: 1.3, y: 2.7 }],
        fensterHinten: [{ at: 0.8, y: 2.7 }],
        fensterLinks: [{ at: -0.3, y: 2.7 }], fensterRechts: [{ at: -0.3, y: 2.7 }],
        sockel: null, boden: { mat: 'planks', hex: 0xa07c54 },
      });
      // Wände stehen auf der Plattform: Sockelbalken kaschiert den Übergang
      p.box(6.25, 0.32, 5.25, 'planks', 0x7d5c3d, 0, 0.82, -0.3);
      p.prism(7.3, 2.3, 6.3, 'thatch', 0x9a8a62, 0, 3.85, -0.3);
      p.box(0.34, 0.3, 6.4, 'thatch', 0x8a7a54, 0, 6.2, -0.3);
      schornstein(p, 1.8, 5.6, -1.6);
      tuerOffen(p, -1.4, 2.2, 0, 1.15, 2.3, -1, 0x4c5a62);
      fenster(p, 1.3, 2.7, 2.24); fenster(p, 0.8, 2.7, -2.84, Math.PI);
      fenster(p, 3.04, 2.7, -0.3, Math.PI / 2); fenster(p, -3.04, 2.7, -0.3, -Math.PI / 2);
      wandLaterne(p, -0.35, 2.95, 2.4);
      // Rampe zur Tür + Netze/Fässer auf der Plattform
      p.box(1.5, 0.14, 2.6, 'planks', 0x8a6844, -1.4, 0.55, 4.35, { rx: 0.32 });
      for (const sx of [-1, 1]) {
        p.box(0.12, 1.0, 0.12, 'planks', HOLZ_DUNKEL, -1.4 + sx * 0.72, 0.95, 4.6);
        p.colliders.push({ x: -1.4 + sx * 0.72, z: 4.6, r: 0.13 });
      }
      for (const x of [1.9, 2.75]) {  // Netzgestell
        p.box(0.1, 1.7, 0.1, 'planks', HOLZ_DUNKEL, x, 1.9, 2.85);
        p.colliders.push({ x, z: 2.85, r: 0.12 });
      }
      p.box(1.0, 0.08, 0.08, 'planks', HOLZ_DUNKEL, 2.32, 2.72, 2.85);
      for (let i = 0; i < 4; i++)
        p.box(0.03, 1.15, 0.03, 'plain', 0xd8d2c2, 1.98 + i * 0.23, 2.1, 2.85, { rz: 0.12 });
      p.cyl(0.38, 0.42, 0.9, 'planks', 0x7d6a4e, -2.75, 1.51, 2.6, 10); // Salzfass
      p.colliders.push({ x: -2.75, z: 2.6, r: 0.44 });
      p.sph(0.16, 'plain', 0xa84e3a, 2.9, 1.25, 1.6);                    // Boje
      p.sph(0.13, 'plain', 0xd8d2c2, 2.55, 1.2, 1.95);
      deckenbalken(p, 0, -0.3, 6, 5, 3.68);
      kamin(p, 2.45, 1.1, -Math.PI / 2);
      tisch(p, 0.2, -0.6, 0, 1.7, 0.95); stuhl(p, -0.3, 0.25, Math.PI); stuhl(p, 0.7, -1.45, 0);
      kerze(p, 0.2, 0.81, -0.6);
      bett(p, -2.15, -1.9, Math.PI / 2, 0x3a5064);
      regal(p, 2.62, -1.6, -Math.PI / 2, 1.6);
      fassInnen(p, -2.5, 1.55);
      teppich(p, -0.5, 1.1, 0, 2.2, 1.4, 0x3d5a66);
      return ende(p, 'haus-fischer');
    },
  },
  'haus-berg': {
    name: 'Berghaus (Stein, steiles Dach)', category: 'Gebäude', footprint: 4.1, height: 8.6,
    enterable: true, raum: { w: 6.8, d: 5.6 }, interiorLight: [2.2, 1.1, -1.6],
    build() {
      const p = new TreeParts();
      schale(p, {
        w: 6.8, d: 5.6, wandTop: 3.1, mat: 'stone', hex: 0xa39a88, t: 0.44,
        tuer: { at: -1.6, w: 1.2, h: 2.3 },
        fensterVorn: [{ at: 1.5, y: 2.0, w: 0.55, h: 0.75 }],
        fensterHinten: [{ at: -1.2, y: 2.0, w: 0.55, h: 0.75 }, { at: 1.6, y: 2.0, w: 0.55, h: 0.75 }],
        fensterLinks: [{ at: 0, y: 2.0, w: 0.55, h: 0.75 }],
        fensterRechts: [{ at: 0.6, y: 2.0, w: 0.55, h: 0.75 }],
        sockel: { h: 0.8, mat: 'stone', hex: 0x6e6a62 },
        boden: { mat: 'stone', hex: 0x8f8a82 },
      });
      // Steiles Dach gegen Schnee, weit überhängend, schwere Balken
      p.box(7.3, 0.3, 6.1, 'planks', HOLZ_DUNKEL, 0, 3.25, 0);
      p.prism(8.6, 4.6, 7.4, 'roof', 0x4a4238, 0, 3.4, 0);
      p.box(0.4, 0.34, 7.5, 'planks', HOLZ_DUNKEL, 0, 8.05, 0);
      for (const sx of [-1, 1]) for (const z of [-2.4, 0, 2.4])
        p.box(0.2, 0.24, 0.2, 'planks', HOLZ_DUNKEL, sx * 3.85, 3.05, z);
      schornstein(p, 1.6, 7.4, -1.8);
      tuerOffen(p, -1.6, 2.8, 0, 1.2, 2.3, -1, 0x4c3520);
      fenster(p, 1.5, 2.0, 2.84, 0, 0.55, 0.75);
      fenster(p, -1.2, 2.0, -2.84, Math.PI, 0.55, 0.75);
      fenster(p, 1.6, 2.0, -2.84, Math.PI, 0.55, 0.75);
      fenster(p, 3.44, 2.0, 0.6, Math.PI / 2, 0.55, 0.75);
      fenster(p, -3.44, 2.0, 0, -Math.PI / 2, 0.55, 0.75);
      fenster(p, 0, 5.6, 3.72, 0, 0.5, 0.7);                              // Giebelfenster
      wandLaterne(p, -0.55, 2.4, 3.0);
      holzStapel(p, 4.15, 1.4, Math.PI / 2);
      holzStapel(p, 4.15, -0.4, Math.PI / 2);
      schutt(p, -4.3, 2.2, 7, 1.1, 61);
      moosFleck(p, 3.1, 1.1, 2.86, 0.7, 0, 67);
      p.laub(0.65, 0x2c4d26, 0x587a40, 861, -3.9, 0.55, 3.3, 1.1, 0.7, 0.9);
      deckenbalken(p, 0, 0, 6.8, 5.6, 2.95);
      kamin(p, 2.75, -1.7, -Math.PI / 2);
      tisch(p, 0.3, 0.4, 0, 1.9, 1.0); bank(p, 0.3, 1.2, 0, 1.7); bank(p, 0.3, -0.4, 0, 1.7);
      kerze(p, 0.3, 0.81, 0.4);
      bett(p, -2.5, -1.9, Math.PI / 2, 0x6e3a34);
      regal(p, -3.05, 1.2, Math.PI / 2, 1.7);
      truhe(p, 2.7, 2.1, 0.1); fassInnen(p, -2.85, 2.15);
      teppich(p, -0.6, 1.8, 0, 2.4, 1.6, 0x6e3a34);
      return ende(p, 'haus-berg');
    },
  },
  // ---- PBR-Modelle (v1.7.1, Editor-Anpassung): Echte Map-Objekte statt
  // hartcodierter Platzierungen. Im Spiel rendert src/world/pbr-modelle.ts
  // das CC0-glTF (Foto-Texturen); die Geometrie hier ist die maßgenaue
  // Editor-Vorschau (gleiche Höhe/Fußabdruck) und wird von den Chunks
  // NICHT gezeichnet (kein Doppelbild). Kollision über footprint.
  'pbr-fass': {
    name: 'Fass (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.36, height: 0.95,
    build() {
      const p = new Parts();
      p.cyl(0.3, 0.3, 0.92, 'planks', 0x7d5c3a, 0, 0.47, 0, 14);
      p.cyl(0.345, 0.345, 0.44, 'planks', 0x8a6844, 0, 0.47, 0, 14);
      for (const y of [0.14, 0.47, 0.8])
        p.cyl(0.355, 0.355, 0.07, 'plain', 0x33302c, 0, y, 0, 14);
      p.cyl(0.29, 0.29, 0.05, 'planks', 0x96754e, 0, 0.94, 0, 14);
      return p.list;
    },
  },
  'pbr-kiste': {
    name: 'Holzkiste (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.42, height: 0.58,
    build() {
      const p = new Parts();
      p.box(0.58, 0.58, 0.58, 'planks', 0x9a7a52, 0, 0.29, 0);
      for (const y of [0.06, 0.52]) p.box(0.63, 0.1, 0.63, 'planks', HOLZ_DUNKEL, 0, y, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.1, 0.6, 0.1, 'planks', HOLZ_DUNKEL, sx * 0.27, 0.3, sz * 0.27);
      return p.list;
    },
  },
  'pbr-tisch': {
    name: 'Tisch (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.65, height: 0.82,
    build() {
      const p = new Parts();
      p.box(1.4, 0.07, 0.8, 'planks', 0x8a6844, 0, 0.79, 0);
      p.box(1.24, 0.1, 0.64, 'planks', HOLZ_DUNKEL, 0, 0.7, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.09, 0.76, 0.09, 'planks', HOLZ_DUNKEL, sx * 0.6, 0.38, sz * 0.3);
      return p.list;
    },
  },
  'pbr-felsen': {
    name: 'Felsen (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.85, height: 1.5,
    build() {
      const p = new Parts();
      felsBlock(p, 0.85, 'stone', 0xb8b2a4, 0, 0.68, 0, 1.05, 0.92, 0.95, 0.4, 17);
      stein(p, 0.42, 'stone', 0xa8a294, 0.72, 0.28, 0.42, 1, 0.72, 0.92, 1.1, 23);
      return p.list;
    },
  },
  'pbr-bank': {
    name: 'Bank (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.7, height: 0.85,
    build() {
      const p = new Parts();
      p.box(1.7, 0.08, 0.45, 'planks', 0x8a6844, 0, 0.46, 0);
      p.box(1.7, 0.4, 0.07, 'planks', 0x7d5c3a, 0, 0.72, -0.22);
      for (const sx of [-1, 1]) p.box(0.09, 0.46, 0.42, 'planks', HOLZ_DUNKEL, sx * 0.75, 0.23, 0);
      return p.list;
    },
  },
  'pbr-laterne': {
    name: 'Laterne (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.16, height: 0.45,
    build() {
      const p = new Parts();
      p.box(0.24, 0.05, 0.24, 'plain', 0x33302c, 0, 0.03, 0);
      p.box(0.18, 0.3, 0.18, 'plain', 0xd8a84e, 0, 0.22, 0);
      p.cyl(0.02, 0.17, 0.12, 'plain', 0x33302c, 0, 0.43, 0, 4);
      return p.list;
    },
  },
  'pbr-eimer': {
    name: 'Holzeimer (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.2, height: 0.35,
    build() {
      const p = new Parts();
      p.cyl(0.17, 0.14, 0.34, 'planks', 0x8a6844, 0, 0.17, 0, 12);
      p.cyl(0.175, 0.175, 0.04, 'plain', 0x33302c, 0, 0.28, 0, 12);
      return p.list;
    },
  },
  'pbr-feuerstelle': {
    name: 'Feuerstelle (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.75, height: 0.55,
    build() {
      const p = new Parts();
      p.cyl(0.72, 0.8, 0.4, 'stone', 0x8d877c, 0, 0.2, 0, 10);
      p.cyl(0.5, 0.5, 0.1, 'plain', 0x2c2620, 0, 0.42, 0, 10);
      return p.list;
    },
  },
  'pbr-farn': {
    name: 'Farn (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.3, height: 0.7,
    build() {
      const p = new Parts();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        p.box(0.08, 0.62, 0.3, 'plain', 0x3f5c33, Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2, { ry: a });
      }
      return p.list;
    },
  },
  // ---- PBR-Häuser/Bäume (Strang 2): echte CC0-Modelle statt prozedural.
  // Häuser KayKit Medieval Hexagon (CC0, Kay Lousberg), Bäume Poly Haven
  // (CC0, Fotogrammetrie, aggressiv dezimiert <15k Dreiecke, 512er
  // Texturen) – Quellen/Autoren in LIZENZEN.md. Geometrie hier ist die
  // maßgenaue Editor-Vorschau; im Spiel rendert pbr-modelle.ts das glTF.
  // Kollision: Haus-Fußabdruck als Box, Baum nur Stamm-Kreis.
  'pbr-haus-a': {
    name: 'Fachwerkhaus klein (PBR-Modell)', category: 'PBR-Modelle', footprint: 2.6, height: 5.6,
    build() {
      const p = new Parts();
      p.box(4.4, 0.5, 4.7, 'stone', 0x8d877c, 0, 0.25, 0);
      p.box(4.0, 2.6, 4.3, 'plaster', 0xd8cfc0, 0, 1.8, 0);
      p.prism(4.8, 2.2, 5.1, 'roof', 0x9a4438, 0, 3.1, 0);
      p.box(0.9, 1.9, 0.12, 'planks', 0x6b4a30, 0, 1.35, 2.18);
      p.box(0.7, 1.4, 0.7, 'stone', 0x7d766c, 1.2, 4.6, -0.8);
      p.colliders.push({ x: 0, z: 0, w: 4.4, d: 4.7 });
      return ende(p, 'pbr-haus-a');
    },
  },
  'pbr-haus-b': {
    name: 'Fachwerkhaus groß (PBR-Modell)', category: 'PBR-Modelle', footprint: 3.0, height: 7.2,
    build() {
      const p = new Parts();
      p.box(4.5, 0.6, 5.6, 'stone', 0x8d877c, 0, 0.3, 0);
      p.box(4.1, 3.9, 5.2, 'plaster', 0xd8cfc0, 0, 2.55, 0);
      p.prism(4.9, 2.5, 6.2, 'roof', 0x9a4438, 0, 4.5, 0);
      p.box(0.95, 2.0, 0.12, 'planks', 0x6b4a30, 0, 1.4, 2.63);
      p.box(0.75, 1.6, 0.75, 'stone', 0x7d766c, -1.1, 6.2, -1.2);
      p.colliders.push({ x: 0, z: 0, w: 4.5, d: 5.6 });
      return ende(p, 'pbr-haus-b');
    },
  },
  'pbr-haus-schmiede': {
    name: 'Schmiede mit Esse (PBR-Modell)', category: 'PBR-Modelle', footprint: 4.0, height: 6.2,
    build() {
      const p = new Parts();
      p.box(7.4, 0.5, 7.0, 'stone', 0x8d877c, 0, 0.25, 0);
      p.box(3.6, 2.7, 4.6, 'plaster', 0xd0c4b2, -1.9, 1.85, 0);
      p.prism(4.2, 1.9, 5.2, 'roof', 0x9a4438, -1.9, 3.2, 0);
      p.cyl(1.55, 1.85, 3.6, 'stone', 0x9a948a, 1.9, 2.3, 0, 12);
      p.cyl(0.62, 0.78, 1.6, 'stone', 0x7d766c, 1.9, 5.2, 0, 10);
      p.box(1.1, 1.5, 0.14, 'plain', 0x3a2c22, 1.9, 1.15, 1.78);
      p.colliders.push({ x: 0, z: 0, w: 7.4, d: 7.0 });
      return ende(p, 'pbr-haus-schmiede');
    },
  },
  // Blender-Fachwerkhaus (v1.10.0 Fotorealismus): in Blender modelliert,
  // 1024er PBR (Stein/Putz/Balken/Dachziegel), meshoptimizer-komprimiert.
  // Vorschau hier maßgenau (8,25 x 7,7 x 8,82 m), Spiel rendert glTF.
  'pbr-haus-blender': {
    name: 'Fachwerkhaus Blender (PBR, fotorealistisch)', category: 'PBR-Modelle', footprint: 4.4, height: 8.82,
    build() {
      const p = new Parts();
      p.box(8.25, 2.6, 7.7, 'stone', 0x8d877c, 0, 1.3, 0);
      p.box(7.9, 2.9, 7.3, 'plaster', 0xd8cfc0, 0, 4.05, 0);
      p.prism(8.6, 3.3, 8.1, 'roof', 0x8a4034, 0, 5.5, 0);
      p.box(1.1, 2.2, 0.14, 'planks', 0x5d4630, 0, 1.1, 3.88);
      p.box(0.8, 1.8, 0.8, 'brick', 0x8a5040, 2.2, 7.9, -1.2);
      p.colliders.push({ x: 0, z: 0, w: 8.25, d: 7.7 });
      return ende(p, 'pbr-haus-blender');
    },
  },
  'pbr-baum-tanne': {
    name: 'Jungtanne (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.35, height: 5.5,
    build() {
      const p = new Parts();
      p.cyl(0.09, 0.16, 1.6, 'planks', 0x5d4630, 0, 0.8, 0, 8);
      p.cone(1.9, 2.6, 'plain', 0x2e4c30, 0, 2.5, 0, 10);
      p.cone(1.45, 2.3, 'plain', 0x35573a, 0, 3.7, 0, 10);
      p.cone(0.95, 2.0, 'plain', 0x3d6242, 0, 4.8, 0, 9);
      return p.list;
    },
  },
  'pbr-baum-kiefer': {
    name: 'Jungkiefer (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.35, height: 6.0,
    build() {
      const p = new Parts();
      p.cyl(0.09, 0.17, 2.4, 'planks', 0x6b4f36, 0, 1.2, 0, 8);
      p.cone(1.8, 2.4, 'plain', 0x33543a, 0, 3.3, 0, 10);
      p.cone(1.3, 2.2, 'plain', 0x3a5f42, 0.15, 4.6, 0.1, 10);
      p.cone(0.8, 1.7, 'plain', 0x42684a, -0.1, 5.6, -0.05, 9);
      return p.list;
    },
  },
  'pbr-baum-laub': {
    name: 'Laubbaum knorrig (PBR, Foto-Textur)', category: 'PBR-Modelle', footprint: 0.55, height: 6.5,
    build() {
      const p = new TreeParts();
      p.wurzeln(0.5, 0x54402e);
      p.limb(0, -0.1, 0, 0.25, 2.6, 0.1, 0.42, 0.24, 'planks', 0x5d4630);
      p.limb(0.25, 2.4, 0.1, 1.7, 4.0, 0.6, 0.2, 0.09, 'planks', 0x5d4630);
      p.limb(0.2, 2.5, 0.05, -1.6, 4.2, -0.5, 0.19, 0.09, 'planks', 0x54402e);
      krone(p, 0.2, 5.1, 0, 2.3, 0x3a5c2e, 0x6d8a44, 31);
      return p.list;
    },
  },
};

/** PBR-Typen: Spiel rendert glTF statt Katalog-Geometrie (Chunks überspringen). */
export const PBR_TYPES = ['pbr-fass', 'pbr-kiste', 'pbr-tisch', 'pbr-felsen', 'pbr-bank', 'pbr-laterne', 'pbr-eimer', 'pbr-feuerstelle', 'pbr-farn', 'pbr-haus-a', 'pbr-haus-b', 'pbr-haus-schmiede',
  'pbr-baum-tanne', 'pbr-baum-kiefer', 'pbr-baum-laub', 'pbr-haus-blender'] as const;
export function istPbrTyp(type: string): boolean {
  return (PBR_TYPES as readonly string[]).includes(type);
}

export const CATALOG_TYPES = Object.keys(CATALOG);

// Geometrien werden einmal gebaut und wiederverwendet (Chunks klonen sie).
const geometryCache = new Map<string, CatalogPart[]>();

export function buildGeometry(type: string): CatalogPart[] {
  let parts = geometryCache.get(type);
  if (!parts) {
    const entry = CATALOG[type];
    if (!entry) throw new Error(`Unbekannter Katalog-Typ: ${type}`);
    parts = entry.build();
    geometryCache.set(type, parts);
  }
  return parts;
}

/**
 * Collider-Specs eines Typs (lokal) oder null, wenn der Typ nur seinen
 * footprint-Kreis hat. Baut die Geometrie einmalig (Cache), weil build()
 * die Specs als Nebenprodukt einsammelt (siehe ende()).
 */
export function collidersForType(type: string): ColliderSpec[] | null {
  const entry = CATALOG[type];
  if (!entry) return null;
  if (entry.colliders === undefined) buildGeometry(type);
  return entry.colliders && entry.colliders.length > 0 ? entry.colliders : null;
}

/** Alle betretbaren Typen (offene Tür + Innenraum). */
export const ENTERABLE_TYPES = CATALOG_TYPES.filter((t) => CATALOG[t].enterable);

/** Textur-Sets, die eine Menge von Katalog-Typen tatsächlich braucht. */
export function textureSetsForTypes(types: Iterable<string>): string[] {
  const needed = new Set<string>();
  for (const t of types) {
    if (!CATALOG[t]) continue;
    for (const part of buildGeometry(t)) {
      if ((TEXTURE_SETS as readonly string[]).includes(part.materialKey)) needed.add(part.materialKey);
    }
  }
  return [...needed];
}

/**
 * Weltbasierte UVs für Segment-Typen (verbindbar): Die Textur-Koordinate
 * kommt aus der Weltposition entlang der Segment-Achse statt aus dem
 * Objekt – das Stein-/Holz-Muster läuft über die Naht zweier Segmente
 * durch, statt an jedem Segment neu zu starten. Vertikale Flächen:
 * u = Position entlang der Achse, v = Höhe. Horizontale Flächen
 * (Wehrgang/Deck): u = Achse, v = Position quer dazu. Maßstab 2,4 m je
 * Textur-Kachel wie bei Parts.box().
 *
 * Variante A: Geometrie liegt schon in Weltkoordinaten (Chunks, nach
 * applyMatrix4). ry = Drehung des Objekts.
 */
export function weltUv(geo: THREE.BufferGeometry, ry: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!pos || !nor) return;
  let uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    geo.setAttribute('uv', uv);
  }
  const ax = Math.cos(ry), az = -Math.sin(ry);   // lokale +X-Achse in Welt
  const qx = Math.sin(ry), qz = Math.cos(ry);    // lokale +Z-Achse in Welt
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const u = (x * ax + z * az) / 1.7;
    const v = Math.abs(nor.getY(i)) > 0.5 ? (x * qx + z * qz) / 1.7 : y / 1.7;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/**
 * Variante B: Geometrie noch lokal (Editor, Mesh trägt Position/Drehung).
 * cx/cz/cy = Weltposition des Objekts, s = Skalierung. Ergebnis ist
 * dasselbe Muster wie im Spiel; beim Ziehen im Editor erst nach dem
 * Loslassen neu berechnet (refreshNode), das Muster „klebt“ kurz am
 * Objekt statt an der Welt – nur im Editor, nur während des Ziehens.
 */
export function weltUvLokal(geo: THREE.BufferGeometry,
  cx: number, cz: number, cy: number, ry: number, s: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!pos || !nor) return;
  let uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    geo.setAttribute('uv', uv);
  }
  const achseU = cx * Math.cos(ry) - cz * Math.sin(ry);
  const querV = cx * Math.sin(ry) + cz * Math.cos(ry);
  for (let i = 0; i < pos.count; i++) {
    const u = (achseU + pos.getX(i) * s) / 1.7;
    const v = Math.abs(nor.getY(i)) > 0.5
      ? (querV + pos.getZ(i) * s) / 1.7
      : (cy + pos.getY(i) * s) / 1.7;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

export function catalogStats(): { types: number; cachedGeometries: number; cachedTriangles: number } {
  let tris = 0, geos = 0;
  for (const parts of geometryCache.values()) {
    geos += parts.length;
    for (const p of parts) {
      const idx = p.geometry.index;
      tris += (idx ? idx.count : p.geometry.attributes.position.count) / 3;
    }
  }
  return { types: CATALOG_TYPES.length, cachedGeometries: geos, cachedTriangles: Math.round(tris) };
}
