// Auralis Neu – Item-System (v1.0.0, Strang A): Seltenheiten, Waffen-/
// Rüstungs-/Verbrauchs-/Material-Katalog und Inventar-Logik.
// Reine Logik: kein DOM, kein Three.js – dadurch in Node testbar und
// später server-autoritativ wiederverwendbar (siehe ARCHITEKTUR.md).
// Alte IDs aus v0.9.2 bleiben gültig: 'schwert', 'trank', 'brot'.

export type Seltenheit =
  | 'gewoehnlich' | 'ungewoehnlich' | 'selten' | 'episch' | 'legendaer';

export interface SeltenheitInfo {
  label: string;
  /** CSS-Farbe für UI-Rahmen/Text. */
  farbe: string;
  /** Dieselbe Farbe als Hex-Zahl für Three.js (Loot-Beam). */
  farbeHex: number;
  /** 0 = gewöhnlich … 4 = legendär (Vergleiche/Sortierung). */
  rang: number;
}

export const SELTENHEITEN: Record<Seltenheit, SeltenheitInfo> = {
  gewoehnlich:   { label: 'Gewöhnlich',   farbe: '#b8bcc2', farbeHex: 0xb8bcc2, rang: 0 },
  ungewoehnlich: { label: 'Ungewöhnlich', farbe: '#4fc94f', farbeHex: 0x4fc94f, rang: 1 },
  selten:        { label: 'Selten',       farbe: '#3d9bff', farbeHex: 0x3d9bff, rang: 2 },
  episch:        { label: 'Episch',       farbe: '#b45cff', farbeHex: 0xb45cff, rang: 3 },
  legendaer:     { label: 'Legendär',     farbe: '#ff8c1a', farbeHex: 0xff8c1a, rang: 4 },
};

export type ItemArt = 'waffe' | 'ruestung' | 'verbrauch' | 'material' | 'quest';
export type WaffenArt = 'schwert' | 'axt' | 'bogen' | 'stab' | 'dolch' | 'streitkolben'
  | 'speer' | 'armbrust';
export type AusruestungsSlot = 'waffe' | 'schild' | 'kopf' | 'brust' | 'beine';

export const SLOT_LABELS: Record<AusruestungsSlot, string> = {
  waffe: 'Waffe', schild: 'Schild', kopf: 'Kopf', brust: 'Brust', beine: 'Beine',
};
export const SLOT_ICONS: Record<AusruestungsSlot, string> = {
  waffe: '⚔️', schild: '🛡️', kopf: '⛑️', brust: '🥋', beine: '👖',
};

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  art: ItemArt;
  seltenheit: Seltenheit;
  /** Mindest-Stufe zum Ausrüsten/Benutzen. */
  level: number;
  beschreibung: string;
  /** Verkaufswert in Gold (Einkauf beim Händler ≈ 2×). */
  wert: number;
  /** Max. Stück pro Inventar-Slot (Waffen/Rüstung: 1). */
  stapelMax: number;
  /** Nur waffe/ruestung: wohin das Teil ausgerüstet wird. */
  slot?: AusruestungsSlot;
  waffenArt?: WaffenArt;
  /** Waffe: Grundschaden je Treffer (vor Stufen-Bonus). */
  schaden?: number;
  /** Waffe: Angriffe pro Sekunde (Abklingzeit = 1/tempo). */
  tempo?: number;
  /** Waffe: Treffer-Reichweite in Metern. */
  reichweite?: number;
  /** Rüstung/Schild: Rüstungspunkte (Schadensminderung, s. Inventar.stats). */
  ruestung?: number;
  /** Bonus auf maximale Lebenspunkte, solange ausgerüstet. */
  maxHpBonus?: number;
  /** Verbrauch: Heilung in HP beim Benutzen. */
  heilung?: number;
}

// ---------- Katalog ----------
// Waffen: 40 Stück (8 Arten × 5 Stufenbänder, v1.5.0 +Speer/Armbrust). Eisenschwert = alte ID
// 'schwert', Werte so gewählt, dass der bisherige Schaden (~14–22 + Stufe)
// bei Stufe 1 ungefähr gleich bleibt.

