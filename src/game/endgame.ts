// Auralis Neu – Endgame (Strang 4): Weltbosse, Raid, PvP-Zone, Gilden-Krieg.
// Reine Logik: kein DOM, kein Three.js – in Node testbar (tools/test-endgame.mjs).
//
// EHRLICHKEIT: Auralis Neu ist (noch) Einzelspieler. Es gibt KEINE echten
// Mitspieler. „PvP“ und „Gilden-Krieg“ laufen deshalb gegen NPC-
// Herausforderer bzw. NPC-Kämpfer der Beispielgilden – das steht auch so
// in der Hilfe und in den Panels, nichts wird als Multiplayer verkauft.
//
// Der Koordinator (main.ts) spawnt die Gegner über npcErstellen (vorhandene
// Modelle: Namen enthalten Pyroth/Leitwolf/Bandit/Räuber/Skelett …),
// wendet Schaden/Beute an und zeigt Toasts/Banner/Tracker. Dieses Modul
// liefert nur Definitionen, Zeitpläne, Phasen- und Punkte-Logik + Save.

export interface EndgameBelohnung {
  gold: number; xp: number;
  items: { id: string; anzahl: number }[];
}

// ---------- (a) Weltbosse ----------

export interface WeltbossDef {
  id: string;
  /** Anzeigename; Stichwort steuert das vorhandene Gegner-Modell. */
  name: string;
  ort: string;
  x: number; z: number;
  level: number;
  empfohlen: number;
  /** Spawn-Zeitplan in Spielzeit: alle N Tage ab phaseTag, um startStunde,
   *  aktiv für dauerStunden (danach zieht der Boss wieder ab). */
  alleTage: number; phaseTag: number; startStunde: number; dauerStunden: number;
  /** Helfer („Adds“) in Phase 2. */
  adds: { name: string; level: number; anzahl: number };
  /** Flächenangriff: Warnzeit + Radius + Schaden (vor Rüstung). */
  flaeche: { warnSekunden: number; radius: number; schaden: number; alleSekunden: number };
  belohnung: EndgameBelohnung;
  beschreibung: string;
}

export const WELTBOSSE: WeltbossDef[] = [
  {
    id: 'pyroth-weltboss',
    name: 'Pyroth, der Glutkoloss (Weltboss)',
    ort: 'Alte Ruinen östlich von Grauwacht',
    x: 285, z: -185, level: 14, empfohlen: 12,
    alleTage: 3, phaseTag: 1, startStunde: 18, dauerStunden: 6,
    adds: { name: 'Glutgeist', level: 11, anzahl: 3 },
    flaeche: { warnSekunden: 2.6, radius: 6.5, schaden: 55, alleSekunden: 14 },
    belohnung: { gold: 450, xp: 900, items: [
      { id: 'elixier', anzahl: 1 }, { id: 'goldbarren', anzahl: 2 },
      { id: 'obsidian', anzahl: 4 }, { id: 'ascheblume', anzahl: 2 },
    ] },
    beschreibung: 'Ein Lavaelementar, groß wie ein Haus. Phase 2 ruft Glutgeister, '
      + 'sein Flammenkreis wird rot markiert – raus da, bevor er explodiert!',
  },
  {
    id: 'fenrir-weltboss',
    name: 'Fenrir, Leitwolf der Schatten (Weltboss)',
    ort: 'Steinkreis im Eichenwald',
    x: -96, z: 692, level: 12, empfohlen: 10,
    alleTage: 3, phaseTag: 2, startStunde: 21, dauerStunden: 5,
    adds: { name: 'Schattenwolf', level: 9, anzahl: 4 },
    flaeche: { warnSekunden: 2.2, radius: 5.5, schaden: 42, alleSekunden: 12 },
    belohnung: { gold: 350, xp: 750, items: [
      { id: 'grosser-trank', anzahl: 2 }, { id: 'wolfspelz', anzahl: 5 },
      { id: 'goldbarren', anzahl: 1 },
    ] },
    beschreibung: 'Der riesige Leitwolf jagt nachts am Steinkreis. Phase 2 ruft sein '
      + 'Rudel, sein Sprung-Angriff wird als roter Kreis angekündigt.',
  },
];

