// Terrain des Editors: exakt dieselbe Höhenformel wie src/world/terrain.ts
// im Spiel (Value-Noise-fBm aus Seed + Flatten-Zonen + Randanhebung), damit
// Objekte hier und im Spiel gleich hoch stehen. Objekt-y in der Map ist ein
// Offset über dieser Bodenhöhe (Spiel: heightAt(x,z) + obj.y).
// Ändert der Spiel-Strang seine Formel, muss diese Kopie mitziehen.

import * as THREE from 'three';
import type { GameMap } from '../world/mapformat';

function hash2(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295; // 0..1
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; // 0..1
}

/** Höhenfeld einer Map. Koordinaten: Map-Mitte = (0,0), Nord = -Z. */
export class TerrainModel {
  constructor(
    private readonly size: number,
    private readonly terrain: GameMap['terrain'],
  ) {}

  heightAt(x: number, z: number): number {
    const { seed, heightScale, flatten } = this.terrain;
    if (heightScale <= 0) return 0;
    // fBm wie im Spiel: große Hügel + mittlere Wellen + feines Detail.
    let h = 0;
    let amp = 1;
    let freq = 1 / 130;
    let norm = 0;
    for (let octave = 0; octave < 4; octave++) {
      h += valueNoise(x * freq + octave * 17.3, z * freq - octave * 9.1, seed + octave * 101) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.15;
    }
    h = (h / norm - 0.5) * 2 * heightScale;
    // Flatten-Zonen (Stadtplätze) weich gegen 0 ziehen.
    for (const zone of flatten ?? []) {
      const d = Math.hypot(x - zone.x, z - zone.z);
      if (d < zone.r) {
        const t = smooth(clamp01((d - zone.r * 0.55) / (zone.r * 0.45)));
        h *= t;
      }
    }
    // Rand leicht anheben, damit die Welt nicht „abfällt“.
    const edge = Math.max(Math.abs(x), Math.abs(z)) / (this.size / 2);
    if (edge > 0.82) h += (edge - 0.82) * heightScale * 1.6;
    return h;
  }
}

/** Terrain-Mesh mit Vertex-Farben (Hang/Höhe tönt die Boden-Textur). */
export function buildTerrainMesh(model: TerrainModel, size: number, material: THREE.Material): THREE.Mesh {
  const segments = Math.max(48, Math.min(192, Math.round(size / 2)));
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const low = new THREE.Color(0.72, 0.78, 0.66);
  const mid = new THREE.Color(1, 1, 1);
  const high = new THREE.Color(0.82, 0.8, 0.78);
  const steep = new THREE.Color(0.62, 0.58, 0.55);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = model.heightAt(x, z);
    pos.setY(i, h);
    const slope = Math.abs(model.heightAt(x + 2, z) - h) + Math.abs(model.heightAt(x, z + 2) - h);
    tmp.copy(h < 0.4 ? low : h > 5 ? high : mid);
    if (slope > 1.1) tmp.lerp(steep, Math.min(1, (slope - 1.1) / 2));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