type WaffenZeile = [string, string, Seltenheit, number, number, number, number, number];
// id, name, seltenheit, level, schaden, tempo, reichweite, wert
function waffen(art: WaffenArt, icon: string, zeilen: WaffenZeile[]): ItemDef[] {
  return zeilen.map(([id, name, seltenheit, level, schaden, tempo, reichweite, wert]) => ({
    id, name, icon, art: 'waffe' as const, seltenheit, level, wert, stapelMax: 1,
    slot: 'waffe' as const, waffenArt: art, schaden, tempo, reichweite,
    beschreibung: `${name} – ${schaden} Schaden, ${tempo.toFixed(1).replace('.', ',')} Angriffe/s, Reichweite ${reichweite.toFixed(1).replace('.', ',')} m.`,
  }));
}

export const WAFFEN: ItemDef[] = [
  ...waffen('schwert', '⚔️', [
    ['schwert', 'Eisenschwert', 'gewoehnlich', 1, 16, 1.8, 3.0, 18],
    ['stahlschwert', 'Stahlschwert', 'ungewoehnlich', 4, 26, 1.8, 3.0, 55],
    ['salzklinge', 'Salzklinge der Bucht', 'selten', 7, 38, 1.9, 3.1, 140],
    ['runenschwert', 'Runenschwert von Grauwacht', 'episch', 11, 56, 2.0, 3.2, 380],
    ['kronenschwert', 'Kronenschwert der Asche', 'legendaer', 15, 82, 2.1, 3.3, 1200],
  ]),
  ...waffen('axt', '🪓', [
    ['holzaxt', 'Holzaxt', 'gewoehnlich', 1, 15, 1.4, 2.8, 12],
    ['kriegsaxt', 'Kriegsaxt', 'ungewoehnlich', 4, 30, 1.3, 2.9, 60],
    ['eichenspalter', 'Eichenspalter', 'selten', 8, 46, 1.3, 3.0, 160],
    ['sturmhauer', 'Sturmhauer', 'episch', 12, 68, 1.4, 3.0, 420],
    ['weltenfaeller', 'Weltenfäller', 'legendaer', 16, 98, 1.4, 3.1, 1350],
  ]),
  ...waffen('bogen', '🏹', [
    ['jagdbogen', 'Jagdbogen', 'gewoehnlich', 1, 13, 1.5, 14, 16],
    ['eibenbogen', 'Eibenbogen', 'ungewoehnlich', 4, 23, 1.5, 16, 58],
    ['falkenbogen', 'Falkenbogen', 'selten', 8, 35, 1.6, 18, 165],
    ['sturmsehne', 'Sturmsehne', 'episch', 12, 52, 1.7, 20, 440],
    ['sonnenbogen', 'Sonnenbogen von Salzbucht', 'legendaer', 16, 76, 1.8, 22, 1400],
  ]),
  ...waffen('stab', '🪄', [
    ['wanderstab', 'Wanderstab', 'gewoehnlich', 1, 12, 1.4, 11, 14],
    ['eichenstab', 'Eichenstab', 'ungewoehnlich', 4, 22, 1.4, 12, 56],
    ['kristallstab', 'Kristallstab', 'selten', 8, 34, 1.5, 13, 170],
    ['runenstab', 'Runenstab des Kellers', 'episch', 12, 51, 1.5, 14, 450],
    ['aetherstab', 'Ätherstab der Krone', 'legendaer', 16, 75, 1.6, 15, 1450],
  ]),
  ...waffen('dolch', '🗡️', [
    ['rostiger-dolch', 'Rostiger Dolch', 'gewoehnlich', 1, 10, 2.6, 2.4, 9],
    ['jagd-dolch', 'Jagddolch', 'ungewoehnlich', 3, 18, 2.7, 2.4, 42],
    ['schattendolch', 'Schattendolch', 'selten', 7, 28, 2.8, 2.5, 130],
    ['giftzahn', 'Giftzahn', 'episch', 11, 42, 2.9, 2.5, 360],
    ['nachtklinge', 'Nachtklinge', 'legendaer', 15, 62, 3.0, 2.6, 1150],
  ]),
  ...waffen('streitkolben', '🔨', [
    ['keule', 'Eichenkeule', 'gewoehnlich', 1, 15, 1.3, 2.8, 11],
    ['streitkolben', 'Streitkolben', 'ungewoehnlich', 4, 29, 1.2, 2.9, 58],
    ['schmiedehammer', 'Schmiedehammer von Bram', 'selten', 8, 44, 1.2, 2.9, 155],
    ['donnerkeil', 'Donnerkeil', 'episch', 12, 65, 1.3, 3.0, 430],
    ['bergbrecher', 'Bergbrecher', 'legendaer', 16, 94, 1.3, 3.1, 1380],
  ]),
  // v1.5.0 Strand A: zwei neue Waffenarten. Speer = längste Nahkampf-
  // Reichweite (4,2 m), mittleres Tempo; Armbrust = langsamster, härtester
  // Fernschuss (Koordinator: istFernkampf() um 'armbrust' erweitern,
  // figures.ts-Modell ist da). DPS-Bänder wie die übrigen Arten.
  ...waffen('speer', '🔱', [
    ['jagdspeer', 'Jagdspeer', 'gewoehnlich', 1, 14, 1.5, 4.2, 14],
    ['wachenspeer', 'Speer der Stadtwache', 'ungewoehnlich', 4, 25, 1.5, 4.2, 58],
    ['salzspeer', 'Salzspeer der Bucht', 'selten', 8, 37, 1.6, 4.3, 158],
    ['eichenlanze', 'Eichenlanze', 'episch', 12, 54, 1.6, 4.4, 435],
    ['kronenspeer', 'Kronenspeer der Asche', 'legendaer', 16, 79, 1.7, 4.5, 1360],
  ]),
  ...waffen('armbrust', '🏹', [
    ['holzarmbrust', 'Holzarmbrust', 'gewoehnlich', 2, 24, 0.8, 16, 30],
    ['jagdarmbrust', 'Jagdarmbrust', 'ungewoehnlich', 5, 40, 0.8, 18, 95],
    ['stahlbogen-armbrust', 'Stahlbogen-Armbrust', 'selten', 9, 58, 0.85, 20, 240],
    ['gildenarmbrust', 'Armbrust der Händlergilde', 'episch', 13, 82, 0.9, 22, 620],
    ['donnerarmbrust', 'Donnerarmbrust', 'legendaer', 17, 118, 0.95, 24, 1850],
  ]),
];

