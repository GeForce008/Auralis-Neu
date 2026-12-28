// Auralis Neu – Terrain: deterministisches Höhenfeld aus Seed (Value-Noise).
// heightAt(x,z) ist analytisch (dieselbe Funktion wie beim Mesh-Bau), damit
// Spieler/NPCs/Objekte exakt auf dem Boden stehen, ohne Raycasts.
// Ab v0.4.0: Wege glätten das Terrain entlang ihrer Linie, Flüsse graben
// ein Bett (Wasserhöhe aus den Linien-Punkten), Vertex-Farben tönen
// Sand an der Salzbucht, dunkles Moos im Wald, Kies am Flussufer.
// Terraforming: Editor-Pinsel schreibt Höhen-Deltas in ein sparse Grid
// (map.terrain.deltas, siehe mapformat.ts). Das Delta wird in
// baseHeightAt addiert – also vor Weg-Glättung und Flussbett –, damit
// Spiel und Editor exakt dieselbe Höhe sehen (Kollision = heightAt).

import * as THREE from 'three';
import {
  HEIGHT_DELTA_CHUNK_CELLS, HEIGHT_DELTA_CHUNK_VERTS,
  type GameMap, type HeightDeltaChunk,
} from './mapformat';
import { lineBounds, nearestOnLine, smooth01 } from './landscape';
import { brueckenDeckY, brueckenSpec } from './bruecke';

/** Pinsel-Arten des Editor-Landschafts-Tabs. */
export type SculptMode = 'heben' | 'senken' | 'glaetten' | 'einebnen' | 'berg' | 'tal';

export interface SculptStamp {
  mode: SculptMode;
  x: number; z: number;
  /** Pinsel-Radius in Metern (weiche Kante bis zum Rand). */
  radius: number;
  /** 0..1. Heben/Senken: Meter je Stempel; Glätten/Einebnen: Annäherungs-Anteil. */
  strength: number;
  /** Nur 'einebnen': Zielhöhe in Welt-Metern. */
  targetHeight?: number;
}

export interface SculptBounds { minX: number; maxX: number; minZ: number; maxZ: number }

