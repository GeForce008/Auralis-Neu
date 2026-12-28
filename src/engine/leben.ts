// Auralis Neu – Leben (v1.1.0): Fauna & Ambient-Bewegung, als
// InstancedMesh-Pools statt Einzelwesen: große Herden (Rehe/Schafe/
// Ziegen/Wildschweine + Hühner in Stadt/Dörfern/Hafen), große Vogel-/
// Möwen-/Taubenschwärme, Fische (Fluss + Hafenbecken, springend),
// Schmetterlinge/Libellen, Wimpel/Fahnen im Wind, schaukelnde Boote,
// eine fahrende Galeone auf Hafen-Route, Meeresfläche der Salzbucht,
// Leuchtturm-Strahl bei Nacht.
// Jeder Pool = 1 Draw Call, Distanz-Gating an die größere Sichtweite
// angepasst (Herden 260 m, Vögel 320 m). ~700 Wesen in ~12 Pools.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameMap } from '../world/mapformat';
import type { Terrain } from '../world/terrain';
import { buildGeometry } from '../world/catalog';

/** Wasserhöhe der Salzbucht (Meer westlich des Kais, x < -80). */
export const MEER_Y = 0.3;
export const HAFEN_MITTE = { x: -105, z: -560 };

const flatMat = new THREE.MeshStandardMaterial({
  roughness: 0.92, metalness: 0, vertexColors: true, flatShading: true,
});
const glattMat = new THREE.MeshStandardMaterial({
  roughness: 0.85, metalness: 0, vertexColors: true,
});

