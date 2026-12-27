// Terrain des Editors: delegiert an die Spiel-Klasse (src/world/terrain.ts),
// damit Höhenformel, Weg-Glättung, Flussbett und Terraforming-Deltas hier
// und im Spiel EXAKT gleich sind. Objekt-y ist ein Offset über heightAt(x,z).

import type * as THREE from 'three';
import type { GameMap } from '../world/mapformat';
import { Terrain, type SculptBounds, type SculptStamp } from '../world/terrain';

export type { SculptBounds, SculptMode, SculptStamp } from '../world/terrain';

export class TerrainModel {
  readonly terrain: Terrain;
  constructor(map: GameMap) {
    this.terrain = new Terrain(map);
  }
  heightAt(x: number, z: number): number {
    return this.terrain.heightAt(x, z);
  }
  /** Ein Terraforming-Stempel in die Map-Daten; Rückgabe = betroffene Region. */
  applySculpt(stamp: SculptStamp): SculptBounds {
    return this.terrain.applySculpt(stamp);
  }
  /** Nur betroffene Terrain-Kacheln neu höhen (kein Voll-Rebuild). */
  updateMeshRegion(bounds: SculptBounds): void {
    this.terrain.updateMeshRegion(bounds);
  }
}

export function buildTerrainMesh(model: TerrainModel, material: THREE.Material): THREE.Group {
  return model.terrain.buildMesh(material);
}