// Rüstung: Schild/Kopf/Brust/Beine je 4 Stufen.
type RuestungsZeile = [string, string, string, Seltenheit, number, number, number, number];
// id, name, icon, seltenheit, level, ruestung, maxHpBonus, wert
function ruestung(slot: AusruestungsSlot, zeilen: RuestungsZeile[]): ItemDef[] {
  return zeilen.map(([id, name, icon, seltenheit, level, ruest, hp, wert]) => ({
    id, name, icon, art: 'ruestung' as const, seltenheit, level, wert, stapelMax: 1,
    slot, ruestung: ruest, maxHpBonus: hp,
    beschreibung: `${name} – ${ruest} Rüstung${hp ? `, +${hp} max. Leben` : ''}.`,
  }));
}

export const RUESTUNG: ItemDef[] = [
  ...ruestung('schild', [
    ['holzschild', 'Holzschild', '🛡️', 'gewoehnlich', 1, 4, 0, 14],
    ['eisenschild', 'Eisenschild', '🛡️', 'ungewoehnlich', 5, 9, 10, 70],
    ['wachenschild', 'Schild der Stadtwache', '🛡️', 'selten', 9, 15, 20, 190],
    ['aegis', 'Ägis der Salzbucht', '🛡️', 'episch', 13, 23, 35, 520],
  ]),
  ...ruestung('kopf', [
    ['lederkappe', 'Lederkappe', '🧢', 'gewoehnlich', 1, 2, 0, 8],
    ['eisenhelm', 'Eisenhelm', '⛑️', 'ungewoehnlich', 5, 6, 8, 55],
    ['wachhelm', 'Helm der Stadtwache', '⛑️', 'selten', 9, 10, 16, 150],
    ['kronenhelm', 'Kronenhelm', '👑', 'legendaer', 15, 17, 40, 900],
  ]),
  ...ruestung('brust', [
    ['lederwams', 'Lederwams', '🥋', 'gewoehnlich', 1, 5, 5, 16],
    ['kettenhemd', 'Kettenhemd', '🥋', 'ungewoehnlich', 5, 11, 15, 85],
    ['plattenpanzer', 'Plattenpanzer', '🥋', 'selten', 9, 18, 30, 240],
    ['runenpanzer', 'Runenpanzer von Grauwacht', '🥋', 'episch', 13, 27, 55, 650],
  ]),
  ...ruestung('beine', [
    ['stoffhose', 'Stoffhose', '👖', 'gewoehnlich', 1, 2, 0, 7],
    ['lederhose', 'Lederhose', '👖', 'ungewoehnlich', 5, 6, 8, 48],
    ['plattenbeinschienen', 'Plattenbeinschienen', '👖', 'selten', 9, 11, 18, 160],
    ['sturmbeinschienen', 'Sturmbeinschienen', '👖', 'episch', 13, 16, 32, 480],
  ]),
];

