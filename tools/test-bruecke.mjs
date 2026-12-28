// Auralis Neu – Test Brücken v1.1.6 (ohne Browser).
// Prüft: Deckprofil (bruecke.ts), Begehbarkeit Holz+Stein inkl. Rampen
// (terrain.groundAt), Salzach-Brücke in der echten Welt-Map (durchgehend,
// keine Stufe), höhenbewusste Kollision (Geländer oben ja, unten durch;
// Pfeiler unten ja, auf dem Deck nein). Lauf: npm run test:bruecke

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'auralis-bruecke-test-'));
writeFileSync(join(dir, 'einstieg.ts'), `
export { HOLZBRUECKE, STEINBRUECKE, brueckenDeckY, brueckenSpec } from '${join(wurzel, 'src/world/bruecke.ts')}';
export { Terrain } from '${join(wurzel, 'src/world/terrain.ts')}';
export { CollisionWorld } from '${join(wurzel, 'src/world/collision.ts')}';
export { CATALOG, buildGeometry, collidersForType } from '${join(wurzel, 'src/world/catalog.ts')}';
export * as THREE from 'three';
`);
const ziel = join(dir, 'bundle.mjs');
execFileSync(join(wurzel, 'node_modules/.bin/esbuild'), [
  join(dir, 'einstieg.ts'), '--bundle', '--format=esm', `--outfile=${ziel}`,
  `--alias:three=${join(wurzel, 'node_modules/three/build/three.module.js')}`,
  // v1.2.0: catalog.ts importiert mergeVertices aus three/addons
  `--alias:three/addons=${join(wurzel, 'node_modules/three/examples/jsm')}`,
], { stdio: 'inherit' });
const {
  HOLZBRUECKE, STEINBRUECKE, brueckenDeckY, Terrain, CollisionWorld,
  CATALOG, buildGeometry, collidersForType, THREE,
} = await import(pathToFileURL(ziel).href);

let fehler = 0;
function pruefe(name, bedingung, extra = '') {
  console.log(`${bedingung ? 'OK  ' : 'FEHL'} ${name} ${extra}`);
  if (!bedingung) fehler++;
}
const nah = (a, b, tol = 0.06) => Math.abs(a - b) <= tol;

// --- Deckprofil ---
for (const [name, spec] of [['Holz', HOLZBRUECKE], ['Stein', STEINBRUECKE]]) {
  pruefe(`${name}: Krone in der Mitte`, nah(brueckenDeckY(spec, 0), spec.deckCrownY));
  pruefe(`${name}: Deckenden auf deckEndY`,
    nah(brueckenDeckY(spec, spec.deckHalfZ), spec.deckEndY)
    && nah(brueckenDeckY(spec, -spec.deckHalfZ), spec.deckEndY));
  pruefe(`${name}: Rampenenden fast auf dem Boden`,
    nah(brueckenDeckY(spec, spec.rampHalfZ), spec.rampEndY) && spec.rampEndY < 0.4);
  let maxSchritt = 0;
  for (let z = -spec.rampHalfZ; z < spec.rampHalfZ; z += 0.25)
    maxSchritt = Math.max(maxSchritt, Math.abs(brueckenDeckY(spec, z + 0.25) - brueckenDeckY(spec, z)));
  pruefe(`${name}: Profil ohne Stufe (max ${maxSchritt.toFixed(3)} m / 0,25 m)`, maxSchritt < 0.15);
}

// --- Katalog: Geometrie + Collider vorhanden, Maße plausibel ---
for (const type of ['bruecke', 'steinbruecke']) {
  const parts = buildGeometry(type);
  const box = new THREE.Box3();
  for (const part of parts) {
    part.geometry.computeBoundingBox();
    box.union(part.geometry.boundingBox);
  }
  const laenge = box.max.z - box.min.z;
  const breite = box.max.x - box.min.x;
  pruefe(`${type}: Modell ${laenge.toFixed(1)} m lang, ${breite.toFixed(1)} m breit, `
    + `Höhe ${box.max.y.toFixed(1)} m, ${parts.length} Teile`,
    laenge > 15 && breite > 4.4 && box.max.y > 3 && parts.length > 60);
  const colliders = collidersForType(type) ?? [];
  pruefe(`${type}: höhenbewusste Collider (${colliders.length})`,
    colliders.length >= 6 && colliders.every((c) => c.y0 !== undefined && c.y1 !== undefined));
  pruefe(`${type}: Katalog-Name sagt begehbar`, CATALOG[type].name.includes('begehbar'));
}

