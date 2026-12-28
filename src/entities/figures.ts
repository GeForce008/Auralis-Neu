// Auralis Neu – Figuren aus Primitiven: Spieler/NPCs mit Umhang, prozeduraler
// Laufanimation (Beine/Arme schwingen), Namensschild + HP-Balken als Sprites.
// Draw-Call-sparsam: Rumpf/Kopf/Umhang sind EIN gemergtes Mesh, nur Glieder
// sind einzeln (für die Animation). Front der Figur ist lokal +Z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const plainMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: true });
/** Facettiertes Material für die v0.5.0-Modelle (Fell/Borsten/Knochen/Holz). */
const flatMat = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, vertexColors: true, flatShading: true });

function tinted(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function box(w: number, h: number, d: number, hex: number, x = 0, y = 0, z = 0,
             rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return tinted(g, hex);
}
function sph(r: number, hex: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 12, 10);
  g.scale(sx, sy, sz); g.translate(x, y, z);
  return tinted(g, hex);
}
function cyl(rt: number, rb: number, h: number, hex: number, x = 0, y = 0, z = 0,
             rx = 0, rz = 0, seg = 10): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return tinted(g, hex);
}
function cone(r: number, h: number, hex: number, x = 0, y = 0, z = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, 10);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return tinted(g, hex);
}

function mergedMesh(parts: THREE.BufferGeometry[], mat: THREE.Material = plainMat): THREE.Mesh {
  const geo = mergeGeometries(parts, false);
  if (!geo) throw new Error('Figuren-Geometrie konnte nicht gemergt werden');
  for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  return mesh;
}

export interface Figure {
  group: THREE.Group;
  legL: THREE.Group; legR: THREE.Group;
  armL: THREE.Group; armR: THREE.Group;
  body: THREE.Group;
  /** Schwert-Gruppe an der rechten Hand (nur Spieler/Gegner mit Waffe). */
  weapon: THREE.Group | null;
  phase: number;
}

export type HutArt =
  | 'keiner' | 'kappe' | 'strohhut' | 'spitzhut' | 'helm' | 'kapitaenshut'
  | 'muetze' | 'krone' | 'kopftuch' | 'federhut';
export type RuestungsArt = 'keine' | 'leder' | 'kette' | 'platte';
export type WerkzeugArt =
  | 'keines' | 'hammer' | 'axt' | 'angel' | 'bogen' | 'stab' | 'speer'
  | 'dolch' | 'sichel' | 'schaufel' | 'krug' | 'beutel' | 'buch' | 'laterne';
export type FrisurArt = 'kurz' | 'lang' | 'zopf' | 'dutt' | 'glatze';

export interface FigureStyle {
  skin: number; shirt: number; pants: number; cloak: number;
  hair: number; scale?: number; weapon?: boolean; hood?: boolean;
  /** false = Arme fest in den Rumpf gemergt (3 statt 5 Meshes, v0.9.0
   *  Draw-Call-Budget bei vielen NPCs; Laufanimation über Beine/Körper). */
  arme?: boolean;
  // v1.0.0 (Strang A): Rollen-Aussehen, alles in vorhandene Meshes gemergt
  // (keine zusätzlichen Draw Calls außer beweglichen Armen mit Werkzeug).
  hut?: HutArt;
  hutFarbe?: number;
  /** Kapuze (wie hood, neuer Name für Rollen-Stile). */
  kapuze?: boolean;
  ruestung?: RuestungsArt;
  ruestungFarbe?: number;
  /** Werkzeug/Waffe in der rechten Hand (erzwingt bewegliche Arme). */
  werkzeug?: WerkzeugArt;
  werkzeugFarbe?: number;
  /** Rundschild am linken Arm. */
  schild?: boolean;
  schildFarbe?: number;
  frisur?: FrisurArt;
  bart?: 'keiner' | 'kurz' | 'lang';
  bartFarbe?: number;
  /** Schürze vor dem Rumpf (Schmied/Wirtin/Händler). */
  schuerze?: boolean;
  schuerzeFarbe?: number;
  /** Gesichtsmaske (Bandit). */
  maske?: boolean;
  /** Goldkette mit Medaillon (Bürgermeisterin/Händler). */
  kette?: boolean;
  /** false = kein Umhang (Arbeiter/Bauern tragen keinen). Standard: true. */
  umhangAn?: boolean;
  /** Körperbreite als Faktor (0,9 schmal … 1,18 kräftig). */
  breite?: number;
}

export function makeFigure(style: FigureStyle): Figure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // Rumpf: Torso (Kapsel-artig aus Zylinder+Kugel), Gürtel, Kopf, Haar/Haube, Umhang
  const torsoParts: THREE.BufferGeometry[] = [
    cyl(0.26, 0.34, 0.78, style.shirt, 0, 1.18, 0),
    sph(0.27, style.shirt, 0, 1.55, 0, 1.15, 0.62, 0.95),          // Schultern
    cyl(0.35, 0.36, 0.16, 0x4a3826, 0, 0.86, 0),                   // Gürtel
    box(0.16, 0.12, 0.06, 0xc9a227, 0, 0.86, 0.35),                // Schnalle
    sph(0.235, style.skin, 0, 1.86, 0),                            // Kopf
    sph(0.05, style.skin, 0, 1.83, 0.23),                          // Nase
    sph(0.032, 0x241a12, -0.085, 1.9, 0.215),                      // Augen
    sph(0.032, 0x241a12, 0.085, 1.9, 0.215),
  ];
  if (style.umhangAn !== false) {
    torsoParts.push(
      box(0.72, 1.15, 0.09, style.cloak, 0, 1.05, -0.34, 0.13),    // Umhang
      box(0.6, 0.18, 0.3, style.cloak, 0, 1.62, -0.16, 0.2),       // Kragen
    );
  }
  // Rüstung über dem Hemd: Brustpanzer + Schulterstücke
  if (style.ruestung && style.ruestung !== 'keine') {
    const rf = style.ruestungFarbe
      ?? (style.ruestung === 'leder' ? 0x7a5636 : style.ruestung === 'kette' ? 0x8a919c : 0xb9c2cc);
    torsoParts.push(cyl(0.295, 0.36, 0.62, rf, 0, 1.28, 0));
    torsoParts.push(sph(0.28, rf, 0, 1.56, 0, 1.22, 0.6, 1.0));
    if (style.ruestung !== 'leder') {
      torsoParts.push(sph(0.15, rf, -0.42, 1.56, 0, 1, 0.8, 1));   // Schulterstücke
      torsoParts.push(sph(0.15, rf, 0.42, 1.56, 0, 1, 0.8, 1));
    }
    if (style.ruestung === 'platte') {
      torsoParts.push(box(0.1, 0.44, 0.05, 0xc9a227, 0, 1.3, 0.32)); // Goldzier
    }
  }
  if (style.schuerze) {
    const sf = style.schuerzeFarbe ?? 0x9a8a72;
    torsoParts.push(box(0.44, 0.72, 0.05, sf, 0, 1.12, 0.3, 0.06)); // Schürze
    torsoParts.push(box(0.46, 0.08, 0.05, sf, 0, 1.5, 0.27));       // Brustlatz
  }
  if (style.kette) {
    torsoParts.push(tor(0.2, 0.028, 0xc9a227, 0, 1.52, 0.1, 1.15)); // Goldkette
    torsoParts.push(sph(0.07, 0xe8c84a, 0, 1.34, 0.31, 1, 1.2, 0.45)); // Medaillon
  }
  if (style.maske) {
    torsoParts.push(sph(0.24, 0x2e2a26, 0, 1.74, 0.05, 0.95, 0.58, 0.95));
  }
  if (style.bart && style.bart !== 'keiner' && !style.maske) {
    const bf = style.bartFarbe ?? style.hair;
    if (style.bart === 'lang') {
      torsoParts.push(cone(0.17, 0.52, bf, 0, 1.48, 0.16, Math.PI - 0.25));
      torsoParts.push(sph(0.19, bf, 0, 1.72, 0.1, 1, 0.75, 0.9));
    } else {
      torsoParts.push(sph(0.2, bf, 0, 1.7, 0.08, 1, 0.72, 0.92));
    }
  }
  const kapuze = style.hood || style.kapuze;
  const hut = style.hut && style.hut !== 'keiner' ? style.hut : null;
  if (kapuze) {
    torsoParts.push(sph(0.28, style.cloak, 0, 1.92, -0.05, 1, 1.05, 1));
    torsoParts.push(cone(0.2, 0.4, style.cloak, 0, 2.12, -0.16, -0.5));
  } else {
    const frisur = style.frisur ?? 'kurz';
    if (frisur !== 'glatze' && !hut) {
      torsoParts.push(sph(0.245, style.hair, 0, 1.93, -0.045, 1, 0.88, 1)); // Haar
    }
    if (frisur === 'lang') {
      torsoParts.push(box(0.4, 0.62, 0.14, style.hair, 0, 1.62, -0.2, 0.08));
      torsoParts.push(sph(0.245, style.hair, 0, 1.93, -0.045, 1, 0.88, 1));
    } else if (frisur === 'zopf') {
      torsoParts.push(seg([0, 1.98, -0.2], [0.06, 1.42, -0.34], 0.075, 0.045, style.hair));
      torsoParts.push(sph(0.245, style.hair, 0, 1.93, -0.045, 1, 0.88, 1));
    } else if (frisur === 'dutt') {
      torsoParts.push(sph(0.13, style.hair, 0, 2.14, -0.08));
      torsoParts.push(sph(0.245, style.hair, 0, 1.93, -0.045, 1, 0.88, 1));
    }
    if (hut) {
      const hf = style.hutFarbe ?? style.cloak;
      if (hut === 'kappe') {
        torsoParts.push(sph(0.25, hf, 0, 1.98, -0.02, 1, 0.72, 1));
        torsoParts.push(box(0.34, 0.04, 0.24, hf, 0, 1.97, 0.26, 0.15)); // Schirm
      } else if (hut === 'strohhut') {
        torsoParts.push(cyl(0.44, 0.46, 0.035, hf, 0, 2.0, 0, 0, 0, 14));
        torsoParts.push(sph(0.24, hf, 0, 2.04, 0, 1, 0.75, 1));
      } else if (hut === 'spitzhut') {
        torsoParts.push(cyl(0.42, 0.44, 0.035, hf, 0, 2.0, 0, 0, 0, 14));
        torsoParts.push(cone(0.26, 0.78, hf, 0.03, 2.38, -0.03, -0.16, 0.1));
        torsoParts.push(sph(0.06, 0xe8c84a, 0.1, 2.72, -0.1));     // Spitze
      } else if (hut === 'helm') {
        torsoParts.push(sph(0.27, hf, 0, 1.96, -0.02, 1, 0.92, 1));
        torsoParts.push(cyl(0.28, 0.29, 0.08, hf, 0, 1.94, -0.01, 0, 0, 12));
        torsoParts.push(box(0.07, 0.22, 0.04, hf, 0, 1.84, 0.24)); // Nasenschutz
        torsoParts.push(box(0.05, 0.16, 0.5, 0x9c3b32, 0, 2.2, -0.02)); // Helmbusch
      } else if (hut === 'kapitaenshut') {
        torsoParts.push(cyl(0.36, 0.38, 0.04, hf, 0, 2.0, 0, 0, 0, 14));
        torsoParts.push(cyl(0.23, 0.26, 0.22, hf, 0, 2.1, 0, 0, 0, 12));
        torsoParts.push(cyl(0.265, 0.275, 0.06, 0xc9a227, 0, 2.02, 0, 0, 0, 12));
        torsoParts.push(sph(0.05, 0xe8c84a, 0, 2.12, 0.25));
      } else if (hut === 'muetze') {
        torsoParts.push(sph(0.255, hf, 0, 1.97, -0.02, 1, 0.8, 1));
        torsoParts.push(cyl(0.26, 0.26, 0.09, hf, 0, 1.93, 0, 0, 0, 12));
      } else if (hut === 'krone') {
        torsoParts.push(cyl(0.24, 0.25, 0.14, 0xe8c84a, 0, 2.06, 0, 0, 0, 12));
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          torsoParts.push(cone(0.05, 0.18, 0xe8c84a,
            Math.cos(a) * 0.21, 2.2, Math.sin(a) * 0.21));
        }
        torsoParts.push(sph(0.045, 0xb03030, 0, 2.06, 0.25));      // Edelstein
      } else if (hut === 'kopftuch') {
        torsoParts.push(sph(0.26, hf, 0, 1.95, -0.03, 1, 0.95, 1));
        torsoParts.push(sph(0.09, hf, 0.2, 2.08, -0.05));          // Knoten
        torsoParts.push(box(0.34, 0.4, 0.08, hf, 0, 1.66, -0.24, 0.1));
      } else if (hut === 'federhut') {
        torsoParts.push(cyl(0.4, 0.42, 0.035, hf, 0, 2.0, 0, 0, 0.06, 14));
        torsoParts.push(sph(0.24, hf, 0, 2.05, 0, 1, 0.8, 1));
        torsoParts.push(seg([0.2, 2.08, -0.05], [0.42, 2.48, -0.18], 0.045, 0.015, 0xd8d2c2)); // Feder
      }
    }
  }
  body.add(mergedMesh(torsoParts));

  function limb(x: number, y: number, parts: THREE.BufferGeometry[]): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.add(mergedMesh(parts));
    body.add(pivot);
    return pivot;
  }
  // Beine (Pivot an der Hüfte, Geometrie hängt nach unten)
  const legL = limb(-0.16, 0.82, [
    cyl(0.11, 0.09, 0.72, style.pants, 0, -0.36, 0),
    box(0.17, 0.11, 0.3, 0x3d2c1e, 0, -0.76, 0.06),                // Stiefel
  ]);
  const legR = limb(0.16, 0.82, [
    cyl(0.11, 0.09, 0.72, style.pants, 0, -0.36, 0),
    box(0.17, 0.11, 0.3, 0x3d2c1e, 0, -0.76, 0.06),
  ]);
  // Arme (Pivot an der Schulter) – oder fest gemergt (arme: false).
  // Werkzeug/Schild werden in die Arm-Meshes gemergt (kein Extra-Draw-Call),
  // erzwingen aber bewegliche Arme, damit sie mit der Hand schwingen.
  const hatWerkzeug = !!style.werkzeug && style.werkzeug !== 'keines';
  let armL: THREE.Group, armR: THREE.Group;
  if (style.arme === false && !style.weapon && !hatWerkzeug && !style.schild) {
    body.add(mergedMesh([
      cyl(0.09, 0.075, 0.62, style.shirt, -0.44, 1.2, 0.04, 0.18, 0.1),
      sph(0.085, style.skin, -0.48, 0.86, 0.1),
      cyl(0.09, 0.075, 0.62, style.shirt, 0.44, 1.2, -0.04, -0.18, -0.1),
      sph(0.085, style.skin, 0.48, 0.86, -0.1),
    ]));
    armL = new THREE.Group(); armR = new THREE.Group(); // leere Pivots
  } else {
    const armLParts: THREE.BufferGeometry[] = [
      cyl(0.09, 0.075, 0.62, style.shirt, 0, -0.3, 0),
      sph(0.085, style.skin, 0, -0.66, 0),
    ];
    if (style.schild) {
      const sf = style.schildFarbe ?? 0x2e4a7a;
      armLParts.push(
        cyl(0.34, 0.34, 0.05, sf, -0.14, -0.5, 0.14, Math.PI / 2, 0, 14),
        tor(0.34, 0.03, 0x9aa2ac, -0.14, -0.5, 0.17),
        sph(0.1, 0xb9c2cc, -0.14, -0.5, 0.19, 1, 1, 0.6),          // Buckel
        box(0.1, 0.52, 0.03, 0xd8d2c2, -0.14, -0.5, 0.18),         // Wappenkreuz
        box(0.52, 0.1, 0.03, 0xd8d2c2, -0.14, -0.5, 0.18),
      );
    }
    armL = limb(-0.4, 1.5, armLParts);
    const armRParts: THREE.BufferGeometry[] = [
      cyl(0.09, 0.075, 0.62, style.shirt, 0, -0.3, 0),
      sph(0.085, style.skin, 0, -0.66, 0),
    ];
    if (hatWerkzeug) armRParts.push(...werkzeugTeile(style.werkzeug!, style.werkzeugFarbe));
    armR = limb(0.4, 1.5, armRParts);
  }

  let weapon: THREE.Group | null = null;
  if (style.weapon) {
    weapon = new THREE.Group();
    weapon.position.set(0, -0.66, 0.05);
    weapon.add(mergedMesh([
      cyl(0.03, 0.03, 0.24, 0x4a3826, 0, 0.02, 0),                 // Griff
      box(0.24, 0.05, 0.07, 0xc9a227, 0, 0.16, 0),                 // Parierstange
      box(0.045, 0.95, 0.11, 0xc7d0da, 0, 0.66, 0),                // Klinge
      cone(0.055, 0.18, 0xc7d0da, 0, 1.22, 0),
    ]));
    weapon.rotation.x = 0.5;
    armR.add(weapon);
  }

  const s = style.scale ?? 1;
  group.scale.set(s * (style.breite ?? 1), s, s);
  return { group, legL, legR, armL, armR, body, weapon, phase: Math.random() * Math.PI * 2 };
}

