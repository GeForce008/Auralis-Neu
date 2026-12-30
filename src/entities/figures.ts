// Auralis Neu – Figuren aus Primitiven: Spieler/NPCs mit Umhang, prozeduraler
// Laufanimation (Beine/Arme schwingen), Namensschild + HP-Balken als Sprites.
// Draw-Call-sparsam: Rumpf/Kopf/Umhang sind EIN gemergtes Mesh, nur Glieder
// sind einzeln (für die Animation). Front der Figur ist lokal +Z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gradingPatch } from '../engine/grading';
import { veredeleMaterial } from '../engine/grafik-material';

// v1.2.0: Figuren bekommen dasselbe Farbgrading wie die Welt
// (entsättigt/erdig) und erwachsene Proportionen (kleinerer, längerer
// Kopf, längere Beine/Arme, schmalerer Rumpf) statt Chibi-Spielzeug.
// Grafik-Paket (lokal, nach v1.7.2): Figuren komplett erwachsener –
// ~7,5 Kopflängen, Schultern/Taille/Hüfte, dezentes Gesicht ohne
// Knopfaugen, geschichtete Haare/Bärte, Kleidung mit Falten/Saum/
// Gürtel/Stiefeln/Handschuhen, Umhang in fallenden Bahnen, Hände mit
// Fingern. Alles weiter in dieselben gemergten Meshes (keine Extra-
// Draw-Calls, gleiche Pivots/Exporte). Stoff-Variation kommt aus
// Vertexfarben (tinted rauscht dezent je Vertex) + shade()-Abstufungen;
// die Roughness bleibt ein Wert pro Mesh (0,9 statt matter Knete 0,95),
// damit Leder/Metall/Haut nicht mehr wie Ton wirken.
const plainMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: true, envMapIntensity: 0.45 });
gradingPatch(plainMat);
veredeleMaterial(plainMat, { variation: 0.55, kontaktAo: 0.35, skala: 0.9 }); // v1.11 Stoff/Haut-Korn
/** Facettiertes Material für die v0.5.0-Modelle (Fell/Borsten/Knochen/Holz). */
const flatMat = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, vertexColors: true, flatShading: true, envMapIntensity: 0.3 });
gradingPatch(flatMat);
veredeleMaterial(flatMat, { variation: 0.6, kontaktAo: 0.4, skala: 1.1 }); // v1.11 Fell/Knochen-Korn

function tinted(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const pos = geo.attributes.position;
  const n = pos.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    // Dezentes deterministisches Rauschen je Vertex (Stoff/Haut/Leder
    // statt flacher Spielzeugfarbe), an der Position gequantelt, damit
    // benachbarte Vertices ähnliche Werte bekommen (kein Flimmern).
    const qx = Math.floor(pos.getX(i) / 0.045), qy = Math.floor(pos.getY(i) / 0.045);
    const qz = Math.floor(pos.getZ(i) / 0.045);
    const h = Math.sin(qx * 127.1 + qy * 311.7 + qz * 74.7) * 43758.5453;
    const f = 0.965 + (h - Math.floor(h)) * 0.07;
    arr[i * 3] = c.r * f; arr[i * 3 + 1] = c.g * f; arr[i * 3 + 2] = c.b * f;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Farbvariante ableiten (Falten, Säume, Schattenseiten derselben Farbe). */
function shade(hex: number, f: number): number {
  return new THREE.Color(hex).multiplyScalar(f).getHex();
}

/** Elliptischer Zylinder (Rumpf/Taille/Gürtel/Stiefel sind nicht rund). */
function ecyl(rt: number, rb: number, h: number, hex: number, x = 0, y = 0, z = 0,
              sx = 1, sz = 1, segN = 14): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, segN);
  g.scale(sx, 1, sz); g.translate(x, y, z);
  return tinted(g, hex);
}

function box(w: number, h: number, d: number, hex: number, x = 0, y = 0, z = 0,
             rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return tinted(g, hex);
}
function sph(r: number, hex: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, 10, 8);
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
  waffenArt?: 'schwert'|'axt'|'bogen'|'stab'|'dolch'|'streitkolben'|'speer'|'armbrust';
  griffFarbe?: number; klingenFarbe?: number; verzauberungFarbe?: number;
}

