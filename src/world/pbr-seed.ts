// Auralis Neu – PBR-Modell-Definitionen + Seed-Orte (rein, ohne Three.js).
// Getrennt von pbr-modelle.ts, damit der Editor die Seed-Migration
// (v1.7.1) nutzen kann, ohne GLTFLoader ins Editor-Bundle zu ziehen.
// Seed = die hartcodierten Orte aus v1.7.0; ab v1.7.1 sind PBR-Modelle
// echte Map-Objekte (pbr-fass/-kiste/-tisch/-felsen).

import type { GameMap, MapObject } from './mapformat';

export interface PbrPlatzierung { x: number; y?: number; z: number; ry?: number; s?: number }
export interface PbrModellDef {
  id: string;
  /** Katalog-/Map-Typ dieses Modells. */
  typ: string;
  datei: string;
  /** Zielhöhe in Metern (Modell wird darauf normiert). */
  hoehe: number;
  dreiecke: number;
  /** Distanz-Gating in Metern (Standard 170, Häuser/Bäume weiter sichtbar). */
  sichtweite?: number;
  /** Seed-Orte von v1.7.0 (Migration alter Maps, siehe Kopf). */
  platzierungen: PbrPlatzierung[];
}

export const PBR_MODELLE: PbrModellDef[] = [
  {
    // Blender-Fachwerkhaus (v1.10.0): eigenes Modell, 1024er PBR,
    // meshoptimizer; Orte = welt.json (Südtor Grauwacht, Seebrück, Fichtenhain).
    id: 'haus-blender', typ: 'pbr-haus-blender',
    datei: 'fachwerkhaus_blender.gltf',
    hoehe: 8.82, dreiecke: 3556, sichtweite: 340,
    platzierungen: [
      { x: 18, z: 88, ry: 3.14 }, { x: 150, z: -600, ry: 0.6 },
      { x: -405, z: 585, ry: -0.8 },
    ],
  },
  {
    id: 'fass', typ: 'pbr-fass', datei: 'barrel_03.gltf', hoehe: 0.95, dreiecke: 1473,
    platzierungen: [
      { x: 12.5, z: 4.5 }, { x: 13.3, z: 5.4, ry: 1.2 }, { x: 12.9, z: 3.6, ry: 2.4 },
      { x: 13.2, z: 26.5 }, { x: 14.1, z: 27.3, ry: 0.7 },
      { x: -57.5, z: -584 }, { x: -56.6, z: -585.2, ry: 1.9 }, { x: -58.4, z: -585.6, ry: 0.4 },
      { x: -62, z: -596, ry: 2.8 }, { x: 521, z: -52 }, { x: 522, z: -53.2, ry: 1.1 },
    ],
  },
  {
    id: 'kiste', typ: 'pbr-kiste', datei: 'wooden_crate_02.gltf', hoehe: 0.58, dreiecke: 5176,
    platzierungen: [
      { x: 11.2, z: 6.2, ry: 0.3 }, { x: 11.3, z: 6.1, ry: 0.9, s: 0.92 },
      { x: -55.8, z: -583.4, ry: -0.4 }, { x: -55.7, z: -583.3, ry: 0.2, s: 0.9 },
      { x: -60.5, z: -594.5, ry: 1.4 }, { x: 519.5, z: -50.5, ry: 0.6 },
      { x: 18.5, z: 25.2, ry: -0.8 },
    ],
  },
  {
    id: 'tisch', typ: 'pbr-tisch', datei: 'painted_wooden_table.gltf', hoehe: 0.82, dreiecke: 600,
    platzierungen: [
      { x: 20.5, z: 26.8, ry: 0.15 }, { x: -59.5, z: -589, ry: 1.57 },
      { x: 14.5, z: -8.5, ry: -0.2 },
    ],
  },
  {
    id: 'felsen', typ: 'pbr-felsen', datei: 'moon_rock_02.gltf', hoehe: 1.5, dreiecke: 6194,
    platzierungen: [
      { x: 10, z: 610, ry: 0.8 }, { x: -9, z: 642, ry: 2.2, s: 1.5 },
      { x: 62, z: 38, ry: 1.5, s: 1.2 }, { x: -70, z: -560, ry: 0.3, s: 1.8 },
      { x: 505, z: -38, ry: 2.9, s: 1.1 }, { x: -240, z: 180, ry: 1.0, s: 1.4 },
    ],
  },
  {
    id: 'bank', typ: 'pbr-bank', datei: 'painted_wooden_bench.gltf', hoehe: 0.85, dreiecke: 630,
    platzierungen: [
      { x: 8, z: 10, ry: 0.4 }, { x: -8, z: 12, ry: -0.5 }, { x: 16, z: -14, ry: 2.8 },
      { x: -54, z: -578, ry: 0.2 }, { x: 516, z: -46, ry: -1.2 },
    ],
  },
  {
    id: 'laterne', typ: 'pbr-laterne', datei: 'wooden_lantern_01.gltf', hoehe: 0.45, dreiecke: 8321,
    platzierungen: [
      { x: 20.2, y: 0.82, z: 26.6 }, { x: -59.2, y: 0.82, z: -589 }, { x: 12.8, z: 5.2 },
      { x: -57, z: -584.5 }, { x: 520.5, z: -51 },
    ],
  },
  {
    id: 'eimer', typ: 'pbr-eimer', datei: 'wooden_bucket_01.gltf', hoehe: 0.35, dreiecke: 5116,
    platzierungen: [
      { x: 13.8, z: 7 }, { x: -56.5, z: -587 }, { x: 18, z: 24.5 }, { x: 522.5, z: -54.5 },
    ],
  },
  {
    id: 'feuerstelle', typ: 'pbr-feuerstelle', datei: 'stone_fire_pit.gltf', hoehe: 0.55, dreiecke: 3887,
    platzierungen: [
      { x: 24, z: 34 }, { x: -20, z: 560 }, { x: 40, z: 600, ry: 1.1 }, { x: -240, z: 190 },
    ],
  },
  {
    id: 'farn', typ: 'pbr-farn', datei: 'fern_02.gltf', hoehe: 0.7, dreiecke: 6232,
    platzierungen: [
      { x: 6, z: 590 }, { x: -14, z: 620, ry: 1.3 }, { x: 30, z: 650, ry: 2.4 },
      { x: -40, z: 580, ry: 0.7 }, { x: 55, z: 40 }, { x: -65, z: -545, ry: 1.9 },
      { x: 15, z: 300, ry: 0.3 }, { x: -25, z: 350, ry: 2.9 },
    ],
  },
  // Strang 2: echte CC0-Häuser (KayKit, Kay Lousberg) + Bäume
  // (Poly Haven, Fotogrammetrie dezimiert). Orte = welt.json-Objekte.
  {
    id: 'haus-a', typ: 'pbr-haus-a', datei: 'building_home_a_red.gltf',
    hoehe: 5.6, dreiecke: 1011, sichtweite: 320,
    platzierungen: [
      { x: -436, z: 539, ry: 0.79 }, { x: 549, z: 397, ry: -2.4 },
    ],
  },
  {
    id: 'haus-b', typ: 'pbr-haus-b', datei: 'building_home_b_red.gltf',
    hoehe: 7.2, dreiecke: 1393, sichtweite: 320,
    platzierungen: [
      { x: 205, z: -638, ry: -1.22 }, { x: 555, z: -73, ry: 2.9 },
    ],
  },
  {
    id: 'haus-schmiede', typ: 'pbr-haus-schmiede',
    datei: 'building_blacksmith_red.gltf',
    hoehe: 6.2, dreiecke: 2410, sichtweite: 320,
    platzierungen: [{ x: -22, z: -573, ry: -1.06 }],
  },
  {
    id: 'baum-tanne', typ: 'pbr-baum-tanne', datei: 'fir_sapling.gltf',
    hoehe: 5.5, dreiecke: 12191, sichtweite: 220,
    platzierungen: [
      { x: -18, z: 584, ry: 0.6 }, { x: 24, z: 542, ry: 2.1 },
      { x: -460, z: 569, ry: 1.3, s: 1.15 }, { x: -442, z: 509, ry: 2.8, s: 0.9 },
    ],
  },
  {
    id: 'baum-kiefer', typ: 'pbr-baum-kiefer', datei: 'pine_sapling_small.gltf',
    hoehe: 6.0, dreiecke: 11319, sichtweite: 220,
    platzierungen: [
      { x: 18, z: 536, ry: 1.1 }, { x: -406, z: 515, ry: 2.6, s: 1.1 },
      { x: 561, z: 373, ry: 0.4 },
    ],
  },
  {
    id: 'baum-laub', typ: 'pbr-baum-laub', datei: 'island_tree_02.gltf',
    hoehe: 6.5, dreiecke: 14281, sichtweite: 220,
    platzierungen: [
      { x: 163, z: -662, ry: 0.9 }, { x: -20, z: 40, ry: 2.4 },
      { x: 567, z: -79, ry: 1.7, s: 1.1 },
    ],
  },
];

