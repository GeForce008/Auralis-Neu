// Terrain des Editors: delegiert an die Spiel-Klasse (src/world/terrain.ts),
// damit Höhenformel, Weg-Glättung und Flussbett hier und im Spiel EXAKT
// gleich sind. Objekt-y ist ein Offset über heightAt(x,z).

import type * as THREE from 'three';
import type { GameMap } from '../world/mapformat';
import { Terrain } from '../world/terrain';

export class TerrainModel {
  readonly terrain: Terrain;
  constructor(map: GameMap) {
    this.terrain = new Terrain(map);
  }
  heightAt(x: number, z: number): number {
    return this.terrain.heightAt(x, z);
  }
}

export function buildTerrainMesh(model: TerrainModel, material: THREE.Material): THREE.Group {
  return model.terrain.buildMesh(material);
}