/** Werkzeug in der rechten Hand (lokal zum Arm-Pivot, Hand bei y=-0,66). */
function werkzeugTeile(art: WerkzeugArt, farbe?: number): THREE.BufferGeometry[] {
  const holz = 0x7a5a38, eisen = farbe ?? 0x9aa2ac;
  switch (art) {
    case 'hammer': return [
      cyl(0.03, 0.035, 0.52, holz, 0, -0.52, 0.06, 0.35),
      box(0.13, 0.16, 0.3, eisen, 0, -0.3, 0.15),
    ];
    case 'axt': return [
      cyl(0.03, 0.035, 0.72, holz, 0, -0.48, 0.05, 0.25),
      box(0.05, 0.24, 0.3, eisen, 0, -0.18, 0.18, 0.25),
      cone(0.09, 0.2, eisen, 0, -0.18, 0.36, Math.PI / 2),
    ];
    case 'angel': return [
      seg([0, -0.72, 0.02], [0.12, 0.28, 0.72], 0.022, 0.01, holz),
      seg([0.12, 0.28, 0.72], [0.14, -0.5, 0.78], 0.006, 0.006, 0xd8d2c2, 4),
      sph(0.035, 0xc23b3b, 0.14, -0.42, 0.78),                     // Schwimmer
    ];
    case 'bogen': return [
      tor(0.52, 0.028, holz, 0, -0.62, 0.22, 0, Math.PI / 2, 0.5),
      seg([0, -0.14, -0.02], [0, -1.1, 0.44], 0.008, 0.008, 0xd8d2c2, 4), // Sehne
    ];
    case 'stab': return [
      cyl(0.032, 0.04, 1.9, farbe ?? 0x5a3d24, 0, -0.35, 0.08, 0.1),
      sph(0.11, 0x8a5cff, 0, 0.66, 0.18),                          // Kristall
      cone(0.07, 0.22, 0xb45cff, 0, 0.82, 0.2),
    ];
    case 'speer': return [
      cyl(0.03, 0.035, 2.3, holz, 0, -0.25, 0.06, 0.06),
      cone(0.06, 0.34, eisen, 0, 1.05, 0.13),
      box(0.04, 0.3, 0.16, 0x9c3b32, 0, 0.72, 0.02, 0.3),          // Wimpel
    ];
    case 'dolch': return [
      cyl(0.025, 0.025, 0.18, 0x3d2c1e, 0, -0.64, 0.06, 0.4),
      box(0.035, 0.4, 0.08, eisen, 0, -0.42, 0.14, 0.4),
    ];
    case 'sichel': return [
      cyl(0.025, 0.03, 0.3, holz, 0, -0.6, 0.05, 0.3),
      tor(0.2, 0.022, eisen, 0, -0.38, 0.14, 0, Math.PI / 2, 1.2),
    ];
    case 'schaufel': return [
      cyl(0.03, 0.035, 1.05, holz, 0, -0.55, 0.08, 0.3),
      box(0.24, 0.34, 0.04, eisen, 0, -1.08, 0.24, 0.3),
    ];
    case 'krug': return [
      cyl(0.11, 0.13, 0.26, farbe ?? 0x9a6a44, 0, -0.72, 0.14, 0, 0, 10),
      tor(0.08, 0.02, farbe ?? 0x9a6a44, 0.13, -0.72, 0.14, 0, Math.PI / 2),
      sph(0.1, 0xf2ead2, 0, -0.57, 0.14, 1, 0.45, 1),              // Schaum
    ];
    case 'beutel': return [
      sph(0.17, farbe ?? 0x8a6a44, 0, -0.88, 0.08, 1, 1.15, 1),
      cyl(0.07, 0.1, 0.12, 0x6a4a30, 0, -0.66, 0.08),
    ];
    case 'buch': return [
      box(0.3, 0.4, 0.09, farbe ?? 0x5b3a7a, 0, -0.72, 0.16, 0.5),
      box(0.26, 0.36, 0.1, 0xf2ead2, 0, -0.72, 0.17, 0.5),
    ];
    case 'laterne': return [
      cyl(0.02, 0.02, 0.22, 0x3d3630, 0, -0.72, 0.08),
      box(0.2, 0.28, 0.2, 0x4c5058, 0, -0.96, 0.08),
      sph(0.075, 0xffd75e, 0, -0.96, 0.08),                        // Lichtkern
    ];
    default: return [];
  }
}

/** Laufanimation: speed in m/s (0 = stehen), swingT 0..1 für Schwertschlag. */
export function animateFigure(fig: Figure, dt: number, speed: number, swingT = -1): void {
  const moving = speed > 0.15;
  if (moving) fig.phase += dt * (4.2 + speed * 1.15);
  const amp = moving ? Math.min(0.85, 0.35 + speed * 0.09) : 0;
  const s = Math.sin(fig.phase) * amp;
  fig.legL.rotation.x = s;
  fig.legR.rotation.x = -s;
  fig.armL.rotation.x = -s * 0.8;
  fig.body.position.y = moving ? Math.abs(Math.cos(fig.phase)) * 0.07 : 0;
  fig.body.rotation.z = moving ? Math.sin(fig.phase) * 0.045 : 0;
  if (swingT >= 0) {
    // Schlagbogen: Arm hochreißen und diagonal durchziehen
    const t = swingT;
    const wind = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5);
    const chop = Math.sin(Math.max(0, (t - 0.25) / 0.75) * Math.PI);
    fig.armR.rotation.x = -2.4 * wind + 2.9 * chop;
    fig.armR.rotation.z = -0.9 * chop;
    fig.body.rotation.y = -0.5 * chop;
  } else {
    fig.armR.rotation.x = s * 0.8;
    fig.armR.rotation.z = 0;
    fig.body.rotation.y = 0;
  }
}

// ---------- NPC-Aussehen nach Rolle (v1.0.0, Strang A) ----------
// Jeder NPC bekommt ein zur Rolle passendes Aussehen (Kleidung, Hut/Kapuze,
// Rüstung, Werkzeug/Schild/Stab/Bogen) plus deterministische Variation aus
// dem Namen: gleicher Name = immer gleicher Look, keine Klone bei
// gleicher Rolle (Hafenarbeiter Jost ≠ Piet ≠ Enno …).

export type NpcRolle =
  | 'buergermeisterin' | 'haendler' | 'schmied' | 'wache' | 'bauer' | 'magier'
  | 'wirtin' | 'jaeger' | 'fischer' | 'kapitaen' | 'matrose' | 'arbeiter'
  | 'salzarbeiter' | 'holzfaeller' | 'kind' | 'bandit' | 'skelett' | 'buerger';

/** Rolle aus Name + Map-kind erkennen (kind: haendler/questgeber/wache/gegner/tier). */
export function npcRolle(name: string, kind = ''): NpcRolle {
  const n = name.toLowerCase();
  if (n.includes('bürgermeister') || n.includes('buergermeister')) return 'buergermeisterin';
  if (n.includes('skelett')) return 'skelett';
  if (n.includes('bandit') || n.includes('räuber') || n.includes('raeuber')) return 'bandit';
  if (n.includes('magier') || n.includes('zauber') || n.includes('hexe') || n.includes('druide')) return 'magier';
  if (n.includes('schmied')) return 'schmied';
  if (n.includes('wirtin') || n.includes('wirt')) return 'wirtin';
  if (n.includes('kapitän') || n.includes('kapitaen')) return 'kapitaen';
  if (kind === 'wache' || n.includes('wache')) return 'wache';
  if (n.includes('jäger') || n.includes('jaeger') || n.includes('förster') || n.includes('foerster')) return 'jaeger';
  if (n.includes('fischer') || n.includes('fischhändler')) return 'fischer';
  if (n.includes('holzfäller') || n.includes('holzfaeller')) return 'holzfaeller';
  if (n.includes('bauer') || n.includes('bäuerin') || n.includes('baeuerin')) return 'bauer';
  if (n.includes('salzarbeiter') || n.includes('salzsieder')) return 'salzarbeiter';
  if (n.includes('matrose') || n.includes('matrosin') || n.includes('seemann')) return 'matrose';
  if (n.includes('hafenarbeiter') || n.includes('träger') || n.includes('traeger')) return 'arbeiter';
  if (n.includes('kind') || n.includes('junge') || n.includes('mädchen') || n.includes('maedchen')) return 'kind';
  // Bürger laufen in der Map als kind 'haendler' – Name schlägt kind.
  if (n.includes('bürger') || n.includes('buerger')) return 'buerger';
  if (kind === 'haendler' || n.includes('händler') || n.includes('händlerin')
    || n.includes('marktfrau')) return 'haendler';
  return 'buerger';
}

