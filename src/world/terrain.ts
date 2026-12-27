// Auralis Neu – Terrain: deterministisches Höhenfeld aus Seed (Value-Noise).
// heightAt(x,z) ist analytisch (dieselbe Funktion wie beim Mesh-Bau), damit
// Spieler/NPCs/Objekte exakt auf dem Boden stehen, ohne Raycasts.
// Ab v0.4.0: Wege glätten das Terrain entlang ihrer Linie, Flüsse graben
// ein Bett (Wasserhöhe aus den Linien-Punkten), Vertex-Farben tönen
// Sand an der Salzbucht, dunkles Moos im Wald, Kies am Flussufer.

import * as THREE from 'three';
import type { GameMap } from './mapformat';
import { lineBounds, nearestOnLine, smooth01 } from './landscape';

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
  private map: GameMap;
  private seed: number;
  private heightScale: number;
  private flatten: { x: number; z: number; r: number }[];
  mesh: THREE.Group | null = null;

  constructor(map: GameMap) {
    this.map = map;
    this.size = map.size;
    this.seed = map.terrain.seed;
    this.heightScale = map.terrain.heightScale;
    this.flatten = map.terrain.flatten ?? [];
  }

  /** Reine Noise-Höhe mit Flatten-Zonen und Randanhebung (ohne Weg/Fluss). */
  baseHeightAt(x: number, z: number): number {
    if (this.heightScale === 0) return 0;
    let h = 0, amp = 1, freq = 1 / 130, norm = 0;
    for (let oct = 0; oct < 4; oct++) {
      h += valueNoise(x * freq + oct * 17.3, z * freq - oct * 9.1, this.seed + oct * 101) * amp;
      norm += amp; amp *= 0.5; freq *= 2.15;
    }
    h = (h / norm - 0.5) * 2 * this.heightScale;
    for (const f of this.flatten) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < f.r) {
        const t = smooth(Math.min(1, Math.max(0, (d - f.r * 0.55) / (f.r * 0.45))));
        h *= t;
      }
    }
    const edge = Math.max(Math.abs(x), Math.abs(z)) / (this.size / 2);
    if (edge > 0.82) h += (edge - 0.82) * this.heightScale * 1.6;
    return h;
  }

  heightAt(x: number, z: number): number {
    let h = this.baseHeightAt(x, z);
    if (this.heightScale === 0) return h;
    for (const path of this.map.paths ?? []) {
      const influence = path.width * 0.5 + 5;
      const b = lineBounds(path.points);
      if (x < b.minX - influence || x > b.maxX + influence
        || z < b.minZ - influence || z > b.maxZ + influence) continue;
      const hit = nearestOnLine(path.points, x, z);
      if (hit.dist < influence) {
        const target = (this.baseHeightAt(hit.x, hit.z)
          + this.baseHeightAt(hit.x + 9, hit.z) + this.baseHeightAt(hit.x - 9, hit.z)
          + this.baseHeightAt(hit.x, hit.z + 9) + this.baseHeightAt(hit.x, hit.z - 9)) / 5;
        const t = smooth01(1 - hit.dist / influence);
        h = h + (target - h) * t * 0.92;
      }
    }
    for (const river of this.map.rivers ?? []) {
      const halfW = river.width / 2;
      const influence = halfW + 10;
      const b = lineBounds(river.points);
      if (x < b.minX - influence || x > b.maxX + influence
        || z < b.minZ - influence || z > b.maxZ + influence) continue;
      const hit = nearestOnLine(river.points, x, z);
      if (hit.dist < influence) {
        const bed = hit.y - river.depth;
        const bank = hit.y + 0.4;
        let target: number;
        if (hit.dist <= halfW) {
          const t = smooth01(hit.dist / halfW);
          target = bed + (bank - bed) * t * t;
        } else {
          const t = smooth01((hit.dist - halfW) / 10);
          target = bank + (h - bank) * t;
        }
        const blend = hit.dist <= halfW ? 1 : smooth01(1 - (hit.dist - halfW) / 10);
        h = h + (target - h) * blend;
      }
    }
    return h;
  }

  waterAt(x: number, z: number): { dist: number; y: number; width: number } {
    let best = { dist: Infinity, y: -Infinity, width: 0 };
    for (const river of this.map.rivers ?? []) {
      const b = lineBounds(river.points);
      if (x < b.minX - 30 || x > b.maxX + 30 || z < b.minZ - 30 || z > b.maxZ + 30) continue;
      const hit = nearestOnLine(river.points, x, z);
      if (hit.dist < best.dist) best = { dist: hit.dist, y: hit.y, width: river.width };
    }
    return best;
  }

  groundAt(x: number, z: number): number {
    let ground = this.heightAt(x, z);
    for (const o of this.map.objects) {
      if (o.type !== 'bruecke') continue;
      const dx = x - o.x, dz = z - o.z;
      if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue;
      const sin = Math.sin(-o.ry), cos = Math.cos(-o.ry);
      const lx = (dx * cos - dz * sin) / o.s;
      const lz = (dx * sin + dz * cos) / o.s;
      if (Math.abs(lx) <= 1.65 && Math.abs(lz) <= 5.6) {
        const deckLocal = 1.45 + Math.max(0, 1 - (lz / 5.2) ** 2) * 0.75;
        const deck = this.heightAt(o.x, o.z) + o.y + deckLocal * o.s;
        const endT = smooth01((5.6 - Math.abs(lz)) / 1.6);
        ground = Math.max(ground, ground + (deck - ground) * endT);
      }
    }
    return ground;
  }

  /**
   * Terrain als Kacheln (große Welt: 4×4), damit Frustum-Culling ferne
   * Teile gar nicht erst zeichnet. Ein Material, Vertex-Farben je Kachel.
   */
  buildMesh(material: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    group.name = 'terrain';
    const tiles = this.size > 900 ? 4 : 1;
    const tileSize = this.size / tiles;
    const seg = this.size > 900 ? 64 : this.size > 160 ? 160 : 64;
    const repeat = this.size / 2.4;
    const grass = new THREE.Color(1, 1, 1);
    const sand = new THREE.Color(1.25, 1.08, 0.72);
    const moss = new THREE.Color(0.62, 0.78, 0.52);
    const gravel = new THREE.Color(0.78, 0.74, 0.66);
    const rock = new THREE.Color(0.66, 0.64, 0.6);
    const tmp = new THREE.Color();
    const regions = this.map.regions ?? [];
    for (let tx = 0; tx < tiles; tx++) {
      for (let tz = 0; tz < tiles; tz++) {
        const cx = -this.size / 2 + (tx + 0.5) * tileSize;
        const cz = -this.size / 2 + (tz + 0.5) * tileSize;
        const geo = new THREE.PlaneGeometry(tileSize, tileSize, seg, seg);
        geo.rotateX(-Math.PI / 2);
        geo.translate(cx, 0, cz);
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const uv = geo.attributes.uv as THREE.BufferAttribute;
        const colors = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), z = pos.getZ(i);
          const h = this.heightAt(x, z);
          pos.setY(i, h);
          uv.setXY(i, ((x + this.size / 2) / this.size) * repeat,
            ((z + this.size / 2) / this.size) * repeat);
          tmp.copy(grass);
          for (const r of regions) {
            const d = Math.hypot(x - r.x, z - r.z);
            const t = smooth01(1 - d / r.r);
            if (r.id === 'hafen') tmp.lerp(sand, t * 0.85);
            else if (r.id === 'wald') tmp.lerp(moss, t * 0.55);
          }
          const water = this.waterAt(x, z);
          if (water.dist < water.width / 2 + 4.5) {
            tmp.lerp(gravel, smooth01(1 - Math.max(0, water.dist - water.width / 2) / 4.5) * 0.8);
          }
          const fleck = 0.92 + hash2(Math.floor(x / 17), Math.floor(z / 17), this.seed) * 0.16;
          colors[i * 3] = tmp.r * fleck;
          colors[i * 3 + 1] = tmp.g * fleck;
          colors[i * 3 + 2] = tmp.b * fleck;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        const nrm = geo.attributes.normal;
        for (let i = 0; i < pos.count; i++) {
          const steep = Math.max(0, Math.min(1, (0.86 - nrm.getY(i)) / 0.3));
          if (steep > 0) {
            colors[i * 3] += (rock.r - colors[i * 3]) * steep * 0.8;
            colors[i * 3 + 1] += (rock.g - colors[i * 3 + 1]) * steep * 0.8;
            colors[i * 3 + 2] += (rock.b - colors[i * 3 + 2]) * steep * 0.8;
          }
        }
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, material);
        mesh.receiveShadow = true;
        mesh.name = `terrain-${tx}-${tz}`;
        group.add(mesh);
      }
    }
    this.mesh = group;
    return group;
  }

  dispose(): void {
    this.mesh?.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.mesh = null;
  }
}