/** Grid-Abstand für neue Deltas: große Welt 4 m (= Mesh-Vertex-Abstand), kleine feiner. */
export function defaultDeltaCell(size: number): number {
  return size >= 900 ? 4 : size >= 200 ? 2 : 1;
}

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
  /** Begehbare Deck-Objekte (Brücke/Kai/Schiff/…), einmal gefiltert. */
  private deckObjekte: GameMap['objects'] | null = null;
  private seed: number;
  private heightScale: number;
  private flatten: { x: number; z: number; r: number; r2: number }[];
  /** Weg-/Fluss-Daten mit vorgerechneten Bounds + Einflussradius:
   *  heightAt läuft millionenfach beim Laden (Splat 512², Terrain-Mesh,
   *  Flora, Chunks), da darf pro Aufruf nichts neu abgeleitet werden. */
  private pathData: {
    points: NonNullable<GameMap['paths']>[number]['points'];
    minX: number; maxX: number; minZ: number; maxZ: number; influence: number;
  }[] = [];
  private riverData: {
    points: NonNullable<GameMap['rivers']>[number]['points'];
    minX: number; maxX: number; minZ: number; maxZ: number;
    halfW: number; influence: number; depth: number;
  }[] = [];
  /** Delta-Chunks per "cx,cz" – Referenzen auf map.terrain.deltas.chunks[].v,
   *  damit Pinsel-Schreibzugriffe direkt in den Map-Daten landen (Save/Undo). */
  private deltaChunks = new Map<string, HeightDeltaChunk>();
  mesh: THREE.Group | null = null;

  constructor(map: GameMap) {
    this.map = map;
    this.size = map.size;
    this.seed = map.terrain.seed;
    this.heightScale = map.terrain.heightScale;
    this.flatten = (map.terrain.flatten ?? []).map((f) => ({ ...f, r2: f.r * f.r }));
    for (const chunk of map.terrain.deltas?.chunks ?? []) {
      this.deltaChunks.set(`${chunk.cx},${chunk.cz}`, chunk);
    }
    for (const path of map.paths ?? []) {
      const b = lineBounds(path.points);
      this.pathData.push({ points: path.points, ...b, influence: path.width * 0.5 + 5 });
    }
    for (const river of map.rivers ?? []) {
      const b = lineBounds(river.points);
      const halfW = river.width / 2;
      this.riverData.push({
        points: river.points, ...b, halfW, influence: halfW + 10, depth: river.depth,
      });
    }
  }

  /** Grid-Abstand der Deltas (vorhandener Wert oder Vorgabe für neue). */
  get deltaCell(): number {
    return this.map.terrain.deltas?.cell ?? defaultDeltaCell(this.size);
  }

  /** Terraforming-Delta an einem Punkt (bilinear, 0 ohne Daten). */
  deltaAt(x: number, z: number): number {
    if (this.deltaChunks.size === 0) return 0;
    const cell = this.deltaCell;
    const half = this.size / 2;
    const gx = Math.min(Math.max((x + half) / cell, 0), this.size / cell - 1e-6);
    const gz = Math.min(Math.max((z + half) / cell, 0), this.size / cell - 1e-6);
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const cx = Math.floor(ix / HEIGHT_DELTA_CHUNK_CELLS);
    const cz = Math.floor(iz / HEIGHT_DELTA_CHUNK_CELLS);
    const chunk = this.deltaChunks.get(`${cx},${cz}`);
    const fx = gx - ix, fz = gz - iz;
    let a: number, b: number, c: number, d: number;
    if (chunk) {
      const lx = ix - cx * HEIGHT_DELTA_CHUNK_CELLS;
      const lz = iz - cz * HEIGHT_DELTA_CHUNK_CELLS;
      const v = chunk.v;
      const w = HEIGHT_DELTA_CHUNK_VERTS;
      a = v[lz * w + lx]; b = v[lz * w + lx + 1];
      c = v[(lz + 1) * w + lx]; d = v[(lz + 1) * w + lx + 1];
    } else {
      // Zelle ohne eigenen Chunk, aber Nachbar-Halo kann Rand-Vertices
      // tragen: eckenweise lesen, sonst gäbe es eine Klippe an der Grenze
      // des bemalten Gebiets statt weichem Auslaufen.
      a = this.deltaVertex(ix, iz); b = this.deltaVertex(ix + 1, iz);
      c = this.deltaVertex(ix, iz + 1); d = this.deltaVertex(ix + 1, iz + 1);
      if (a === 0 && b === 0 && c === 0 && d === 0) return 0;
    }
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  /** Delta-Vertex lesen (irgendeine Halo-Kopie, 0 ohne Chunk). */
  private deltaVertex(ix: number, iz: number): number {
    const cxs = [Math.floor(ix / HEIGHT_DELTA_CHUNK_CELLS),
      Math.floor((ix - 1) / HEIGHT_DELTA_CHUNK_CELLS)];
    const czs = [Math.floor(iz / HEIGHT_DELTA_CHUNK_CELLS),
      Math.floor((iz - 1) / HEIGHT_DELTA_CHUNK_CELLS)];
    for (const cx of cxs) {
      for (const cz of czs) {
        const chunk = this.deltaChunks.get(`${cx},${cz}`);
        if (!chunk) continue;
        const lx = ix - cx * HEIGHT_DELTA_CHUNK_CELLS;
        const lz = iz - cz * HEIGHT_DELTA_CHUNK_CELLS;
        if (lx < 0 || lz < 0 || lx >= HEIGHT_DELTA_CHUNK_VERTS || lz >= HEIGHT_DELTA_CHUNK_VERTS) continue;
        return chunk.v[lz * HEIGHT_DELTA_CHUNK_VERTS + lx];
      }
    }
    return 0;
  }

  /** Neuer Chunk übernimmt die geteilten Rand-Vertices seiner Nachbarn. */
  private seedChunkBorders(chunk: HeightDeltaChunk): void {
    const w = HEIGHT_DELTA_CHUNK_VERTS;
    const last = HEIGHT_DELTA_CHUNK_CELLS;
    const at = (cx: number, cz: number) => this.deltaChunks.get(`${cx},${cz}`);
    const diag: [number, number, number, number][] = [
      // [Nachbar-cx, Nachbar-cz, eigenes lx, eigenes lz] für die 4 Ecken
      [chunk.cx - 1, chunk.cz - 1, 0, 0], [chunk.cx + 1, chunk.cz - 1, last, 0],
      [chunk.cx - 1, chunk.cz + 1, 0, last], [chunk.cx + 1, chunk.cz + 1, last, last],
    ];
    for (const [ncx, ncz, lx, lz] of diag) {
      const n = at(ncx, ncz);
      if (n) chunk.v[lz * w + lx] = n.v[(last - lz) * w + (last - lx)];
    }
    const left = at(chunk.cx - 1, chunk.cz), right = at(chunk.cx + 1, chunk.cz);
    const top = at(chunk.cx, chunk.cz - 1), bottom = at(chunk.cx, chunk.cz + 1);
    for (let i = 0; i < w; i++) {
      if (left) chunk.v[i * w] = left.v[i * w + last];
      if (right) chunk.v[i * w + last] = right.v[i * w];
      if (top) chunk.v[i] = top.v[last * w + i];
      if (bottom) chunk.v[last * w + i] = bottom.v[i];
    }
  }

  /**
   * Delta-Vertex schreiben. Rand-Vertices stehen in bis zu 4 Chunks
   * (geteilter Halo) – alle Kopien werden gleich gehalten, fehlende
   * Chunks bei Bedarf angelegt. Berührte Chunks landen in `touched`.
   */
  private setDeltaVertex(ix: number, iz: number, value: number, touched: Set<string>): void {
    const maxVert = Math.round(this.size / this.deltaCell);
    if (ix < 0 || iz < 0 || ix > maxVert || iz > maxVert) return;
    const clamped = Math.max(-60, Math.min(60, Math.round(value * 1000) / 1000));
    const cxs = new Set([Math.floor(ix / HEIGHT_DELTA_CHUNK_CELLS),
      Math.floor((ix - 1) / HEIGHT_DELTA_CHUNK_CELLS)]);
    const czs = new Set([Math.floor(iz / HEIGHT_DELTA_CHUNK_CELLS),
      Math.floor((iz - 1) / HEIGHT_DELTA_CHUNK_CELLS)]);
    for (const cx of cxs) {
      for (const cz of czs) {
        if (cx < 0 || cz < 0) continue;
        const lx = ix - cx * HEIGHT_DELTA_CHUNK_CELLS;
        const lz = iz - cz * HEIGHT_DELTA_CHUNK_CELLS;
        if (lx < 0 || lz < 0 || lx >= HEIGHT_DELTA_CHUNK_VERTS || lz >= HEIGHT_DELTA_CHUNK_VERTS) continue;
        const key = `${cx},${cz}`;
        let chunk = this.deltaChunks.get(key);
        if (!chunk) {
          if (clamped === 0) continue;
          chunk = {
            cx, cz,
            v: new Array(HEIGHT_DELTA_CHUNK_VERTS * HEIGHT_DELTA_CHUNK_VERTS).fill(0),
          };
          this.seedChunkBorders(chunk);
          this.deltaChunks.set(key, chunk);
          this.map.terrain.deltas ??= { cell: this.deltaCell, chunks: [] };
          this.map.terrain.deltas.chunks.push(chunk);
        }
        chunk.v[lz * HEIGHT_DELTA_CHUNK_VERTS + lx] = clamped;
        touched.add(key);
      }
    }
  }

  /** Null-Chunks wieder aus den Map-Daten entfernen (JSON bleibt kompakt). */
  private pruneDeltaChunks(touched: Set<string>): void {
    const deltas = this.map.terrain.deltas;
    if (!deltas) return;
    for (const key of touched) {
      const chunk = this.deltaChunks.get(key);
      if (chunk && chunk.v.every((v) => Math.abs(v) < 0.0005)) {
        this.deltaChunks.delete(key);
        deltas.chunks = deltas.chunks.filter((c) => c !== chunk);
      }
    }
    if (deltas.chunks.length === 0) delete this.map.terrain.deltas;
  }

  /**
   * Ein Pinsel-Stempel: schreibt Deltas in die Map-Daten und gibt die
   * betroffene Region zurück (für regionales Mesh-Update + Objekte
   * nachführen). Änderungen werden erst aus dem Stand VOR dem Stempel
   * berechnet und dann angewendet (keine Richtungs-Verzerrung bei
   * Glätten/Einebnen). Falloff: Kosinus, weich an Mitte und Rand.
   */
  applySculpt(stamp: SculptStamp): SculptBounds {
    const cell = this.deltaCell;
    const half = this.size / 2;
    const radius = Math.max(cell, stamp.radius);
    const strength = Math.max(0, Math.min(1, stamp.strength));
    const maxVert = Math.round(this.size / cell);
    const ix0 = Math.max(0, Math.floor((stamp.x - radius + half) / cell));
    const ix1 = Math.min(maxVert, Math.ceil((stamp.x + radius + half) / cell));
    const iz0 = Math.max(0, Math.floor((stamp.z - radius + half) / cell));
    const iz1 = Math.min(maxVert, Math.ceil((stamp.z + radius + half) / cell));
    const changes: { ix: number; iz: number; delta: number }[] = [];
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const x = -half + ix * cell, z = -half + iz * cell;
        const dist = Math.hypot(x - stamp.x, z - stamp.z);
        if (dist >= radius) continue;
        let falloff = 0.5 + 0.5 * Math.cos(Math.PI * (dist / radius));
        let change = 0;
        switch (stamp.mode) {
          case 'heben': change = 1.6 * strength * falloff; break;
          case 'senken': change = -1.6 * strength * falloff; break;
          case 'berg':
            falloff = Math.pow(falloff, 0.6); // breiteres Plateau
            change = 5 * strength * falloff;
            break;
          case 'tal':
            falloff = Math.pow(falloff, 0.6);
            change = -5 * strength * falloff;
            break;
          case 'glaetten': {
            // Kernel mit dem Pinsel skalieren, sonst glättet ein großer
            // Pinsel einen breiten Berg praktisch gar nicht.
            const d = Math.max(cell * 1.5, radius * 0.38);
            const avg = (this.heightAt(x + d, z) + this.heightAt(x - d, z)
              + this.heightAt(x, z + d) + this.heightAt(x, z - d)) / 4;
            change = (avg - this.heightAt(x, z)) * 0.8 * strength * falloff;
            break;
          }
          case 'einebnen': {
            const target = stamp.targetHeight ?? this.heightAt(stamp.x, stamp.z);
            change = (target - this.heightAt(x, z)) * strength * falloff;
            break;
          }
        }
        if (Math.abs(change) > 0.0004) {
          changes.push({ ix, iz, delta: this.deltaVertex(ix, iz) + change });
        }
      }
    }
    const touched = new Set<string>();
    for (const c of changes) this.setDeltaVertex(c.ix, c.iz, c.delta, touched);
    this.pruneDeltaChunks(touched);
    return {
      minX: stamp.x - radius - cell, maxX: stamp.x + radius + cell,
      minZ: stamp.z - radius - cell, maxZ: stamp.z + radius + cell,
    };
  }

  /** Reine Noise-Höhe mit Flatten-Zonen, Randanhebung und Terraforming-Delta (ohne Weg/Fluss). */
  baseHeightAt(x: number, z: number): number {
    if (this.heightScale === 0) return this.deltaAt(x, z);
    let h = 0, amp = 1, freq = 1 / 130, norm = 0;
    for (let oct = 0; oct < 4; oct++) {
      h += valueNoise(x * freq + oct * 17.3, z * freq - oct * 9.1, this.seed + oct * 101) * amp;
      norm += amp; amp *= 0.5; freq *= 2.15;
    }
    h = (h / norm - 0.5) * 2 * this.heightScale;
    for (const f of this.flatten) {
      const dx = x - f.x, dz = z - f.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < f.r2) {
        const d = Math.sqrt(d2);
        const t = smooth(Math.min(1, Math.max(0, (d - f.r * 0.55) / (f.r * 0.45))));
        h *= t;
      }
    }
    const edge = Math.max(Math.abs(x), Math.abs(z)) / (this.size / 2);
    if (edge > 0.82) h += (edge - 0.82) * this.heightScale * 1.6;
    // Delta nach Flatten/Rand: Pinsel wirkt überall, auch auf Stadtplätzen.
    return h + this.deltaAt(x, z);
  }

  heightAt(x: number, z: number): number {
    let h = this.baseHeightAt(x, z);
    if (this.heightScale === 0) return h;
    for (const path of this.pathData) {
      const influence = path.influence;
      if (x < path.minX - influence || x > path.maxX + influence
        || z < path.minZ - influence || z > path.maxZ + influence) continue;
      const hit = nearestOnLine(path.points, x, z);
      if (hit.dist < influence) {
        const target = (this.baseHeightAt(hit.x, hit.z)
          + this.baseHeightAt(hit.x + 9, hit.z) + this.baseHeightAt(hit.x - 9, hit.z)
          + this.baseHeightAt(hit.x, hit.z + 9) + this.baseHeightAt(hit.x, hit.z - 9)) / 5;
        const t = smooth01(1 - hit.dist / influence);
        h = h + (target - h) * t * 0.92;
      }
    }
    for (const river of this.riverData) {
      const halfW = river.halfW;
      const influence = river.influence;
      if (x < river.minX - influence || x > river.maxX + influence
        || z < river.minZ - influence || z > river.maxZ + influence) continue;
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
    for (const river of this.riverData) {
      if (x < river.minX - 30 || x > river.maxX + 30
        || z < river.minZ - 30 || z > river.maxZ + 30) continue;
      const hit = nearestOnLine(river.points, x, z);
      if (hit.dist < best.dist) best = { dist: hit.dist, y: hit.y, width: river.halfW * 2 };
    }
    return best;
  }

  /**
   * Bodenhöhe inkl. begehbarer Decks: Brücke, Kai, Hafensteg, Gangway
   * (Rampe Kai→Schiff), Galeonen-Deck/Achterdeck/Backdeck und der
   * Laufsteg der Salzpfanne (v0.9.0). Deckhöhen = Katalog-Geometrie.
   */
  groundAt(x: number, z: number): number {
    let ground = this.heightAt(x, z);
    if (!this.deckObjekte) {
      const deckTypen = new Set(['bruecke', 'steinbruecke', 'kai', 'steg', 'gangway', 'galeone', 'salzpfanne']);
      this.deckObjekte = this.map.objects.filter((o) => deckTypen.has(o.type));
    }
    for (const o of this.deckObjekte) {
      const dx = x - o.x, dz = z - o.z;
      const reichweite = o.type === 'galeone' ? 17 : o.type === 'kai' ? 9
        : o.type === 'salzpfanne' ? 9 : 16;
      if (Math.abs(dx) > reichweite || Math.abs(dz) > reichweite) continue;
      const sin = Math.sin(-o.ry), cos = Math.cos(-o.ry);
      const lx = (dx * cos - dz * sin) / o.s;
      const lz = (dx * sin + dz * cos) / o.s;
      let deckLocal: number | null = null;
      let blend = 1;
      const bruecke = brueckenSpec(o.type);
      if (bruecke) {
        // v1.1.6: Holz- UND Steinbrücke, Profil exakt wie das Modell
        // (bruecke.ts), inkl. Ufer-Rampen; Blend nur am Rampenende,
        // damit der Übergang ans Ufer ohne Stufe/Sprung läuft.
        if (Math.abs(lx) <= bruecke.walkHalfX + 0.25 && Math.abs(lz) <= bruecke.rampHalfZ) {
          deckLocal = brueckenDeckY(bruecke, lz);
          blend = smooth01((bruecke.rampHalfZ - Math.abs(lz)) / 1.1);
          // Seitlich weich auslaufen statt harter Deck-Kante in der Luft
          const seitlich = smooth01((bruecke.walkHalfX + 0.25 - Math.abs(lx)) / 0.25);
          blend = Math.min(blend, Math.max(seitlich, Math.abs(lz) > bruecke.deckHalfZ ? 1 : 0));
        }
      } else if (o.type === 'kai') {
        if (Math.abs(lx) <= 3.65 && Math.abs(lz) <= 6.05) deckLocal = 0.98;
      } else if (o.type === 'steg') {
        if (Math.abs(lx) <= 1.28 && Math.abs(lz) <= 4.55) deckLocal = 1.3;
      } else if (o.type === 'gangway') {
        // Rampe: lz -6,5 = Kaihöhe 0,98 → lz +6,5 = Schiffsdeck 4,65
        if (Math.abs(lx) <= 0.88 && Math.abs(lz) <= 6.6) {
          const u = Math.min(1, Math.max(0, (lz + 6.5) / 13));
          deckLocal = 0.98 + u * 3.67;
        }
      } else if (o.type === 'galeone') {
        if (Math.abs(lx) <= 3.85 && lz >= -13 && lz <= 13.1) {
          deckLocal = 4.67;
          // Achterdeck (z < -8,4) und Backdeck (z > 9,3) über Treppen
          if (lz < -8.4) deckLocal = 6.53;
          else if (lz < -6.6 && Math.abs(Math.abs(lx) - 2.45) < 0.75) {
            deckLocal = 4.67 + smooth01((-6.6 - lz) / 1.8) * 1.86;
          } else if (lz > 9.3) deckLocal = 5.82;
          else if (lz > 8.3 && Math.abs(lx) < 0.7) {
            deckLocal = 4.67 + smooth01((lz - 8.3) / 1.0) * 1.15;
          }
        }
      } else if (o.type === 'salzpfanne') {
        if (Math.abs(lx) <= 6.7 && Math.abs(lz) <= 0.62) deckLocal = 0.72;
      } else {
        continue;
      }
      if (deckLocal !== null) {
        const deck = this.heightAt(o.x, o.z) + o.y + deckLocal * o.s;
        ground = Math.max(ground, ground + (deck - ground) * blend);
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
    const seg = this.size > 900 ? 96 : this.size > 160 ? 160 : 64;
    // Detail-Kachel 3,4 m; das eigentliche Blending macht der Splat-Shader
    // (src/world/ground.ts), Vertex-Farben nur noch feine Makro-Tönung.
    const repeat = this.size / 3.4;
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
        // Direkter Array-Zugriff statt getX/setY/setXY (150k Vertices
        // bei der großen Welt, Ladezeit zählt hier doppelt).
        const posArr = pos.array as Float32Array;
        const uvArr = uv.array as Float32Array;
        const half = this.size / 2;
        for (let i = 0; i < pos.count; i++) {
          const x = posArr[i * 3], z = posArr[i * 3 + 2];
          posArr[i * 3 + 1] = this.heightAt(x, z);
          uvArr[i * 2] = ((x + half) / this.size) * repeat;
          uvArr[i * 2 + 1] = ((z + half) / this.size) * repeat;
          const fleck = 0.95 + hash2(Math.floor(x / 23), Math.floor(z / 23), this.seed) * 0.1;
          colors[i * 3] = fleck;
          colors[i * 3 + 1] = fleck;
          colors[i * 3 + 2] = fleck;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, material);
        mesh.receiveShadow = true;
        mesh.name = `terrain-${tx}-${tz}`;
        // Kachel-Grenzen für regionales Update beim Terraforming merken.
        mesh.userData.tileBounds = {
          minX: cx - tileSize / 2, maxX: cx + tileSize / 2,
          minZ: cz - tileSize / 2, maxZ: cz + tileSize / 2,
        } satisfies SculptBounds;
        group.add(mesh);
      }
    }
    this.mesh = group;
    return group;
  }

  /**
   * Nur die von einem Pinsel-Stempel betroffenen Terrain-Kacheln
   * aktualisieren (Vertex-Höhen + Normalen), kein Voll-Rebuild und
   * keine neuen Draw Calls. Kacheln, deren Rand die Region berührt,
   * bekommen neue Normalen, damit die Naht nicht als Kante auffällt.
   */
  updateMeshRegion(bounds: SculptBounds): void {
    if (!this.mesh) return;
    const margin = this.deltaCell * 2;
    for (const child of this.mesh.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      const tile = child.userData.tileBounds as SculptBounds | undefined;
      if (tile && (tile.maxX < bounds.minX - margin || tile.minX > bounds.maxX + margin
        || tile.maxZ < bounds.minZ - margin || tile.minZ > bounds.maxZ + margin)) continue;
      const pos = child.geometry.attributes.position as THREE.BufferAttribute;
      let changed = false;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) continue;
        pos.setY(i, this.heightAt(x, z));
        changed = true;
      }
      // Normalen auch für reine Rand-Nachbarn neu (Naht), Höhen nur bei Treffern.
      child.geometry.computeVertexNormals();
      if (changed) {
        pos.needsUpdate = true;
        child.geometry.computeBoundingSphere();
      }
      const normal = child.geometry.attributes.normal as THREE.BufferAttribute;
      normal.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh?.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.mesh = null;
  }
}
