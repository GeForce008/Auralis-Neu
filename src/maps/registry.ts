// Auralis Neu – Welt-Registry (nur Metadaten, keine JSON-Imports).
// Ab v0.4.0: EINE große Oberwelt-Map „welt“ (1792 m) mit den Regionen
// Grauwacht, Eichenwald und Salzbucht – nahtlos begehbar, keine Einzel-Maps.
// Der Keller bleibt eigene Dungeon-Instanz (Ronnys Regel).
// Die Regionsdaten stehen auch in welt.json (regions), hier nur die Liste
// für Menüs, damit Spiel/Editor sie ohne JSON-Parse kennen.
// v1.0.0 Strang C: Handelsstadt Goldmarkt, Dörfer Seebrück/Steinfall/
// Fichtenhain (Regionen in der einen Welt, IDs nach NPC-Vertrag Strang D:
// handelsstadt/fischerdorf/bergdorf/holzfaellerdorf) plus acht Dungeons
// und die Vulkan-Unterwelt Aschenreich (Story-Region 'vulkan') als
// eigene Instanz-Maps.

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
    id: 'handelsstadt', name: 'Goldmarkt', art: 'stadt', x: 520, z: -38, yaw: Math.PI,
    beschreibung: 'Handelsstadt im Osten: großer Markt, Auktionshaus, Lagerhäuser und Händler für alles – von Seide bis zum Schwert.',
  },
  {
    id: 'fischerdorf', name: 'Seebrück', art: 'gebiet', x: 164, z: -625, yaw: Math.PI,
    beschreibung: 'Fischerdorf am Ostufer der Salzach: Stege, Boote, Netze und frischer Fisch.',
  },
  {
    id: 'bergdorf', name: 'Steinfall', art: 'gebiet', x: 560, z: 408, yaw: Math.PI,
    beschreibung: 'Bergdorf mit Schmiede und Erzhändler. Östlich liegt die Silbermine – Banditen inklusive.',
  },
  {
    id: 'holzfaellerdorf', name: 'Fichtenhain', art: 'gebiet', x: -430, z: 561, yaw: Math.PI,
    beschreibung: 'Holzfällerlager mit Sägewerk tief im Westwald.',
  },
  {
    id: 'keller', name: 'Keller der Taverne', art: 'dungeon',
    beschreibung: 'Dunkler Lagerkeller unter der Taverne von Grauwacht. Ratten inklusive.',
  },
  {
    id: 'eichengruft', name: 'Eichengruft', art: 'dungeon',
    beschreibung: 'Untote Gruft am Steinkreis im Eichenwald: Sarkophag-Kammern und Gruftwächter Morvain mit seinem Siegelring.',
  },
  {
    id: 'salzgrotte', name: 'Salzgrotte', art: 'dungeon',
    beschreibung: 'Salzkristall-Höhle unter der Salzbucht. Die Salzmutter hütet ihr Siegel.',
  },
  {
    id: 'spinnenhoehle', name: 'Spinnenhöhle', art: 'dungeon',
    beschreibung: 'Spiralgang voller Netze im Eichenwald. Arachna, Mutter der Brut, wartet am Ende.',
  },
  {
    id: 'mine', name: 'Silbermine der Banditen', art: 'dungeon',
    beschreibung: 'Erzstollen bei Erzweiler, besetzt von Banditen. Hauptmann Roderik hütet den Erzschlüssel.',
  },
  {
    id: 'tempel', name: 'Versunkener Tempel des Sethos', art: 'dungeon',
    beschreibung: 'Säulenhalle bei den Alten Ruinen. Skelett-Priester und Hohepriester Sethos mit seinem Stab.',
  },
  {
    id: 'kanalisation', name: 'Kanalisation von Grauwacht', art: 'dungeon',
    beschreibung: 'Giftkanäle unter der Stadt: Kanalratten, Seuchenratten und Rattenkönig Groll.',
  },
  {
    id: 'eishoehle', name: 'Eishöhle des Frostriesen', art: 'dungeon',
    beschreibung: 'Frostpfad im Nordosten: Eiswände, Frostwölfe, Eisgeister und Frostriese Ymir.',
  },
  {
    id: 'aschenreich', name: 'Aschenreich', art: 'dungeon',
    beschreibung: 'Vulkan-Unterwelt im Südosten (Story-Region vulkan): Lavaflüsse, Obsidian, Dorf Aschenwacht mit Questgeberinnen und Händler – im Norden das Tor in den Aschenkern.',
  },
  {
    id: 'aschenkern', name: 'Aschenkern', art: 'dungeon',
    beschreibung: 'Final-Dungeon im Vulkan, erreichbar durch das Tor im Norden des Aschenreichs. Aschenfürst Malachar und die Aschekrone.',
  },
];

/** Echte Map-Dateien (src/maps/<id>.json): die eine Welt + Dungeons. */
export const MAP_IDS: string[] = [
  WELT_ID, 'keller', 'eichengruft', 'spinnenhoehle', 'mine', 'tempel',
  'kanalisation', 'eishoehle', 'salzgrotte', 'aschenreich', 'aschenkern',
];

/** Alte Einzel-Map-IDs (v0.3.0) -> Offset in der einen Welt (Migration). */
export const LEGACY_OFFSETS: Record<string, { x: number; z: number }> = {
  grauwacht: { x: 0, z: 0 },
  wald: { x: 0, z: 560 },
  hafen: { x: 0, z: -560 },
};
