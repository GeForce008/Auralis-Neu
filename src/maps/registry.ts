// Auralis Neu – Welt-Registry (nur Metadaten, keine JSON-Imports).
// Ab v0.4.0: EINE große Oberwelt-Map „welt“ (1792 m) mit den Regionen
// Grauwacht, Eichenwald und Salzbucht – nahtlos begehbar, keine Einzel-Maps.
// Der Keller bleibt eigene Dungeon-Instanz (Ronnys Regel).
// Die Regionsdaten stehen auch in welt.json (regions), hier nur die Liste
// für Menüs, damit Spiel/Editor sie ohne JSON-Parse kennen.

export interface GebietInfo {
  /** Regions-ID (grauwacht/wald/hafen) oder Map-ID des Dungeons (keller). */
  id: string;
  name: string;
  art: 'stadt' | 'gebiet' | 'dungeon';
  beschreibung: string;
  /** Reisepunkt in der einen Welt (nur Regionen). */
  x?: number; z?: number; yaw?: number;
}

export const WELT_ID = 'welt';

export const GEBIETE: GebietInfo[] = [
  {
    id: 'grauwacht', name: 'Grauwacht', art: 'stadt', x: 0, z: 42, yaw: Math.PI,
    beschreibung: 'Befestigte Stadt mit Marktplatz, Kirche und Taverne. Südtor in den Eichenwald, Nordtor zur Salzbucht – alles zu Fuß in einer Welt.',
  },
  {
    id: 'wald', name: 'Eichenwald', art: 'gebiet', x: 0, z: 736, yaw: Math.PI,
    beschreibung: 'Dichter Wald mit Lichtung, Jägerlager und altem Steinkreis. Vorsicht vor den Wölfen.',
  },
  {
    id: 'hafen', name: 'Salzbucht', art: 'gebiet', x: -45, z: -536, yaw: Math.PI,
    beschreibung: 'Fischerhafen mit Stegen, Booten, Kran und Leuchtturm. Händler und Wache am Kai.',
  },
  {
    id: 'keller', name: 'Keller der Taverne', art: 'dungeon',
    beschreibung: 'Dunkler Lagerkeller unter der Taverne von Grauwacht. Ratten inklusive.',
  },
];

/** Echte Map-Dateien (src/maps/<id>.json): die eine Welt + Dungeon. */
export const MAP_IDS: string[] = [WELT_ID, 'keller'];

/** Alte Einzel-Map-IDs (v0.3.0) -> Offset in der einen Welt (Migration). */
export const LEGACY_OFFSETS: Record<string, { x: number; z: number }> = {
  grauwacht: { x: 0, z: 0 },
  wald: { x: 0, z: 560 },
  hafen: { x: 0, z: -560 },
};