export function makeFigure(style: FigureStyle): Figure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // Erwachsene Proportionen (~7,5 Kopflängen bei ~2,03 m Gesamthöhe):
  // kleiner länglicher Kopf auf echtem Hals, breite Schultern, schmale
  // Taille, Hüfte darunter. Front lokal +Z, Boden y=0, Pivots wie bisher
  // (Hüfte ~0,94, Schulter ~1,52), damit Animation/Waffen/Name passen.
  const haut = style.skin, hemd = style.shirt, hose = style.pants;
  const mantel = style.cloak, haar = style.hair;
  const hautD = shade(haut, 0.8), hautL = shade(haut, 1.1);
  const hemdD = shade(hemd, 0.68), hemdL = shade(hemd, 1.14);
  const hoseD = shade(hose, 0.7);
  const mantelD = shade(mantel, 0.66), mantelL = shade(mantel, 1.16);
  const haarD = shade(haar, 0.62), haarL = shade(haar, 1.35);
  const leder = 0x4a3422, lederD = 0x33241a, lederL = 0x64462c;

  const torsoParts: THREE.BufferGeometry[] = [
    // --- Rumpf: Hüfte -> Taille -> Brust -> Schulterlinie ---
    sph(0.2, hose, 0, 0.96, 0, 1.02, 0.74, 0.78),                    // Hüfte/Becken
    ecyl(0.172, 0.196, 0.38, hemd, 0, 1.19, 0, 1, 0.74),             // Taille/Bauch
    ecyl(0.22, 0.174, 0.42, hemd, 0, 1.43, 0, 1, 0.74),              // Brustkorb
    sph(0.2, hemd, 0, 1.585, -0.01, 1.4, 0.52, 0.8),                 // Schulterlinie/Trapez
    sph(0.104, hemd, -0.295, 1.54, 0, 1, 0.95, 0.95),                // Deltamuskeln
    sph(0.104, hemd, 0.295, 1.54, 0, 1, 0.95, 0.95),
    sph(0.104, shade(hemd, 0.96), -0.096, 1.475, 0.112, 1.05, 0.8, 0.55), // Brust
    sph(0.104, shade(hemd, 0.96), 0.096, 1.475, 0.112, 1.05, 0.8, 0.55),
    box(0.016, 0.3, 0.014, hemdD, 0, 1.24, 0.138, 0.06),             // Mittelfalte Bauch
    // --- Hals + Kopf (klein, länglich, Kiefer statt Kugel) ---
    seg([-0.17, 1.595, 0.01], [-0.048, 1.7, 0.01], 0.046, 0.034, haut, 8), // Trapez -> Hals
    seg([0.17, 1.595, 0.01], [0.048, 1.7, 0.01], 0.046, 0.034, haut, 8),
    cyl(0.053, 0.07, 0.23, haut, 0, 1.675, 0, 0, 0, 12),             // Hals
    sph(0.05, hautL, 0, 1.63, 0.055, 0.9, 0.8, 0.7),                 // Kehle
    sph(0.135, haut, 0, 1.885, -0.005, 0.88, 1.16, 0.94),            // Schädel
    sph(0.104, haut, 0, 1.83, 0.035, 0.92, 1.04, 0.9),               // Gesicht/Wangen
    sph(0.088, haut, 0, 1.738, 0.042, 0.96, 0.74, 0.86),             // Kiefer
    sph(0.042, hautL, 0, 1.718, 0.088, 1, 0.72, 0.8),                // Kinn
    // Nase: schmaler Rücken + Spitze + Nasenflügel, kein Ball
    box(0.032, 0.095, 0.04, hautL, 0, 1.862, 0.128, 0.18),
    sph(0.02, haut, 0, 1.824, 0.144, 0.9, 0.8, 0.85),
    sph(0.026, hautD, 0, 1.81, 0.128, 1.05, 0.5, 0.75),
    // Augen: flache Mandeln in dunkler Höhle + Oberlid, keine Knopfaugen
    sph(0.025, shade(haut, 0.88), -0.053, 1.9, 0.106, 1.4, 0.66, 0.5),
    sph(0.025, shade(haut, 0.88), 0.053, 1.9, 0.106, 1.4, 0.66, 0.5),
    sph(0.016, 0x3a281a, -0.053, 1.898, 0.116, 1.45, 0.5, 0.38),
    sph(0.016, 0x3a281a, 0.053, 1.898, 0.116, 1.45, 0.5, 0.38),
    box(0.052, 0.01, 0.012, hautD, -0.053, 1.913, 0.12, 0, 0, 0.06), // Oberlider
    box(0.052, 0.01, 0.012, hautD, 0.053, 1.913, 0.12, 0, 0, -0.06),
    // Brauen: zwei Segmente je Seite, leicht zum Nasenrücken geneigt
    box(0.038, 0.008, 0.012, haar, -0.04, 1.936, 0.116, 0, 0.25, -0.12),
    box(0.034, 0.007, 0.011, haar, -0.075, 1.94, 0.102, 0, 0.55, 0.08),
    box(0.038, 0.008, 0.012, haar, 0.04, 1.936, 0.116, 0, -0.25, 0.12),
    box(0.034, 0.007, 0.011, haar, 0.075, 1.94, 0.102, 0, -0.55, -0.08),
    // Mund: schmale Linie + Unterlippe, Nasolabialfalten angedeutet
    box(0.044, 0.007, 0.011, 0x7a4a40, 0, 1.782, 0.124),
    sph(0.026, shade(haut, 0.92), 0, 1.766, 0.118, 1.15, 0.45, 0.6),
    box(0.009, 0.045, 0.008, hautD, -0.042, 1.8, 0.118, 0, 0, 0.35),
    box(0.009, 0.045, 0.008, hautD, 0.042, 1.8, 0.118, 0, 0, -0.35),
    // Ohren: flach am Kopf mit Innenohr-Schatten
    sph(0.033, haut, -0.114, 1.872, 0, 0.3, 0.85, 0.52),
    sph(0.033, haut, 0.114, 1.872, 0, 0.3, 0.85, 0.52),
    sph(0.019, hautD, -0.121, 1.872, 0.004, 0.26, 0.68, 0.42),
    sph(0.019, hautD, 0.121, 1.872, 0.004, 0.26, 0.68, 0.42),
    // --- Kleidung: Weste offen über Hemd, Falten, Saum, Gürtel ---
    box(0.42, 0.56, 0.04, mantel, 0, 1.335, -0.152, -0.04),          // Westenrücken
    box(0.168, 0.54, 0.04, mantel, -0.12, 1.335, 0.138, 0.05, 0.2, 0.055), // Westenfront L/R
    box(0.168, 0.54, 0.04, mantel, 0.12, 1.335, 0.138, 0.05, -0.2, -0.055),
    box(0.07, 0.3, 0.032, mantelD, -0.072, 1.5, 0.16, 0.1, 0.38, 0.3),    // Revers
    box(0.07, 0.3, 0.032, mantelD, 0.072, 1.5, 0.16, 0.1, -0.38, -0.3),
    box(0.05, 0.24, 0.03, hemdL, 0, 1.5, 0.152, 0.08),               // Hemd im V-Ausschnitt
    // Schnürung am Ausschnitt (gekreuzte dünne Segmente)
    seg([-0.038, 1.545, 0.168], [0.038, 1.5, 0.172], 0.007, 0.007, lederD, 5),
    seg([0.038, 1.545, 0.168], [-0.038, 1.5, 0.172], 0.007, 0.007, lederD, 5),
    seg([-0.038, 1.495, 0.172], [0.038, 1.45, 0.17], 0.007, 0.007, lederD, 5),
    seg([0.038, 1.495, 0.172], [-0.038, 1.45, 0.17], 0.007, 0.007, lederD, 5),
    // Stoffalten auf der Weste (dunkle Linien + helle Kanten daneben)
    box(0.016, 0.42, 0.016, mantelD, -0.17, 1.3, 0.152, 0.03, 0.25, 0.06),
    box(0.012, 0.42, 0.014, mantelL, -0.152, 1.3, 0.158, 0.03, 0.25, 0.06),
    box(0.016, 0.42, 0.016, mantelD, 0.17, 1.3, 0.152, 0.03, -0.25, -0.06),
    box(0.012, 0.42, 0.014, mantelL, 0.152, 1.3, 0.158, 0.03, -0.25, -0.06),
    box(0.014, 0.3, 0.014, mantelD, -0.215, 1.28, 0.07, 0, 0.85, 0.08),    // Seitenfalten
    box(0.014, 0.3, 0.014, mantelD, 0.215, 1.28, 0.07, 0, -0.85, -0.08),
    // Schulterpolster in Umhangfarbe mit Zierkante
    sph(0.1, mantel, -0.295, 1.57, 0, 1.02, 0.5, 1.0),
    sph(0.1, mantel, 0.295, 1.57, 0, 1.02, 0.5, 1.0),
    sph(0.09, mantelD, -0.305, 1.542, 0, 1, 0.36, 0.96),
    sph(0.09, mantelD, 0.305, 1.542, 0, 1, 0.36, 0.96),
    // Tunika-Saum über der Hüfte, vorn geschlitzt, mit Besatzkante
    ecyl(0.204, 0.256, 0.25, shade(hemd, 0.88), 0, 0.945, 0, 1, 0.78),
    ecyl(0.252, 0.264, 0.034, mantelD, 0, 0.832, 0, 1, 0.78),
    box(0.11, 0.22, 0.028, shade(hemd, 0.84), -0.09, 0.925, 0.162, 0.14, 0.3, 0.05),
    box(0.11, 0.22, 0.028, shade(hemd, 0.84), 0.09, 0.925, 0.162, 0.14, -0.3, -0.05),
    // Gürtel: schmaler als früher, Schnalle, Schlaufen, Taschen, Scheide
    ecyl(0.2, 0.208, 0.085, leder, 0, 1.068, 0, 1, 0.76),
    ecyl(0.202, 0.202, 0.016, lederL, 0, 1.104, 0, 1, 0.76),
    box(0.088, 0.062, 0.03, 0xa9873f, 0, 1.068, 0.156),
    box(0.052, 0.034, 0.034, lederD, 0, 1.068, 0.158),
    box(0.03, 0.1, 0.02, lederD, -0.13, 1.068, 0.132, 0, 0.5),
    box(0.03, 0.1, 0.02, lederD, 0.13, 1.068, 0.132, 0, -0.5),
    box(0.125, 0.16, 0.07, lederL, -0.195, 0.985, 0.1, 0.05, 0.35, 0.04),  // Gürteltaschen
    box(0.13, 0.055, 0.075, leder, -0.195, 1.055, 0.102, 0.05, 0.35, 0.04),
    sph(0.016, 0xa9873f, -0.2, 1.02, 0.145),
    box(0.11, 0.14, 0.065, leder, 0.2, 0.99, 0.09, 0.05, -0.4, -0.04),
    box(0.115, 0.05, 0.07, lederD, 0.2, 1.055, 0.092, 0.05, -0.4, -0.04),
    box(0.045, 0.24, 0.06, lederD, 0.235, 0.93, -0.02, 0.1, 0, -0.22),     // Messerscheide
    sph(0.02, 0xa9873f, 0.262, 1.04, -0.02),
    box(0.035, 0.17, 0.014, leder, 0.075, 0.96, 0.162, 0.08, 0, 0.06),     // Gürtelende
  ];
  // Nähte/Stiche entlang der Westenöffnung (helle Punkte, kein Extra-Mesh)
  for (let i = 0; i < 5; i++) {
    const y = 1.52 - i * 0.11;
    torsoParts.push(box(0.014, 0.03, 0.01, 0xd8c9a3, -0.052 - i * 0.004, y, 0.168 - i * 0.004, 0, 0.3));
    torsoParts.push(box(0.014, 0.03, 0.01, 0xd8c9a3, 0.052 + i * 0.004, y, 0.168 - i * 0.004, 0, -0.3));
  }
  if (style.umhangAn !== false) {
    // Umhang in fünf fallenden Bahnen statt Brett: Schultermantel,
    // Faltenridges, unterschiedlich lange Säume, Schließe vorn.
    torsoParts.push(sph(0.21, mantel, 0, 1.565, -0.085, 1.42, 0.52, 0.82));
    torsoParts.push(sph(0.19, mantelD, 0, 1.6, -0.1, 1.3, 0.4, 0.72));
    for (let i = -2; i <= 2; i++) {
      const len = 1.16 - Math.abs(i) * 0.08;
      const x = i * 0.128;
      const z = -0.205 - Math.abs(i) * 0.012;
      torsoParts.push(box(0.15, len, 0.034, shade(mantel, 0.9 + (i + 2) * 0.045),
        x, 1.545 - len / 2, z, 0.1, i * 0.17, i * 0.05));
      torsoParts.push(box(0.02, len * 0.92, 0.02, mantelD,
        x + 0.058, 1.53 - len / 2, z - 0.012, 0.1, i * 0.17, i * 0.05));
      torsoParts.push(box(0.014, len * 0.9, 0.016, mantelL,
        x - 0.045, 1.53 - len / 2, z - 0.01, 0.1, i * 0.17, i * 0.05));
      torsoParts.push(box(0.15, 0.045, 0.036, mantelD,
        x + i * 0.028, 1.545 - len + 0.01, z - len * 0.05, 0.1, i * 0.17, i * 0.09));
    }
    // Schließe: zwei Broschen + durchhängende Kette über der Brust
    torsoParts.push(sph(0.032, 0xa9873f, -0.155, 1.565, 0.15, 1, 1, 0.55));
    torsoParts.push(sph(0.032, 0xa9873f, 0.155, 1.565, 0.15, 1, 1, 0.55));
    torsoParts.push(seg([-0.155, 1.565, 0.16], [0, 1.5, 0.185], 0.008, 0.008, 0xa9873f, 5));
    torsoParts.push(seg([0, 1.5, 0.185], [0.155, 1.565, 0.16], 0.008, 0.008, 0xa9873f, 5));
  }
  // Rüstung über der Kleidung: körpernah statt Tonne, Schichten/Trim
  if (style.ruestung && style.ruestung !== 'keine') {
    const rf = style.ruestungFarbe
      ?? (style.ruestung === 'leder' ? 0x7a5636 : style.ruestung === 'kette' ? 0x8a919c : 0xb9c2cc);
    const rfD = shade(rf, 0.68), rfL = shade(rf, 1.18);
    torsoParts.push(ecyl(0.236, 0.196, 0.44, rf, 0, 1.425, 0, 1, 0.76));
    torsoParts.push(sph(0.21, rf, 0, 1.59, -0.01, 1.42, 0.5, 0.82));
    torsoParts.push(sph(0.108, rfL, -0.098, 1.48, 0.12, 1.05, 0.82, 0.55));
    torsoParts.push(sph(0.108, rfL, 0.098, 1.48, 0.12, 1.05, 0.82, 0.55));
    torsoParts.push(ecyl(0.2, 0.21, 0.05, rfD, 0, 1.225, 0, 1, 0.76)); // untere Kante
    if (style.ruestung === 'leder') {
      // Diagonalriemen, Nietenreihen, Lederstreifen-Rock
      torsoParts.push(box(0.07, 0.52, 0.03, lederD, 0, 1.43, 0.168, 0.04, 0, 0.62));
      torsoParts.push(box(0.07, 0.52, 0.03, leder, 0, 1.43, 0.164, 0.04, 0, -0.62));
      for (let i = 0; i < 5; i++) {
        torsoParts.push(sph(0.014, 0xa9873f, -0.16 + i * 0.08, 1.58, 0.145 - Math.abs(i - 2) * 0.018));
        torsoParts.push(sph(0.014, 0xa9873f, -0.16 + i * 0.08, 1.28, 0.152 - Math.abs(i - 2) * 0.018));
      }
      for (let i = -3; i <= 3; i++) {
        torsoParts.push(box(0.075, 0.2, 0.028, shade(rf, 0.88),
          i * 0.082, 0.93, 0.155 - Math.abs(i) * 0.028, 0.16, i * -0.22, i * 0.04));
      }
      torsoParts.push(sph(0.112, rf, -0.305, 1.565, 0, 1.05, 0.6, 1.05));
      torsoParts.push(sph(0.112, rf, 0.305, 1.565, 0, 1.05, 0.6, 1.05));
    } else if (style.ruestung === 'kette') {
      // Ringreihen als alternierende Bänder + Schulterstücke
      for (let i = 0; i < 5; i++) {
        torsoParts.push(ecyl(0.238 - i * 0.006, 0.24 - i * 0.006, 0.028,
          i % 2 ? rfD : rfL, 0, 1.56 - i * 0.085, 0, 1, 0.76));
      }
      torsoParts.push(sph(0.12, rf, -0.31, 1.57, 0, 1.05, 0.68, 1.05));
      torsoParts.push(sph(0.12, rf, 0.31, 1.57, 0, 1.05, 0.68, 1.05));
      torsoParts.push(ecyl(0.225, 0.255, 0.18, rfD, 0, 0.98, 0, 1, 0.78)); // Kettenrock
    } else {
      // Platte: Mittelgrat, Bauchlamellen, geschichtete Pauldrons, Goldzier
      torsoParts.push(box(0.028, 0.4, 0.035, rfL, 0, 1.44, 0.172, 0.05));
      torsoParts.push(box(0.04, 0.34, 0.028, 0xa9873f, 0, 1.46, 0.166, 0.05));
      for (let i = 0; i < 3; i++) {
        torsoParts.push(ecyl(0.212 - i * 0.008, 0.218 - i * 0.008, 0.045,
          i % 2 ? rfD : rf, 0, 1.24 - i * 0.055, 0, 1, 0.76));
      }
      for (const sx of [-1, 1]) {
        torsoParts.push(sph(0.125, rf, sx * 0.315, 1.585, 0, 1.05, 0.62, 1.08));
        torsoParts.push(sph(0.115, rfD, sx * 0.33, 1.525, 0, 1, 0.5, 1.02));
        torsoParts.push(sph(0.102, rf, sx * 0.34, 1.472, 0, 1, 0.42, 0.96));
      }
      torsoParts.push(ecyl(0.105, 0.13, 0.07, rfD, 0, 1.635, 0, 1, 0.85)); // Halsberge
    }
  }
  if (style.schuerze) {
    const sf = style.schuerzeFarbe ?? 0x9a8a72;
    const sfD = shade(sf, 0.74), sfL = shade(sf, 1.12);
    torsoParts.push(box(0.21, 0.3, 0.034, sf, 0, 1.47, 0.168, 0.07));         // Brustlatz
    torsoParts.push(box(0.165, 0.5, 0.034, sf, -0.082, 1.07, 0.178, 0.05, 0.1, 0.045)); // Schürzenbahnen
    torsoParts.push(box(0.165, 0.5, 0.034, shade(sf, 0.94), 0.082, 1.07, 0.178, 0.05, -0.1, -0.045));
    torsoParts.push(box(0.11, 0.46, 0.03, sfD, -0.175, 1.08, 0.14, 0.05, 0.55, 0.03)); // Seiten
    torsoParts.push(box(0.11, 0.46, 0.03, sfD, 0.175, 1.08, 0.14, 0.05, -0.55, -0.03));
    torsoParts.push(seg([-0.1, 1.62, 0.13], [-0.13, 1.5, 0.175], 0.018, 0.018, sfD, 6)); // Träger
    torsoParts.push(seg([0.1, 1.62, 0.13], [0.13, 1.5, 0.175], 0.018, 0.018, sfD, 6));
    torsoParts.push(box(0.35, 0.045, 0.04, sfD, 0, 1.32, 0.183, 0.05));       // Bund
    torsoParts.push(box(0.17, 0.15, 0.03, sfD, 0.07, 1.02, 0.205, 0.05));     // Tasche
    torsoParts.push(box(0.17, 0.04, 0.034, sfL, 0.07, 1.1, 0.207, 0.05));
    torsoParts.push(sph(0.045, shade(sf, 0.85), -0.09, 0.92, 0.198, 1.1, 0.8, 0.25)); // Arbeitsfleck
    torsoParts.push(box(0.33, 0.04, 0.036, sfD, 0, 0.835, 0.194, 0.05));      // Saum
    torsoParts.push(box(0.016, 0.42, 0.014, sfD, -0.11, 1.08, 0.198, 0.05, 0, 0.04)); // Falten
    torsoParts.push(box(0.016, 0.42, 0.014, sfD, 0.13, 1.08, 0.198, 0.05, 0, -0.04));
  }
  if (style.kette) {
    torsoParts.push(tor(0.135, 0.016, 0xa9873f, 0, 1.555, 0.075, 1.2)); // Goldkette
    torsoParts.push(sph(0.042, 0xc2a05c, 0, 1.425, 0.185, 1, 1.25, 0.45)); // Medaillon
    torsoParts.push(sph(0.02, 0x8e352c, 0, 1.425, 0.205, 1, 1.2, 0.5));    // Stein
  }
  if (style.maske) {
    torsoParts.push(sph(0.122, 0x2e2a26, 0, 1.782, 0.042, 0.94, 0.78, 0.92));
    torsoParts.push(box(0.2, 0.035, 0.03, 0x211d19, 0, 1.828, 0.1, 0.15));   // Oberkante
    torsoParts.push(seg([-0.11, 1.8, 0.05], [-0.125, 1.86, -0.06], 0.012, 0.012, 0x211d19, 5));
    torsoParts.push(seg([0.11, 1.8, 0.05], [0.125, 1.86, -0.06], 0.012, 0.012, 0x211d19, 5));
    torsoParts.push(box(0.014, 0.09, 0.012, 0x45403a, -0.05, 1.76, 0.14, 0.1, 0, 0.15)); // Falten
    torsoParts.push(box(0.014, 0.09, 0.012, 0x45403a, 0.05, 1.76, 0.14, 0.1, 0, -0.15));
  }
  if (style.bart && style.bart !== 'keiner' && !style.maske) {
    const bf = style.bartFarbe ?? haar;
    const bfD = shade(bf, 0.62), bfL = shade(bf, 1.3);
    // Schnurrbart über der Mundlinie, Wangen-/Kieferbart darunter
    torsoParts.push(box(0.05, 0.014, 0.02, bf, -0.03, 1.798, 0.124, 0.1, 0.2, -0.24));
    torsoParts.push(box(0.05, 0.014, 0.02, bf, 0.03, 1.798, 0.124, 0.1, -0.2, 0.24));
    torsoParts.push(sph(0.104, bf, 0, 1.708, 0.032, 0.98, 0.74, 0.92));
    torsoParts.push(sph(0.06, bf, -0.088, 1.79, 0.045, 0.55, 0.95, 0.8));   // Koteletten
    torsoParts.push(sph(0.06, bf, 0.088, 1.79, 0.045, 0.55, 0.95, 0.8));
    if (style.bart === 'lang') {
      // Geschichtete Strähnen bis auf die Brust statt Kegel
      torsoParts.push(seg([0, 1.74, 0.105], [0.008, 1.36, 0.175], 0.072, 0.026, bf, 9));
      torsoParts.push(seg([-0.062, 1.73, 0.085], [-0.085, 1.44, 0.15], 0.052, 0.022, shade(bf, 0.9), 8));
      torsoParts.push(seg([0.062, 1.73, 0.085], [0.088, 1.42, 0.148], 0.052, 0.02, shade(bf, 0.94), 8));
      torsoParts.push(seg([-0.025, 1.72, 0.13], [-0.03, 1.42, 0.195], 0.016, 0.008, bfD, 5));
      torsoParts.push(seg([0.028, 1.72, 0.13], [0.038, 1.4, 0.192], 0.015, 0.007, bfL, 5));
      torsoParts.push(seg([0, 1.7, 0.145], [0.004, 1.38, 0.2], 0.014, 0.006, bfD, 5));
    } else {
      // Kurzbart: Strähnenlinien auf dem Kiefer
      torsoParts.push(seg([-0.05, 1.74, 0.1], [-0.045, 1.66, 0.085], 0.013, 0.009, bfD, 5));
      torsoParts.push(seg([0.05, 1.74, 0.1], [0.045, 1.66, 0.085], 0.013, 0.009, bfD, 5));
      torsoParts.push(seg([0, 1.72, 0.125], [0, 1.645, 0.1], 0.014, 0.009, bfL, 5));
    }
  }
  const kapuze = style.hood || style.kapuze;
  const hut = style.hut && style.hut !== 'keiner' ? style.hut : null;
  // Haarkappe mit Strähnen (unter Hüten nur Seitenhaar/Koteletten)
  const haarkappe = (): void => {
    torsoParts.push(sph(0.142, haar, 0, 1.898, -0.01, 0.9, 1.04, 0.97));
    torsoParts.push(box(0.16, 0.024, 0.04, haar, 0, 1.978, 0.068, 0.55)); // Haaransatz Stirn
    torsoParts.push(sph(0.13, shade(haar, 0.9), 0, 1.878, -0.045, 0.92, 1.0, 0.95));
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.04;
      const c = i % 2 ? shade(haar, 0.82) : shade(haar, 1.12);
      torsoParts.push(seg([x, 2.0, 0.062], [x * 1.12, 2.03, -0.045], 0.011, 0.01, c, 5));
      torsoParts.push(seg([x * 1.12, 2.03, -0.045], [x * 1.2, 1.94, -0.125], 0.01, 0.008, c, 5));
    }
    torsoParts.push(box(0.028, 0.1, 0.05, haar, -0.117, 1.845, 0.045, 0, 0, 0.06)); // Koteletten
    torsoParts.push(box(0.028, 0.1, 0.05, haar, 0.117, 1.845, 0.045, 0, 0, -0.06));
    torsoParts.push(box(0.16, 0.07, 0.04, haarD, 0, 1.8, -0.115, 0.25));            // Nackenhaar
  };
  if (kapuze) {
    torsoParts.push(sph(0.172, mantel, 0, 1.905, -0.038, 0.92, 1.14, 0.98));
    torsoParts.push(tor(0.138, 0.026, mantelD, 0, 1.885, 0.045, 0.12, 0, 0, 0.92, 1.18, 1));
    torsoParts.push(cone(0.11, 0.3, mantel, 0, 2.06, -0.13, -0.55));
    torsoParts.push(ecyl(0.17, 0.24, 0.16, mantel, 0, 1.65, -0.03, 1, 0.82)); // Schulterdrape
    torsoParts.push(box(0.02, 0.22, 0.02, mantelD, -0.13, 1.86, 0.06, 0.1, 0.5, 0.15)); // Falten
    torsoParts.push(box(0.02, 0.22, 0.02, mantelD, 0.13, 1.86, 0.06, 0.1, -0.5, -0.15));
  } else {
    const frisur = style.frisur ?? 'kurz';
    if (frisur === 'glatze') {
      // Nur Haarkranz an Seiten/Nacken
      torsoParts.push(sph(0.138, haar, 0, 1.878, -0.032, 0.92, 0.92, 0.96));
      torsoParts.push(sph(0.132, haut, 0, 1.9, -0.012, 0.88, 1.08, 0.94));
      torsoParts.push(box(0.026, 0.09, 0.05, haar, -0.117, 1.85, 0.04));
      torsoParts.push(box(0.026, 0.09, 0.05, haar, 0.117, 1.85, 0.04));
    } else if (!hut) {
      haarkappe();
    } else {
      torsoParts.push(box(0.024, 0.075, 0.045, haar, -0.115, 1.862, 0.04)); // Seitenhaar unterm Hut
      torsoParts.push(box(0.024, 0.075, 0.045, haar, 0.115, 1.862, 0.04));
      torsoParts.push(box(0.15, 0.08, 0.04, haarD, 0, 1.82, -0.11, 0.2));
    }
    if (frisur === 'lang') {
      // Rückenbahn in drei Lagen + Strähnen, Seitenlocken vor die Schultern
      torsoParts.push(box(0.24, 0.5, 0.07, haar, 0, 1.68, -0.145, 0.07));
      torsoParts.push(box(0.2, 0.34, 0.06, shade(haar, 0.88), 0.012, 1.5, -0.165, 0.12, 0, 0.03));
      torsoParts.push(box(0.15, 0.22, 0.05, haarD, -0.01, 1.36, -0.18, 0.16, 0, -0.04));
      for (let i = -2; i <= 2; i++) {
        torsoParts.push(seg([i * 0.045, 1.9, -0.13], [i * 0.052, 1.42, -0.19],
          0.013, 0.008, i % 2 ? haarD : haarL, 5));
      }
      torsoParts.push(seg([-0.118, 1.92, 0.03], [-0.158, 1.52, 0.07], 0.034, 0.022, haar, 8));
      torsoParts.push(seg([0.118, 1.92, 0.03], [0.158, 1.52, 0.07], 0.034, 0.022, haar, 8));
      torsoParts.push(seg([-0.13, 1.88, 0.06], [-0.175, 1.54, 0.1], 0.016, 0.009, haarL, 5));
      torsoParts.push(seg([0.13, 1.88, 0.06], [0.175, 1.54, 0.1], 0.016, 0.009, haarL, 5));
    } else if (frisur === 'zopf') {
      // Geflochtener Zopf: versetzte Segmente + Band
      for (let i = 0; i < 7; i++) {
        torsoParts.push(sph(0.056 - i * 0.0045, i % 2 ? shade(haar, 0.9) : haar,
          (i % 2 ? 0.026 : -0.026), 1.955 - i * 0.082, -0.145 - i * 0.018, 1, 0.88, 1));
      }
      torsoParts.push(tor(0.038, 0.013, 0x8e352c, 0, 1.47, -0.245, 1.25));
      torsoParts.push(seg([-0.118, 1.92, 0.03], [-0.145, 1.66, 0.055], 0.026, 0.017, haar, 7));
      torsoParts.push(seg([0.118, 1.92, 0.03], [0.145, 1.66, 0.055], 0.026, 0.017, haar, 7));
    } else if (frisur === 'dutt') {
      torsoParts.push(sph(0.076, haar, 0, 2.055, -0.065, 1, 0.92, 1));
      torsoParts.push(tor(0.068, 0.017, haarD, 0, 2.045, -0.06, 0.7, 0.3));
      torsoParts.push(seg([-0.05, 2.02, -0.02], [0.045, 2.09, -0.09], 0.014, 0.01, haarL, 5));
      torsoParts.push(seg([-0.118, 1.92, 0.03], [-0.14, 1.7, 0.05], 0.024, 0.016, haar, 7));
      torsoParts.push(seg([0.118, 1.92, 0.03], [0.14, 1.7, 0.05], 0.024, 0.016, haar, 7));
    }
    if (hut) {
      const hf = style.hutFarbe ?? mantel;
      const hfD = shade(hf, 0.68), hfL = shade(hf, 1.18);
      if (hut === 'kappe') {
        torsoParts.push(sph(0.15, hf, 0, 1.978, -0.015, 0.92, 0.74, 0.98));
        torsoParts.push(box(0.21, 0.024, 0.16, hfD, 0, 1.955, 0.155, 0.16)); // Schirm
        torsoParts.push(box(0.016, 0.02, 0.2, hfD, 0, 2.06, -0.01));          // Naht
        torsoParts.push(sph(0.02, hfD, 0, 2.085, -0.015));
      } else if (hut === 'strohhut') {
        torsoParts.push(cyl(0.275, 0.295, 0.024, hf, 0, 1.982, 0, 0.03, 0, 16));
        torsoParts.push(sph(0.146, hf, 0, 2.008, 0, 0.92, 0.78, 0.98));
        torsoParts.push(cyl(0.142, 0.148, 0.045, 0x7c4a3a, 0, 1.995, 0, 0, 0, 14)); // Band
        torsoParts.push(tor(0.24, 0.008, hfD, 0, 1.99, 0, Math.PI / 2));
      } else if (hut === 'spitzhut') {
        torsoParts.push(cyl(0.265, 0.285, 0.024, hf, 0, 1.982, 0, 0.04, 0.03, 16));
        torsoParts.push(cone(0.162, 0.6, hf, 0.025, 2.28, -0.025, -0.17, 0.1));
        torsoParts.push(cyl(0.16, 0.168, 0.055, lederD, 0, 2.0, 0, 0, 0, 14));
        torsoParts.push(box(0.055, 0.045, 0.02, 0xa9873f, 0, 2.0, 0.165));
        torsoParts.push(sph(0.028, 0xc2a05c, 0.078, 2.545, -0.085));   // Spitze
      } else if (hut === 'helm') {
        torsoParts.push(sph(0.16, hf, 0, 1.942, -0.015, 0.92, 0.98, 0.98));
        torsoParts.push(cyl(0.155, 0.162, 0.055, hfD, 0, 1.925, -0.008, 0, 0, 14));
        torsoParts.push(box(0.04, 0.15, 0.028, hf, 0, 1.862, 0.142));  // Nasenschutz
        torsoParts.push(box(0.03, 0.16, 0.11, hf, -0.128, 1.845, 0.03, 0, 0.15, 0.05)); // Wangenklappen
        torsoParts.push(box(0.03, 0.16, 0.11, hf, 0.128, 1.845, 0.03, 0, -0.15, -0.05));
        torsoParts.push(box(0.032, 0.11, 0.34, 0x7c3833, 0, 2.105, -0.02, -0.06)); // Helmbusch
        torsoParts.push(box(0.04, 0.035, 0.3, hfD, 0, 2.055, -0.02));
        for (let i = -2; i <= 2; i++) {
          torsoParts.push(sph(0.013, hfL, i * 0.06, 1.925, 0.145 - Math.abs(i) * 0.02));
        }
      } else if (hut === 'kapitaenshut') {
        torsoParts.push(cyl(0.24, 0.255, 0.028, hf, 0, 1.985, 0, 0, 0, 16));
        torsoParts.push(cyl(0.138, 0.158, 0.17, hf, 0, 2.07, 0, 0, 0, 14));
        torsoParts.push(cyl(0.162, 0.17, 0.04, 0xa9873f, 0, 2.0, 0, 0, 0, 14));
        torsoParts.push(sph(0.032, 0xc2a05c, 0, 2.085, 0.148, 1, 1.15, 0.5));
        torsoParts.push(box(0.2, 0.05, 0.03, hfD, 0, 2.005, 0.21, -0.35)); // aufgestellte Krempe
      } else if (hut === 'muetze') {
        torsoParts.push(sph(0.154, hf, 0, 1.968, -0.015, 0.92, 0.86, 0.98));
        torsoParts.push(cyl(0.15, 0.152, 0.07, hfD, 0, 1.932, 0, 0, 0, 14)); // Umschlag
        torsoParts.push(box(0.02, 0.09, 0.16, hfD, 0.05, 2.03, -0.02, 0, 0, 0.25)); // Falte
        torsoParts.push(sph(0.028, hfL, 0, 2.095, -0.02));
      } else if (hut === 'krone') {
        torsoParts.push(cyl(0.142, 0.15, 0.095, 0xc2a05c, 0, 2.025, 0, 0, 0, 14));
        torsoParts.push(cyl(0.15, 0.152, 0.025, 0xa9873f, 0, 1.985, 0, 0, 0, 14));
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          torsoParts.push(cone(0.032, 0.12, 0xc2a05c,
            Math.cos(a) * 0.128, 2.12, Math.sin(a) * 0.128));
          torsoParts.push(sph(0.016, i % 2 ? 0x3a5a8e : 0x8e352c,
            Math.cos(a) * 0.148, 2.025, Math.sin(a) * 0.148));
        }
      } else if (hut === 'kopftuch') {
        torsoParts.push(sph(0.158, hf, 0, 1.925, -0.025, 0.92, 1.02, 0.98));
        torsoParts.push(tor(0.132, 0.02, hfD, 0, 1.9, 0.03, 0.15, 0, 0, 0.92, 1.1, 1));
        torsoParts.push(sph(0.052, hf, 0.125, 2.02, -0.04));         // Knoten
        torsoParts.push(box(0.07, 0.2, 0.03, hf, 0.16, 1.9, -0.06, 0.1, 0, -0.25)); // Zipfel
        torsoParts.push(box(0.21, 0.36, 0.045, hf, 0, 1.66, -0.15, 0.09));
        torsoParts.push(box(0.018, 0.3, 0.02, hfL, -0.06, 1.66, -0.175, 0.09));
        torsoParts.push(box(0.018, 0.3, 0.02, hfD, 0.06, 1.66, -0.175, 0.09));
      } else if (hut === 'federhut') {
        torsoParts.push(cyl(0.26, 0.278, 0.024, hf, 0, 1.982, 0, 0, 0.05, 16));
        torsoParts.push(sph(0.148, hf, 0, 2.015, 0, 0.92, 0.82, 0.98));
        torsoParts.push(cyl(0.146, 0.152, 0.045, lederD, 0, 1.998, 0, 0, 0, 14));
        torsoParts.push(seg([0.13, 2.03, -0.04], [0.3, 2.36, -0.14], 0.03, 0.01, 0xd8d2c2, 6)); // Feder
        torsoParts.push(seg([0.16, 2.1, -0.07], [0.32, 2.3, -0.15], 0.018, 0.006, 0xb8b0a0, 5));
        torsoParts.push(sph(0.026, 0xa9873f, 0.135, 2.02, 0.02));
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
  // Beine (Pivot an der Hüfte y=0,94, Geometrie hängt nach unten):
  // Oberschenkel mit Muskel/Falte, Knie, Wade, Hose im Stiefel.
  const beinTeile = (): THREE.BufferGeometry[] => {
    const teile: THREE.BufferGeometry[] = [
      ecyl(0.098, 0.076, 0.42, hose, 0, -0.2, 0, 1, 0.9),
      sph(0.092, hose, 0, -0.15, 0.018, 0.96, 1.3, 0.96),          // Oberschenkelmuskel
      box(0.015, 0.34, 0.014, hoseD, 0, -0.2, 0.084, 0.03),        // Bügelfalte
      box(0.013, 0.26, 0.012, shade(hose, 1.18), 0.055, -0.18, 0.062, 0, 0.6, -0.05),
      sph(0.062, hoseD, 0, -0.43, 0.02, 1, 0.85, 0.88),            // Knie
      sph(0.07, hose, 0, -0.565, -0.028, 0.9, 1.32, 0.95),         // Wade
      ecyl(0.064, 0.052, 0.3, hose, 0, -0.6, 0, 1, 0.9),           // Unterschenkel
      ecyl(0.07, 0.066, 0.035, hoseD, 0, -0.525, 0, 1, 0.92),      // Hosenfalte überm Stiefel
      // Stiefel: Schaft mit Umschlag, Riemen+Schnalle, Zehenkappe, Absatz
      ecyl(0.078, 0.066, 0.36, leder, 0, -0.725, 0, 1, 0.94),
      ecyl(0.088, 0.08, 0.075, lederD, 0, -0.572, 0, 1, 0.94),      // Umschlag
      ecyl(0.082, 0.082, 0.028, lederD, 0, -0.665, 0, 1, 0.94),     // Riemen
      box(0.045, 0.04, 0.02, 0xa9873f, 0.078, -0.665, 0.01, 0, Math.PI / 2),
      box(0.014, 0.28, 0.014, lederL, 0.045, -0.74, 0.058, 0, 0.65), // Lederfalte/Glanzkante
      box(0.122, 0.085, 0.24, lederD, 0, -0.872, 0.042),           // Fuß
      sph(0.062, lederD, 0, -0.882, 0.152, 0.94, 0.6, 1.1),        // gerundete Zehenkappe
      box(0.128, 0.02, 0.1, lederL, 0, -0.838, 0.1, 0.25),         // Spann-Naht
      box(0.118, 0.062, 0.095, 0x241a12, 0, -0.9, -0.052),         // Absatz
      box(0.132, 0.03, 0.3, 0x1e1710, 0, -0.925, 0.048),           // Sohle (Boden bei -0,94)
    ];
    if (style.ruestung === 'platte' || style.ruestung === 'kette') {
      const rf = style.ruestungFarbe ?? (style.ruestung === 'kette' ? 0x8a919c : 0xb9c2cc);
      teile.push(sph(0.074, rf, 0, -0.43, 0.045, 1, 0.9, 0.75));   // Kniekachel
      teile.push(ecyl(0.072, 0.06, 0.26, shade(rf, 0.92), 0, -0.62, 0.012, 1, 0.82)); // Beinschiene
    }
    return teile;
  };
  const legL = limb(-0.135, 0.94, beinTeile());
  const legR = limb(0.135, 0.94, beinTeile());
  // Arme (Pivot an der Schulter ±0,325/1,52) – oder fest gemergt
  // (arme: false). Werkzeug/Schild werden in die Arm-Meshes gemergt
  // (kein Extra-Draw-Call), erzwingen aber bewegliche Arme, damit sie
  // mit der Hand schwingen. Hand bei y≈-0,66 wie bisher (Waffengriff).
  const hatWerkzeug = !!style.werkzeug && style.werkzeug !== 'keines';
  const handschuhe = !!(style.weapon || hatWerkzeug || style.schild
    || (style.ruestung && style.ruestung !== 'keine'));
  const armTeile = (seite: 1 | -1): THREE.BufferGeometry[] => {
    const handFarbe = handschuhe ? leder : haut;
    const teile: THREE.BufferGeometry[] = [
      sph(0.09, hemd, 0, -0.035, 0, 1, 1.08, 1),                    // Schulter/Deltoid
      ecyl(0.078, 0.064, 0.3, hemd, 0, -0.175, 0, 1, 0.92),        // Oberarm-Ärmel
      ecyl(0.068, 0.066, 0.02, shade(hemd, 0.8), 0, -0.27, 0, 1, 0.92), // Ärmelfalten
      ecyl(0.066, 0.064, 0.018, shade(hemd, 0.8), 0, -0.305, 0, 1, 0.92),
      ecyl(0.072, 0.08, 0.07, mantel, 0, -0.335, 0, 1, 0.94),      // Ärmelstulpe
      sph(0.057, haut, 0, -0.385, 0.004),                          // Ellbogen
      seg([0, -0.385, 0], [seite * 0.008, -0.575, 0.014], 0.057, 0.043,
        handschuhe ? leder : haut, 9),                             // Unterarm/Armschiene
      sph(0.052, handschuhe ? lederL : haut, seite * 0.004, -0.47, -0.012, 0.9, 1.35, 0.9),
    ];
    if (handschuhe) {
      // Armschiene: Riemen + Nieten, Handschuh mit Stulpe/Knöchelpolster
      teile.push(ecyl(0.06, 0.056, 0.03, lederD, seite * 0.003, -0.45, 0.006, 1, 0.94));
      teile.push(ecyl(0.054, 0.05, 0.028, lederD, seite * 0.006, -0.545, 0.012, 1, 0.94));
      teile.push(sph(0.013, 0xa9873f, seite * 0.045, -0.45, 0.035));
      teile.push(sph(0.013, 0xa9873f, seite * 0.042, -0.545, 0.04));
      teile.push(ecyl(0.06, 0.078, 0.095, lederD, seite * 0.009, -0.605, 0.016, 1, 0.94));
    } else {
      teile.push(cyl(0.042, 0.046, 0.05, hautD, seite * 0.009, -0.59, 0.015, 0, 0, 10)); // Handgelenk
    }
    // Hand: flache Handfläche, vier leicht gekrümmte Finger, Daumen
    teile.push(sph(0.056, handFarbe, seite * 0.01, -0.67, 0.02, 0.86, 1.28, 0.55));
    teile.push(sph(0.045, shade(handFarbe, 1.08), seite * 0.01, -0.645, 0.038, 0.95, 0.8, 0.5));
    const fingerLaengen = [0.082, 0.098, 0.092, 0.072];
    for (let i = 0; i < 4; i++) {
      const fx = seite * 0.01 + (i - 1.5) * 0.024;
      const len = fingerLaengen[i];
      teile.push(seg([fx, -0.725, 0.026], [fx + (i - 1.5) * 0.004, -0.725 - len * 0.55, 0.034],
        0.0135, 0.0115, handFarbe, 6));
      teile.push(seg([fx + (i - 1.5) * 0.004, -0.725 - len * 0.55, 0.034],
        [fx + (i - 1.5) * 0.006, -0.725 - len, 0.048], 0.0115, 0.009, handFarbe, 6));
      teile.push(sph(0.014, shade(handFarbe, 1.1), fx, -0.728, 0.038, 1, 0.8, 0.7)); // Knöchel
    }
    teile.push(seg([-seite * 0.032, -0.655, 0.04], [-seite * 0.058, -0.725, 0.058],
      0.016, 0.012, handFarbe, 6));                                // Daumen
    teile.push(seg([-seite * 0.058, -0.725, 0.058], [-seite * 0.052, -0.775, 0.066],
      0.012, 0.0095, handFarbe, 6));
    return teile;
  };
  let armL: THREE.Group, armR: THREE.Group;
  if (style.arme === false && !style.weapon && !hatWerkzeug && !style.schild) {
    // Fest gemergt, aber dieselbe Armform (leicht gegenläufig geschwungen)
    const fest = (seite: 1 | -1): THREE.BufferGeometry[] =>
      armTeile(seite).map((g) => {
        g.rotateZ(seite * 0.075);
        g.rotateX(seite < 0 ? -0.13 : 0.13);
        g.translate(seite * 0.325, 1.52, 0);
        return g;
      });
    body.add(mergedMesh([...fest(-1), ...fest(1)]));
    armL = new THREE.Group(); armR = new THREE.Group(); // leere Pivots
  } else {
    const armLParts = armTeile(-1);
    if (style.schild) {
      const sf = style.schildFarbe ?? 0x2c425e;
      armLParts.push(
        cyl(0.34, 0.34, 0.05, sf, -0.14, -0.5, 0.14, Math.PI / 2, 0, 16),
        tor(0.34, 0.03, 0x9aa2ac, -0.14, -0.5, 0.17),
        tor(0.26, 0.014, shade(sf, 0.7), -0.14, -0.5, 0.172),
        sph(0.1, 0xb9c2cc, -0.14, -0.5, 0.19, 1, 1, 0.6),          // Buckel
        box(0.1, 0.52, 0.03, 0xd8d2c2, -0.14, -0.5, 0.18),         // Wappenkreuz
        box(0.52, 0.1, 0.03, 0xd8d2c2, -0.14, -0.5, 0.18),
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        armLParts.push(sph(0.018, 0x9aa2ac,
          -0.14 + Math.cos(a) * 0.315, -0.5 + Math.sin(a) * 0.315, 0.185));
      }
    }
    armL = limb(-0.325, 1.52, armLParts);
    const armRParts = armTeile(1);
    if (hatWerkzeug) armRParts.push(...werkzeugTeile(style.werkzeug!, style.werkzeugFarbe));
    armR = limb(0.325, 1.52, armRParts);
  }

  let weapon: THREE.Group | null = null;
  if (style.weapon) {
    weapon = new THREE.Group();
    weapon.position.set(0, -0.66, 0.05);
    const griff=style.griffFarbe??0x4a3826, klinge=style.klingenFarbe??0xaeb8c0;
    const vz=style.verzauberungFarbe;
    const teile:THREE.BufferGeometry[]=[cyl(0.032,0.036,0.3,griff,0,0.02,0),sph(0.055,0xa9873f,0,-0.15,0)];
    const art=style.waffenArt??'schwert';
    if(art==='axt') teile.push(cyl(0.035,0.04,0.95,griff,0,0.42,0),box(0.06,0.34,0.42,klinge,0,0.78,0.16),cone(0.16,0.34,klinge,0,0.78,0.42,Math.PI/2));
    else if(art==='bogen') teile.push(tor(0.62,0.035,griff,0,0.28,0.1,0,Math.PI/2,0.55),seg([0,0.86,-0.18],[0,-0.32,0.34],0.01,0.01,0xd8d2c2,4));
    else if(art==='stab') teile.push(cyl(0.035,0.045,1.85,griff,0,0.55,0),sph(0.13,vz??0x7a5ca8,0,1.55,0),cone(0.08,0.28,vz??0x8e62a8,0,1.78,0));
    else if(art==='dolch') teile.push(box(0.18,0.04,0.055,0xa9873f,0,0.18,0),box(0.035,0.48,0.085,klinge,0,0.44,0),cone(0.045,0.16,klinge,0,0.75,0));
    else if(art==='speer') teile.push(cyl(0.03,0.036,2.35,griff,0,0.62,0),cone(0.065,0.42,klinge,0,1.98,0),box(0.045,0.34,0.17,0x9c3b32,0,1.52,0.02,0,0,0.18),sph(0.05,0xa9873f,0,-0.58,0));
    else if(art==='armbrust') teile.push(box(0.09,0.14,0.95,griff,0,0.32,0.28,Math.PI/2-0.25),seg([-0.55,0.8,0.4],[0,0.62,0.66],0.03,0.035,klinge,6),seg([0.55,0.8,0.4],[0,0.62,0.66],0.03,0.035,klinge,6),seg([-0.55,0.8,0.4],[0.55,0.8,0.4],0.008,0.008,0xd8d2c2,4),seg([0,0.72,0.68],[0,0.72,0.05],0.016,0.008,klinge,4),box(0.16,0.2,0.3,griff,0,0.05,0.02));
    else if(art==='streitkolben') teile.push(cyl(0.035,0.04,0.82,griff,0,0.42,0),sph(0.17,klinge,0,0.92,0,1,1.15,1),cone(0.06,0.2,klinge,0,1.14,0),cone(0.06,0.2,klinge,0.16,0.92,0,0,-Math.PI/2),cone(0.06,0.2,klinge,-0.16,0.92,0,0,Math.PI/2));
    else teile.push(box(0.26,0.05,0.07,0xa9873f,0,0.18,0),box(0.045,1.02,0.11,klinge,0,0.72,0),box(0.018,0.92,0.025,0xd8dee2,0,0.7,0.055),cone(0.055,0.2,klinge,0,1.32,0));
    if(vz) teile.push(sph(0.07,vz,0,art==='stab'?1.55:0.72,0.09),tor(0.16,0.018,vz,0,0.28,0,Math.PI/2));
    weapon.add(mergedMesh(teile));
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
      sph(0.035, 0xa83a30, 0.14, -0.42, 0.78),                     // Schwimmer
    ];
    case 'bogen': return [
      seg([0, -0.12, 0.02], [0, -0.38, 0.24], 0.02, 0.028, holz, 7),
      seg([0, -0.38, 0.24], [0, -0.66, 0.3], 0.028, 0.03, holz, 7),
      seg([0, -0.66, 0.3], [0, -0.94, 0.24], 0.03, 0.028, holz, 7),
      seg([0, -0.94, 0.24], [0, -1.18, 0.04], 0.028, 0.02, holz, 7),
      seg([0, -0.12, 0.02], [0, -1.18, 0.04], 0.007, 0.007, 0xd8d2c2, 4), // Sehne
      cyl(0.036, 0.036, 0.14, 0x4a3422, 0, -0.66, 0.3, 0.12, 0, 8),       // Griffwicklung
    ];
    case 'stab': return [
      cyl(0.032, 0.04, 1.9, farbe ?? 0x5a3d24, 0, -0.35, 0.08, 0.1),
      sph(0.11, 0x7a5ca8, 0, 0.66, 0.18),                          // Kristall
      cone(0.07, 0.22, 0x8e62a8, 0, 0.82, 0.2),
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
      seg([0, -0.46, 0.1], [0, -0.3, 0.22], 0.024, 0.02, eisen, 6),
      seg([0, -0.3, 0.22], [0, -0.2, 0.38], 0.02, 0.014, eisen, 6),
      seg([0, -0.2, 0.38], [0, -0.24, 0.52], 0.014, 0.006, eisen, 6),
    ];
    case 'schaufel': return [
      cyl(0.03, 0.035, 1.05, holz, 0, -0.55, 0.08, 0.3),
      box(0.24, 0.34, 0.04, eisen, 0, -1.08, 0.24, 0.3),
    ];
    case 'krug': return [
      cyl(0.085, 0.1, 0.21, farbe ?? 0x9a6a44, 0, -0.74, 0.13, 0, 0, 10),
      tor(0.062, 0.016, farbe ?? 0x9a6a44, 0.105, -0.74, 0.13, 0, Math.PI / 2),
      sph(0.08, 0xf2ead2, 0, -0.62, 0.13, 1, 0.45, 1),              // Schaum
    ];
    case 'beutel': return [
      sph(0.17, farbe ?? 0x8a6a44, 0, -0.88, 0.08, 1, 1.15, 1),
      cyl(0.07, 0.1, 0.12, 0x6a4a30, 0, -0.66, 0.08),
    ];
    case 'buch': return [
      box(0.22, 0.3, 0.07, farbe ?? 0x4a3458, 0, -0.74, 0.14, 0.5),
      box(0.19, 0.27, 0.075, 0xf2ead2, 0.012, -0.74, 0.145, 0.5),
    ];
    case 'laterne': return [
      cyl(0.02, 0.02, 0.22, 0x3d3630, 0, -0.72, 0.08),
      box(0.2, 0.28, 0.2, 0x4c5058, 0, -0.96, 0.08),
      sph(0.075, 0xffd75e, 0, -0.96, 0.08),                        // Lichtkern
    ];
    default: return [];
  }
}