const PBR_TYPEN = new Set(PBR_MODELLE.map((d) => d.typ));

/** Map von vor v1.7.1 ohne PBR-Objekte? Dann Seed zeigen/übernehmen. */
export function brauchtPbrSeed(map: GameMap): boolean {
  return map.id === 'welt' && !map.pbrSeedMigriert
    && !map.objects.some((o) => PBR_TYPEN.has(o.type));
}

/** Seed-Orte als echte Map-Objekte (stabile IDs, Editor-Migration). */
export function pbrSeedObjekte(): MapObject[] {
  const objekte: MapObject[] = [];
  for (const def of PBR_MODELLE) {
    def.platzierungen.forEach((p, i) => {
      objekte.push({
        id: `${def.typ}-seed-${i + 1}`, type: def.typ,
        x: p.x, y: p.y ?? 0, z: p.z, ry: p.ry ?? 0, s: p.s ?? 1,
      });
    });
  }
  return objekte;
}

/** Platzierungen je Modell-ID aus einer Map (inkl. Seed-Fallback). */
export function pbrPlatzierungenAusMap(
  map: GameMap,
): Map<string, PbrPlatzierung[]> {
  const jeModell = new Map<string, PbrPlatzierung[]>();
  const quelle = brauchtPbrSeed(map) ? pbrSeedObjekte() : map.objects;
  for (const o of quelle) {
    const def = PBR_MODELLE.find((d) => d.typ === o.type);
    if (!def) continue;
    const liste = jeModell.get(def.id) ?? [];
    liste.push({ x: o.x, y: o.y, z: o.z, ry: o.ry, s: o.s });
    jeModell.set(def.id, liste);
  }
  return jeModell;
}