export const VERBRAUCH: ItemDef[] = [
  { id: 'trank', name: 'Heiltrank', icon: '🧪', art: 'verbrauch', seltenheit: 'gewoehnlich',
    level: 1, wert: 6, stapelMax: 20, heilung: 45,
    beschreibung: 'Heilt 45 Leben. Taste Q.' },
  { id: 'grosser-trank', name: 'Großer Heiltrank', icon: '⚗️', art: 'verbrauch', seltenheit: 'selten',
    level: 5, wert: 20, stapelMax: 20, heilung: 120,
    beschreibung: 'Heilt 120 Leben.' },
  { id: 'brot', name: 'Brot', icon: '🍞', art: 'verbrauch', seltenheit: 'gewoehnlich',
    level: 1, wert: 2, stapelMax: 20, heilung: 15,
    beschreibung: 'Frisch vom Markt. Heilt 15 Leben.' },
  { id: 'apfel', name: 'Apfel', icon: '🍎', art: 'verbrauch', seltenheit: 'gewoehnlich',
    level: 1, wert: 1, stapelMax: 20, heilung: 8,
    beschreibung: 'Knackig. Heilt 8 Leben.' },
  { id: 'gebratener-fisch', name: 'Gebratener Fisch', icon: '🐟', art: 'verbrauch', seltenheit: 'ungewoehnlich',
    level: 1, wert: 5, stapelMax: 20, heilung: 35,
    beschreibung: 'Aus der Salzbucht. Heilt 35 Leben.' },
  { id: 'salzsuppe', name: 'Salzsuppe', icon: '🍲', art: 'verbrauch', seltenheit: 'ungewoehnlich',
    level: 3, wert: 9, stapelMax: 20, heilung: 60,
    beschreibung: 'Wirtin Marlas Rezept. Heilt 60 Leben.' },
  { id: 'elixier', name: 'Elixier der Eichen', icon: '🌿', art: 'verbrauch', seltenheit: 'episch',
    level: 10, wert: 80, stapelMax: 10, heilung: 250,
    beschreibung: 'Heilt 250 Leben.' },
];