export type WeltbossPhase = 'angekuendigt' | 'aktiv' | 'besiegt' | 'weg';

/** Start-Tag der laufenden/nächsten Instanz (Spawn-Tag <= heute). */
function instanzTag(def: WeltbossDef, tag: number): number {
  // Spawn-Tage: (t + phaseTag) % alleTage === 0
  let t = tag;
  // Auch vor dem ersten Spawn-Tag korrekt (t darf <= 0 werden, dann ist
  // der nächste Termin t + alleTage der erste echte Auftritt).
  while ((t + def.phaseTag) % def.alleTage !== 0) t--;
  return t;
}

/**
 * Zustand eines Weltbosses zu (spielTag, stunde). `besiegtAmTag` = Spiel-Tag
 * der Instanz, die der Spieler schon gelegt hat (Save) – dann bleibt der
 * Boss bis zum nächsten Termin weg, auch nach Neuladen.
 */
export function weltbossStatus(def: WeltbossDef, tag: number, stunde: number,
                               besiegtAmTag: number | null):
    { phase: WeltbossPhase; instanzTag: number; naechsterTag: number; text: string } {
  const start = instanzTag(def, tag);
  const naechster = start + def.alleTage;
  const jetzt = tag * 24 + stunde;
  const spawn = start * 24 + def.startStunde;
  const ende = spawn + def.dauerStunden;
  if (besiegtAmTag === start && jetzt >= spawn)
    return { phase: 'besiegt', instanzTag: start, naechsterTag: naechster,
      text: `${def.name} ist gelegt. Nächster Auftritt: Tag ${naechster}, ${def.startStunde} Uhr (${def.ort}).` };
  if (jetzt >= spawn && jetzt < ende)
    return { phase: 'aktiv', instanzTag: start, naechsterTag: naechster,
      text: `☠ ${def.name} wütet an den ${def.ort} (empfohlen Stufe ${def.empfohlen})!` };
  if (jetzt >= spawn - 1 && jetzt < spawn)
    return { phase: 'angekuendigt', instanzTag: start, naechsterTag: naechster,
      text: `📯 ${def.name} erscheint um ${def.startStunde} Uhr: ${def.ort} (empfohlen Stufe ${def.empfohlen}).` };
  // Weg: nächsten Termin nennen (heute noch oder nächster Spawn-Tag).
  const terminTag = jetzt < spawn ? start : naechster;
  return { phase: 'weg', instanzTag: start, naechsterTag: terminTag,
    text: `${def.name}: nächster Auftritt Tag ${terminTag}, ${def.startStunde} Uhr (${def.ort}, empfohlen Stufe ${def.empfohlen}).` };
}

/**
 * Boss-Kampf-Phasenmaschine (Weltboss + Raidbosse):
 *  Phase 1 (>66 % HP): normal.
 *  Phase 2 (<=66 %): einmalig Adds rufen + Flächenangriffe beginnen.
 *  Phase 3 (<=33 % oder Kampf > 240 s): Enrage – Schaden/Tempo hoch,
 *    Flächenangriffe öfter.
 * tick() liefert Ereignisse, der Koordinator spawnt/warnt/schadet.
 */
export type BossEreignis =
  | { art: 'phase'; phase: 2 | 3; text: string }
  | { art: 'adds'; anzahl: number }
  | { art: 'flaeche-warnung'; warnSekunden: number; radius: number }
  | { art: 'flaeche-explosion'; radius: number; schaden: number }
  | { art: 'enrage'; text: string };

export class BossKampf {
  phase: 1 | 2 | 3 = 1;
  enrage = false;
  private kampfSekunden = 0;
  private addsGerufen = false;
  private flaecheTimer: number;
  private warnung: { rest: number; radius: number; schaden: number } | null = null;

  constructor(private def: { name: string; addsAnzahl: number;
    flaeche: WeltbossDef['flaeche'] }) {
    this.flaecheTimer = def.flaeche.alleSekunden;
  }