function nameHash(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const HAUTTOENE = [0xe8b48c, 0xdba67e, 0xc99872, 0xf0c39c, 0xb98a64];
const HAARFARBEN = [0x3a2a1c, 0x1f1a16, 0x7a4a26, 0xa67c44, 0x5c3a26, 0x8a8a8a, 0xd8c8a8];

/**
 * FigureStyle für einen NPC: Rolle bestimmt Silhouette/Werkzeug,
 * der Name deterministisch Farben/Haare/Bart/Größe.
 * Nutzung: makeFigure(npcAussehen(def.name, def.kind)).
 * Skelette bleiben makeSkeleton() (Knochenmodell), Banditen dürfen
 * weiter makeBandit() nutzen – der Style hier ist der Fallback-Look.
 */
export function npcAussehen(name: string, kind = ''): FigureStyle {
  const rolle = npcRolle(name, kind);
  let s = nameHash(name) || 1;
  const rng = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const wahl = <T,>(liste: readonly T[]): T => liste[Math.floor(rng() * liste.length)];
  // Weibliche Rollen-Präfixe (…in + Leerzeichen, damit Korbin/Goswin/Alwin
  // nicht fälschlich zählen) plus bekannte Frauennamen der Welt.
  const weiblich = /(?:in|frau)\s|wirtin|mädchen|elna|marla|sella|fenja|sigrun|runa|frieda|lina|neele|lotta|gesa|antje|frauke|metta|tale|imke|rieke|edda|hilde|jette|wilma|sanna|gesine|stine|wiebke/i
    .test(name);
  const basis: FigureStyle = {
    skin: wahl(HAUTTOENE),
    shirt: 0x6b7a52, pants: 0x5c4a33, cloak: 0x55663f,
    hair: wahl(HAARFARBEN),
    frisur: weiblich ? wahl(['lang', 'zopf', 'dutt'] as const)
      : wahl(['kurz', 'kurz', 'kurz', 'glatze'] as const),
    bart: !weiblich && rng() < 0.45 ? wahl(['kurz', 'lang'] as const) : 'keiner',
    scale: 0.95 + rng() * 0.1,
    breite: 0.94 + rng() * 0.14,
    arme: false,
  };
  const farben = (shirts: number[], cloaks: number[], pants?: number[]): Partial<FigureStyle> => ({
    shirt: wahl(shirts), cloak: wahl(cloaks),
    ...(pants ? { pants: wahl(pants) } : {}),
  });

  switch (rolle) {
    case 'buergermeisterin':
      return { ...basis, ...farben([0x5b3a7a, 0x4a2e6b], [0x7a4fa3, 0x6b4396], [0x3c2c50]),
        hair: 0xd8d3c8, frisur: 'dutt', bart: 'keiner', kette: true,
        hut: rng() < 0.5 ? 'krone' : 'keiner', werkzeug: 'buch', arme: true, scale: 1.02 };
    case 'haendler':
      return { ...basis, ...farben([0x7a5a3a, 0x6b4a7a, 0x8e6a3a, 0x5c6b8a], [0x9c6a3a, 0x7a4f6b, 0x6e5a44]),
        hut: wahl(['federhut', 'kappe', 'keiner'] as const), kette: rng() < 0.5,
        schuerze: weiblich, schuerzeFarbe: 0xd8cdb4,
        werkzeug: wahl(['beutel', 'buch'] as const), arme: true };
    case 'schmied':
      return { ...basis, ...farben([0x6e4a33, 0x5c4030], [0x3d332a], [0x453729, 0x3a2e22]),
        hair: wahl([0x1f1a16, 0x2a2018]), bart: weiblich ? 'keiner' : wahl(['kurz', 'lang'] as const),
        schuerze: true, schuerzeFarbe: 0x4a3826, umhangAn: false,
        werkzeug: 'hammer', breite: 1.12 + rng() * 0.08, arme: true };
    case 'wache':
      return { ...basis, ...farben([0x5a6470, 0x4c5866], [0x2e4a7a, 0x8e2f35], [0x3a4048]),
        hut: 'helm', hutFarbe: 0x9aa2ac, ruestung: wahl(['kette', 'platte'] as const),
        weapon: true, schild: true, schildFarbe: wahl([0x2e4a7a, 0x8e2f35, 0x3d5a3a]),
        bart: weiblich ? 'keiner' : basis.bart, arme: true, scale: 1.0 + rng() * 0.06 };
    case 'bauer':
      return { ...basis, ...farben([0xa67c52, 0x8a9a5c, 0xb85c3a, 0x7a8a6a], [0x8a6a4a], [0x6b543a, 0x5c4a33]),
        hut: weiblich ? 'kopftuch' : 'strohhut', hutFarbe: weiblich ? wahl([0xc2544a, 0x5c7c9c, 0xd8a84a]) : 0xd8b86a,
        schuerze: weiblich, schuerzeFarbe: 0xe8e0cc, umhangAn: false,
        werkzeug: wahl(['sichel', 'schaufel'] as const), arme: true };
    case 'magier':
      return { ...basis, ...farben([0x3d2e6b, 0x2e4a6b, 0x5b2e5b], [0x4a3a8c, 0x2e3a7a, 0x6b3a7a], [0x2e2a4a]),
        hut: 'spitzhut', hutFarbe: wahl([0x3d2e6b, 0x2e4a6b, 0x5b2e5b]),
        bart: weiblich ? 'keiner' : 'lang', bartFarbe: 0xd8d3c8,
        werkzeug: 'stab', arme: true };
    case 'wirtin':
      return { ...basis, ...farben([0x8e3b3b, 0x7a4a6b, 0x9c5c3a], [0xa6533a], [0x5c4038]),
        frisur: wahl(['dutt', 'zopf'] as const), bart: 'keiner',
        schuerze: true, schuerzeFarbe: 0xf0e8da, umhangAn: false,
        werkzeug: 'krug', arme: true };
    case 'jaeger':
      return { ...basis, ...farben([0x4a5c3a, 0x3d5230, 0x5c6b3a], [0x3d4a3a, 0x2f3a2c], [0x4a4030]),
        kapuze: rng() < 0.6, hut: rng() < 0.4 ? 'kappe' : 'keiner', hutFarbe: 0x4a5c3a,
        ruestung: 'leder', werkzeug: 'bogen', arme: true };
    case 'fischer':
      return { ...basis, ...farben([0x3d6b6b, 0x5c7c8a, 0x8a9a7a], [0x5c7c5c], [0x4a4038, 0x3a4a5c]),
        hut: wahl(['strohhut', 'muetze'] as const),
        hutFarbe: wahl([0xd8b86a, 0x3d6b6b, 0x8e3b3b]),
        schuerze: true, schuerzeFarbe: 0x6b7a72, umhangAn: false,
        werkzeug: 'angel', arme: true };
    case 'kapitaen':
      return { ...basis, ...farben([0x2e4a7a, 0x243a63], [0x8e2f35, 0x2e4a7a], [0x2b3442]),
        hut: 'kapitaenshut', hutFarbe: 0x243a63, kette: true,
        werkzeug: 'buch', arme: true, scale: 1.02 };
    case 'matrose':
      return { ...basis, ...farben([0xd8d3c8, 0xb8c4cc, 0x9cb4c4], [0x2e5f7a], [0x3a4a5c, 0x2b3442]),
        hut: 'muetze', hutFarbe: wahl([0x2e5f7a, 0x8e3b3b, 0xd8d3c8]),
        umhangAn: false, werkzeug: rng() < 0.5 ? 'beutel' : 'keines', arme: true };
    case 'arbeiter':
      return { ...basis, ...farben([0x9c7c4c, 0x8a6a44, 0xa88a5c], [0x6e5a44], [0x5c4a33, 0x4a4038]),
        hut: wahl(['kappe', 'muetze', 'keiner'] as const),
        hutFarbe: wahl([0x6e5a44, 0x8e3b3b, 0x3d5a7a]),
        umhangAn: false, breite: 1.05 + rng() * 0.12,
        werkzeug: wahl(['beutel', 'schaufel', 'keines'] as const), arme: true };
    case 'salzarbeiter':
      return { ...basis, ...farben([0xe8e0cc, 0xd8cdb4, 0xcfc4ae], [0xb8a888], [0x8a7a5e, 0x7a6a52]),
        hut: weiblich ? 'kopftuch' : 'strohhut',
        hutFarbe: weiblich ? wahl([0xe8e0cc, 0xc2544a]) : 0xd8b86a,
        schuerze: true, schuerzeFarbe: 0xf4efe2, umhangAn: false,
        werkzeug: wahl(['schaufel', 'beutel'] as const), arme: true };
    case 'holzfaeller':
      return { ...basis, ...farben([0x8e3b3b, 0x6b7a3a, 0x7a5230], [0x4a4030], [0x4a4038]),
        hut: 'muetze', hutFarbe: wahl([0x8e3b3b, 0x3d5a3a]),
        ruestung: 'leder', umhangAn: false, breite: 1.08 + rng() * 0.1,
        werkzeug: 'axt', arme: true };
    case 'kind':
      return { ...basis, ...farben([0xc2544a, 0x4a7ac2, 0xd8a84a, 0x6bb85c], [0xd86a5a, 0x5c8ac2], [0x5c6b7a]),
        bart: 'keiner', scale: 0.7 + rng() * 0.08, breite: 0.88, arme: true };
    case 'bandit':
      return { ...basis, ...farben([0x4a5540, 0x3d362c, 0x55443a], [0x2f3a2c, 0x2a2620], [0x3d362c]),
        kapuze: true, maske: true, bart: 'keiner', ruestung: 'leder',
        werkzeug: wahl(['dolch', 'bogen'] as const), arme: true };
    case 'skelett':
      // Fallback-Look; echtes Knochenmodell bleibt makeSkeleton().
      return { ...basis, skin: 0xe2d8c2, shirt: 0x6a6f76, pants: 0xcabfa2,
        cloak: 0x3d3630, hair: 0xe2d8c2, frisur: 'glatze', bart: 'keiner',
        hut: 'helm', hutFarbe: 0x6a6f76, weapon: true, schild: true,
        schildFarbe: 0x6a4a30, arme: true };
    default: // buerger / questgeber ohne erkennbare Rolle
      return { ...basis,
        ...farben([0x4d7c3a, 0x7a6a8c, 0x9c7c4c, 0x5c7c9c, 0xa65c4a],
          [0x6b8f45, 0x5c4a6b, 0x8a6a4a], [0x5c4a33, 0x4a4038]),
        hut: wahl(['keiner', 'keiner', 'kappe', 'kopftuch'] as const),
        hutFarbe: wahl([0x8e3b3b, 0x3d5a7a, 0xd8a84a]),
        werkzeug: rng() < 0.35 ? wahl(['beutel', 'laterne'] as const) : 'keines',
        arme: true };
  }
}

// ---------- Tiere / Gegner ----------

export interface Creature { group: THREE.Group; body: THREE.Group; phase: number }

export function makeRat(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(mergedMesh([
    sph(0.42, 0x5a534c, 0, 0.38, -0.1, 0.85, 0.78, 1.35),          // Leib
    cone(0.24, 0.55, 0x655c53, 0, 0.42, 0.62, Math.PI / 2 + 0.25), // Schnauze
    sph(0.11, 0x8a7a72, -0.16, 0.68, 0.38, 1, 1, 0.4),            // Ohren
    sph(0.11, 0x8a7a72, 0.16, 0.68, 0.38, 1, 1, 0.4),
    sph(0.045, 0xb03030, -0.13, 0.5, 0.55),                        // Augen
    sph(0.045, 0xb03030, 0.13, 0.5, 0.55),
    sph(0.05, 0xc98a8a, 0, 0.34, 0.88),                            // Nase
    cyl(0.035, 0.015, 1.0, 0x9a7f78, 0, 0.3, -0.95, Math.PI / 2 - 0.35), // Schwanz
    cyl(0.06, 0.05, 0.3, 0x4c463f, -0.24, 0.15, 0.32),            // Beine
    cyl(0.06, 0.05, 0.3, 0x4c463f, 0.24, 0.15, 0.32),
    cyl(0.07, 0.05, 0.3, 0x4c463f, -0.26, 0.15, -0.42),
    cyl(0.07, 0.05, 0.3, 0x4c463f, 0.26, 0.15, -0.42),
  ]));
  return { group, body, phase: Math.random() * 6 };
}

/** Fellfarben-Varianten des Wolfs ('weiss' = Frostwolf). */
export type WolfFarbVariante = 'grau' | 'braun' | 'schwarz' | 'weiss';

/**
 * Wolf (v1.1.0 neu, Ronny: „Wölfe sehen aus wie Mäuse“): echte
 * Wolf-Silhouette statt Kugelkörper – Widerrist ~1,15 m, Gesamtlänge
 * ~2,24 m inkl. Rute, langer schmaler Kopf mit ausgeprägter Schnauze,
 * Fangzähnen, spitzen Ohren mit Innenohr, Nackenmähne/Wangenfell,
 * tiefer Brustkorb, eingezogener Bauch, buschige leicht gesenkte Rute,
 * lange Beine mit Pfoten, helle Unterseite + dunkler Rückenstreifen,
 * bernsteinfarbene Augen. Nur 2 Meshes (Körper gemergt + Kopf-Pivot für
 * animateCreature); Beine/Rute sind in den Körper gemergt.
 * Aufrufer ohne Argument bekommen den grauen Wolf wie bisher; der Hund
 * (makeWolf + scale 0,85 in main.ts) bleibt unverändert kompatibel.
 * Nutzt die Flat-Shading-Helfer weiter unten (Funktions-Deklarationen
 * werden gehoistet, wie bei Fuchs/Wildschwein/Spinne).
 */
export function makeWolf(farbVariante: WolfFarbVariante = 'grau'): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const paletten: Record<WolfFarbVariante,
    { fell: number; mittel: number; dunkel: number; hell: number; schnauze: number; innen: number }> = {
    grau:    { fell: 0x767c84, mittel: 0x565c64, dunkel: 0x3f444b, hell: 0xd8d4c8, schnauze: 0x9aa0a6, innen: 0xb98a7a },
    braun:   { fell: 0x7a5c40, mittel: 0x5f4630, dunkel: 0x453322, hell: 0xe0d0b4, schnauze: 0xa88968, innen: 0xc49a7a },
    schwarz: { fell: 0x363a41, mittel: 0x282c33, dunkel: 0x1b1e23, hell: 0x767e88, schnauze: 0x515862, innen: 0x8a6a62 },
    weiss:   { fell: 0xe6e9ec, mittel: 0xd0d8df, dunkel: 0xaeb9c4, hell: 0xffffff, schnauze: 0xf4f6f8, innen: 0xd8a8a8 },
  };
  const { fell, mittel, dunkel, hell, schnauze, innen } = paletten[farbVariante];
  const parts: THREE.BufferGeometry[] = [
    ball(0.44, fell, 0, 0.82, 0.2, 0.8, 0.78, 1.08),              // Brustkorb (tief)
    ball(0.36, fell, 0, 0.92, 0.38, 0.76, 0.62, 0.95),            // Widerrist/Schulter (~1,14 m)
    ball(0.41, fell, 0, 0.85, -0.18, 0.74, 0.7, 1.18),            // Rumpf
    ball(0.38, fell, 0, 0.86, -0.52, 0.78, 0.72, 0.98),           // Kruppe
    ball(0.4, dunkel, 0, 1.0, -0.08, 0.56, 0.36, 1.62),           // dunkler Rückenstreifen
    ball(0.36, hell, 0, 0.66, 0.34, 0.7, 0.82, 1.0),              // helle Brust
    ball(0.34, hell, 0, 0.7, -0.24, 0.68, 0.68, 1.25),            // helle Unterseite, Bauch eingezogen
    seg([0, 0.9, 0.4], [0, 1.04, 0.66], 0.31, 0.235, mittel, 9),   // Hals
    ball(0.35, mittel, 0, 0.97, 0.52, 0.94, 0.98, 0.92),          // Nackenmähne
    cone(0.17, 0.44, hell, 0, 0.58, 0.5, Math.PI),                 // Brustfranse
    // Buschige Rute, leicht gesenkt (nicht aufrecht, nicht eingeklemmt)
    ball(0.155, mittel, 0, 0.93, -0.7, 0.92, 0.95, 1.2),
    ball(0.175, fell, 0, 0.82, -0.79, 0.95, 0.98, 1.18),
    ball(0.165, fell, 0, 0.69, -0.85, 0.95, 0.98, 1.14),
    ball(0.145, mittel, 0, 0.57, -0.88, 0.94, 0.97, 1.1),
    ball(0.12, dunkel, 0, 0.47, -0.89, 0.92, 0.95, 1.05),         // dunkle Rutenspitze
  ];
  // Mähnen-/Wangenfell-Zacken an den Halsseiten
  for (const sx of [-1, 1]) {
    parts.push(cone(0.09, 0.28, mittel, sx * 0.27, 0.84, 0.46, -2.7, -sx * 0.25));
    parts.push(cone(0.085, 0.26, mittel, sx * 0.29, 0.95, 0.34, -2.7, -sx * 0.22));
    parts.push(cone(0.09, 0.3, fell, sx * 0.31, 0.72, -0.02, Math.PI, -sx * 0.2)); // Bauchfransen
  }
  // Lange Beine mit Pfoten (in den Körper gemergt, Gang über Körper-Wippen)
  for (const sx of [-1, 1]) {
    // Vorderbein: Schulterblatt, Ober-/Unterarm, Pfote mit Zehen+Krallen
    parts.push(ball(0.17, mittel, sx * 0.25, 0.74, 0.36, 0.72, 1.3, 0.95));
    parts.push(seg([sx * 0.25, 0.8, 0.36], [sx * 0.25, 0.42, 0.38], 0.105, 0.068, fell, 8));
    parts.push(seg([sx * 0.25, 0.42, 0.38], [sx * 0.25, 0.1, 0.36], 0.065, 0.052, fell, 8));
    parts.push(box(0.14, 0.075, 0.25, mittel, sx * 0.25, 0.038, 0.4));
    // Hinterbein: kräftiger Oberschenkel, Sprunggelenk, Pfote
    parts.push(ball(0.23, fell, sx * 0.28, 0.76, -0.52, 0.66, 1.22, 1.05));
    parts.push(seg([sx * 0.28, 0.72, -0.5], [sx * 0.28, 0.4, -0.62], 0.11, 0.068, mittel, 8));
    parts.push(seg([sx * 0.28, 0.4, -0.62], [sx * 0.28, 0.1, -0.52], 0.063, 0.051, fell, 8));
    parts.push(box(0.14, 0.075, 0.25, mittel, sx * 0.28, 0.038, -0.45));
    for (const toe of [-0.045, 0, 0.045]) {
      parts.push(cone(0.016, 0.07, dunkel, sx * 0.25 + toe, 0.032, 0.55, Math.PI / 2));
      parts.push(cone(0.016, 0.07, dunkel, sx * 0.28 + toe, 0.032, -0.3, Math.PI / 2));
    }
  }
  body.add(flatMesh(parts));
  // Langer schmaler Kopf als eigenes Pivot (animateCreature: head)
  const head = addHead(body, 0, 1.05, 0.56, [
    ball(0.25, fell, 0, 0.07, 0.1, 0.76, 0.86, 1.18),             // Schädel (schmal, lang)
    ball(0.19, fell, 0, 0.1, 0.28, 0.72, 0.78, 1.0),              // Stirn/Stopp
    ball(0.175, mittel, -0.17, -0.03, -0.03, 0.6, 1.08, 1.02),    // Wangenfell
    ball(0.175, mittel, 0.17, -0.03, -0.03, 0.6, 1.08, 1.02),
    cone(0.07, 0.22, mittel, -0.21, -0.15, -0.08, -2.8, 0.25),    // Wangen-Zacken
    cone(0.07, 0.22, mittel, 0.21, -0.15, -0.08, -2.8, -0.25),
    seg([0, 0.03, 0.26], [0, -0.01, 0.56], 0.14, 0.082, schnauze, 9), // lange Schnauze
    ball(0.145, schnauze, 0, 0.02, 0.42, 0.7, 0.7, 1.45),         // Fang
    ball(0.072, 0x141518, 0, 0, 0.6, 1.08, 0.82, 0.85),           // Nase
    ball(0.018, 0x000000, -0.032, -0.01, 0.655),                  // Nüstern
    ball(0.018, 0x000000, 0.032, -0.01, 0.655),
    seg([0, -0.09, 0.14], [0, -0.1, 0.46], 0.095, 0.06, schnauze, 8), // Unterkiefer
    ball(0.065, schnauze, 0, -0.1, 0.46, 0.85, 0.75, 1.1),       // Kinn
    box(0.11, 0.02, 0.3, dunkel, 0, -0.062, 0.38),                // Maul-Linie
    cone(0.026, 0.12, 0xf6efdc, -0.07, -0.115, 0.48, Math.PI),    // obere Fangzähne
    cone(0.026, 0.12, 0xf6efdc, 0.07, -0.115, 0.48, Math.PI),
    cone(0.018, 0.07, 0xf6efdc, -0.055, -0.08, 0.42),             // untere Fangzähne
    cone(0.018, 0.07, 0xf6efdc, 0.055, -0.08, 0.42),
    ball(0.046, 0xe39a1e, -0.118, 0.13, 0.285),                   // Augen (bernstein)
    ball(0.046, 0xe39a1e, 0.118, 0.13, 0.285),
    box(0.016, 0.052, 0.02, 0x141518, -0.14, 0.13, 0.318, 0, -0.5, 0), // Pupillen
    box(0.016, 0.052, 0.02, 0x141518, 0.14, 0.13, 0.318, 0, 0.5, 0),
    box(0.13, 0.035, 0.06, dunkel, -0.12, 0.2, 0.27, -0.2, -0.35, 0.25), // Brauen (drohend)
    box(0.13, 0.035, 0.06, dunkel, 0.12, 0.2, 0.27, -0.2, 0.35, -0.25),
    cone(0.095, 0.32, mittel, -0.145, 0.31, -0.03, -0.14, 0.18),  // spitze Ohren
    cone(0.095, 0.32, mittel, 0.145, 0.31, -0.03, -0.14, -0.18),
    cone(0.052, 0.2, innen, -0.14, 0.29, 0.015, -0.14, 0.18),     // Innenohr
    cone(0.052, 0.2, innen, 0.14, 0.29, 0.015, -0.14, -0.18),
  ]);
  return finishCreature(group, body, [], { gaitRate: 0.85, bobAmp: 0.05, head });
}

