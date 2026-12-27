// Auralis Neu – Chunking: Welt in 96-m-Zellen, statische Objekte pro
// Zelle+Material zu EINER gemergten Geometrie (Vertex-Colors = Tint).
// Dadurch kostet die ganze Stadt nur wenige Dutzend Draw Calls statt
// hunderte Einzelobjekte. Zellen weiter als 320 m werden ausgeblendet.
// Objekt-y ist ein Offset über dem Terrain (0 = steht auf dem Boden).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildGeometry } from './catalog';
import type { GameMap } from './mapformat';
import type { Terrain } from './terrain';
import type { ResourceLoader } from './loader';

export const CELL_SIZE = 96;
export const VIEW_DISTANCE = 320;

interface Cell {
  key: string;
  center: THREE.Vector3;
  meshes: THREE.Mesh[];
  visible: boolean;
}

export class ChunkManager {
  group = new THREE.Group();
  private cells = new Map<string, Cell>();
  private loader: ResourceLoader;
  objectCount = 0;
  mergedMeshCount = 0;

  constructor(loader: ResourceLoader) {
    this.loader = loader;
    this.group.name = 'chunks';
  }

  build(map: GameMap, terrain: Terrain): void {
    this.dispose();
    // Sammeln: Zell-Key -> Material-Key -> transformierte Geometrie-Klone
    const buckets = new Map<string, Map<string, THREE.BufferGeometry[]>>();
    const centers = new Map<string, THREE.Vector3>();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();

    for (const obj of map.objects) {
      const cx = Math.floor((obj.x + map.size / 2) / CELL_SIZE);
      const cz = Math.floor((obj.z + map.size / 2) / CELL_SIZE);
      const key = `${cx},${cz}`;
      if (!buckets.has(key)) {
        buckets.set(key, new Map());
        centers.set(key, new THREE.Vector3(
          -map.size / 2 + (cx + 0.5) * CELL_SIZE, 0,
          -map.size / 2 + (cz + 0.5) * CELL_SIZE));
      }
      const y = terrain.heightAt(obj.x, obj.z) + obj.y;
      e.set(0, obj.ry, 0); q.setFromEuler(e);
      v.set(obj.x, y, obj.z); sc.setScalar(obj.s);
      m.compose(v, q, sc);
      const byMat = buckets.get(key)!;
      for (const part of buildGeometry(obj.type)) {
        const clone = part.geometry.clone().applyMatrix4(m);
        const arr = byMat.get(part.materialKey) ?? [];
        arr.push(clone);
        byMat.set(part.materialKey, arr);
      }
      this.objectCount++;
    }

    for (const [key, byMat] of buckets) {
      const cell: Cell = { key, center: centers.get(key)!, meshes: [], visible: true };
      for (const [matKey, geos] of byMat) {
        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (!merged) throw new Error(`Merge fehlgeschlagen: Zelle ${key}, Material ${matKey}`);
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, this.loader.material(matKey));
        mesh.castShadow = matKey !== 'emissive';
        mesh.receiveShadow = true;
        mesh.name = `chunk-${key}-${matKey}`;
        cell.meshes.push(mesh);
        this.group.add(mesh);
        this.mergedMeshCount++;
      }
      this.cells.set(key, cell);
    }
  }

  /** Sichtbarkeit nach Distanz (Zellmitte minus halbe Diagonale). */
  updateVisibility(playerPos: THREE.Vector3): void {
    const slack = CELL_SIZE * 0.72;
    for (const cell of this.cells.values()) {
      const d = Math.hypot(playerPos.x - cell.center.x, playerPos.z - cell.center.z);
      const vis = d - slack <= VIEW_DISTANCE;
      if (vis !== cell.visible) {
        cell.visible = vis;
        for (const mesh of cell.meshes) mesh.visible = vis;
      }
    }
  }

  stats(): { cells: number; activeCells: number; mergedMeshes: number; objects: number } {
    let active = 0;
    for (const c of this.cells.values()) if (c.visible) active++;
    return { cells: this.cells.size, activeCells: active, mergedMeshes: this.mergedMeshCount, objects: this.objectCount };
  }

  /** Alle gemergten Geometrien wirklich freigeben (Map-Wechsel). */
  dispose(): void {
    let n = 0;
    for (const cell of this.cells.values()) {
      for (const mesh of cell.meshes) {
        mesh.geometry.dispose();
        this.group.remove(mesh);
        n++;
      }
    }
    if (n > 0) this.loader.noteGeometryDisposed(n);
    this.cells.clear();
    this.objectCount = 0;
    this.mergedMeshCount = 0;
  }
}