/** Aktionen über der Basis-Animation (Idle/Lauf/Schlag bleiben erhalten).
 *  t = Fortschritt 0..1; bei schwimmen/sprechen/arbeiten darf t auch eine
 *  laufende Phase 0..1 sein (Pose ist dann nahtlos loopbar).
 *  staerke: Intensität (Standard 1); bei 'bogen' die Ladung 0..1
 *  (fehlt sie, zählt t als Ladung), bei 'ausweichen' gibt das Vorzeichen
 *  die Richtung an (negativ = nach links). */
export type FigureActionArt =
  | 'keine' | 'sprung' | 'fall' | 'schwimmen' | 'sammeln' | 'bauen' | 'loot'
  | 'zauber' | 'bogen' | 'treffer' | 'tod' | 'levelup' | 'teleport'
  | 'sprechen' | 'arbeiten' | 'trinken' | 'ausweichen' | 'landen';
export interface FigureAction { art: FigureActionArt; t: number; staerke?: number }

const aFin = (v: number, d = 0): number => (Number.isFinite(v) ? v : d);
const aClamp01 = (v: number): number => Math.min(1, Math.max(0, aFin(v)));
const aSmooth = (a: number, b: number, v: number): number => {
  const t = aClamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const aPuls = (t: number): number => Math.sin(aClamp01(t) * Math.PI);
const aEaseOut = (t: number): number => 1 - Math.pow(1 - aClamp01(t), 3);

/** Laufanimation: speed in m/s (0 = stehen), swingT 0..1 für Schwertschlag,
 *  action legt eine der FigureActionArt-Posen darüber (überschreibt die
 *  betroffenen Glieder, Basis bleibt sonst). Alle Eingaben werden gegen
 *  NaN/Überlauf gesichert; ohne Action ist die Pose exakt wie bisher,
 *  und jede Action endet (außer 'tod'/'bogen' als Haltepose) neutral,
 *  sobald sie nicht mehr übergeben wird. */
export function animateFigure(fig: Figure, dt: number, speed: number, swingT = -1,
                              action?: FigureAction): void {
  const d = Math.min(0.25, Math.max(0, aFin(dt)));
  const spd = Math.max(0, aFin(speed));
  const moving = spd > 0.15;
  if (moving) fig.phase += d * (4.2 + spd * 1.15);
  const amp = moving ? Math.min(0.85, 0.35 + spd * 0.09) : 0;
  const s = Math.sin(fig.phase) * amp;
  const B = fig.body, AL = fig.armL, AR = fig.armR, LL = fig.legL, LR = fig.legR;
  // Basispose komplett zurücksetzen (keine Reste früherer Actions).
  // Gewicht: Hüfte verlagert sich über das Standbein, Schultern rotieren
  // gegen die Hüfte, Arme hängen leicht abgewinkelt vom Körper weg und
  // schwingen mit kleiner Verzögerung (cos-Anteil) statt starr zu pendeln.
  LL.rotation.set(s, 0, moving ? -0.025 : -0.012);
  LR.rotation.set(-s, 0, moving ? 0.025 : 0.012);
  AL.rotation.set(moving ? -s * 0.85 - Math.cos(fig.phase) * amp * 0.12
    : Math.sin(fig.phase) * 0.035, 0, moving ? 0.085 : 0.055);
  fig.phase += moving ? 0 : d * 1.7;
  B.position.set(moving ? Math.sin(fig.phase) * 0.02 : 0,
    moving ? Math.abs(Math.cos(fig.phase)) * 0.075
    : Math.sin(fig.phase) * 0.012, 0);
  B.scale.setScalar(1);
  B.rotation.set(moving ? Math.min(0.16, spd * 0.018) : 0,
    moving ? Math.sin(fig.phase) * 0.075 : Math.sin(fig.phase * 0.5) * 0.01,
    moving ? Math.sin(fig.phase) * 0.055 : Math.sin(fig.phase * 0.5) * 0.008);
  if (Number.isFinite(swingT) && swingT >= 0) {
    // Schlagbogen: Arm hochreißen und diagonal durchziehen
    const t = aClamp01(swingT);
    const wind = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5);
    const chop = Math.sin(Math.max(0, (t - 0.25) / 0.75) * Math.PI);
    AR.rotation.set(-2.4 * wind + 2.9 * chop, 0, -0.9 * chop);
    B.rotation.y += -0.5 * chop;
  } else {
    AR.rotation.set(moving ? s * 0.85 + Math.cos(fig.phase) * amp * 0.12
      : -Math.sin(fig.phase) * 0.035, 0, moving ? -0.085 : -0.055);
  }
  if (!action || action.art === 'keine') return;

  const t = aClamp01(action.t);
  const roh = aFin(action.staerke ?? 1, 1);
  const st = Math.min(1.5, Math.abs(roh));
  const p = aPuls(t);
  const ang = t * Math.PI * 2;
  switch (action.art) {
    case 'sprung': { // Beine angezogen/gespreizt, Arme hoch, leicht vor
      const k = Math.sqrt(p);
      B.rotation.x += 0.3 * k; B.position.y += 0.07 * p;
      LL.rotation.x = -0.95 * k; LR.rotation.x = 0.7 * k;
      LL.rotation.z = 0.18 * k; LR.rotation.z = -0.18 * k;
      AL.rotation.set(-2.7 * k, 0, 0.5 * k);
      AR.rotation.set(-2.3 * k, 0, -0.65 * k);
      break;
    }
    case 'fall': { // Panik: Arme windmühlen, Beine strampeln, Oberkörper zurück
      const rot = (t * 2) % 1 * Math.PI * 2;
      B.rotation.x = -0.2; B.rotation.z = Math.sin(ang * 2) * 0.07;
      AL.rotation.set(-rot, 0, 0.45);
      AR.rotation.set(-rot + Math.PI, 0, -0.45);
      LL.rotation.x = Math.sin(ang * 2) * 0.75;
      LR.rotation.x = -Math.sin(ang * 2) * 0.75;
      if (t >= 1) { AL.rotation.set(0, 0, 0); AR.rotation.set(0, 0, 0); }
      break;
    }
    case 'landen': { // tief in die Knie, Arme zum Ausbalancieren, dann hoch
      const k = t < 0.35 ? aSmooth(0, 0.35, t) : 1 - aSmooth(0.35, 1, t);
      B.position.y -= 0.3 * k; B.rotation.x = 0.58 * k;
      LL.rotation.x = -0.75 * k; LR.rotation.x = 0.55 * k;
      AL.rotation.set(0.55 * k, 0, 0.75 * k);
      AR.rotation.set(0.55 * k, 0, -0.75 * k);
      break;
    }
    case 'schwimmen': { // Körper flach (Kraulen): Armzüge kreisen, Beinschlag
      B.rotation.x = 1.32;
      B.rotation.z = Math.sin(ang) * 0.16;
      B.position.y = 0.14 + Math.sin(ang * 2) * 0.035;
      AL.rotation.set(-ang, 0, 0.28);
      AR.rotation.set(-ang + Math.PI, 0, -0.28);
      LL.rotation.x = Math.sin(ang * 2) * 0.55;
      LR.rotation.x = -Math.sin(ang * 2) * 0.55;
      break;
    }
    case 'sammeln': { // gebückt pflücken/hacken (3 Züge über die Dauer)
      const e = aSmooth(0, 0.18, t) * (1 - aSmooth(0.82, 1, t));
      B.rotation.x = 0.8 * e; B.position.y -= 0.16 * e;
      AR.rotation.set(e * (-0.25 + Math.sin(ang * 3) * 0.6), 0, -0.15 * e);
      AL.rotation.set(0.4 * e, 0, 0.35 * e);
      LL.rotation.x = -0.3 * e; LR.rotation.x = 0.35 * e;
      break;
    }
    case 'bauen': { // aufrecht hämmern: rechter Arm über Kopf, linker hält
      const e = aSmooth(0, 0.12, t) * (1 - aSmooth(0.88, 1, t));
      const h = (1 + Math.sin(ang * 3)) / 2; // 1 = ausgeholt, 0 = Schlag
      AR.rotation.set(e * (-0.65 - 1.75 * h), 0, -0.2 * e);
      AL.rotation.set(-0.9 * e, 0, 0.25 * e);
      B.rotation.x = e * (0.42 - 0.24 * h);
      B.position.y -= e * 0.06 * (1 - h);
      LL.rotation.x = -0.28 * e; LR.rotation.x = 0.32 * e;
      break;
    }
    case 'loot': { // tief bücken, mit rechts greifen, wieder hoch
      const e = aSmooth(0, 0.3, t) * (1 - aSmooth(0.72, 1, t));
      const griff = Math.sin(aClamp01((t - 0.35) / 0.3) * Math.PI);
      B.rotation.x = 1.0 * e; B.rotation.y = 0.28 * e;
      B.position.y -= 0.22 * e;
      AR.rotation.set(e * (0.15 + 0.55 * griff), 0, -0.2 * e);
      AL.rotation.set(0.3 * e, 0, 0.45 * e);
      LL.rotation.x = -0.4 * e; LR.rotation.x = 0.45 * e;
      break;
    }
    case 'zauber': { // beide Arme kreisen hoch, dann Stoß nach vorn
      const wind = aSmooth(0, 0.4, t), thrust = aSmooth(0.4, 0.62, t);
      const k = 1 - aSmooth(0.82, 1, t);
      AL.rotation.set((-2.75 * wind + 1.25 * thrust) * k, 0,
        (0.6 * wind - 0.35 * thrust) * k);
      AR.rotation.set((-2.75 * wind + 1.25 * thrust) * k, 0,
        (-0.6 * wind + 0.35 * thrust) * k);
      B.rotation.y = (-0.5 * wind + 0.95 * thrust) * k;
      B.rotation.x = (-0.16 * wind + 0.32 * thrust) * k;
      B.position.y += 0.09 * wind * k;
      LL.rotation.x = -0.35 * k; LR.rotation.x = 0.4 * k;
      break;
    }
    case 'bogen': { // Haltepose: links zielt, rechts zieht (staerke = Ladung)
      const c = aClamp01(action.staerke ?? t);
      const zittern = Math.sin(fig.phase * 9) * 0.02 * c * c;
      B.rotation.y = 0.4; B.rotation.x = 0.06; B.rotation.z = -0.06 * c;
      AL.rotation.set(-1.52 + zittern, 0, 0.14);
      AR.rotation.set(-1.22 - 0.28 * c, -0.35 * c, 0.3 + 0.8 * c);
      LL.rotation.x = -0.2; LR.rotation.x = 0.24;
      break;
    }
    case 'treffer': { // schnelles Zurückzucken, Arme reißen hoch
      const k = Math.sin(Math.sqrt(t) * Math.PI) * st;
      B.rotation.x -= 0.4 * k; B.rotation.y += 0.32 * k;
      B.rotation.z += 0.13 * k; B.position.z -= 0.15 * k;
      AL.rotation.set(-1.15 * k, 0, 0.85 * k);
      AR.rotation.set(-0.75 * k, 0, -0.95 * k);
      LL.rotation.x = 0.45 * k; LR.rotation.x = -0.35 * k;
      break;
    }
    case 'tod': { // rückwärts umfallen und liegen bleiben (t=1 = Endpose)
      const k = aEaseOut(t);
      B.rotation.x = -1.48 * k; B.rotation.z = 0.09 * k;
      B.position.y = 0.04 * k;
      AL.rotation.set(-0.45 * k, 0, 1.2 * k);
      AR.rotation.set(0.35 * k, 0, -1.05 * k);
      LL.rotation.set(0.14 * k, 0, 0.16 * k);
      LR.rotation.set(-0.1 * k, 0, -0.12 * k);
      break;
    }
    case 'levelup': { // Arme hoch (V), zweimal hüpfen
      const e = aSmooth(0, 0.15, t) * (1 - aSmooth(0.85, 1, t));
      const welle = Math.sin(ang * 2) * 0.2;
      B.position.y += Math.abs(Math.sin(t * Math.PI * 2)) * 0.34 * (1 - t * 0.25);
      B.rotation.y = Math.sin(ang) * 0.2;
      AL.rotation.set((-2.95 + welle) * e, 0, 0.6 * e);
      AR.rotation.set((-2.95 - welle) * e, 0, -0.6 * e);
      LL.rotation.x = Math.sin(ang * 2) * 0.45;
      LR.rotation.x = -Math.sin(ang * 2) * 0.45;
      break;
    }
    case 'teleport': { // drehen + schrumpfen + abheben, Ende exakt neutral
      if (t >= 1) break;
      const shrink = p;
      const sk = Math.max(0.05, 1 - 0.88 * shrink);
      B.rotation.y = (t * 4 * Math.PI) % (Math.PI * 2);
      B.scale.set(sk, Math.max(0.05, 1 - 0.72 * shrink), sk);
      B.position.y += 0.38 * shrink;
      AL.rotation.set(-2.85 * shrink, 0, 0.3 * shrink);
      AR.rotation.set(-2.85 * shrink, 0, -0.3 * shrink);
      LL.rotation.x = -0.6 * shrink; LR.rotation.x = -0.6 * shrink;
      break;
    }
    case 'sprechen': { // Gesten + Nicken (Phase, nahtlos loopbar)
      const g = Math.sin(ang), g2 = Math.sin(ang * 2 + 1.3);
      AR.rotation.set(-0.9 + g * 0.42, 0, -0.3 + g2 * 0.2);
      AL.rotation.set(-0.5 - g * 0.32, 0, 0.38);
      B.rotation.y = g * 0.15;
      B.rotation.x = 0.07 + g2 * 0.05;
      B.rotation.z = g * 0.035;
      break;
    }
    case 'arbeiten': { // beide Arme im Wechsel schieben/ziehen (Phase)
      const push = Math.sin(ang);
      AL.rotation.set(-0.95 + push * 0.52, 0, 0.18);
      AR.rotation.set(-0.95 - push * 0.52, 0, -0.18);
      B.rotation.x = 0.34 + push * 0.14;
      B.rotation.y = push * 0.13;
      B.position.y -= 0.05;
      LL.rotation.x = -0.35; LR.rotation.x = 0.4;
      break;
    }
    case 'trinken': { // Krug an den Mund, Kopf/Körper leicht zurück
      const e = aSmooth(0, 0.3, t) * (1 - aSmooth(0.76, 1, t));
      AR.rotation.set(-2.3 * e, 0, -0.4 * e);
      AL.rotation.set(-0.35 * e, 0, 0.3 * e);
      B.rotation.x = -0.22 * e; B.position.y += 0.03 * e;
      break;
    }
    case 'ausweichen': { // Seitrolle als Neigung + Hüpfer (Vorzeichen = Seite)
      const dir = roh < 0 ? -1 : 1;
      const k = p * Math.min(1, st);
      B.rotation.z = dir * 1.08 * k;
      B.rotation.x = 0.38 * k; B.rotation.y = dir * 0.55 * k;
      B.position.x = dir * 0.44 * k;
      B.position.y += 0.2 * k;
      AL.rotation.set(-0.95 * k, 0, 0.65 * k);
      AR.rotation.set(0.65 * k, 0, -0.65 * k);
      LL.rotation.x = -0.85 * k; LR.rotation.x = 0.75 * k;
      break;
    }
    default: break;
  }
}

/**
 * First-Person-Ansicht: Arme/Hände + Waffe als EIN gemergtes Mesh
 * (1 Draw Call), Front = -Z (Kamera-Blickrichtung), Farben aus dem Style.
 * Die Gruppe wird an die Kamera gehängt; Position/Rotation setzt main
 * (sinnvoll z. B. position (0, -0.05, 0), Waffe ragt nach -Z ins Bild).
 * waffenArt bestimmt die Waffe (Bogen groß links/Mitte mit aufgelegtem
 * Pfeil und gezogenem Sehnenarm rechts, Nahkampf/Stab rechts),
 * ohne waffenArt wird werkzeug gemappt, sonst Schwert.
 */