export function makeSheep(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(mergedMesh([
    sph(0.55, 0xe8e2d4, 0, 0.78, 0, 0.95, 0.9, 1.25),              // Wolle
    sph(0.42, 0xf2ecdf, 0, 1.05, -0.2),
    sph(0.2, 0x4a423c, 0, 0.92, 0.78, 0.85, 0.95, 1.15),          // Kopf
    sph(0.13, 0xe8e2d4, 0, 1.12, 0.62),                            // Stirnwolle
    cyl(0.06, 0.05, 0.55, 0x4a423c, -0.28, 0.28, 0.38),
    cyl(0.06, 0.05, 0.55, 0x4a423c, 0.28, 0.28, 0.38),
    cyl(0.06, 0.05, 0.55, 0x4a423c, -0.28, 0.28, -0.42),
    cyl(0.06, 0.05, 0.55, 0x4a423c, 0.28, 0.28, -0.42),
  ]));
  return { group, body, phase: Math.random() * 6 };
}

export function makeChicken(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(mergedMesh([
    sph(0.24, 0xf0eadc, 0, 0.34, 0, 0.9, 0.95, 1.15),
    sph(0.13, 0xf0eadc, 0, 0.58, 0.22),
    cone(0.06, 0.16, 0xe8a33d, 0, 0.56, 0.38, Math.PI / 2),       // Schnabel
    sph(0.07, 0xc23b3b, 0, 0.72, 0.2),                             // Kamm
    cone(0.16, 0.34, 0xe2dac6, 0, 0.52, -0.28, -0.8),             // Schwanz
    cyl(0.02, 0.02, 0.22, 0xe8a33d, -0.09, 0.11, 0),
    cyl(0.02, 0.02, 0.22, 0xe8a33d, 0.09, 0.11, 0),
  ]));
  return { group, body, phase: Math.random() * 6 };
}

export function animateCreature(c: Creature, dt: number, speed: number): void {
  const moving = speed > 0.1;
  const gaitRate = (c.body.userData.gaitRate as number | undefined) ?? 1;
  const bobAmp = (c.body.userData.bobAmp as number | undefined) ?? 0.06;
  if (moving) c.phase += dt * (6 + speed * 2) * gaitRate;
  c.body.position.y = moving ? Math.abs(Math.sin(c.phase)) * bobAmp : 0;
  c.body.rotation.x = moving ? Math.sin(c.phase) * 0.05 : 0;
  animateAppendages(c, dt, speed, moving);
}

// ---------- Namensschild & HP-Balken ----------

export function makeNameSprite(name: string, color = '#ffffff'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  let fontSize = 40;
  ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
  while (ctx.measureText(name).width > 336 && fontSize > 20) {
    fontSize -= 2;
    ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
  }
  const w = Math.min(372, ctx.measureText(name).width + 36);
  ctx.fillStyle = 'rgba(10,12,16,0.55)';
  const x0 = (384 - w) / 2;
  ctx.beginPath();
  ctx.roundRect(x0, 18, w, 58, 14);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name, 384 / 2, 49);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(2.5, 0.625, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export class HpBar {
  sprite: THREE.Sprite;
  private canvas: HTMLCanvasElement;
  private tex: THREE.CanvasTexture;
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 128; this.canvas.height = 18;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true }));
    this.sprite.scale.set(1.25, 0.176, 1);
    this.sprite.renderOrder = 11;
    this.sprite.visible = false;
    this.set(1);
  }
  set(frac: number): void {
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 18);
    ctx.fillStyle = 'rgba(8,8,10,0.75)';
    ctx.fillRect(0, 0, 128, 18);
    ctx.fillStyle = frac > 0.45 ? '#5cb85c' : frac > 0.2 ? '#e8a33d' : '#d64541';
    ctx.fillRect(2, 2, Math.max(0, 124 * Math.min(1, frac)), 14);
    this.tex.needsUpdate = true;
    this.sprite.visible = frac < 1 && frac > 0;
  }
  dispose(): void {
    this.tex.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
  }
}

export function disposeFigure(group: THREE.Group): void {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      // Eigene Materialien (z. B. Laternen-Glas) entsorgen, geteilte nicht
      const m = o.material as THREE.Material;
      if (m !== plainMat && m !== flatMat) m.dispose();
    }
    if (o instanceof THREE.Sprite) {
      const m = o.material as THREE.SpriteMaterial;
      m.map?.dispose(); m.dispose();
    }
  });
}

// ---------- Fauna (v0.4.0): Reh, Hase, Vogel, Schmetterling ----------

export interface WingedCreature extends Creature {
  wingL: THREE.Group; wingR: THREE.Group;
}

export function makeDeer(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const fell = 0x8a6844, hell = 0xc9a877;
  body.add(mergedMesh([
    sph(0.46, fell, 0, 1.02, -0.05, 0.82, 0.88, 1.4),             // Leib
    sph(0.34, hell, 0, 0.92, -0.5, 0.8, 0.8, 0.9),                // Hinterteil hell
    cyl(0.14, 0.2, 0.72, fell, 0, 1.42, 0.52, 0.65),              // Hals
    sph(0.21, fell, 0, 1.78, 0.78, 0.85, 0.95, 1.25),             // Kopf
    cone(0.11, 0.34, hell, 0, 1.7, 1.05, Math.PI / 2 + 0.2),      // Schnauze
    sph(0.045, 0x1c1611, -0.13, 1.86, 0.88),                      // Augen
    sph(0.045, 0x1c1611, 0.13, 1.86, 0.88),
    cone(0.09, 0.3, fell, -0.2, 1.98, 0.62, 0, 0.55),             // Ohren
    cone(0.09, 0.3, fell, 0.2, 1.98, 0.62, 0, -0.55),
    // Geweih (zwei Stangen mit Sprossen)
    cyl(0.03, 0.045, 0.85, 0xd8cdb4, -0.16, 2.32, 0.6, -0.35, 0.3),
    cyl(0.03, 0.045, 0.85, 0xd8cdb4, 0.16, 2.32, 0.6, -0.35, -0.3),
    cyl(0.02, 0.03, 0.4, 0xd8cdb4, -0.3, 2.45, 0.72, 0.5, 0.7),
    cyl(0.02, 0.03, 0.4, 0xd8cdb4, 0.3, 2.45, 0.72, 0.5, -0.7),
    cone(0.13, 0.42, hell, 0, 1.12, -0.78, -0.7),                 // Wedel
    cyl(0.055, 0.04, 0.95, fell, -0.24, 0.48, 0.42),              // Beine
    cyl(0.055, 0.04, 0.95, fell, 0.24, 0.48, 0.42),
    cyl(0.06, 0.04, 0.95, fell, -0.26, 0.48, -0.5),
    cyl(0.06, 0.04, 0.95, fell, 0.26, 0.48, -0.5),
  ]));
  return { group, body, phase: Math.random() * 6 };
}

export function makeRabbit(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const fell = 0x9a8a76;
  body.add(mergedMesh([
    sph(0.26, fell, 0, 0.3, -0.05, 0.9, 0.95, 1.25),
    sph(0.17, fell, 0, 0.48, 0.3),
    cone(0.06, 0.42, fell, -0.09, 0.85, 0.24, -0.18, 0.14),       // Ohren
    cone(0.06, 0.42, fell, 0.09, 0.85, 0.24, -0.18, -0.14),
    cone(0.035, 0.3, 0xd8a8a8, -0.09, 0.84, 0.27, -0.18, 0.14),
    cone(0.035, 0.3, 0xd8a8a8, 0.09, 0.84, 0.27, -0.18, -0.14),
    sph(0.035, 0x1c1611, -0.1, 0.52, 0.42),
    sph(0.035, 0x1c1611, 0.1, 0.52, 0.42),
    sph(0.11, 0xf2ecdf, 0, 0.36, -0.38),                          // Blume
    sph(0.13, fell, -0.18, 0.14, -0.22, 0.7, 0.6, 1.5),           // Hinterläufe
    sph(0.13, fell, 0.18, 0.14, -0.22, 0.7, 0.6, 1.5),
    cyl(0.04, 0.035, 0.26, fell, -0.11, 0.13, 0.24),
    cyl(0.04, 0.035, 0.26, fell, 0.11, 0.13, 0.24),
  ]));
  return { group, body, phase: Math.random() * 6 };
}