/** Materialien für Sammeln/Handwerk (Strang B: Knoten + Rezepte nutzen diese IDs). */
export const MATERIALIEN: ItemDef[] = ([
  ['holz', 'Holz', '🪵', 'gewoehnlich', 1],
  ['planke', 'Planke', '🪵', 'gewoehnlich', 2],
  ['stein', 'Stein', '🪨', 'gewoehnlich', 1],
  // Bau-Materialien aus lager.ts/sammeln.ts/bauen.ts (v1.1.0-Fix: fehlten
  // im Katalog, Sammeln warf „Unbekannte Item-ID: stroh“).
  ['lehm', 'Lehm', '🟫', 'gewoehnlich', 1],
  ['stroh', 'Stroh', '🌾', 'gewoehnlich', 1],
  ['kohle', 'Kohle', '⬛', 'gewoehnlich', 2],
  ['kupfererz', 'Kupfererz', '🟠', 'gewoehnlich', 3],
  ['eisenerz', 'Eisenerz', '⚙️', 'ungewoehnlich', 6],
  ['golderz', 'Golderz', '🟡', 'selten', 18],
  ['obsidian', 'Obsidian', '🔮', 'selten', 22],
  ['schwefel', 'Schwefel', '🟨', 'ungewoehnlich', 8],
  ['salz', 'Salz', '🧂', 'gewoehnlich', 2],
  ['kupferbarren', 'Kupferbarren', '🟧', 'ungewoehnlich', 9],
  ['eisenbarren', 'Eisenbarren', '⬜', 'ungewoehnlich', 16],
  ['goldbarren', 'Goldbarren', '🟨', 'selten', 55],
  ['leder', 'Leder', '🟤', 'gewoehnlich', 3],
  ['wolle', 'Wolle', '🧶', 'gewoehnlich', 2],
  ['wolfspelz', 'Wolfspelz', '🐺', 'ungewoehnlich', 7],
  ['knochen', 'Knochen', '🦴', 'gewoehnlich', 2],
  ['spinnenseide', 'Spinnenseide', '🕸️', 'ungewoehnlich', 9],
  ['rattenzahn', 'Rattenzahn', '🦷', 'gewoehnlich', 1],
  ['kraeuter', 'Kräuter', '🌿', 'gewoehnlich', 2],
  ['ascheblume', 'Ascheblume', '🌸', 'selten', 24],
] as [string, string, string, Seltenheit, number][]).map(([id, name, icon, seltenheit, wert]) => ({
  id, name, icon, art: 'material' as const, seltenheit, level: 1, wert, stapelMax: 99,
  beschreibung: id === 'ascheblume'
    ? 'Seltene Blume, die nur in der Asche alter Feuerstellen blüht. Material für besondere Rezepte.'
    : id === 'lehm'
      ? 'Zäher Lehm aus der Grube. Dichtet Wände ab und hält den Kamin zusammen.'
      : id === 'stroh'
        ? 'Trockenes Stroh vom Feld. Für Dächer und ein weiches Bett.'
        : `${name} – Material für Handwerk und Handel.`,
}));

/** Questgegenstände (Story Strang D): nicht verkäuflich stapelbar im Raster. */
export const QUEST_ITEMS: ItemDef[] = [
  { id: 'aschesiegel', name: 'Aschesiegel', icon: '🔱', art: 'quest', seltenheit: 'episch',
    level: 1, wert: 0, stapelMax: 1,
    beschreibung: 'Ein Siegel aus gepresster Asche. Es gehört zur Geschichte von Grauwacht – gib es nicht aus der Hand.' },
];

export const ALLE_ITEMS: ItemDef[] = [
  ...WAFFEN, ...RUESTUNG, ...VERBRAUCH, ...MATERIALIEN, ...QUEST_ITEMS,
];

const KATALOG = new Map<string, ItemDef>(ALLE_ITEMS.map((i) => [i.id, i]));

/** Item-Definition zur ID oder undefined (unbekannte IDs nie still erfinden). */
export function itemDef(id: string): ItemDef | undefined {
  return KATALOG.get(id);
}

/** Wie itemDef, wirft aber bei unbekannter ID (Programmierfehler sichtbar machen). */
export function itemDefPflicht(id: string): ItemDef {
  const def = KATALOG.get(id);
  if (!def) throw new Error(`Unbekannte Item-ID: ${id}`);
  return def;
}

// ---------- Inventar ----------

export interface InventarSlot { id: string; anzahl: number }

export interface SpielerStats {
  /** Schaden je Treffer inkl. Stufen-Bonus (Mittelwert, Streuung macht der Kampf). */
  schaden: number;
  /** Angriffe pro Sekunde. */
  tempo: number;
  /** Treffer-Reichweite in Metern. */
  reichweite: number;
  /** Summe Rüstungspunkte. Schadensminderung: faktor = 100/(100+ruestung). */
  ruestung: number;
  /** Anteil des Schadens, der durchkommt (1 = alles, 0,5 = Hälfte). */
  schadensFaktor: number;
  maxHpBonus: number;
  /** Schaden pro Sekunde (schaden × tempo) für Vergleiche. */
  dps: number;
}

