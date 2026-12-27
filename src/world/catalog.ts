// Auralis Neu – Objekt-Katalog.
// Jeder Typ baut EINMAL eine prozedurale Geometrie aus Primitiven (Box/Zylinder/
// Kegel/Kugel/Prisma), aufgeteilt nach Material-Slot. Die Chunks klonen diese
// Teile, transformieren sie und mergen sie pro Zelle+Material zu einem Mesh.
// Farb-Tints stehen als Vertex-Colors in der Geometrie, damit ein Material
// (Textur-Set) viele Farbvarianten abdeckt, ohne neue Draw Calls zu kosten.
//
// Material-Keys: Name eines Textur-Sets (siehe TEXTURE_SETS) oder die
// Spezial-Materialien 'plain' (nur Vertex-Farbe) und 'emissive' (Fenster/Feuer).
// Frontseite jedes Gebäudes ist lokal +Z (Tür/Fenster dort), Boden ist y=0.

import * as THREE from 'three';

export const TEXTURE_SETS = [
  'grass', 'dirt', 'cobble', 'stone', 'brick', 'plaster', 'planks', 'roof',
  'sand', 'moss', 'thatch',
] as const;
export type TextureSet = (typeof TEXTURE_SETS)[number];

export interface CatalogPart {
  geometry: THREE.BufferGeometry;
  materialKey: string;
}