export function makeViewWeapon(style: FigureStyle): THREE.Group {
  const art = style.waffenArt
    ?? (style.werkzeug === 'bogen' || style.werkzeug === 'stab'
      || style.werkzeug === 'dolch' || style.werkzeug === 'axt'
      ? style.werkzeug : 'schwert');
  const griff = style.griffFarbe ?? 0x4a3826;
  const klinge = style.klingenFarbe ?? 0xaeb8c0;
  const vz = style.verzauberungFarbe;
  const parts: THREE.BufferGeometry[] = [];
  // Arm von der unteren Bildecke zur Hand: Ärmel (shirt), Stulpe (cloak),
  // Unterarm + Hand + Finger (skin).
  const arm = (seite: 1 | -1, hand: V3, ellbogen: V3): void => {
    parts.push(seg([seite * 0.54, -0.54, 0.14], ellbogen, 0.09, 0.072, style.shirt, 9));
    parts.push(seg(ellbogen, hand, 0.062, 0.052, style.skin, 9));
    const stulpe: V3 = [ellbogen[0] + (hand[0] - ellbogen[0]) * 0.18,
      ellbogen[1] + (hand[1] - ellbogen[1]) * 0.18,
      ellbogen[2] + (hand[2] - ellbogen[2]) * 0.18];
    parts.push(seg(ellbogen, stulpe, 0.078, 0.07, style.cloak, 9));
    // Handschuh-Hand: Handrücken aus Leder, vier Finger um den Griff
    // gekrümmt (zwei Segmente je Finger), Daumen auf der Gegenseite.
    parts.push(sph(0.072, style.skin, hand[0], hand[1], hand[2], 0.9, 1.05, 1.12));
    parts.push(sph(0.064, 0x4a3422, hand[0] + seite * 0.012, hand[1] + 0.018,
      hand[2] + 0.03, 0.95, 0.9, 1.05));
    for (let i = 0; i < 4; i++) {
      const fx = hand[0] + (i - 1.5) * 0.038;
      parts.push(seg([fx, hand[1] - 0.01, hand[2] - 0.055],
        [fx, hand[1] - 0.075, hand[2] - 0.045], 0.021, 0.018, 0x4a3422, 6));
      parts.push(seg([fx, hand[1] - 0.075, hand[2] - 0.045],
        [fx, hand[1] - 0.095, hand[2] + 0.005], 0.018, 0.014, 0x4a3422, 6));
      parts.push(sph(0.022, 0x64462c, fx, hand[1] - 0.005, hand[2] - 0.058, 1, 0.8, 0.8));
    }
    parts.push(seg([hand[0] - seite * 0.055, hand[1] + 0.01, hand[2] - 0.02],
      [hand[0] - seite * 0.07, hand[1] - 0.055, hand[2] - 0.055], 0.023, 0.017, 0x4a3422, 6));
  };
  if (art === 'bogen') {
    // Großer Bogen links/Mitte, Bauch zum Ziel (-Z), Sehne gezogen.
    const griffP: V3 = [-0.16, -0.02, -0.92];
    const oben: V3 = [-0.16, 0.78, -0.7], unten: V3 = [-0.16, -0.8, -0.7];
    const zug: V3 = [-0.04, -0.02, -0.42];
    parts.push(
      seg(oben, [-0.16, 0.4, -0.88], 0.026, 0.034, griff, 8),
      seg([-0.16, 0.4, -0.88], griffP, 0.034, 0.04, griff, 8),
      seg(griffP, [-0.16, -0.42, -0.88], 0.04, 0.034, griff, 8),
      seg([-0.16, -0.42, -0.88], unten, 0.034, 0.026, griff, 8),
      seg(oben, zug, 0.007, 0.007, 0xd8d2c2, 4),          // Sehne
      seg(zug, unten, 0.007, 0.007, 0xd8d2c2, 4),
      seg(zug, [-0.16, -0.02, -1.22], 0.014, 0.014, 0x8a6a44, 6), // Pfeil
      cone(0.032, 0.13, klinge, -0.16, -0.02, -1.28, -Math.PI / 2),
      box(0.012, 0.11, 0.16, vz ?? 0xa83a30, -0.16, -0.02, -0.5), // Befiederung
      box(0.11, 0.012, 0.16, vz ?? 0xd8d2c2, -0.16, -0.02, -0.5),
    );
    arm(-1, griffP, [-0.42, -0.34, -0.42]);
    arm(1, zug, [0.46, -0.44, -0.18]);
  } else {
    const handR: V3 = art === 'stab' ? [0.31, -0.06, -0.68] : [0.26, -0.2, -0.58];
    arm(1, handR, [0.48, -0.48, -0.24]);
    if (art === 'stab') {
      const kristall = vz ?? 0x7a5ca8;
      parts.push(
        seg([0.35, -0.64, -0.28], [0.3, 0.52, -0.94], 0.042, 0.036, griff, 9),
        sph(0.115, kristall, 0.3, 0.67, -1.0),
        cone(0.07, 0.26, kristall, 0.3, 0.86, -1.03, -0.18),
        tor(0.165, 0.018, kristall, 0.3, 0.67, -1.0, 0.7, 0.45),
        sph(0.045, kristall, -0.3, -0.14, -0.64),          // Magie in linker Hand
      );
      arm(-1, [-0.3, -0.26, -0.6], [-0.52, -0.52, -0.2]);
    } else {
      arm(-1, [-0.34, -0.38, -0.5], [-0.53, -0.55, -0.18]);
      parts.push(seg([0.235, -0.32, -0.5], [0.285, -0.06, -0.63], 0.036, 0.034, griff, 8));
      parts.push(sph(0.052, 0xa9873f, 0.23, -0.35, -0.49)); // Knauf
      if (art === 'axt') {
        parts.push(
          seg([0.28, -0.08, -0.62], [0.4, 0.44, -0.92], 0.04, 0.036, griff, 8),
          box(0.07, 0.32, 0.36, klinge, 0.4, 0.38, -0.94, -0.45),
          cone(0.16, 0.32, klinge, 0.4, 0.38, -1.18, -Math.PI / 2),
          cone(0.05, 0.2, klinge, 0.4, 0.4, -0.68, Math.PI / 2),
        );
      } else if (art === 'streitkolben') {
        parts.push(
          seg([0.28, -0.08, -0.62], [0.38, 0.3, -0.88], 0.04, 0.036, griff, 8),
          sph(0.16, klinge, 0.4, 0.44, -0.96, 1, 1.15, 1),
          cone(0.055, 0.2, klinge, 0.4, 0.66, -0.99, -0.2),
          cone(0.055, 0.2, klinge, 0.58, 0.44, -0.96, 0, -Math.PI / 2),
          cone(0.055, 0.2, klinge, 0.22, 0.44, -0.96, 0, Math.PI / 2),
          cone(0.055, 0.2, klinge, 0.4, 0.44, -1.16, -Math.PI / 2),
        );
      } else { // schwert / dolch: Klinge diagonal hoch nach vorn
        const lang = art === 'dolch' ? 0.44 : 0.9;
        const mitte: V3 = [0.285 + lang * 0.085, -0.05 + lang * 0.45, -0.63 - lang * 0.22];
        parts.push(
          box(0.25, 0.04, 0.065, 0xa9873f, 0.285, -0.05, -0.63, -0.45, 0, -0.15),
          box(0.04, lang, 0.1, klinge, mitte[0], mitte[1], mitte[2], -0.45, 0, -0.15),
          box(0.016, lang * 0.92, 0.028, 0xd8dee2,
            mitte[0], mitte[1], mitte[2] - 0.045, -0.45, 0, -0.15),
          cone(0.055, 0.2, klinge, mitte[0] + lang * 0.085,
            mitte[1] + lang * 0.5, mitte[2] - lang * 0.24, -0.45, -0.15),
        );
      }
      if (vz) {
        parts.push(sph(0.06, vz, 0.34, 0.18, -0.82),
          tor(0.14, 0.016, vz, 0.3, -0.02, -0.66, Math.PI / 2.4));
      }
    }
  }
  const gruppe = new THREE.Group();
  gruppe.name = 'viewWeapon';
  gruppe.userData.waffenArt = art;
  const mesh = mergedMesh(parts);
  mesh.frustumCulled = false; // hängt an der Kamera, nie wegcullen
  gruppe.add(mesh);
  return gruppe;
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

const HAUTTOENE = [0xdfae86, 0xd29c74, 0xbc8c66, 0xe4b892, 0xac7e5c];
const HAARFARBEN = [0x36281a, 0x1f1a16, 0x6e4424, 0x94703e, 0x54341f, 0x7d7a72, 0xc9b892];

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
    shirt: 0x5f6b4a, pants: 0x54432f, cloak: 0x4c5a3c,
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
      return { ...basis, ...farben([0x4a3458, 0x3e2c4e], [0x5d466e, 0x523e62], [0x342a42]),
        hair: 0xc9c2b2, frisur: 'dutt', bart: 'keiner', kette: true,
        hut: rng() < 0.5 ? 'krone' : 'keiner', werkzeug: 'buch', arme: true, scale: 1.02 };
    case 'haendler':
      return { ...basis, ...farben([0x7a5a3a, 0x58425e, 0x7d5e38, 0x5c6b8a], [0x86603a, 0x644458, 0x6e5a44]),
        hut: wahl(['federhut', 'kappe', 'keiner'] as const), kette: rng() < 0.5,
        schuerze: weiblich, schuerzeFarbe: 0xc9bda2,
        werkzeug: wahl(['beutel', 'buch'] as const), arme: true };
    case 'schmied':
      return { ...basis, ...farben([0x6e4a33, 0x5c4030], [0x3d332a], [0x453729, 0x3a2e22]),
        hair: wahl([0x1f1a16, 0x2a2018]), bart: weiblich ? 'keiner' : wahl(['kurz', 'lang'] as const),
        schuerze: true, schuerzeFarbe: 0x4a3826, umhangAn: false,
        werkzeug: 'hammer', breite: 1.12 + rng() * 0.08, arme: true };
    case 'wache':
      return { ...basis, ...farben([0x5a6470, 0x4c5866], [0x2c425e, 0x6e3436], [0x3a4048]),
        hut: 'helm', hutFarbe: 0x9aa2ac, ruestung: wahl(['kette', 'platte'] as const),
        weapon: true, schild: true, schildFarbe: wahl([0x2c425e, 0x6e3436, 0x3a5238]),
        bart: weiblich ? 'keiner' : basis.bart, arme: true, scale: 1.0 + rng() * 0.06 };
    case 'bauer':
      return { ...basis, ...farben([0x96754e, 0x6e7a4e, 0x96543e, 0x6e7c62], [0x7c6246], [0x60503a, 0x54432f]),
        hut: weiblich ? 'kopftuch' : 'strohhut', hutFarbe: weiblich ? wahl([0xa84e44, 0x4e6a84, 0xc2a05c]) : 0xbf9f5e,
        schuerze: weiblich, schuerzeFarbe: 0xd8cfba, umhangAn: false,
        werkzeug: wahl(['sichel', 'schaufel'] as const), arme: true };
    case 'magier':
      return { ...basis, ...farben([0x362c52, 0x2c4258, 0x4a2e4a], [0x40386a, 0x2e385c, 0x56385e], [0x2e2a4a]),
        hut: 'spitzhut', hutFarbe: wahl([0x362c52, 0x2c4258, 0x4a2e4a]),
        bart: weiblich ? 'keiner' : 'lang', bartFarbe: 0xc9c2b2,
        werkzeug: 'stab', arme: true };
    case 'wirtin':
      return { ...basis, ...farben([0x7c3833, 0x644458, 0x865236], [0x8e4c36], [0x5c4038]),
        frisur: wahl(['dutt', 'zopf'] as const), bart: 'keiner',
        schuerze: true, schuerzeFarbe: 0xded2ba, umhangAn: false,
        werkzeug: 'krug', arme: true };
    case 'jaeger':
      return { ...basis, ...farben([0x4a5c3a, 0x3d5230, 0x5c6b3a], [0x3d4a3a, 0x2f3a2c], [0x4a4030]),
        kapuze: rng() < 0.6, hut: rng() < 0.4 ? 'kappe' : 'keiner', hutFarbe: 0x4a5c3a,
        ruestung: 'leder', werkzeug: 'bogen', arme: true };
    case 'fischer':
      return { ...basis, ...farben([0x375c5c, 0x4e6a76, 0x8a9a7a], [0x4e684e], [0x4a4038, 0x3a4a5c]),
        hut: wahl(['strohhut', 'muetze'] as const),
        hutFarbe: wahl([0xbf9f5e, 0x375c5c, 0x7c3833]),
        schuerze: true, schuerzeFarbe: 0x6b7a72, umhangAn: false,
        werkzeug: 'angel', arme: true };
    case 'kapitaen':
      return { ...basis, ...farben([0x2c425e, 0x22344e], [0x6e3436, 0x2c425e], [0x2b3442]),
        hut: 'kapitaenshut', hutFarbe: 0x22344e, kette: true,
        werkzeug: 'buch', arme: true, scale: 1.02 };
    case 'matrose':
      return { ...basis, ...farben([0xc9c2b2, 0xa4b2ba, 0x8aa2b0], [0x2e5064], [0x3a4a5c, 0x2b3442]),
        hut: 'muetze', hutFarbe: wahl([0x2e5064, 0x7c3833, 0xc9c2b2]),
        umhangAn: false, werkzeug: rng() < 0.5 ? 'beutel' : 'keines', arme: true };
    case 'arbeiter':
      return { ...basis, ...farben([0x9c7c4c, 0x8a6a44, 0xa88a5c], [0x6e5a44], [0x5c4a33, 0x4a4038]),
        hut: wahl(['kappe', 'muetze', 'keiner'] as const),
        hutFarbe: wahl([0x6e5a44, 0x7c3833, 0x3d5a7a]),
        umhangAn: false, breite: 1.05 + rng() * 0.12,
        werkzeug: wahl(['beutel', 'schaufel', 'keines'] as const), arme: true };
    case 'salzarbeiter':
      return { ...basis, ...farben([0xd8cfba, 0xc9bda2, 0xbfb298], [0xb8a888], [0x8a7a5e, 0x7a6a52]),
        hut: weiblich ? 'kopftuch' : 'strohhut',
        hutFarbe: weiblich ? wahl([0xd8cfba, 0xa84e44]) : 0xbf9f5e,
        schuerze: true, schuerzeFarbe: 0xe2dac6, umhangAn: false,
        werkzeug: wahl(['schaufel', 'beutel'] as const), arme: true };
    case 'holzfaeller':
      return { ...basis, ...farben([0x7c3833, 0x5c6636, 0x7a5230], [0x4a4030], [0x4a4038]),
        hut: 'muetze', hutFarbe: wahl([0x7c3833, 0x3a5238]),
        ruestung: 'leder', umhangAn: false, breite: 1.08 + rng() * 0.1,
        werkzeug: 'axt', arme: true };
    case 'kind':
      return { ...basis, ...farben([0x96504a, 0x4a6078, 0xa8905c, 0x5a7a52], [0x9c5a50, 0x546a80], [0x55626e]),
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
        ...farben([0x55663f, 0x655a70, 0x8a6f4a, 0x4a5f74, 0x8f5a4a],
          [0x5c6e48, 0x54465e, 0x7a5f42], [0x54432f, 0x463c32]),
        hut: wahl(['keiner', 'keiner', 'kappe', 'kopftuch'] as const),
        hutFarbe: wahl([0x7c3833, 0x3d5a7a, 0xc2a05c]),
        werkzeug: rng() < 0.35 ? wahl(['beutel', 'laterne'] as const) : 'keines',
        arme: true };
  }
}

// ---------- Tiere / Gegner ----------

export interface Creature { group: THREE.Group; body: THREE.Group; phase: number }

/** Ratten-Varianten: Keller (normal), Kanal (groß/dunkel), Seuche (grün),
 *  Boss (Rattenkönig Groll, Krone + Umhang, deutlich größer). */
export type RatVariante = 'keller' | 'kanal' | 'seuche' | 'boss';

/**
 * Ratte (v1.1.1 komplett neu, Ronny: „fast alle wie Mäuse“): hundegroßer
 * Gegner statt Maus – langer keilförmiger Kopf mit Nagezähnen, große
 * runde Ohren, Schnurrhaare, gewölbter Rücken mit Fellzacken, kräftige
 * Hinterläufe, langer geringelter Schwanz. Keller ~0,9 m hoch / ~1,9 m
 * Körperlänge, Kanal ~1,1 m, Seuche mit grünen Pusteln, Boss ~1,4 m mit
 * Goldkrone. 3 Meshes (Leib+Beine, Kopf-Pivot, Schwanz-Pivot).
 * Aufrufer ohne Argument bekommen die Kellerratte wie bisher.
 */
export function makeRat(variante: RatVariante = 'keller'): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const paletten: Record<RatVariante,
    { fell: number; dunkel: number; hell: number; haut: number; auge: number; skala: number }> = {
    keller: { fell: 0x6a5f52, dunkel: 0x463d33, hell: 0xb8a892, haut: 0xc98a8a, auge: 0xd63a2e, skala: 0.95 },
    kanal:  { fell: 0x3f4a44, dunkel: 0x27302b, hell: 0x7d8a7a, haut: 0xa87a72, auge: 0xff5a2e, skala: 1.18 },
    seuche: { fell: 0x5c6b3f, dunkel: 0x3a4726, hell: 0xa8b47a, haut: 0xb8a86a, auge: 0xaef03a, skala: 1.08 },
    boss:   { fell: 0x54483c, dunkel: 0x33291f, hell: 0xc2b096, haut: 0xd89a8a, auge: 0xff3a2e, skala: 1.5 },
  };
  const { fell, dunkel, hell, haut, auge, skala } = paletten[variante];
  const parts: THREE.BufferGeometry[] = [
    ball(0.5, fell, 0, 0.52, -0.08, 0.82, 0.78, 1.45),           // Leib (lang, nicht kugelig)
    ball(0.44, fell, 0, 0.56, -0.46, 0.86, 0.82, 1.0),           // kräftige Hinterhand
    ball(0.4, fell, 0, 0.58, 0.34, 0.8, 0.8, 0.95),              // Schultern
    ball(0.42, dunkel, 0, 0.72, -0.1, 0.62, 0.5, 1.55),          // dunkler Rücken
    ball(0.4, hell, 0, 0.38, 0.02, 0.72, 0.66, 1.35),            // heller Bauch
    seg([0, 0.6, 0.42], [0, 0.64, 0.72], 0.3, 0.24, fell, 9),    // Hals
  ];
  // Fellzacken entlang der Wirbelsäule (struppig, kein glatter Mausleib)
  for (let i = 0; i < 9; i++) {
    const z = 0.42 - i * 0.14;
    const y = 0.92 - Math.abs(i - 3) * 0.028;
    parts.push(cone(0.045, 0.2, dunkel, Math.sin(i * 2.9) * 0.07, y, z, -0.65, Math.sin(i * 1.8) * 0.3));
  }
  // Beine im Laufschritt in den Leib gemergt: Vorderbeine schlank,
  // Hinterbeine mit dickem Schenkel + langem Fuß + Krallen.
  for (const sx of [-1, 1]) {
    const vorn = sx < 0; // diagonaler Schritt
    const fz = vorn ? 0.52 : 0.3, hz = vorn ? -0.62 : -0.38;
    parts.push(ball(0.17, fell, sx * 0.27, 0.5, 0.38, 0.7, 1.15, 0.95)); // Schulter
    parts.push(seg([sx * 0.27, 0.52, 0.4], [sx * 0.27, 0.24, fz - 0.06], 0.085, 0.06, fell, 8));
    parts.push(seg([sx * 0.27, 0.24, fz - 0.06], [sx * 0.27, 0.06, fz], 0.055, 0.045, dunkel, 8));
    parts.push(box(0.13, 0.06, 0.26, haut, sx * 0.27, 0.03, fz + 0.07)); // Vorderpfote
    parts.push(ball(0.27, fell, sx * 0.3, 0.52, -0.46, 0.68, 1.05, 1.25)); // Hinterschenkel
    parts.push(seg([sx * 0.3, 0.42, -0.5], [sx * 0.3, 0.16, hz - 0.08], 0.09, 0.055, fell, 8));
    parts.push(box(0.14, 0.06, 0.36, haut, sx * 0.3, 0.03, hz + 0.1));    // langer Hinterfuß
    for (const toe of [-0.04, 0, 0.04]) {
      parts.push(cone(0.015, 0.08, 0xe8dfc8, sx * 0.27 + toe, 0.03, fz + 0.23, Math.PI / 2));
      parts.push(cone(0.015, 0.09, 0xe8dfc8, sx * 0.3 + toe, 0.03, hz + 0.3, Math.PI / 2));
    }
  }
  if (variante === 'seuche') {
    // Grüne Pusteln + Schleimflecken auf Rücken und Flanken
    const pusteln: V3[] = [[0.18, 0.86, 0.18], [-0.24, 0.8, -0.12], [0.3, 0.66, -0.4],
      [-0.16, 0.9, -0.42], [0.1, 0.94, -0.2], [-0.32, 0.6, 0.24], [0.34, 0.58, 0.06]];
    for (const [x, y, z] of pusteln) {
      parts.push(ball(0.075, 0x8ac23a, x, y, z));
      parts.push(ball(0.04, 0xd8f07a, x, y + 0.055, z));
    }
  }
  if (variante === 'kanal') {
    // Algen-/Schlammflecken + Narbe auf der Flanke
    parts.push(ball(0.2, 0x4a6b3a, 0.34, 0.62, -0.2, 0.35, 0.8, 1.2));
    parts.push(ball(0.16, 0x4a6b3a, -0.35, 0.7, 0.16, 0.35, 0.75, 1.1));
    parts.push(box(0.03, 0.3, 0.06, 0xc9a08a, 0.4, 0.66, 0.28, 0, 0, 0.5));
  }
  if (variante === 'boss') {
    // Zerfetzter roter Umhang + Goldkette (Krone sitzt auf dem Kopf)
    parts.push(box(0.78, 0.95, 0.07, 0x7a1f24, 0, 0.62, -0.82, 0.35));
    parts.push(box(0.5, 0.7, 0.07, 0x8c2b2b, -0.3, 0.52, -0.86, 0.45, 0, 0.18));
    parts.push(box(0.44, 0.62, 0.07, 0x6b1a20, 0.32, 0.56, -0.84, 0.4, 0, -0.15));
    parts.push(tor(0.3, 0.045, 0xc9a227, 0, 0.62, 0.52, 1.15));
    parts.push(ball(0.09, 0xe8c84a, 0, 0.36, 0.74, 1, 1.2, 0.5));
  }
  body.add(flatMesh(parts));
  // Langer Keilkopf als Pivot: Schnauze, Nagezähne, Ohren, Schnurrhaare
  const headParts: THREE.BufferGeometry[] = [
    ball(0.3, fell, 0, 0.02, 0.02, 0.78, 0.8, 1.05),             // Schädel
    ball(0.2, fell, -0.16, -0.06, 0.06, 0.6, 0.9, 1.0),          // Backen
    ball(0.2, fell, 0.16, -0.06, 0.06, 0.6, 0.9, 1.0),
    seg([0, 0.02, 0.16], [0, -0.04, 0.58], 0.17, 0.075, fell, 9), // lange Schnauze
    ball(0.15, hell, 0, -0.08, 0.4, 0.72, 0.62, 1.5),            // helle Schnauzenunterseite
    ball(0.065, haut, 0, -0.02, 0.62, 1.05, 0.85, 0.9),          // Nase
    ball(0.02, 0x4a2c2c, -0.035, -0.03, 0.67),                    // Nüstern
    ball(0.02, 0x4a2c2c, 0.035, -0.03, 0.67),
    seg([0, -0.14, 0.1], [0, -0.15, 0.44], 0.1, 0.06, hell, 8),  // Unterkiefer
    box(0.045, 0.16, 0.035, 0xf6efdc, -0.04, -0.17, 0.52, 0.15), // Nagezähne (groß!)
    box(0.045, 0.16, 0.035, 0xf6efdc, 0.04, -0.17, 0.52, 0.15),
    cone(0.02, 0.09, 0xf6efdc, -0.1, -0.14, 0.4, Math.PI),        // Seitenzähne
    cone(0.02, 0.09, 0xf6efdc, 0.1, -0.14, 0.4, Math.PI),
    ball(0.055, auge, -0.155, 0.1, 0.2),                          // Glutaugen
    ball(0.055, auge, 0.155, 0.1, 0.2),
    ball(0.024, 0x1c0c0c, -0.17, 0.1, 0.245),                     // Pupillen
    ball(0.024, 0x1c0c0c, 0.17, 0.1, 0.245),
    box(0.15, 0.04, 0.07, dunkel, -0.15, 0.19, 0.18, -0.2, -0.35, 0.3), // Brauen (böse)
    box(0.15, 0.04, 0.07, dunkel, 0.15, 0.19, 0.18, -0.2, 0.35, -0.3),
    ball(0.16, dunkel, -0.19, 0.27, -0.08, 1, 1.05, 0.38),       // große runde Ohren
    ball(0.16, dunkel, 0.19, 0.27, -0.08, 1, 1.05, 0.38),
    ball(0.11, haut, -0.19, 0.27, -0.03, 1, 1.05, 0.3),          // Innenohr
    ball(0.11, haut, 0.19, 0.27, -0.03, 1, 1.05, 0.3),
  ];
  // Schnurrhaare
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      headParts.push(seg([sx * 0.07, -0.03 - i * 0.03, 0.52],
        [sx * 0.46, 0.03 - i * 0.07, 0.66], 0.005, 0.002, 0xf2ead8, 4));
    }
    headParts.push(cone(0.055, 0.2, dunkel, sx * 0.22, -0.14, -0.02, -2.8, -sx * 0.3)); // Backenzacken
  }
  if (variante === 'boss') {
    // Krone aus Kanalgold, leicht schief
    headParts.push(cyl(0.21, 0.23, 0.13, 0xc9a227, 0.03, 0.34, -0.04, 0, 0.14, 12));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      headParts.push(cone(0.045, 0.2, 0xe8c84a,
        0.03 + Math.cos(a) * 0.19, 0.48, -0.04 + Math.sin(a) * 0.19, 0, 0.14));
    }
    headParts.push(ball(0.05, 0xb03030, 0.03, 0.34, 0.19));
  }
  const head = addHead(body, 0, 0.64, 0.6, headParts);
  // Langer geringelter Schwanz als Pivot (schwingt beim Laufen)
  const tailParts: THREE.BufferGeometry[] = [];
  const tailPts: V3[] = [[0, 0, 0], [0.04, -0.1, -0.42], [0.14, -0.2, -0.82],
    [0.3, -0.26, -1.16], [0.52, -0.24, -1.42]];
  for (let i = 0; i < tailPts.length - 1; i++) {
    tailParts.push(seg(tailPts[i], tailPts[i + 1],
      0.055 - i * 0.011, 0.044 - i * 0.011, i % 2 ? haut : dunkel, 7));
  }
  const tail = addTail(body, 0, 0.58, -0.78, tailParts);
  group.scale.setScalar(skala);
  return finishCreature(group, body, [], { gaitRate: 1.55, bobAmp: 0.04, head, tail });
}

/** Fellfarben-Varianten des Wolfs ('weiss' = Frostwolf). */
export type WolfFarbVariante = 'grau' | 'braun' | 'schwarz' | 'weiss';

/**
 * Wolf (v1.1.3 KOMPLETT neu – Ronnys Screenshot: „sieht immer noch aus
 * wie Maus/Ratte“, klein/rund/rosa): Das alte Modell war ein Kugel-Rumpf
 * mit in den Körper gemergten Stummelbeinen (keine Bein-Animation!).
 * Jetzt echte Wolf-Proportionen: Widerrist ~1,15 m, Körperlänge ~1,6 m
 * (Nasenspitze bis Rutenansatz), schmaler langer Rumpf, Bauch hoch über
 * dem Boden (lange Beine sichtbar), Kopf hoch getragen mit langer
 * schmaler Schnauze + Fangzähnen, große spitze Ohren, Nackenmähne mit
 * Fellzacken, buschige gesenkte Rute als eigenes Pivot, 4 Beine als
 * animierte Pivots im Trab (diagonal), Angriffs-Sprung über
 * body.userData.lungeT (main.ts setzt ihn beim Biss).
 * Kein Rosa mehr: Innenohr/Pfoten in gedeckten Fellfarben.
 * Meshes: Rumpf + Kopf + Rute + 4 Beine = 7 (NPCs werden distanz-
 * gegated, Benchmark-Budget bleibt; Wölfe sind der Blickfang).
 */
