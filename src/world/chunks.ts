// Auralis Neu – Chunking: Welt in 96-m-Zellen, statische Objekte pro
// Zelle+Material zu EINER gemergten Geometrie (Vertex-Colors = Tint).
// Dadurch kostet die ganze Stadt nur wenige Dutzend Draw Calls statt
// hunderte Einzelobjekte. Zellen weiter als 240 m werden ausgeblendet (Nebel deckt den Übergang).
// Objekt-y ist ein Offset über dem Terrain (0 = steht auf dem Boden).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildGeometry } from './catalog';
import { floraSpots, pathGeometry, pathMaterialKey, riverWaterGeometry } from './landscape';
import type { GameMap } from './mapformat';
import type { Terrain } from './terrain';
import type { ResourceLoader } from './loader';

export const CELL_SIZE = 192;
export const VIEW_DISTANCE = 205;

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
  floraCount = 0;
  private extraMeshes: THREE.Mesh[] = [];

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

    // Flora-Streuung (Gras/Büsche/Blumen/Farn/Schilf/Pilze) in dieselben
    // Zellen mergen – tausende Halme, aber keine Extra-Draw-Calls.
    const floraKinds: Record<string, string> = {
      gras: 'gras-bueschel', busch: 'busch', blumen: 'blumenwiese',
      farn: 'farn', schilf: 'schilf', pilze: 'pilze',
    };
    for (const spot of floraSpots(map, terrain)) {
      const cx = Math.floor((spot.x + map.size / 2) / CELL_SIZE);
      const cz = Math.floor((spot.z + map.size / 2) / CELL_SIZE);
      const key = `${cx},${cz}`;
      if (!buckets.has(key)) {
        buckets.set(key, new Map());
        centers.set(key, new THREE.Vector3(
          -map.size / 2 + (cx + 0.5) * CELL_SIZE, 0,
          -map.size / 2 + (cz + 0.5) * CELL_SIZE));
      }
      e.set(0, spot.ry, 0); q.setFromEuler(e);
      v.set(spot.x, spot.y - 0.04, spot.z); sc.setScalar(spot.scale);
      m.compose(v, q, sc);
      const byMat = buckets.get(key)!;
      for (const part of buildGeometry(floraKinds[spot.kind])) {
        const clone = part.geometry.clone().applyMatrix4(m);
        // Farbvariation pro Büschel über Vertex-Colors
        const colAttr = clone.attributes.color as THREE.BufferAttribute;
        for (let i = 0; i < colAttr.count; i++) {
          colAttr.setXYZ(i, colAttr.getX(i) * spot.tint,
            colAttr.getY(i) * spot.tint, colAttr.getZ(i) * spot.tint);
        }
        const arr = byMat.get(part.materialKey) ?? [];
        arr.push(clone);
        byMat.set(part.materialKey, arr);
      }
      this.floraCount++;
    }

    for (const [key, byMat] of buckets) {
      const cell: Cell = { key, center: centers.get(key)!, meshes: [], visible: true };
      for (const [matKey, geos] of byMat) {
        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (!merged) throw new Error(`Merge fehlgeschlagen: Zelle ${key}, Material ${matKey}`);
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, this.loader.material(matKey));
        mesh.castShadow = matKey !== 'emissive' && matKey !== 'flora';
        mesh.userData.schatten = mesh.castShadow;
        mesh.receiveShadow = true;
        mesh.name = `chunk-${key}-${matKey}`;
        cell.meshes.push(mesh);
        this.group.add(mesh);
        this.mergedMeshCount++;
      }
      this.cells.set(key, cell);
    }

    // Wege: Bänder auf dem Terrain (Pflaster/Dirt/Sand), je Weg 1 Mesh.
    for (const path of map.paths ?? []) {
      const mesh = new THREE.Mesh(
        pathGeometry(path, terrain), this.loader.pathMaterial(pathMaterialKey(path)));
      mesh.receiveShadow = true;
      mesh.name = `weg-${path.id}`;
      mesh.renderOrder = 1;
      this.group.add(mesh);
      this.extraMeshes.push(mesh);
      this.mergedMeshCount++;
    }
    // Flüsse: animierte Wasserfläche (Shader, Zeit via loader.timeUniform).
    for (const river of map.rivers ?? []) {
      const mesh = new THREE.Mesh(
        riverWaterGeometry(river, terrain), this.loader.material('wasser'));
      mesh.name = `fluss-${river.id}`;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.extraMeshes.push(mesh);
      this.mergedMeshCount++;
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
      // Schatten nur nah (Schattenkamera ±46 m): spart den halben
      // Schatten-Pass für ferne Zellen, Bild bleibt gleich.
      const schatten = vis && d - slack <= 95;
      for (const mesh of cell.meshes) {
        mesh.castShadow = schatten && mesh.userData.schatten === true;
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
    for (const mesh of this.extraMeshes) {
      mesh.geometry.dispose();
      this.group.remove(mesh);
      n++;
    }
    this.extraMeshes = [];
    if (n > 0) this.loader.noteGeometryDisposed(n);
    this.cells.clear();
    this.objectCount = 0;
    this.mergedMeshCount = 0;
    this.floraCount = 0;
  }
}