function tinted(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
  geo.deleteAttribute('uv');
  return geo;
}
function box(w: number, h: number, d: number, hex: number,
             x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return tinted(g, hex);
}
function sph(r: number, hex: number, x = 0, y = 0, z = 0,
             sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 10, 8);
  g.scale(sx, sy, sz); g.translate(x, y, z);
  return tinted(g, hex);
}
function cyl(rt: number, rb: number, h: number, hex: number,
             x = 0, y = 0, z = 0, rx = 0, rz = 0, seg = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return tinted(g, hex);
}
function cone(r: number, h: number, hex: number, x = 0, y = 0, z = 0,
              rx = 0, rz = 0, seg = 8): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return tinted(g, hex);
}
function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  if (!g) throw new Error('Leben-Geometrie konnte nicht gemergt werden');
  for (const p of parts) p.dispose();
  return g;
}
function pool(geo: THREE.BufferGeometry, mat: THREE.Material, count: number,
              schatten = false): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.castShadow = schatten;
  m.receiveShadow = false;
  m.frustumCulled = false; // Instanzen überall, Gating macht das System
  return m;
}
const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---------- Tier-Geometrien (Front +Z, Boden y=0) ----------
function rehGeo(): THREE.BufferGeometry {
  const fell = 0x8a6844, hell = 0xc9a877;
  return merged([
    sph(0.46, fell, 0, 1.02, -0.05, 0.82, 0.88, 1.4),
    sph(0.34, hell, 0, 0.92, -0.5, 0.8, 0.8, 0.9),
    cyl(0.14, 0.2, 0.72, fell, 0, 1.42, 0.52, 0.65),
    sph(0.21, fell, 0, 1.78, 0.78, 0.85, 0.95, 1.25),
    cone(0.11, 0.34, hell, 0, 1.7, 1.05, Math.PI / 2 + 0.2),
    cone(0.09, 0.3, fell, -0.2, 1.98, 0.62, 0, 0.55),
    cone(0.09, 0.3, fell, 0.2, 1.98, 0.62, 0, -0.55),
    cyl(0.03, 0.045, 0.85, 0xd8cdb4, -0.16, 2.32, 0.6, -0.35, 0.3, 6),
    cyl(0.03, 0.045, 0.85, 0xd8cdb4, 0.16, 2.32, 0.6, -0.35, -0.3, 6),
    cyl(0.02, 0.03, 0.4, 0xd8cdb4, -0.3, 2.45, 0.72, 0.5, 0.7, 5),
    cyl(0.02, 0.03, 0.4, 0xd8cdb4, 0.3, 2.45, 0.72, 0.5, -0.7, 5),
    cone(0.13, 0.42, hell, 0, 1.12, -0.78, -0.7),
    cyl(0.055, 0.04, 0.95, fell, -0.24, 0.48, 0.42, 0, 0, 6),
    cyl(0.055, 0.04, 0.95, fell, 0.24, 0.48, 0.42, 0, 0, 6),
    cyl(0.06, 0.04, 0.95, fell, -0.26, 0.48, -0.5, 0, 0, 6),
    cyl(0.06, 0.04, 0.95, fell, 0.26, 0.48, -0.5, 0, 0, 6),
  ]);
}
function schafGeo(): THREE.BufferGeometry {
  const wolle = 0xdcd2ba, dunkel = 0x443a32;
  const parts = [
    sph(0.52, wolle, 0, 0.82, 0, 0.95, 0.9, 1.25),
    sph(0.4, 0xe6dcc4, 0, 1.02, -0.25, 0.9, 0.75, 1),
    sph(0.34, wolle, 0, 0.95, 0.42, 0.85, 0.8, 0.9),
    sph(0.2, dunkel, 0, 0.98, 0.82, 0.8, 0.9, 1.15),       // Kopf
    box(0.3, 0.09, 0.14, dunkel, 0, 1.08, 0.72),           // Ohren
    sph(0.16, wolle, 0, 1.18, 0.68),                       // Stirnschopf
    cone(0.12, 0.34, wolle, 0, 0.78, -0.72, -0.6),         // Schwanz
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    parts.push(cyl(0.055, 0.045, 0.62, dunkel, sx * 0.26, 0.31, sz * 0.38, 0, 0, 6));
  return merged(parts);
}
function ziegeGeo(): THREE.BufferGeometry {
  const fell = 0xb8a88e, dunkel = 0x6e5a44;
  const parts = [
    sph(0.42, fell, 0, 0.92, 0, 0.8, 0.9, 1.3),
    sph(0.3, 0xcabfa4, 0, 0.82, -0.42, 0.78, 0.82, 0.9),
    cyl(0.12, 0.17, 0.55, fell, 0, 1.3, 0.48, 0.55),
    sph(0.19, fell, 0, 1.58, 0.72, 0.8, 0.95, 1.25),
    cone(0.1, 0.3, dunkel, 0, 1.5, 0.98, Math.PI / 2 + 0.15),
    cone(0.07, 0.34, dunkel, 0, 1.28, 0.85, 0.25),         // Bart
    cyl(0.028, 0.045, 0.52, 0x8a7a62, -0.13, 1.86, 0.58, -0.75, 0.35, 6), // Hörner
    cyl(0.028, 0.045, 0.52, 0x8a7a62, 0.13, 1.86, 0.58, -0.75, -0.35, 6),
    cone(0.08, 0.26, fell, -0.2, 1.68, 0.6, 0, 0.8),
    cone(0.08, 0.26, fell, 0.2, 1.68, 0.6, 0, -0.8),
    cyl(0.035, 0.05, 0.4, fell, 0, 1.18, -0.68, -0.7),     // Schwanz hoch
    sph(0.07, 0xc9a227, 0, 1.08, 0.55),                    // Glöckchen
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    parts.push(cyl(0.05, 0.04, 0.78, dunkel, sx * 0.22, 0.39, sz * 0.4, 0, 0, 6));
  return merged(parts);
}
function schweinGeo(): THREE.BufferGeometry {
  const fell = 0x5c4a3c, hell = 0x7a6350;
  const parts = [
    sph(0.55, fell, 0, 0.78, -0.05, 0.95, 0.92, 1.35),
    sph(0.44, hell, 0, 0.92, 0.42, 0.92, 0.9, 1),          // Schulterbuckel
    sph(0.34, fell, 0, 0.72, 0.85, 0.85, 0.85, 1.1),       // Kopf
    cyl(0.16, 0.2, 0.34, 0x8a6a58, 0, 0.62, 1.22, Math.PI / 2, 0, 9), // Rüssel
    cone(0.045, 0.3, 0xe8dcc0, -0.2, 0.62, 1.12, 0.7, 0.35, 6),      // Hauer
    cone(0.045, 0.3, 0xe8dcc0, 0.2, 0.62, 1.12, 0.7, -0.35, 6),
    cone(0.1, 0.26, fell, -0.2, 1.06, 0.68, -0.3, 0.4),
    cone(0.1, 0.26, fell, 0.2, 1.06, 0.68, -0.3, -0.4),
    box(0.16, 0.3, 1.15, 0x453729, 0, 1.32, 0.05, 0.06),   // Borstenkamm
    cyl(0.03, 0.04, 0.42, fell, 0, 0.82, -0.85, 0.55),     // Schwanz
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    parts.push(cyl(0.07, 0.055, 0.58, fell, sx * 0.3, 0.29, sz * 0.48, 0, 0, 6));
  return merged(parts);
}
function huhnGeo(): THREE.BufferGeometry {
  // Stadt-/Dorf-Huhn (Front +Z, Boden y=0, ~0,55 m hoch): runder Körper,
  // Schwanzfedern hoch, roter Kamm + Kehllappen, Schnabel, dünne Beine.
  // Picken kommt aus dem Graze-Pitch der Herden-Logik.
  const feder = 0xe6dcc6, fluegel = 0xc9b28e, rot = 0xa83a30;
  const parts = [
    sph(0.21, feder, 0, 0.34, -0.02, 0.92, 0.95, 1.25),
    sph(0.16, fluegel, -0.17, 0.36, -0.06, 0.45, 0.8, 1.15), // Flügel
    sph(0.16, fluegel, 0.17, 0.36, -0.06, 0.45, 0.8, 1.15),
    sph(0.115, feder, 0, 0.56, 0.24),                        // Kopf
    cone(0.045, 0.16, 0xe8a33d, 0, 0.53, 0.4, Math.PI / 2),  // Schnabel
    box(0.05, 0.13, 0.2, rot, 0, 0.7, 0.22),                 // Kamm
    sph(0.055, rot, 0, 0.43, 0.32, 0.7, 1.15, 0.7),          // Kehllappen
    cone(0.13, 0.34, fluegel, 0, 0.52, -0.3, -0.85),         // Schwanz hoch
    cone(0.09, 0.3, feder, -0.09, 0.55, -0.3, -0.7, 0.35),
    cone(0.09, 0.3, feder, 0.09, 0.55, -0.3, -0.7, -0.35),
  ];
  for (const sx of [-1, 1]) {
    parts.push(cyl(0.018, 0.015, 0.2, 0xe8a33d, sx * 0.08, 0.1, 0.02, 0, 0, 5));
    parts.push(box(0.11, 0.025, 0.15, 0xe8a33d, sx * 0.08, 0.015, 0.06)); // Fuß
  }
  return merged(parts);
}
function vogelGeo(): THREE.BufferGeometry {
  // Flügel als flache V-Flächen; Flattern über Instanz-Skalierung X + Rollen.
  return merged([
    sph(0.17, 0xffffff, 0, 0, 0, 0.85, 0.8, 1.5),
    sph(0.11, 0xffffff, 0, 0.1, 0.3),
    cone(0.045, 0.24, 0xe8a33d, 0, 0.08, 0.52, Math.PI / 2),
    box(0.22, 0.03, 0.36, 0xe8e2d4, 0, 0.02, -0.4, 0.22),
    box(1.05, 0.025, 0.34, 0xf2f2f2, -0.62, 0.06, -0.04, 0, 0.12, 0.14),
    box(1.05, 0.025, 0.34, 0xf2f2f2, 0.62, 0.06, -0.04, 0, -0.12, -0.14),
    box(0.55, 0.02, 0.24, 0xd8dde2, -1.28, 0.13, -0.16, 0, 0.3, 0.3),
    box(0.55, 0.02, 0.24, 0xd8dde2, 1.28, 0.13, -0.16, 0, -0.3, -0.3),
  ]);
}
function fischGeo(): THREE.BufferGeometry {
  return merged([
    sph(0.16, 0xb8c8cc, 0, 0, 0, 0.55, 0.85, 1.9),
    sph(0.13, 0x5c7c8c, 0, 0.05, -0.05, 0.5, 0.7, 1.7),   // Rücken dunkler
    box(0.03, 0.34, 0.3, 0x7c9aa8, 0, 0.02, -0.42, 0.5),   // Schwanzflosse
    box(0.03, 0.2, 0.34, 0x7c9aa8, 0, 0.18, -0.08, -0.35), // Rückenflosse
    sph(0.035, 0x14181c, -0.07, 0.04, 0.24),
    sph(0.035, 0x14181c, 0.07, 0.04, 0.24),
  ]);
}
function falterGeo(): THREE.BufferGeometry {
  // Zwei Flügelpaare als flache Ellipsen; Flattern über Skalierung X.
  return merged([
    cyl(0.025, 0.035, 0.34, 0x2e2a26, 0, 0, 0, Math.PI / 2, 0, 6),
    sph(0.17, 0xffffff, -0.18, 0.03, 0.07, 1.2, 0.1, 0.9),
    sph(0.17, 0xffffff, 0.18, 0.03, 0.07, 1.2, 0.1, 0.9),
    sph(0.13, 0xe8e2f2, -0.15, 0.02, -0.14, 1.1, 0.1, 0.85),
    sph(0.13, 0xe8e2f2, 0.15, 0.02, -0.14, 1.1, 0.1, 0.85),
  ]);
}
function wimpelGeo(): THREE.BufferGeometry {
  // Dreieck-Wimpel, Aufhängung an x=0, Spitze +X (Windrichtung dreht ihn).
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([
    0, 0.16, 0, 0, -0.16, 0, 0.85, 0, 0,
    0, -0.16, 0, 0, 0.16, 0, 0.85, 0, 0,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex([0, 1, 2, 3, 4, 5]);
  g.computeVertexNormals();
  return tinted(g, 0xffffff);
}

// ---------- Herden ----------
interface Tier {
  x: number; z: number; yaw: number; tx: number; tz: number;
  wait: number; phase: number; scale: number; graze: number;
}
interface Herde {
  mesh: THREE.InstancedMesh; tiere: Tier[];
  cx: number; cz: number; r: number; speed: number; scheu: number;
  /** War im letzten Frame in Sichtweite (sonst Instanzen auf Skala 0). */
  aktiv: boolean;
}
const HERDEN_DEF: { art: string; cx: number; cz: number; r: number; n: number; speed: number; scheu: number }[] = [
  // Rehe (Wald/Feldränder) – 59 Tiere in 6 Herden
  { art: 'reh', cx: -62, cz: 598, r: 36, n: 12, speed: 1.5, scheu: 11 },
  { art: 'reh', cx: 72, cz: 545, r: 32, n: 10, speed: 1.5, scheu: 11 },
  { art: 'reh', cx: -128, cz: 512, r: 30, n: 9, speed: 1.5, scheu: 11 },
  { art: 'reh', cx: 150, cz: -330, r: 38, n: 9, speed: 1.5, scheu: 11 },
  { art: 'reh', cx: 210, cz: 560, r: 34, n: 10, speed: 1.5, scheu: 11 },
  { art: 'reh', cx: -340, cz: 520, r: 32, n: 9, speed: 1.5, scheu: 11 },
  // Schafe (Weiden vor Stadt/Goldmarkt) – 64 Tiere in 5 Herden
  { art: 'schaf', cx: -72, cz: 34, r: 28, n: 15, speed: 0.8, scheu: 5 },
  { art: 'schaf', cx: -232, cz: 138, r: 32, n: 13, speed: 0.8, scheu: 5 },
  { art: 'schaf', cx: 96, cz: -52, r: 32, n: 12, speed: 0.8, scheu: 5 },
  { art: 'schaf', cx: 520, cz: 55, r: 30, n: 13, speed: 0.8, scheu: 5 },
  { art: 'schaf', cx: -60, cz: -95, r: 26, n: 11, speed: 0.8, scheu: 5 },
  // Ziegen (Dorf, Hafenrand, Bergdorf, Stadt-Ost) – 46 Tiere in 5 Herden
  { art: 'ziege', cx: -262, cz: 150, r: 26, n: 10, speed: 1.0, scheu: 6 },
  { art: 'ziege', cx: 142, cz: -452, r: 28, n: 9, speed: 1.0, scheu: 6 },
  { art: 'ziege', cx: -150, cz: 648, r: 28, n: 9, speed: 1.0, scheu: 6 },
  { art: 'ziege', cx: 470, cz: 350, r: 28, n: 10, speed: 1.0, scheu: 6 },
  { art: 'ziege', cx: 95, cz: 60, r: 17, n: 8, speed: 1.0, scheu: 6 },
  // Wildschweine (Wald) – 37 Tiere in 4 Herden
  { art: 'schwein', cx: -104, cz: 664, r: 30, n: 10, speed: 1.1, scheu: 9 },
  { art: 'schwein', cx: 118, cz: 648, r: 28, n: 9, speed: 1.1, scheu: 9 },
  { art: 'schwein', cx: -168, cz: -318, r: 32, n: 9, speed: 1.1, scheu: 9 },
  { art: 'schwein', cx: -370, cz: 640, r: 30, n: 9, speed: 1.1, scheu: 9 },
  // Hühner (Stadt/Dörfer/Hafen, kleiner Radius, picken am Boden) – 60 in 5 Gruppen
  { art: 'huhn', cx: -95, cz: 55, r: 15, n: 14, speed: 0.55, scheu: 4 },
  { art: 'huhn', cx: -250, cz: 200, r: 14, n: 12, speed: 0.55, scheu: 4 },
  { art: 'huhn', cx: 150, cz: -600, r: 14, n: 12, speed: 0.55, scheu: 4 },
  { art: 'huhn', cx: 520, cz: -120, r: 15, n: 12, speed: 0.55, scheu: 4 },
  { art: 'huhn', cx: 55, cz: -530, r: 14, n: 10, speed: 0.55, scheu: 4 },
];

// ---------- Vögel / Fische / Falter ----------
interface Vogel {
  cx: number; cz: number; r: number; h: number; speed: number;
  phase: number; scale: number; farbe: number;
}
interface Fisch {
  art: 'fluss' | 'hafen'; s: number; speed: number; phase: number;
  cx: number; cz: number; r: number; y: number; sprung: number; sprungT: number;
}
interface Falter { x: number; z: number; phase: number; scale: number; libelle: boolean }
interface Flagge { x: number; y: number; z: number; scale: number; phase: number; farbe: number }
interface BootDyn { group: THREE.Group; x: number; z: number; yaw: number; phase: number; drift: number }

export class LebenSystem {
  private scene: THREE.Scene;
  private materialFn: (key: string) => THREE.Material;
  private gruppe = new THREE.Group();
  private terrain: Terrain | null = null;
  private aktiv = false;
  private herden: Herde[] = [];
  private vogelMesh: THREE.InstancedMesh | null = null;
  private voegel: Vogel[] = [];
  private fischMesh: THREE.InstancedMesh | null = null;
  private fische: Fisch[] = [];
  private flussPunkte: { x: number; z: number; y: number }[] = [];
  private flussLaenge = 0;
  private falterMesh: THREE.InstancedMesh | null = null;
  private falter: Falter[] = [];
  private flaggenMesh: THREE.InstancedMesh | null = null;
  private flaggen: Flagge[] = [];
  private boote: BootDyn[] = [];
  private schiff: THREE.Group | null = null;
  private schiffFlaggen: THREE.Mesh | null = null;
  private schiffKielwasser: THREE.Mesh | null = null;
  private schiffU = 0.6; // Routen-Parameter (Ellipse im Hafenbecken/Meer)
  private meer: THREE.Mesh | null = null;
  private meerMat: THREE.ShaderMaterial | null = null;
  private strahl: THREE.Group | null = null;
  private strahlMat: THREE.MeshBasicMaterial | null = null;
  private tmpM = new THREE.Matrix4();
  private tmpQ = new THREE.Quaternion();
  private tmpE = new THREE.Euler();
  private tmpV = new THREE.Vector3();
  private tmpS = new THREE.Vector3();
  private tmpC = new THREE.Color();

  constructor(scene: THREE.Scene, materialFn: (key: string) => THREE.Material) {
    this.scene = scene;
    this.materialFn = materialFn;
    this.gruppe.name = 'leben';
    scene.add(this.gruppe);
  }

  stats(): { voegel: number; schmetterlinge: number; fische: number; tiere: number; flaggen: number; schiff: number } {
    return {
      voegel: this.voegel.length,
      schmetterlinge: this.falter.length,
      fische: this.fische.length,
      tiere: this.herden.reduce((a, h) => a + h.tiere.length, 0),
      flaggen: this.flaggen.length,
      schiff: this.schiff ? 1 : 0,
    };
  }

  stoppen(): void {
    this.gruppe.traverse((o) => {
      if (o instanceof THREE.InstancedMesh || o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
    this.gruppe.clear();
    this.herden = []; this.voegel = []; this.fische = []; this.falter = [];
    this.flaggen = []; this.boote = [];
    this.schiff = null; this.schiffFlaggen = null; this.schiffKielwasser = null;
    this.vogelMesh = this.fischMesh = this.falterMesh = this.flaggenMesh = null;
    this.meer = null; this.meerMat = null; this.strahl = null; this.strahlMat = null;
    this.aktiv = false;
  }

  starten(map: GameMap, terrain: Terrain): void {
    this.stoppen();
    if (map.id === 'keller' || map.terrain.heightScale === 0) return;
    this.terrain = terrain;
    this.aktiv = true;
    const rand = rng(987123);
    const istWelt = (map.regions ?? []).some((r) => r.id === 'hafen');

    // --- Herden (nur Oberwelt mit den bekannten Weiden/Wäldern) ---
    if (istWelt) {
      const geos: Record<string, THREE.BufferGeometry> = {
        reh: rehGeo(), schaf: schafGeo(), ziege: ziegeGeo(),
        schwein: schweinGeo(), huhn: huhnGeo(),
      };
      const proArt = new Map<string, Herde[]>();
      for (const def of HERDEN_DEF) {
        const tiere: Tier[] = [];
        for (let i = 0; i < def.n; i++) {
          const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * def.r * 0.8;
          tiere.push({
            x: def.cx + Math.sin(a) * r, z: def.cz + Math.cos(a) * r,
            yaw: rand() * Math.PI * 2, tx: 0, tz: 0,
            wait: rand() * 4, phase: rand() * 6.28,
            scale: 0.82 + rand() * 0.36, graze: rand() * 6,
          });
          const t = tiere[tiere.length - 1];
          t.tx = t.x; t.tz = t.z;
        }
        const herde: Herde = {
          mesh: null as unknown as THREE.InstancedMesh, tiere,
          cx: def.cx, cz: def.cz, r: def.r, speed: def.speed, scheu: def.scheu,
          aktiv: false,
        };
        const liste = proArt.get(def.art) ?? [];
        liste.push(herde);
        proArt.set(def.art, liste);
        this.herden.push(herde);
      }
      // Ein InstancedMesh je Art (alle Herden der Art zusammen)
      for (const [art, liste] of proArt) {
        const gesamt = liste.reduce((a, h) => a + h.tiere.length, 0);
        const mesh = pool(geos[art], flatMat, gesamt, true);
        mesh.name = `herde-${art}`;
        let idx = 0;
        for (const h of liste) {
          h.mesh = mesh;
          (h as Herde & { startIdx: number }).startIdx = idx;
          idx += h.tiere.length;
        }
        this.gruppe.add(mesh);
      }
    }

    // --- Vögel: Möwen über Hafen, Waldvögel, Feldschwärme, Tauben Stadt ---
    const schwarm = (cx: number, cz: number, n: number, h: number, r: number,
                     farbe: number, scale = 1.6) => {
      for (let i = 0; i < n; i++) {
        this.voegel.push({
          cx: cx + (rand() - 0.5) * 18, cz: cz + (rand() - 0.5) * 18,
          r: r * (0.55 + rand() * 0.7), h: h + (rand() - 0.5) * 9,
          speed: (0.05 + rand() * 0.045) * (rand() < 0.5 ? 1 : -1),
          phase: rand() * Math.PI * 2, scale: scale * (0.8 + rand() * 0.45), farbe,
        });
      }
    };
    if (istWelt) {
      schwarm(-95, -575, 30, 26, 58, 0xffffff, 1.7);       // Möwen Hafenbecken
      schwarm(-120, -700, 18, 30, 46, 0xf2f5f7, 1.7);     // Möwen Leuchtturm
      schwarm(150, -640, 18, 24, 44, 0xffffff, 1.6);       // Möwen Seebrück
      schwarm(0, 585, 26, 36, 74, 0x5c6b52, 1.5);          // Waldvögel
      schwarm(-430, 545, 16, 34, 58, 0x5c6b52, 1.5);       // Fichtenhain
      schwarm(125, 130, 22, 34, 66, 0x6a7a8c, 1.5);        // Felder Ost
      schwarm(-150, -120, 20, 38, 70, 0x4a5a6a, 1.5);      // Felder West
      schwarm(0, 4, 24, 24, 36, 0x9aa4ae, 1.25);           // Tauben Marktplatz
      schwarm(520, -60, 18, 26, 42, 0x9aa4ae, 1.25);       // Tauben Goldmarkt
      schwarm(-250, 185, 16, 30, 50, 0x7a8a6a, 1.4);       // Dorf
      schwarm(560, 390, 14, 36, 52, 0x7a8a6a, 1.4);        // Steinfall
      schwarm(85, -565, 16, 28, 48, 0xd8dde2, 1.6);        // Salzpfannen
    } else {
      schwarm(0, 0, 28, 34, 64, 0x6a7a8c, 1.5);
    }
    this.vogelMesh = pool(vogelGeo(), glattMat, Math.max(1, this.voegel.length));
    this.vogelMesh.name = 'voegel';
    this.voegel.forEach((v, i) => this.vogelMesh!.setColorAt(i, this.tmpC.setHex(v.farbe)));
    if (this.vogelMesh.instanceColor) this.vogelMesh.instanceColor.needsUpdate = true;
    this.gruppe.add(this.vogelMesh);

    // --- Fische: Fluss (entlang der Linie) + Hafenbecken (Kreise) ---
    const river = (map.rivers ?? [])[0];
    if (river) {
      this.flussPunkte = river.points.map((p) => ({ x: p.x, z: p.z, y: p.y ?? 0 }));
      this.flussLaenge = 0;
      for (let i = 1; i < this.flussPunkte.length; i++) {
        const a = this.flussPunkte[i - 1], b = this.flussPunkte[i];
        this.flussLaenge += Math.hypot(b.x - a.x, b.z - a.z);
      }
      for (let i = 0; i < 90; i++) {
        this.fische.push({
          art: 'fluss', s: rand() * this.flussLaenge,
          speed: (1.1 + rand() * 1.3) * (rand() < 0.5 ? 1 : -1),
          phase: rand() * 6.28, cx: 0, cz: 0, r: 0, y: 0,
          sprung: 4 + rand() * 14, sprungT: 0,
        });
      }
    }
    if (istWelt) {
      for (let i = 0; i < 90; i++) {
        const zentrum = [[-98, -540], [-102, -600], [-95, -655], [-110, -500],
          [-120, -460], [-90, -575], [-115, -700]][i % 7];
        this.fische.push({
          art: 'hafen', s: rand() * Math.PI * 2,
          speed: (0.14 + rand() * 0.2) * (rand() < 0.5 ? 1 : -1),
          phase: rand() * 6.28, cx: zentrum[0], cz: zentrum[1],
          r: 6 + rand() * 15, y: MEER_Y - 0.22,
          sprung: 3 + rand() * 11, sprungT: 0,
        });
      }
    }
    if (this.fische.length > 0) {
      const fischMat = new THREE.MeshStandardMaterial({
        roughness: 0.45, metalness: 0.25, vertexColors: true,
        transparent: true, opacity: 0.92,
      });
      this.fischMesh = pool(fischGeo(), fischMat, this.fische.length);
      this.fischMesh.name = 'fische';
      const farben = [0xffffff, 0xc8d8de, 0x9ab8c4, 0xd8c8a8];
      this.fische.forEach((f, i) =>
        this.fischMesh!.setColorAt(i, this.tmpC.setHex(farben[i % farben.length])));
      if (this.fischMesh.instanceColor) this.fischMesh.instanceColor.needsUpdate = true;
      this.gruppe.add(this.fischMesh);
    }

    // --- Schmetterlinge + Libellen (bleiben in Spielernähe) ---
    for (let i = 0; i < 110; i++) {
      this.falter.push({
        x: 0, z: 0, phase: rand() * 6.28,
        scale: 0.34 + rand() * 0.3, libelle: i >= 75,
      });
    }
    const falterMat = new THREE.MeshStandardMaterial({
      roughness: 0.8, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
    });
    this.falterMesh = pool(falterGeo(), falterMat, this.falter.length);
    this.falterMesh.name = 'falter';
    const falterFarben = [0xc98a3e, 0xb45f78, 0x7a62a8, 0xe2dac6, 0x4e84a4, 0xa84a3e];
    this.falter.forEach((f, i) => this.falterMesh!.setColorAt(i,
      this.tmpC.setHex(f.libelle ? 0x35788e : falterFarben[i % falterFarben.length])));
    if (this.falterMesh.instanceColor) this.falterMesh.instanceColor.needsUpdate = true;
    this.gruppe.add(this.falterMesh);

    // --- Flaggen/Wimpel an Masten, Ketten, Schiffen, Ständen ---
    this.flaggenSammeln(map, terrain, rand);
    if (this.flaggen.length > 0) {
      const flagMat = new THREE.MeshStandardMaterial({
        roughness: 0.9, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
      });
      this.flaggenMesh = pool(wimpelGeo(), flagMat, this.flaggen.length);
      this.flaggenMesh.name = 'wimpel';
      this.flaggen.forEach((f, i) =>
        this.flaggenMesh!.setColorAt(i, this.tmpC.setHex(f.farbe)));
      if (this.flaggenMesh.instanceColor) this.flaggenMesh.instanceColor.needsUpdate = true;
      this.gruppe.add(this.flaggenMesh);
    }

    if (istWelt) {
      this.meerBauen();
      this.booteBauen(rand);
      this.schiffBauen();
      this.strahlBauen(map, terrain);
    }
  }

  private flaggenSammeln(map: GameMap, terrain: Terrain, rand: () => number): void {
    const farben = [0x7e3a34, 0x37586e, 0xd9cbb2, 0xa9873f, 0x4a6638, 0x5d466e];
    let fi = 0;
    const dazu = (x: number, y: number, z: number, scale: number) => {
      this.flaggen.push({
        x, y, z, scale, phase: rand() * 6.28,
        farbe: farben[fi++ % farben.length],
      });
    };
    for (const o of map.objects) {
      const bodenY = terrain.heightAt(o.x, o.z) + o.y;
      const rot = (lx: number, lz: number): [number, number] => [
        o.x + (lx * Math.cos(o.ry) + lz * Math.sin(o.ry)) * o.s,
        o.z + (-lx * Math.sin(o.ry) + lz * Math.cos(o.ry)) * o.s,
      ];
      if (o.type === 'fahnenmast') {
        dazu(o.x, bodenY + 7.35 * o.s, o.z, 2.3 * o.s);
        dazu(o.x, bodenY + 6.55 * o.s, o.z, 1.5 * o.s);
      } else if (o.type === 'wimpelkette') {
        // 9 Wimpel an der durchhängenden Leine zwischen den Pfosten (±4,5)
        for (let i = 0; i < 9; i++) {
          const u = -4 + i;
          const [wx, wz] = rot(u, 0);
          const hang = 3.55 - (1 - (u / 4.5) ** 2) * 0.55;
          dazu(wx, bodenY + hang * o.s, wz, 0.85 * o.s);
        }
      } else if (o.type === 'galeone') {
        for (const [lx, ly, lz, s] of [
          [0, 18.6, 4.6, 1.9], [0, 20.4, -0.6, 2.3], [0, 16.4, -6.4, 1.6],
          [0, 7.6, -13.2, 2.0],
        ] as const) {
          const [wx, wz] = rot(lx, lz);
          dazu(wx, bodenY + ly * o.s, wz, s * o.s);
        }
      } else if (o.type === 'boot') {
        dazu(o.x, bodenY + 6.0 * o.s, o.z, 0.9 * o.s);
      } else if (o.type === 'marktstand-gross') {
        for (const lx of [-2.95, 2.95]) {
          const [wx, wz] = rot(lx, 1.95);
          dazu(wx, bodenY + 3.6 * o.s, wz, 0.8 * o.s);
        }
      } else if (o.type === 'leuchtturm') {
        dazu(o.x, bodenY + 16.6 * o.s, o.z, 1.4 * o.s);
      } else if (o.type === 'kai') {
        // Wimpel am Kai-Laternenpfahl (lokal x=2,6, z=0)
        const [wx, wz] = rot(2.6, 0);
        dazu(wx, bodenY + 4.35 * o.s, wz, 0.75 * o.s);
      }
    }
  }

  private meerBauen(): void {
    // Eine große Wasserfläche westlich des Kais; Shader-Wellen, organische
    // Uferlinie am Strand (Noise, v1.1.3 – vorher endete die Plane in
    // einer geraden Linie bei x=-80), Schaumsaum + weiches Alpha an der
    // Uferlinie, Ausblenden an Nord/Süd/West in den Nebel. Nur im
    // Kai-Bereich (z -488..-644, 13 Segmente à 12 m ab x=-79) bleibt die
    // Wasserlinie gerade an der Kaimauer (Westfläche x≈-82,5): Dort ist
    // sie baulich richtig und das Wasser reicht bis an den Kai.
    // Die Plane reicht dafür 22 m weiter nach Osten (bis x=-58), damit
    // die Uferlinie am Strand landeinwärts wandern kann; östlich der
    // Linie ist Alpha 0 (nur Fragment-Kosten auf dem schmalen Streifen).
    this.meerMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color(0x123240) },
          uShallow: { value: new THREE.Color(0x24586e) },
          uSky: { value: new THREE.Color(0x9fb8c4) },
          uNacht: { value: 0 },
        },
      ]),
      vertexShader: `
        varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uNacht;
        uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky;
        varying vec3 vWorld;
        #include <fog_pars_fragment>
        float wave(vec2 p) {
          return sin(p.x * 0.55 + uTime * 1.15) * 0.5
               + sin(p.y * 0.85 - uTime * 1.5 + sin(p.x * 0.3) * 1.4) * 0.35
               + sin((p.x + p.y) * 1.7 + uTime * 2.3) * 0.15;
        }
        float meerHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float meerNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(meerHash(i), meerHash(i + vec2(1.0, 0.0)), u.x),
                     mix(meerHash(i + vec2(0.0, 1.0)),
                         meerHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        void main() {
          vec2 p = vWorld.xz;
          float w = wave(p);
          float sparkle = smoothstep(0.82, 0.99, wave(p * 2.6 + 4.7));
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.0);
          vec3 col = mix(uDeep, uShallow, 0.42 + w * 0.32);
          col = mix(col, uSky, fresnel * 0.28);
          col += vec3(1.0, 0.95, 0.82) * sparkle * (0.04 + fresnel * 0.12) * (1.0 - uNacht * 0.8);
          // Organische Uferlinie (v1.1.3): x-Position der Wasserlinie
          // wandert per Noise (drei Skalen, ~-94..-78) statt gerade bei
          // x=-80 zu enden. Im Kai-Bereich (z -488..-644) blendet sie
          // auf die gerade Kaimauer-Linie x=-81,6 (Wasser bis an den
          // Kai, Alpha erst unter dem Kai-Deck 0); an den Kai-Enden
          // läuft sie über ~20 m weich in die Strandlinie über.
          float strandX = -86.0
            + (meerNoise(vec2(p.y * 0.011, 3.7)) - 0.5) * 20.0
            + (meerNoise(vec2(p.y * 0.043, 9.2)) - 0.5) * 7.0
            + (meerNoise(vec2(p.y * 0.13, 5.1)) - 0.5) * 2.4;
          float kaiMaske = smoothstep(-668.0, -644.0, p.y)
            * (1.0 - smoothstep(-488.0, -464.0, p.y));
          float uferX = mix(strandX, -81.6, kaiMaske);
          // Abstand zur Uferlinie: positiv = im Wasser (westlich).
          float uferDist = uferX - p.x;
          // Flachwasser nahe der Linie heller/türkiser (Strand), am Kai
          // nur schwach (dort ist das Wasser an der Mauer tief).
          float flach = (1.0 - smoothstep(0.0, 9.0, uferDist)) * (1.0 - kaiMaske * 0.75);
          col = mix(col, vec3(0.30, 0.55, 0.58), flach * 0.45);
          // Schaumsaum an der Uferlinie: zwei versetzte, langsam
          // anrollende Bänder, per Noise aufgebrochen (kein gleichmäßiger
          // weißer Strich). Am Kai schmaler/schwächer (Mauer-Schaum).
          float schaumNoise = meerNoise(p * vec2(0.55, 0.9) + vec2(uTime * 0.12, 0.0));
          float rollen = 0.5 + 0.5 * sin(uTime * 0.85 - uferDist * 1.15
            + schaumNoise * 5.0 + p.y * 0.05);
          float saumBreite = mix(3.6, 1.4, kaiMaske);
          float saum = (1.0 - smoothstep(0.0, saumBreite, uferDist))
            * smoothstep(-0.8, 0.35, uferDist);
          float schaum = saum * (0.30 + 0.70 * rollen)
            * smoothstep(0.32, 0.72, schaumNoise + rollen * 0.25);
          // Wellenbrecher-Linie (x ~ -126) wie bisher.
          float brecher = (1.0 - smoothstep(2.0, 7.0, abs(p.x + 126.0)))
            * (0.5 + 0.5 * sin(uTime * 1.3 - p.y * 0.4 + w * 5.0));
          col = mix(col, vec3(0.93),
            clamp(schaum * mix(0.75, 0.45, kaiMaske) + brecher * 0.28, 0.0, 0.8));
          col *= 1.0 - uNacht * 0.82;
          // Alpha weich an der Uferlinie ausblenden (Strand: ~6 m Rampe,
          // Kai: schmal, voll deckend bis an die Kaimauer) plus
          // Nord/Süd-Ränder in den Nebel. Keine Plane-Kante sichtbar:
          // Alpha ist 0, lange bevor die Plane bei x=-58 endet.
          float alpha = 0.9;
          alpha *= smoothstep(-797.0, -755.0, p.y) * (1.0 - smoothstep(-385.0, -335.0, p.y));
          alpha *= smoothstep(mix(-3.2, -0.55, kaiMaske),
                              mix(3.0, 0.75, kaiMaske), uferDist);
          gl_FragColor = vec4(col, alpha);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    // 382 statt 360 m breit, Mitte 11 m östlich: Westkante bleibt bei
    // x=-440, Ostkante bei x=-58 (Uferlinie max. ~-78, Alpha dort 0).
    const geo = new THREE.PlaneGeometry(382, 470);
    geo.rotateX(-Math.PI / 2);
    this.meer = new THREE.Mesh(geo, this.meerMat);
    this.meer.position.set(-249, MEER_Y, -562);
    this.meer.renderOrder = 2;
    this.meer.name = 'salzbucht-meer';
    this.gruppe.add(this.meer);
  }

  private booteBauen(rand: () => number): void {
    // Schaukelnde Fischerboote aus der Katalog-Geometrie (Texturen bleiben),
    // je Boot 1 Mesh pro Material-Slot, nur in Hafen-Nähe sichtbar.
    const stellen: [number, number, number, number][] = [
      [-93, -492, 0.4, 0], [-94, -642, 2.9, 0], [-108, -562, 1.2, 1],
    ];
    for (const [x, z, yaw, drift] of stellen) {
      const group = new THREE.Group();
      const byMat = new Map<string, THREE.BufferGeometry[]>();
      for (const part of buildGeometry('boot')) {
        const arr = byMat.get(part.materialKey) ?? [];
        arr.push(part.geometry.clone());
        byMat.set(part.materialKey, arr);
      }
      for (const [matKey, geos] of byMat) {
        const g = mergeGeometries(geos, false);
        for (const gg of geos) gg.dispose();
        if (!g) continue;
        const mesh = new THREE.Mesh(g, this.materialFn(matKey));
        mesh.castShadow = true;
        group.add(mesh);
      }
      group.scale.setScalar(0.62);
      group.position.set(x, MEER_Y - 0.55, z);
      group.rotation.y = yaw;
      this.gruppe.add(group);
      this.boote.push({ group, x, z, yaw, phase: rand() * 6.28, drift });
    }
  }

  /**
   * Fahrende Galeone (Katalog-Geometrie 'galeone', Segel/Takelage schon
   * enthalten): Material-Slots wie bei den Booten gemergt (planks/plain/
   * emissive/glas = 4 Draw Calls) + 1 gemergte Flaggen-Mesh (Mast- +
   * Heckflaggen, farbige Wimpel) + 1 Kielwasser-Fläche. Fährt in update()
   * langsam eine Ellipsen-Route westlich der festen Galeonen/Kais
   * (Mitte -168/-590, Radien 38/135 m) und schaukelt; nur in Hafen-Nähe
   * sichtbar. Keine Kollision (Route liegt frei im Meer, x <= -130).
   */
  private schiffBauen(): void {
    const group = new THREE.Group();
    const byMat = new Map<string, THREE.BufferGeometry[]>();
    for (const part of buildGeometry('galeone')) {
      const arr = byMat.get(part.materialKey) ?? [];
      arr.push(part.geometry.clone());
      byMat.set(part.materialKey, arr);
    }
    for (const [matKey, geos] of byMat) {
      const g = mergeGeometries(geos, false);
      for (const gg of geos) gg.dispose();
      if (!g) continue;
      const mesh = new THREE.Mesh(g, this.materialFn(matKey));
      mesh.castShadow = true;
      group.add(mesh);
    }
    // Flaggen an den drei Mastspitzen + Heckflagge: ein gemergtes Mesh,
    // Vertex-Farben je Flagge, flattert als Ganzes leicht (update()).
    const flaggenTeile: THREE.BufferGeometry[] = [];
    const flaggenDef: [number, number, number, number, number][] = [
      // [x, y, z, Skala, Farbe] – Mastspitzen der Galeone + Heck
      [0, 20.2, 4.6, 2.0, 0xa63a3a], [0, 22.0, -0.6, 2.5, 0xc9a227],
      [0, 18.0, -6.4, 1.7, 0x2e5f7a], [0, 8.9, -13.1, 2.2, 0xa63a3a],
    ];
    for (const [fx, fy, fz, fs, farbe] of flaggenDef) {
      const g = wimpelGeo();
      const c = new THREE.Color(farbe);
      const attr = g.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) attr.setXYZ(i, c.r, c.g, c.b);
      g.scale(fs, fs, fs);
      g.rotateY(Math.PI / 2); // Spitze nach achtern (Fahrtwind)
      g.translate(fx, fy, fz);
      flaggenTeile.push(g);
    }
    const flaggenGeo = merged(flaggenTeile);
    this.schiffFlaggen = new THREE.Mesh(flaggenGeo, new THREE.MeshStandardMaterial({
      roughness: 0.9, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
    }));
    group.add(this.schiffFlaggen);
    group.scale.setScalar(1.05);
    group.visible = false;
    this.gruppe.add(group);
    this.schiff = group;
    // Kielwasser: weiche helle Fläche hinter dem Heck (1 Draw Call,
    // folgt Position/Kurs in update(), liegt flach auf dem Meer).
    const kielGeo = new THREE.PlaneGeometry(7.5, 34);
    kielGeo.rotateX(-Math.PI / 2);
    kielGeo.translate(0, 0, -26); // hinter dem Heck (Bug = +Z)
    this.schiffKielwasser = new THREE.Mesh(kielGeo, new THREE.MeshBasicMaterial({
      color: 0xdff2f8, transparent: true, opacity: 0.16,
      depthWrite: false, fog: true,
    }));
    this.schiffKielwasser.renderOrder = 3;
    this.schiffKielwasser.visible = false;
    this.gruppe.add(this.schiffKielwasser);
  }

  private strahlBauen(map: GameMap, terrain: Terrain): void {
    const lt = map.objects.find((o) => o.type === 'leuchtturm');
    if (!lt) return;
    const y = terrain.heightAt(lt.x, lt.z) + lt.y + 13.95 * lt.s;
    this.strahl = new THREE.Group();
    this.strahl.position.set(lt.x, y, lt.z);
    this.strahlMat = new THREE.MeshBasicMaterial({
      color: 0xffe9b8, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      fog: false,
    });
    for (const dir of [1, -1]) {
      const geo = new THREE.ConeGeometry(4.6, 85, 14, 1, true);
      geo.rotateZ(dir * Math.PI / 2);
      geo.translate(dir * 42.5, 0, 0);
      const cone = new THREE.Mesh(geo, this.strahlMat);
      cone.renderOrder = 4;
      this.strahl.add(cone);
    }
    this.strahl.visible = false;
    this.gruppe.add(this.strahl);
  }

  /** Punkt auf der Flusslinie bei Bogenlänge s (mit Wasserhöhe + Richtung). */
  private flussPunkt(s: number): { x: number; z: number; y: number; yaw: number } {
    const pts = this.flussPunkte;
    let rest = ((s % this.flussLaenge) + this.flussLaenge) % this.flussLaenge;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (rest <= len || i === pts.length - 1) {
        const t = len > 0 ? Math.min(1, rest / len) : 0;
        return {
          x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
          y: a.y + (b.y - a.y) * t,
          yaw: Math.atan2(b.x - a.x, b.z - a.z),
        };
      }
      rest -= len;
    }
    const p = pts[0];
    return { x: p.x, z: p.z, y: p.y, yaw: 0 };
  }

  update(dt: number, t: number, spieler: THREE.Vector3, nachtFaktor: number): void {
    if (!this.aktiv || !this.terrain) return;
    const px = spieler.x, pz = spieler.z;

    // --- Herden ---
    const meshSichtbar = new Map<THREE.InstancedMesh, boolean>();
    for (const herde of this.herden) {
      const dHerde = Math.hypot(herde.cx - px, herde.cz - pz);
      const nah = dHerde < 260;
      if (nah) meshSichtbar.set(herde.mesh, true);
      else if (!meshSichtbar.has(herde.mesh)) meshSichtbar.set(herde.mesh, false);
      const startIdx = (herde as Herde & { startIdx: number }).startIdx;
      if (!nah) {
        // Ferne Herde einmal auf Skala 0 setzen, damit sie nicht als
        // Standbild stehen bleibt, wenn eine andere Herde derselben Art
        // das gemeinsame Mesh sichtbar schaltet.
        if (herde.aktiv) {
          herde.aktiv = false;
          this.tmpQ.identity();
          for (let i = 0; i < herde.tiere.length; i++) {
            this.tmpM.compose(this.tmpV.set(herde.cx, -50, herde.cz),
              this.tmpQ, this.tmpS.setScalar(0.0001));
            herde.mesh.setMatrixAt(startIdx + i, this.tmpM);
          }
          herde.mesh.instanceMatrix.needsUpdate = true;
        }
        continue;
      }
      herde.aktiv = true;
      herde.tiere.forEach((tier, i) => {
        const dx = tier.x - px, dz = tier.z - pz;
        const dSpieler = Math.hypot(dx, dz);
        let speed = 0;
        if (dSpieler < herde.scheu) {
          // Flucht vom Spieler weg, aber in Herdengrenzen bleiben
          tier.yaw = Math.atan2(dx, dz);
          speed = herde.speed * 3.4;
          tier.wait = 1.2;
          tier.tx = tier.x + Math.sin(tier.yaw) * 9;
          tier.tz = tier.z + Math.cos(tier.yaw) * 9;
        } else if (tier.wait > 0) {
          tier.wait -= dt;
          tier.graze += dt;
        } else {
          const dtx = tier.tx - tier.x, dtz = tier.tz - tier.z;
          const dist = Math.hypot(dtx, dtz);
          if (dist < 0.7) {
            tier.wait = 2 + Math.random() * 5;
            const a = Math.random() * Math.PI * 2;
            const r = Math.sqrt(Math.random()) * herde.r;
            tier.tx = herde.cx + Math.sin(a) * r;
            tier.tz = herde.cz + Math.cos(a) * r;
          } else {
            tier.yaw = Math.atan2(dtx, dtz);
            speed = herde.speed;
          }
        }
        if (dSpieler < 1.7) {
          // Harter Mindestabstand auch für Herden: nie im Gesicht stehen,
          // selbst wenn das Herdengrenz-/Warteziel den Spieler kreuzt.
          const weg = Math.max(dSpieler, 0.001);
          tier.x = px + (dx / weg) * 1.7;
          tier.z = pz + (dz / weg) * 1.7;
          tier.yaw = Math.atan2(dx, dz);
          tier.wait = Math.max(tier.wait, 0.8);
          speed = Math.max(speed, herde.speed * 2.2);
        }
        if (speed > 0) {
          tier.x += Math.sin(tier.yaw) * speed * dt;
          tier.z += Math.cos(tier.yaw) * speed * dt;
          // Weich in der Herdenfläche halten
          const dcx = tier.x - herde.cx, dcz = tier.z - herde.cz;
          const dc = Math.hypot(dcx, dcz);
          if (dc > herde.r + 14) {
            tier.x = herde.cx + (dcx / dc) * (herde.r + 14);
            tier.z = herde.cz + (dcz / dc) * (herde.r + 14);
          }
          tier.phase += dt * (4 + speed * 2.2);
        }
        const bob = speed > 0 ? Math.abs(Math.sin(tier.phase)) * 0.07 : 0;
        const grazePitch = speed === 0
          ? Math.max(0, Math.sin(tier.graze * 0.55)) * 0.16 : 0;
        const y = this.terrain!.groundAt(tier.x, tier.z);
        this.tmpE.set(grazePitch + (speed > 0 ? Math.sin(tier.phase) * 0.04 : 0),
          tier.yaw, 0, 'YXZ');
        this.tmpQ.setFromEuler(this.tmpE);
        this.tmpM.compose(
          this.tmpV.set(tier.x, y + bob, tier.z), this.tmpQ,
          this.tmpS.setScalar(tier.scale));
        herde.mesh.setMatrixAt(startIdx + i, this.tmpM);
      });
      herde.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const [mesh, vis] of meshSichtbar) mesh.visible = vis;

    // --- Vögel ---
    if (this.vogelMesh) {
      let sichtbar = false;
      this.voegel.forEach((v, i) => {
        const a = t * v.speed + v.phase;
        const x = v.cx + Math.cos(a) * v.r;
        const z = v.cz + Math.sin(a) * v.r;
        const nah = Math.hypot(x - px, z - pz) < 320;
        if (nah) sichtbar = true;
        const y = this.terrain!.heightAt(x, z) + v.h + Math.sin(t * 0.7 + v.phase) * 2.4;
        const flap = 0.72 + Math.sin(t * 7 + v.phase * 3) * 0.38;
        this.tmpE.set(0, Math.atan2(-Math.sin(a) * Math.sign(v.speed),
          Math.cos(a) * Math.sign(v.speed)) + Math.PI / 2,
          Math.sin(t * 0.9 + v.phase) * 0.22, 'YXZ');
        this.tmpQ.setFromEuler(this.tmpE);
        const s = nah ? v.scale : 0.0001;
        this.tmpM.compose(this.tmpV.set(x, y, z), this.tmpQ,
          this.tmpS.set(s * flap, s, s));
        this.vogelMesh!.setMatrixAt(i, this.tmpM);
      });
      this.vogelMesh.visible = sichtbar;
      this.vogelMesh.instanceMatrix.needsUpdate = true;
    }

    // --- Fische ---
    if (this.fischMesh) {
      let sichtbar = false;
      this.fische.forEach((f, i) => {
        f.sprung -= dt;
        if (f.sprung <= 0 && f.sprungT <= 0) { f.sprungT = 0.85; f.sprung = 5 + Math.random() * 16; }
        let x = 0, z = 0, y = 0, yaw = 0;
        if (f.art === 'fluss') {
          f.s += f.speed * dt;
          const p = this.flussPunkt(f.s);
          const quer = Math.sin(t * 0.6 + f.phase) * 2.2;
          x = p.x + Math.cos(p.yaw) * quer;
          z = p.z - Math.sin(p.yaw) * quer;
          y = p.y - 0.24;
          yaw = p.yaw + (f.speed < 0 ? Math.PI : 0);
        } else {
          f.s += f.speed * dt;
          x = f.cx + Math.cos(f.s) * f.r;
          z = f.cz + Math.sin(f.s) * f.r * 1.35;
          y = f.y + Math.sin(t * 1.3 + f.phase) * 0.08;
          yaw = Math.atan2(-Math.sin(f.s) * Math.sign(f.speed),
            Math.cos(f.s) * 1.35 * Math.sign(f.speed)) + Math.PI / 2;
        }
        let pitch = Math.sin(t * 6 + f.phase) * 0.08;
        if (f.sprungT > 0) {
          f.sprungT -= dt;
          const u = 1 - Math.max(0, f.sprungT) / 0.85; // 0..1 Sprungbogen
          y += Math.sin(u * Math.PI) * 0.85;
          pitch = (0.5 - u) * 1.5;
        }
        const nah = Math.hypot(x - px, z - pz) < 190;
        if (nah) sichtbar = true;
        this.tmpE.set(pitch, yaw, Math.sin(t * 7 + f.phase) * 0.18, 'YXZ');
        this.tmpQ.setFromEuler(this.tmpE);
        const s = nah ? 1.15 : 0.0001;
        this.tmpM.compose(this.tmpV.set(x, y, z), this.tmpQ, this.tmpS.setScalar(s));
        this.fischMesh!.setMatrixAt(i, this.tmpM);
      });
      this.fischMesh.visible = sichtbar;
      this.fischMesh.instanceMatrix.needsUpdate = true;
    }

    // --- Falter/Libellen um den Spieler ---
    if (this.falterMesh) {
      const tag = nachtFaktor < 0.55;
      this.falterMesh.visible = tag;
      if (tag) {
        this.falter.forEach((f, i) => {
          if (Math.hypot(f.x - px, f.z - pz) > 86 || (f.x === 0 && f.z === 0)) {
            const a = Math.random() * Math.PI * 2;
            const r = 8 + Math.random() * 46;
            f.x = px + Math.sin(a) * r;
            f.z = pz + Math.cos(a) * r;
          }
          const tempo = f.libelle ? 1.5 : 0.5;
          const x = f.x + Math.sin(t * tempo + f.phase) * (f.libelle ? 7.5 : 4.6);
          const z = f.z + Math.cos(t * tempo * 0.83 + f.phase * 1.3) * (f.libelle ? 7.5 : 4.6);
          const y = this.terrain!.groundAt(x, z)
            + (f.libelle ? 1.1 : 1.6) + Math.sin(t * 1.7 + f.phase) * 0.55;
          const flap = 0.35 + Math.abs(Math.sin(t * (f.libelle ? 30 : 17) + f.phase)) * 0.75;
          this.tmpE.set(0, Math.atan2(Math.cos(t * tempo + f.phase),
            -Math.sin(t * tempo * 0.83 + f.phase * 1.3)), 0, 'YXZ');
          this.tmpQ.setFromEuler(this.tmpE);
          this.tmpM.compose(this.tmpV.set(x, y, z), this.tmpQ,
            this.tmpS.set(f.scale * flap, f.scale, f.scale * (f.libelle ? 1.7 : 1)));
          this.falterMesh!.setMatrixAt(i, this.tmpM);
        });
        this.falterMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // --- Wimpel/Fahnen im Wind (Wind aus West, Böen) ---
    if (this.flaggenMesh) {
      let sichtbar = false;
      const boe = 0.75 + Math.sin(t * 0.6) * 0.25;
      this.flaggen.forEach((f, i) => {
        const nah = Math.hypot(f.x - px, f.z - pz) < 240;
        if (nah) sichtbar = true;
        const yaw = Math.PI / 2 + Math.sin(t * 1.8 + f.phase) * 0.42 * boe;
        const pitch = Math.sin(t * 3.1 + f.phase * 2) * 0.16 * boe - 0.06;
        this.tmpE.set(0, yaw, pitch, 'YXZ');
        this.tmpQ.setFromEuler(this.tmpE);
        const s = nah ? f.scale : 0.0001;
        this.tmpM.compose(this.tmpV.set(f.x, f.y, f.z), this.tmpQ,
          this.tmpS.set(s, s, s));
        this.flaggenMesh!.setMatrixAt(i, this.tmpM);
      });
      this.flaggenMesh.visible = sichtbar;
      this.flaggenMesh.instanceMatrix.needsUpdate = true;
    }

    // --- Meer + Boote + Leuchtturm-Strahl (nur Hafen-Nähe) ---
    const hafenNah = Math.hypot(HAFEN_MITTE.x - px, HAFEN_MITTE.z - pz) < 500;
    if (this.meer && this.meerMat) {
      this.meer.visible = hafenNah;
      if (hafenNah) {
        this.meerMat.uniforms.uTime.value = t;
        this.meerMat.uniforms.uNacht.value = nachtFaktor;
      }
    }
    for (const boot of this.boote) {
      const nah = Math.hypot(boot.x - px, boot.z - pz) < 300;
      boot.group.visible = nah;
      if (!nah) continue;
      const driftZ = boot.drift ? Math.sin(t * 0.045 + boot.phase) * 26 : 0;
      boot.group.position.set(
        boot.x + Math.sin(t * 0.5 + boot.phase) * 0.35,
        MEER_Y - 0.55 + Math.sin(t * 1.15 + boot.phase) * 0.14,
        boot.z + driftZ);
      boot.group.rotation.set(
        Math.sin(t * 0.9 + boot.phase) * 0.045,
        boot.yaw + (boot.drift ? Math.cos(t * 0.045 + boot.phase) * 0.5 : 0),
        Math.sin(t * 1.25 + boot.phase * 1.7) * 0.06);
    }
    // --- Fahrende Galeone: Ellipsen-Route im Meer westlich des Kais ---
    if (this.schiff) {
      // ~3,2 m/s Fahrt; Parameter läuft auch bei ausgeblendetem Schiff
      // weiter, damit es bei Rückkehr nicht an derselben Stelle steht.
      this.schiffU += dt * 0.034;
      const u = this.schiffU;
      const sx = -168 + Math.cos(u) * 38;
      const sz = -590 + Math.sin(u) * 135;
      const nah = Math.hypot(sx - px, sz - pz) < 480 && hafenNah;
      this.schiff.visible = nah;
      if (this.schiffKielwasser) this.schiffKielwasser.visible = nah;
      if (nah) {
        // Kurs aus der Routen-Tangente (Bug zeigt lokal +Z)
        const yaw = Math.atan2(-Math.sin(u) * 38, Math.cos(u) * 135);
        const y = MEER_Y - 0.84 + Math.sin(t * 0.55) * 0.16;
        this.schiff.position.set(sx, y, sz);
        // Schaukeln: Rollen (mit leichter Krängung zur Kurven-Innenseite)
        // + Stampfen, langsam und schwer wie ein Großschiff.
        this.schiff.rotation.set(
          Math.sin(t * 0.42 + 1.3) * 0.016,
          yaw,
          0.028 + Math.sin(t * 0.5) * 0.022);
        if (this.schiffFlaggen) {
          // Klein halten: Rotation um den Schiffsmittelpunkt, sonst
          // wandern die Flaggen von den Mastspitzen weg.
          this.schiffFlaggen.rotation.y = Math.sin(t * 2.1) * 0.04
            + Math.sin(t * 3.7) * 0.015;
        }
        if (this.schiffKielwasser) {
          this.schiffKielwasser.position.set(sx, MEER_Y + 0.05, sz);
          this.schiffKielwasser.rotation.y = yaw;
        }
      }
    }
    if (this.strahl && this.strahlMat) {
      const an = nachtFaktor > 0.25
        && Math.hypot(this.strahl.position.x - px, this.strahl.position.z - pz) < 520;
      this.strahl.visible = an;
      if (an) {
        this.strahl.rotation.y = t * 0.32;
        this.strahlMat.opacity = 0.13 * Math.min(1, (nachtFaktor - 0.25) / 0.5);
      }
    }
  }
}
