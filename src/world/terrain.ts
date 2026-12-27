// Auralis Neu – Terrain: deterministisches Höhenfeld aus Seed (Value-Noise).
// heightAt(x,z) ist analytisch (dieselbe Funktion wie beim Mesh-Bau), damit
// Spieler/NPCs/Objekte exakt auf dem Boden stehen, ohne Raycasts.

import * as THREE from 'three';
import type { GameMap } from './mapformat';

function hash2(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number { return t * t * (3 - 2 * t); }

function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  const u = smooth(fx), v = smooth(fz);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class Terrain {
  readonly size: number;
  private seed: number;
  private heightScale: number;
  private flatten: { x: number; z: number; r: number }[];
  mesh: THREE.Mesh | null = null;

  constructor(map: GameMap) {
    this.size = map.size;
    this.seed = map.terrain.seed;
    this.heightScale = map.terrain.heightScale;
    this.flatten = map.terrain.flatten ?? [];
  }

  heightAt(x: number, z: number): number {
    if (this.heightScale === 0) return 0;
    // fBm: große Hügel + mittlere Wellen + feines Detail
    let h = 0, amp = 1, freq = 1 / 130, norm = 0;
    for (let oct = 0; oct < 4; oct++) {
      h += valueNoise(x * freq + oct * 17.3, z * freq - oct * 9.1, this.seed + oct * 101) * amp;
      norm += amp; amp *= 0.5; freq *= 2.15;
    }
    h = (h / norm - 0.5) * 2 * this.heightScale;
    // Flatten-Zonen (Stadtplätze) weich gegen 0 ziehen
    for (const f of this.flatten) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < f.r) {
        const t = smooth(Math.min(1, Math.max(0, (d - f.r * 0.55) / (f.r * 0.45))));
        h *= t;
      }
    }
    // Rand leicht anheben, damit die Welt nicht „abfällt“
    const edge = Math.max(Math.abs(x), Math.abs(z)) / (this.size / 2);
    if (edge > 0.82) h += (edge - 0.82) * this.heightScale * 1.6;
    return h;
  }

  buildMesh(material: THREE.Material): THREE.Mesh {
    const seg = this.size > 160 ? 128 : 64;
    const geo = new THREE.PlaneGeometry(this.size, this.size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const repeat = this.size / 3.6; // eine Texturkachel ≈ 3,6 m
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, this.heightAt(x, z));
      uv.setXY(i, uv.getX(i) * repeat, uv.getY(i) * repeat);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    this.mesh = mesh;
    return mesh;
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    this.mesh = null;
  }
}