export interface Vergleich {
  slot: AusruestungsSlot;
  aktuell: ItemDef | null;
  schadenDiff: number;
  dpsDiff: number;
  ruestungDiff: number;
  maxHpDiff: number;
  /** true, wenn das neue Teil insgesamt besser ist (DPS bzw. Rüstung+HP). */
  besser: boolean;
}

export interface AusruestenErgebnis {
  ok: boolean;
  /** Deutscher Grund bei ok=false (für Toast klein links). */
  grund?: string;
  /** ID des ersetzten Teils (landet im Inventar). */
  ersetzt?: string;
}

/** Serialisierter Stand für den Firebase-Charakterstand (JSON-sicher). */
export interface InventarStand {
  version: 2;
  slots: (InventarSlot | null)[];
  ausruestung: Record<AusruestungsSlot, string | null>;
  gold: number;
}

const LEERE_AUSRUESTUNG = (): Record<AusruestungsSlot, string | null> => ({
  waffe: null, schild: null, kopf: null, brust: null, beine: null,
});

/**
 * Unbekannte Item-ID aus einem alten/kaputten Spielstand: überspringen statt
 * werfen (kein Fehlerbanner beim Laden), aber je ID einmalig warnen, damit
 * der Verlust sichtbar bleibt. Bewusst console.warn statt engine/log:
 * items.ts ist reine Logik ohne DOM/window (in Node testbar), log.ts hängt
 * an window. console.warn löst das Fehlerbanner (window-'error') nicht aus.
 */
const unbekanntGemeldet = new Set<string>();
function unbekannteIdMelden(id: string, wo: string): void {
  if (unbekanntGemeldet.has(id)) return;
  unbekanntGemeldet.add(id);
  if (typeof console !== 'undefined') {
    console.warn(`[Auralis] Unbekannte Item-ID „${id}“ im Spielstand (${wo}) – Eintrag übersprungen.`);
  }
}

export class Inventar {
  slots: (InventarSlot | null)[];
  ausruestung: Record<AusruestungsSlot, string | null> = LEERE_AUSRUESTUNG();
  gold = 0;

  constructor(slotAnzahl = 24) {
    this.slots = Array.from({ length: slotAnzahl }, () => null);
  }

  /** Fügt hinzu (stapelt zuerst). Rückgabe: Rest, der nicht mehr passte (0 = alles drin). */
  hinzufuegen(id: string, anzahl = 1): number {
    const def = itemDefPflicht(id);
    let rest = Math.max(0, Math.floor(anzahl));
    for (const slot of this.slots) {
      if (rest <= 0) break;
      if (slot && slot.id === id && slot.anzahl < def.stapelMax) {
        const rein = Math.min(def.stapelMax - slot.anzahl, rest);
        slot.anzahl += rein;
        rest -= rein;
      }
    }
    for (let i = 0; i < this.slots.length && rest > 0; i++) {
      if (this.slots[i] === null) {
        const rein = Math.min(def.stapelMax, rest);
        this.slots[i] = { id, anzahl: rein };
        rest -= rein;
      }
    }
    return rest;
  }

  /** Entfernt bis zu `anzahl` Stück. Rückgabe: tatsächlich entfernt. */
  entfernen(id: string, anzahl = 1): number {
    let rest = Math.max(0, Math.floor(anzahl));
    let entfernt = 0;
    for (let i = 0; i < this.slots.length && rest > 0; i++) {
      const slot = this.slots[i];
      if (slot && slot.id === id) {
        const weg = Math.min(slot.anzahl, rest);
        slot.anzahl -= weg;
        rest -= weg;
        entfernt += weg;
        if (slot.anzahl <= 0) this.slots[i] = null;
      }
    }
    return entfernt;
  }

  anzahlVon(id: string): number {
    let n = 0;
    for (const slot of this.slots) if (slot && slot.id === id) n += slot.anzahl;
    return n;
  }

  hat(id: string, anzahl = 1): boolean {
    return this.anzahlVon(id) >= anzahl;
  }