  /** Schadens-/Tempo-Faktor des Bosses (Enrage = 1,5×). */
  schadenFaktor(): number { return this.enrage ? 1.5 : 1; }

  /**
   * dt Sekunden vergangen. hpAnteil 0..1, imKampf = Spieler in Reichweite
   * (nur dann laufen Flächen-Timer; Phasen folgen den HP immer).
   */
  tick(dt: number, hpAnteil: number, imKampf: boolean): BossEreignis[] {
    const ev: BossEreignis[] = [];
    if (imKampf) this.kampfSekunden += dt;

    if (this.phase === 1 && hpAnteil <= 0.66) {
      this.phase = 2;
      ev.push({ art: 'phase', phase: 2,
        text: `☠ ${this.def.name} – Phase 2! Er ruft Helfer und wirkt Flächenangriffe (roter Kreis = raus!).` });
      if (!this.addsGerufen && this.def.addsAnzahl > 0) {
        this.addsGerufen = true;
        ev.push({ art: 'adds', anzahl: this.def.addsAnzahl });
      }
    }
    if (this.phase === 2 && hpAnteil <= 0.33) {
      this.phase = 3;
      ev.push({ art: 'phase', phase: 3,
        text: `🔥 ${this.def.name} – Phase 3! Er rast vor Wut (mehr Schaden, öfter Flächenangriffe).` });
      if (!this.enrage) { this.enrage = true; ev.push({ art: 'enrage', text: 'Enrage!' }); }
    }
    if (!this.enrage && this.kampfSekunden >= 240) {
      this.enrage = true;
      ev.push({ art: 'enrage',
        text: `🔥 ${this.def.name} ist außer sich (Kampf dauert zu lange) – Enrage, +50 % Schaden!` });
    }

    // Flächenangriff: erst Warnung (Kreis), dann Explosion.
    if (this.warnung) {
      this.warnung.rest -= dt;
      if (this.warnung.rest <= 0) {
        ev.push({ art: 'flaeche-explosion', radius: this.warnung.radius,
          schaden: Math.round(this.warnung.schaden * this.schadenFaktor()) });
        this.warnung = null;
        this.flaecheTimer = this.def.flaeche.alleSekunden * (this.phase === 3 ? 0.6 : 1);
      }
    } else if (this.phase >= 2 && imKampf) {
      this.flaecheTimer -= dt;
      if (this.flaecheTimer <= 0) {
        this.warnung = { rest: this.def.flaeche.warnSekunden,
          radius: this.def.flaeche.radius, schaden: this.def.flaeche.schaden };
        ev.push({ art: 'flaeche-warnung', warnSekunden: this.def.flaeche.warnSekunden,
          radius: this.def.flaeche.radius });
      }
    }
    return ev;
  }
}

// ---------- (b) Raid-Instanz ----------

export interface RaidBossDef {
  id: string; name: string; level: number;
  /** Position in der Raid-Map (aschenkern). */
  x: number; z: number;
  adds: { name: string; level: number; anzahl: number };
  flaeche: WeltbossDef['flaeche'];
  belohnung: EndgameBelohnung;
}