// --- Begehbarkeit auf flacher Test-Map (Holz + Stein, s=1) ---
function testMap(type) {
  return {
    version: 1, id: 'test', name: 'Test', size: 200,
    spawn: { x: 0, z: 30, yaw: 0 },
    terrain: { seed: 1, heightScale: 0, texture: 'grass' },
    objects: [{ id: 'b1', type, x: 0, y: 0, z: 0, ry: 0, s: 1 }],
    npcs: [], portals: [], paths: [], rivers: [],
  };
}
for (const [type, spec] of [['bruecke', HOLZBRUECKE], ['steinbruecke', STEINBRUECKE]]) {
  const terrain = new Terrain(testMap(type));
  const basis = terrain.heightAt(0, 0);
  pruefe(`${type}: Mitte = Krone`, nah(terrain.groundAt(0, 0), basis + spec.deckCrownY),
    `ground=${terrain.groundAt(0, 0).toFixed(2)} basis=${basis.toFixed(2)}`);
  pruefe(`${type}: Deckende = deckEndY`,
    nah(terrain.groundAt(0, spec.deckHalfZ - 0.3), basis + brueckenDeckY(spec, spec.deckHalfZ - 0.3), 0.1));
  let maxSchritt = 0;
  for (let z = -spec.rampHalfZ - 2; z < spec.rampHalfZ + 2; z += 0.5)
    maxSchritt = Math.max(maxSchritt, Math.abs(terrain.groundAt(0, z + 0.5) - terrain.groundAt(0, z)));
  pruefe(`${type}: Begehung Rampe→Deck→Rampe ohne Sprung (max ${maxSchritt.toFixed(2)} m / 0,5 m)`,
    maxSchritt < 0.42);
  pruefe(`${type}: neben der Brücke = Gelände`,
    nah(terrain.groundAt(spec.walkHalfX + 3, 0), terrain.heightAt(spec.walkHalfX + 3, 0), 0.01));
}

// --- Echte Salzach-Brücke (Waldweg) in welt.json ---
const welt = JSON.parse(readFileSync(join(wurzel, 'src/maps/welt.json'), 'utf8'));
const terrain = new Terrain(welt);
for (const id of ['bruecke-waldweg', 'bruecke-salzstrasse']) {
  const o = welt.objects.find((x) => x.id === id);
  pruefe(`${id}: in welt.json vorhanden`, !!o, o ? `s=${o.s} ry=${o.ry}` : '');
  if (!o) continue;
  const cos = Math.cos(o.ry), sin = Math.sin(o.ry);
  const punkt = (lz) => [o.x + lz * o.s * sin, o.z + lz * o.s * cos];
  let maxSchritt = 0, minDeck = Infinity, maxDeck = -Infinity;
  let vorher = null;
  for (let lz = -9.5; lz <= 9.5; lz += 0.5) {
    const [x, z] = punkt(lz);
    const g = terrain.groundAt(x, z);
    if (vorher !== null) maxSchritt = Math.max(maxSchritt, Math.abs(g - vorher));
    vorher = g;
    if (Math.abs(lz) <= HOLZBRUECKE.deckHalfZ) {
      minDeck = Math.min(minDeck, g); maxDeck = Math.max(maxDeck, g);
    }
  }
  const [mx, mz] = punkt(0);
  const wasser = terrain.waterAt(mx, mz);
  pruefe(`${id}: Begehung ohne Sprung (max ${maxSchritt.toFixed(2)} m / 0,5 m)`, maxSchritt < 0.55);
  pruefe(`${id}: Deck über der Salzach (Deck ${minDeck.toFixed(2)}..${maxDeck.toFixed(2)}, Wasser ${wasser.y.toFixed(2)})`,
    minDeck > wasser.y + 0.25);
}

// --- Höhenbewusste Kollision (Holzbrücke, flach) ---
{
  const map = testMap('bruecke');
  const t = new Terrain(map);
  const collision = new CollisionWorld(map, (x, z) => t.heightAt(x, z));
  const basis = t.heightAt(0, 0);
  const deckMitte = basis + HOLZBRUECKE.deckCrownY;
  // Auf dem Deck gegen das Geländer: wird nach innen geschoben
  const oben = new THREE.Vector3(1.45, deckMitte, 0);
  collision.resolve(oben, 0.45);
  pruefe('Geländer hält auf dem Deck', oben.x < 1.2, `x=${oben.x.toFixed(2)}`);
  // Unter der Brücke am Geländer vorbei: kein Schub
  const unten = new THREE.Vector3(1.62, basis, 0);
  collision.resolve(unten, 0.45);
  pruefe('Unter der Brücke keine unsichtbare Wand', nah(unten.x, 1.62, 0.01), `x=${unten.x.toFixed(2)}`);
  // Pfeiler unten blockiert, auf dem Deck darüber nicht
  const pfeilerUnten = new THREE.Vector3(1.25, basis, 2.4);
  collision.resolve(pfeilerUnten, 0.45);
  pruefe('Pfeiler blockiert unten', Math.hypot(pfeilerUnten.x - 1.25, pfeilerUnten.z - 2.4) > 0.2);
  const pfeilerOben = new THREE.Vector3(0.9, basis + brueckenDeckY(HOLZBRUECKE, 2.4), 2.4);
  const vorherX = pfeilerOben.x;
  collision.resolve(pfeilerOben, 0.45);
  pruefe('Auf dem Deck kein Pfeiler-Schub', nah(pfeilerOben.x, vorherX, 0.01), `x=${pfeilerOben.x.toFixed(2)}`);
}

console.log(fehler ? `${fehler} FEHLER` : 'ALLE BRÜCKEN-PRÜFUNGEN OK');
process.exit(fehler ? 1 : 0);
