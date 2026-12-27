// Auralis Neu – Gebiete-Registry (nur Metadaten, keine JSON-Imports).
// Spiel und Editor teilen sich diese Liste; die Map-Daten selbst liegen in
// src/maps/<id>.json (Format v1, siehe MAP-FORMAT.md) und werden von den
// jeweiligen Ladewegen importiert. Neue Map = JSON-Datei + Eintrag hier.

export interface GebietInfo {
  /** Map-ID = Dateiname ohne .json, Ziel von Portal-Verweisen (toMap). */
  id: string;
  /** Deutscher Anzeigename. */
  name: string;
  art: 'stadt' | 'gebiet' | 'dungeon';
  /** Kurze deutsche Beschreibung für Gebiete-Menü/Editor. */
  beschreibung: string;
}

export const GEBIETE: GebietInfo[] = [
  {
    id: 'grauwacht',
    name: 'Grauwacht',
    art: 'stadt',
    beschreibung: 'Befestigte Stadt mit Marktplatz, Kirche und Taverne. Südtor in den Eichenwald, Nordtor zur Salzbucht.',
  },
  {
    id: 'wald',
    name: 'Eichenwald',
    art: 'gebiet',
    beschreibung: 'Dichter Wald mit Lichtung, Jägerlager und altem Steinkreis. Vorsicht vor den Wölfen.',
  },
  {
    id: 'hafen',
    name: 'Salzbucht',
    art: 'gebiet',
    beschreibung: 'Fischerhafen mit Stegen, Booten, Kran und Leuchtturm. Händler und Wache am Kai.',
  },
  {
    id: 'keller',
    name: 'Keller der Taverne',
    art: 'dungeon',
    beschreibung: 'Dunkler Lagerkeller unter der Taverne von Grauwacht. Ratten inklusive.',
  },
];

export const MAP_IDS: string[] = GEBIETE.map((g) => g.id);