export const RAID = {
  id: 'raid-aschenkern',
  name: 'Raid: Malachars Thron (Aschenkern)',
  mapId: 'aschenkern',
  empfohlen: 15,
  minLevel: 10,
  beschreibung: 'Drei Bosse hintereinander im Aschenkern: Pyroth der Torwächter, '
    + 'Sethos der Knochenpriester und Aschenfürst Malachar selbst. '
    + 'Solo-Raid gegen NPC-Bosse (kein Multiplayer). Nach dem Sieg ist der Raid '
    + 'bis Montag gesperrt (wöchentliche Sperre, lokal gespeichert). '
    + 'Der normale Aschenkern-Dungeon bleibt jederzeit betretbar.',
  bosse: [
    { id: 'raid-pyroth', name: 'Lavaelementar Pyroth, Torwächter (Raidboss)',
      level: 15, x: -20, z: -34,
      adds: { name: 'Glutbestie', level: 13, anzahl: 2 },
      flaeche: { warnSekunden: 2.6, radius: 6, schaden: 50, alleSekunden: 13 },
      belohnung: { gold: 250, xp: 600, items: [{ id: 'obsidian', anzahl: 3 }, { id: 'grosser-trank', anzahl: 1 }] } },
    { id: 'raid-sethos', name: 'Hohepriester Sethos (Raidboss)',
      level: 16, x: 20, z: -40,
      adds: { name: 'Skelettkrieger', level: 13, anzahl: 3 },
      flaeche: { warnSekunden: 2.4, radius: 6, schaden: 55, alleSekunden: 12 },
      belohnung: { gold: 300, xp: 700, items: [{ id: 'goldbarren', anzahl: 2 }, { id: 'elixier', anzahl: 1 }] } },
    { id: 'raid-malachar', name: 'Aschenfürst Malachar (Raidboss)',
      level: 18, x: 0, z: -54,
      adds: { name: 'Aschenkultist', level: 14, anzahl: 3 },
      flaeche: { warnSekunden: 2.4, radius: 7, schaden: 65, alleSekunden: 11 },
      belohnung: { gold: 800, xp: 1500, items: [
        { id: 'goldbarren', anzahl: 4 }, { id: 'elixier', anzahl: 2 },
        { id: 'ascheblume', anzahl: 3 }, { id: 'obsidian', anzahl: 4 }] } },
  ] as RaidBossDef[],
};

