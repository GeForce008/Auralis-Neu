// Auralis Neu – Stadt-Dienste auffindbar machen (Strand B UI/Erklären).
//
// Eine Quelle für alle UI-Wege zu Lager, Schmiede, Schneiderei & Co.:
// große Karte (M), Minimap-Punkte, HUD-Schilder am Bildschirmrand und
// die Hilfe („Stadt & Dienste“). Koordinaten sind echt: Schmieden und
// Lagerhäuser stehen so in src/maps/welt.json, NPCs in src/game/story.ts.
// Kein Teleport-Versprechen: „Weg zeigen“ setzt nur Navi/Kompass-Marke,
// gelaufen wird zu Fuß (oder per Reisepunkt der Karte in die Stadt).
//
// Hooks für main.ts (optional, alles geht auch ohne):
//  - hud.dienstWegZeigen(ort) / hud.setDienstCallbacks({ onWegZeigen })
//  - In der Welt fehlen noch 3D-Schilder an diesen Punkten (Welt-Strang);
//    die UI-Schilder hier zeigen Richtung + Entfernung, sobald der
//    Spieler in der Nähe ist (hud.setKartenSpieler meldet laufend).

export type DienstArt =
  | 'schmiede' | 'lager' | 'schneiderei' | 'haendler'
  | 'spiegeltisch' | 'bauplatz';

export interface DienstOrt {
  id: string;
  art: DienstArt;
  /** Anzeigename, z. B. „Schmiede – Bram“. */
  name: string;
  stadt: string;
  x: number;
  z: number;
  icon: string;
  /** Karten-/Schildfarbe. */
  farbe: string;
  /** Was man dort tut – ein Satz, einfache Sprache. */
  beschreibung: string;
  /** Weg in Worten ab Stadtmitte/Marktplatz. */
  weg: string;
  /** Taste/Aktion vor Ort, falls es eine gibt. */
  taste?: string;
}

export const DIENST_LABEL: Record<DienstArt, string> = {
  schmiede: 'Schmiede',
  lager: 'Stadtlager',
  schneiderei: 'Schneiderei',
  haendler: 'Händler',
  spiegeltisch: 'Spiegeltisch',
  bauplatz: 'Dein Bauplatz',
};

export const DIENSTE: DienstOrt[] = [
  // ---- Grauwacht (Startstadt) ----
  {
    id: 'grauwacht-schmiede', art: 'schmiede', name: 'Schmiede – Bram',
    stadt: 'Grauwacht', x: 27, z: 13, icon: '⚒', farbe: '#ff9a4d',
    beschreibung: 'Waffe verbessern, verzaubern und anpassen geht NUR hier beim Schmied.',
    weg: 'Vom Marktplatz nach Osten, am Brunnen vorbei – die Schmiede mit dem rauchenden Schornstein.',
    taste: 'E bei Bram',
  },
  {
    id: 'grauwacht-lager', art: 'lager', name: 'Stadtlager Grauwacht',
    stadt: 'Grauwacht', x: 0, z: 0, icon: '📦', farbe: '#d9b45c',
    beschreibung: 'Material sicher einlagern. Das Stadtlager gilt in ganz Grauwacht, ist aber von anderen Städten getrennt.',
    weg: 'Mitten in Grauwacht am Marktplatz – einlagern und entnehmen geht überall in der Stadt.',
    taste: 'G einlagern · H entnehmen',
  },
  {
    id: 'grauwacht-schneiderei', art: 'schneiderei', name: 'Schneiderei – Stoffstand am Markt',
    stadt: 'Grauwacht', x: -9, z: 7, icon: '🧵', farbe: '#c98fd9',
    beschreibung: 'Stoffe, Wolle und Leder für Kleidung. Hier lernst du den Beruf Schneidern kennen.',
    weg: 'Am Marktplatz, Südwest-Ecke bei den Stoffballen.',
    taste: 'E am Stand',
  },
  {
    id: 'grauwacht-haendler', art: 'haendler', name: 'Händler Tammo',
    stadt: 'Grauwacht', x: 9, z: -5, icon: '🪙', farbe: '#ffe9b0',
    beschreibung: 'Kaufen und verkaufen: Tränke, Brot und Ausrüstung.',
    weg: 'Direkt am Marktplatz, Ostseite.',
    taste: 'E bei Tammo',
  },
  {
    id: 'grauwacht-spiegeltisch', art: 'spiegeltisch', name: 'Spiegeltisch in Marlas Taverne',
    stadt: 'Grauwacht', x: 16.5, z: 30.5, icon: '🪞', farbe: '#9fd4e8',
    beschreibung: 'Aussehen ändern: Frisur, Bart, Kleidung und Farben – mit Kamera von vorne.',
    weg: 'Südlich vom Marktplatz in der Taverne von Wirtin Marla.',
    taste: 'E am Spiegeltisch',
  },
  {
    id: 'bauplatz', art: 'bauplatz', name: 'Dein Bauplatz (Basis)',
    stadt: 'Östlich von Grauwacht', x: 86, z: 86, icon: '🏠', farbe: '#a8d68a',
    beschreibung: 'Dein Grundstück: Haus bauen mit B. Material kommt aus Inventar und Hauslager.',
    weg: 'Durchs Südtor raus und nach Osten – die markierte Fläche ist deine.',
    taste: 'B = Bau-Modus',
  },
  // ---- Salzbucht ----
  {
    id: 'salzbucht-schmiede', art: 'schmiede', name: 'Schmiede Salzbucht',
    stadt: 'Salzbucht', x: 24, z: -568, icon: '⚒', farbe: '#ff9a4d',
    beschreibung: 'Waffe verbessern und verzaubern wie bei Bram.',
    weg: 'Östlich vom Kai, hinter den Lagerhäusern.',
    taste: 'E beim Schmied',
  },
  {
    id: 'salzbucht-lager', art: 'lager', name: 'Stadtlager Salzbucht',
    stadt: 'Salzbucht', x: 56, z: -560, icon: '📦', farbe: '#d9b45c',
    beschreibung: 'Eigenes Lager der Salzbucht – getrennt von Grauwacht.',
    weg: 'Am großen Lagerhaus östlich vom Hafenbecken.',
    taste: 'G einlagern · H entnehmen',
  },
  {
    id: 'salzbucht-schneiderei', art: 'schneiderei', name: 'Schneiderei – Händlerin Sigrun',
    stadt: 'Salzbucht', x: -51, z: -549, icon: '🧵', farbe: '#c98fd9',
    beschreibung: 'Segeltuch, Wolle und Kleidung für Seefahrer.',
    weg: 'Westlich am Kai bei Sigruns Stand.',
    taste: 'E bei Sigrun',
  },
  // ---- Goldmarkt ----
  {
    id: 'goldmarkt-schmiede', art: 'schmiede', name: 'Schmiede – Odette',
    stadt: 'Goldmarkt', x: 564, z: -34, icon: '⚒', farbe: '#ff9a4d',
    beschreibung: 'Schmiedemeisterin Odette: Waffen verbessern, verzaubern, anpassen.',
    weg: 'Östlich vom großen Markt.',
    taste: 'E bei Odette',
  },
  {
    id: 'goldmarkt-lager', art: 'lager', name: 'Stadtlager Goldmarkt',
    stadt: 'Goldmarkt', x: 462, z: -42, icon: '📦', farbe: '#d9b45c',
    beschreibung: 'Eigenes Lager von Goldmarkt – getrennt von den anderen Städten.',
    weg: 'Am Westtor bei den Lagerhäusern.',
    taste: 'G einlagern · H entnehmen',
  },
  {
    id: 'goldmarkt-schneiderei', art: 'schneiderei', name: 'Schneiderei – Stoffstände',
    stadt: 'Goldmarkt', x: 514, z: -44, icon: '🧵', farbe: '#c98fd9',
    beschreibung: 'Die größten Stoffstände von Auralis: Wolle, Leinen, Seide.',
    weg: 'Mitten auf dem großen Markt, bei den bunten Stoffballen.',
    taste: 'E am Stand',
  },
  // ---- Steinfall ----
  {
    id: 'steinfall-schmiede', art: 'schmiede', name: 'Schmiede Steinfall',
    stadt: 'Steinfall', x: 594, z: 388, icon: '⚒', farbe: '#ff9a4d',
    beschreibung: 'Bergdorf-Schmiede für Erz und Waffen.',
    weg: 'Östlich im Dorf, Richtung Silbermine.',
    taste: 'E beim Schmied',
  },
  {
    id: 'steinfall-lager', art: 'lager', name: 'Dorflager Steinfall',
    stadt: 'Steinfall', x: 522, z: 366, icon: '📦', farbe: '#d9b45c',
    beschreibung: 'Gemeinsames Dorflager der Dörfer (Seebrück, Steinfall, Fichtenhain).',
    weg: 'Am Lagerhaus westlich im Dorf.',
    taste: 'G einlagern · H entnehmen',
  },
];