export function makeBird(farbe = 0x4a5a6a, bauch = 0xe8e2d4): WingedCreature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(mergedMesh([
    sph(0.17, farbe, 0, 0, 0, 0.85, 0.8, 1.45),
    sph(0.13, bauch, 0, -0.06, 0.08, 0.8, 0.7, 1.2),
    sph(0.11, farbe, 0, 0.1, 0.3),
    cone(0.045, 0.22, 0xe8a33d, 0, 0.08, 0.5, Math.PI / 2),
    sph(0.03, 0x1c1611, -0.08, 0.14, 0.36),
    sph(0.03, 0x1c1611, 0.08, 0.14, 0.36),
    box(0.2, 0.03, 0.34, farbe, 0, 0.02, -0.38, 0.25),            // Schwanz
  ]));
  const wingGeo = (sx: number): THREE.Mesh => mergedMesh([
    box(0.62, 0.025, 0.3, farbe, sx * 0.36, 0, -0.02, 0, sx * 0.18),
    box(0.4, 0.02, 0.2, farbe, sx * 0.78, 0, -0.14, 0, sx * 0.35),
  ]);
  const wingL = new THREE.Group(); wingL.position.set(-0.1, 0.08, 0.05);
  wingL.add(wingGeo(-1)); body.add(wingL);
  const wingR = new THREE.Group(); wingR.position.set(0.1, 0.08, 0.05);
  wingR.add(wingGeo(1)); body.add(wingR);
  return { group, body, phase: Math.random() * 6, wingL, wingR };
}

export function makeButterfly(farbe = 0xe8a33d): WingedCreature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(mergedMesh([
    cyl(0.025, 0.035, 0.3, 0x2e2a26, 0, 0, 0, Math.PI / 2),
    sph(0.045, 0x2e2a26, 0, 0.02, 0.18),
  ]));
  const wing = (sx: number): THREE.Group => {
    const g = new THREE.Group();
    g.add(mergedMesh([
      sph(0.16, farbe, sx * 0.17, 0.02, 0.06, 1.15, 0.12, 0.85),
      sph(0.12, farbe, sx * 0.14, 0.01, -0.13, 1.05, 0.12, 0.8),
      sph(0.045, 0x2e2a26, sx * 0.24, 0.045, 0.1, 1, 0.3, 1),
    ]));
    body.add(g);
    return g;
  };
  return { group, body, phase: Math.random() * 6, wingL: wing(-1), wingR: wing(1) };
}

/** Flügelschlag: Vögel ruhig gleitend, Schmetterlinge schnell. */
export function animateWings(c: WingedCreature, dt: number, schnell = false): void {
  c.phase += dt * (schnell ? 26 : 9);
  const flap = Math.sin(c.phase) * (schnell ? 1.05 : 0.75);
  c.wingL.rotation.z = flap;
  c.wingR.rotation.z = -flap;
  c.body.position.y = Math.sin(c.phase * (schnell ? 0.5 : 1)) * (schnell ? 0.08 : 0.05);
}

// ---------- v0.5.0 Ultra-Realismus: Wildschwein, Spinne, Skelett, Bandit,
// Pferd, Händlerkarren, Fuchs, Katze, Ziege ----------
// Alle Modelle: Front lokal +Z, Boden y=0, ein gemergtes Flat-Shading-Mesh
// pro Körperteil; nur Beine/Schwanz/Kopf/Räder sind eigene Pivots.
// Bein-Animation läuft über body.userData (legs/tail/head), damit die
// Creature-Schnittstelle und animateCreature rückwärtskompatibel bleiben.

type V3 = [number, number, number];

/** Niedrig segmentierte Kugel für die neuen Modelle (flatShading). */
function ball(r: number, hex: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 10, 8);
  g.scale(sx, sy, sz); g.translate(x, y, z);
  return tinted(g, hex);
}
/** Zylinder-Segment von a nach b (rA an a, rB an b) – Beine, Hauer, Speichen. */
function seg(a: V3, b: V3, rA: number, rB: number, hex: number, segN = 7): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(rB, rA, len, segN);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  const mid = va.add(vb).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return tinted(g, hex);
}
function tor(r: number, tube: number, hex: number, x = 0, y = 0, z = 0,
             rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 7, 16);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.scale(sx, sy, sz); g.translate(x, y, z);
  return tinted(g, hex);
}
function flatMesh(parts: THREE.BufferGeometry[]): THREE.Mesh {
  return mergedMesh(parts, flatMat);
}

interface LegAnim {
  pivot: THREE.Group; offset: number; amp: number;
  axis: 'x' | 'y'; lift: number;
  baseX: number; baseY: number; baseZ: number;
}

/** Bein-Pivot an (x,y,z) hängen und für animateCreature registrieren. */
function addLeg(body: THREE.Group, legs: LegAnim[], x: number, y: number, z: number,
                parts: THREE.BufferGeometry[], offset: number, amp = 0.5,
                axis: 'x' | 'y' = 'x', lift = 0): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  pivot.add(flatMesh(parts));
  body.add(pivot);
  legs.push({ pivot, offset, amp, axis, lift, baseX: 0, baseY: 0, baseZ: 0 });
  return pivot;
}

/** Gerades Vierbeiner-Bein, Geometrie hängt vom Pivot nach unten (Länge len). */
function straightLeg(len: number, r: number, fell: number, hoof: number, sock?: number): THREE.BufferGeometry[] {
  const parts = [
    seg([0, 0.04, 0], [0, -len * 0.52, 0.015], r, r * 0.78, fell),
    ball(r * 0.85, fell, 0, -len * 0.52, 0.015),
    seg([0, -len * 0.52, 0.015], [0, -len + 0.05, 0], r * 0.72, r * 0.58, sock ?? fell),
    box(r * 1.7, 0.09, r * 2.6, hoof, 0, -len + 0.045, 0.035),
  ];
  return parts;
}

/** Creature fertigstellen: Animationsdaten in body.userData ablegen. */
function finishCreature(group: THREE.Group, body: THREE.Group, legs: LegAnim[],
                        opts: { gaitRate?: number; bobAmp?: number; tail?: THREE.Group; head?: THREE.Group } = {}): Creature {
  body.userData.legs = legs;
  body.userData.gaitRate = opts.gaitRate ?? 1;
  body.userData.bobAmp = opts.bobAmp ?? 0.06;
  body.userData.legAmp = 0;
  body.userData.idleT = Math.random() * 10;
  if (opts.tail) body.userData.tail = opts.tail;
  if (opts.head) body.userData.head = opts.head;
  return { group, body, phase: Math.random() * 6 };
}

/** Beine/Schwanz/Kopf animieren; alte Kreaturen ohne userData bleiben unberührt. */
function animateAppendages(c: Creature, dt: number, speed: number, moving: boolean): void {
  const u = c.body.userData;
  u.idleT = ((u.idleT as number | undefined) ?? 0) + dt;
  const legs = u.legs as LegAnim[] | undefined;
  if (legs && legs.length) {
    const target = moving ? Math.min(1, 0.35 + speed * 0.35) : 0;
    const cur = (u.legAmp as number | undefined) ?? 0;
    u.legAmp = cur + (target - cur) * Math.min(1, dt * 7);
    const k = u.legAmp as number;
    for (const leg of legs) {
      const swing = Math.sin(c.phase + leg.offset) * leg.amp * k;
      leg.pivot.rotation.x = leg.baseX + (leg.axis === 'x' ? swing : 0);
      leg.pivot.rotation.y = leg.baseY + (leg.axis === 'y' ? swing : 0);
      leg.pivot.rotation.z = leg.baseZ + Math.max(0, Math.cos(c.phase + leg.offset)) * leg.lift * k;
    }
  }
  const tail = u.tail as THREE.Group | undefined;
  if (tail) {
    const t = u.idleT as number;
    tail.rotation.y = Math.sin(moving ? c.phase * 0.6 : t * 1.7) * (moving ? 0.3 : 0.18);
    tail.rotation.x = Math.sin(t * 2.3) * 0.05;
  }
  const head = u.head as THREE.Group | undefined;
  if (head) {
    head.rotation.x = moving ? Math.sin(c.phase) * 0.055 : Math.sin((u.idleT as number) * 0.9) * 0.04;
    head.rotation.y = moving ? 0 : Math.sin((u.idleT as number) * 0.45) * 0.12;
  }
}

/** Schwanz-Pivot mit gemergten Teilen an body hängen. */
function addTail(body: THREE.Group, x: number, y: number, z: number,
                 parts: THREE.BufferGeometry[]): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  pivot.add(flatMesh(parts));
  body.add(pivot);
  return pivot;
}

/** Kopf-Pivot (Geometrie lokal zum Pivot) an body hängen. */
function addHead(body: THREE.Group, x: number, y: number, z: number,
                 parts: THREE.BufferGeometry[]): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  pivot.add(flatMesh(parts));
  body.add(pivot);
  return pivot;
}

/** Wildschwein: massiger Leib, Schulterbuckel, Borstenkamm, Hauer, Rüssel. */
export function makeBoar(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const fell = 0x4e4238, dunkel = 0x382e26, hell = 0x6a5a4a;
  const parts: THREE.BufferGeometry[] = [
    ball(0.52, fell, 0, 0.68, -0.08, 0.88, 0.92, 1.45),           // Leib
    ball(0.43, fell, 0, 0.94, 0.36, 0.92, 0.86, 1.0),             // Schulterbuckel
    ball(0.46, dunkel, 0, 0.52, -0.12, 0.84, 0.8, 1.3),           // Bauch
    ball(0.34, fell, 0, 0.74, 0.8, 0.86, 0.92, 1.05),             // Schädel
    ball(0.26, hell, -0.24, 0.62, 0.82, 0.6, 0.9, 1.0),           // Backenbart
    ball(0.26, hell, 0.24, 0.62, 0.82, 0.6, 0.9, 1.0),
    cyl(0.15, 0.22, 0.44, fell, 0, 0.63, 1.14, Math.PI / 2 + 0.18, 0, 9), // Rüssel
    cyl(0.165, 0.165, 0.09, 0x8a6f63, 0, 0.57, 1.36, Math.PI / 2 + 0.18, 0, 9), // Rüsselscheibe
    ball(0.035, 0x241c16, -0.07, 0.59, 1.42),                      // Nüstern
    ball(0.035, 0x241c16, 0.07, 0.59, 1.42),
    ball(0.042, 0x17110c, -0.21, 0.86, 1.04),                      // Augen
    ball(0.042, 0x17110c, 0.21, 0.86, 1.04),
    box(0.16, 0.06, 0.1, dunkel, -0.21, 0.95, 1.0, 0, 0.3, 0.25),  // Brauenwülste
    box(0.16, 0.06, 0.1, dunkel, 0.21, 0.95, 1.0, 0, -0.3, -0.25),
    cone(0.11, 0.32, dunkel, -0.26, 1.06, 0.64, -0.35, 0.55),      // Ohren
    cone(0.11, 0.32, dunkel, 0.26, 1.06, 0.64, -0.35, -0.55),
    cone(0.06, 0.2, 0x9a7a72, -0.25, 1.04, 0.68, -0.35, 0.55),
    cone(0.06, 0.2, 0x9a7a72, 0.25, 1.04, 0.68, -0.35, -0.55),
  ];
  // Hauer: zwei gebogene Segmente je Seite, Spitze nach oben/hinten
  for (const sx of [-1, 1]) {
    parts.push(seg([sx * 0.15, 0.48, 1.24], [sx * 0.24, 0.66, 1.32], 0.038, 0.024, 0xe8dfc8));
    parts.push(seg([sx * 0.24, 0.66, 1.32], [sx * 0.27, 0.86, 1.22], 0.024, 0.006, 0xf2ead2));
    parts.push(seg([sx * 0.1, 0.44, 1.3], [sx * 0.13, 0.56, 1.34], 0.022, 0.008, 0xe8dfc8)); // Unterzähne
  }
  // Borstenkamm entlang der Wirbelsäule
  for (let i = 0; i < 10; i++) {
    const z = 0.68 - i * 0.17;
    const y = 1.3 - Math.abs(i - 2.5) * 0.045;
    parts.push(cone(0.055, 0.3, dunkel, Math.sin(i * 2.7) * 0.05, y, z, -0.55, Math.sin(i * 1.9) * 0.2));
  }
  body.add(flatMesh(parts));
  const legs: LegAnim[] = [];
  // Trab: diagonal versetzt
  addLeg(body, legs, -0.3, 0.54, 0.44, straightLeg(0.54, 0.115, dunkel, 0x241c16), 0, 0.55);
  addLeg(body, legs, 0.3, 0.54, 0.44, straightLeg(0.54, 0.115, dunkel, 0x241c16), Math.PI, 0.55);
  addLeg(body, legs, -0.32, 0.54, -0.52, straightLeg(0.54, 0.13, dunkel, 0x241c16), Math.PI, 0.55);
  addLeg(body, legs, 0.32, 0.54, -0.52, straightLeg(0.54, 0.13, dunkel, 0x241c16), 0, 0.55);
  const tail = addTail(body, 0, 0.88, -0.8, [
    seg([0, 0, 0], [0.05, -0.34, -0.16], 0.035, 0.02, dunkel),
    cone(0.06, 0.22, dunkel, 0.06, -0.44, -0.19, Math.PI),
  ]);
  return finishCreature(group, body, legs, { gaitRate: 0.9, bobAmp: 0.045, tail });
}

/** Große Spinne (v1.1.0: ~20 % größer/bedrohlicher, gleiche Mesh-Zahl):
 *  8 zweigliedrige Beine (Tetrapod-Gang), Giftklauen, 8 Augen, Borsten. */
