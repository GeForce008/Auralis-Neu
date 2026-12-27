import type * as THREE from 'three';

/** Ein Geometrie-Teil eines Katalog-Typs (Vertrag mit dem Spiel-Strang). */
export interface CatalogPart {
  geometry: THREE.BufferGeometry;
  /** Textur-Set-Name, 'plain'/'emissive' (Vertex-Farben) oder 'farbe:#rrggbb' / 'emissive:#rrggbb' (Fallback). */
  materialKey: string;
}

export interface CatalogEntry {
  name: string;
  kategorie: string;
  radius: number;
  hoehe: number;
  buildGeometry: () => CatalogPart[];
}

export type Catalog = Record<string, CatalogEntry>;

/** TEXTURE_SETS aus catalog.ts: Liste von Set-Namen (defensiv als unknown). */
export type TextureSets = unknown;

export type EntityKind = 'object' | 'npc' | 'portal' | 'spawn';

export interface Selection {
  kind: EntityKind;
  id: string;
}

/** Rasterfang in Metern, 0 = aus. */
export type SnapMode = 1 | 0.25 | 0;

export interface EditorHooks {
  ready: boolean;
  mapId: () => string;
  objectCount: () => number;
  addObject: (type: string, x: number, z: number) => string;
  select: (id: string) => boolean;
  undo: () => boolean;
  saveJson: () => string;
}

declare global {
  interface Window {
    __editor?: EditorHooks;
  }
}