  /** Alle Materialien als Liste (für Handwerk-UI / Strang B). */
  materialien(): { def: ItemDef; anzahl: number }[] {
    const summen = new Map<string, number>();
    for (const slot of this.slots) {
      if (slot && itemDef(slot.id)?.art === 'material') {
        summen.set(slot.id, (summen.get(slot.id) ?? 0) + slot.anzahl);
      }
    }
    return [...summen.entries()].map(([id, anzahl]) => ({ def: itemDefPflicht(id), anzahl }));
  }

  /** Verbrauchs-Item benutzen (1 Stück). Rückgabe: Definition oder null. */
  benutzen(id: string): ItemDef | null {
    const def = itemDef(id);
    if (!def || def.art !== 'verbrauch') return null;
    return this.entfernen(id, 1) === 1 ? def : null;
  }

  /** Teil aus Inventar-Slot `index` ausrüsten; Ersetztes kommt zurück ins Raster. */
  ausruesten(index: number, spielerLevel = 99): AusruestenErgebnis {
    const slot = this.slots[index];
    if (!slot) return { ok: false, grund: 'Dieser Platz ist leer.' };
    const def = itemDefPflicht(slot.id);
    if (!def.slot) return { ok: false, grund: `${def.name} kann man nicht ausrüsten.` };
    if (spielerLevel < def.level) {
      return { ok: false, grund: `${def.name} braucht Stufe ${def.level} (du: ${spielerLevel}).` };
    }
    const ziel = def.slot;
    const alt = this.ausruestung[ziel];
    this.slots[index] = null;
    this.ausruestung[ziel] = def.id;
    if (alt) {
      // Ersetztes Teil in den frei gewordenen Platz (stapelMax 1, passt immer).
      this.slots[index] = { id: alt, anzahl: 1 };
      return { ok: true, ersetzt: alt };
    }
    return { ok: true };
  }

  /** Ausgerüstetes Teil ablegen. false = Inventar voll (Teil bleibt an). */
  ablegen(slot: AusruestungsSlot): boolean {
    const id = this.ausruestung[slot];
    if (!id) return false;
    if (this.hinzufuegen(id, 1) > 0) return false;
    this.ausruestung[slot] = null;
    return true;
  }

  ausgeruesteteDef(slot: AusruestungsSlot): ItemDef | null {
    const id = this.ausruestung[slot];
    return id ? (itemDef(id) ?? null) : null;
  }

  /** Kampfwerte aus Ausrüstung + Stufe. Ohne Waffe: Fäuste (6 Schaden). */
  stats(spielerLevel = 1): SpielerStats {
    const waffe = this.ausgeruesteteDef('waffe');
    const schaden = (waffe?.schaden ?? 6) + spielerLevel * 2;
    const tempo = waffe?.tempo ?? 1.6;
    const reichweite = waffe?.reichweite ?? 2.6;
    let ruestung = 0;
    let maxHpBonus = 0;
    for (const slot of Object.keys(this.ausruestung) as AusruestungsSlot[]) {
      const def = this.ausgeruesteteDef(slot);
      if (def) {
        ruestung += def.ruestung ?? 0;
        maxHpBonus += def.maxHpBonus ?? 0;
      }
    }
    return {
      schaden, tempo, reichweite, ruestung, maxHpBonus,
      schadensFaktor: 100 / (100 + ruestung),
      dps: Math.round(schaden * tempo * 10) / 10,
    };
  }

  /** Neues Teil gegen das aktuell ausgerüstete im selben Slot vergleichen. */
  vergleich(id: string, spielerLevel = 1): Vergleich | null {
    const def = itemDef(id);
    if (!def?.slot) return null;
    const aktuell = this.ausgeruesteteDef(def.slot);
    const vorher = this.stats(spielerLevel);
    // Hypothetisch tauschen, messen, zurücktauschen (reine Logik, kein Zustand leckt).
    const altId = this.ausruestung[def.slot];
    this.ausruestung[def.slot] = def.id;
    const nachher = this.stats(spielerLevel);
    this.ausruestung[def.slot] = altId;
    const dpsDiff = Math.round((nachher.dps - vorher.dps) * 10) / 10;
    const ruestungDiff = nachher.ruestung - vorher.ruestung;
    const maxHpDiff = nachher.maxHpBonus - vorher.maxHpBonus;
    return {
      slot: def.slot, aktuell,
      schadenDiff: nachher.schaden - vorher.schaden,
      dpsDiff, ruestungDiff, maxHpDiff,
      besser: def.slot === 'waffe' ? dpsDiff > 0 : (ruestungDiff + maxHpDiff / 5) > 0,
    };
  }