export function makeSpider(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const chitin = 0x2e2a33, dunkel = 0x1d1a22, rot = 0x9c2b2b;
  const parts: THREE.BufferGeometry[] = [
    ball(0.64, chitin, 0, 0.88, -0.68, 0.95, 0.9, 1.28),          // Hinterleib (massig)
    ball(0.42, dunkel, 0, 0.72, -0.84, 0.9, 0.8, 1.1),
    ball(0.24, rot, 0, 1.38, -0.68, 0.42, 0.16, 1.55),            // Rückenzeichnung
    ball(0.16, rot, 0, 1.4, -0.34, 0.5, 0.14, 1.1),               // Sanduhr-Fleck vorn
    ball(0.11, rot, -0.3, 1.26, -0.98, 1, 0.3, 1),
    ball(0.11, rot, 0.3, 1.26, -0.98, 1, 0.3, 1),
    cone(0.08, 0.26, dunkel, -0.12, 0.72, -1.52, -Math.PI / 2 - 0.3), // Spinnwarzen
    cone(0.08, 0.26, dunkel, 0.12, 0.72, -1.52, -Math.PI / 2 - 0.3),
    ball(0.44, chitin, 0, 0.76, 0.34, 0.95, 0.78, 1.18),          // Vorderleib
    ball(0.3, dunkel, 0, 0.74, 0.84, 0.95, 0.85, 0.95),           // Kopf
    ball(0.075, 0xd64541, -0.12, 0.9, 1.08),                       // Hauptaugen
    ball(0.075, 0xd64541, 0.12, 0.9, 1.08),
    ball(0.042, 0xd64541, -0.24, 0.83, 1.02),                      // Nebenaugen (8 gesamt)
    ball(0.042, 0xd64541, 0.24, 0.83, 1.02),
    ball(0.038, 0xd64541, -0.06, 0.98, 1.03),
    ball(0.038, 0xd64541, 0.06, 0.98, 1.03),
    ball(0.03, 0xd64541, -0.18, 0.94, 1.06),
    ball(0.03, 0xd64541, 0.18, 0.94, 1.06),
  ];
  // Borsten auf dem Hinterleib (in dasselbe Mesh gemergt)
  for (let i = 0; i < 12; i++) {
    const z = -0.28 - i * 0.085;
    const x = Math.sin(i * 2.4) * 0.3;
    const y = 1.34 - Math.abs(i - 5) * 0.035 - Math.abs(x) * 0.25;
    parts.push(cone(0.024, 0.17, dunkel, x, y, z, -0.7, Math.sin(i * 1.7) * 0.35));
  }
  for (const sx of [-1, 1]) {
    parts.push(ball(0.09, dunkel, sx * 0.13, 0.64, 1.0));          // Giftklauen-Basis
    parts.push(seg([sx * 0.13, 0.62, 1.02], [sx * 0.19, 0.3, 1.24], 0.055, 0.008, dunkel)); // Giftklauen
    parts.push(seg([sx * 0.28, 0.62, 0.92], [sx * 0.5, 0.34, 1.2], 0.048, 0.036, chitin));   // Taster
    parts.push(ball(0.085, dunkel, sx * 0.53, 0.31, 1.24));
    parts.push(cone(0.03, 0.14, dunkel, sx * 0.55, 0.24, 1.32, Math.PI / 2 + 0.4)); // Taster-Kralle
  }
  body.add(flatMesh(parts));
  const legs: LegAnim[] = [];
  const hipZ = [0.62, 0.32, 0.02, -0.34];
  const kneeZ = [1.04, 0.54, -0.28, -0.94];
  const footZ = [1.34, 0.7, -0.52, -1.36];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const hip: V3 = [sx * 0.36, 0.74, hipZ[i]];
      const knee: V3 = [sx * 1.04, 1.24, kneeZ[i]];
      const foot: V3 = [sx * 1.64, 0.03, footZ[i]];
      // Geometrie lokal zum Hüft-Pivot, damit rotation.y den Schritt schwingt
      const rel = (p: V3): V3 => [p[0] - hip[0], p[1] - hip[1], p[2] - hip[2]];
      const legParts = [
        seg([0, 0, 0], rel(knee), 0.09, 0.065, chitin),
        ball(0.095, dunkel, ...rel(knee)),
        seg(rel(knee), rel(foot), 0.062, 0.022, dunkel),
        cone(0.04, 0.16, dunkel, foot[0] - hip[0], 0.05 - hip[1], foot[2] - hip[2], Math.PI / 2),
      ];
      // Borsten am Oberschenkel (gleiches Bein-Mesh, kein Extra-Draw-Call)
      for (const t of [0.45, 0.75]) {
        legParts.push(cone(0.022, 0.15, dunkel,
          (knee[0] - hip[0]) * t, (knee[1] - hip[1]) * t + 0.07, (knee[2] - hip[2]) * t,
          -0.5, -sx * 0.6));
      }
      // Tetrapod-Gang: L1/R2/L3/R4 und R1/L2/R3/L4 abwechselnd
      const offset = ((i % 2 === 0) === (sx < 0)) ? 0 : Math.PI;
      addLeg(body, legs, hip[0], hip[1], hip[2], legParts, offset, 0.3, 'y', sx * 0.13);
    }
  }
  return finishCreature(group, body, legs, { gaitRate: 1.5, bobAmp: 0.03 });
}

/** Fuchs: schlank, rote Decke, weiße Brust/Rutenspitze, schwarze Läufe. */
export function makeFox(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const rot = 0xb85c28, dunkel = 0x3a2c22, weiss = 0xf2ead8;
  body.add(flatMesh([
    ball(0.37, rot, 0, 0.54, -0.06, 0.8, 0.84, 1.42),             // Leib
    ball(0.3, weiss, 0, 0.44, 0.28, 0.72, 0.78, 1.0),             // Brust
    ball(0.25, rot, 0, 0.74, 0.56, 0.88, 0.92, 1.0),              // Kopf
    ball(0.17, weiss, -0.17, 0.62, 0.62, 0.55, 0.8, 0.95),        // Wangen
    ball(0.17, weiss, 0.17, 0.62, 0.62, 0.55, 0.8, 0.95),
    cone(0.13, 0.44, rot, 0, 0.66, 0.92, Math.PI / 2 + 0.12),     // Fang
    cone(0.09, 0.34, weiss, 0, 0.58, 0.9, Math.PI / 2 + 0.12),    // Unterkiefer
    ball(0.045, 0x17110c, 0, 0.62, 1.14),                          // Nase
    ball(0.04, 0x2a1a0c, -0.13, 0.82, 0.74),                       // Augen
    ball(0.04, 0x2a1a0c, 0.13, 0.82, 0.74),
    cone(0.1, 0.36, rot, -0.15, 1.04, 0.46, -0.12, 0.22),          // Ohren
    cone(0.1, 0.36, rot, 0.15, 1.04, 0.46, -0.12, -0.22),
    cone(0.055, 0.18, dunkel, -0.19, 1.16, 0.44, -0.12, 0.22),     // Ohrspitzen
    cone(0.055, 0.18, dunkel, 0.19, 1.16, 0.44, -0.12, -0.22),
    cone(0.05, 0.2, weiss, -0.14, 1.0, 0.52, -0.12, 0.22),
    cone(0.05, 0.2, weiss, 0.14, 1.0, 0.52, -0.12, -0.22),
  ]));
  const legs: LegAnim[] = [];
  addLeg(body, legs, -0.19, 0.44, 0.34, straightLeg(0.44, 0.062, rot, dunkel, dunkel), 0, 0.6);
  addLeg(body, legs, 0.19, 0.44, 0.34, straightLeg(0.44, 0.062, rot, dunkel, dunkel), Math.PI, 0.6);
  addLeg(body, legs, -0.2, 0.44, -0.42, straightLeg(0.44, 0.075, rot, dunkel, dunkel), Math.PI, 0.6);
  addLeg(body, legs, 0.2, 0.44, -0.42, straightLeg(0.44, 0.075, rot, dunkel, dunkel), 0, 0.6);
  const tail = addTail(body, 0, 0.6, -0.56, [
    ball(0.19, rot, 0, -0.04, -0.2, 0.95, 0.95, 1.35),            // buschige Rute
    ball(0.22, rot, 0, -0.14, -0.48, 0.95, 0.95, 1.35),
    ball(0.19, rot, 0, -0.26, -0.74, 0.9, 0.9, 1.3),
    ball(0.155, weiss, 0, -0.36, -0.98, 0.88, 0.88, 1.3),         // weiße Spitze
  ]);
  return finishCreature(group, body, legs, { gaitRate: 1.25, bobAmp: 0.04, tail });
}

/** Katze: klein, Schnurrhaare, aufrechter Schwanz mit Ringeln. */
export function makeCat(farbe = 0x8a7a68): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const hell = 0xf0e8da, dunkel = 0x4a4038;
  const parts: THREE.BufferGeometry[] = [
    ball(0.27, farbe, 0, 0.34, -0.04, 0.84, 0.88, 1.38),
    ball(0.2, hell, 0, 0.28, 0.16, 0.78, 0.8, 1.0),               // Brust/Bauch
    ball(0.21, farbe, 0, 0.56, 0.4, 0.95, 0.92, 0.95),            // Kopf
    ball(0.12, hell, 0, 0.48, 0.54, 0.95, 0.75, 0.8),             // Schnauze
    cone(0.035, 0.06, 0xc98a8a, 0, 0.52, 0.65, Math.PI / 2),      // Nase
    ball(0.04, 0x5a8c3a, -0.09, 0.62, 0.56),                       // Augen
    ball(0.04, 0x5a8c3a, 0.09, 0.62, 0.56),
    box(0.012, 0.05, 0.02, 0x17110c, -0.09, 0.62, 0.6),            // Schlitzpupillen
    box(0.012, 0.05, 0.02, 0x17110c, 0.09, 0.62, 0.6),
    cone(0.09, 0.22, farbe, -0.13, 0.82, 0.36, -0.1, 0.28),        // Ohren
    cone(0.09, 0.22, farbe, 0.13, 0.82, 0.36, -0.1, -0.28),
    cone(0.045, 0.13, 0xd8a8a8, -0.13, 0.8, 0.4, -0.1, 0.28),
    cone(0.045, 0.13, 0xd8a8a8, 0.13, 0.8, 0.4, -0.1, -0.28),
  ];
  // Rückenstreifen
  for (let i = 0; i < 4; i++) {
    parts.push(box(0.3, 0.035, 0.07, dunkel, 0, 0.56 - Math.abs(i - 1.5) * 0.03, 0.14 - i * 0.17, 0.15));
  }
  // Schnurrhaare
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      parts.push(seg([sx * 0.06, 0.5 - i * 0.025, 0.6], [sx * 0.34, 0.54 - i * 0.06, 0.72], 0.004, 0.002, 0xffffff, 4));
    }
  }
  body.add(flatMesh(parts));
  const legs: LegAnim[] = [];
  addLeg(body, legs, -0.14, 0.28, 0.24, straightLeg(0.28, 0.05, farbe, hell, hell), 0, 0.55);
  addLeg(body, legs, 0.14, 0.28, 0.24, straightLeg(0.28, 0.05, farbe, hell, hell), Math.PI, 0.55);
  addLeg(body, legs, -0.15, 0.28, -0.3, straightLeg(0.28, 0.06, farbe, hell, hell), Math.PI, 0.55);
  addLeg(body, legs, 0.15, 0.28, -0.3, straightLeg(0.28, 0.06, farbe, hell, hell), 0, 0.55);
  const tail = addTail(body, 0, 0.44, -0.4, [
    seg([0, 0, 0], [0, 0.3, -0.18], 0.05, 0.045, farbe),
    seg([0, 0.3, -0.18], [0.04, 0.58, -0.2], 0.045, 0.04, farbe),
    ball(0.055, dunkel, 0.01, 0.42, -0.2),                         // Ringel
    ball(0.05, hell, 0.05, 0.62, -0.19),                           // Spitze
  ]);
  return finishCreature(group, body, legs, { gaitRate: 1.4, bobAmp: 0.025, tail });
}

/** Ziege: Hörner, Bart, Glöckchen, gespaltene Hufe, zottiges Fell. */
export function makeGoat(farbe = 0xb8a88e): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const dunkel = 0x6a5c48, horn = 0x8a7a5e;
  const parts: THREE.BufferGeometry[] = [
    ball(0.45, farbe, 0, 0.8, -0.05, 0.86, 0.92, 1.38),           // Leib
    ball(0.36, farbe, 0, 0.92, 0.34, 0.85, 0.9, 0.95),            // Schulter
    seg([0, 0.95, 0.42], [0, 1.28, 0.66], 0.2, 0.15, farbe, 9),   // Hals
    tor(0.19, 0.04, 0x9c3b32, 0, 1.14, 0.56, 1.05),                // Halsband
    ball(0.075, 0xc9a227, 0, 0.94, 0.68),                          // Glöckchen
  ];
  // Zottelfransen am Bauch
  for (let i = 0; i < 7; i++) {
    const z = 0.42 - i * 0.16;
    parts.push(cone(0.055, 0.16, dunkel, -0.32, 0.58, z, Math.PI));
    parts.push(cone(0.055, 0.16, dunkel, 0.32, 0.58, z, Math.PI));
  }
  body.add(flatMesh(parts));
  const head = addHead(body, 0, 1.34, 0.72, [
    ball(0.23, farbe, 0, 0.04, 0.02, 0.82, 0.98, 1.02),            // Schädel
    cone(0.145, 0.23, farbe, 0, -0.03, 0.27, Math.PI / 2 + 0.25),   // Maul
    ball(0.03, 0x2a2018, -0.055, -0.06, 0.38),                     // Nüstern
    ball(0.03, 0x2a2018, 0.055, -0.06, 0.38),
    cone(0.075, 0.38, dunkel, 0, -0.34, 0.22, Math.PI - 0.15),     // Bart
    ball(0.045, 0xc98a3a, -0.15, 0.1, 0.16),                       // Augen (bernstein)
    ball(0.045, 0xc98a3a, 0.15, 0.1, 0.16),
    box(0.055, 0.014, 0.02, 0x17110c, -0.17, 0.1, 0.19),           // Quer-Pupillen
    box(0.055, 0.014, 0.02, 0x17110c, 0.17, 0.1, 0.19),
    ball(0.11, farbe, -0.26, 0.02, -0.02, 1.25, 0.45, 0.7),       // Hängeohren
    ball(0.11, farbe, 0.26, 0.02, -0.02, 1.25, 0.45, 0.7),
    seg([-0.11, 0.2, -0.04], [-0.18, 0.37, -0.2], 0.06, 0.045, horn),  // Hörner
    seg([-0.18, 0.37, -0.2], [-0.21, 0.27, -0.42], 0.045, 0.016, horn),
    seg([0.11, 0.2, -0.04], [0.18, 0.37, -0.2], 0.06, 0.045, horn),
    seg([0.18, 0.37, -0.2], [0.21, 0.27, -0.42], 0.045, 0.016, horn),
    ball(0.09, dunkel, 0, 0.26, 0.06, 1, 0.7, 1),                  // Stirnschopf
  ]);
  const legs: LegAnim[] = [];
  const goatLeg = (): THREE.BufferGeometry[] => [
    ...straightLeg(0.64, 0.07, farbe, dunkel, dunkel),
    box(0.055, 0.08, 0.14, 0x2e2620, -0.04, -0.6, 0.05),           // gespaltener Huf
    box(0.055, 0.08, 0.14, 0x2e2620, 0.04, -0.6, 0.05),
  ];
  addLeg(body, legs, -0.24, 0.64, 0.38, goatLeg(), 0, 0.5);
  addLeg(body, legs, 0.24, 0.64, 0.38, goatLeg(), Math.PI, 0.5);
  addLeg(body, legs, -0.26, 0.64, -0.44, goatLeg(), Math.PI, 0.5);
  addLeg(body, legs, 0.26, 0.64, -0.44, goatLeg(), 0, 0.5);
  const tail = addTail(body, 0, 0.98, -0.64, [
    cone(0.06, 0.22, dunkel, 0, 0.09, -0.06, -0.6),               // kurzer Stummel, aufrecht
  ]);
  return finishCreature(group, body, legs, { gaitRate: 1.05, bobAmp: 0.04, tail, head });
}