/** Kalenderwochen-Schlüssel (Montag als Wochenstart), lokal, z. B. „2026-W53“. */
export function wocheSchluessel(datum: Date): string {
  const d = new Date(Date.UTC(datum.getFullYear(), datum.getMonth(), datum.getDate()));
  const tag = d.getUTCDay() || 7; // Mo=1..So=7
  d.setUTCDate(d.getUTCDate() + 4 - tag); // Donnerstag dieser Woche
  const jahrStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const woche = Math.ceil((((d.getTime() - jahrStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(woche).padStart(2, '0')}`;
}

/** Raid-Fortschritt eines Laufs: Bosse der Reihe nach, dann Sperre. */
export class RaidLauf {
  /** Index des nächsten Bosses (0..3); 3 = geschafft. */
  bossIndex = 0;
  aktiv = false;

  starten(): RaidBossDef { this.aktiv = true; this.bossIndex = 0; return RAID.bosse[0]; }
  aktuellerBoss(): RaidBossDef | null {
    return this.aktiv && this.bossIndex < RAID.bosse.length ? RAID.bosse[this.bossIndex] : null;
  }
  /** Boss gelegt -> nächster Boss oder 'geschafft'. */
  bossBesiegt(): { naechster: RaidBossDef | null; geschafft: boolean } {
    this.bossIndex++;
    if (this.bossIndex >= RAID.bosse.length) {
      this.aktiv = false;
      return { naechster: null, geschafft: true };
    }
    return { naechster: RAID.bosse[this.bossIndex], geschafft: false };
  }
  abbrechen(): void { this.aktiv = false; this.bossIndex = 0; }
  trackerText(): string {
    const b = this.aktuellerBoss();
    return b ? `👑 Raid ${this.bossIndex + 1}/${RAID.bosse.length}: ${b.name} (Stufe ${b.level})`
      : '👑 Raid geschafft!';
  }
}

// ---------- (c) PvP-Zone (NPC-Herausforderer) ----------

export const PVP_ZONE = {
  id: 'arena-salzstrasse',
  name: 'Arena an der Salzstraße',
  x: 20, z: -300, radius: 42,
  beschreibung: 'Rot markierter Kampfplatz an der Salzstraße. Betreten warnt dich: '
    + 'Hier fordern dich NPC-Kämpfer heraus (echte Spieler gibt es noch nicht – '
    + 'kein Fake-Multiplayer). Siege geben Ehre-Punkte und Gold, '
    + 'eine Niederlage kostet Ehre. Verlassen beendet die Herausforderungen.',
};

export interface Herausforderer {
  name: string;
  /** Stufe relativ zur Spielerstufe (skaliert mit). */
  levelOffset: number;
  ehre: number; gold: number;
}
/** Namen enthalten Bandit/Räuber -> vorhandene Kämpfer-Modelle. */
export const HERAUSFORDERER: Herausforderer[] = [
  { name: 'Bandit Rurik (Herausforderer)', levelOffset: -1, ehre: 12, gold: 30 },
  { name: 'Räuberin Sanna (Herausforderin)', levelOffset: 0, ehre: 18, gold: 45 },
  { name: 'Bandit Korvath (Herausforderer)', levelOffset: 1, ehre: 25, gold: 60 },
  { name: 'Räuberhauptmann Dain (Arena-Champion)', levelOffset: 2, ehre: 40, gold: 100 },
];

/** Nächster Herausforderer nach Siegen in Folge (wird immer härter). */
export function herausfordererFuer(siegeInFolge: number, spielerLevel: number):
    { def: Herausforderer; level: number } {
  const def = HERAUSFORDERER[Math.min(siegeInFolge, HERAUSFORDERER.length - 1)];
  return { def, level: Math.max(2, spielerLevel + def.levelOffset) };
}

export const PVP_NIEDERLAGE_EHRE = 8;

/** Lokale Rangliste: feste NPC-Kämpfer + der Spieler, nach Ehre sortiert. */
export const PVP_RANGLISTE_NPC: { name: string; ehre: number }[] = [
  { name: 'Räuberhauptmann Dain', ehre: 420 },
  { name: 'Räuberin Sanna', ehre: 310 },
  { name: 'Bandit Korvath', ehre: 240 },
  { name: 'Wache Rieke', ehre: 180 },
  { name: 'Bandit Rurik', ehre: 120 },
  { name: 'Händler Tammo', ehre: 45 },
];

export function pvpRangliste(spielerName: string, spielerEhre: number):
    { name: string; ehre: number; spieler: boolean }[] {
  return [...PVP_RANGLISTE_NPC.map((n) => ({ ...n, spieler: false })),
    { name: spielerName, ehre: spielerEhre, spieler: true }]
    .sort((a, b) => b.ehre - a.ehre || a.name.localeCompare(b.name));
}

export function pvpRangTitel(ehre: number): string {
  return ehre >= 500 ? 'Arena-Legende' : ehre >= 300 ? 'Champion'
    : ehre >= 180 ? 'Kämpfer' : ehre >= 80 ? 'Herausforderer'
    : ehre >= 25 ? 'Neuling der Arena' : 'Unbeschriebenes Blatt';
}

// ---------- (d) Gilden-Krieg (NPC-Gilden) ----------

export const GILDEN_KRIEG = {
  id: 'krieg-salzfeld',
  gebiet: 'Feldlager an der Salzstraße (östlich von Grauwacht)',
  x: 380, z: -80, radius: 52,
  wellen: 3,
  /** Punkte: Gegner besiegt / Welle geschafft / eigener Tod. */
  punkteGegner: 10, punkteWelle: 25, punkteTod: -15,
  zielPunkte: 180, // max. erreichbar: 14 Gegner×10 + 3 Wellen×25 = 215
  zeitSekunden: 600,
  belohnungSieg: { gold: 400, xp: 800 } as { gold: number; xp: number },
  beschreibung: 'Deine Gilde gegen eine Beispielgilde um das Feldlager an der '
    + 'Salzstraße: 3 Wellen NPC-Gildenkämpfer, deine Gilden-NPCs kämpfen an '
    + 'deiner Seite (keine echten Spieler). 180 Punkte (oder alle Wellen) = Gebiet erobert '
    + '(+5 % Gold, solange es deiner Gilde gehört). Ein Krieg pro Spieltag.',
};

/** Kämpfer-Namen je Welle (Bandit/Räuber = vorhandene Modelle). */
export function kriegWelle(welle: number, spielerLevel: number, gegnerGilde: string):
    { name: string; level: number }[] {
  const basis = Math.max(3, spielerLevel - 1 + welle);
  const namen = [
    ['Bandit', 'Räuber', 'Bandit', 'Räuber'],
    ['Räuber', 'Bandit', 'Räuber', 'Bandit', 'Räuber'],
    ['Bandit', 'Räuber', 'Bandit', 'Räuberhauptmann', 'Räuber'],
  ][Math.min(welle, 3) - 1];
  return namen.map((n, i) => ({
    name: `${n} der ${gegnerGilde} (Krieg)`,
    level: basis + (n.includes('hauptmann') ? 2 : i % 2),
  }));
}

/** Verbündete Gilden-NPCs (kämpfen an deiner Seite, Koordinator steuert sie). */
export function kriegVerbuendete(eigeneGilde: string, spielerLevel: number):
    { name: string; level: number }[] {
  return ['Bandit', 'Räuber'].map((n) => ({
    name: `${n} der ${eigeneGilde} (Verbündeter)`,
    level: Math.max(3, spielerLevel),
  }));
}

export type KriegAusgang = 'laeuft' | 'sieg' | 'niederlage';

export class KriegLauf {
  aktiv = false;
  welle = 0;
  punkte = 0;
  gegnerUebrig = 0;
  restSekunden = GILDEN_KRIEG.zeitSekunden;
  eigeneGilde = '';
  gegnerGilde = '';

  starten(eigeneGilde: string, gegnerGilde: string): void {
    this.aktiv = true; this.welle = 1; this.punkte = 0;
    this.restSekunden = GILDEN_KRIEG.zeitSekunden;
    this.eigeneGilde = eigeneGilde; this.gegnerGilde = gegnerGilde;
    this.gegnerUebrig = kriegWelle(1, 1, gegnerGilde).length;
  }
  /** Gegner gefallen -> Punkte; Welle leer -> Bonus + nächste Welle/Sieg. */
  gegnerBesiegt(): { punkte: number; welleGeschafft: boolean; ausgang: KriegAusgang } {
    this.punkte += GILDEN_KRIEG.punkteGegner;
    this.gegnerUebrig = Math.max(0, this.gegnerUebrig - 1);
    let welleGeschafft = false;
    if (this.gegnerUebrig === 0) {
      welleGeschafft = true;
      this.punkte += GILDEN_KRIEG.punkteWelle;
      if (this.welle < GILDEN_KRIEG.wellen) {
        this.welle++;
        this.gegnerUebrig = kriegWelle(this.welle, 1, this.gegnerGilde).length;
      }
    }
    return { punkte: this.punkte, welleGeschafft, ausgang: this.ausgang() };
  }
  spielerGestorben(): KriegAusgang {
    this.punkte = Math.max(0, this.punkte + GILDEN_KRIEG.punkteTod);
    return this.ausgang();
  }
  tick(dt: number): KriegAusgang {
    if (!this.aktiv) return 'niederlage';
    this.restSekunden -= dt;
    return this.ausgang();
  }
  ausgang(): KriegAusgang {
    if (!this.aktiv) return 'niederlage';
    const alleWellenWeg = this.welle >= GILDEN_KRIEG.wellen && this.gegnerUebrig === 0;
    if (this.punkte >= GILDEN_KRIEG.zielPunkte || alleWellenWeg) return 'sieg';
    if (this.restSekunden <= 0) return 'niederlage';
    return 'laeuft';
  }
  beenden(): void { this.aktiv = false; }
  trackerText(): string {
    const min = Math.max(0, Math.floor(this.restSekunden / 60));
    const sek = Math.max(0, Math.floor(this.restSekunden % 60));
    return `⚔ Gilden-Krieg Welle ${this.welle}/${GILDEN_KRIEG.wellen} · `
      + `${this.punkte}/${GILDEN_KRIEG.zielPunkte} Punkte · ${this.gegnerUebrig} Gegner · `
      + `${min}:${String(sek).padStart(2, '0')} Min.`;
  }
}

// ---------- Save (rückwärtskompatibel) ----------

export interface EndgameStandDaten {
  version: 1;
  /** Weltboss-ID -> Spiel-Tag der besiegten Instanz. */
  weltbossBesiegt: Record<string, number>;
  weltbossSiege: number;
  /** Wochen-Schlüssel des letzten Raid-Siegs (Sperre). */
  raidWoche: string | null;
  raidSiege: number;
  pvpEhre: number; pvpSiege: number; pvpNiederlagen: number;
  kriegSiege: number; kriegNiederlagen: number; kriegPunkteGesamt: number;
  /** Gildenname, dem das Feldlager gehört (null = umkämpft). */
  gebietBesitzer: string | null;
  /** Letzter Krieg an diesem Spiel-Tag (ein Krieg pro Tag). */
  kriegLetzterTag: number;
}

export class EndgameStand {
  daten: EndgameStandDaten = EndgameStand.frisch();

  static frisch(): EndgameStandDaten {
    return { version: 1, weltbossBesiegt: {}, weltbossSiege: 0,
      raidWoche: null, raidSiege: 0, pvpEhre: 0, pvpSiege: 0, pvpNiederlagen: 0,
      kriegSiege: 0, kriegNiederlagen: 0, kriegPunkteGesamt: 0,
      gebietBesitzer: null, kriegLetzterTag: 0 };
  }

  /** Raid diese Woche schon geschafft? (wöchentliche Sperre) */
  raidGesperrt(heute: Date): boolean {
    return this.daten.raidWoche === wocheSchluessel(heute);
  }
  raidSieg(heute: Date): void {
    this.daten.raidWoche = wocheSchluessel(heute);
    this.daten.raidSiege++;
  }
  /** Gold-Bonus, wenn das Kriegsgebiet der eigenen Gilde gehört. */
  goldFaktor(eigeneGilde: string | null): number {
    return eigeneGilde && this.daten.gebietBesitzer === eigeneGilde ? 1.05 : 1;
  }

  serialisieren(): EndgameStandDaten {
    return { ...this.daten, weltbossBesiegt: { ...this.daten.weltbossBesiegt } };
  }

  /**
   * Laden mit Migration: undefined/null (alter Save ohne Endgame-Feld),
   * Teil-Daten oder kaputte Werte -> sichere Defaults, nichts wirft.
   */
  static laden(roh: unknown): EndgameStand {
    const s = new EndgameStand();
    if (!roh || typeof roh !== 'object') return s;
    const d = roh as Partial<EndgameStandDaten>;
    const zahl = (v: unknown, max = 1e9): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
    s.daten.weltbossSiege = zahl(d.weltbossSiege);
    s.daten.raidSiege = zahl(d.raidSiege);
    s.daten.pvpEhre = zahl(d.pvpEhre);
    s.daten.pvpSiege = zahl(d.pvpSiege);
    s.daten.pvpNiederlagen = zahl(d.pvpNiederlagen);
    s.daten.kriegSiege = zahl(d.kriegSiege);
    s.daten.kriegNiederlagen = zahl(d.kriegNiederlagen);
    s.daten.kriegPunkteGesamt = zahl(d.kriegPunkteGesamt);
    s.daten.kriegLetzterTag = zahl(d.kriegLetzterTag);
    s.daten.raidWoche = typeof d.raidWoche === 'string' && /^\d{4}-W\d{2}$/.test(d.raidWoche)
      ? d.raidWoche : null;
    s.daten.gebietBesitzer = typeof d.gebietBesitzer === 'string' && d.gebietBesitzer.trim()
      ? d.gebietBesitzer.slice(0, 60) : null;
    if (d.weltbossBesiegt && typeof d.weltbossBesiegt === 'object') {
      for (const def of WELTBOSSE) {
        const v = (d.weltbossBesiegt as Record<string, unknown>)[def.id];
        if (typeof v === 'number' && Number.isFinite(v) && v >= 1)
          s.daten.weltbossBesiegt[def.id] = Math.floor(v);
      }
    }
    return s;
  }
}
