// Auralis Neu – Figuren aus Primitiven: Spieler/NPCs mit Umhang, prozeduraler
// Laufanimation (Beine/Arme schwingen), Namensschild + HP-Balken als Sprites.
// Draw-Call-sparsam: Rumpf/Kopf/Umhang sind EIN gemergtes Mesh, nur Glieder
// sind einzeln (für die Animation). Front der Figur ist lokal +Z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const plainMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: true });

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

function mergedMesh(parts: THREE.BufferGeometry[]): THREE.Mesh {
  const geo = mergeGeometries(parts, false);
  if (!geo) throw new Error('Figuren-Geometrie konnte nicht gemergt werden');
  for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(geo, plainMat);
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

export interface FigureStyle {
  skin: number; shirt: number; pants: number; cloak: number;
  hair: number; scale?: number; weapon?: boolean; hood?: boolean;
}

export function makeFigure(style: FigureStyle): Figure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // Rumpf: Torso (Kapsel-artig aus Zylinder+Kugel), Gürtel, Kopf, Haar/Haube, Umhang
  const torsoParts = [
    cyl(0.26, 0.34, 0.78, style.shirt, 0, 1.18, 0),
    sph(0.27, style.shirt, 0, 1.55, 0, 1.15, 0.62, 0.95),          // Schultern
    cyl(0.35, 0.36, 0.16, 0x4a3826, 0, 0.86, 0),                   // Gürtel
    box(0.16, 0.12, 0.06, 0xc9a227, 0, 0.86, 0.35),                // Schnalle
    sph(0.235, style.skin, 0, 1.86, 0),                            // Kopf
    sph(0.05, style.skin, 0, 1.83, 0.23),                          // Nase
    box(0.72, 1.15, 0.09, style.cloak, 0, 1.05, -0.34, 0.13),      // Umhang
    box(0.6, 0.18, 0.3, style.cloak, 0, 1.62, -0.16, 0.2),         // Kragen
  ];
  if (style.hood) {
    torsoParts.push(sph(0.28, style.cloak, 0, 1.92, -0.05, 1, 1.05, 1));
    torsoParts.push(cone(0.2, 0.4, style.cloak, 0, 2.12, -0.16, -0.5));
  } else {
    torsoParts.push(sph(0.245, style.hair, 0, 1.93, -0.045, 1, 0.88, 1)); // Haar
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
  // Arme (Pivot an der Schulter)
  const armL = limb(-0.4, 1.5, [
    cyl(0.09, 0.075, 0.62, style.shirt, 0, -0.3, 0),
    sph(0.085, style.skin, 0, -0.66, 0),
  ]);
  const armR = limb(0.4, 1.5, [
    cyl(0.09, 0.075, 0.62, style.shirt, 0, -0.3, 0),
    sph(0.085, style.skin, 0, -0.66, 0),
  ]);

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
  group.scale.setScalar(s);
  return { group, legL, legR, armL, armR, body, weapon, phase: Math.random() * Math.PI * 2 };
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

export function makeWolf(): Creature {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(mergedMesh([
    sph(0.5, 0x4c4f55, 0, 0.72, -0.1, 0.82, 0.85, 1.45),           // Leib
    sph(0.3, 0x565a61, 0, 0.95, 0.72),                             // Kopf
    cone(0.17, 0.5, 0x43464c, 0, 0.86, 1.08, Math.PI / 2 + 0.15), // Schnauze
    cone(0.1, 0.3, 0x43464c, -0.16, 1.28, 0.62),                   // Ohren
    cone(0.1, 0.3, 0x43464c, 0.16, 1.28, 0.62),
    sph(0.04, 0xd64541, -0.13, 1.0, 0.95),                         // Augen
    sph(0.04, 0xd64541, 0.13, 1.0, 0.95),
    cyl(0.07, 0.03, 0.85, 0x43464c, 0, 0.72, -0.95, Math.PI / 2 - 0.5), // Rute
    cyl(0.075, 0.06, 0.62, 0x43464c, -0.26, 0.31, 0.45),
    cyl(0.075, 0.06, 0.62, 0x43464c, 0.26, 0.31, 0.45),
    cyl(0.075, 0.06, 0.62, 0x43464c, -0.26, 0.31, -0.55),
    cyl(0.075, 0.06, 0.62, 0x43464c, 0.26, 0.31, -0.55),
  ]));
  return { group, body, phase: Math.random() * 6 };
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
  if (speed > 0.1) c.phase += dt * (6 + speed * 2);
  c.body.position.y = speed > 0.1 ? Math.abs(Math.sin(c.phase)) * 0.06 : 0;
  c.body.rotation.x = speed > 0.1 ? Math.sin(c.phase) * 0.05 : 0;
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
    if (o instanceof THREE.Mesh) o.geometry.dispose();
    if (o instanceof THREE.Sprite) {
      const m = o.material as THREE.SpriteMaterial;
      m.map?.dispose(); m.dispose();
    }
  });
}