export function makeWolf(farbVariante: WolfFarbVariante = 'grau'): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const paletten: Record<WolfFarbVariante,
    { fell: number; mittel: number; dunkel: number; hell: number; schnauze: number; innen: number }> = {
    grau:    { fell: 0x6b7178, mittel: 0x4c5258, dunkel: 0x33383e, hell: 0xcac4b4, schnauze: 0x8b9096, innen: 0x6e5a4e },
    braun:   { fell: 0x6e5a44, mittel: 0x52402f, dunkel: 0x38291c, hell: 0xc4b294, schnauze: 0x97805f, innen: 0x7a5f47 },
    schwarz: { fell: 0x33373d, mittel: 0x25292f, dunkel: 0x171a1e, hell: 0x6a727c, schnauze: 0x4b525b, innen: 0x5c4a40 },
    weiss:   { fell: 0xdfe5ea, mittel: 0xc2ccd6, dunkel: 0x9fadb9, hell: 0xffffff, schnauze: 0xeef2f5, innen: 0xa88a7c },
  };
  const { fell, mittel, dunkel, hell, schnauze, innen } = paletten[farbVariante];
  const parts: THREE.BufferGeometry[] = [
    // Langer schmaler Rumpf (KEINE Kugel): Brust -> Taille -> Kruppe,
    // Rückenlinie ~1,15 m, Bauch ~0,62 m über Boden (Beine sichtbar).
    ball(0.34, fell, 0, 0.9, 0.34, 0.72, 0.92, 1.3),              // Brustkorb
    ball(0.31, fell, 0, 0.92, -0.06, 0.66, 0.84, 1.55),           // Rumpf/Taille
    ball(0.33, fell, 0, 0.91, -0.48, 0.74, 0.9, 1.12),            // Kruppe
    ball(0.3, dunkel, 0, 1.08, -0.05, 0.52, 0.34, 2.1),           // dunkler Rückenstreifen
    ball(0.27, hell, 0, 0.72, 0.3, 0.66, 0.8, 1.15),              // helle Brust
    ball(0.26, hell, 0, 0.74, -0.2, 0.62, 0.66, 1.5),             // helle Unterseite
    seg([0, 0.96, 0.48], [0, 1.13, 0.74], 0.23, 0.175, mittel, 9), // Hals aufwärts
    ball(0.27, mittel, 0, 1.04, 0.55, 0.88, 0.95, 0.95),          // Nackenmähne
    cone(0.13, 0.36, hell, 0, 0.72, 0.55, Math.PI),                // Brustfranse
  ];
  // Fellzacken: Mähne + Rücken (spitz, nach hinten gerichtet)
  for (let i = 0; i < 7; i++) {
    const z = 0.62 - i * 0.19;
    const y = 1.26 - Math.abs(i - 1.5) * 0.035;
    parts.push(cone(0.065, 0.3, i < 3 ? mittel : dunkel,
      Math.sin(i * 2.4) * 0.05, y, z, -0.75, Math.sin(i * 1.7) * 0.22));
  }
  for (const sx of [-1, 1]) {
    parts.push(cone(0.08, 0.3, mittel, sx * 0.22, 0.92, 0.5, -2.75, -sx * 0.3));  // Wangen/Mähne
    parts.push(cone(0.075, 0.28, mittel, sx * 0.24, 1.02, 0.36, -2.75, -sx * 0.25));
    parts.push(ball(0.16, mittel, sx * 0.2, 0.82, 0.38, 0.62, 1.25, 0.9));         // Schulterblatt
    parts.push(ball(0.2, fell, sx * 0.21, 0.84, -0.5, 0.6, 1.2, 1.0));             // Oberschenkel-Ansatz
  }
  body.add(flatMesh(parts));

  // Lange Beine als animierte Pivots (Trab: diagonal gleichphasig).
  const legs: LegAnim[] = [];
  const vorderbein = (): THREE.BufferGeometry[] => [
    seg([0, 0.06, 0], [0, -0.36, 0.015], 0.082, 0.054, fell, 8),   // Oberarm
    ball(0.058, fell, 0, -0.37, 0.015),                            // Ellbogen
    seg([0, -0.37, 0.015], [0, -0.71, 0], 0.05, 0.04, mittel, 8), // Unterarm (dunkler)
    box(0.115, 0.065, 0.21, dunkel, 0, -0.75, 0.045),              // Pfote
    cone(0.015, 0.06, 0x1c1a17, -0.04, -0.765, 0.165, Math.PI / 2),
    cone(0.015, 0.06, 0x1c1a17, 0, -0.765, 0.17, Math.PI / 2),
    cone(0.015, 0.06, 0x1c1a17, 0.04, -0.765, 0.165, Math.PI / 2),
  ];
  const hinterbein = (): THREE.BufferGeometry[] => [
    ball(0.17, fell, 0, -0.16, -0.01, 0.58, 1.3, 0.95),           // Oberschenkel
    seg([0, -0.3, -0.03], [0, -0.54, -0.13], 0.068, 0.048, mittel, 8), // Unterschenkel
    ball(0.052, mittel, 0, -0.55, -0.13),                          // Sprunggelenk
    seg([0, -0.55, -0.13], [0, -0.73, -0.05], 0.046, 0.038, mittel, 8), // Mittelfuß
    box(0.115, 0.065, 0.21, dunkel, 0, -0.75, 0.0),                // Pfote
    cone(0.015, 0.06, 0x1c1a17, -0.04, -0.765, 0.12, Math.PI / 2),
    cone(0.015, 0.06, 0x1c1a17, 0, -0.765, 0.125, Math.PI / 2),
    cone(0.015, 0.06, 0x1c1a17, 0.04, -0.765, 0.12, Math.PI / 2),
  ];
  addLeg(body, legs, -0.19, 0.78, 0.4, vorderbein(), 0, 0.55);
  addLeg(body, legs, 0.19, 0.78, 0.4, vorderbein(), Math.PI, 0.55);
  addLeg(body, legs, -0.21, 0.8, -0.5, hinterbein(), Math.PI, 0.5);
  addLeg(body, legs, 0.21, 0.8, -0.5, hinterbein(), 0, 0.5);

  // Buschige Rute als Pivot, gesenkt nach hinten-unten
  const tail = addTail(body, 0, 1.0, -0.74, [
    ball(0.105, mittel, 0, -0.03, -0.1, 0.9, 0.95, 1.25),
    ball(0.13, fell, 0, -0.13, -0.26, 0.92, 0.98, 1.3),
    ball(0.12, fell, 0, -0.25, -0.4, 0.9, 0.96, 1.25),
    ball(0.095, mittel, 0, -0.37, -0.52, 0.88, 0.94, 1.2),
    ball(0.07, dunkel, 0, -0.47, -0.61, 0.85, 0.92, 1.15),        // dunkle Spitze
  ]);

  // Kopf hoch getragen, lange schmale Schnauze (Pivot für Biss/Idle)
  const head = addHead(body, 0, 1.16, 0.72, [
    ball(0.195, fell, 0, 0.03, 0.02, 0.78, 0.85, 1.18),           // Schädel (schmal/lang)
    ball(0.15, fell, 0, 0.07, 0.18, 0.74, 0.76, 1.0),             // Stirn/Stopp
    ball(0.14, mittel, -0.14, -0.05, -0.05, 0.58, 1.05, 1.0),     // Wangenfell
    ball(0.14, mittel, 0.14, -0.05, -0.05, 0.58, 1.05, 1.0),
    cone(0.06, 0.24, mittel, -0.18, -0.16, -0.1, -2.8, 0.3),      // Wangen-Zacken
    cone(0.06, 0.24, mittel, 0.18, -0.16, -0.1, -2.8, -0.3),
    seg([0, -0.01, 0.16], [0, -0.045, 0.47], 0.112, 0.06, schnauze, 9), // lange Schnauze
    ball(0.105, schnauze, 0, -0.02, 0.34, 0.68, 0.68, 1.5),       // Fang
    ball(0.058, 0x121315, 0, -0.035, 0.5, 1.05, 0.85, 0.9),        // Nase (schwarz)
    seg([0, -0.11, 0.08], [0, -0.125, 0.4], 0.078, 0.048, schnauze, 8), // Unterkiefer
    box(0.09, 0.018, 0.26, dunkel, 0, -0.088, 0.32),               // Maul-Linie
    cone(0.024, 0.13, 0xf6efdc, -0.058, -0.14, 0.42, Math.PI),     // obere Fangzähne
    cone(0.024, 0.13, 0xf6efdc, 0.058, -0.14, 0.42, Math.PI),
    cone(0.016, 0.07, 0xf6efdc, -0.045, -0.1, 0.36),               // untere Fangzähne
    cone(0.016, 0.07, 0xf6efdc, 0.045, -0.1, 0.36),
    cone(0.013, 0.05, 0xf6efdc, -0.03, -0.115, 0.47, Math.PI),     // Schneidezähne
    cone(0.013, 0.05, 0xf6efdc, 0.03, -0.115, 0.47, Math.PI),
    ball(0.04, 0xe39a1e, -0.098, 0.09, 0.19),                      // Augen (bernstein)
    ball(0.04, 0xe39a1e, 0.098, 0.09, 0.19),
    ball(0.02, 0x141518, -0.118, 0.09, 0.215),                     // Pupillen
    ball(0.02, 0x141518, 0.118, 0.09, 0.215),
    box(0.11, 0.03, 0.05, dunkel, -0.1, 0.16, 0.18, -0.2, -0.35, 0.3), // Brauen (drohend)
    box(0.11, 0.03, 0.05, dunkel, 0.1, 0.16, 0.18, -0.2, 0.35, -0.3),
    cone(0.078, 0.3, mittel, -0.115, 0.28, -0.05, -0.12, 0.22),    // spitze Ohren (groß)
    cone(0.078, 0.3, mittel, 0.115, 0.28, -0.05, -0.12, -0.22),
    cone(0.042, 0.19, innen, -0.11, 0.26, -0.012, -0.12, 0.22),    // Innenohr (gedeckt)
    cone(0.042, 0.19, innen, 0.11, 0.26, -0.012, -0.12, -0.22),
  ]);
  return finishCreature(group, body, legs, { gaitRate: 0.95, bobAmp: 0.045, head, tail });
}

/**
 * Hofhund (v1.6.1, Ronnys Screenshot: „Hofhund ist ein Schaf“):
 * eigenes Hundemodell statt skaliertem Wolf/Schaf-Fallback –
 * Schlappohren, kurze Schnauze, Zunge, rotes Halsband mit Marke,
 * braun-weiße Flecken und hoch getragene, wedelnde Rute.
 */
export function makeDog(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const fell = 0x8a5f36, dunkel = 0x5d3d24, hell = 0xe8dcc4;
  body.add(flatMesh([
    ball(0.3, fell, 0, 0.62, 0.22, 0.78, 0.88, 1.25),       // Brust
    ball(0.29, fell, 0, 0.64, -0.16, 0.76, 0.86, 1.35),     // Rumpf
    ball(0.27, hell, 0, 0.52, 0.05, 0.7, 0.72, 1.45),       // heller Bauch
    ball(0.19, dunkel, 0.17, 0.72, -0.28, 0.55, 0.8, 1.1),  // Rückenfleck
    ball(0.16, hell, -0.18, 0.66, 0.3, 0.5, 0.85, 0.95),    // Schulterfleck
    seg([0, 0.68, 0.42], [0, 0.82, 0.58], 0.19, 0.15, fell, 9), // Hals
    tor(0.19, 0.035, 0xa83a30, 0, 0.78, 0.5, 1.05),          // Halsband
    ball(0.045, 0xc9a227, 0, 0.62, 0.66, 1, 1.15, 0.45),    // Marke
  ]));
  const legs: LegAnim[] = [];
  addLeg(body, legs, -0.17, 0.52, 0.34, straightLeg(0.52, 0.062, fell, dunkel, hell), 0, 0.55);
  addLeg(body, legs, 0.17, 0.52, 0.34, straightLeg(0.52, 0.062, fell, dunkel, hell), Math.PI, 0.55);
  addLeg(body, legs, -0.18, 0.54, -0.38, straightLeg(0.54, 0.07, fell, dunkel, hell), Math.PI, 0.5);
  addLeg(body, legs, 0.18, 0.54, -0.38, straightLeg(0.54, 0.07, fell, dunkel, hell), 0, 0.5);
  const tail = addTail(body, 0, 0.72, -0.52, [
    seg([0, 0, 0], [0, 0.18, -0.22], 0.055, 0.042, fell, 7),
    seg([0, 0.18, -0.22], [0, 0.34, -0.3], 0.042, 0.03, hell, 7),
    ball(0.05, hell, 0, 0.37, -0.31),
  ]);
  const head = addHead(body, 0, 0.88, 0.62, [
    ball(0.19, fell, 0, 0.02, 0, 0.86, 0.88, 1.0),          // Schädel
    ball(0.13, hell, 0, 0.1, 0.08, 0.62, 0.72, 1.0),        // Blesse
    ball(0.12, dunkel, -0.13, 0.08, 0.02, 0.72, 0.9, 0.95), // Augenfleck
    seg([0, -0.03, 0.12], [0, -0.05, 0.34], 0.105, 0.07, hell, 9), // kurze Schnauze
    ball(0.055, 0x1c1713, 0, -0.035, 0.37, 1.05, 0.85, 0.85), // Nase
    box(0.07, 0.11, 0.025, 0xc96a72, 0.035, -0.16, 0.3, 0.25), // Zunge
    ball(0.034, 0x241a12, -0.095, 0.07, 0.15),               // Augen
    ball(0.034, 0x241a12, 0.095, 0.07, 0.15),
    ball(0.16, dunkel, -0.19, -0.08, -0.02, 0.42, 1.25, 0.72), // Schlappohren
    ball(0.16, dunkel, 0.19, -0.08, -0.02, 0.42, 1.25, 0.72),
  ]);
  return finishCreature(group, body, legs, { gaitRate: 1.15, bobAmp: 0.04, head, tail });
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
    sph(0.07, 0xa83a30, 0, 0.72, 0.2),                             // Kamm
    cone(0.16, 0.34, 0xe2dac6, 0, 0.52, -0.28, -0.8),             // Schwanz
    cyl(0.02, 0.02, 0.22, 0xe8a33d, -0.09, 0.11, 0),
    cyl(0.02, 0.02, 0.22, 0xe8a33d, 0.09, 0.11, 0),
  ]));
  return { group, body, phase: Math.random() * 6 };
}

/** Kreaturen-Aktionen über Basis + lungeT. t = Fortschritt 0..1
 *  (bei 'schwimmen'/'fressen' darf t auch laufende Phase 0..1 sein),
 *  staerke = Intensität (Standard 1). */
export type CreatureActionArt =
  | 'keine' | 'angriff' | 'treffer' | 'tod' | 'schwimmen' | 'fressen' | 'alarm';
export interface CreatureAction { art: CreatureActionArt; t: number; staerke?: number }

export function animateCreature(c: Creature, dt: number, speed: number,
                                action?: CreatureAction): void {
  const d = Math.min(0.25, Math.max(0, aFin(dt)));
  const spd = Math.max(0, aFin(speed));
  const moving = spd > 0.1;
  const gaitRate = (c.body.userData.gaitRate as number | undefined) ?? 1;
  const bobAmp = (c.body.userData.bobAmp as number | undefined) ?? 0.06;
  if (moving) c.phase += d * (6 + spd * 2) * gaitRate;
  // Basispose zurücksetzen (keine Reste früherer Actions).
  c.body.position.set(0, moving ? Math.abs(Math.sin(c.phase)) * bobAmp : 0, 0);
  c.body.rotation.set(moving ? Math.sin(c.phase) * 0.05 : 0, 0, 0);
  c.body.scale.setScalar(1);
  // Angriffs-Sprung (v1.1.3): main.ts setzt lungeT beim Biss (Wolf & Co.),
  // Körper schnellt vor + Kopf stößt zu, dann zurück in die Haltung.
  // Mit expliziter 'angriff'-Action steuert deren t die Pose, lungeT
  // läuft nur noch ab (kein doppelter Sprung).
  const lungeT = (c.body.userData.lungeT as number | undefined) ?? 0;
  if (lungeT > 0) {
    const t = Math.max(0, lungeT - d);
    c.body.userData.lungeT = t;
    if (!action || action.art !== 'angriff') {
      const k = Math.sin(aClamp01(1 - t / 0.38) * Math.PI); // 0 -> 1 -> 0
      c.body.position.z = k * 0.42;
      c.body.position.y += k * 0.14;
      c.body.rotation.x -= k * 0.22;
      const head = c.body.userData.head as THREE.Group | undefined;
      if (head) head.rotation.x = k * 0.45;
    }
  }
  animateAppendages(c, d, spd, moving);
  if (!action || action.art === 'keine') return;

  const t = aClamp01(action.t);
  const st = Math.min(1.5, Math.abs(aFin(action.staerke ?? 1, 1)));
  const p = aPuls(t);
  const ang = t * Math.PI * 2;
  const B = c.body;
  const head = B.userData.head as THREE.Group | undefined;
  const tail = B.userData.tail as THREE.Group | undefined;
  const legs = B.userData.legs as LegAnim[] | undefined;
  switch (action.art) {
    case 'angriff': { // wie lungeT, aber t-gesteuert (Kopf stößt zu)
      const k = p * st;
      B.position.z += k * 0.42;
      B.position.y += k * 0.14;
      B.rotation.x -= k * 0.22;
      if (head) head.rotation.x = k * 0.5;
      if (tail) tail.rotation.x = -k * 0.3;
      break;
    }
    case 'treffer': { // zurückzucken: Körper/Kopf reißen zurück, Zittern
      const k = Math.sin(Math.sqrt(t) * Math.PI) * st;
      B.position.z -= 0.26 * k;
      B.position.y += 0.05 * k;
      B.rotation.x -= 0.18 * k;
      B.rotation.z += Math.sin(ang * 3) * 0.07 * k;
      if (head) { head.rotation.x = -0.45 * k; head.rotation.y = 0.3 * k; }
      if (tail) tail.rotation.y += 0.5 * k;
      break;
    }
    case 'tod': { // seitlich umfallen, Beine steif, leicht einsinken
      const k = aEaseOut(t);
      B.rotation.z = 1.38 * k;
      B.rotation.x = 0.1 * k;
      B.position.y = -0.06 * k;
      if (head) { head.rotation.x = 0.35 * k; head.rotation.z = 0.5 * k; }
      if (tail) { tail.rotation.x = 0.45 * k; tail.rotation.y *= 1 - k; }
      if (legs) for (const leg of legs) {
        leg.pivot.rotation.x = leg.baseX + (leg.offset > 1 ? -0.4 : 0.45) * k;
        leg.pivot.rotation.z = leg.baseZ + 0.3 * k;
      }
      break;
    }
    case 'schwimmen': { // paddeln + wippen/rollen, Kopf über Wasser
      B.position.y = Math.sin(ang) * 0.06;
      B.rotation.x = 0.06 + Math.sin(ang) * 0.07;
      B.rotation.z = Math.sin(ang) * 0.08;
      if (head) { head.rotation.x = -0.28 + Math.sin(ang) * 0.06; head.rotation.y = 0; }
      if (tail) tail.rotation.y = Math.sin(ang) * 0.55;
      if (legs) for (const leg of legs) {
        leg.pivot.rotation.x = leg.baseX + Math.sin(ang + leg.offset) * 0.75;
        leg.pivot.rotation.z = leg.baseZ;
      }
      break;
    }
    case 'fressen': { // Kopf runter ans Futter, kleines Nicken/Kauen
      const e = aSmooth(0, 0.2, t) * (1 - aSmooth(0.85, 1, t));
      const kauen = Math.sin(ang * 4) * 0.09;
      if (head) {
        head.rotation.x = (0.78 + kauen) * Math.max(e, 0.85);
        head.rotation.y = Math.sin(ang * 2) * 0.08;
      } else {
        B.rotation.x += 0.34 * Math.max(e, 0.85); // ohne Kopf-Pivot: ganzer Leib
      }
      B.rotation.x += 0.1 * e;
      B.position.y -= 0.04 * e;
      if (tail) tail.rotation.y = Math.sin(ang * 3) * 0.4;
      break;
    }
    case 'alarm': { // aufrichten: Brust hoch, Kopf hoch, Schwanz steil
      const k = p * st;
      B.rotation.x -= 0.4 * k;
      B.position.y += 0.14 * k;
      B.position.z -= 0.1 * k;
      if (head) { head.rotation.x = -0.35 * k; head.rotation.y = Math.sin(ang * 2) * 0.15 * k; }
      if (tail) tail.rotation.x = -0.55 * k;
      if (legs) for (const leg of legs) {
        leg.pivot.rotation.x = leg.baseX + (leg.offset > 1 ? 0.35 : -0.2) * k;
      }
      break;
    }
    default: break;
  }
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
    cyl(0.03, 0.045, 0.85, 0xc9bda2, -0.16, 2.32, 0.6, -0.35, 0.3),
    cyl(0.03, 0.045, 0.85, 0xc9bda2, 0.16, 2.32, 0.6, -0.35, -0.3),
    cyl(0.02, 0.03, 0.4, 0xc9bda2, -0.3, 2.45, 0.72, 0.5, 0.7),
    cyl(0.02, 0.03, 0.4, 0xc9bda2, 0.3, 2.45, 0.72, 0.5, -0.7),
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
    if (!((u.lungeT as number | undefined) ?? 0)) head.rotation.x = moving ? Math.sin(c.phase) * 0.055 : Math.sin((u.idleT as number) * 0.9) * 0.04;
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

/** Wildschwein-Varianten: Keiler = größer, dunkler, längere Hauer, Narbe. */
export type BoarVariante = 'wildschwein' | 'keiler' | 'boss';

/**
 * Wildschwein (v1.1.1 geprüft/überarbeitet): massiger Leib,
 * Schulterbuckel, Borstenkamm, Hauer, Rüssel – Silhouette war schon
 * richtig, aber 6 Meshes; jetzt 3 (Leib+Beine im Schritt, Kopf-Pivot,
 * Schwanz-Pivot). ~1,35 m Schulterhöhe, ~2,2 m lang; Keiler ~1,55 m
 * mit längeren Hauern und Kampfnarbe, Boss noch größer.
 * Aufrufer ohne Argument bekommen das Wildschwein wie bisher.
 */
export function makeBoar(variante: BoarVariante = 'wildschwein'): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const keiler = variante !== 'wildschwein';
  const fell = keiler ? 0x40342a : 0x4e4238;
  const dunkel = keiler ? 0x2a211a : 0x382e26;
  const hell = keiler ? 0x5c4a3a : 0x6a5a4a;
  const parts: THREE.BufferGeometry[] = [
    ball(0.52, fell, 0, 0.68, -0.08, 0.88, 0.92, 1.45),           // Leib
    ball(0.43, fell, 0, 0.94, 0.36, 0.92, 0.86, 1.0),             // Schulterbuckel
    ball(0.46, dunkel, 0, 0.52, -0.12, 0.84, 0.8, 1.3),           // Bauch
    ball(0.4, dunkel, 0, 1.02, -0.05, 0.6, 0.42, 1.5),            // dunkler Rücken
    seg([0, 0.78, 0.5], [0, 0.78, 0.78], 0.34, 0.28, fell, 9),    // Nacken
  ];
  // Borstenkamm entlang der Wirbelsäule (Keiler: höher/wilder)
  for (let i = 0; i < 11; i++) {
    const z = 0.7 - i * 0.16;
    const y = 1.34 - Math.abs(i - 2.5) * 0.05;
    parts.push(cone(0.06, keiler ? 0.42 : 0.32, dunkel,
      Math.sin(i * 2.7) * 0.06, y, z, -0.55, Math.sin(i * 1.9) * 0.25));
  }
  // Beine im Trab-Schritt in den Leib gemergt (diagonal versetzt)
  legAt(parts, -0.3, 0.58, 0.44, 0.32, straightLeg(0.54, 0.115, dunkel, 0x241c16));
  legAt(parts, 0.3, 0.58, 0.44, -0.32, straightLeg(0.54, 0.115, dunkel, 0x241c16));
  legAt(parts, -0.32, 0.58, -0.52, -0.32, straightLeg(0.54, 0.13, dunkel, 0x241c16));
  legAt(parts, 0.32, 0.58, -0.52, 0.32, straightLeg(0.54, 0.13, dunkel, 0x241c16));
  body.add(flatMesh(parts));
  // Kopf als Pivot (Geometrie lokal zu 0 / 0,78 / 0,72)
  const headParts: THREE.BufferGeometry[] = [
    ball(0.34, fell, 0, -0.04, 0.08, 0.86, 0.92, 1.05),           // Schädel
    ball(0.26, hell, -0.24, -0.16, 0.1, 0.6, 0.9, 1.0),           // Backenbart
    ball(0.26, hell, 0.24, -0.16, 0.1, 0.6, 0.9, 1.0),
    cyl(0.15, 0.22, 0.44, fell, 0, -0.15, 0.42, Math.PI / 2 + 0.18, 0, 9), // Rüssel
    cyl(0.165, 0.165, 0.09, 0x8a6f63, 0, -0.21, 0.64, Math.PI / 2 + 0.18, 0, 9), // Rüsselscheibe
    ball(0.035, 0x241c16, -0.07, -0.19, 0.7),                      // Nüstern
    ball(0.035, 0x241c16, 0.07, -0.19, 0.7),
    ball(0.045, keiler ? 0xc23b2e : 0x17110c, -0.21, 0.08, 0.32),  // Augen (Keiler rot)
    ball(0.045, keiler ? 0xc23b2e : 0x17110c, 0.21, 0.08, 0.32),
    box(0.17, 0.07, 0.11, dunkel, -0.21, 0.18, 0.28, 0, 0.3, 0.3), // Brauenwülste
    box(0.17, 0.07, 0.11, dunkel, 0.21, 0.18, 0.28, 0, -0.3, -0.3),
    cone(0.11, 0.34, dunkel, -0.26, 0.3, -0.08, -0.35, 0.55),      // Ohren
    cone(0.11, 0.34, dunkel, 0.26, 0.3, -0.08, -0.35, -0.55),
    cone(0.06, 0.2, 0x9a7a72, -0.25, 0.28, -0.04, -0.35, 0.55),
    cone(0.06, 0.2, 0x9a7a72, 0.25, 0.28, -0.04, -0.35, -0.55),
  ];
  // Hauer: zwei gebogene Segmente je Seite (Keiler deutlich länger)
  const hauer = keiler ? 1.45 : 1;
  for (const sx of [-1, 1]) {
    headParts.push(seg([sx * 0.15, -0.3, 0.52], [sx * 0.25, -0.3 + 0.2 * hauer, 0.6],
      0.04, 0.026, 0xe8dfc8));
    headParts.push(seg([sx * 0.25, -0.3 + 0.2 * hauer, 0.6],
      [sx * 0.28, -0.3 + 0.42 * hauer, 0.48], 0.026, 0.006, 0xf2ead2));
    headParts.push(seg([sx * 0.1, -0.34, 0.58], [sx * 0.13, -0.2, 0.62], 0.022, 0.008, 0xe8dfc8));
  }
  if (keiler) {
    headParts.push(box(0.03, 0.34, 0.07, 0xc9a08a, 0.27, 0.02, 0.3, 0, 0.4, 0.6)); // Kampfnarbe
    headParts.push(cone(0.07, 0.3, dunkel, 0, 0.34, 0.02, -0.5)); // Stirnborsten
  }
  const head = addHead(body, 0, 0.78, 0.72, headParts);
  const tail = addTail(body, 0, 0.88, -0.8, [
    seg([0, 0, 0], [0.05, -0.34, -0.16], 0.035, 0.02, dunkel),
    cone(0.06, 0.22, dunkel, 0.06, -0.44, -0.19, Math.PI),
  ]);
  group.scale.setScalar(variante === 'boss' ? 1.38 : keiler ? 1.16 : 1);
  return finishCreature(group, body, [], { gaitRate: 0.9, bobAmp: 0.05, tail, head });
}