export interface CatalogEntry {
  /** Deutscher Anzeigename (Editor/UI). */
  name: string;
  category: 'Gebäude' | 'Natur' | 'Deko' | 'Befestigung' | 'Hafen' | 'Ruinen';
  /** Kollisionsradius in Metern (0 = keine Kollision, z. B. Tor-Durchgang). */
  footprint: number;
  /** Ungefähre Gesamthöhe in Metern. */
  height: number;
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

interface PartOpts { ry?: number; rx?: number; rz?: number }

class Parts {
  list: CatalogPart[] = [];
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
    this.list.push({ geometry: tint(geo, hex), materialKey });
    return this;
  }
  box(w: number, h: number, d: number, mat: string, hex: number,
      x = 0, y = 0, z = 0, o: PartOpts = {}): this {
    const g = scaleUv(new THREE.BoxGeometry(w, h, d), Math.max(w, d) / 2.4, h / 2.4);
    return this.add(g, mat, hex, x, y, z, o);
  }
  cyl(rt: number, rb: number, h: number, mat: string, hex: number,
      x = 0, y = 0, z = 0, seg = 12, o: PartOpts = {}): this {
    const g = scaleUv(new THREE.CylinderGeometry(rt, rb, h, seg), (2 * Math.PI * rb) / 2.4, h / 2.4);
    return this.add(g, mat, hex, x, y, z, o);
  }
  cone(r: number, h: number, mat: string, hex: number,
       x = 0, y = 0, z = 0, seg = 12, o: PartOpts = {}): this {
    const g = scaleUv(new THREE.ConeGeometry(r, h, seg), (2 * Math.PI * r) / 2.4, h / 2.4);
    return this.add(g, mat, hex, x, y, z, o);
  }
  sph(r: number, mat: string, hex: number, x = 0, y = 0, z = 0,
      sx = 1, sy = 1, sz = 1): this {
    const g = new THREE.SphereGeometry(r, 10, 8);
    g.scale(sx, sy, sz);
    return this.add(g, mat, hex, x, y, z);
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
      uvArr[i * 2] = (tris[i][0] + tris[i][2]) / 2.4;
      uvArr[i * 2 + 1] = (tris[i][1] + Math.abs(tris[i][0])) / 2.4;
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
  const g = new THREE.IcosahedronGeometry(r, 1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = hash3(v.x / r, v.y / r, v.z / r, seed);
    const f = 0.82 + n * 0.42;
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
    const fleck = 0.86 + hash3(pos.getX(i), pos.getY(i), pos.getZ(i), seed + 7) * 0.28;
    c.copy(cd).lerp(ch, t).multiplyScalar(fleck);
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
    this.list.push({ geometry: g, materialKey: 'plain' });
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

const HOLZ_DUNKEL = 0x6b4a2f;
const HOLZ = 0x9a7148;

function fenster(p: Parts, x: number, y: number, z: number, ry = 0, w = 0.7, h = 0.95): void {
  p.box(w + 0.16, h + 0.16, 0.1, 'planks', HOLZ_DUNKEL, x, y, z, { ry });
  const dx = Math.sin(ry) * 0.04, dz = Math.cos(ry) * 0.04;
  p.box(w, h, 0.1, 'emissive', 0xffc978, x + dx, y, z + dz, { ry });
  p.box(0.07, h, 0.12, 'planks', HOLZ_DUNKEL, x + dx, y, z + dz, { ry });
}

function tuer(p: Parts, x: number, z: number, ry = 0, w = 1.1, h = 2.15): void {
  const dx = Math.sin(ry), dz = Math.cos(ry);
  p.box(w + 0.24, h + 0.18, 0.14, 'stone', 0x9a958c, x, h / 2, z, { ry });
  p.box(w, h, 0.16, 'planks', 0x5d3f27, x + dx * 0.03, h / 2, z + dz * 0.03, { ry });
  p.box(w * 0.8, 0.12, 0.2, 'plain', 0x2e2a26, x + dx * 0.05, h * 0.72, z + dz * 0.05, { ry });
  p.sph(0.06, 'plain', 0xc9a227, x + dx * 0.12 + Math.cos(ry) * w * 0.32, h * 0.5,
        z + dz * 0.12 - Math.sin(ry) * w * 0.32);
}

function fachwerkBalken(p: Parts, w: number, h: number, d: number): void {
  const hw = w / 2, hd = d / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    p.box(0.24, h, 0.24, 'planks', HOLZ_DUNKEL, sx * hw, h / 2, sz * hd);
  for (const y of [0.18, h - 0.18]) {
    p.box(w + 0.1, 0.24, 0.14, 'planks', HOLZ_DUNKEL, 0, y, hd + 0.02);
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

// ---------- Katalog ----------

export const CATALOG: Record<string, CatalogEntry> = {
  haus: {
    name: 'Fachwerkhaus', category: 'Gebäude', footprint: 4.1, height: 6.4,
    build() {
      const p = new Parts();
      p.box(7.4, 0.5, 6.4, 'stone', 0x8f8a82, 0, 0.25, 0);              // Sockel
      p.box(7, 3.1, 6, 'plaster', 0xf2e6cf, 0, 2.05, 0);                // Wände
      fachwerkBalken(p, 7, 3.1, 6);
      p.prism(8.2, 2.6, 7.2, 'roof', 0xb5563c, 0, 3.6, 0);              // Dach
      p.box(0.3, 0.24, 7.3, 'planks', HOLZ_DUNKEL, 0, 6.24, 0);         // Firstbalken
      tuer(p, -1.6, 3.02);
      fenster(p, 1.7, 2.2, 3.02); fenster(p, 0.1, 2.2, 3.02);
      fenster(p, -1.8, 2.2, -3.02, Math.PI); fenster(p, 1.8, 2.2, -3.02, Math.PI);
      fenster(p, 3.52, 2.2, 0, Math.PI / 2); fenster(p, -3.52, 2.2, 0, -Math.PI / 2);
      fenster(p, 0, 4.6, 3.62, 0, 0.55, 0.7);                           // Giebelfenster
      schornstein(p, 2.2, 5.6, -1.2);
      p.box(1.6, 0.18, 0.9, 'stone', 0xa39d94, -1.6, 0.09, 3.7);        // Stufe
      return p.list;
    },
  },
  haus2: {
    name: 'Stadthaus (zweistöckig)', category: 'Gebäude', footprint: 4.6, height: 9.2,
    build() {
      const p = new Parts();
      p.box(8.4, 0.5, 7.4, 'stone', 0x87827a, 0, 0.25, 0);
      p.box(8, 3.2, 7, 'brick', 0xc4a08a, 0, 2.1, 0);                   // EG Backstein
      p.box(8.3, 0.28, 7.3, 'planks', HOLZ_DUNKEL, 0, 3.82, 0);         // Gesims
      p.box(7.8, 2.9, 6.8, 'plaster', 0xe9dcc0, 0, 5.4, 0);             // OG Putz
      fachwerkBalken(p, 7.8, 2.9, 6.8);
      p.prism(9.2, 3.1, 8.2, 'roof', 0x5d6e7e, 0, 6.85, 0);             // Schieferdach
      p.box(0.3, 0.24, 8.3, 'planks', HOLZ_DUNKEL, 0, 9.98, 0);
      tuer(p, 0, 3.52, 0, 1.3, 2.4);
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
      return p.list;
    },
  },
  kirche: {
    name: 'Kirche', category: 'Gebäude', footprint: 6.2, height: 17,
    build() {
      const p = new Parts();
      p.box(9.4, 0.6, 15.4, 'stone', 0x7e7a72, 0, 0.3, 0);
      p.box(9, 6.5, 15, 'stone', 0xb5aea2, 0, 3.85, 0);                 // Schiff
      p.prism(10.2, 3.6, 16.2, 'roof', 0x4e5a68, 0, 7.1, 0);
      // Turm vorn (+Z)
      p.box(4.6, 12, 4.6, 'stone', 0xa8a195, 0, 6, 8.6);
      p.box(5.2, 0.5, 5.2, 'stone', 0x8f8a82, 0, 12.2, 8.6);
      p.cone(3.6, 5.2, 'roof', 0x44586e, 0, 15.05, 8.6, 4, { ry: Math.PI / 4 });
      p.sph(0.32, 'plain', 0xc9a227, 0, 17.9, 8.6);
      p.box(0.12, 1.1, 0.12, 'plain', 0xc9a227, 0, 18.5, 8.6);          // Kreuz
      p.box(0.7, 0.12, 0.12, 'plain', 0xc9a227, 0, 18.62, 8.6);
      fenster(p, 0, 9.6, 10.92, 0, 1.1, 2.2);                           // Turmfenster
      p.cyl(0.95, 0.95, 0.14, 'plain', 0xe8e2d2, 0, 11.1, 10.95, 20, { rx: Math.PI / 2 }); // Uhr
      p.box(0.09, 0.75, 0.06, 'plain', 0x22201e, 0, 11.32, 11.05);
      p.box(0.6, 0.09, 0.06, 'plain', 0x22201e, 0.24, 11.1, 11.05);
      tuer(p, 0, 10.92, 0, 1.7, 3.1);                                   // Portal
      for (const z of [-5, -1.7, 1.7, 5]) {                             // hohe Fenster
        fenster(p, 4.52, 4.1, z, Math.PI / 2, 0.95, 2.9);
        fenster(p, -4.52, 4.1, z, -Math.PI / 2, 0.95, 2.9);
      }
      fenster(p, 0, 4.4, -7.52, Math.PI, 1.4, 3.4);                     // Chorfenster
      for (const sx of [-1, 1]) for (const z of [-6.8, 6.8])            // Strebepfeiler
        p.box(0.9, 4.6, 0.9, 'stone', 0x99938a, sx * 4.8, 2.3, z);
      return p.list;
    },
  },
  turm: {
    name: 'Wachturm', category: 'Befestigung', footprint: 2.7, height: 13.5,
    build() {
      const p = new Parts();
      p.cyl(2.5, 2.9, 9.5, 'stone', 0xa39d92, 0, 4.75, 0, 14);
      p.cyl(3.1, 2.7, 1.1, 'stone', 0x8f8a82, 0, 10.05, 0, 14);         // Kranz
      for (let i = 0; i < 10; i++) {                                    // Zinnen
        const a = (i / 10) * Math.PI * 2;
        p.box(0.85, 0.85, 0.4, 'stone', 0x99938a, Math.sin(a) * 2.95, 11.0, Math.cos(a) * 2.95, { ry: a });
      }
      p.cone(3.3, 3.4, 'roof', 0x9c4a34, 0, 12.9, 0, 14);
      p.sph(0.22, 'plain', 0xc9a227, 0, 14.75, 0);
      p.box(0.08, 1.5, 0.08, 'planks', HOLZ_DUNKEL, 0, 15.3, 0);        // Fahnenmast
      p.box(1.15, 0.62, 0.05, 'plain', 0x8e2f35, 0.6, 15.75, 0);        // Fahne
      tuer(p, 0, 2.78, 0, 1.1, 2.2);
      fenster(p, 0, 6.4, 2.56, 0, 0.55, 1.0);
      fenster(p, 2.56, 7.8, 0, Math.PI / 2, 0.55, 1.0);
      fenster(p, -2.56, 5.2, 0, -Math.PI / 2, 0.55, 1.0);
      return p.list;
    },
  },
  mauer: {
    name: 'Stadtmauer (Segment)', category: 'Befestigung', footprint: 2.4, height: 5.2,
    build() {
      const p = new Parts();
      p.box(8, 4.4, 1.7, 'stone', 0xa8a195, 0, 2.2, 0);
      p.box(8.2, 0.35, 2.3, 'stone', 0x8f8a82, 0, 4.55, 0);             // Wehrgang
      p.box(8.2, 0.14, 1.9, 'planks', HOLZ, 0, 4.78, 0);
      for (let i = 0; i < 6; i++)                                       // Zinnen vorn
        p.box(0.8, 0.75, 0.38, 'stone', 0x99938a, -3.35 + i * 1.34, 5.2, 0.92);
      p.box(8.2, 0.55, 0.3, 'stone', 0x99938a, 0, 5.1, -0.95);          // Rückbrüstung
      return p.list;
    },
  },
  tor: {
    name: 'Stadttor', category: 'Befestigung', footprint: 0, height: 8.6,
    build() {
      const p = new Parts();
      for (const sx of [-1, 1]) {
        p.box(2.4, 7.6, 2.6, 'stone', 0xa39d92, sx * 3.4, 3.8, 0);      // Pfeiler
        p.box(2.9, 0.5, 3.1, 'stone', 0x8f8a82, sx * 3.4, 7.85, 0);
        p.cone(2.2, 2.2, 'roof', 0x9c4a34, sx * 3.4, 9.2, 0, 4, { ry: Math.PI / 4 });
        fenster(p, sx * 3.4, 5.6, 1.32, 0, 0.5, 0.9);
        // Offene Torflügel nach innen geklappt
        p.box(2.1, 3.6, 0.16, 'planks', 0x5d3f27, sx * 2.15, 1.8, -1.5, { ry: sx * 1.15 });
        p.box(2.1, 0.3, 0.2, 'plain', 0x2e2a26, sx * 2.15, 2.9, -1.5, { ry: sx * 1.15 });
      }
      p.box(9.4, 1.9, 2.7, 'stone', 0xa8a195, 0, 6.9, 0);               // Torbogen-Balken
      p.prism(10.4, 1.7, 3.6, 'roof', 0x9c4a34, 0, 7.85, 0, { ry: Math.PI / 2 });
      p.box(1.5, 1.1, 0.14, 'plain', 0x8e2f35, 0, 6.9, 1.42);           // Wappenschild
      p.box(1.1, 0.75, 0.16, 'plain', 0xc9a227, 0, 6.9, 1.43);
      for (let i = 0; i < 7; i++)                                       // Fallgitter-Zähne oben
        p.box(0.12, 0.85, 0.12, 'plain', 0x2e2a26, -1.8 + i * 0.6, 5.55, 0.9);
      return p.list;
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
      krone(p, 0.25, 5.6, 0.05, 2.05, 0x2f5226, 0x6d9a44, 11);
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
      p.laub(2.3, 0x24402c, 0x4a7a4a, 21, 0.55, 7.6, 0.2, 1.15, 0.42, 1.05);
      p.laub(1.55, 0x24402c, 0x527f4e, 34, 2.15, 6.9, 0.85, 1.1, 0.45, 1);
      p.laub(1.45, 0x203a28, 0x47734a, 47, -1.75, 7.3, -0.6, 1.1, 0.45, 1);
      p.laub(1.3, 0x24402c, 0x4a7a4a, 59, 0.75, 8.15, -1.25, 1.05, 0.45, 1);
      p.laub(1.15, 0x2a4a30, 0x5c8a52, 71, 0.45, 8.6, 0.35, 1, 0.5, 0.95);
      return p.list;
    },
  },
  fels: {
    name: 'Felsbrocken', category: 'Natur', footprint: 1.5, height: 2.2,
    build() {
      const p = new Parts();
      const g = new THREE.IcosahedronGeometry(1.55, 0);
      g.scale(1.15, 0.78, 0.95);
      p.add(scaleUv(g, 1.6, 1.6), 'stone', 0x8d8a84, 0, 0.95, 0, { ry: 0.6 });
      const g2 = new THREE.IcosahedronGeometry(0.85, 0);
      g2.scale(1, 0.75, 1.1);
      p.add(scaleUv(g2, 1, 1), 'stone', 0x9b978f, 1.35, 0.45, 0.55, { ry: 2.1 });
      const g3 = new THREE.IcosahedronGeometry(0.55, 0);
      p.add(g3, 'stone', 0x7f7c76, -1.25, 0.3, 0.8, { ry: 1.2 });
      return p.list;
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
      p.cyl(1.78, 1.78, 0.1, 'plain', 0x2e6f8e, 0, 0.98, 0, 14);        // Wasser (über dem Rand sichtbar)
      p.cyl(2.14, 2.05, 0.2, 'stone', 0x8f8a82, 0, 0.92, 0, 14);        // Rand
      for (const sx of [-1, 1]) p.box(0.22, 2.5, 0.22, 'planks', HOLZ_DUNKEL, sx * 1.55, 1.9, 0);
      p.cyl(0.11, 0.11, 3.3, 'planks', HOLZ, 0, 2.95, 0, 8, { rz: Math.PI / 2 }); // Welle
      p.prism(4.3, 1.15, 2.7, 'roof', 0x9c4a34, 0, 3.25, 0, { ry: Math.PI / 2 });
      p.box(0.05, 0.85, 0.05, 'plain', 0x3a342c, 0, 2.5, 0);            // Seil
      p.cyl(0.26, 0.2, 0.42, 'planks', HOLZ, 0, 1.95, 0, 10);           // Eimer
      return p.list;
    },
  },
  kiste: {
    name: 'Holzkiste', category: 'Deko', footprint: 0.72, height: 1.05,
    build() {
      const p = new Parts();
      p.box(1.05, 1.05, 1.05, 'planks', 0xb08c5e, 0, 0.53, 0);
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
    build() {
      const p = new Parts();
      for (let i = 0; i < 5; i++) {
        const x = -2 + i;
        p.box(0.16, 1.25, 0.16, 'planks', HOLZ_DUNKEL, x, 0.62, 0);
        p.cone(0.15, 0.24, 'planks', HOLZ_DUNKEL, x, 1.36, 0, 4, { ry: Math.PI / 4 });
      }
      p.box(4.2, 0.16, 0.09, 'planks', HOLZ, 0, 0.98, 0.1);
      p.box(4.2, 0.16, 0.09, 'planks', HOLZ, 0, 0.48, 0.1);
      return p.list;
    },
  },
  marktstand: {
    name: 'Marktstand', category: 'Deko', footprint: 2.1, height: 3.1,
    build() {
      const p = new Parts();
      p.box(3.6, 1.05, 1.5, 'planks', HOLZ, 0, 0.53, 0.35);             // Theke
      p.box(3.8, 0.12, 1.7, 'planks', 0xb08c5e, 0, 1.12, 0.35);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.16, 2.9, 0.16, 'planks', HOLZ_DUNKEL, sx * 1.85, 1.45, sz * 1.05);
      // Gestreifte Markise (rot/weiß), leicht geneigt
      for (let i = 0; i < 6; i++)
        p.box(0.72, 0.07, 2.9, 'plain', i % 2 ? 0xf0e7d6 : 0xa63a3a,
              -1.8 + i * 0.72, 3.05, 0, { rx: 0.18 });
      p.box(4.3, 0.34, 0.06, 'plain', 0xa63a3a, 0, 2.72, 1.42);         // Volant
      // Waren: Kisten + bunte Kugeln (Obst)
      p.box(0.8, 0.4, 0.8, 'planks', 0xb08c5e, -1.2, 1.38, 0.35);
      p.box(0.8, 0.4, 0.8, 'planks', 0xb08c5e, 0.1, 1.38, 0.35);
      p.box(0.8, 0.4, 0.8, 'planks', 0xb08c5e, 1.35, 1.38, 0.35);
      const obst = [0xd64541, 0xe8a33d, 0x7fae4c];
      for (let k = 0; k < 3; k++)
        for (let i = 0; i < 5; i++)
          p.sph(0.14, 'plain', obst[k], -1.45 + k * 1.28 + (i % 3) * 0.26,
                1.68 + Math.floor(i / 3) * 0.2, 0.2 + (i % 2) * 0.3);
      p.cyl(0.34, 0.28, 0.7, 'planks', 0x8a6844, -2.25, 0.35, 0.9, 10); // Fass daneben
      return p.list;
    },
  },
  schmiede: {
    name: 'Schmiede', category: 'Gebäude', footprint: 2.8, height: 4.6,
    build() {
      const p = new Parts();
      p.box(5.6, 0.35, 4.6, 'cobble', 0x9b978f, 0, 0.18, 0);           // Bodenplatte
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.26, 3.1, 0.26, 'planks', HOLZ_DUNKEL, sx * 2.55, 1.9, sz * 2.0);
      p.prism(6.4, 1.7, 5.4, 'roof', 0x6e4a3a, 0, 3.45, 0);
      p.box(2.0, 1.5, 1.5, 'stone', 0x8d8880, -1.5, 1.1, -1.1);         // Esse
      p.box(1.1, 0.85, 0.3, 'plain', 0x241d18, -1.5, 0.95, -0.32);      // Feuerloch
      p.box(0.85, 0.55, 0.2, 'emissive', 0xff8c3a, -1.5, 0.85, -0.28);  // Glut
      p.box(0.7, 2.4, 0.7, 'brick', 0xa87f6d, -1.5, 3.6, -1.1);         // Schornstein
      p.box(0.9, 0.2, 0.9, 'stone', 0x8f8a82, -1.5, 4.85, -1.1);
      // Amboss auf Baumstumpf
      p.cyl(0.42, 0.48, 0.65, 'planks', 0x6e4f33, 0.6, 0.68, 0.3, 10);
      p.box(1.15, 0.34, 0.42, 'plain', 0x3c4046, 0.6, 1.18, 0.3);
      p.cone(0.2, 0.65, 'plain', 0x3c4046, 1.42, 1.18, 0.3, 8, { rz: -Math.PI / 2 });
      // Werkbank + Fässer + Waffengestell
      p.box(2.4, 0.16, 0.9, 'planks', HOLZ, 1.6, 1.05, -1.6);
      p.box(2.2, 0.85, 0.7, 'planks', 0x7d5c3d, 1.6, 0.55, -1.6);
      p.cyl(0.42, 0.42, 1.0, 'planks', 0x8a6844, 2.5, 0.85, 1.2, 12);   // Wasserfass
      p.cyl(0.38, 0.38, 0.08, 'plain', 0x2e5f73, 2.5, 1.36, 1.2, 12);
      for (let i = 0; i < 3; i++)                                       // Schwerter im Gestell
        p.box(0.07, 1.25, 0.16, 'plain', 0xb9c2cc, -2.5 + i * 0.35, 1.0, 1.75, { rz: 0.16 });
      p.box(1.3, 0.12, 0.3, 'planks', HOLZ_DUNKEL, -2.15, 0.45, 1.8);
      return p.list;
    },
  },  // ---------- Stufe 2: Wald, Hafen, Ruinen (bestehende Typen unverändert) ----------
  'haus-klein': {
    name: 'Hütte', category: 'Gebäude', footprint: 2.9, height: 5.2,
    build() {
      const p = new Parts();
      p.box(5.2, 0.4, 4.4, 'stone', 0x8f8a82, 0, 0.2, 0);
      p.box(4.8, 2.5, 4.0, 'planks', 0xa87f57, 0, 1.65, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        p.box(0.24, 2.6, 0.24, 'planks', HOLZ_DUNKEL, sx * 2.4, 1.65, sz * 2.0);
      p.prism(5.9, 1.8, 5.0, 'thatch', 0xc9a95e, 0, 2.9, 0);            // Strohdach
      p.box(0.26, 0.2, 5.1, 'thatch', 0xa9873f, 0, 4.72, 0);
      tuer(p, -1.1, 2.02, 0, 0.95, 1.95);
      fenster(p, 1.25, 1.85, 2.02, 0, 0.6, 0.75);
      fenster(p, 2.42, 1.85, 0, Math.PI / 2, 0.6, 0.75);
      fenster(p, -1.2, 1.85, -2.02, Math.PI, 0.6, 0.75);
      schornstein(p, 1.5, 4.15, -0.9);
      p.box(1.7, 0.16, 0.85, 'planks', HOLZ, -1.1, 0.08, 2.55);        // Stufe
      p.cyl(0.34, 0.3, 0.75, 'planks', 0x8a6844, 2.05, 0.38, 2.3, 10);  // Eimer
      return p.list;
    },
  },
  scheune: {
    name: 'Scheune', category: 'Gebäude', footprint: 4.9, height: 7.4,
    build() {
      const p = new Parts();
      p.box(9.2, 0.45, 7.2, 'stone', 0x87827a, 0, 0.22, 0);
      p.box(8.8, 3.8, 6.8, 'planks', 0x9c5a41, 0, 2.35, 0);
      for (let i = -3; i <= 3; i++)                                     // Ständer
        p.box(0.26, 3.9, 0.18, 'planks', HOLZ_DUNKEL, i * 1.35, 2.35, 3.45);
      p.prism(10.1, 3.0, 8.0, 'thatch', 0xbd9a52, 0, 4.25, 0);
      p.box(0.3, 0.24, 8.1, 'thatch', 0x9c7c3c, 0, 7.28, 0);
      for (const sx of [-1, 1]) {                                       // Scheunentor
        p.box(1.85, 3.1, 0.16, 'planks', 0x6e4530, sx * 0.95, 1.95, 3.48);
        p.box(2.35, 0.24, 0.2, 'planks', HOLZ_DUNKEL, sx * 0.95, 1.95, 3.56, { rz: sx * 0.85 });
        p.box(2.35, 0.24, 0.2, 'planks', HOLZ_DUNKEL, sx * 0.95, 1.95, 3.56, { rz: -sx * 0.85 });
      }
      fenster(p, 0, 5.15, 4.02, 0, 0.75, 0.9);                          // Heuboden-Luke
      fenster(p, 4.42, 2.7, -1.4, Math.PI / 2, 0.65, 0.85);
      fenster(p, -4.42, 2.7, 1.4, -Math.PI / 2, 0.65, 0.85);
      p.box(3.2, 0.18, 1.4, 'stone', 0xa39d94, 0, 0.09, 4.2);           // Rampe/Platte
      return p.list;
    },
  },
  windmuehle: {
    name: 'Windmühle', category: 'Gebäude', footprint: 3.1, height: 15,
    build() {
      const p = new Parts();
      p.cyl(2.15, 2.95, 8.6, 'plaster', 0xe6d9bd, 0, 4.3, 0, 14);       // konischer Turm
      p.cyl(3.05, 3.2, 0.7, 'stone', 0x8f8a82, 0, 0.35, 0, 14);
      p.cyl(2.5, 2.3, 0.45, 'planks', HOLZ_DUNKEL, 0, 8.75, 0, 14);     // Galerie
      p.cone(2.85, 3.3, 'thatch', 0xb28c46, 0, 10.6, 0, 14);            // Strohkegel
      p.sph(0.24, 'plain', 0xc9a227, 0, 12.45, 0);
      tuer(p, 0, 2.86, 0, 1.05, 2.1);
      fenster(p, 0, 4.6, 2.48, 0, 0.55, 0.8);
      fenster(p, 2.32, 6.6, 0.9, Math.PI / 2.6, 0.55, 0.8);
      fenster(p, -2.5, 3.2, -0.6, -Math.PI / 1.8, 0.55, 0.8);
      // Flügelkreuz vorn (+Z), Achse bei y=10.2
      p.cyl(0.34, 0.34, 1.1, 'planks', HOLZ_DUNKEL, 0, 10.2, 2.35, 10, { rx: Math.PI / 2 });
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + i * Math.PI / 2;
        const dx = Math.cos(a), dy = Math.sin(a);
        p.box(0.18, 5.6, 0.14, 'planks', HOLZ_DUNKEL, dx * 2.7, 10.2 + dy * 2.7, 2.85, { rz: a - Math.PI / 2 });
        p.box(1.25, 4.3, 0.07, 'plain', 0xeee3c8, dx * 3.35 - dy * 0.62, 10.2 + dy * 3.35 + dx * 0.62, 2.8, { rz: a - Math.PI / 2 });
        for (let k = 0; k < 4; k++)
          p.box(1.3, 0.1, 0.1, 'planks', HOLZ, dx * (1.8 + k * 1.05) - dy * 0.62, 10.2 + dy * (1.8 + k * 1.05) + dx * 0.62, 2.86, { rz: a - Math.PI / 2 });
      }
      p.box(0.14, 3.4, 0.14, 'planks', HOLZ_DUNKEL, 0, 7.6, -3.1, { rx: 0.5 }); // Sterz-Balken
      return p.list;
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
      p.prism(2.9, 0.85, 1.9, 'thatch', 0xc2a057, 0, 2.55, 0, { ry: Math.PI / 2 });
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
      krone(p, 0.35, 8.0, 0.1, 3.0, 0x2c4d24, 0x679544, 101);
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
      p.laub(1.7, 0x4a7038, 0x93bc62, 201, 0.3, 7.3, 0.1, 0.92, 1.12, 0.9);
      p.laub(1.15, 0x527a3e, 0x9cc46a, 214, 1.45, 6.6, 0.6, 0.9, 1.05, 0.9);
      p.laub(1.05, 0x446a34, 0x8ab45c, 227, -1.15, 6.9, -0.45, 0.9, 1.05, 0.9);
      p.laub(0.95, 0x527a3e, 0xa4ca72, 239, 0.35, 8.6, -0.15, 0.85, 1, 0.85);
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
        p.laub(r, 0x1e3d2a, 0x3f6e46, 301 + i * 17, dx, y, dz, 1.12, 0.34, 1.05);
        p.laub(r * 0.62, 0x22452e, 0x47784c, 401 + i * 19,
          dx + r * 0.55, y - 0.22, dz + r * 0.3, 1.05, 0.36, 1);
        p.laub(r * 0.55, 0x1c3826, 0x3a6540, 501 + i * 23,
          dx - r * 0.6, y - 0.18, dz - r * 0.28, 1.05, 0.36, 1);
      });
      p.laub(0.5, 0x2a5236, 0x528454, 601, 0.12, 10.15, 0.06, 0.8, 1.15, 0.8);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.13;
        p.sph(0.12, 'plain', 0x6e4f33, Math.sin(a) * 1.5, 2.9 + (i % 3) * 1.1, Math.cos(a) * 1.5, 0.8, 1.5, 0.8);
      }
      return p.list;
    },
  },
  busch: {
    name: 'Busch', category: 'Natur', footprint: 0.75, height: 1.8,
    build() {
      const p = new TreeParts();
      p.laub(0.95, 0x2c4d26, 0x5f8c42, 701, 0, 0.82, 0, 1.18, 0.78, 1.08);
      p.laub(0.66, 0x33572b, 0x6b9a4a, 714, 0.78, 0.62, 0.38, 1.05, 0.8, 1);
      p.laub(0.6, 0x27451f, 0x57823c, 727, -0.74, 0.68, -0.32, 1.05, 0.8, 1);
      p.laub(0.52, 0x3a6130, 0x77a652, 739, 0.12, 1.28, -0.28, 1, 0.8, 0.95);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.83;
        p.sph(0.07, 'plain', 0xa83a48, Math.sin(a) * 0.98, 0.78 + (i % 3) * 0.3, Math.cos(a) * 0.92);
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
      p.sph(0.95, 'plain', 0x4d7c3a, 0, 0.42, 0, 1.25, 0.45, 1.25);     // Grünpolster
      const farben = [0xd6456a, 0xe8b13d, 0xe8e2f2, 0xb45fd6, 0xd64541];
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
      p.cyl(0.85, 1.0, 0.16, 'moss', 0x7d9455, 0, 0.08, 0, 12);         // Moospolster
      const stellen: [number, number, number][] = [[0, 0, 1], [0.55, 0.3, 0.72], [-0.5, 0.35, 0.6], [0.25, -0.5, 0.5], [-0.35, -0.4, 0.42]];
      for (const [x, z, s] of stellen) {
        p.cyl(0.11 * s, 0.15 * s, 0.5 * s, 'plain', 0xe6dcc4, x, 0.32 * s, z, 8);
        p.sph(0.34 * s, 'plain', 0xb03a30, x, 0.62 * s, z, 1, 0.55, 1); // Kappe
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
      p.cyl(0.38, 0.38, 0.08, 'planks', 0xb08c5e, 0, 0.89, 0, 11);      // Jahresring
      p.cyl(0.18, 0.18, 0.09, 'planks', 0xc9a877, 0, 0.9, 0, 11);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + 0.5;
        p.box(1.05, 0.3, 0.38, 'planks', 0x6e5138, Math.sin(a) * 0.72, 0.15, Math.cos(a) * 0.72, { ry: a, rz: 0.15 });
      }
      p.sph(0.42, 'moss', 0x6d8a4a, 0.5, 0.42, 0.42, 0.7, 0.85, 0.7);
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
      p.sph(0.75, 'plain', 0x517f3f, -2.2, 3.9, 0.3, 1.25, 0.55, 0.8);  // Bewuchs oben
      p.sph(0.55, 'plain', 0x446e35, 2.9, 2.45, -0.25, 1.1, 0.5, 0.75);
      return p.list;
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
      p.sph(0.5, 'plain', 0x517f3f, -0.55, 0.35, -0.55, 1.2, 0.6, 1);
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
      p.sph(0.65, 'plain', 0x517f3f, 2.35, 4.25, 0.25, 1.15, 0.5, 0.8);
      return p.list;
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
      p.sph(0.55, 'plain', 0x446e35, 0, 0.2, 0.42, 1.35, 0.42, 0.8);   // Grabhügel-Grün
      p.sph(0.09, 'plain', 0xe8e2f2, -0.3, 0.38, 0.5);
      p.sph(0.08, 'plain', 0xd6456a, 0.28, 0.36, 0.55);
      return p.list;
    },
  },
  steg: {
    name: 'Hafensteg', category: 'Hafen', footprint: 0, height: 3,
    build() {
      const p = new Parts();
      // Fußabdruck 0: Deck ist begehbar (Längsachse Z, Front +Z = Wasserende).
      p.box(2.5, 0.22, 9.0, 'planks', 0x9a7148, 0, 1.12, 0);            // Deck
      for (let i = 0; i < 7; i++)
        p.box(2.56, 0.07, 0.5, 'planks', HOLZ_DUNKEL, 0, 1.25, -3.9 + i * 1.3);
      for (const sx of [-1, 1]) for (const z of [-4.1, -1.4, 1.4, 4.1])
        p.cyl(0.17, 0.2, 2.3, 'planks', 0x5d4430, sx * 1.12, 0.05, z, 8); // Pfähle ins Wasser
      for (const sx of [-1, 1]) {                                       // Poller
        p.cyl(0.15, 0.18, 0.55, 'plain', 0x2b2e33, sx * 1.0, 1.5, 3.9, 8);
        p.cyl(0.15, 0.18, 0.55, 'plain', 0x2b2e33, sx * 1.0, 1.5, -3.9, 8);
      }
      p.cyl(0.3, 0.26, 0.7, 'planks', 0x8a6844, -0.75, 1.58, -2.6, 10); // Fass auf dem Steg
      p.box(0.8, 0.55, 0.8, 'planks', 0xb08c5e, 0.7, 1.5, 1.9);         // Kiste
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
      p.box(0.06, 2.9, 2.5, 'plain', 0xeee3c8, 0.1, 3.65, -0.75, { rx: 0.06 }); // Segel (gesetzt, leicht gebläht angedeutet)
      p.box(0.07, 0.5, 2.5, 'plain', 0xa63a3a, 0.1, 2.42, -0.75);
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
      p.box(1.15, 1.15, 1.15, 'planks', 0xb08c5e, 0, 3.75, 4.55, { ry: 0.25 }); // hängende Kiste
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
    build() {
      const p = new Parts();
      p.cyl(2.7, 3.15, 1.1, 'moss', 0x8d9682, 0, 0.55, 0, 14);         // Felssockel
      p.cyl(1.72, 2.25, 3.6, 'plaster', 0xf0ead8, 0, 2.9, 0, 14);       // Bänder weiß/rot
      p.cyl(1.5, 1.72, 3.0, 'plaster', 0xb03a30, 0, 6.2, 0, 14);
      p.cyl(1.32, 1.5, 3.0, 'plaster', 0xf0ead8, 0, 9.2, 0, 14);
      p.cyl(1.18, 1.32, 2.2, 'plaster', 0xb03a30, 0, 11.8, 0, 14);
      p.cyl(1.85, 1.65, 0.42, 'stone', 0x6e6a62, 0, 13.1, 0, 14);       // Galerie
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        p.box(0.07, 0.75, 0.07, 'plain', 0x2b2e33, Math.sin(a) * 1.78, 13.68, Math.cos(a) * 1.78);
      }
      p.cyl(1.82, 1.82, 0.08, 'plain', 0x2b2e33, 0, 14.08, 0, 14);
      p.cyl(0.92, 0.92, 1.25, 'emissive', 0xffe2a8, 0, 13.95, 0, 12);   // Leuchtfeuer
      p.cone(1.45, 1.5, 'plain', 0x33383f, 0, 15.3, 0, 12);
      p.sph(0.17, 'plain', 0xc9a227, 0, 16.18, 0);
      tuer(p, 0, 2.18, 0, 1.0, 2.05);
      fenster(p, 0, 6.2, 1.62, 0, 0.5, 0.8);
      fenster(p, 1.42, 9.2, 0.35, Math.PI / 2.4, 0.5, 0.8);
      fenster(p, -1.28, 11.8, -0.3, -Math.PI / 1.7, 0.5, 0.8);
      return p.list;
    },
  },
  wellenbrecher: {
    name: 'Wellenbrecher', category: 'Hafen', footprint: 2.6, height: 2.0,
    build() {
      const p = new Parts();
      // Reihe aus Felsblöcken entlang X
      const stellen: [number, number, number][] = [[-3.2, 0.2, 1.25], [-1.7, -0.35, 1.5], [-0.1, 0.3, 1.65], [1.55, -0.3, 1.45], [3.1, 0.25, 1.2]];
      for (const [x, z, r] of stellen) {
        const g = new THREE.IcosahedronGeometry(r, 0);
        g.scale(1.15, 0.72, 0.95);
        p.add(scaleUv(g, 1.7, 1.7), 'moss', 0x8d9682, x, r * 0.52, z, { ry: x * 0.7 });
      }
      p.box(1.5, 0.9, 1.1, 'stone', 0x9b978f, -2.45, 1.15, 0.55, { ry: 0.4, rz: 0.12 }); // Betonblock
      p.box(1.3, 0.8, 1.0, 'stone', 0x8f8a82, 2.35, 1.05, -0.5, { ry: -0.3, rz: -0.1 });
      p.sph(0.55, 'plain', 0x517f3f, 0.4, 1.72, 0.35, 1.3, 0.45, 0.9);  // Grasbüschel oben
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
      p.box(0.75, 0.55, 0.5, 'planks', 0xb08c5e, -1.6, 0.28, 1.45, { ry: 0.3 }); // Vorratskiste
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
        p.box(1.55, 0.3, 0.08, 'planks', 0xb08c5e, dx * 0.72, y, dz * 0.72, { ry });
        p.cone(0.21, 0.42, 'planks', 0xb08c5e, dx * 1.62, y, dz * 1.62, 4, { ry, rz: -Math.PI / 2 });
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
      p.sph(0.85, 'thatch', 0xc9a95e, 0, 1.42, -0.35, 0.95, 0.62, 1.45); // Heuladung
      p.box(0.8, 0.55, 0.8, 'planks', 0xb08c5e, -0.35, 1.28, 0.95, { ry: 0.2 });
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
      p.cyl(0.5, 0.5, 0.06, 'thatch', 0xbd9a52, 0.64, 0.75, 0, 14, { rz: Math.PI / 2 }); // Stirnring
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
      const farben = [0x4d7c38, 0x5c8c40, 0x6d9c48, 0x446e32, 0x7fa854];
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
        p.cyl(0.022, 0.034, h, 'flora', i % 2 ? 0x5c7c3e : 0x6d8c46, x, h / 2, z, 5,
          { rx: Math.cos(a) * 0.1, rz: -Math.sin(a) * 0.1 });
        if (i % 2 === 0)
          p.cyl(0.055, 0.07, 0.42, 'plain', 0x6b4a2f, x + Math.sin(a) * 0.08, h + 0.12, z + Math.cos(a) * 0.08, 7);
        const blatt = new THREE.ConeGeometry(0.05, h * 0.8, 4);
        blatt.scale(1, 1, 0.35);
        p.add(blatt, 'flora', 0x74984e, x + 0.14, h * 0.4, z, { rz: -0.42 });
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
        p.add(g, 'flora', i % 2 ? 0x3a6530 : 0x477a3a,
          Math.sin(a) * 0.34, 0.42, Math.cos(a) * 0.34,
          { rx: Math.cos(a) * 0.85, rz: -Math.sin(a) * 0.85 });
      }
      p.sph(0.3, 'moss', 0x5c7c42, 0, 0.18, 0, 1.15, 0.55, 1.15);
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
        p.add(g, 'flora', i % 2 ? 0x5c8c40 : 0x6d9c48,
          Math.sin(a) * r, 0.31, Math.cos(a) * r,
          { rx: Math.cos(a) * 0.3, rz: -Math.sin(a) * 0.3 });
      }
      const farben = [0xd8d3e8, 0xe8c84d, 0xc86a8a, 0xe8e2f2, 0xd88a4d];
      for (let i = 0; i < 8; i++) {
        const a = i * 1.9 + 0.6, r = 0.2 + (i % 3) * 0.26;
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        p.cyl(0.018, 0.024, 0.5, 'flora', 0x4d7c38, x, 0.25, z, 4);
        p.sph(0.085, 'plain', farben[i % farben.length], x, 0.55, z, 1, 0.72, 1);
        p.sph(0.04, 'plain', 0xe8b13d, x, 0.6, z);
      }
      return p.list;
    },
  },
  bruecke: {
    name: 'Holzbrücke', category: 'Deko', footprint: 0, height: 3.3,
    build() {
      const p = new Parts();
      // Fußabdruck 0: Deck ist begehbar (Längsachse Z, leichter Bogen).
      for (const sz of [-1, 1])                                         // Widerlager
        p.box(3.6, 1.5, 1.6, 'moss', 0x8d9682, 0, 0.55, sz * 5.1);
      for (let i = 0; i < 7; i++) {                                     // Decksegmente im Bogen
        const z = -4.5 + i * 1.5;
        const y = 1.35 + (1 - (z / 5.2) ** 2) * 0.75;
        const neigung = Math.atan2(-2 * 0.75 * z / 27, 1);
        p.box(3.1, 0.2, 1.62, 'planks', HOLZ, 0, y, z, { rx: neigung });
        for (const sx of [-1, 1])
          p.box(0.14, 1.0, 0.14, 'planks', HOLZ_DUNKEL, sx * 1.45, y + 0.55, z);
      }
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {           // Handlauf im Bogen
        const z = -3.75 + i * 1.5;
        const y = 2.42 + (1 - (z / 5.2) ** 2) * 0.75;
        const neigung = Math.atan2(-2 * 0.75 * z / 27, 1);
        p.box(0.12, 0.12, 1.66, 'planks', HOLZ_DUNKEL, sx * 1.45, y, z, { rx: neigung });
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1])               // Stützpfähle
        p.cyl(0.2, 0.24, 2.2, 'planks', 0x5d4430, sx * 1.25, 0.55, sz * 2.6, 8);
      return p.list;
    },
  },
};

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