  serialisieren(): InventarStand {
    return {
      version: 2,
      slots: this.slots.map((s) => (s ? { id: s.id, anzahl: s.anzahl } : null)),
      ausruestung: { ...this.ausruestung },
      gold: this.gold,
    };
  }

  /**
   * Aus gespeichertem Stand laden. Versteht:
   * - v2 (InventarStand)
   * - alte items-Liste aus v0.9.2: [{id, count}, …] (schwert/trank/brot)
   * - Objekt mit items-Feld in alter Form
   * Unbekannte IDs werden übersprungen (nicht erfunden, kein Wurf/kein
   * Fehlerbanner), Rest bleibt erhalten; je ID eine console.warn-Meldung.
   */
  static deserialisieren(daten: unknown, slotAnzahl = 24): Inventar {
    const inv = new Inventar(slotAnzahl);
    if (Array.isArray(daten)) {
      inv.altItemsUebernehmen(daten as { id?: unknown; count?: unknown; anzahl?: unknown }[]);
      return inv;
    }
    if (!daten || typeof daten !== 'object') return inv;
    const d = daten as Record<string, unknown>;
    if (Array.isArray(d.items)) {
      inv.altItemsUebernehmen(d.items as { id?: unknown; count?: unknown; anzahl?: unknown }[]);
    }
    if (Array.isArray(d.slots)) {
      const slots = d.slots as unknown[];
      for (let i = 0; i < Math.min(slots.length, inv.slots.length); i++) {
        const s = slots[i] as { id?: unknown; anzahl?: unknown; count?: unknown } | null;
        if (s && typeof s.id === 'string' && s.id) {
          const def = itemDef(s.id);
          if (!def) { unbekannteIdMelden(s.id, 'Inventar-Slot'); continue; }
          const n = Math.floor(Number(s.anzahl ?? s.count ?? 1));
          if (n > 0) inv.slots[i] = { id: s.id, anzahl: Math.min(n, def.stapelMax) };
        }
      }
    }
    if (d.ausruestung && typeof d.ausruestung === 'object') {
      const a = d.ausruestung as Record<string, unknown>;
      for (const slot of Object.keys(inv.ausruestung) as AusruestungsSlot[]) {
        const id = a[slot];
        if (typeof id !== 'string' || !id) continue;
        if (!itemDef(id)) { unbekannteIdMelden(id, `Ausrüstung ${slot}`); continue; }
        if (itemDef(id)?.slot === slot) inv.ausruestung[slot] = id;
      }
    }
    if (typeof d.gold === 'number' && Number.isFinite(d.gold)) {
      inv.gold = Math.max(0, Math.floor(d.gold));
    }
    return inv;
  }

  /** Migration der alten v0.9.2-Liste; Schwert wandert direkt in die Hand. */
  private altItemsUebernehmen(items: { id?: unknown; count?: unknown; anzahl?: unknown }[]): void {
    for (const eintrag of items) {
      if (typeof eintrag?.id !== 'string' || !eintrag.id) continue;
      const def = itemDef(eintrag.id);
      if (!def) { unbekannteIdMelden(eintrag.id, 'alte items-Liste'); continue; }
      const n = Math.floor(Number(eintrag.anzahl ?? eintrag.count ?? 1));
      if (n <= 0) continue;
      if (def.slot === 'waffe' && this.ausruestung.waffe === null) {
        this.ausruestung.waffe = def.id;
        if (n > 1) this.hinzufuegen(def.id, n - 1);
      } else {
        this.hinzufuegen(def.id, n);
      }
    }
  }
}

/** Start-Ausrüstung wie bisher: Eisenschwert in der Hand, 2 Tränke, 1 Brot. */
export function startInventar(): Inventar {
  const inv = new Inventar();
  inv.ausruestung.waffe = 'schwert';
  inv.hinzufuegen('trank', 2);
  inv.hinzufuegen('brot', 1);
  return inv;
}
