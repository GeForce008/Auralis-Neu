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
] as const;
export type TextureSet = (typeof TEXTURE_SETS)[number];

export interface CatalogPart {
  geometry: THREE.BufferGeometry;
  materialKey: string;
}

export interface CatalogEntry {
  /** Deutscher Anzeigename (Editor/UI). */
  name: string;
  category: 'Gebäude' | 'Natur' | 'Deko' | 'Befestigung';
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
    name: 'Laubbaum', category: 'Natur', footprint: 0.55, height: 7,
    build() {
      const p = new Parts();
      p.cyl(0.28, 0.45, 3.1, 'planks', 0x6e4f33, 0, 1.55, 0, 8);
      p.cyl(0.13, 0.2, 1.7, 'planks', 0x6e4f33, 0.65, 3.4, 0.2, 7, { rz: -0.55 });
      p.cyl(0.11, 0.18, 1.5, 'planks', 0x6e4f33, -0.6, 3.5, -0.15, 7, { rz: 0.6 });
      p.sph(2.15, 'plain', 0x4d7c3a, 0, 5.1, 0, 1, 0.92, 1);
      p.sph(1.55, 'plain', 0x5c8f45, 1.35, 4.35, 0.5);
      p.sph(1.45, 'plain', 0x436e33, -1.3, 4.5, -0.45);
      p.sph(1.25, 'plain', 0x679c4e, 0.25, 6.35, -0.3);
      return p.list;
    },
  },
  kiefer: {
    name: 'Kiefer', category: 'Natur', footprint: 0.5, height: 9.5,
    build() {
      const p = new Parts();
      p.cyl(0.22, 0.4, 3.4, 'planks', 0x5f4430, 0, 1.7, 0, 8);
      p.cone(2.1, 3.4, 'plain', 0x2f5d3a, 0, 4.4, 0, 10);
      p.cone(1.65, 3.0, 'plain', 0x356845, 0, 6.3, 0, 10);
      p.cone(1.15, 2.6, 'plain', 0x3d754c, 0, 8.1, 0, 10);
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