/** Pferd: Mähne/Schweif, Blesse, Fesseln; optional mit Sattel + Decke. */
export function makeHorse(farbe = 0x7a5230, sattel = true): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const dunkel = 0x3d2c1e, maehne = 0x2e2118, weiss = 0xf0e8da;
  const parts: THREE.BufferGeometry[] = [
    ball(0.56, farbe, 0, 1.34, -0.05, 0.78, 0.84, 1.58),          // Rumpf
    ball(0.46, farbe, 0, 1.32, 0.64, 0.82, 0.92, 0.95),           // Brust
    ball(0.5, farbe, 0, 1.4, -0.66, 0.84, 0.9, 0.95),             // Kruppe
    seg([0, 1.42, 0.72], [0, 1.98, 1.26], 0.35, 0.23, farbe, 10), // Hals
    seg([0, 1.28, 0.86], [0, 1.8, 1.34], 0.24, 0.17, farbe, 9),   // Kehle
  ];
  // Mähne entlang des Halskamms, leicht zur Seite fallend
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    parts.push(box(0.09, 0.46, 0.24, maehne,
      0.1, 1.78 + t * 0.52, 0.52 + t * 0.66, -0.72, 0, 0.18));
  }
  if (sattel) {
    parts.push(box(0.92, 0.07, 1.0, 0x9c3b32, 0, 1.79, -0.02));    // Satteldecke
    parts.push(box(0.07, 0.5, 1.0, 0x9c3b32, -0.47, 1.56, -0.02, 0, 0, 0.16));
    parts.push(box(0.07, 0.5, 1.0, 0x9c3b32, 0.47, 1.56, -0.02, 0, 0, -0.16));
    parts.push(box(0.56, 0.15, 0.72, 0x5a3d24, 0, 1.88, -0.02));   // Sattel
    parts.push(ball(0.09, 0x5a3d24, 0, 1.98, 0.3));                // Sattelknopf
    parts.push(box(0.5, 0.16, 0.1, 0x5a3d24, 0, 1.97, -0.36, -0.25)); // Hinterzwiesel
    for (const sx of [-1, 1]) {
      parts.push(seg([sx * 0.3, 1.84, 0.02], [sx * 0.52, 1.28, 0.02], 0.03, 0.03, dunkel, 5)); // Steigbügelriemen
      parts.push(tor(0.09, 0.018, 0x9aa2ac, sx * 0.54, 1.2, 0.02, 0, Math.PI / 2));            // Steigbügel
    }
    parts.push(tor(0.47, 0.035, dunkel, 0, 1.34, 0.12, 0, 0, 0, 0.92, 1, 1)); // Sattelgurt
  }
  body.add(flatMesh(parts));
  const head = addHead(body, 0, 2.02, 1.32, [
    ball(0.27, farbe, 0, 0.06, 0.1, 0.74, 0.92, 1.28),            // Schädel
    seg([0, 0.04, 0.24], [0, -0.2, 0.74], 0.19, 0.125, farbe, 9), // Gesicht
    ball(0.15, farbe, 0, -0.22, 0.8, 0.92, 0.85, 1.0),            // Maul
    ball(0.04, 0x241812, -0.08, -0.18, 0.92),                      // Nüstern
    ball(0.04, 0x241812, 0.08, -0.18, 0.92),
    box(0.1, 0.56, 0.035, weiss, 0, 0.02, 0.58, 0.85),             // Blesse
    ball(0.045, 0x1c120a, -0.18, 0.16, 0.3),                       // Augen
    ball(0.045, 0x1c120a, 0.18, 0.16, 0.3),
    cone(0.07, 0.34, farbe, -0.13, 0.44, -0.02, -0.15, 0.2),       // Ohren
    cone(0.07, 0.34, farbe, 0.13, 0.44, -0.02, -0.15, -0.2),
    cone(0.035, 0.2, 0x9a7a72, -0.13, 0.42, 0.01, -0.15, 0.2),
    cone(0.035, 0.2, 0x9a7a72, 0.13, 0.42, 0.01, -0.15, -0.2),
    box(0.2, 0.3, 0.1, maehne, 0, 0.38, 0.14, 0.5),                // Schopf
    tor(0.155, 0.022, dunkel, 0, -0.15, 0.68, 1.15),               // Nasenriemen (Zaumzeug)
    seg([-0.17, 0.12, 0.26], [-0.15, -0.16, 0.66], 0.02, 0.02, dunkel, 5),
    seg([0.17, 0.12, 0.26], [0.15, -0.16, 0.66], 0.02, 0.02, dunkel, 5),
  ]);
  const legs: LegAnim[] = [];
  const horseLeg = (hinten: boolean): THREE.BufferGeometry[] => {
    const knee: V3 = [0, -0.56, hinten ? -0.06 : 0.04];
    const parts2: THREE.BufferGeometry[] = [
      seg([0, 0.08, 0], knee, hinten ? 0.16 : 0.13, 0.085, farbe, 9),
      ball(0.09, farbe, ...knee),
      seg(knee, [0, -1.0, 0], 0.07, 0.055, farbe, 8),
      seg([0, -0.86, 0.01], [0, -1.02, 0], 0.062, 0.058, weiss, 8), // weiße Fessel
      cyl(0.088, 0.095, 0.12, 0x3a332c, 0, -1.06, 0.01, 0, 0, 9),   // Huf
    ];
    if (hinten) parts2.push(ball(0.24, farbe, 0, -0.24, -0.06, 0.75, 1.25, 1.0)); // Oberschenkel
    return parts2;
  };
  // Schrittgang, 4 Takte: HL → VL → HR → VR
  addLeg(body, legs, -0.3, 1.12, 0.6, horseLeg(false), Math.PI / 2, 0.42);
  addLeg(body, legs, 0.3, 1.12, 0.6, horseLeg(false), Math.PI * 1.5, 0.42);
  addLeg(body, legs, -0.32, 1.12, -0.66, horseLeg(true), 0, 0.42);
  addLeg(body, legs, 0.32, 1.12, -0.66, horseLeg(true), Math.PI, 0.42);
  const tail = addTail(body, 0, 1.58, -1.08, [
    seg([0, 0, 0], [-0.07, -0.8, -0.24], 0.1, 0.035, maehne, 8),
    seg([0, 0, 0], [0.07, -0.86, -0.2], 0.1, 0.03, maehne, 8),
    seg([0, 0, 0], [0, -0.95, -0.3], 0.11, 0.028, maehne, 8),
  ]);
  return finishCreature(group, body, legs, { gaitRate: 0.72, bobAmp: 0.05, tail, head });
}

/** Skelett-Krieger: Figure-kompatibel (animateFigure), Rostschwert + Rundschild. */
export function makeSkeleton(): Figure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const knochen = 0xe2d8c2, alt = 0xcabfa2, dunkel = 0x2a2620;
  const torso: THREE.BufferGeometry[] = [
    seg([0, 0.92, 0], [0, 1.56, 0], 0.055, 0.05, alt),             // Wirbelsäule
    ball(0.24, knochen, 0, 0.94, 0, 1.3, 0.72, 0.85),              // Becken
    ball(0.09, alt, -0.2, 0.9, 0), ball(0.09, alt, 0.2, 0.9, 0),   // Hüftgelenke
    seg([0, 1.5, 0.02], [-0.36, 1.52, 0.02], 0.035, 0.03, knochen), // Schlüsselbeine
    seg([0, 1.5, 0.02], [0.36, 1.52, 0.02], 0.035, 0.03, knochen),
    seg([0, 1.52, 0.2], [0, 1.14, 0.22], 0.04, 0.035, alt),        // Brustbein
    ball(0.245, knochen, 0, 1.88, 0, 0.9, 1.06, 0.98),             // Schädel
    box(0.26, 0.13, 0.24, alt, 0, 1.64, 0.05),                     // Unterkiefer
    ball(0.065, dunkel, -0.095, 1.92, 0.19, 1, 1.15, 0.55),        // Augenhöhlen
    ball(0.065, dunkel, 0.095, 1.92, 0.19, 1, 1.15, 0.55),
    ball(0.028, 0x7fe8e0, -0.095, 1.92, 0.235),                     // Geisterlichter
    ball(0.028, 0x7fe8e0, 0.095, 1.92, 0.235),
    cone(0.04, 0.1, dunkel, 0, 1.8, 0.22, Math.PI),                 // Nasenhöhle
    ball(0.27, 0x6a6f76, 0, 2.04, -0.03, 0.95, 0.62, 1.0),         // zerbeulter Helm
    cyl(0.27, 0.28, 0.07, 0x565b62, 0, 1.99, -0.02, 0, 0, 12),     // Helmband
    box(0.07, 0.2, 0.04, 0x6a6f76, 0, 1.86, 0.24),                  // Nasenschutz
    box(0.5, 0.85, 0.05, 0x3d3630, -0.14, 1.08, -0.3, 0.16, 0, 0.1), // zerfetzter Umhang
    box(0.34, 0.62, 0.05, 0x453c34, 0.2, 1.16, -0.3, 0.2, 0, -0.14),
  ];
  // Rippenbögen, nach unten enger
  const rippen: Array<[number, number]> = [[0.31, 1.5], [0.33, 1.38], [0.3, 1.26], [0.25, 1.15]];
  for (const [r, y] of rippen) torso.push(tor(r, 0.028, knochen, 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 0.78));
  // Zähne (oben + unten)
  for (let i = 0; i < 5; i++) {
    const x = -0.09 + i * 0.045;
    torso.push(box(0.034, 0.07, 0.03, 0xf2ead2, x, 1.72, 0.2));
    torso.push(box(0.034, 0.055, 0.03, 0xf2ead2, x, 1.63, 0.18));
  }
  body.add(flatMesh(torso));

  function limb(x: number, y: number, parts: THREE.BufferGeometry[]): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.add(flatMesh(parts));
    body.add(pivot);
    return pivot;
  }
  const boneLeg = (): THREE.BufferGeometry[] => [
    seg([0, 0, 0], [0, -0.42, 0.02], 0.058, 0.05, knochen),
    ball(0.072, alt, 0, -0.44, 0.02),                              // Knie
    seg([0, -0.46, 0.02], [0, -0.8, 0], 0.045, 0.038, knochen),
    ball(0.05, alt, 0, -0.82, 0),
    box(0.13, 0.055, 0.3, alt, 0, -0.87, 0.07),                    // Fußknochen
    box(0.11, 0.04, 0.1, knochen, 0, -0.88, 0.25),                 // Zehen
  ];
  const legL = limb(-0.17, 0.9, boneLeg());
  const legR = limb(0.17, 0.9, boneLeg());
  const boneArm = (sx: number): THREE.BufferGeometry[] => [
    ball(0.085, alt, 0, 0, 0),                                     // Schultergelenk
    seg([0, 0, 0], [sx * 0.05, -0.34, 0.01], 0.048, 0.042, knochen),
    ball(0.06, alt, sx * 0.05, -0.36, 0.01),                       // Ellbogen
    seg([sx * 0.05, -0.38, 0.01], [sx * 0.09, -0.64, 0.03], 0.04, 0.034, knochen),
    ball(0.065, alt, sx * 0.1, -0.68, 0.04, 0.85, 1.1, 0.6),       // Hand
    seg([sx * 0.07, -0.72, 0.05], [sx * 0.06, -0.84, 0.07], 0.016, 0.01, knochen, 5), // Finger
    seg([sx * 0.11, -0.72, 0.05], [sx * 0.11, -0.85, 0.07], 0.016, 0.01, knochen, 5),
    seg([sx * 0.15, -0.72, 0.05], [sx * 0.16, -0.83, 0.07], 0.016, 0.01, knochen, 5),
  ];
  const armL = limb(-0.4, 1.52, boneArm(-1));
  const armR = limb(0.4, 1.52, boneArm(1));

  // Rundschild am linken Unterarm
  const shield = new THREE.Group();
  shield.position.set(-0.16, -0.52, 0.1);
  shield.rotation.y = -0.35;
  shield.add(flatMesh([
    cyl(0.35, 0.35, 0.05, 0x6a4a30, 0, 0, 0, Math.PI / 2, 0, 14),
    tor(0.35, 0.032, 0x565b62, 0, 0, 0.02),
    ball(0.11, 0x7d838c, 0, 0, 0.05, 1, 1, 0.6),                   // Schildbuckel
    box(0.11, 0.56, 0.03, 0x8c2b2b, 0, 0, 0.04),                   // Wappenkreuz
    box(0.56, 0.11, 0.03, 0x8c2b2b, 0, 0, 0.04),
  ]));
  armL.add(shield);

  // Rostiges Schwert in der rechten Hand
  const weapon = new THREE.Group();
  weapon.position.set(0.1, -0.68, 0.06);
  weapon.add(flatMesh([
    cyl(0.03, 0.03, 0.24, 0x3d2c1e, 0, 0.02, 0, 0, 0, 7),
    box(0.26, 0.05, 0.07, 0x6a5a3a, 0, 0.16, 0),
    box(0.05, 0.9, 0.1, 0x8a8f96, 0, 0.63, 0),
    box(0.052, 0.3, 0.102, 0x9c6a44, 0, 0.42, 0),                   // Rostfleck
    cone(0.055, 0.18, 0x8a8f96, 0, 1.16, 0),
  ]));
  weapon.rotation.x = 0.5;
  armR.add(weapon);
  return { group, legL, legR, armL, armR, body, weapon, phase: Math.random() * Math.PI * 2 };
}