/** Spinnen-Varianten: Grab (aschgrau/Knochenweiß), Wald (Braun/Oliv),
 *  Sumpf (Moosgrün/Gelbgrün), Boss (Arachna, Schwarzviolett/Gold, größer). */
export type SpiderVariante = 'grab' | 'wald' | 'sumpf' | 'boss';

/**
 * Große Spinne (v1.1.3 KOMPLETT neu – Kritik am Altmodell: separater
 * „Kopf“-Ball + Beine teils am Hinterleib = Ratten-Silhouette, alle
 * Varianten gleich): Jetzt echte Spinnen-Anatomie ohne Kopf – flacher
 * Vorderleib (Cephalothorax) mit 8 Augen in zwei Reihen an der
 * Vorderkante, schmale Taille (Petiolus), hoch gewölbter eiförmiger
 * Hinterleib mit Spinnwarzen, große zweigliedrige Giftklauen +
 * Taster vorn. Alle 8 Beine setzen NUR am Vorderleib an, sind lang
 * und dünn (Spannweite ~3,9 m bei ~1,5 m Körperhöhe), Knie deutlich
 * über dem Körper, Ober-/Unterschenkel + Tarsus-Kralle, geringelt in
 * der Variantenfarbe. Keine rosa Teile. 9 Meshes (Leib + 8 Bein-
 * Pivots, Tetrapod-Gang wie bisher). Boss (Arachna) ~1,5× größer mit
 * Gold-Stachelkranz und Eikokon. Aufrufer ohne Argument bekommen die
 * Grabspinne (dunkel wie bisher).
 */
export function makeSpider(variante: SpiderVariante = 'grab'): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const paletten: Record<SpiderVariante,
    { basis: number; dunkel: number; akzent: number; akzent2: number; auge: number; skala: number }> = {
    grab:  { basis: 0x3d3831, dunkel: 0x211d19, akzent: 0xd8cdb2, akzent2: 0x8c2b2b, auge: 0xff4030, skala: 1 },
    wald:  { basis: 0x4c3a24, dunkel: 0x2b2013, akzent: 0x7a9a3a, akzent2: 0xc2a35c, auge: 0xffb02e, skala: 1 },
    sumpf: { basis: 0x2f4a3a, dunkel: 0x1b2c22, akzent: 0xa8c23a, akzent2: 0x3a8a7a, auge: 0xc8f04a, skala: 1 },
    boss:  { basis: 0x2c2236, dunkel: 0x17121f, akzent: 0xc9a227, akzent2: 0xb01e2e, auge: 0xff2e4a, skala: 1.5 },
  };
  const { basis, dunkel, akzent, akzent2, auge, skala } = paletten[variante];
  const parts: THREE.BufferGeometry[] = [
    // Hinterleib: hoch gewölbtes Ei, hinten spitz zulaufend (kein Rumpf!)
    ball(0.58, basis, 0, 0.98, -0.78, 0.88, 0.82, 1.25),
    ball(0.46, dunkel, 0, 0.82, -0.86, 0.84, 0.72, 1.15),         // dunkle Unterseite
    ball(0.3, basis, 0, 0.94, -1.32, 0.72, 0.72, 1.0),            // spitzes Hinterende
    // Schmale Taille – die sichtbare Einschnürung zwischen den Leibern
    seg([0, 0.8, 0.04], [0, 0.92, -0.3], 0.13, 0.17, dunkel, 8),
    // Vorderleib: flache Scheibe (KEIN Kopf-Ball), Front bei z≈0,86
    ball(0.42, basis, 0, 0.78, 0.42, 0.92, 0.62, 1.05),
    ball(0.34, dunkel, 0, 0.66, 0.44, 0.9, 0.55, 1.0),            // Unterseite
    ball(0.2, dunkel, 0, 1.0, 0.7, 1.35, 0.42, 0.8),              // Augenwulst
    // Spinnwarzen am Hinterende
    cone(0.07, 0.3, dunkel, -0.11, 0.88, -1.56, -Math.PI / 2 - 0.35),
    cone(0.07, 0.3, dunkel, 0.11, 0.88, -1.56, -Math.PI / 2 - 0.35),
    cone(0.05, 0.22, akzent2, 0, 0.8, -1.58, -Math.PI / 2 - 0.5),
  ];
  // Rückenzeichnung auf dem Hinterleib (y folgt der Ei-Oberfläche)
  const rueckenY = (z: number): number =>
    0.98 + 0.476 * Math.sqrt(Math.max(0, 1 - ((z + 0.78) / 0.725) ** 2));
  if (variante === 'grab') {
    // Knochenweißes Kreuz (Grabspinne) + rote Flankenpunkte
    parts.push(ball(0.16, akzent, 0, rueckenY(-0.78) - 0.035, -0.78, 0.45, 0.2, 2.7));
    parts.push(ball(0.16, akzent, 0, rueckenY(-0.78) - 0.055, -0.78, 1.9, 0.2, 0.45));
    for (const sx of [-1, 1]) {
      parts.push(ball(0.09, akzent2, sx * 0.42, 1.12, -0.52, 0.35, 0.7, 1));
      parts.push(ball(0.09, akzent2, sx * 0.44, 1.06, -1.04, 0.35, 0.7, 1));
    }
  } else if (variante === 'wald') {
    // Blattgrüne + sandfarbene Winkelbänder (Tarnmuster)
    for (let i = 0; i < 4; i++) {
      const z = -0.44 - i * 0.24;
      for (const sx of [-1, 1]) {
        parts.push(box(0.3, 0.028, 0.1, i % 2 ? akzent2 : akzent,
          sx * 0.16, rueckenY(z) - 0.065, z, 0.12, sx * 0.62, sx * -0.18));
      }
    }
  } else if (variante === 'sumpf') {
    // Gelbgrüne Flecken + türkise Flankenbänder
    const flecken: V3[] = [[0, -0.5], [-0.22, -0.72], [0.24, -0.8], [-0.14, -1.04],
      [0.16, -1.16], [0, -0.92]].map(([x, z]) => [x, rueckenY(z) - 0.04, z] as V3);
    for (const [x, y, z] of flecken) parts.push(ball(0.11, akzent, x, y, z, 1, 0.25, 1));
    for (const sx of [-1, 1]) {
      parts.push(ball(0.16, akzent2, sx * 0.46, 1.0, -0.78, 0.3, 0.75, 1.7));
    }
  } else {
    // Arachna: purpurrote Sanduhr + Goldpunkte
    parts.push(ball(0.2, akzent2, 0, rueckenY(-0.56) - 0.04, -0.56, 0.75, 0.2, 1.1));
    parts.push(ball(0.15, akzent2, 0, rueckenY(-0.98) - 0.04, -0.98, 0.6, 0.2, 1.2));
    for (const sx of [-1, 1]) {
      parts.push(ball(0.08, akzent, sx * 0.3, rueckenY(-0.78) - 0.13, -0.78, 1, 0.3, 1));
      parts.push(ball(0.07, akzent, sx * 0.36, 1.14, -1.12, 0.4, 0.8, 1));
    }
    // Eikokon (Mutter der Brut): knochenfarbener Sack unterm Hinterleib
    parts.push(ball(0.27, 0xd8cdb2, 0, 0.5, -1.08, 0.9, 0.95, 1.1));
    parts.push(tor(0.225, 0.026, akzent, 0, 0.5, -1.08, 0, 0, 0, 1, 1.05, 1));
  }
  // Mittelstreifen auf dem Vorderleib (Carapax-Zeichnung)
  for (const z of [0.18, 0.4, 0.6]) {
    parts.push(ball(0.11, akzent, 0, 1.02 - Math.abs(z - 0.4) * 0.1, z, 0.5, 0.22, 1.2));
  }
  // 8 Augen an der Vorderkante des Vorderleibs (2 Reihen + Seiten)
  const augen: [number, number, number, number][] = [
    [-0.11, 0.94, 0.8, 0.064], [0.11, 0.94, 0.8, 0.064],          // Hauptaugen
    [-0.25, 0.88, 0.71, 0.046], [0.25, 0.88, 0.71, 0.046],
    [-0.07, 1.03, 0.68, 0.036], [0.07, 1.03, 0.68, 0.036],
    [-0.33, 0.94, 0.56, 0.033], [0.33, 0.94, 0.56, 0.033],
  ];
  for (const [x, y, z, r] of augen) {
    parts.push(ball(r, auge, x, y, z));
    parts.push(ball(r * 0.32, 0xffffff, x + r * 0.35, y + r * 0.45, z + r * 0.75)); // Glanzpunkt
  }
  for (const sx of [-1, 1]) {
    // Giftklauen: kräftige Basis + gebogene Klaue (zwei Glieder, nach innen)
    parts.push(ball(0.115, dunkel, sx * 0.14, 0.66, 0.8, 0.82, 1.1, 1.1));
    parts.push(seg([sx * 0.14, 0.62, 0.88], [sx * 0.18, 0.38, 1.04], 0.05, 0.03, dunkel, 8));
    parts.push(seg([sx * 0.18, 0.38, 1.04], [sx * 0.12, 0.2, 0.95], 0.03, 0.006, akzent2, 7));
    // Taster mit Keulenende neben den Klauen
    parts.push(seg([sx * 0.3, 0.62, 0.72], [sx * 0.47, 0.42, 1.0], 0.046, 0.036, basis, 7));
    parts.push(ball(0.064, dunkel, sx * 0.5, 0.38, 1.05));
    parts.push(cone(0.028, 0.13, akzent, sx * 0.52, 0.3, 1.12, Math.PI / 2 + 0.4));
  }
  // Borsten auf Hinter- und Vorderleib (Sumpf: Algenbüschel, Boss: Goldstacheln)
  const borstenFarbe = variante === 'sumpf' ? akzent2 : variante === 'boss' ? akzent : dunkel;
  const borstenLen = variante === 'boss' ? 0.3 : variante === 'sumpf' ? 0.26 : 0.18;
  for (let i = 0; i < 14; i++) {
    const z = -0.34 - i * 0.075;
    const x = Math.sin(i * 2.4) * 0.32;
    const y = rueckenY(z) - Math.abs(x) * 0.35;
    parts.push(cone(variante === 'boss' ? 0.035 : 0.024, borstenLen, borstenFarbe,
      x, y, z, -0.65, Math.sin(i * 1.7) * 0.4));
  }
  if (variante === 'boss') {
    // Stachelkranz am Vorderleib (Arachnas „Krone“)
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 1.7;
      parts.push(cone(0.045, 0.34, akzent,
        Math.sin(a) * 0.34, 1.08, 0.42 - Math.cos(a) * 0.3, -0.35, -Math.sin(a) * 0.55));
    }
  }
  body.add(flatMesh(parts));

  // 8 lange Beine, alle am Vorderleib; Knie hoch über dem Körper,
  // Füße weit gespreizt (vorn nach vorn, hinten nach hinten).
  const legs: LegAnim[] = [];
  const hipZ = [0.66, 0.45, 0.24, 0.04];
  const kneeY = [1.36, 1.48, 1.48, 1.32];
  const kneeZ = [1.16, 0.6, -0.1, -0.8];
  const footZ = [1.74, 0.94, -0.36, -1.64];
  const toeDir = [0.16, 0.1, -0.1, -0.16];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const hip: V3 = [sx * 0.32, 0.72, hipZ[i]];
      const knee: V3 = [sx * 1.18, kneeY[i], kneeZ[i]];
      const foot: V3 = [sx * 1.92, 0.04, footZ[i]];
      const rel = (p: V3): V3 => [p[0] - hip[0], p[1] - hip[1], p[2] - hip[2]];
      const misch = (a: V3, b: V3, t: number): V3 =>
        [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const legParts: THREE.BufferGeometry[] = [
        ball(0.095, dunkel, 0, 0, 0, 1, 0.9, 1),                  // Hüftglied (Coxa)
        seg([0, 0, 0], rel(knee), 0.078, 0.052, basis, 8),         // Oberschenkel
        ball(0.072, dunkel, ...rel(knee)),                         // Kniegelenk
        seg(rel(knee), rel(foot), 0.05, 0.02, dunkel, 8),          // Unterschenkel
        // Tarsus + Kralle am Boden
        seg(rel(foot), rel([sx * 2.04, 0.025, footZ[i] + toeDir[i]]), 0.02, 0.006, dunkel, 6),
      ];
      // Ringelung in Akzentfarbe (erkennbare Beinzeichnung je Variante)
      for (const t of [0.38, 0.68]) {
        const p0 = misch([0, 0, 0], rel(knee), t);
        const p1 = misch([0, 0, 0], rel(knee), t + 0.06);
        legParts.push(seg(p0, p1, 0.082 - t * 0.026, 0.08 - t * 0.026, akzent, 8));
      }
      for (const t of [0.3, 0.58]) {
        const p0 = misch(rel(knee), rel(foot), t);
        const p1 = misch(rel(knee), rel(foot), t + 0.055);
        legParts.push(seg(p0, p1, 0.052 - t * 0.03, 0.05 - t * 0.03, akzent2, 8));
      }
      // Borsten auf Ober- und Unterschenkel
      for (const t of [0.3, 0.55, 0.8]) {
        const p = misch([0, 0, 0], rel(knee), t);
        legParts.push(cone(0.02, 0.16, dunkel, p[0], p[1] + 0.07, p[2], -0.45, -sx * 0.65));
      }
      for (const t of [0.35, 0.65]) {
        const p = misch(rel(knee), rel(foot), t);
        legParts.push(cone(0.016, 0.13, dunkel, p[0] + sx * 0.04, p[1] + 0.04, p[2], 0.3, -sx * 0.9));
      }
      // Tetrapod-Gang: L1/R2/L3/R4 und R1/L2/R3/L4 abwechselnd
      const offset = ((i % 2 === 0) === (sx < 0)) ? 0 : Math.PI;
      addLeg(body, legs, hip[0], hip[1], hip[2], legParts, offset, 0.24, 'y', sx * 0.16);
    }
  }
  group.scale.setScalar(skala);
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
  const hell = 0xded2ba, dunkel = 0x4a4038;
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
  const dunkel = 0x3d2c1e, maehne = 0x2e2118, weiss = 0xded2ba;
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

/** Bein-Teile (Geometrie hängt ab Pivot nach unten) im Schritt an eine
 *  Teileliste hängen: um X schwingen, dann an (x,y,z) setzen. So bleiben
 *  Vierbeiner bei ≤3 Meshes, der Gang kommt über Körper-Wippen/Kopf. */
function legAt(parts: THREE.BufferGeometry[], x: number, y: number, z: number,
               swing: number, legParts: THREE.BufferGeometry[]): void {
  for (const g of legParts) {
    if (swing) g.rotateX(swing);
    g.translate(x, y, z);
    parts.push(g);
  }
}

/**
 * Menschenförmiger Gegner in max. 3 Meshes (v1.1.1 Draw-Call-Budget):
 * 1) Rumpf/Kopf/Arm links (+Schild/Buch/Umhang) gemergt,
 * 2) Arm rechts + Waffe als Pivot (Schlaganimation über animateFigure),
 * 3) beide Beine im Schritt gemergt (entfällt bei Robe → 2 Meshes).
 * legL/legR/armL sind leere Pivots, weapon eine leere Gruppe am Arm –
 * Figure-Schnittstelle und animateFigure bleiben kompatibel.
 * Arm-rechts-Geometrie ist lokal zum Schulter-Pivot (schulterX/Y).
 */
function figure3(torso: THREE.BufferGeometry[], armRParts: THREE.BufferGeometry[],
                 legParts: THREE.BufferGeometry[],
                 opts: { scale?: number; breite?: number; schulterX?: number; schulterY?: number } = {}): Figure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(flatMesh(torso));
  if (legParts.length) body.add(flatMesh(legParts));
  const armR = new THREE.Group();
  armR.position.set(opts.schulterX ?? 0.44, opts.schulterY ?? 1.52, 0);
  armR.add(flatMesh(armRParts));
  body.add(armR);
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.66, 0.05);
  armR.add(weapon);
  const legL = new THREE.Group(); legL.position.set(-0.17, 0.9, 0); body.add(legL);
  const legR = new THREE.Group(); legR.position.set(0.17, 0.9, 0); body.add(legR);
  const armL = new THREE.Group(); armL.position.set(-(opts.schulterX ?? 0.44), opts.schulterY ?? 1.52, 0); body.add(armL);
  const s = opts.scale ?? 1;
  group.scale.set(s * (opts.breite ?? 1), s, s);
  return { group, legL, legR, armL, armR, body, weapon, phase: Math.random() * Math.PI * 2 };
}

/** Knochenarm-Teile lokal zur Schulter (sx = Seite), Hand bei ~(sx·0,1 / -0,68). */
function boneArmParts(sx: number, knochen: number, alt: number): THREE.BufferGeometry[] {
  return [
    ball(0.09, alt, 0, 0, 0),                                     // Schultergelenk
    seg([0, 0, 0], [sx * 0.06, -0.36, 0.02], 0.05, 0.044, knochen),
    ball(0.065, alt, sx * 0.06, -0.38, 0.02),                     // Ellbogen
    seg([sx * 0.06, -0.4, 0.02], [sx * 0.1, -0.66, 0.05], 0.042, 0.036, knochen),
    ball(0.07, alt, sx * 0.11, -0.7, 0.06, 0.85, 1.1, 0.6),       // Hand
    seg([sx * 0.08, -0.74, 0.07], [sx * 0.07, -0.87, 0.09], 0.016, 0.01, knochen, 5),
    seg([sx * 0.12, -0.74, 0.07], [sx * 0.12, -0.88, 0.09], 0.016, 0.01, knochen, 5),
    seg([sx * 0.16, -0.74, 0.07], [sx * 0.17, -0.86, 0.09], 0.016, 0.01, knochen, 5),
  ];
}

/** Skelett-Varianten: Krieger (Hornhelm+Schild), Priester (Robe+Mitra+Stab),
 *  Boss (Hohepriester Sethos / Gruftwächter Morvain, größer, Krone). */
export type SkeletonVariante = 'krieger' | 'priester' | 'boss';

/**
 * Skelett (v1.1.1 komplett neu): größerer Schädel mit Geisterlicht-Augen,
 * breiter Rippenkorb, lange Knochenarme, Hornhelm bzw. Mitra, zerfetzter
 * Umhang / Priesterrobe, großes Rostschwert + Rundschild bzw. Knochenstab.
 * Krieger ~2,35 m (Hörner), Priester ~2,5 m (Mitra), Boss ~3,0 m.
 * Nur 3 Meshes (Priester 2, Robe statt Beine), animateFigure-kompatibel.
 * Aufrufer ohne Argument bekommen den Skelettkrieger wie bisher.
 */