export function dienstOrt(id: string): DienstOrt | undefined {
  return DIENSTE.find((d) => d.id === id);
}

export function entfernung(x: number, z: number, ort: DienstOrt): number {
  return Math.hypot(ort.x - x, ort.z - z);
}

/** Peilung in Grad: 0 = Nord (-Z), 90 = Ost (+X) – wie der Kompass. */
export function peilungGrad(vonX: number, vonZ: number, ort: DienstOrt): number {
  const grad = (Math.atan2(ort.x - vonX, -(ort.z - vonZ)) * 180) / Math.PI;
  return ((grad % 360) + 360) % 360;
}

const RICHTUNGEN = ['Norden', 'Nordosten', 'Osten', 'Südosten',
  'Süden', 'Südwesten', 'Westen', 'Nordwesten'] as const;

export function himmelsrichtung(grad: number): string {
  const i = Math.round((((grad % 360) + 360) % 360) / 45) % 8;
  return RICHTUNGEN[i];
}

/** „⚒ Schmiede – Bram · 42 m nach Osten“ – für Schilder, Hilfe, Toasts. */
export function wegText(vonX: number, vonZ: number, ort: DienstOrt): string {
  const dist = Math.round(entfernung(vonX, vonZ, ort));
  if (dist <= 6) return `${ort.icon} ${ort.name} – du bist da!`;
  return `${ort.icon} ${ort.name} · ${dist} m nach ${himmelsrichtung(peilungGrad(vonX, vonZ, ort))}`;
}

/** Nächste Dienste, sortiert; optional nur bestimmte Arten / nur nahe. */
export function naechsteDienste(
  x: number, z: number,
  opts: { arten?: DienstArt[]; maxEntfernung?: number; anzahl?: number } = {},
): { ort: DienstOrt; dist: number }[] {
  return DIENSTE
    .filter((d) => !opts.arten || opts.arten.includes(d.art))
    .map((ort) => ({ ort, dist: entfernung(x, z, ort) }))
    .filter((e) => opts.maxEntfernung === undefined || e.dist <= opts.maxEntfernung)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, opts.anzahl ?? DIENSTE.length);
}

/** Nächster Dienst einer Art (z. B. nächste Schmiede für die Sperr-Meldung). */
export function naechsterDienst(
  x: number, z: number, art: DienstArt,
): { ort: DienstOrt; dist: number } | null {
  return naechsteDienste(x, z, { arten: [art], anzahl: 1 })[0] ?? null;
}