/** Bandit: Figure mit Kapuze, Gesichtsmaske, Köcher und Beuteln. */
export function makeBandit(style: Partial<FigureStyle> = {}): Figure {
  const fig = makeFigure({
    skin: 0xc99872, shirt: 0x4a5540, pants: 0x3d362c, cloak: 0x2f3a2c,
    hair: 0x2a2018, hood: true, weapon: true, ...style,
  });
  fig.body.add(flatMesh([
    ball(0.24, 0x2e2a26, 0, 1.75, 0.04, 0.95, 0.58, 0.95),         // Gesichtsmaske
    tor(0.2, 0.07, 0x8c4a32, 0, 1.6, 0.02, Math.PI / 2),           // Halstuch
    ball(0.032, 0x1c1611, -0.085, 1.9, 0.22),                       // Augen
    ball(0.032, 0x1c1611, 0.085, 1.9, 0.22),
    box(0.3, 0.05, 0.06, 0x241c14, 0, 1.97, 0.2),                   // Brauenband
    seg([-0.2, 1.58, -0.44], [0.24, 0.98, -0.5], 0.095, 0.08, 0x5a3d24, 9), // Köcher
    seg([-0.24, 1.56, -0.44], [-0.34, 1.86, -0.46], 0.016, 0.016, 0x8a6a44, 5), // Pfeile
    seg([-0.16, 1.6, -0.46], [-0.24, 1.9, -0.48], 0.016, 0.016, 0x8a6a44, 5),
    cone(0.05, 0.14, 0xd8d2c2, -0.35, 1.9, -0.46, 0, 0.35),         // Befiederung
    cone(0.05, 0.14, 0xd8d2c2, -0.25, 1.94, -0.48, 0, 0.3),
    box(0.18, 0.22, 0.12, 0x6a4a30, -0.36, 0.82, 0.1, 0, 0.3),      // Gürtelbeutel
    box(0.15, 0.18, 0.11, 0x5a3d24, 0.37, 0.84, -0.06, 0, -0.4),
    box(0.07, 0.34, 0.1, 0x3d2c1e, 0.34, 0.66, 0.16, 0.3, 0, -0.25), // Dolchscheide
    tor(0.3, 0.045, 0x4a3826, 0, 1.28, 0, Math.PI / 2, 0, 0.5, 1, 1, 0.85), // Brustriemen
  ]));
  // Handschuhe an beiden Händen
  for (const arm of [fig.armL, fig.armR]) {
    arm.add(flatMesh([ball(0.095, 0x3d2c1e, 0, -0.66, 0)]));
  }
  return fig;
}

/** Händlerkarren: Speichenräder (drehbar), Plane, Ladung, schwingende Laterne. */
export interface Cart {
  group: THREE.Group;
  body: THREE.Group;
  /** Rad-Pivots, Drehachse lokal X (animateCart oder eigene Logik). */
  wheels: THREE.Group[];
  lantern: THREE.Group;
  phase: number;
}

export function makeCart(): Cart {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const holz = 0x7a5a38, holzHell = 0x96754a, holzDunkel = 0x5a3f26, eisen = 0x4c5058;
  const parts: THREE.BufferGeometry[] = [];
  // Ladefläche aus Planken
  for (let i = 0; i < 5; i++) {
    parts.push(box(0.33, 0.08, 2.45, i % 2 ? holz : holzHell, -0.68 + i * 0.34, 0.96, -0.1));
  }
  // Unterrahmen + Achse
  parts.push(box(0.14, 0.16, 2.3, holzDunkel, -0.55, 0.84, -0.1));
  parts.push(box(0.14, 0.16, 2.3, holzDunkel, 0.55, 0.84, -0.1));
  parts.push(seg([-1.02, 0.65, -0.18], [1.02, 0.65, -0.18], 0.06, 0.06, holzDunkel, 8));
  // Seitenwände: Pfosten, Latten, Riegel
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      parts.push(box(0.07, 0.62, 0.09, holzDunkel, sx * 0.87, 1.3, -1.22 + i * 0.56));
    }
    parts.push(box(0.06, 0.1, 2.45, holz, sx * 0.87, 1.58, -0.1));
    parts.push(box(0.06, 0.09, 2.45, holzHell, sx * 0.87, 1.28, -0.1));
  }
  // Rückwand + Vorderwand (niedrig, unter der Plane offen)
  for (let i = 0; i < 3; i++) {
    parts.push(box(1.72, 0.17, 0.06, i % 2 ? holzHell : holz, 0, 1.14 + i * 0.2, -1.32));
  }
  parts.push(box(1.72, 0.42, 0.06, holz, 0, 1.22, 1.12));
  // Kutschbock vorne + Fußbrett
  parts.push(box(1.5, 0.09, 0.42, holzDunkel, 0, 1.48, 0.92));
  parts.push(box(1.5, 0.42, 0.07, holzDunkel, 0, 1.72, 0.74, -0.18));
  parts.push(box(1.4, 0.06, 0.4, holz, 0, 1.08, 1.32, 0.5));
  parts.push(seg([-0.62, 1.44, 0.92], [-0.62, 1.0, 1.05], 0.04, 0.04, holzDunkel, 6));
  parts.push(seg([0.62, 1.44, 0.92], [0.62, 1.0, 1.05], 0.04, 0.04, holzDunkel, 6));
  // Deichselstangen (fürs Pferd) + Querstange
  parts.push(seg([-0.58, 0.92, 1.05], [-0.46, 0.78, 2.65], 0.045, 0.035, holz, 7));
  parts.push(seg([0.58, 0.92, 1.05], [0.46, 0.78, 2.65], 0.045, 0.035, holz, 7));
  parts.push(seg([-0.46, 0.78, 2.6], [0.46, 0.78, 2.6], 0.035, 0.035, holzDunkel, 6));
  // Stützbeine vorne (abgestellt steht der Karren gerade)
  parts.push(seg([-0.72, 0.92, 0.95], [-0.78, 0.03, 1.2], 0.045, 0.04, holzDunkel, 6));
  parts.push(seg([0.72, 0.92, 0.95], [0.78, 0.03, 1.2], 0.045, 0.04, holzDunkel, 6));
  // Planenbügel (Bogen aus Segmenten) vorne + hinten
  const bogen: V3[] = [[-0.88, 1.6, 0], [-0.8, 1.98, 0], [-0.42, 2.2, 0], [0, 2.28, 0],
                       [0.42, 2.2, 0], [0.8, 1.98, 0], [0.88, 1.6, 0]];
  for (const z of [-1.28, 0.42]) {
    for (let i = 0; i < bogen.length - 1; i++) {
      const a = bogen[i], b = bogen[i + 1];
      parts.push(seg([a[0], a[1], z], [b[0], b[1], z], 0.032, 0.032, holzDunkel, 6));
    }
  }
  body.add(flatMesh(parts));

  // Plane: gewölbte Segmente über dem hinteren Teil, mit Mittelstreifen
  const plane: THREE.BufferGeometry[] = [];
  const winkel = [-62, -38, -14, 14, 38, 62];
  for (const grad of winkel) {
    const a = (grad * Math.PI) / 180;
    plane.push(box(0.52, 0.045, 1.82, 0xe6dcc4,
      Math.sin(a) * 0.94, 1.66 + Math.cos(a) * 0.64, -0.43, 0, 0, -a * 0.82));
  }
  plane.push(box(0.3, 0.05, 1.84, 0x9c4a32, 0, 2.32, -0.43));      // Zierstreifen
  body.add(flatMesh(plane));

  // Ladung: Kisten (mit Rahmen), Fässer (mit Eisenbändern), Säcke, Amphore
  const ladung: THREE.BufferGeometry[] = [];
  const kiste = (x: number, y: number, z: number, s: number, ry: number): void => {
    ladung.push(box(s, s, s, holzHell, x, y, z, 0, ry));
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      const lx = dx * s * 0.48, lz = dz * s * 0.48;
      const wx = x + lx * Math.cos(ry) + lz * Math.sin(ry);
      const wz = z - lx * Math.sin(ry) + lz * Math.cos(ry);
      ladung.push(box(0.07, s * 1.02, 0.07, holzDunkel, wx, y, wz, 0, ry));
    }
    ladung.push(box(s * 1.04, 0.07, s * 1.04, holzDunkel, x, y + s * 0.5, z, 0, ry));
    ladung.push(box(s * 1.04, 0.07, s * 1.04, holzDunkel, x, y - s * 0.5, z, 0, ry));
  };
  const fass = (x: number, y: number, z: number): void => {
    ladung.push(cyl(0.24, 0.24, 0.62, holz, x, y, z, 0, 0, 11));
    ladung.push(cyl(0.285, 0.285, 0.3, holzHell, x, y, z, 0, 0, 11)); // Bauchung
    ladung.push(tor(0.265, 0.022, eisen, x, y + 0.2, z, Math.PI / 2));
    ladung.push(tor(0.265, 0.022, eisen, x, y - 0.2, z, Math.PI / 2));
    ladung.push(cyl(0.23, 0.23, 0.04, holzDunkel, x, y + 0.32, z, 0, 0, 11));
  };
  kiste(-0.42, 1.32, 0.62, 0.62, 0.12);
  kiste(0.4, 1.26, 0.7, 0.5, -0.2);
  kiste(-0.38, 1.9, 0.6, 0.46, -0.08);
  fass(0.48, 1.32, -0.05);
  fass(-0.5, 1.32, -0.95);
  fass(0.45, 1.32, -1.0);
  ladung.push(ball(0.3, 0xb8a37e, 0.05, 1.24, -0.55, 1, 0.85, 1));  // Säcke
  ladung.push(ball(0.26, 0xa8906a, -0.35, 1.2, -0.35, 1, 0.8, 1));
  ladung.push(ball(0.24, 0xc2ae88, 0.3, 1.52, -0.5, 1, 0.85, 1));
  ladung.push(cyl(0.09, 0.2, 0.55, 0xa85f3a, -0.55, 1.3, 0.05, 0, 0, 9)); // Amphore
  ladung.push(cyl(0.13, 0.09, 0.14, 0xa85f3a, -0.55, 1.63, 0.05, 0, 0, 9));
  body.add(flatMesh(ladung));

  // Speichenräder als eigene Pivots (Achse X)
  const wheels: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const wheel = new THREE.Group();
    wheel.position.set(sx * 1.0, 0.65, -0.18);
    const wp: THREE.BufferGeometry[] = [
      tor(0.58, 0.055, holzDunkel, 0, 0, 0, 0, Math.PI / 2),       // Felge
      tor(0.625, 0.028, eisen, 0, 0, 0, 0, Math.PI / 2),           // Eisenreifen
      cyl(0.13, 0.13, 0.18, holz, 0, 0, 0, 0, Math.PI / 2, 10),    // Nabe
      cyl(0.06, 0.06, 0.22, eisen, 0, 0, 0, 0, Math.PI / 2, 8),
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      wp.push(seg([0, Math.cos(a) * 0.1, Math.sin(a) * 0.1],
                  [0, Math.cos(a) * 0.56, Math.sin(a) * 0.56], 0.032, 0.026, holzHell, 6));
    }
    wheel.add(flatMesh(wp));
    body.add(wheel);
    wheels.push(wheel);
  }

  // Laterne am vorderen rechten Pfosten, schwingt beim Fahren
  const lantern = new THREE.Group();
  lantern.position.set(0.95, 1.86, 1.12);
  lantern.add(flatMesh([
    seg([-0.12, 0.06, 0], [0.02, 0.02, 0], 0.025, 0.025, eisen, 6), // Haltearm
    tor(0.05, 0.014, eisen, 0.02, -0.03, 0),                        // Ring
    cone(0.13, 0.12, eisen, 0.02, -0.12, 0),                        // Dach
    box(0.17, 0.04, 0.17, eisen, 0.02, -0.4, 0),                    // Boden
    box(0.03, 0.24, 0.03, eisen, -0.055, -0.27, -0.075),
    box(0.03, 0.24, 0.03, eisen, 0.095, -0.27, -0.075),
    box(0.03, 0.24, 0.03, eisen, -0.055, -0.27, 0.075),
    box(0.03, 0.24, 0.03, eisen, 0.095, -0.27, 0.075),
  ]));
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.22, 0.13),
    new THREE.MeshStandardMaterial({
      color: 0xffc46b, emissive: 0xff8c1a, emissiveIntensity: 1.5, roughness: 0.4,
    }),
  );
  glass.position.set(0.02, -0.27, 0);
  lantern.add(glass);
  body.add(lantern);

  return { group, body, wheels, lantern, phase: Math.random() * 6 };
}

/** Karren fahren lassen: Räder rollen (r=0.65), Aufbau federt, Laterne schwingt. */
export function animateCart(cart: Cart, dt: number, speed: number): void {
  const moving = Math.abs(speed) > 0.05;
  if (moving) cart.phase += dt * (2 + Math.abs(speed) * 1.6);
  for (const w of cart.wheels) w.rotation.x += (speed * dt) / 0.65;
  cart.body.position.y = moving ? Math.abs(Math.sin(cart.phase * 2.2)) * 0.025 : 0;
  cart.body.rotation.z = moving ? Math.sin(cart.phase * 1.7) * 0.012 : 0;
  cart.lantern.rotation.x = Math.sin(cart.phase * 1.9) * (moving ? 0.22 : 0.05);
  cart.lantern.rotation.z = Math.cos(cart.phase * 1.55) * (moving ? 0.16 : 0.04);
}
