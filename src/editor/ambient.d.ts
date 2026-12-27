// Übergangs-Deklarationen, solange der Spiel-Strang seine Dateien noch baut.
// Sobald src/world/catalog.ts bzw. die Map-JSONs existieren, gewinnen deren
// echte Typen automatisch (geprüft) – diese Datei schadet dann nicht mehr.
// '*.json' ist nötig, weil tsconfig kein resolveJsonModule setzt; der Editor
// validiert importierte Maps ohnehin über validateMap() aus mapformat.ts.

declare module '*/world/catalog' {
  import type * as THREE from 'three';
  export const CATALOG: Record<string, {
    name: string;
    category: string;
    footprint: number;
    height: number;
    build: () => { geometry: THREE.BufferGeometry; materialKey: string }[];
  }>;
  export const TEXTURE_SETS: readonly string[];
}

declare module '*.json' {
  const value: unknown;
  export default value;
}