export function makeSkeleton(variante: SkeletonVariante = 'krieger'): Figure {
  const priester = variante !== 'krieger';
  const boss = variante === 'boss';
  const knochen = 0xe6dcc4, alt = 0xcabfa2, dunkel = 0x241f1a;
  const robe = boss ? 0x2e2440 : 0x3a2e52;
  const torso: THREE.BufferGeometry[] = [
    seg([0, 0.9, 0], [0, 1.58, 0], 0.06, 0.055, alt),             // Wirbelsäule
    ball(0.26, knochen, 0, 0.94, 0, 1.3, 0.72, 0.85),             // Becken
    ball(0.1, alt, -0.22, 0.9, 0), ball(0.1, alt, 0.22, 0.9, 0),  // Hüftgelenke
    seg([0, 1.54, 0.02], [-0.4, 1.56, 0.02], 0.038, 0.032, knochen), // Schlüsselbeine
    seg([0, 1.54, 0.02], [0.4, 1.56, 0.02], 0.038, 0.032, knochen),
    seg([0, 1.56, 0.23], [0, 1.12, 0.25], 0.045, 0.04, alt),      // Brustbein
    ball(0.27, knochen, 0, 1.92, 0, 0.9, 1.08, 0.98),             // Schädel (groß)
    ball(0.2, knochen, 0, 1.8, 0.08, 0.95, 0.8, 0.95),            // Gesichtsschädel
    box(0.28, 0.14, 0.26, alt, 0, 1.66, 0.06),                    // Unterkiefer
    ball(0.075, dunkel, -0.105, 1.95, 0.2, 1, 1.2, 0.55),         // Augenhöhlen
    ball(0.075, dunkel, 0.105, 1.95, 0.2, 1, 1.2, 0.55),
    ball(0.034, priester ? 0x8e62a8 : 0x7fe8e0, -0.105, 1.95, 0.25), // Geisterlichter
    ball(0.034, priester ? 0x8e62a8 : 0x7fe8e0, 0.105, 1.95, 0.25),
    cone(0.045, 0.12, dunkel, 0, 1.83, 0.24, Math.PI),            // Nasenhöhle
    box(0.34, 0.05, 0.08, alt, 0, 2.04, 0.18, -0.15),             // Brauenwulst
  ];
  // Rippenbögen, breit und nach unten enger
  const rippen: Array<[number, number]> = [[0.35, 1.54], [0.38, 1.41], [0.34, 1.28], [0.28, 1.16]];
  for (const [r, y] of rippen) torso.push(tor(r, 0.032, knochen, 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 0.78));
  // Zähne oben + unten (Grinsen)
  for (let i = 0; i < 6; i++) {
    const x = -0.11 + i * 0.045;
    torso.push(box(0.036, 0.08, 0.032, 0xf6efdc, x, 1.74, 0.22));
    torso.push(box(0.036, 0.06, 0.032, 0xf6efdc, x, 1.64, 0.2));
  }
  if (!priester) {
    // Zerbeulter Hornhelm + zerfetzter Umhang + Rost-Brustplatte
    torso.push(ball(0.29, 0x6a6f76, 0, 2.08, -0.04, 0.95, 0.62, 1.0));
    torso.push(cyl(0.29, 0.3, 0.08, 0x4c5058, 0, 2.02, -0.03, 0, 0, 12));
    torso.push(box(0.08, 0.24, 0.045, 0x6a6f76, 0, 1.88, 0.26));  // Nasenschutz
    for (const sx of [-1, 1]) {
      torso.push(seg([sx * 0.26, 2.1, -0.04], [sx * 0.46, 2.22, -0.1], 0.055, 0.04, alt, 8));
      torso.push(seg([sx * 0.46, 2.22, -0.1], [sx * 0.52, 2.42, -0.04], 0.04, 0.008, knochen, 8)); // Horn
      torso.push(ball(0.15, 0x565b62, sx * 0.44, 1.58, 0, 1, 0.75, 1)); // Schulterpanzer
      torso.push(cone(0.04, 0.16, 0x7d838c, sx * 0.44, 1.72, 0));       // Stachel
    }
    torso.push(ball(0.3, 0x7d6a52, 0, 1.36, 0.14, 1.05, 1.0, 0.55)); // Rostplatte
    torso.push(box(0.56, 0.95, 0.05, 0x37302a, -0.16, 1.06, -0.32, 0.16, 0, 0.1)); // Umhangfetzen
    torso.push(box(0.38, 0.7, 0.05, 0x443b32, 0.22, 1.14, -0.32, 0.2, 0, -0.14));
    torso.push(box(0.3, 0.5, 0.05, 0x2e2822, 0.02, 0.92, -0.3, 0.24, 0, 0.05));
  } else {
    // Priesterrobe bis zum Boden + Mitra/Krone + Goldzier
    torso.push(cyl(0.36, 0.52, 1.5, robe, 0, 0.78, 0, 0, 0, 12)); // Robe
    torso.push(cyl(0.4, 0.46, 0.5, robe, 0, 1.42, 0, 0, 0, 12));  // Brustteil
    torso.push(tor(0.53, 0.045, 0xc9a227, 0, 0.1, 0, Math.PI / 2)); // Saum
    torso.push(tor(0.42, 0.04, 0xc9a227, 0, 1.18, 0, Math.PI / 2)); // Gürtel
    torso.push(box(0.09, 0.72, 0.05, 0xc9a227, 0, 1.32, 0.4, 0.1)); // Zierstreifen
    torso.push(ball(0.09, 0x8e62a8, 0, 1.52, 0.42, 1, 1.25, 0.5)); // Amulett
    torso.push(box(0.62, 1.1, 0.06, boss ? 0x1f1830 : 0x2c2342, 0, 1.0, -0.42, 0.14)); // Umhang
    for (const sx of [-1, 1]) {
      torso.push(ball(0.16, robe, sx * 0.44, 1.58, 0, 1, 0.8, 1)); // Roben-Schultern
      torso.push(cone(0.05, 0.22, 0xc9a227, sx * 0.44, 1.76, 0));  // Goldstachel
    }
    if (boss) {
      // Knochenkrone mit Hörnern
      torso.push(cyl(0.27, 0.29, 0.16, 0xc9a227, 0, 2.16, -0.02, 0, 0, 12));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        torso.push(cone(0.05, 0.3, alt, Math.cos(a) * 0.24, 2.36, -0.02 + Math.sin(a) * 0.24));
      }
      for (const sx of [-1, 1]) {
        torso.push(seg([sx * 0.26, 2.12, -0.04], [sx * 0.5, 2.3, -0.12], 0.06, 0.042, alt, 8));
        torso.push(seg([sx * 0.5, 2.3, -0.12], [sx * 0.56, 2.56, -0.04], 0.042, 0.008, knochen, 8));
      }
      torso.push(ball(0.06, 0x8e62a8, 0, 2.16, 0.26));
    } else {
      // Hohe Mitra mit Goldband + Edelstein
      torso.push(cone(0.26, 0.62, robe, 0, 2.34, -0.04, -0.08));
      torso.push(cyl(0.27, 0.28, 0.1, 0xc9a227, 0, 2.08, -0.02, 0, 0, 12));
      torso.push(ball(0.055, 0x8e62a8, 0, 2.3, 0.18));
      torso.push(box(0.07, 0.34, 0.04, 0xc9a227, 0, 2.3, 0.16, -0.1));
    }
  }
  // Arm links in den Rumpf gemergt (Geometrie an Schulter -0,44/1,56)
  const armLParts = boneArmParts(-1, knochen, alt);
  for (const g of armLParts) g.translate(-0.44, 1.56, 0);
  torso.push(...armLParts);
  if (!priester) {
    // Großer Rundschild am linken Arm
    torso.push(cyl(0.42, 0.42, 0.055, 0x6a4a30, -0.62, 1.02, 0.16, Math.PI / 2, 0, 14));
    torso.push(tor(0.42, 0.038, 0x4c5058, -0.62, 1.02, 0.19));
    torso.push(ball(0.13, 0x7d838c, -0.62, 1.02, 0.21, 1, 1, 0.6));
    torso.push(box(0.13, 0.68, 0.035, 0x8c2b2b, -0.62, 1.02, 0.2));
    torso.push(box(0.68, 0.13, 0.035, 0x8c2b2b, -0.62, 1.02, 0.2));
    torso.push(cone(0.05, 0.18, 0x9aa2ac, -0.62, 1.02, 0.3, Math.PI / 2)); // Schildstachel
  } else {
    // Dunkles Buch mit Schädel-Schließe in der linken Hand
    torso.push(box(0.34, 0.46, 0.1, 0x2a1f3a, -0.56, 0.82, 0.14, 0.4, 0.3));
    torso.push(box(0.3, 0.42, 0.11, 0xd8cfba, -0.56, 0.82, 0.15, 0.4, 0.3));
    torso.push(ball(0.07, alt, -0.58, 0.88, 0.24, 0.9, 1.05, 0.6));
  }
  // Arm rechts + Waffe als Pivot
  const armR = boneArmParts(1, knochen, alt);
  if (!priester) {
    // Großes Rostschwert
    armR.push(cyl(0.035, 0.035, 0.28, 0x3d2c1e, 0.11, -0.66, 0.08, 0.35, 0, 7));
    armR.push(box(0.32, 0.06, 0.09, 0x6a5a3a, 0.11, -0.5, 0.14, 0.35));
    armR.push(box(0.06, 1.1, 0.13, 0x9aa2ac, 0.11, 0.08, 0.34, 0.35));
    armR.push(box(0.065, 0.42, 0.135, 0x9c6a44, 0.11, -0.18, 0.24, 0.35)); // Rost
    armR.push(cone(0.065, 0.24, 0x9aa2ac, 0.11, 0.68, 0.54, 0.35));
  } else {
    // Knochenstab mit Schädel + Kristall
    armR.push(cyl(0.04, 0.05, 2.0, alt, 0.13, -0.32, 0.1, 0.06, 0, 8));
    armR.push(ball(0.17, knochen, 0.13, 0.8, 0.03, 0.9, 1.05, 0.98));
    armR.push(ball(0.05, dunkel, 0.07, 0.82, 0.17));
    armR.push(ball(0.05, dunkel, 0.19, 0.82, 0.17));
    armR.push(ball(0.11, 0x8e62a8, 0.13, 1.08, 0.02));            // Kristall
    armR.push(cone(0.07, 0.26, 0xd88cff, 0.13, 1.26, 0.02));
    for (const sx of [-1, 1]) {
      armR.push(seg([0.13 + sx * 0.14, 0.84, 0], [0.13 + sx * 0.3, 1.02, -0.04], 0.04, 0.008, alt, 7));
    }
  }
  // Beine im Schritt (Priester: Robe verdeckt sie → kein Bein-Mesh)
  const legs: THREE.BufferGeometry[] = [];
  if (!priester) {
    const boneLeg = (vorne: boolean): THREE.BufferGeometry[] => {
      const kz = vorne ? 0.16 : -0.1, fz = vorne ? 0.3 : -0.34;
      return [
        seg([0, 0, 0], [0, -0.44, kz], 0.062, 0.052, knochen),
        ball(0.078, alt, 0, -0.46, kz),
        seg([0, -0.48, kz], [0, -0.82, fz], 0.048, 0.04, knochen),
        ball(0.055, alt, 0, -0.84, fz),
        box(0.14, 0.06, 0.32, alt, 0, -0.88, fz + 0.08),
        box(0.12, 0.045, 0.12, knochen, 0, -0.89, fz + 0.27),
      ];
    };
    legAt(legs, -0.18, 0.92, 0, 0, boneLeg(true));
    legAt(legs, 0.18, 0.92, 0, 0, boneLeg(false));
  }
  return figure3(torso, armR, legs, {
    scale: boss ? 1.28 : priester ? 1.04 : 1.02,
    schulterX: 0.44, schulterY: 1.56,
  });
}

/** Menschenarm-Teile lokal zur Schulter (sx = Seite), Hand bei ~(sx·0,08 / -0,68).
 *  aermel = Ärmel-/Robenfarbe, hand = Haut oder Handschuh, weite Ärmel optional. */
function humanArmParts(sx: number, aermel: number, hand: number,
                       opts: { weiterAermel?: boolean; bracer?: number } = {}): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [
    ball(0.13, aermel, 0, 0.02, 0, 1, 0.9, 1),                   // Schulter
    seg([0, 0, 0], [sx * 0.05, -0.34, 0.02], opts.weiterAermel ? 0.14 : 0.095, 0.075, aermel, 9),
    seg([sx * 0.05, -0.34, 0.02], [sx * 0.08, -0.62, 0.06], 0.07, 0.058, opts.bracer ?? aermel, 8),
    ball(0.085, hand, sx * 0.09, -0.7, 0.07, 0.9, 1.15, 0.95),    // Hand/Handschuh
  ];
  if (opts.weiterAermel) {
    parts.push(cone(0.16, 0.42, aermel, sx * 0.06, -0.48, 0.03, Math.PI)); // Hängeärmel
  }
  if (opts.bracer !== undefined) {
    parts.push(tor(0.075, 0.025, 0xc9a227, sx * 0.07, -0.5, 0.045, 0.2)); // Armschienen-Ring
  }
  return parts;
}

/** Bandit-Varianten: Räuber (Axt), Strandräuber (Kopftuch+Säbel),
 *  Hauptmann/Boss (Roderik, größer, Platte+Plume), Diebin (Lene, Dolche). */
export type BanditVariante = 'bandit' | 'raeuber' | 'strand' | 'hauptmann' | 'boss' | 'diebin';

/**
 * Bandit (v1.1.1 komplett neu, vorher 9 Meshes über makeFigure):
 * Kapuze/Kopftuch, Gesichtsmaske, Lederrüstung mit Brustriemen, Köcher
 * mit Pfeilen, Beutel, Umhang, Handschuhe – als 3 Meshes (Rumpf+Arm
 * links, Arm rechts+Waffe als Schlag-Pivot, Beine im Schritt).
 * ~2,2 m mit Kapuze, Hauptmann/Boss größer mit Platten-Schultern,
 * Diebin schlank mit zwei Dolchen. Style-Farben/-Scale bleiben wirksam,
 * Aufrufer ohne Argumente bekommen den Banditen wie bisher.
 */
export function makeBandit(style: Partial<FigureStyle> = {},
                           variante: BanditVariante = 'bandit'): Figure {
  const paletten: Record<BanditVariante,
    { stoff: number; dunkel: number; leder: number; akzent: number; skala: number; breite: number }> = {
    bandit:    { stoff: 0x4a5540, dunkel: 0x2f3a2c, leder: 0x6a4a30, akzent: 0x8c4a32, skala: 1, breite: 1 },
    raeuber:   { stoff: 0x5c3a30, dunkel: 0x38261e, leder: 0x5a3d24, akzent: 0x9c2b2b, skala: 1.03, breite: 1.08 },
    strand:    { stoff: 0x375c5c, dunkel: 0x2b4a52, leder: 0x8a6a44, akzent: 0xc2a05c, skala: 1, breite: 0.98 },
    hauptmann: { stoff: 0x4c3a3a, dunkel: 0x2e2626, leder: 0x7d838c, akzent: 0x9c2b2b, skala: 1.13, breite: 1.14 },
    boss:      { stoff: 0x3a3040, dunkel: 0x241e2c, leder: 0x9aa2ac, akzent: 0xc9a227, skala: 1.26, breite: 1.18 },
    diebin:    { stoff: 0x4a3a5c, dunkel: 0x2e2438, leder: 0x4a3826, akzent: 0x8e62a8, skala: 0.97, breite: 0.88 },
  };
  const p = paletten[variante];
  const stoff = style.shirt ?? p.stoff;
  const dunkel = style.cloak ?? p.dunkel;
  const hose = style.pants ?? 0x3d362c;
  const haut = style.skin ?? 0xc99872;
  const chef = variante === 'hauptmann' || variante === 'boss';
  const torso: THREE.BufferGeometry[] = [
    cyl(0.27, 0.36, 0.8, stoff, 0, 1.18, 0, 0, 0, 11),            // Rumpf
    ball(0.29, stoff, 0, 1.56, 0, 1.18, 0.62, 0.98),              // Schultern
    ball(0.3, p.leder, 0, 1.34, 0.1, 1.02, 1.05, 0.72),           // Lederrüstung
    box(0.13, 0.78, 0.06, 0x4a3826, 0, 1.32, 0.3, 0, 0, 0.62),    // Brustriemen
    cyl(0.37, 0.38, 0.17, 0x3d2c1e, 0, 0.86, 0, 0, 0, 11),        // Gürtel
    box(0.17, 0.13, 0.06, 0xc9a227, 0, 0.86, 0.37),               // Schnalle
    box(0.2, 0.24, 0.13, 0x6a4a30, -0.38, 0.8, 0.1, 0, 0.3),      // Beutel
    box(0.16, 0.19, 0.12, 0x5a3d24, 0.38, 0.82, -0.08, 0, -0.4),
    box(0.08, 0.36, 0.11, 0x3d2c1e, 0.36, 0.62, 0.18, 0.3, 0, -0.25), // Dolchscheide
    box(0.76, 1.2, 0.09, dunkel, 0, 1.04, -0.36, 0.14),           // Umhang
    box(0.62, 0.2, 0.3, dunkel, 0, 1.64, -0.16, 0.2),             // Kragen
    ball(0.24, haut, 0, 1.88, 0),                                 // Kopf
    ball(0.245, 0x2e2a26, 0, 1.76, 0.05, 0.95, 0.58, 0.95),       // Gesichtsmaske
    tor(0.21, 0.075, p.akzent, 0, 1.62, 0.02, Math.PI / 2),       // Halstuch
    ball(0.034, 0x1c1611, -0.087, 1.93, 0.22),                    // Augen
    ball(0.034, 0x1c1611, 0.087, 1.93, 0.22),
    box(0.14, 0.035, 0.05, 0x241c14, -0.09, 2.0, 0.21, 0, 0, 0.28), // Brauen (böse)
    box(0.14, 0.035, 0.05, 0x241c14, 0.09, 2.0, 0.21, 0, 0, -0.28),
  ];
  if (variante === 'strand') {
    // Kopftuch mit Knoten statt Kapuze
    torso.push(ball(0.265, p.akzent, 0, 1.97, -0.03, 1, 0.95, 1));
    torso.push(ball(0.1, p.akzent, 0.22, 2.1, -0.05));
    torso.push(box(0.36, 0.44, 0.08, p.akzent, 0, 1.68, -0.26, 0.1));
    torso.push(tor(0.16, 0.03, 0xc9a227, 0, 1.58, 0.12, 1.1));    // Goldkette (Beute)
  } else if (chef) {
    // Stahlhelm mit rotem Helmbusch
    torso.push(ball(0.285, 0x8a919c, 0, 1.99, -0.03, 1, 0.92, 1));
    torso.push(cyl(0.3, 0.31, 0.09, 0x6a7078, 0, 1.96, -0.02, 0, 0, 12));
    torso.push(box(0.08, 0.24, 0.045, 0x8a919c, 0, 1.86, 0.25));
    torso.push(box(0.06, 0.3, 0.56, p.akzent, 0, 2.3, -0.04, -0.15)); // Plume
    for (const sx of [-1, 1]) {
      torso.push(ball(0.17, p.leder, sx * 0.44, 1.58, 0, 1, 0.8, 1)); // Platten-Schultern
      torso.push(cone(0.045, 0.18, 0xb9c2cc, sx * 0.44, 1.74, 0));
    }
    torso.push(ball(0.31, p.leder, 0, 1.36, 0.12, 1.05, 1.05, 0.62)); // Brustplatte
    if (variante === 'boss') torso.push(box(0.1, 0.5, 0.05, 0xc9a227, 0, 1.36, 0.34));
  } else {
    // Tiefe Kapuze mit Spitze
    torso.push(ball(0.29, dunkel, 0, 1.95, -0.06, 1, 1.06, 1));
    torso.push(cone(0.2, 0.46, dunkel, 0, 2.16, -0.18, -0.55));
    torso.push(tor(0.26, 0.05, stoff, 0, 1.9, 0.04, 0.35));       // Kapuzenrand
  }
  if (!chef) {
    // Köcher diagonal auf dem Rücken + Pfeile
    torso.push(seg([-0.22, 1.62, -0.46], [0.26, 0.98, -0.52], 0.1, 0.085, 0x5a3d24, 9));
    torso.push(seg([-0.26, 1.6, -0.46], [-0.38, 1.92, -0.48], 0.017, 0.017, 0x8a6a44, 5));
    torso.push(seg([-0.18, 1.64, -0.48], [-0.27, 1.97, -0.5], 0.017, 0.017, 0x8a6a44, 5));
    torso.push(cone(0.055, 0.16, 0xd8d2c2, -0.39, 1.96, -0.48, 0, 0.35));
    torso.push(cone(0.055, 0.16, 0xd8d2c2, -0.28, 2.01, -0.5, 0, 0.3));
  }
  // Arm links in den Rumpf gemergt
  const armLParts = humanArmParts(-1, stoff, 0x3d2c1e, { bracer: 0x4a3826 });
  for (const g of armLParts) g.translate(-0.42, 1.52, 0);
  torso.push(...armLParts);
  if (chef) {
    // Rundschild links
    torso.push(cyl(0.4, 0.4, 0.055, 0x5a3d24, -0.6, 0.98, 0.14, Math.PI / 2, 0, 14));
    torso.push(tor(0.4, 0.036, 0x8a919c, -0.6, 0.98, 0.17));
    torso.push(ball(0.12, 0xb9c2cc, -0.6, 0.98, 0.19, 1, 1, 0.6));
    torso.push(box(0.12, 0.64, 0.035, p.akzent, -0.6, 0.98, 0.18));
  }
  if (variante === 'diebin') {
    // Zweiter Dolch in der linken Hand
    torso.push(box(0.035, 0.42, 0.08, 0xc7d0da, -0.52, 0.62, 0.16, 0.5, 0, 0.3));
    torso.push(cyl(0.025, 0.025, 0.16, 0x2e2438, -0.49, 0.82, 0.1, 0.5, 0, 6));
  }
  // Arm rechts + Waffe als Pivot
  const armR = humanArmParts(1, stoff, 0x3d2c1e, { bracer: 0x4a3826 });
  if (variante === 'raeuber') {
    armR.push(cyl(0.035, 0.04, 0.85, 0x7a5a38, 0.1, -0.62, 0.1, 0.3, 0, 7)); // Axtstiel
    armR.push(box(0.06, 0.34, 0.42, 0x9aa2ac, 0.1, -0.28, 0.24, 0.3));
    armR.push(cone(0.13, 0.28, 0xb9c2cc, 0.1, -0.28, 0.5, Math.PI / 2));
  } else if (variante === 'diebin') {
    armR.push(cyl(0.025, 0.025, 0.18, 0x2e2438, 0.1, -0.68, 0.09, 0.4, 0, 6));
    armR.push(box(0.04, 0.52, 0.09, 0xc7d0da, 0.1, -0.42, 0.2, 0.4));
    armR.push(cone(0.045, 0.16, 0xc7d0da, 0.1, -0.12, 0.31, 0.4));
  } else {
    // Schwert / Säbel (Strand: stärker gebogen wirkende Klinge)
    const biegung = variante === 'strand' ? 0.55 : 0.35;
    armR.push(cyl(0.032, 0.032, 0.26, 0x3d2c1e, 0.1, -0.68, 0.08, biegung, 0, 7));
    armR.push(box(0.26, 0.055, 0.08, 0xc9a227, 0.1, -0.53, 0.14, biegung));
    armR.push(box(0.05, chef ? 1.05 : 0.92, 0.12, 0xc7d0da, 0.1, -0.02, 0.32, biegung));
    armR.push(cone(0.06, 0.22, 0xc7d0da, 0.1, chef ? 0.58 : 0.5, 0.52, biegung));
  }
  // Beine im Schritt + Stiefel
  const legs: THREE.BufferGeometry[] = [];
  const bein = (vorne: boolean): THREE.BufferGeometry[] => {
    const kz = vorne ? 0.14 : -0.08, fz = vorne ? 0.26 : -0.3;
    return [
      seg([0, 0, 0], [0, -0.42, kz], 0.115, 0.09, hose, 9),
      ball(0.1, hose, 0, -0.44, kz),
      seg([0, -0.46, kz], [0, -0.78, fz], 0.085, 0.07, hose, 8),
      cyl(0.095, 0.1, 0.2, 0x3d2c1e, 0, -0.76, fz, 0, 0, 9),      // Stiefelschaft
      box(0.17, 0.11, 0.32, 0x2e2118, 0, -0.87, fz + 0.06),       // Stiefel
    ];
  };
  legAt(legs, -0.17, 0.92, 0, 0, bein(true));
  legAt(legs, 0.17, 0.92, 0, 0, bein(false));
  return figure3(torso, armR, legs, {
    scale: (style.scale ?? 1) * p.skala, breite: p.breite,
    schulterX: 0.42, schulterY: 1.52,
  });
}

// ---------- v1.1.1 Neue Gegner: Kultist, Geist, Elementar, Bestie ----------
// Vorher fielen Kultisten/Priester auf das Banditen-Modell und
// Geist/Elementar/Bestie auf den Wolf zurück (main.ts) – jetzt eigene
// Silhouetten, alle ≤3 Meshes, Front lokal +Z, Boden y=0.

/** Kultist-Varianten: Aschenkultist (grau/Glut), Priester (lila/Gold),
 *  Boss (Aschenfürst Malachar, Hörnerkrone, deutlich größer). */
export type KultistVariante = 'kultist' | 'aschen' | 'priester' | 'boss';

/**
 * Kultist/Priester (v1.1.1 neu): lange Robe ohne sichtbare Beine, hohe
 * spitze Kapuze, weiße Ritualmaske mit schwarzen Augenschlitzen und
 * rotem Zeichen, Stachelkragen, Augensymbol-Amulett, weiter Hängeärmel,
 * Ritualstab mit Glut-/Kristallspitze. ~2,45 m, Boss ~3,0 m.
 * 2 Meshes (Robe+Arm links, Arm rechts+Stab als Schlag-Pivot).
 */
export function makeKultist(variante: KultistVariante = 'kultist'): Figure {
  const paletten: Record<KultistVariante,
    { robe: number; dunkel: number; akzent: number; kristall: number; skala: number }> = {
    kultist:  { robe: 0x4a2430, dunkel: 0x2c1620, akzent: 0xc9a227, kristall: 0xff5a2e, skala: 1 },
    aschen:   { robe: 0x3d3630, dunkel: 0x241f1c, akzent: 0xff7a2e, kristall: 0xffa02e, skala: 1.02 },
    priester: { robe: 0x3a2e52, dunkel: 0x241c38, akzent: 0xc9a227, kristall: 0x8e62a8, skala: 1.05 },
    boss:     { robe: 0x2e1a24, dunkel: 0x1a1016, akzent: 0xff5a2e, kristall: 0xff3a1e, skala: 1.26 },
  };
  const p = paletten[variante];
  const boss = variante === 'boss';
  const torso: THREE.BufferGeometry[] = [
    cyl(0.34, 0.52, 1.55, p.robe, 0, 0.8, 0, 0, 0, 12),           // lange Robe
    cyl(0.38, 0.44, 0.55, p.robe, 0, 1.46, 0, 0, 0, 12),          // Brust
    ball(0.3, p.robe, 0, 1.68, 0, 1.2, 0.6, 1),                   // Schultern
    tor(0.53, 0.05, p.dunkel, 0, 0.08, 0, Math.PI / 2),           // Robensaum
    tor(0.45, 0.045, p.akzent, 0, 1.2, 0, Math.PI / 2),           // Schärpe
    box(0.16, 0.62, 0.05, p.akzent, 0.18, 0.92, 0.44, 0.18, 0, 0.12), // Schärpenende
    box(0.1, 0.8, 0.05, p.dunkel, 0, 1.36, 0.42, 0.08),           // Zierstreifen
    ball(0.11, p.akzent, 0, 1.58, 0.4, 1.25, 0.75, 0.45),         // Augensymbol
    ball(0.05, 0x1a1016, 0, 1.58, 0.45, 1, 1, 0.5),               // Pupille
    box(0.7, 1.25, 0.07, p.dunkel, 0, 1.02, -0.44, 0.13),         // Umhang
    ball(0.23, 0xe8e2d4, 0, 1.96, 0.04, 0.88, 1.08, 0.92),        // Ritualmaske (weiß)
    box(0.07, 0.16, 0.04, 0x1a1016, -0.085, 2.0, 0.22, 0, 0, 0.25), // Augenschlitze
    box(0.07, 0.16, 0.04, 0x1a1016, 0.085, 2.0, 0.22, 0, 0, -0.25),
    box(0.05, 0.2, 0.04, 0xb03030, 0, 2.12, 0.22),                // rotes Zeichen
    box(0.16, 0.045, 0.04, 0x1a1016, 0, 1.82, 0.23),              // Mundschlitz
  ];
  // Stachelkragen hinter dem Kopf
  for (let i = 0; i < 5; i++) {
    const a = (i / 4 - 0.5) * 1.7;
    torso.push(cone(0.055, 0.42, p.dunkel,
      Math.sin(a) * 0.34, 1.94, -0.16 - Math.cos(a) * 0.1, -0.35, -Math.sin(a) * 0.5));
  }
  if (boss) {
    // Hörnerkrone statt Kapuze
    torso.push(cyl(0.26, 0.28, 0.15, 0x4c5058, 0, 2.22, -0.02, 0, 0, 12));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      torso.push(cone(0.045, 0.28, 0xc9a227, Math.cos(a) * 0.23, 2.42, -0.02 + Math.sin(a) * 0.23));
    }
    for (const sx of [-1, 1]) {
      torso.push(seg([sx * 0.24, 2.18, -0.04], [sx * 0.48, 2.38, -0.12], 0.06, 0.042, 0xe2d8c2, 8));
      torso.push(seg([sx * 0.48, 2.38, -0.12], [sx * 0.54, 2.66, -0.02], 0.042, 0.008, 0xf2ead2, 8));
      torso.push(ball(0.18, p.dunkel, sx * 0.44, 1.7, 0, 1, 0.8, 1)); // Stachelschultern
      torso.push(cone(0.05, 0.26, p.akzent, sx * 0.44, 1.9, 0));
    }
    torso.push(ball(0.06, p.kristall, 0, 2.22, 0.25));
  } else {
    // Hohe spitze Kapuze
    torso.push(ball(0.29, p.dunkel, 0, 2.02, -0.07, 1, 1.1, 1));
    torso.push(cone(0.21, 0.62, p.dunkel, 0, 2.38, -0.16, -0.42));
    torso.push(tor(0.27, 0.05, p.robe, 0, 1.98, 0.03, 0.3));
    torso.push(ball(0.045, p.kristall, 0, 2.52, -0.28));          // Kapuzenspitzen-Glut
  }
  // Arm links mit Hängeärmel, hält eine Glutkugel
  const armLParts = humanArmParts(-1, p.robe, 0xd8c8b0, { weiterAermel: true });
  for (const g of armLParts) g.translate(-0.42, 1.64, 0);
  torso.push(...armLParts);
  torso.push(ball(0.11, p.kristall, -0.53, 0.98, 0.1));           // Glutkugel
  torso.push(ball(0.06, 0xffe8a8, -0.53, 1.02, 0.14));
  // Arm rechts + Ritualstab als Pivot
  const armR = humanArmParts(1, p.robe, 0xd8c8b0, { weiterAermel: true });
  armR.push(cyl(0.038, 0.048, 2.05, 0x2e2118, 0.11, -0.28, 0.1, 0.05, 0, 8));
  armR.push(tor(0.13, 0.03, p.akzent, 0.11, 0.84, 0.04, 0.2));    // Stabring
  armR.push(ball(0.12, p.kristall, 0.11, 0.86, 0.04));            // Kristall
  armR.push(cone(0.075, 0.3, p.kristall, 0.11, 1.08, 0.03));
  armR.push(ball(0.055, 0xffe8a8, 0.11, 0.9, 0.1));
  for (const sx of [-1, 1]) {
    armR.push(seg([0.11 + sx * 0.1, 0.7, 0.05], [0.11 + sx * 0.24, 0.94, 0.02], 0.035, 0.008, p.akzent, 7));
  }
  return figure3(torso, armR, [], { scale: p.skala, schulterX: 0.42, schulterY: 1.64 });
}

/** Geist-Varianten: Salz (weiß/türkis), Eis (blaue Splitter), Glut
 *  (Asche/Orange), Boss (Salzmutter, Kristallkrone, deutlich größer). */
export type GeistVariante = 'salz' | 'eis' | 'glut' | 'boss';

/**
 * Geist (v1.1.1 neu): schwebende Gestalt ohne Beine – zerfetztes
 * Leichentuch mit welligem Saum, lange Arme mit Krallenfingern,
 * hohle Leuchtaugen, Kristall-/Eis-/Glutdetails je Variante.
 * ~2,3 m hoch (Saum schwebt ~0,35 m über dem Boden), Boss ~3,3 m.
 * 2 Meshes (Tuch+Arme, Kopf-Pivot), halbtransparentes eigenes Material.
 * makeGeist(farbe) mit Zahl = Salzgeist in Wunschfarbe.
 */
export function makeGeist(variante: GeistVariante | number = 'salz'): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const art: GeistVariante = typeof variante === 'number' ? 'salz' : variante;
  const paletten: Record<GeistVariante,
    { tuch: number; dunkel: number; kern: number; auge: number; skala: number }> = {
    salz: { tuch: 0xe8f0ee, dunkel: 0x9fc4bc, kern: 0x5ce8d8, auge: 0x2ee8d8, skala: 1 },
    eis:  { tuch: 0xd8ecf6, dunkel: 0x8ab8d8, kern: 0x6ac8ff, auge: 0x8adcff, skala: 1.02 },
    glut: { tuch: 0x4a3a34, dunkel: 0x2c211c, kern: 0xff7a2e, auge: 0xffa02e, skala: 1.04 },
    boss: { tuch: 0xf2f6f2, dunkel: 0xa8ccc2, kern: 0x3ae8c8, auge: 0x2ee8d8, skala: 1.45 },
  };
  const p = paletten[art];
  const tuch = typeof variante === 'number' ? variante : p.tuch;
  const mat = new THREE.MeshStandardMaterial({
    roughness: 0.85, metalness: 0, vertexColors: true, flatShading: true,
    transparent: true, opacity: 0.88, depthWrite: false,
    emissive: new THREE.Color(p.kern), emissiveIntensity: 0.07,
  });
  const parts: THREE.BufferGeometry[] = [
    cyl(0.3, 0.58, 1.35, tuch, 0, 1.05, 0, 0, 0, 11),             // Leichentuch
    ball(0.36, tuch, 0, 1.68, 0, 1.05, 0.85, 0.9),                // Brust/Schultern
    ball(0.3, p.dunkel, 0, 1.3, -0.18, 1, 1.15, 0.8),             // Schattenrücken
    ball(0.13, p.kern, 0, 1.56, 0.3, 1, 1.3, 0.55),               // Geisterkern
    ball(0.07, 0xffffff, 0, 1.6, 0.36, 1, 1.3, 0.5),
    box(0.5, 0.95, 0.06, p.dunkel, -0.2, 1.05, -0.4, 0.18, 0, 0.16), // Tuchfetzen hinten
    box(0.42, 0.8, 0.06, tuch, 0.24, 1.12, -0.4, 0.22, 0, -0.14),
  ];
  // Welliger, zerfetzter Saum (schwebt über dem Boden)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const len = 0.34 + (i % 3) * 0.14;
    parts.push(cone(0.13, len, i % 2 ? p.dunkel : tuch,
      Math.cos(a) * 0.44, 0.6 - len * 0.18, Math.sin(a) * 0.44,
      Math.PI + Math.sin(a) * 0.25, -Math.cos(a) * 0.25));
  }
  // Lange Arme mit Krallen, nach vorne/unten greifend
  for (const sx of [-1, 1]) {
    parts.push(ball(0.16, tuch, sx * 0.4, 1.72, 0.02, 1, 0.85, 1));
    parts.push(seg([sx * 0.42, 1.7, 0.04], [sx * 0.58, 1.28, 0.22], 0.11, 0.075, tuch, 8));
    parts.push(cone(0.15, 0.5, p.dunkel, sx * 0.56, 1.22, 0.2, Math.PI - 0.4, -sx * 0.2)); // Ärmelfetzen
    parts.push(seg([sx * 0.58, 1.28, 0.22], [sx * 0.62, 0.94, 0.42], 0.065, 0.05, tuch, 8));
    parts.push(ball(0.085, tuch, sx * 0.63, 0.9, 0.46, 0.9, 1.1, 0.9)); // Hand
    for (let f = -1; f <= 1; f++) {
      parts.push(seg([sx * 0.63 + f * 0.055, 0.84, 0.5],
        [sx * 0.66 + f * 0.09, 0.6, 0.62], 0.022, 0.006, p.dunkel, 5)); // Krallenfinger
    }
  }
  if (art === 'eis' || art === 'boss') {
    // Splitter auf Schultern/Rücken (Eis bzw. Salzkristalle)
    const split = art === 'eis' ? 0xbfe4f6 : 0xffffff;
    for (const [x, y, z, h] of [[-0.34, 1.92, -0.1, 0.5], [0.34, 1.92, -0.1, 0.5],
      [-0.16, 2.0, -0.28, 0.62], [0.16, 2.0, -0.28, 0.62], [0, 1.86, -0.4, 0.55]] as const) {
      parts.push(cone(0.09, h, split, x, y, z, -0.4, x * 0.8));
    }
  }
  if (art === 'glut') {
    // Glutrisse im Tuch
    parts.push(box(0.05, 0.62, 0.04, 0xff7a2e, -0.18, 1.28, 0.34, 0.15, 0, 0.3));
    parts.push(box(0.05, 0.5, 0.04, 0xffa02e, 0.22, 1.18, 0.32, 0.1, 0, -0.35));
    parts.push(box(0.04, 0.4, 0.04, 0xff5a1e, 0.02, 0.92, 0.42, 0.2, 0, 0.15));
  }
  body.add(mergedMesh(parts, mat));
  // Kopf als Pivot: Kapuze, hohle Augen, offener Mund
  const headParts: THREE.BufferGeometry[] = [
    ball(0.27, tuch, 0, 0.06, -0.02, 0.92, 1.12, 0.98),           // Kapuzenkopf
    ball(0.2, p.dunkel, 0, 0.02, 0.1, 0.85, 1.05, 0.8),           // Gesichtsschatten
    ball(0.055, p.auge, -0.09, 0.1, 0.24, 1, 1.5, 0.5),           // Leuchtaugen
    ball(0.055, p.auge, 0.09, 0.1, 0.24, 1, 1.5, 0.5),
    ball(0.07, 0x10181c, 0, -0.14, 0.22, 0.8, 1.35, 0.5),         // offener Mund
    cone(0.16, 0.44, p.dunkel, 0, 0.36, -0.14, -0.55),            // Kapuzenspitze
  ];
  if (art === 'boss') {
    // Kristallkrone + Schleier (Salzmutter)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      headParts.push(cone(0.055, 0.34, 0xffffff,
        Math.cos(a) * 0.22, 0.42, -0.02 + Math.sin(a) * 0.22, Math.sin(a) * 0.3, -Math.cos(a) * 0.3));
    }
    headParts.push(ball(0.06, p.kern, 0, 0.34, 0.2));
    headParts.push(box(0.44, 0.7, 0.05, tuch, 0, -0.18, -0.3, 0.2)); // Schleier
  } else if (art === 'eis') {
    headParts.push(cone(0.07, 0.4, 0xbfe4f6, -0.16, 0.4, -0.06, -0.3, 0.35));
    headParts.push(cone(0.07, 0.4, 0xbfe4f6, 0.16, 0.4, -0.06, -0.3, -0.35));
    headParts.push(cone(0.06, 0.32, 0xd8f2fc, 0, 0.46, -0.1, -0.35));
  } else if (art === 'glut') {
    for (const sx of [-1, 1]) {
      headParts.push(seg([sx * 0.18, 0.26, -0.04], [sx * 0.36, 0.44, -0.12], 0.05, 0.008, 0x2c211c, 7));
    }
    headParts.push(box(0.04, 0.3, 0.04, 0xff7a2e, 0, 0.22, 0.2, 0.2)); // Glutriss Stirn
  } else {
    headParts.push(cone(0.06, 0.3, 0xffffff, -0.14, 0.38, -0.06, -0.3, 0.3)); // Salzkristalle
    headParts.push(cone(0.06, 0.3, 0xffffff, 0.14, 0.38, -0.06, -0.3, -0.3));
  }
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.94, 0.02);
  headPivot.add(mergedMesh(headParts, mat));
  body.add(headPivot);
  group.scale.setScalar(p.skala);
  return finishCreature(group, body, [], { gaitRate: 0.55, bobAmp: 0.13, head: headPivot });
}

/** Elementar-Varianten: Lava, Eis, Boss (Pyroth), Frostriese (Ymir). */
export type ElementarVariante = 'lava' | 'eis' | 'boss' | 'frostriese';

/**
 * Elementar (v1.1.1 neu): massiger Felsgolem – riesiger Brustkorb,
 * kleiner Kopf tief zwischen den Schultern, Leuchtaugen + glühender
 * Kern, Lava-/Eisrisse, Felsstacheln auf dem Rücken, säulenförmige
 * Beine, überlange Arme mit Felsfäusten (schwingen gegenläufig).
 * ~2,6 m hoch / ~1,9 m breit, Boss ~3,6 m, Frostriese ~3,9 m mit
 * Eisbart und Eiskrone. 3 Meshes (Rumpf+Kopf+Beine, Arm links, Arm rechts).
 */
export function makeElementar(variante: ElementarVariante = 'lava'): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const eis = variante === 'eis' || variante === 'frostriese';
  const fels = eis ? 0x9fc4d8 : 0x4a403c;
  const dunkel = eis ? 0x6a96b4 : 0x2e2724;
  const hell = eis ? 0xd8ecf6 : 0x6a5c52;
  const glut = eis ? 0x6ac8ff : 0xff7a2e;
  const kern = eis ? 0xbfeaff : 0xffd75e;
  const parts: THREE.BufferGeometry[] = [
    ball(0.62, fels, 0, 1.62, 0, 1.05, 0.95, 0.82),               // riesiger Brustkorb
    ball(0.5, dunkel, 0, 1.14, 0.04, 0.95, 0.85, 0.8),            // Bauch/Becken
    ball(0.42, hell, 0, 1.86, 0.16, 1.0, 0.62, 0.7),              // Brustplatte
    ball(0.17, kern, 0, 1.62, 0.46, 1, 1.25, 0.55),               // glühender Kern
    ball(0.09, 0xffffff, 0, 1.66, 0.52, 1, 1.25, 0.5),
    ball(0.3, fels, -0.66, 1.94, 0, 1, 0.9, 1),                   // Schulterfelsen
    ball(0.3, fels, 0.66, 1.94, 0, 1, 0.9, 1),
    ball(0.3, fels, 0, 2.18, 0.08, 0.88, 0.92, 0.95),             // Kopf (tief, klein)
    box(0.42, 0.14, 0.2, dunkel, 0, 2.32, 0.24, -0.15),           // Brauenfels
    ball(0.055, glut, -0.11, 2.2, 0.34),                          // Leuchtaugen
    ball(0.055, glut, 0.11, 2.2, 0.34),
    box(0.3, 0.07, 0.06, glut, 0, 2.02, 0.34, 0.1),               // glühender Mundriss
    box(0.36, 0.16, 0.24, dunkel, 0, 1.94, 0.18),                 // Kiefer
  ];
  // Risse über Brust, Bauch und Schultern
  const risse: Array<[number, number, number, number, number]> = [
    [-0.34, 1.78, 0.42, 0.55, 0.4], [0.38, 1.7, 0.4, 0.48, -0.45],
    [-0.2, 1.24, 0.42, 0.42, -0.3], [0.24, 1.18, 0.4, 0.38, 0.35],
    [-0.66, 1.98, 0.26, 0.34, 0.2], [0.66, 1.98, 0.26, 0.34, -0.2],
  ];
  for (const [x, y, z, len, rz] of risse) {
    parts.push(box(0.055, len, 0.045, glut, x, y, z, 0.12, 0, rz));
  }
  // Fels-/Eisstacheln auf dem Rücken
  for (let i = 0; i < 6; i++) {
    const z = 0.24 - i * 0.2;
    const y = 2.14 - Math.abs(i - 1.5) * 0.1;
    parts.push(cone(0.11, 0.52 - Math.abs(i - 1.5) * 0.05, eis ? 0xbfe4f6 : dunkel,
      Math.sin(i * 2.4) * 0.14, y, z, -0.65, Math.sin(i * 1.7) * 0.25));
  }
  // Säulenbeine im Schritt + Felsfüße mit Zehen
  for (const sx of [-1, 1]) {
    const fz = sx < 0 ? 0.18 : -0.2;
    parts.push(seg([sx * 0.34, 1.0, 0], [sx * 0.38, 0.52, fz * 0.5], 0.24, 0.19, fels, 9));
    parts.push(ball(0.21, dunkel, sx * 0.38, 0.5, fz * 0.5));     // Kniefels
    parts.push(seg([sx * 0.38, 0.5, fz * 0.5], [sx * 0.4, 0.14, fz], 0.18, 0.15, fels, 9));
    parts.push(box(0.36, 0.16, 0.52, dunkel, sx * 0.4, 0.08, fz + 0.08)); // Fuß
    for (const toe of [-0.11, 0, 0.11]) {
      parts.push(cone(0.055, 0.18, hell, sx * 0.4 + toe, 0.07, fz + 0.4, Math.PI / 2));
    }
    parts.push(box(0.05, 0.4, 0.04, glut, sx * 0.38, 0.62, fz * 0.5 + 0.18, 0.1, 0, sx * 0.25));
  }
  if (variante === 'frostriese') {
    // Eisbart + Eiskrone (Ymir)
    for (let i = 0; i < 5; i++) {
      parts.push(cone(0.07, 0.55 - Math.abs(i - 2) * 0.07, 0xd8f2fc,
        -0.16 + i * 0.08, 1.72, 0.3, Math.PI - 0.12));
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      parts.push(cone(0.06, 0.4, 0xbfe4f6, Math.cos(a) * 0.24, 2.56, 0.08 + Math.sin(a) * 0.24,
        Math.sin(a) * 0.3, -Math.cos(a) * 0.3));
    }
  }
  if (variante === 'boss') {
    // Glutkrone (Pyroth)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      parts.push(cone(0.065, 0.42, 0xff7a2e, Math.cos(a) * 0.25, 2.58, 0.08 + Math.sin(a) * 0.25,
        Math.sin(a) * 0.3, -Math.cos(a) * 0.3));
    }
    parts.push(ball(0.09, kern, 0, 2.52, 0.08));
  }
  body.add(flatMesh(parts));
  // Überlange Arme als Pivots, über die Bein-Animation gegenläufig schwingend
  const legs: LegAnim[] = [];
  for (const sx of [-1, 1]) {
    const arm: THREE.BufferGeometry[] = [
      ball(0.24, fels, 0, 0, 0),
      seg([0, 0, 0], [sx * 0.14, -0.62, 0.04], 0.2, 0.16, fels, 9),
      ball(0.19, dunkel, sx * 0.14, -0.64, 0.04),                 // Ellbogenfels
      seg([sx * 0.14, -0.64, 0.04], [sx * 0.2, -1.24, 0.12], 0.17, 0.14, fels, 9),
      ball(0.27, dunkel, sx * 0.22, -1.42, 0.16, 1, 0.92, 1.05),  // Felsfaust
      box(0.05, 0.5, 0.045, glut, sx * 0.16, -0.92, 0.22, 0.1, 0, sx * 0.2), // Riss
    ];
    for (let f = -1; f <= 1; f++) {
      arm.push(ball(0.09, fels, sx * 0.22 + f * 0.13, -1.58, 0.3)); // Fingerfelsen
      arm.push(cone(0.04, 0.16, hell, sx * 0.22 + f * 0.13, -1.66, 0.42, Math.PI / 2 + 0.4));
    }
    addLeg(body, legs, sx * 0.68, 1.92, 0, arm, sx < 0 ? 0 : Math.PI, 0.34);
  }
  group.scale.setScalar(variante === 'boss' ? 1.4 : variante === 'frostriese' ? 1.5 : 1);
  return finishCreature(group, body, legs, { gaitRate: 0.5, bobAmp: 0.035 });
}

/** Bestie-Varianten: Glutbestie, Boss (größer, mehr Stacheln/Hörner). */
export type BestieVariante = 'glut' | 'boss';

/**
 * Glutbestie (v1.1.1 neu): vierbeiniges Höllentier – massige Brust,
 * gewölbter Rücken mit Glutstacheln, Mähne, gebogene Hörner, breiter
 * Schädel mit Fangzähnen, Glutrisse im Fell, langer Schwanz mit
 * Flammenspitze. ~1,4 m Schulterhöhe / ~2,6 m lang, Boss ~1,9 m.
 * 3 Meshes (Leib+Beine, Kopf-Pivot, Schwanz-Pivot).
 */
export function makeBestie(variante: BestieVariante = 'glut'): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const fell = 0x3a2c28, dunkel = 0x241a16, hell = 0x5c4438;
  const glut = 0xff7a2e, kern = 0xffd75e;
  const parts: THREE.BufferGeometry[] = [
    ball(0.52, fell, 0, 0.92, 0.28, 0.88, 0.92, 1.05),            // massige Brust
    ball(0.5, fell, 0, 0.98, -0.34, 0.84, 0.88, 1.25),            // Rumpf
    ball(0.46, fell, 0, 0.96, -0.78, 0.86, 0.9, 0.95),            // Hinterhand
    ball(0.44, dunkel, 0, 1.18, -0.16, 0.6, 0.5, 1.7),            // dunkler Rücken
    ball(0.4, hell, 0, 0.72, 0.3, 0.74, 0.8, 1.0),                // Brustunterseite
    seg([0, 1.0, 0.62], [0, 1.12, 0.92], 0.36, 0.28, fell, 9),    // Nacken
    ball(0.42, dunkel, 0, 1.08, 0.72, 0.98, 1.0, 0.9),            // Mähne
  ];
  // Glutstacheln + Mähnenzacken entlang des Rückens
  for (let i = 0; i < 9; i++) {
    const z = 0.62 - i * 0.19;
    const y = 1.52 - Math.abs(i - 2.5) * 0.055;
    parts.push(cone(0.065, 0.4 - Math.abs(i - 2.5) * 0.03, i % 2 ? glut : dunkel,
      Math.sin(i * 2.6) * 0.06, y, z, -0.6, Math.sin(i * 1.8) * 0.25));
  }
  for (const sx of [-1, 1]) {
    parts.push(cone(0.09, 0.34, dunkel, sx * 0.34, 0.92, 0.66, -2.7, -sx * 0.3));
    parts.push(cone(0.085, 0.3, dunkel, sx * 0.38, 1.08, 0.48, -2.7, -sx * 0.25));
    // Glutrisse auf Flanke + Schulter
    parts.push(box(0.04, 0.5, 0.06, glut, sx * 0.44, 1.02, -0.1, 0, 0, sx * 0.35));
    parts.push(box(0.04, 0.38, 0.06, kern, sx * 0.46, 0.92, 0.42, 0, 0, -sx * 0.3));
  }
  // Dicke Beine im Schritt mit Krallenpfoten, in den Leib gemergt
  for (const sx of [-1, 1]) {
    const vorn = sx < 0;
    const fz = vorn ? 0.62 : 0.34, hz = vorn ? -0.96 : -0.62;
    parts.push(ball(0.24, fell, sx * 0.34, 0.82, 0.44, 0.72, 1.2, 0.95)); // Schulter
    parts.push(seg([sx * 0.34, 0.86, 0.46], [sx * 0.34, 0.42, fz - 0.04], 0.14, 0.1, fell, 8));
    parts.push(seg([sx * 0.34, 0.42, fz - 0.04], [sx * 0.34, 0.1, fz], 0.095, 0.08, dunkel, 8));
    parts.push(box(0.2, 0.1, 0.34, dunkel, sx * 0.34, 0.05, fz + 0.08));
    parts.push(ball(0.3, fell, sx * 0.36, 0.86, -0.72, 0.7, 1.15, 1.1));  // Hinterschenkel
    parts.push(seg([sx * 0.36, 0.72, -0.78], [sx * 0.36, 0.36, hz - 0.06], 0.13, 0.09, fell, 8));
    parts.push(seg([sx * 0.36, 0.36, hz - 0.06], [sx * 0.36, 0.1, hz], 0.09, 0.075, dunkel, 8));
    parts.push(box(0.2, 0.1, 0.34, dunkel, sx * 0.36, 0.05, hz + 0.08));
    for (const toe of [-0.06, 0, 0.06]) {
      parts.push(cone(0.024, 0.14, 0xe8dfc8, sx * 0.34 + toe, 0.045, fz + 0.3, Math.PI / 2));
      parts.push(cone(0.024, 0.14, 0xe8dfc8, sx * 0.36 + toe, 0.045, hz + 0.3, Math.PI / 2));
    }
  }
  body.add(flatMesh(parts));
  // Breiter Schädel als Pivot: Hörner, Fangzähne, Glutaugen
  const headParts: THREE.BufferGeometry[] = [
    ball(0.36, fell, 0, 0.04, 0.06, 0.92, 0.9, 1.05),             // Schädel
    ball(0.24, dunkel, -0.24, -0.08, 0.02, 0.65, 1.0, 1.0),       // Wangen/Mähne
    ball(0.24, dunkel, 0.24, -0.08, 0.02, 0.65, 1.0, 1.0),
    seg([0, 0, 0.28], [0, -0.06, 0.62], 0.2, 0.13, hell, 9),      // breite Schnauze
    ball(0.09, 0x1a1210, 0, -0.02, 0.66, 1.15, 0.85, 0.85),       // Nase
    seg([0, -0.2, 0.16], [0, -0.22, 0.52], 0.14, 0.09, hell, 8),  // Unterkiefer
    box(0.2, 0.04, 0.34, 0x5c1a14, 0, -0.14, 0.44),               // Maul (rot)
    ball(0.055, glut, -0.17, 0.16, 0.3),                          // Glutaugen
    ball(0.055, glut, 0.17, 0.16, 0.3),
    ball(0.026, 0x1c0c04, -0.185, 0.16, 0.345),
    ball(0.026, 0x1c0c04, 0.185, 0.16, 0.345),
    box(0.18, 0.05, 0.08, dunkel, -0.17, 0.26, 0.27, -0.2, -0.35, 0.35), // Brauen
    box(0.18, 0.05, 0.08, dunkel, 0.17, 0.26, 0.27, -0.2, 0.35, -0.35),
    box(0.045, 0.34, 0.04, glut, 0, 0.3, 0.3, 0.25),              // Glutriss Stirn
    cone(0.09, 0.3, dunkel, -0.24, 0.34, -0.12, -0.4, 0.5),       // Ohren
    cone(0.09, 0.3, dunkel, 0.24, 0.34, -0.12, -0.4, -0.5),
  ];
  for (const sx of [-1, 1]) {
    // Gebogene Hörner nach hinten/oben
    headParts.push(seg([sx * 0.24, 0.3, -0.06], [sx * 0.44, 0.44, -0.3], 0.075, 0.055, 0xe2d8c2, 8));
    headParts.push(seg([sx * 0.44, 0.44, -0.3], [sx * 0.5, 0.68, -0.44], 0.055, 0.01, 0xf2ead2, 8));
    // Fangzähne oben (lang) + unten
    headParts.push(cone(0.04, 0.3, 0xf6efdc, sx * 0.13, -0.24, 0.56, Math.PI));
    headParts.push(cone(0.03, 0.18, 0xf6efdc, sx * 0.1, -0.16, 0.48));
    headParts.push(cone(0.026, 0.16, 0xf6efdc, sx * 0.05, -0.2, 0.6, Math.PI));
  }
  const head = addHead(body, 0, 1.14, 0.88, headParts);
  // Langer Schwanz mit Flammenspitze als Pivot
  const tail = addTail(body, 0, 1.08, -1.12, [
    seg([0, 0, 0], [0.06, -0.22, -0.44], 0.09, 0.065, dunkel, 8),
    seg([0.06, -0.22, -0.44], [0.16, -0.3, -0.86], 0.065, 0.045, dunkel, 8),
    cone(0.13, 0.44, glut, 0.2, -0.26, -1.06, -Math.PI / 2 - 0.25), // Flammenspitze
    cone(0.08, 0.3, kern, 0.2, -0.24, -1.12, -Math.PI / 2 - 0.25),
  ]);
  group.scale.setScalar(variante === 'boss' ? 1.35 : 1);
  return finishCreature(group, body, [], { gaitRate: 0.8, bobAmp: 0.055, head, tail });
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
