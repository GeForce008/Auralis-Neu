// Auralis Neu – UI (deutsch, v0.9.2): Hauptmenü, HUD mit Kompass,
// Quest-Tracker klein links, Minimap, große Karte (M, Canvas),
// Einstellungsmenü mit Tabs (Grafik/Audio/Steuerung/HUD/Tuning/Spiel,
// aus Hauptmenü und ESC), Questlog (J), Inventar, Ladebildschirm
// mit Tipps, Perf-Overlay, Debug-Log, Dialog, Admin, Tag/Nacht + Wetter.
// Meldungen erscheinen klein links, nie Bildschirmmitte.

import { logLines, onLog } from '../engine/log';
import type { WetterArt, ZeitPreset } from '../engine/wetter';
import {
  benchmarkGesamt, benchmarkUrteil, type BenchmarkBericht,
} from '../engine/benchmark';
import {
  SELTENHEITEN, SLOT_ICONS, SLOT_LABELS, itemDef,
  type AusruestungsSlot, type Inventar, type ItemDef,
} from '../game/items';

/** Klick-Aktionen des neuen Inventars (v1.0.0); main.ts verdrahtet sie. */
export interface InventarCallbacks {
  /** Waffe/Rüstung aus Raster-Slot ausrüsten. */
  onAusruesten?: (slotIndex: number) => void;
  /** Ausgerüstetes Teil ablegen (Klick auf Ausrüstungs-Slot). */
  onAblegen?: (slot: AusruestungsSlot) => void;
  /** Verbrauchs-Item benutzen (Klick im Raster). */
  onBenutzen?: (itemId: string, slotIndex: number) => void;
}

import { SPIEL_VERSION } from '../version';
export { SPIEL_VERSION };
// TOUCH (Strang 5): Handy-Preset-Werte (Sichtweite/Schatten/Flora).
import { HANDY_PRESET } from './touch';
// Strand B UI/Erklären: Hilfe, Berufe, Tutorial, Stadt-Dienste.
import { HilfePanel, type HilfeReiter } from './hilfe';
import { CHANGELOG } from './changelog';
import { BerufePanel, type BerufeStand, type BerufId } from './berufe';
import { Tutorial, type TutorialEreignis } from './tutorial';
import {
  DIENSTE, dienstOrt, entfernung, naechsteDienste, peilungGrad, wegText,
  type DienstOrt,
} from './orte';
export { HilfePanel, BerufePanel, Tutorial };
export type { HilfeReiter, BerufeStand, BerufId, TutorialEreignis, DienstOrt };
export { DIENSTE, dienstOrt };

export interface GebietInfo {
  id: string;
  name: string;
  icon: string;
  beschreibung: string;
  /** Reisepunkt auf der Karte (Weltkoordinaten), falls vorhanden. */
  x?: number;
  z?: number;
}

export type SchattenQualitaet = 'aus' | 'niedrig' | 'mittel' | 'hoch' | 'ultra';
export type TexturPaketWahl = 'standard' | 'hoch' | 'realismus' | 'leistung';
export type StilPaketWahl = 'realistisch' | 'kino' | 'fantasy' | 'duester';
export type WasserQualitaetWahl = 'aus' | 'niedrig' | 'hoch';
export type PerfDetail = 'aus' | 'kompakt' | 'voll';

/**
 * Alle Einstellungen (Einstellungsmenü mit Tabs), in localStorage
 * gespeichert und sofort wirksam. KEINE Auto-Qualität: Standard ist
 * volle Schärfe (PixelRatio 0 = Geräte-PixelRatio, Texturen 1024),
 * jede Absenkung wählt Ronny selbst.
 */
export interface Einstellungen {
  // Audio (je 0..1, Master darüber)
  master: number;
  musik: number;
  effekte: number;
  ambiente: number;
  ui: number;
  stumm: boolean;
  // Steuerung
  maus: number;          // Maus X, Faktor 0,4..2 (alter Feldname)
  mausY: number;         // Maus Y, Faktor 0,4..2
  mausYInvertiert: boolean;
  laufTempo: number;     // Faktor 0,6..1,6
  sprintTempo: number;   // Faktor 0,6..1,6
  kameraDistanz: number; // Standard-Zoom in Metern
  kameraMax: number;     // maximaler Zoom in Metern
  // Grafik / Video
  pixelRatio: number;    // 0 = volle Schärfe (Gerät), sonst fester Wert
  texturPaket: TexturPaketWahl;
  stilPaket: StilPaketWahl;
  schatten: boolean;     // abgeleitet aus schattenQualitaet (Kompatibilität)
  schattenQualitaet: SchattenQualitaet;
  schattenWeich: boolean;
  schattenReichweite: number; // Meter (± um den Spieler)
  sichtweite: number;         // Meter (Objekte/NPCs)
  floraDichte: number;        // 0..2 Anzeige-Streuung
  partikelDichte: number;     // 0..2
  wasserQualitaet: WasserQualitaetWahl;
  nebelDichte: number;        // 0,4..1,8
  fov: number;                // Grad
  fpsLimit: number;           // 0 = aus, sonst Bilder/Sekunde
  // HUD
  hudAn: boolean;
  hudSkalierung: number; // 0,8..1,3
  kompassAn: boolean;
  questtrackerAn: boolean;
  minimapAn: boolean;
  perfDetail: PerfDetail;
  drawCallsAn: boolean;
  // Spiel
  schadenszahlenAn: boolean;
  tageslaenge: number;   // Echtzeit-Minuten je Tag
  wetterAuto: number;    // Minuten zwischen Auto-Wetterwechseln, 0 = aus
}

const EINSTELLUNGEN_KEY = 'auralis-neu-einstellungen-v1';
export const EINSTELLUNGEN_STANDARD: Einstellungen = {
  master: 0.8, musik: 0.55, effekte: 0.9, ambiente: 0.9, ui: 0.9, stumm: false,
  maus: 1, mausY: 1, mausYInvertiert: false,
  laufTempo: 1, sprintTempo: 1, kameraDistanz: 9.5, kameraMax: 18,
  pixelRatio: 0, texturPaket: 'realismus', stilPaket: 'realistisch',
  schatten: true, schattenQualitaet: 'ultra', schattenWeich: true,
  schattenReichweite: 72, sichtweite: 285, floraDichte: 1.35, partikelDichte: 1.35,
  wasserQualitaet: 'hoch', nebelDichte: 1, fov: 58, fpsLimit: 0,
  hudAn: true, hudSkalierung: 1, kompassAn: true, questtrackerAn: true,
  // PERF standardmäßig nur kompakt (eine Zeile); „Voll“ bleibt wählbar.
  minimapAn: true, perfDetail: 'kompakt', drawCallsAn: true,
  schadenszahlenAn: true, tageslaenge: 20, wetterAuto: 0,
};

function einstellungenLaden(): Einstellungen {
  const s = EINSTELLUNGEN_STANDARD;
  try {
    const raw = localStorage.getItem(EINSTELLUNGEN_KEY);
    if (!raw) return { ...s };
    const p = JSON.parse(raw) as Partial<Einstellungen> &
      { stilPaket?: string; grafikStandardsV110?: boolean; hudKompaktV172?: boolean };
    // v1.1.0: Freie Leistung (RTX 3060, 240 FPS) geht in Grafik + Leben.
    // Einmalig nur Werte heben, die exakt die alten Standards sind;
    // jede eigene Abweichung bleibt. Der Marker wird beim Speichern
    // gesetzt, damit später von Hand gewählte alte Werte respektiert werden.
    const alteStandardsHeben = p.grafikStandardsV110 !== true;
    const zahl = (v: unknown, standard: number, min: number, max: number): number =>
      typeof v === 'number' && Number.isFinite(v)
        ? Math.min(max, Math.max(min, v)) : standard;
    const bool = (v: unknown, standard: boolean): boolean =>
      typeof v === 'boolean' ? v : standard;
    const wahl = <T extends string>(v: unknown, erlaubt: readonly T[], standard: T): T =>
      typeof v === 'string' && (erlaubt as readonly string[]).includes(v) ? v as T : standard;
    // Migration: altes Schatten-an/aus -> Qualität, altes „satt“ -> Fantasy.
    const schattenQualitaet = wahl(p.schattenQualitaet,
      ['aus', 'niedrig', 'mittel', 'hoch', 'ultra'] as const,
      p.schatten === false ? 'aus' : s.schattenQualitaet);
    const stilRoh: string | undefined = (p.stilPaket as string | undefined) === 'satt' ? 'fantasy' : p.stilPaket;
    return {
      master: zahl(p.master, s.master, 0, 1),
      musik: zahl(p.musik, s.musik, 0, 1),
      effekte: zahl(p.effekte, s.effekte, 0, 1),
      ambiente: zahl(p.ambiente, s.ambiente, 0, 1),
      ui: zahl(p.ui, s.ui, 0, 1),
      stumm: bool(p.stumm, s.stumm),
      maus: zahl(p.maus, s.maus, 0.4, 2),
      mausY: zahl(p.mausY, zahl(p.maus, s.mausY, 0.4, 2), 0.4, 2),
      mausYInvertiert: bool(p.mausYInvertiert, s.mausYInvertiert),
      laufTempo: zahl(p.laufTempo, s.laufTempo, 0.6, 1.6),
      sprintTempo: zahl(p.sprintTempo, s.sprintTempo, 0.6, 1.6),
      kameraDistanz: zahl(p.kameraDistanz, s.kameraDistanz, 5, 16),
      kameraMax: zahl(p.kameraMax, s.kameraMax, 8, 30),
      pixelRatio: zahl(p.pixelRatio, s.pixelRatio, 0, 3),
      texturPaket: alteStandardsHeben && p.texturPaket === 'standard'
        ? s.texturPaket
        : wahl(p.texturPaket,
          ['standard', 'hoch', 'realismus', 'leistung'] as const, s.texturPaket),
      stilPaket: wahl(stilRoh,
        ['realistisch', 'kino', 'fantasy', 'duester'] as const, s.stilPaket),
      schatten: schattenQualitaet !== 'aus',
      schattenQualitaet,
      schattenWeich: alteStandardsHeben && p.schattenWeich === false
        ? s.schattenWeich : bool(p.schattenWeich, s.schattenWeich),
      schattenReichweite: alteStandardsHeben && p.schattenReichweite === 46
        ? s.schattenReichweite : zahl(p.schattenReichweite, s.schattenReichweite, 24, 90),
      sichtweite: alteStandardsHeben && p.sichtweite === 205
        ? s.sichtweite : zahl(p.sichtweite, s.sichtweite, 90, 380),
      floraDichte: alteStandardsHeben && p.floraDichte === 1
        ? s.floraDichte : zahl(p.floraDichte, s.floraDichte, 0, 2),
      partikelDichte: alteStandardsHeben && p.partikelDichte === 1
        ? s.partikelDichte : zahl(p.partikelDichte, s.partikelDichte, 0, 2),
      wasserQualitaet: wahl(p.wasserQualitaet,
        ['aus', 'niedrig', 'hoch'] as const, s.wasserQualitaet),
      nebelDichte: zahl(p.nebelDichte, s.nebelDichte, 0.4, 1.8),
      fov: zahl(p.fov, s.fov, 50, 80),
      fpsLimit: zahl(p.fpsLimit, s.fpsLimit, 0, 240),
      hudAn: bool(p.hudAn, s.hudAn),
      hudSkalierung: zahl(p.hudSkalierung, s.hudSkalierung, 0.8, 1.3),
      kompassAn: bool(p.kompassAn, s.kompassAn),
      questtrackerAn: bool(p.questtrackerAn, s.questtrackerAn),
      minimapAn: bool(p.minimapAn, s.minimapAn),
      // HUD-Aufräumen: alter Standard „voll“ einmalig auf „kompakt“
      // senken; wer danach von Hand „Voll“ wählt, behält es (Marker
      // wird beim Speichern gesetzt, siehe einstellungenSpeichern).
      perfDetail: p.hudKompaktV172 !== true && p.perfDetail === 'voll'
        ? 'kompakt'
        : wahl(p.perfDetail, ['aus', 'kompakt', 'voll'] as const, s.perfDetail),
      drawCallsAn: bool(p.drawCallsAn, s.drawCallsAn),
      schadenszahlenAn: bool(p.schadenszahlenAn, s.schadenszahlenAn),
      tageslaenge: zahl(p.tageslaenge, s.tageslaenge, 5, 60),
      wetterAuto: zahl(p.wetterAuto, s.wetterAuto, 0, 30),
    };
  } catch {
    return { ...s };
  }
}

export interface HudCallbacks {
  onPlay: () => void;
  onResume: () => void;
  onMainMenu: () => void;
  onDialogClose: () => void;
  onTeleport: (label: string, x: number, z: number) => void;
  onToggleFly: () => void;
  onTravel: (mapId: string) => void;
  /** Klick auf einen Karten-Ort ohne Gebiets-ID (Dorf/Ruinen/Friedhof). */
  onKartenReise: (label: string, x: number, z: number) => void;
  onGebieteClose: () => void;
  onZeitPreset: (preset: ZeitPreset) => void;
  onWetter: (wetter: WetterArt) => void;
  onEinstellungen: (e: Einstellungen) => void;
  /** Benchmark aus dem Hauptmenü starten / laufenden Lauf abbrechen. */
  onBenchmark: () => void;
  onBenchmarkCancel: () => void;
  /** Questlog-Klick: diese Quest verfolgen (Navi zeigt dorthin, v1.1.3). */
  onQuestWaehlen?: (questId: string) => void;
  /** Hauptmenü: Charakter-Slot wählen / löschen (5 Slots pro Konto). */
  onCharakterSlotWaehlen?: (index: number) => void;
  onCharakterSlotLoeschen?: (index: number) => void;
  /**
   * Aktionsleiste unten (Strand B): Knöpfe, die main ausführen muss
   * (Inventar/Charakter/Bauen/Heiltrank). Karte/Questlog/Hilfe/Berufe
   * öffnet das HUD selbst. Ohne Hook zeigen die Knöpfe einen Hinweis.
   */
  onHudAktion?: (aktion: 'inventar' | 'charakter' | 'bauen' | 'heiltrank') => void;
  /** Kampf-Fähigkeit 1/2/3 per Knopf (Klick/Touch); Tasten macht main. */
  onFaehigkeit?: (index: number) => void;
  /** „Weg zeigen“ zu einem Dienst wurde gewählt (Navi setzt das HUD selbst). */
  onDienstWeg?: (ort: DienstOrt) => void;
}

const ZEIT_OPTIONEN: [ZeitPreset, string][] = [
  ['morgen', '🌅 Morgen'], ['mittag', '☀ Mittag'], ['abend', '🌇 Abend'],
  ['nacht', '🌙 Nacht'], ['auto', '▶ Automatik'],
];
const WETTER_OPTIONEN: [WetterArt, string][] = [
  ['klar', '☀ Klar'], ['bewoelkt', '☁ Bewölkt'], ['regen', '🌧 Regen'], ['nebel', '🌫 Nebel'],
];

const LADE_TIPPS = [
  'Tipp: Mit M öffnest du die Karte – Reisepunkte sind direkt anklickbar.',
  'Tipp: F7 gibt die Maus frei oder fängt sie wieder ein.',
  'Tipp: Bürgermeisterin Elna auf dem Marktplatz hat Arbeit für dich.',
  'Tipp: Heiltränke heilen mit Q – Händler Tammo verkauft Nachschub.',
  'Tipp: Der fahrende Händler Korbin ist günstiger als die Stadt.',
  'Tipp: Nachts leuchten Laternen und Teleporter – folge dem Licht.',
  'Tipp: Shift macht dich schneller, die Leertaste lässt dich springen.',
  'Tipp: Im Eichenwald streifen Wölfe umher. Bleib wachsam!',
  'Tipp: Mit J siehst du dein Questlog, mit I dein Inventar.',
  'Tipp: ESC öffnet Pause und Einstellungen (Grafik, Audio, Steuerung, Tuning).',
  'Tipp: Waffe anpassen geht nur an der Schmiede bei Bram – dem ⚒-Schild folgen.',
  'Tipp: G lagert Materialien ins Stadtlager ein, H nimmt sie heraus. Jede Stadt hat ihr eigenes Lager.',
  'Tipp: B startet den Bau-Modus auf deinem Bauplatz östlich von Grauwacht.',
  'Tipp: F2 öffnet die Hilfe – Stadt, Inventar, Bauen und Berufe erklärt.',
  'Tipp: Aussehen änderst du am Spiegeltisch in Marlas Taverne.',
];

// Karten-Geografie (grob, aus welt.json: Wege/Fluss/Orte). Nord = oben (-Z).
const KARTE = {
  // xMax 740: Goldmarkt (520) und Steinfall (560) muessen draufpassen.
  xMin: -520, xMax: 740, zMin: -850, zMax: 850,
  fluss: [[460, 840], [350, 700], [230, 560], [110, 440], [18, 345], [90, 210],
    [185, 60], [215, -90], [120, -240], [-8, -395], [30, -540], [120, -690], [270, -850]],
  wege: [
    [[0, 64], [0, 30], [0, 0], [0, -32], [0, -64]],
    [[0, 60], [14, 165], [-24, 262], [18, 345], [-6, 470], [10, 600], [0, 700], [0, 742]],
    [[0, -60], [-16, -185], [20, -300], [-8, -395], [-34, -480], [-45, -542]],
    [[150, 470], [70, 380], [130, 240], [225, 90], [255, -60], [165, -215], [60, -360]],
    // Seitenwege zu Dorf, Ruinen und Friedhof (grob)
    [[-24, 262], [-140, 220], [-248, 172]],
    [[20, -300], [170, -240], [300, -180]],
    [[-16, -185], [-110, -225], [-180, -262]],
  ] as [number, number][][],
  orte: [
    { id: 'grauwacht', name: 'Grauwacht', icon: '🏰', x: 0, z: 0, art: 'stadt' },
    { id: 'wald', name: 'Eichenwald', icon: '🌲', x: 0, z: 640, art: 'wald' },
    { id: 'hafen', name: 'Salzbucht', icon: '⚓', x: -45, z: -560, art: 'hafen' },
    { id: 'dorf', name: 'Holzfällerdorf', icon: '🛖', x: -248, z: 172, art: 'dorf' },
    { id: 'ruinen', name: 'Alte Ruinen', icon: '🏛', x: 300, z: -180, art: 'ruinen' },
    { id: 'friedhof', name: 'Friedhof', icon: '🪦', x: -180, z: -262, art: 'friedhof' },
    { id: 'keller', name: 'Keller der Taverne', icon: '🍺', x: 26, z: 34, art: 'dungeon' },
    { id: 'handelsstadt', name: 'Goldmarkt', icon: '🪙', x: 520, z: -38, art: 'stadt' },
    { id: 'bergdorf', name: 'Steinfall', icon: '⛏', x: 560, z: 408, art: 'dorf' },
    { id: 'fischerdorf', name: 'Seebrück', icon: '🐟', x: 164, z: -625, art: 'dorf' },
    { id: 'holzfaellerdorf', name: 'Fichtenhain', icon: '🪓', x: -430, z: 561, art: 'dorf' },
  ] as { id: string; name: string; icon: string; x: number; z: number; art: string }[],
};

export interface CharakterSlotInfo {
  name: string | null;
  level?: number;
  gold?: number;
}
export interface MinimapDot { x: number; z: number; color: string; r?: number; clamp?: boolean; diamond?: boolean }
export interface QuestlogEintrag {
  titel: string; text: string; status: 'aktiv' | 'erledigt' | 'offen';
  questId?: string; zielLabel?: string; verfolgt?: boolean;
  entscheidungText?: string; wendung?: string;
}
export interface CodexEintragHud { titel: string; text: string; art: string }
export interface SzeneZeile { sprecher: string; text: string; stimmung?: string }
export interface SzeneEntscheidung {
  frage: string;
  optionen: { id: string; label: string; folge: string }[];
}
/** Quest-Navi (v1.1.3): Zielpeilung + Entfernung für Kompass/Rand-Pfeil. */
export interface NaviInfo { bearingGrad: number; dist: number; label: string }

/** Kampf-HUD (Strang 3): Ausdauer + 3 Fähigkeiten mit Cooldown, main meldet. */
export interface KampfHudInfo {
  ausdauer: number; maxAusdauer: number; blockt: boolean; gebrochen: boolean;
  waffenLabel: string; waffenStufe: number;
  waffenXp: number; waffenXpNaechste: number | null;
  faehigkeiten: { icon: string; name: string; cooldownRest: number; cooldownAnteil: number }[];
}

function el(tag: string, cls: string, parent: HTMLElement, html = ''): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

/** Deterministischer Zufall für Karten-Deko (immer gleiches Bild). */
function kartenZufall(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

export class Hud {
  private root: HTMLElement;
  private cb: HudCallbacks;
  readonly einstellungen: Einstellungen = einstellungenLaden();

  private hpFill!: HTMLElement; private hpText!: HTMLElement; private hpBar!: HTMLElement;
  private xpFill!: HTMLElement; private levelText!: HTMLElement; private levelBadge!: HTMLElement;
  private goldText!: HTMLElement; private coordsText!: HTMLElement;
  private wetterText!: HTMLElement;
  private kompassBand!: HTMLElement; private kompassOrt!: HTMLElement;
  private kompassMarker!: HTMLElement; private questZiel!: HTMLElement;
  private naviPfeil!: HTMLElement; private naviPfeilZeichen!: HTMLElement;
  private naviPfeilText!: HTMLElement; private naviMarke!: HTMLElement;
  private kompassGrad = 0; private navi: NaviInfo | null = null;
  private kartenZiel: { x: number; z: number; label: string } | null = null;
  private questBox!: HTMLElement; private questTitle!: HTMLElement; private questText!: HTMLElement;
  private questFortschritt!: HTMLElement; private questFill!: HTMLElement;
  private toasts!: HTMLElement;
  private perfBox!: HTMLElement;
  private logBox!: HTMLElement; private logBody!: HTMLElement;
  private dialogBox!: HTMLElement; private dialogName!: HTMLElement; private dialogText!: HTMLElement;
  private szeneBox!: HTMLElement; private szeneName!: HTMLElement; private szeneText!: HTMLElement;
  private szeneWeiter!: HTMLButtonElement; private szeneWahl!: HTMLElement;
  private szeneZeilen: SzeneZeile[] = []; private szeneIndex = 0;
  private szeneEntscheidung: SzeneEntscheidung | null = null;
  private szeneCallback: ((optionId: string | null) => void) | null = null;
  private invBox!: HTMLElement; private invBody!: HTMLElement; private invGold!: HTMLElement;
  // Neues Inventar (v1.0.0): Ausrüstung, Stats, Detail/Vergleich, Materialien
  private invAusruestung!: HTMLElement; private invStats!: HTMLElement;
  private invDetail!: HTMLElement; private invMaterial!: HTMLElement;
  private invCallbacks: InventarCallbacks = {};
  private invAktuell: Inventar | null = null;
  private invGoldWert = 0;
  private invLevel = 1;
  private questlogBox!: HTMLElement; private questlogBody!: HTMLElement;
  private adminBox!: HTMLElement; private adminInfo!: HTMLElement;
  private adminSpots!: HTMLElement;
  private promptBox!: HTMLElement;
  private mouseHint!: HTMLElement;
  private menuBox!: HTMLElement; private escBox!: HTMLElement;
  private gebieteBox!: HTMLElement; private gebieteListe!: HTMLElement;
  private karteCanvas!: HTMLCanvasElement; private karteInfo!: HTMLElement;
  private zeitButtons: { preset: ZeitPreset; btn: HTMLButtonElement }[] = [];
  private wetterButtons: { wetter: WetterArt; btn: HTMLButtonElement }[] = [];
  // Einstellungsmenü: generische Regler-/Auswahl-/Schalter-Register,
  // damit Anzeige + Speichern für alle Optionen gleich laufen.
  private regler = new Map<keyof Einstellungen,
    { input: HTMLInputElement; wert: HTMLElement; format: (v: number) => string }>();
  private auswahlButtons: { key: keyof Einstellungen; wert: string | number; btn: HTMLButtonElement }[] = [];
  private schalterButtons: { key: keyof Einstellungen; btn: HTMLButtonElement;
    labelAn: string; labelAus: string }[] = [];
  private einstellungenBox!: HTMLElement;
  private einstellungenHerkunft: 'menu' | 'esc' = 'menu';
  einstellungenOpen = false;
  private gradingOverlay!: HTMLElement;
  private schadensBox!: HTMLElement;
  private hudBox!: HTMLElement;
  private kompassBox!: HTMLElement;
  private rightStack!: HTMLElement;
  private crosshairBox!: HTMLElement;
  /** Fadenkreuz erst zeigen, wenn main es meldet (Standard: unsichtbar). */
  private fadenkreuzSichtbar = false;
  private loadingBox!: HTMLElement; private loadBar!: HTMLElement; private loadText!: HTMLElement;
  private loadProzent!: HTMLElement; private loadTipp!: HTMLElement;
  private tippTimer: number | null = null; private tippIndex = 0;
  private errorBox!: HTMLElement;
  private minimap!: HTMLCanvasElement;
  // Benchmark: Fortschritt während des Laufs + Ergebnis-Screen mit Log
  private benchBox!: HTMLElement;
  private benchLauf!: HTMLElement;
  private benchTitel!: HTMLElement;
  private benchPunkt!: HTMLElement;
  private benchPhase!: HTMLElement;
  private benchBar!: HTMLElement;
  private benchFps!: HTMLElement;
  private benchErgebnis!: HTMLElement;
  private benchKopf!: HTMLElement;
  private benchTabelle!: HTMLElement;
  private benchSystem!: HTMLElement;
  private benchLog!: HTMLTextAreaElement;
  private benchKopiert!: HTMLElement;
  private benchLogText = '';
  benchmarkOpen = false;
  /** Platz für die Login-Box im Hauptmenü (wird von main.ts gefüllt). */
  menuLoginSlot!: HTMLElement;
  private menuCharakterSlots!: HTMLElement;
  // Strand B: Hilfe/Berufe/Tutorial + Dienst-Schilder + Aktionsleiste.
  hilfePanel!: HilfePanel;
  berufePanel!: BerufePanel;
  private changelogBox!: HTMLElement;
  changelogOpen = false;
  tutorialPanel!: Tutorial;
  private schilderBox!: HTMLElement;
  private schildChips: { box: HTMLElement; pfeil: HTMLElement; text: HTMLElement }[] = [];
  private hotbarBox!: HTMLElement;
  // Kampf-HUD (Strang 3, Inline-Styles statt style.css)
  private ausdauerFill!: HTMLElement; private ausdauerText!: HTMLElement;
  private kampfBox!: HTMLElement; private kampfWaffe!: HTMLElement;
  private kampfSlots: { knopf: HTMLButtonElement; icon: HTMLElement;
    name: HTMLElement; cd: HTMLElement; overlay: HTMLElement }[] = [];
  private karteDienste!: HTMLElement;
  private dienstZiel: DienstOrt | null = null;
  private menuOffen = true;
  private schilderTextCache = '';

  private gebiete: GebietInfo[] = [];
  private aktuellesGebiet: string | null = null;
  private spielerKarte = { x: 0, z: 42, yaw: Math.PI, imKeller: false };
  private karteHover: string | null = null;

  dialogOpen = false;
  inventoryOpen = false;
  questlogOpen = false;
  adminOpen = false;
  escOpen = false;
  logOpen = false;
  gebieteOpen = false;

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
    this.build();
    this.anzeigeAnwenden();
    onLog((line) => {
      const div = document.createElement('div');
      div.className = `log-${line.level}`;
      div.textContent = `${line.time} ${line.text}`;
      this.logBody.appendChild(div);
      while (this.logBody.children.length > 80) this.logBody.firstChild?.remove();
      this.logBody.scrollTop = this.logBody.scrollHeight;
    });
    for (const line of logLines) {
      const div = document.createElement('div');
      div.className = `log-${line.level}`;
      div.textContent = `${line.time} ${line.text}`;
      this.logBody.appendChild(div);
    }
  }

  // ---------- Bausteine ----------
  private zeitReihe(parent: HTMLElement): void {
    el('div', 'admin-label', parent, 'Tageszeit:');
    const reihe = el('div', 'option-row', parent);
    for (const [preset, label] of ZEIT_OPTIONEN) {
      const b = el('button', 'btn small option', reihe, label) as HTMLButtonElement;
      b.onclick = () => {
        for (const z of this.zeitButtons) z.btn.classList.toggle('active', z.preset === preset);
        this.cb.onZeitPreset(preset);
      };
      this.zeitButtons.push({ preset, btn: b });
    }
  }

  private wetterReihe(parent: HTMLElement): void {
    el('div', 'admin-label', parent, 'Wetter:');
    const reihe = el('div', 'option-row', parent);
    for (const [wetter, label] of WETTER_OPTIONEN) {
      const b = el('button', 'btn small option', reihe, label) as HTMLButtonElement;
      b.onclick = () => this.cb.onWetter(wetter);
      this.wetterButtons.push({ wetter, btn: b });
    }
  }

  private einstellungenSpeichern(): void {
    // Schatten-Bool immer aus der Qualität ableiten (Benchmark-Log u. a.).
    this.einstellungen.schatten = this.einstellungen.schattenQualitaet !== 'aus';
    try {
      // Marker: v1.1.0-Standard-Migration ist durch (siehe einstellungenLaden).
      // hudKompaktV172: PERF-Kompakt-Migration durch, „Voll“ bleibt wählbar.
      localStorage.setItem(EINSTELLUNGEN_KEY,
        JSON.stringify({ ...this.einstellungen, grafikStandardsV110: true, hudKompaktV172: true }));
    } catch { /* Speicher blockiert: gilt nur für diese Sitzung */ }
    this.anzeigeAnwenden();
    this.cb.onEinstellungen({ ...this.einstellungen });
  }

  private reglerZeile(parent: HTMLElement, key: keyof Einstellungen,
                      label: string, min: number, max: number, schritt: number,
                      format: (v: number) => string = (v) => `${Math.round(v * 100)} %`): void {
    const zeile = el('div', 'regler-zeile', parent);
    el('span', 'regler-label', zeile, label);
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min); input.max = String(max); input.step = String(schritt);
    input.className = 'laut-regler';
    input.setAttribute('aria-label', label);
    zeile.appendChild(input);
    const wert = el('span', 'regler-wert', zeile, '');
    this.regler.set(key, { input, wert, format });
    input.oninput = () => {
      (this.einstellungen[key] as number) = Number(input.value);
      this.einstellungenAnzeige();
      this.einstellungenSpeichern();
    };
  }

  /** Auswahl-Knöpfe (z. B. Schattenqualität) – aktive Stufe markiert. */
  private auswahlZeile(parent: HTMLElement, key: keyof Einstellungen, label: string,
                       optionen: [string | number, string][]): void {
    el('div', 'admin-label', parent, label);
    const reihe = el('div', 'option-row', parent);
    for (const [wert, text] of optionen) {
      const btn = el('button', 'btn small option', reihe, text) as HTMLButtonElement;
      btn.onclick = () => {
        (this.einstellungen[key] as string | number) = wert;
        this.einstellungenAnzeige();
        this.einstellungenSpeichern();
      };
      this.auswahlButtons.push({ key, wert, btn });
    }
  }

  private schalterZeile(parent: HTMLElement, key: keyof Einstellungen,
                        labelAn: string, labelAus: string): void {
    const reihe = el('div', 'option-row schalter-reihe', parent);
    const btn = el('button', 'btn small option', reihe, labelAn) as HTMLButtonElement;
    btn.onclick = () => {
      (this.einstellungen[key] as boolean) = !(this.einstellungen[key] as boolean);
      this.einstellungenAnzeige();
      this.einstellungenSpeichern();
    };
    this.schalterButtons.push({ key, btn, labelAn, labelAus });
  }

  private hinweis(parent: HTMLElement, text: string): void {
    el('div', 'einstellungen-hinweis', parent, text);
  }

  /** Alle Bedienelemente auf den aktuellen Stand bringen. */
  private einstellungenAnzeige(): void {
    const e = this.einstellungen;
    for (const [key, r] of this.regler) {
      const v = e[key] as number;
      r.input.value = String(v);
      r.wert.textContent = r.format(v);
    }
    for (const a of this.auswahlButtons) {
      a.btn.classList.toggle('active', e[a.key] === a.wert);
    }
    for (const s of this.schalterButtons) {
      const an = e[s.key] as boolean;
      s.btn.textContent = an ? s.labelAn : s.labelAus;
      s.btn.classList.toggle('active', an);
    }
  }

  /** TOUCH: Handy-Preset manuell anwenden (auch aus der Einmal-Frage). */
  handyPresetAnwenden(): void { this.presetAnwenden('handy'); }

  /** Grafik-Presets (manuell, keine Auto-Qualität) + Zurücksetzen. */
  private presetAnwenden(name: 'max' | 'ausgewogen' | 'performance' | 'handy' | 'standard'): void {
    if (name === 'standard') {
      Object.assign(this.einstellungen, { ...EINSTELLUNGEN_STANDARD });
      this.toast('⚙ Alle Einstellungen auf Standard zurückgesetzt');
    } else {
      const presets: Record<string, Partial<Einstellungen>> = {
        max: {
          pixelRatio: 0, texturPaket: 'realismus', schattenQualitaet: 'ultra',
          schattenWeich: true, schattenReichweite: 84, sichtweite: 340,
          floraDichte: 1.7, partikelDichte: 1.7, wasserQualitaet: 'hoch',
          nebelDichte: 1, fpsLimit: 0,
        },
        // Ausgewogen = neue Standards (Schatten wie bisher 'hoch' statt 'ultra').
        ausgewogen: {
          pixelRatio: 0, texturPaket: 'realismus', schattenQualitaet: 'hoch',
          schattenWeich: true, schattenReichweite: 72, sichtweite: 285,
          floraDichte: 1.35, partikelDichte: 1.35, wasserQualitaet: 'hoch',
          nebelDichte: 1, fpsLimit: 0,
        },
        performance: {
          pixelRatio: 1, texturPaket: 'leistung', schattenQualitaet: 'mittel',
          schattenWeich: false, schattenReichweite: 32, sichtweite: 150,
          floraDichte: 0.5, partikelDichte: 0.5, wasserQualitaet: 'niedrig',
          nebelDichte: 1.3, fpsLimit: 60,
        },
        // TOUCH: Handy = nur Sichtweite/Schatten/Flora runter.
        // PixelRatio (volle Schärfe) + Texturpaket bleiben unangetastet.
        handy: { ...HANDY_PRESET },
      };
      Object.assign(this.einstellungen, presets[name]);
      this.toast(name === 'max' ? '✨ Preset: Schärfe/Max'
        : name === 'ausgewogen' ? '⚖ Preset: Ausgewogen'
        : name === 'handy' ? '📱 Preset: Handy (Sichtweite/Schatten/Flora)'
        : '🚀 Preset: Performance');
    }
    this.einstellungenAnzeige();
    this.einstellungenSpeichern();
  }

  /** HUD-Elemente + Farbgrading-Overlay nach Einstellungen zeigen. */
  private anzeigeAnwenden(): void {
    const e = this.einstellungen;
    if (!this.hudBox) return;
    this.root.style.setProperty('--hud-scale', String(e.hudSkalierung));
    this.hudBox.style.display = e.hudAn ? '' : 'none';
    this.kompassBox.style.display = e.hudAn && e.kompassAn ? '' : 'none';
    // Fadenkreuz nie zwangsanzeigen: nur wenn main es gemeldet hat
    // UND das HUD insgesamt an ist.
    this.crosshairBox.style.display = e.hudAn && this.fadenkreuzSichtbar ? '' : 'none';
    this.minimap.style.display = e.hudAn && e.minimapAn ? '' : 'none';
    this.perfBox.style.display = e.hudAn && e.perfDetail !== 'aus' ? '' : 'none';
    this.questBox.style.display = e.hudAn && e.questtrackerAn && this.questText.textContent
      ? '' : 'none';
    this.gradingOverlay.className = `grading-overlay stil-${e.stilPaket}`;
    const hudFrei = e.hudAn && !this.menuOffen && !this.escOpen;
    if (this.hotbarBox) this.hotbarBox.style.display = hudFrei ? '' : 'none';
    if (this.kampfBox) this.kampfBox.style.display = hudFrei ? '' : 'none';
    if (this.schilderBox) this.schilderBox.style.display = hudFrei ? '' : 'none';
  }

  /**
   * Fadenkreuz steuern (main meldet jeden Zustand; Standard unsichtbar,
   * bis main sichtbar=true meldet – z. B. beim Zielen/Bogen spannen).
   * ziel: Gegner im Visier (rot/gold, größer). ladung: 0..1 Lade-Ring
   * (Bogen spannen) über die CSS-Variable --ladung. treffer: kurzes
   * X/Aufblitzen als Treffer-Marke – main setzt es und nimmt es nach
   * kurzer Zeit selbst wieder zurück (treffer=false). HUD aus
   * (Einstellungen) versteckt das Fadenkreuz immer mit.
   */
  setFadenkreuz(sichtbar: boolean, ziel = false, ladung = 0, treffer = false): void {
    this.fadenkreuzSichtbar = sichtbar;
    if (!this.crosshairBox) return;
    const l = Number.isFinite(ladung) ? Math.min(1, Math.max(0, ladung)) : 0;
    this.crosshairBox.classList.toggle('ziel', ziel);
    this.crosshairBox.classList.toggle('treffer', treffer);
    this.crosshairBox.classList.toggle('laedt', l > 0);
    this.crosshairBox.classList.toggle('voll', l >= 1);
    this.crosshairBox.style.setProperty('--ladung', String(l));
    this.crosshairBox.style.display =
      sichtbar && this.einstellungen.hudAn ? '' : 'none';
  }

  showEinstellungen(herkunft: 'menu' | 'esc'): void {
    this.einstellungenHerkunft = herkunft;
    this.einstellungenOpen = true;
    this.einstellungenAnzeige();
    this.einstellungenBox.classList.remove('hidden');
  }

  hideEinstellungen(): void {
    this.einstellungenOpen = false;
    this.einstellungenBox.classList.add('hidden');
    if (this.einstellungenHerkunft === 'esc') this.showEsc(true);
  }

  /** Kleine Schadenszahl über dem Gegner (Bildschirmkoordinaten). */
  schadenszahl(text: string, x: number, y: number): void {
    if (!this.einstellungen.schadenszahlenAn) return;
    while (this.schadensBox.children.length >= 12) this.schadensBox.firstChild?.remove();
    const d = el('div', 'schadenszahl', this.schadensBox, text);
    d.style.left = `${x + (Math.random() * 36 - 18)}px`;
    d.style.top = `${y}px`;
    window.setTimeout(() => d.remove(), 950);
  }

  /** Einstellungsmenü mit Tabs – ein Overlay für Hauptmenü und ESC. */
  private buildEinstellungen(r: HTMLElement): void {
    const prozent = (v: number) => `${Math.round(v * 100)} %`;
    const meter = (v: number) => `${Math.round(v)} m`;
    this.einstellungenBox = el('div', 'einstellungen-overlay hidden', r);
    const panel = el('div', 'einstellungen-panel', this.einstellungenBox);
    const kopf = el('div', 'panel-kopf', panel);
    el('div', 'panel-title einstellungen-kopf', kopf, '⚙ Einstellungen');
    const schliessen = el('button', 'btn small einstellungen-schliessen', kopf,
      '✕ Schließen (ESC)') as HTMLButtonElement;
    schliessen.onclick = () => this.hideEinstellungen();

    const tabs: [string, string][] = [
      ['grafik', '🖥 Grafik'], ['audio', '🔊 Audio'], ['steuerung', '🖱 Steuerung'],
      ['hud', '🧭 HUD'], ['tuning', '📊 Tuning'], ['spiel', '🎮 Spiel'],
    ];
    const tabReihe = el('div', 'einstellungen-tabs', panel);
    const seiten = new Map<string, HTMLElement>();
    const tabButtons = new Map<string, HTMLButtonElement>();
    for (const [id, label] of tabs) {
      const btn = el('button', 'btn small option einstellungen-tab', tabReihe, label) as HTMLButtonElement;
      tabButtons.set(id, btn);
      btn.onclick = () => {
        for (const [sid, seite] of seiten) seite.classList.toggle('hidden', sid !== id);
        for (const [sid, b] of tabButtons) b.classList.toggle('active', sid === id);
      };
    }
    const inhalt = el('div', 'einstellungen-inhalt', panel);
    const seite = (id: string): HTMLElement => {
      const s = el('div', `einstellungen-seite${id === 'grafik' ? '' : ' hidden'}`, inhalt);
      seiten.set(id, s);
      return s;
    };
    tabButtons.get('grafik')!.classList.add('active');

    // ----- Grafik / Video -----
    const grafik = seite('grafik');
    el('div', 'admin-label', grafik, 'Presets (manuell – keine Auto-Qualität):');
    const presetReihe = el('div', 'option-row', grafik);
    const presetBtn = (label: string, name: 'max' | 'ausgewogen' | 'performance' | 'handy' | 'standard') => {
      const b = el('button', 'btn small option', presetReihe, label) as HTMLButtonElement;
      b.onclick = () => this.presetAnwenden(name);
    };
    presetBtn('✨ Schärfe/Max', 'max');
    presetBtn('⚖ Ausgewogen', 'ausgewogen');
    presetBtn('🚀 Performance', 'performance');
    presetBtn('📱 Handy', 'handy'); // TOUCH
    presetBtn('↩ Standard', 'standard');
    // TOUCH: ehrlich sagen, was das Handy-Preset (nicht) anfasst.
    this.hinweis(grafik, '📱 Handy: Sichtweite 180 m, Schatten mittel (1024, 44 m), Flora 75 % – ' +
      'Schärfe und Texturpaket bleiben voll. Nur deine Wahl, nie automatisch.');
    this.auswahlZeile(grafik, 'pixelRatio', 'Auflösung / PixelRatio (Standard: volle Schärfe):', [
      [0, 'Volle Schärfe (Gerät)'], [2, '2,0'], [1.5, '1,5'], [1.25, '1,25'],
      [1, '1,0'], [0.75, '0,75'], [0.5, '0,5'],
    ]);
    this.hinweis(grafik, 'Kleinere PixelRatio = weniger Pixel zu rechnen (mehr FPS), aber weicheres Bild. ' +
      'Nur deine Wahl – das Spiel senkt die Schärfe nie von selbst.');
    this.auswahlZeile(grafik, 'texturPaket', 'Texturpaket:', [
      ['standard', 'Standard 1024'], ['hoch', 'Hoch 1024+'],
      ['realismus', 'Realismus'], ['leistung', 'Leistung 512'],
    ]);
    this.hinweis(grafik, 'Standard: 1024, volle Schärfe (≈1,4 MB VRAM je Textur). Hoch: stärkere Normalen + ' +
      'Anisotropie max (Mip-Bias gibt WebGL nicht her). Realismus: zusätzlich prozedural generierte ' +
      'Detail-Textur (Download 0, +≈1,4 MB VRAM, etwas mehr Shader-Last). Leistung: 512 auf der ' +
      'Grafikkarte (größte Stufe weggelassen, VRAM ≈¼, Download bleibt gleich, sichtbar weicher). ' +
      'Wirkt sofort, kein Neustart nötig.');
    this.auswahlZeile(grafik, 'stilPaket', 'Shader-Paket / Stil:', [
      ['realistisch', 'Standard'], ['kino', '🎬 Kino'],
      ['fantasy', '✨ Fantasy'], ['duester', '🌑 Düster'],
    ]);
    this.hinweis(grafik, 'Kino: Farbgrading + Vignette + Filmgrain (CSS-Overlay statt Post-Processing, ' +
      'FPS-Wirkung klein). Fantasy: satt + warmes Leuchten (Emissive-Boost statt echtem Bloom – ' +
      'echtes Bloom wäre teurer). Düster: dunkler, entsättigt, kühle Vignette. Standard: neutral.');
    this.auswahlZeile(grafik, 'schattenQualitaet', 'Schatten:', [
      ['aus', 'Aus'], ['niedrig', 'Niedrig 512'], ['mittel', 'Mittel 1024'],
      ['hoch', 'Hoch 2048'], ['ultra', 'Ultra 4096'],
    ]);
    this.schalterZeile(grafik, 'schattenWeich',
      '🌫 Weiche Schattenkanten: an', '🌫 Weiche Schattenkanten: aus');
    this.reglerZeile(grafik, 'schattenReichweite', '🌤 Schattenreichweite', 24, 90, 2, meter);
    this.hinweis(grafik, 'Größere Reichweite = Schatten weiter weg, aber gröber (dieselbe Schattenkarte ' +
      'verteilt sich auf mehr Meter) und etwas mehr Last.');
    this.reglerZeile(grafik, 'sichtweite', '👁 Sichtweite (Objekte/NPCs)', 90, 380, 5, meter);
    this.reglerZeile(grafik, 'floraDichte', '🌿 Flora-Dichte (Gras/Büsche/Blumen)', 0, 2, 0.05, prozent);
    this.hinweis(grafik, 'Nur Anzeige-Streuung, die Map-Daten bleiben unverändert. Beim Ändern streut ' +
      'die Welt kurz neu (kleiner Ruckler möglich).');
    this.reglerZeile(grafik, 'partikelDichte', '✨ Partikel-Dichte', 0, 2, 0.05, prozent);
    this.auswahlZeile(grafik, 'wasserQualitaet', '🌊 Wasser-Qualität:', [
      ['aus', 'Aus (stehend)'], ['niedrig', 'Niedrig'], ['hoch', 'Hoch (Glitzern+Schaum)'],
    ]);
    this.reglerZeile(grafik, 'nebelDichte', '🌫 Nebel-Dichte', 0.4, 1.8, 0.05, prozent);
    this.reglerZeile(grafik, 'fov', '🎥 Sichtfeld (FOV)', 50, 80, 1,
      (v) => `${Math.round(v)}°`);

    // ----- Audio -----
    const audio = seite('audio');
    this.reglerZeile(audio, 'master', '🔊 Master (gesamt)', 0, 1, 0.01, prozent);
    this.reglerZeile(audio, 'musik', '🎵 Musik', 0, 1, 0.01, prozent);
    this.reglerZeile(audio, 'effekte', '⚔ Effekte (Kampf/Schritte)', 0, 1, 0.01, prozent);
    this.reglerZeile(audio, 'ambiente', '🌿 Ambiente (Wind/Vögel/Wellen)', 0, 1, 0.01, prozent);
    this.reglerZeile(audio, 'ui', '🖱 UI (Klicks/Menüs)', 0, 1, 0.01, prozent);
    this.schalterZeile(audio, 'stumm', '🔇 Ton: stumm', '🔊 Ton: an');
    this.hinweis(audio, 'Alle Kanäle getrennt regelbar, Master liegt darüber. Sound gibt es nur im ' +
      'Spiel, der Editor bleibt stumm.');

    // ----- Steuerung -----
    const steuerung = seite('steuerung');
    this.reglerZeile(steuerung, 'maus', '🖱 Maus-Empfindlichkeit X', 0.4, 2, 0.05, prozent);
    this.reglerZeile(steuerung, 'mausY', '🖱 Maus-Empfindlichkeit Y', 0.4, 2, 0.05, prozent);
    this.schalterZeile(steuerung, 'mausYInvertiert',
      '🔃 Maus Y invertiert: an', '🔃 Maus Y invertiert: aus');
    this.reglerZeile(steuerung, 'laufTempo', '🚶 Lauf-Tempo', 0.6, 1.6, 0.05, prozent);
    this.reglerZeile(steuerung, 'sprintTempo', '🏃 Sprint-Tempo (Shift)', 0.6, 1.6, 0.05, prozent);
    this.reglerZeile(steuerung, 'kameraDistanz', '🎥 Kamera-Distanz (Standard)', 5, 16, 0.5,
      (v) => `${v.toFixed(1).replace('.', ',')} m`);
    this.reglerZeile(steuerung, 'kameraMax', '🎥 Kamera-Zoom maximal', 8, 30, 1, meter);
    this.hinweis(steuerung, 'F7 gibt die Maus frei oder fängt sie wieder ein – praktisch, wenn du ' +
      'zwischendurch etwas anderes am PC machen willst, ohne das Spiel zu pausieren. ' +
      'Ein Klick ins Spielfenster fängt die Maus auch wieder.');
    // TOUCH: Handy-Steuerung erklären (erscheint nur auf Touch-Geräten).
    this.hinweis(steuerung, '📱 Handy: Joystick links = laufen (ganz durchdrücken = Sprint), ' +
      'rechts wischen = Kamera (zwei Finger = Zoom). Angriff tippen = leichter Schlag, ' +
      'halten = schwerer Angriff bzw. Bogen spannen. Dazu Ausweichen, Blocken, Springen, ' +
      'E (Sprechen/Tun), Heiltrank und oben Inventar/Charakter/Quest/Karte/PERF/Pause. ' +
      'Querformat spielt sich am besten.');
    el('div', 'controls einstellungen-tasten', steuerung, `
      <div class="controls-titel">Tastenübersicht</div>
      <div class="controls-grid">
        <span><kbd>W A S D</kbd> Laufen</span><span><kbd>Maus</kbd> Kamera (Klick fängt)</span>
        <span><kbd>F7</kbd> Maus frei/fangen</span><span><kbd>Shift</kbd> Sprint · <kbd>Leertaste</kbd> Springen</span>
        <span><kbd>V</kbd> Ansicht wechseln (Third/First Person)</span><span><kbd>E</kbd> Sprechen / Portal</span>
        <span><kbd>Rechtsklick halten</kbd> Zielen / Bogen spannen</span><span><kbd>Linksklick</kbd> Angriff / Schuss</span>
        <span><kbd>Q</kbd> Heiltrank</span><span><kbd>C</kbd> Charakter &amp; Waffe</span>
        <span><kbd>M</kbd> Karte · <kbd>J</kbd> Questlog · <kbd>I</kbd> Inventar</span><span><kbd>ESC</kbd> Pause &amp; Einstellungen</span>
        <span><kbd>B</kbd> Bau-Modus (Bauplatz östlich) · <kbd>Tab/R/X</kbd> Teil/Drehen/Entfernen</span><span><kbd>G/H</kbd> Stadtlager einlagern/entnehmen</span>
        <span><kbd>F2</kbd> Hilfe</span><span><kbd>Rad</kbd> Zoom · <kbd>N</kbd> Zeit · <kbd>L</kbd> Log</span>
      </div>`);

    // ----- HUD -----
    const hudSeite = seite('hud');
    this.schalterZeile(hudSeite, 'hudAn', '🧭 HUD gesamt: an', '🧭 HUD gesamt: aus');
    this.reglerZeile(hudSeite, 'hudSkalierung', '🔎 HUD-Skalierung', 0.8, 1.3, 0.05, prozent);
    this.schalterZeile(hudSeite, 'kompassAn', '🧭 Kompass: an', '🧭 Kompass: aus');
    this.schalterZeile(hudSeite, 'questtrackerAn',
      '📜 Questtracker: an', '📜 Questtracker: aus');
    this.schalterZeile(hudSeite, 'minimapAn', '🗺 Minimap: an', '🗺 Minimap: aus');
    this.auswahlZeile(hudSeite, 'perfDetail', '📊 PERF-Overlay (rechts unter der Minimap):', [
      ['aus', 'Aus'], ['kompakt', 'Kompakt'], ['voll', 'Voll'],
    ]);

    // ----- Tuning / Performance -----
    const tuning = seite('tuning');
    this.auswahlZeile(tuning, 'perfDetail', '📊 PERF-Overlay:', [
      ['aus', 'Aus'], ['kompakt', 'Kompakt'], ['voll', 'Voll'],
    ]);
    this.schalterZeile(tuning, 'drawCallsAn',
      '🧮 Draw-Call-Anzeige: an', '🧮 Draw-Call-Anzeige: aus');
    this.auswahlZeile(tuning, 'fpsLimit', '🎞 FPS-Limit:', [
      [0, 'Aus'], [30, '30'], [60, '60'], [90, '90'], [120, '120'], [144, '144'],
    ]);
    this.hinweis(tuning, 'FPS-Limit deckelt die Bildrate im Spiel-Loop (spart Strom/Wärme). ' +
      'VSync kann eine Webseite nicht selbst schalten – der Browser synchronisiert von sich aus ' +
      'mit deinem Monitor; mehr Bilder als die Monitor-Herzrate zeigt er nicht an.');
    const benchBtn = el('button', 'btn big einstellungen-benchmark', tuning,
      '📊 Benchmark starten') as HTMLButtonElement;
    benchBtn.title = 'Automatische Kamerafahrt durch 8 Messpunkte (ca. 40 Sekunden) mit deinen aktiven Einstellungen';
    benchBtn.onclick = () => {
      this.einstellungenOpen = false;
      this.einstellungenBox.classList.add('hidden');
      this.cb.onBenchmark();
    };
    this.hinweis(tuning, 'Der Benchmark misst mit deinen gerade aktiven Einstellungen und schreibt ' +
      'sie in den Log – so kannst du Presets ehrlich vergleichen.');

    // ----- Spiel -----
    const spiel = seite('spiel');
    el('div', 'admin-label', spiel, 'Sprache: Deutsch (fest)');
    this.schalterZeile(spiel, 'schadenszahlenAn',
      '💥 Schadenszahlen: an', '💥 Schadenszahlen: aus');
    this.reglerZeile(spiel, 'tageslaenge', '🕐 Tageslänge', 5, 60, 1,
      (v) => `${Math.round(v)} Min/Tag`);
    this.auswahlZeile(spiel, 'wetterAuto', '🌦 Auto-Wetterwechsel:', [
      [0, 'Aus'], [10, 'Selten (~10 Min)'], [5, 'Normal (~5 Min)'], [2, 'Oft (~2 Min)'],
    ]);
    this.hinweis(spiel, 'Auto-Wetter läuft nur bei Tageszeit-Automatik. Von Hand gewähltes Wetter ' +
      'unten bleibt, bis der nächste Wechsel fällig ist.');
    this.zeitReihe(spiel);
    this.wetterReihe(spiel);
    this.hinweis(spiel, 'Alle Einstellungen werden auf diesem Gerät gespeichert und wirken sofort – ' +
      'kein Neustart nötig.');

    this.einstellungenAnzeige();
  }

  private partikel(parent: HTMLElement, anzahl: number): void {
    const feld = el('div', 'partikel-feld', parent);
    feld.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < anzahl; i++) {
      const p = el('span', 'partikel', feld);
      const groesse = 2 + Math.random() * 4;
      p.style.left = `${Math.random() * 100}%`;
      p.style.width = `${groesse}px`;
      p.style.height = `${groesse}px`;
      p.style.animationDuration = `${7 + Math.random() * 9}s`;
      p.style.animationDelay = `${-Math.random() * 14}s`;
      p.style.opacity = `${0.25 + Math.random() * 0.6}`;
    }
  }

  private build(): void {
    const r = this.root;

    // Farbgrading-Overlay der Shader-Pakete (Vignette/Filmgrain/Glow,
    // ehrlich CSS statt Post-Processing) + Schadenszahlen-Ebene.
    this.gradingOverlay = el('div', 'grading-overlay stil-realistisch', r);
    this.schadensBox = el('div', 'schadenszahlen', r);

    // Kompass oben Mitte
    const kompass = el('div', 'kompass', r);
    this.kompassBox = kompass;
    const fenster = el('div', 'kompass-fenster', kompass);
    this.kompassBand = el('div', 'kompass-band', fenster);
    const richtungen = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
    // Band dreimal, damit es endlos wirkt; 45° = 90 px
    for (let runde = 0; runde < 3; runde++) {
      for (const name of richtungen) {
        const seg = el('span', `kompass-seg${name === 'N' ? ' nord' : ''}`, this.kompassBand);
        el('span', 'kompass-strich', seg);
        el('span', 'kompass-name', seg, name);
      }
    }
    el('div', 'kompass-zeiger', kompass, '▼');
    // Quest-Marker auf dem Kompass (◆, wandert mit der Zielpeilung)
    this.kompassMarker = el('div', 'kompass-marker hidden', kompass, '◆');
    this.kompassOrt = el('div', 'kompass-ort', kompass, 'Grauwacht');

    // HUD links oben: Stufe, Leben, Erfahrung, Gold
    const hud = el('div', 'hud', r);
    this.hudBox = hud;
    const kopf = el('div', 'hud-kopf', hud);
    this.levelBadge = el('div', 'level-badge', kopf, '1');
    const bars = el('div', 'bars', kopf);
    this.hpBar = el('div', 'bar hp', bars);
    this.hpFill = el('div', 'fill', this.hpBar);
    this.hpText = el('span', 'bar-text', this.hpBar, '❤ 100 / 100');
    // Ausdauer (Kampf): grüner Balken, Blocken/Ausweichen/schwerer Angriff
    const ausdauerBar = el('div', 'bar ausdauer', bars);
    ausdauerBar.style.height = '13px';
    this.ausdauerFill = el('div', 'fill', ausdauerBar);
    this.ausdauerFill.style.background = 'linear-gradient(180deg, #7ed957, #3f8f2a)';
    this.ausdauerFill.style.width = '100%';
    this.ausdauerText = el('span', 'bar-text', ausdauerBar, '⚡ 100');
    this.ausdauerText.style.fontSize = '10px';
    const xp = el('div', 'bar xp', bars);
    this.xpFill = el('div', 'fill', xp);
    this.levelText = el('span', 'bar-text', xp, 'Stufe 1 · 0/100 XP');
    const meta = el('div', 'hud-meta', hud);
    this.goldText = el('span', 'gold-pill', meta, '🪙 0 Gold');
    this.wetterText = el('span', 'wetter-text', meta, '🕐 --:--');
    this.coordsText = el('span', 'coords', hud, '0, 0');

    // Quest-Tracker klein links + Meldungen darunter in EINER Spalte
    // (Fluss-Layout statt fester Positionen: Toasts stehen immer unter
    // dem Tracker und können ihn nie überlappen, egal wie lang er ist).
    const linksStack = el('div', 'links-stack', r);
    this.questBox = el('div', 'quest-tracker', linksStack);
    const qKopf = el('div', 'quest-kopf', this.questBox);
    this.questTitle = el('span', 'quest-title', qKopf, 'Quest');
    el('span', 'quest-taste', qKopf, 'J = Questlog');
    // TOUCH: Quest-Tracker auf dem Handy einklappbar (Knopf per CSS nur
    // auf Touch-Geräten sichtbar, Desktop unverändert). Zustand bleibt.
    const qKlapp = el('button', 'quest-klapp', qKopf, '▾') as HTMLButtonElement;
    qKlapp.type = 'button';
    qKlapp.setAttribute('aria-label', 'Quest-Tracker ein-/ausklappen');
    const qKlappAnwenden = () => {
      const zu = this.questBox.classList.contains('eingeklappt');
      qKlapp.textContent = zu ? '▸' : '▾';
      qKlapp.setAttribute('aria-expanded', String(!zu));
    };
    try {
      if (localStorage.getItem('auralis-neu-quest-eingeklappt') === '1') {
        this.questBox.classList.add('eingeklappt');
      }
    } catch { /* egal */ }
    qKlappAnwenden();
    qKlapp.onclick = () => {
      const zu = this.questBox.classList.toggle('eingeklappt');
      try {
        localStorage.setItem('auralis-neu-quest-eingeklappt', zu ? '1' : '0');
      } catch { /* egal */ }
      qKlappAnwenden();
    };
    this.questText = el('div', 'quest-text', this.questBox, '');
    this.questZiel = el('div', 'quest-ziel hidden', this.questBox, '');
    this.questFortschritt = el('div', 'quest-fortschritt hidden', this.questBox);
    this.questFill = el('div', 'quest-fill', this.questFortschritt);
    this.toasts = el('div', 'toasts', linksStack);

    // Minimap rechts oben + Perf darunter
    const right = el('div', 'right-stack', r);
    this.rightStack = right;
    this.minimap = document.createElement('canvas');
    this.minimap.width = 148; this.minimap.height = 148;
    this.minimap.className = 'minimap';
    this.minimap.title = 'Karte öffnen (M)';
    this.minimap.onclick = () => this.showGebiete(true);
    right.appendChild(this.minimap);
    this.perfBox = el('div', 'perf', right, 'PERF …');

    // Quest-Navi: Richtungs-Pfeil am Bildschirmrand + Ziel-Marke in der Welt
    this.naviPfeil = el('div', 'navi-pfeil hidden', r);
    this.naviPfeilZeichen = el('span', 'navi-pfeil-zeichen', this.naviPfeil, '➤');
    this.naviPfeilText = el('span', 'navi-pfeil-text', this.naviPfeil, '');
    this.naviMarke = el('div', 'navi-marke hidden', r, '');
    this.promptBox = el('div', 'prompt hidden', r);
    // Fadenkreuz: vier Linien + Punkt + Lade-Ring + Treffer-X.
    // Standard unsichtbar, bis main per setFadenkreuz meldet.
    this.crosshairBox = el('div', 'crosshair', r);
    this.crosshairBox.setAttribute('aria-hidden', 'true');
    this.crosshairBox.style.display = 'none';
    this.crosshairBox.style.setProperty('--ladung', '0');
    el('span', 'crosshair-ring', this.crosshairBox);
    el('span', 'crosshair-linie oben', this.crosshairBox);
    el('span', 'crosshair-linie unten', this.crosshairBox);
    el('span', 'crosshair-linie links', this.crosshairBox);
    el('span', 'crosshair-linie rechts', this.crosshairBox);
    el('span', 'crosshair-punkt', this.crosshairBox);
    el('span', 'crosshair-treffer t1', this.crosshairBox);
    el('span', 'crosshair-treffer t2', this.crosshairBox);

    // Dienst-Schilder (Strand B): naechste Schmiede/Lager/Schneiderei
    // als kleine Schilder unten links mit Richtungs-Pfeil + Entfernung.
    // Aktualisiert sich aus setKartenSpieler/setKompass (main meldet laufend).
    this.schilderBox = el('div', 'dienst-schilder', r);
    this.schilderBox.setAttribute('aria-label', 'Nahe Dienste in der Stadt');
    for (let i = 0; i < 3; i++) {
      const box = el('button', 'dienst-schild hidden', this.schilderBox) as HTMLButtonElement;
      const pfeil = el('span', 'dienst-schild-pfeil', box, '➤');
      const text = el('span', 'dienst-schild-text', box, '');
      box.title = 'Klick: Weg per Kompass zeigen';
      this.schildChips.push({ box, pfeil, text });
    }

    // Aktionsleiste unten Mitte: die wichtigsten Fenster als Knoepfe
    // mit Taste + Tooltip (modernes HUD, kurze Wege, auch mit Maus).
    this.hotbarBox = el('div', 'hotbar', r);
    const hotbarAktionen: { icon: string; label: string; taste: string; klick: () => void }[] = [
      { icon: '🎒', label: 'Inventar', taste: 'I', klick: () => this.hudAktion('inventar') },
      { icon: '🧍', label: 'Charakter', taste: 'C', klick: () => this.hudAktion('charakter') },
      { icon: '🗺', label: 'Karte', taste: 'M', klick: () => this.showGebiete(true) },
      { icon: '📜', label: 'Questlog', taste: 'J', klick: () => this.showQuestlog(true) },
      { icon: '🏠', label: 'Bauen', taste: 'B', klick: () => this.hudAktion('bauen') },
      { icon: '🧪', label: 'Heiltrank', taste: 'Q', klick: () => this.hudAktion('heiltrank') },
      { icon: '⚒', label: 'Berufe', taste: '', klick: () => this.showBerufe() },
      { icon: '❓', label: 'Hilfe', taste: 'F2', klick: () => this.showHilfe() },
    ];
    for (const a of hotbarAktionen) {
      const b = el('button', 'hotbar-knopf', this.hotbarBox) as HTMLButtonElement;
      b.innerHTML = `<span class="hotbar-icon" aria-hidden="true">${a.icon}</span>` +
        `<span class="hotbar-label">${a.label}</span>` +
        (a.taste ? `<kbd class="hotbar-taste">${a.taste}</kbd>` : '');
      b.dataset.tooltip = a.taste ? `${a.label} (${a.taste})` : a.label;
      b.setAttribute('aria-label', b.dataset.tooltip);
      b.onclick = a.klick;
    }

    // Kampf-Fähigkeiten 1/2/3 über der Hotbar (Cooldown als Abdunklung
    // von oben + Sekunden-Zahl). Knöpfe sind klick-/touchbar.
    this.kampfBox = el('div', 'kampf-leiste', r);
    this.kampfBox.style.cssText = 'position:absolute;left:50%;bottom:86px;'
      + 'transform:translateX(-50%);display:flex;flex-direction:column;'
      + 'align-items:center;gap:3px;z-index:5;pointer-events:none;'
      + 'font-family:inherit;text-shadow:0 1px 3px #000';
    this.kampfWaffe = el('div', 'kampf-waffe', this.kampfBox, '');
    this.kampfWaffe.style.cssText = 'font-size:11px;font-weight:700;color:#ffe9b0;'
      + 'background:rgba(9,10,12,.66);border:1px solid rgba(176,141,74,.4);'
      + 'border-radius:999px;padding:1px 10px';
    const kampfReihe = el('div', 'kampf-reihe', this.kampfBox);
    kampfReihe.style.cssText = 'display:flex;gap:6px';
    for (let i = 0; i < 3; i++) {
      const knopf = el('button', 'kampf-slot', kampfReihe) as HTMLButtonElement;
      knopf.style.cssText = 'position:relative;width:62px;min-height:54px;'
        + 'display:flex;flex-direction:column;align-items:center;gap:0;'
        + 'padding:4px 2px 3px;cursor:pointer;color:#f2e7cf;overflow:hidden;'
        + 'background:linear-gradient(180deg,rgba(20,24,30,.88),rgba(9,10,12,.88));'
        + 'border:1px solid rgba(201,162,39,.65);border-radius:8px;font:inherit;'
        + 'pointer-events:auto;box-shadow:0 6px 18px rgba(0,0,0,.45)';
      const icon = el('span', 'kampf-icon', knopf, '⚔️');
      icon.style.cssText = 'font-size:19px;line-height:1.15';
      const name = el('span', 'kampf-name', knopf, '');
      name.style.cssText = 'font-size:9.5px;font-weight:700;line-height:1.15;'
        + 'max-width:58px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      const taste = el('kbd', 'kampf-taste', knopf, String(i + 1));
      taste.style.cssText = 'position:absolute;top:2px;left:4px;font-size:10px;'
        + 'font-weight:800;color:#ffd75e';
      const overlay = el('span', 'kampf-cd-overlay', knopf);
      overlay.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:0%;'
        + 'background:rgba(4,6,10,.72);pointer-events:none';
      const cd = el('span', 'kampf-cd', knopf, '');
      cd.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;'
        + 'justify-content:center;font-size:17px;font-weight:800;color:#fff;'
        + 'pointer-events:none';
      const index = i;
      knopf.onclick = () => this.cb.onFaehigkeit?.(index);
      this.kampfSlots.push({ knopf, icon, name, cd, overlay });
    }

    // Debug-Log
    this.logBox = el('div', 'log-panel hidden', r);
    el('div', 'panel-title', this.logBox, 'Debug-Log (L)');
    this.logBody = el('div', 'log-body', this.logBox);

    // Dialog
    this.dialogBox = el('div', 'dialog hidden', r);
    this.dialogName = el('div', 'dialog-name', this.dialogBox);
    this.dialogText = el('div', 'dialog-text', this.dialogBox);
    const dlgBtn = el('button', 'btn', this.dialogBox, 'Weiter (E)') as HTMLButtonElement;
    dlgBtn.onclick = () => this.cb.onDialogClose();

    // Cutscene-Dialog v1.5.0: Letterbox, Mehrsprecher, Entscheidungen
    this.szeneBox = el('div', 'szene hidden', r);
    el('div', 'szene-balken oben', this.szeneBox);
    const szeneInhalt = el('div', 'szene-inhalt', this.szeneBox);
    this.szeneName = el('div', 'szene-name', szeneInhalt);
    this.szeneText = el('div', 'szene-text', szeneInhalt);
    this.szeneWahl = el('div', 'szene-wahl hidden', szeneInhalt);
    const szeneBtns = el('div', 'szene-btns', szeneInhalt);
    this.szeneWeiter = el('button', 'btn', szeneBtns, 'Weiter (E)') as HTMLButtonElement;
    this.szeneWeiter.onclick = () => this.szeneWeiterKlick();
    const szeneSkip = el('button', 'btn small', szeneBtns, 'Überspringen') as HTMLButtonElement;
    szeneSkip.onclick = () => { this.szeneIndex = this.szeneZeilen.length - 1; this.szeneWeiterKlick(); };
    el('div', 'szene-balken unten', this.szeneBox);

    // Inventar (v1.0.0): Ausrüstung + Stats oben, Raster mit
    // Seltenheitsfarben, Detail/Vergleich darunter, Materialien, Gold.
    // Neue Bereiche mit Inline-Styles (style.css gehört einem anderen Strang).
    this.invBox = el('div', 'panel inventory hidden', r);
    this.invBox.style.width = 'min(700px, 96vw)';
    this.invBox.style.maxHeight = '90vh';
    this.invBox.style.overflowY = 'auto';
    const invKopf = el('div', 'panel-kopf', this.invBox);
    el('div', 'panel-title', invKopf, '🎒 Inventar');
    el('span', 'panel-taste', invKopf, 'I schließt · Klick = ausrüsten/benutzen');
    // TOUCH: Schließen-Knopf (per CSS nur auf Touch sichtbar, sonst I/ESC).
    const invZu = el('button', 'btn small touch-panel-zu', invKopf, '✕ Schließen') as HTMLButtonElement;
    invZu.onclick = () => this.hideInventar();
    const invLegende = el('div', 'inv-legende', this.invBox);
    invLegende.innerHTML =
      '<span class="inv-legende-text">Oben: Ausrüstung (Klick = ablegen) · ' +
      'Raster: Klick = ausrüsten/benutzen · Darüberfahren = Details + Vergleich</span>' +
      Object.values(SELTENHEITEN).map((info) =>
        `<span class="hilfe-chip" style="border-color:${info.farbe};color:${info.farbe}">${info.label}</span>`).join('');
    this.invAusruestung = el('div', 'inv-ausruestung', this.invBox);
    this.invAusruestung.style.cssText =
      'display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:10px';
    this.invStats = el('div', 'inv-stats', this.invBox);
    this.invStats.style.cssText =
      'display:flex;flex-wrap:wrap;gap:6px 14px;padding:9px 12px;margin-bottom:10px;' +
      'border-radius:10px;background:rgba(255,255,255,.05);' +
      'border:1px solid rgba(201,162,39,.35);font-size:14.5px;font-weight:700';
    this.invBody = el('div', 'inv-grid', this.invBox);
    this.invDetail = el('div', 'inv-detail', this.invBox);
    this.invDetail.style.cssText =
      'margin-top:10px;padding:10px 12px;border-radius:10px;min-height:64px;' +
      'background:rgba(8,10,14,.55);border:1px solid rgba(255,255,255,.14);' +
      'font-size:14px;line-height:1.45;color:#e8e0cc';
    this.invMaterial = el('div', 'inv-material', this.invBox);
    this.invMaterial.style.cssText =
      'display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;font-size:13.5px';
    this.invGold = el('div', 'inv-gold', this.invBox, '');

    // Questlog (J)
    this.questlogBox = el('div', 'panel questlog hidden', r);
    const qlKopf = el('div', 'panel-kopf', this.questlogBox);
    el('div', 'panel-title', qlKopf, '📜 Questlog');
    el('span', 'panel-taste', qlKopf, 'Klick = Quest verfolgen · J schließt');
    // TOUCH: Schließen-Knopf (per CSS nur auf Touch sichtbar, sonst J/ESC).
    const qlZu = el('button', 'btn small touch-panel-zu', qlKopf, '✕ Schließen') as HTMLButtonElement;
    qlZu.onclick = () => this.showQuestlog(false);
    this.questlogBody = el('div', 'questlog-body', this.questlogBox);

    // Admin
    this.adminBox = el('div', 'panel admin hidden', r);
    el('div', 'panel-title', this.adminBox, 'Admin (F1)');
    this.adminInfo = el('div', 'admin-info', this.adminBox);
    const flyBtn = el('button', 'btn small', this.adminBox, 'Fliegen an/aus (F)') as HTMLButtonElement;
    flyBtn.onclick = () => this.cb.onToggleFly();
    const gebieteBtn = el('button', 'btn small', this.adminBox, '🗺 Karte (M)') as HTMLButtonElement;
    gebieteBtn.onclick = () => this.showGebiete(true);
    el('div', 'admin-label', this.adminBox, 'Teleport:');
    this.adminSpots = el('div', 'admin-spots', this.adminBox);
    this.zeitReihe(this.adminBox);
    this.wetterReihe(this.adminBox);

    // Hauptmenü
    this.menuBox = el('div', 'menu menu-haupt', r);
    el('div', 'menu-verlauf', this.menuBox);
    this.partikel(this.menuBox, 42);
    const menuInhalt = el('div', 'menu-inhalt', this.menuBox);
    el('div', 'menu-ornament', menuInhalt, '✦ ─── ✦ ─── ✦');
    el('div', 'menu-title', menuInhalt, 'AURALIS');
    el('div', 'menu-sub', menuInhalt, 'Eine Welt: Grauwacht · Eichenwald · Salzbucht');
    el('div', 'menu-version', menuInhalt, `Version ${SPIEL_VERSION} · Lokaler Modus`);
    this.menuCharakterSlots = el('div', 'charakter-slots', menuInhalt);
    const play = el('button', 'btn big btn-spielen', menuInhalt, '▶ Spielen') as HTMLButtonElement;
    play.onclick = () => this.cb.onPlay();
    const karteMenu = el('button', 'btn big', menuInhalt, '🗺 Karte & Reise (M)') as HTMLButtonElement;
    karteMenu.onclick = () => this.showGebiete(true);
    const benchmarkMenu = el('button', 'btn big', menuInhalt, '📊 Benchmark') as HTMLButtonElement;
    benchmarkMenu.title = 'Durchgehender Kamera-Flug über die ganze Welt mit Kampf-/Wetter-/Effekt-Tests (ca. 90 Sekunden), ' +
      'danach detaillierter Log zum Kopieren';
    benchmarkMenu.onclick = () => this.cb.onBenchmark();
    const einstellungenMenu = el('button', 'btn big', menuInhalt, '⚙ Einstellungen') as HTMLButtonElement;
    einstellungenMenu.title = 'Grafik, Audio, Steuerung, HUD, Tuning und Spiel – alles sofort wirksam';
    einstellungenMenu.onclick = () => this.showEinstellungen('menu');
    const hilfeMenu = el('button', 'btn big', menuInhalt, '❓ Hilfe – Stadt, Inventar, Bauen, Berufe') as HTMLButtonElement;
    hilfeMenu.title = 'Alles erklärt: Dienste in der Stadt, Inventar, Bauplatz, Berufe (F2)';
    hilfeMenu.onclick = () => this.showHilfe();
    const berufeMenu = el('button', 'btn big', menuInhalt, '⚒ Berufe') as HTMLButtonElement;
    berufeMenu.title = 'Schmieden, Schneidern, Holzfällen, Bergbau, Sammeln, Bauen – Stufen und Orte';
    berufeMenu.onclick = () => this.showBerufe();
    const changelogMenu = el('button', 'btn big', menuInhalt,
      `📜 Changelog – was ist neu in v${SPIEL_VERSION}?`) as HTMLButtonElement;
    changelogMenu.title = 'Alle Änderungen der letzten Versionen ansehen';
    changelogMenu.onclick = () => this.showChangelog();
    const editor = el('a', 'btn big link', menuInhalt, '🛠 Editor öffnen') as HTMLAnchorElement;
    editor.href = 'editor.html';
    this.menuLoginSlot = el('div', 'menu-login-slot', menuInhalt);
    el('div', 'controls', menuInhalt, `
      <div class="controls-titel">Steuerung</div>
      <div class="controls-grid">
        <span><kbd>W A S D</kbd> Laufen</span><span><kbd>Maus</kbd> Kamera (Klick fängt)</span>
        <span><kbd>F7</kbd> Maus frei/fangen</span><span><kbd>Shift</kbd> Sprint · <kbd>Leertaste</kbd> Springen</span>
        <span><kbd>V</kbd> Ansicht wechseln (Third/First Person)</span><span><kbd>E</kbd> Sprechen / Portal</span>
        <span><kbd>Rechtsklick halten</kbd> Zielen / Bogen spannen</span><span><kbd>Linksklick</kbd> Angriff / Schuss</span>
        <span><kbd>Q</kbd> Heiltrank</span><span><kbd>C</kbd> Charakter &amp; Waffe</span>
        <span><kbd>M</kbd> Karte · <kbd>J</kbd> Questlog · <kbd>I</kbd> Inventar</span><span><kbd>ESC</kbd> Pause &amp; Einstellungen</span>
        <span><kbd>Rad</kbd> Zoom</span><span><kbd>N</kbd> Zeit · <kbd>L</kbd> Log</span>
      </div>`);

    // ESC-Menü: Pause + Einstellungen
    this.escBox = el('div', 'menu hidden', r);
    el('div', 'menu-verlauf', this.escBox);
    const escInhalt = el('div', 'menu-inhalt', this.escBox);
    el('div', 'menu-title small-title', escInhalt, 'Pause');
    el('div', 'menu-sub small-sub', escInhalt, `Auralis · Version ${SPIEL_VERSION}`);
    const resume = el('button', 'btn big btn-spielen', escInhalt, '▶ Weiter spielen') as HTMLButtonElement;
    resume.onclick = () => this.cb.onResume();
    const karteEsc = el('button', 'btn big', escInhalt, '🗺 Karte & Reise (M)') as HTMLButtonElement;
    karteEsc.onclick = () => { this.showEsc(false); this.showGebiete(true); };
    const questEsc = el('button', 'btn big', escInhalt, '📜 Questlog (J)') as HTMLButtonElement;
    questEsc.onclick = () => { this.showEsc(false); this.showQuestlog(true); };

    const einstellungenEsc = el('button', 'btn big', escInhalt, '⚙ Einstellungen') as HTMLButtonElement;
    einstellungenEsc.title = 'Grafik, Audio, Steuerung, HUD, Tuning und Spiel – alles sofort wirksam';
    einstellungenEsc.onclick = () => { this.showEsc(false); this.showEinstellungen('esc'); };

    const hilfeEsc = el('button', 'btn big', escInhalt, '❓ Hilfe (F2)') as HTMLButtonElement;
    hilfeEsc.onclick = () => { this.showEsc(false); this.showHilfe(); };
    const berufeEsc = el('button', 'btn big', escInhalt, '⚒ Berufe') as HTMLButtonElement;
    berufeEsc.onclick = () => { this.showEsc(false); this.showBerufe(); };
    const toMenu = el('button', 'btn big', escInhalt, 'Hauptmenü') as HTMLButtonElement;
    toMenu.onclick = () => this.cb.onMainMenu();

    this.buildEinstellungen(r);

    // Karte (M): Canvas + Reisepunkte-Liste
    this.gebieteBox = el('div', 'panel gebiete hidden', r);
    const karteKopf = el('div', 'panel-kopf', this.gebieteBox);
    el('div', 'panel-title', karteKopf, '🗺 Karte von Auralis');
    el('span', 'panel-taste', karteKopf, 'M schließt · Ort anklicken = reisen');
    const karteLayout = el('div', 'karte-layout', this.gebieteBox);
    const karteLinks = el('div', 'karte-links', karteLayout);
    this.karteCanvas = document.createElement('canvas');
    this.karteCanvas.width = 420;
    this.karteCanvas.height = 660;
    this.karteCanvas.className = 'karte-canvas';
    karteLinks.appendChild(this.karteCanvas);
    this.karteInfo = el('div', 'karte-info', karteLinks,
      'Du bist der goldene Pfeil. Klicke einen Ort an, um dorthin zu reisen.');
    const karteRechts = el('div', 'karte-rechts', karteLayout);
    el('div', 'admin-label', karteRechts, 'Reisepunkte:');
    this.gebieteListe = el('div', 'gebiete-liste', karteRechts);
    el('div', 'gebiete-hinweis', karteRechts,
      'Alles liegt in einer Welt – du kannst überall zu Fuß hin. ' +
      'Reisepunkte bringen dich nur schneller ans Ziel. Der Keller ist eine eigene Instanz unter der Taverne.');
    el('div', 'admin-label', karteRechts, 'Dienste (Schmiede · Lager · Schneiderei …):');
    this.karteDienste = el('div', 'karte-dienste', karteRechts);
    el('div', 'karte-legende', karteRechts,
      '⚒ Schmiede (Waffe nur dort) · 📦 Stadtlager (G/H) · 🧵 Schneiderei · ' +
      '🪞 Spiegeltisch (Aussehen) · 🏠 dein Bauplatz. „Weg zeigen“ setzt die Kompass-Marke.');
    const gebieteClose = el('button', 'btn small', karteRechts, 'Schließen (M)') as HTMLButtonElement;
    gebieteClose.onclick = () => { this.showGebiete(false); this.cb.onGebieteClose(); };
    this.karteCanvas.addEventListener('click', (ev) => this.karteKlick(ev));
    this.karteCanvas.addEventListener('mousemove', (ev) => this.karteHoverPruefen(ev));
    this.karteCanvas.addEventListener('mouseleave', () => {
      this.karteHover = null;
      this.karteZeichnen();
    });

    this.mouseHint = el('div', 'mouse-hint hidden', r, '🖱 F7 = Maus frei/fangen');

    // KEIN Ladescreen (Strand B): Die Welt baut sich sichtbar auf, die UI
    // zeigt nur eine kleine Fortschritts-Karte unten links und blockiert
    // nichts (pointer-events: none). showLoading/hideLoading bleiben API.
    this.loadingBox = el('div', 'loading welt-aufbau hidden', r);
    this.loadingBox.setAttribute('role', 'status');
    this.loadingBox.setAttribute('aria-live', 'polite');
    const ladeInhalt = el('div', 'lade-inhalt', this.loadingBox);
    const ladeKopf = el('div', 'lade-kopf', ladeInhalt);
    el('span', 'lade-ring', ladeKopf);
    el('span', 'loading-title', ladeKopf, 'Die Welt baut sich auf …');
    const track = el('div', 'load-track', ladeInhalt);
    this.loadBar = el('div', 'load-bar', track);
    const ladeZeile = el('div', 'lade-zeile', ladeInhalt);
    this.loadText = el('span', 'load-text', ladeZeile, '');
    this.loadProzent = el('span', 'load-prozent', ladeZeile, '0 %');
    this.loadTipp = el('div', 'lade-tipp', ladeInhalt, LADE_TIPPS[0]);
    this.errorBox = el('div', 'error-box hidden', r);

    // Benchmark: Fortschrittsanzeige (während der Kamerafahrt, unten
    // mittig, damit die Welt sichtbar bleibt) + großer Ergebnis-Screen.
    this.benchBox = el('div', 'benchmark hidden', r);
    this.benchLauf = el('div', 'bench-lauf', this.benchBox);
    this.benchTitel = el('div', 'bench-titel', this.benchLauf, '📊 Benchmark läuft …');
    this.benchPunkt = el('div', 'bench-punkt', this.benchLauf, '');
    this.benchPhase = el('div', 'bench-phase', this.benchLauf, '');
    const benchTrack = el('div', 'bench-track', this.benchLauf);
    this.benchBar = el('div', 'bench-bar', benchTrack);
    const benchZeile = el('div', 'bench-zeile', this.benchLauf);
    this.benchFps = el('span', 'bench-fps', benchZeile, '');
    const benchAbbrechen = el('button', 'btn small bench-abbrechen', benchZeile,
      '✕ Abbrechen (ESC)') as HTMLButtonElement;
    benchAbbrechen.onclick = () => this.cb.onBenchmarkCancel();

    this.benchErgebnis = el('div', 'bench-ergebnis hidden', this.benchBox);
    const benchKopfZeile = el('div', 'panel-kopf', this.benchErgebnis);
    el('div', 'panel-title bench-ergebnis-titel', benchKopfZeile, '📊 Benchmark-Ergebnis');
    el('span', 'panel-taste', benchKopfZeile, 'Log unten kopieren oder als .txt laden');
    this.benchKopf = el('div', 'bench-kopf', this.benchErgebnis);
    this.benchTabelle = el('div', 'bench-tabelle-wrap', this.benchErgebnis);
    this.benchSystem = el('div', 'bench-system', this.benchErgebnis);
    el('div', 'admin-label', this.benchErgebnis, 'Detaillierter Log (zum Arbeiten / Weitergeben):');
    this.benchLog = document.createElement('textarea');
    this.benchLog.className = 'bench-log';
    this.benchLog.readOnly = true;
    this.benchLog.spellcheck = false;
    this.benchLog.setAttribute('aria-label', 'Benchmark-Log');
    this.benchErgebnis.appendChild(this.benchLog);
    const benchButtons = el('div', 'bench-buttons', this.benchErgebnis);
    const kopieren = el('button', 'btn bench-kopieren', benchButtons,
      '📋 Log kopieren') as HTMLButtonElement;
    kopieren.onclick = () => { void this.benchmarkLogKopieren(); };
    const herunterladen = el('button', 'btn', benchButtons,
      '⬇ Log als .txt herunterladen') as HTMLButtonElement;
    herunterladen.onclick = () => this.benchmarkLogHerunterladen();
    const schliessen = el('button', 'btn', benchButtons,
      'Schließen (Hauptmenü)') as HTMLButtonElement;
    schliessen.onclick = () => this.hideBenchmark();
    this.benchKopiert = el('div', 'bench-kopiert', this.benchErgebnis, '');

    // Strand B: Hilfe / Berufe / Tutorial (eigene Module, hier verdrahtet)
    this.hilfePanel = new HilfePanel();
    this.berufePanel = new BerufePanel();
    this.tutorialPanel = new Tutorial();
    this.hilfePanel.setCallbacks({
      onWegZeigen: (ort) => this.dienstWegZeigen(ort),
      onTutorialNeu: () => this.tutorialPanel.neuStarten(),
      onBerufeOeffnen: () => this.showBerufe(),
    });
    this.berufePanel.setCallbacks({
      onWegZeigen: (dienstId) => {
        const ort = dienstOrt(dienstId);
        if (ort) { this.berufePanel.hide(); this.dienstWegZeigen(ort); }
      },
    });
    this.tutorialPanel.setOnFertig(() =>
      this.toast('✅ Tutorial geschafft! Hilfe gibt es jederzeit mit F2.'));
    r.append(this.hilfePanel.element, this.berufePanel.element, this.tutorialPanel.element);

    // Changelog-Panel (v1.7.0): aus dem Hauptmenü, neueste zuerst.
    this.changelogBox = el('div', 'panel changelog hidden', r);
    const clKopf = el('div', 'panel-kopf', this.changelogBox);
    el('div', 'panel-title', clKopf, '📜 Changelog – was hat sich verändert?');
    el('span', 'panel-taste', clKopf, `Aktuell: v${SPIEL_VERSION}`);
    const clBody = el('div', 'changelog-body', this.changelogBox);
    for (const e of CHANGELOG) {
      const block = el('section', 'changelog-eintrag', clBody);
      el('h3', 'changelog-version', block, `v${e.version} · ${e.datum} – ${e.titel}`);
      const ul = el('ul', 'changelog-punkte', block);
      for (const p of e.punkte) el('li', '', ul, p);
    }
    const clZu = el('button', 'btn big changelog-zu', this.changelogBox,
      'Schließen') as HTMLButtonElement;
    clZu.onclick = () => this.hideChangelog();
    this.karteDiensteZeichnen();
  }

  // ---------- Strand B: Hilfe / Berufe / Tutorial / Dienste ----------
  get hilfeOpen(): boolean { return this.hilfePanel?.open ?? false; }
  get berufeOpen(): boolean { return this.berufePanel?.open ?? false; }

  showHilfe(reiter: HilfeReiter = 'start'): void {
    this.berufePanel.hide();
    this.hilfePanel.setSpielerPos(this.spielerKarte.x, this.spielerKarte.z);
    this.hilfePanel.show(reiter);
  }
  hideHilfe(): void { this.hilfePanel.hide(); }
  toggleHilfe(reiter: HilfeReiter = 'start'): void {
    if (this.hilfePanel.open) this.hilfePanel.hide(); else this.showHilfe(reiter);
  }

  showChangelog(): void {
    this.changelogOpen = true;
    this.changelogBox.classList.remove('hidden');
  }
  hideChangelog(): void {
    this.changelogOpen = false;
    this.changelogBox.classList.add('hidden');
  }

  showBerufe(stand?: BerufeStand): void {
    this.hilfePanel.hide();
    this.berufePanel.show(stand);
  }
  hideBerufe(): void { this.berufePanel.hide(); }
  /** Berufs-Stand aus dem Spiel melden (Hook fuer main.ts). */
  setBerufe(stand: BerufeStand): void { this.berufePanel.setStand(stand); }
  /** Berufs-XP melden; Toast bei Stufenaufstieg (Hook fuer main.ts). */
  berufXp(id: BerufId, xp: number): void {
    const r = this.berufePanel.xpDazu(id, xp);
    if (r.stufeNachher > r.stufeVorher) {
      this.toast(`⚒ Beruf aufgestiegen: Stufe ${r.stufeNachher}! (Berufe-Panel ansehen)`);
    }
  }

  /** Tutorial beim Spielstart zeigen, wenn noch nicht abgeschlossen. */
  startTutorial(): boolean { return this.tutorialPanel.startWennNeu(); }
  tutorialNeuStarten(): void { this.tutorialPanel.neuStarten(); }
  /** Spiel-Ereignis ans Tutorial melden (Hook fuer main.ts). */
  tutorialEreignis(id: TutorialEreignis): void { this.tutorialPanel.ereignis(id); }

  private hudAktion(aktion: 'inventar' | 'charakter' | 'bauen' | 'heiltrank'): void {
    if (this.cb.onHudAktion) { this.cb.onHudAktion(aktion); return; }
    const taste = { inventar: 'I', charakter: 'C', bauen: 'B', heiltrank: 'Q' }[aktion];
    this.toast(`Taste ${taste} benutzen (Knopf wird vom Spiel verdrahtet).`);
  }

  /**
   * Weg zu einem Dienst zeigen: Kompass-Marke + Rand-Pfeil + Karten-Ziel.
   * Kein Teleport – gelaufen wird zu Fuss, Ankunft meldet setKartenSpieler.
   */
  dienstWegZeigen(ort: DienstOrt): void {
    this.dienstZiel = ort;
    this.setKartenZiel({ x: ort.x, z: ort.z, label: ort.name });
    this.dienstNaviAktualisieren();
    this.toast(`🧭 ${wegText(this.spielerKarte.x, this.spielerKarte.z, ort)} – ${ort.weg}`);
    this.cb.onDienstWeg?.(ort);
  }

  dienstWegZeigenNachId(id: string): void {
    const ort = dienstOrt(id);
    if (ort) this.dienstWegZeigen(ort);
  }

  private dienstNaviAktualisieren(): void {
    const ort = this.dienstZiel;
    if (!ort) return;
    const dist = entfernung(this.spielerKarte.x, this.spielerKarte.z, ort);
    if (dist <= 7) {
      this.dienstZiel = null;
      this.setNavi(null);
      this.setKartenZiel(null);
      this.toast(`📍 ${ort.icon} ${ort.name} – du bist da! ${ort.taste ?? ''}`.trim());
      if (ort.art === 'schmiede') this.tutorialEreignis('schmiede');
      if (ort.art === 'lager') this.tutorialEreignis('lager');
      if (ort.art === 'bauplatz') this.tutorialEreignis('bauen');
      return;
    }
    this.setNavi({
      bearingGrad: peilungGrad(this.spielerKarte.x, this.spielerKarte.z, ort),
      dist, label: ort.name,
    });
  }

  /** Dienst-Liste in der grossen Karte (Entfernung ab Spieler). */
  private karteDiensteZeichnen(): void {
    if (!this.karteDienste) return;
    this.karteDienste.innerHTML = '';
    let stadt = '';
    for (const ort of DIENSTE) {
      if (ort.stadt !== stadt) {
        stadt = ort.stadt;
        el('div', 'karte-dienst-stadt', this.karteDienste, stadt);
      }
      const b = el('button', 'btn small karte-dienst', this.karteDienste) as HTMLButtonElement;
      b.innerHTML = `<span>${ort.icon} ${ort.name}</span>` +
        `<span class="karte-dienst-dist">${Math.round(entfernung(this.spielerKarte.x, this.spielerKarte.z, ort))} m</span>`;
      b.title = `${ort.beschreibung} Klick: Weg zeigen (kein Teleport).`;
      b.onclick = () => { this.showGebiete(false); this.cb.onGebieteClose(); this.dienstWegZeigen(ort); };
    }
  }

  /**
   * Schilder unten links: bis zu 3 naechste Dienste in 160 m, Pfeil
   * relativ zur Blickrichtung. DOM-Pool, nur Text/Transform aktualisieren.
   */
  private schilderAktualisieren(): void {
    if (!this.schilderBox) return;
    const sichtbar = this.einstellungen.hudAn && !this.spielerKarte.imKeller;
    const nahe = sichtbar
      ? naechsteDienste(this.spielerKarte.x, this.spielerKarte.z,
          { maxEntfernung: 160, anzahl: 3 })
      : [];
    const cache = nahe.map((n) => `${n.ort.id}:${Math.round(n.dist)}`).join('|')
      + `@${Math.round(this.kompassGrad)}`;
    if (cache === this.schilderTextCache) return;
    this.schilderTextCache = cache;
    this.schildChips.forEach((chip, i) => {
      const eintrag = nahe[i];
      if (!eintrag) { chip.box.classList.add('hidden'); return; }
      const { ort, dist } = eintrag;
      chip.box.classList.remove('hidden');
      chip.box.style.setProperty('--dienst-farbe', ort.farbe);
      const rel = ((peilungGrad(this.spielerKarte.x, this.spielerKarte.z, ort)
        - this.kompassGrad + 540) % 360) - 180;
      chip.pfeil.style.transform = `rotate(${rel - 90}deg)`;
      chip.text.textContent = dist <= 7
        ? `${ort.icon} ${ort.name} – hier!`
        : `${ort.icon} ${ort.name} · ${Math.round(dist)} m`;
      chip.box.onclick = () => this.dienstWegZeigen(ort);
    });
  }

  // ---------- Updates ----------
  setStats(hp: number, maxHp: number, xp: number, xpNext: number, level: number, gold: number): void {
    this.hpFill.style.width = `${Math.max(0, (hp / maxHp) * 100)}%`;
    this.hpText.textContent = `❤ ${Math.ceil(hp)} / ${maxHp}`;
    this.hpBar.classList.toggle('niedrig', hp / maxHp < 0.3);
    this.xpFill.style.width = `${Math.min(100, (xp / xpNext) * 100)}%`;
    this.levelText.textContent = `Stufe ${level} · ${xp}/${xpNext} XP`;
    this.levelBadge.textContent = String(level);
    this.goldText.textContent = `🪙 ${gold} Gold`;
  }
  /** Kampf-HUD aktualisieren: Ausdauer-Balken + Fähigkeiten/Cooldowns. */
  setKampf(info: KampfHudInfo): void {
    if (!this.ausdauerFill) return;
    const anteil = info.maxAusdauer > 0
      ? Math.max(0, Math.min(1, info.ausdauer / info.maxAusdauer)) : 0;
    this.ausdauerFill.style.width = `${anteil * 100}%`;
    this.ausdauerFill.style.background = info.gebrochen
      ? 'linear-gradient(180deg, #e0564b, #a52a24)'
      : anteil < 0.35
        ? 'linear-gradient(180deg, #e8c33c, #b8860b)'
        : 'linear-gradient(180deg, #7ed957, #3f8f2a)';
    this.ausdauerText.textContent = info.gebrochen
      ? '⚡ BLOCK GEBROCHEN!'
      : `⚡ ${Math.floor(info.ausdauer)} / ${info.maxAusdauer}${info.blockt ? ' · 🛡 Block' : ''}`;
    const xpText = info.waffenXpNaechste === null
      ? 'MAX' : `${info.waffenXp}/${info.waffenXpNaechste} XP`;
    this.kampfWaffe.textContent =
      `⚔ ${info.waffenLabel} Stufe ${info.waffenStufe} · ${xpText} · 1/2/3 Fähigkeit · F Block · Alt Ausweichen`;
    info.faehigkeiten.forEach((faehigkeit, i) => {
      const slot = this.kampfSlots[i];
      if (!slot) return;
      slot.icon.textContent = faehigkeit.icon;
      slot.name.textContent = faehigkeit.name;
      slot.knopf.title = `${faehigkeit.name} (Taste ${i + 1})`;
      slot.knopf.setAttribute('aria-label', slot.knopf.title);
      const bereit = faehigkeit.cooldownRest <= 0;
      slot.overlay.style.height = `${Math.max(0, Math.min(1, faehigkeit.cooldownAnteil)) * 100}%`;
      slot.cd.textContent = bereit ? '' : faehigkeit.cooldownRest.toFixed(1).replace('.', ',');
      slot.knopf.style.borderColor = bereit
        ? 'rgba(255,215,94,.95)' : 'rgba(176,141,74,.4)';
      slot.knopf.style.opacity = bereit ? '1' : '0.75';
    });
  }
  setCoords(x: number, y: number, z: number, mapName: string): void {
    this.coordsText.textContent = `${mapName} · ${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}`;
    this.kompassOrt.textContent = mapName;
  }
  setWetterText(text: string): void { this.wetterText.textContent = text; }

  /** Kompass: Blickrichtung in Grad (0 = Nord, 90 = Ost). */
  setKompass(grad: number): void {
    const norm = ((grad % 360) + 360) % 360;
    this.kompassGrad = norm;
    // 45° = 90 px; mittlere Runde beginnt bei 720 px, Zeiger in der Mitte (180 px Fenster)
    const versatz = 180 - 720 - (norm / 45) * 90 - 45;
    this.kompassBand.style.transform = `translateX(${versatz}px)`;
    this.naviAnzeige();
    this.schilderAktualisieren();
  }

  /** Quest-Navi-Ziel melden (null = kein Ziel). Peilung 0=Nord, 90=Ost. */
  setNavi(info: NaviInfo | null): void {
    this.navi = info;
    this.naviAnzeige();
  }

  /** Ziel-Marke an Bildschirm-Position (Welt-Projektion aus main.ts). */
  setNaviMarke(x: number, y: number, dist: number, label: string, sichtbar: boolean): void {
    if (!sichtbar || !this.einstellungen.hudAn) {
      this.naviMarke.classList.add('hidden');
      return;
    }
    this.naviMarke.classList.remove('hidden');
    this.naviMarke.style.left = `${x}px`;
    this.naviMarke.style.top = `${y}px`;
    this.naviMarke.innerHTML = `◆<span>${label} · ${Math.round(dist)} m</span>`;
  }

  /** Quest-Ziel auf der großen Karte (Weltkoordinaten, null = keins). */
  setKartenZiel(ziel: { x: number; z: number; label: string } | null): void {
    this.kartenZiel = ziel;
    if (this.gebieteOpen) this.karteZeichnen();
  }

  private naviAnzeige(): void {
    const info = this.navi;
    const an = !!info && this.einstellungen.hudAn;
    // Kompass-Marker: 2 px je Grad, Fenster ±90°
    if (an && info) {
      let rel = ((info.bearingGrad - this.kompassGrad + 540) % 360) - 180;
      const klemm = Math.max(-88, Math.min(88, rel));
      this.kompassMarker.classList.remove('hidden');
      this.kompassMarker.style.left = `calc(50% + ${klemm * 2}px)`;
      this.kompassMarker.style.opacity = Math.abs(rel) > 88 ? '0.55' : '1';
      this.kompassMarker.textContent = rel < -88 ? '◀◆' : rel > 88 ? '◆▶' : '◆';
      this.questZiel.classList.remove('hidden');
      this.questZiel.textContent = `🧭 ${info.label} · ${Math.round(info.dist)} m`;
      // Rand-Pfeil: zeigt relativ zur Blickrichtung, Abstand zur Mitte fest
      const rad = (rel * Math.PI) / 180;
      const rx = Math.min(window.innerWidth * 0.4, 430);
      const ry = Math.min(window.innerHeight * 0.36, 300);
      const px = window.innerWidth / 2 + Math.sin(rad) * rx;
      const py = window.innerHeight / 2 - Math.cos(rad) * ry;
      const nahUndGerade = Math.abs(rel) < 14 && info.dist < 90;
      this.naviPfeil.classList.toggle('hidden', nahUndGerade);
      this.naviPfeil.style.left = `${px}px`;
      this.naviPfeil.style.top = `${py}px`;
      this.naviPfeilZeichen.style.transform = `rotate(${rel - 90}deg)`;
      this.naviPfeilText.textContent = `${Math.round(info.dist)} m`;
    } else {
      this.kompassMarker.classList.add('hidden');
      this.questZiel.classList.add('hidden');
      this.naviPfeil.classList.add('hidden');
      this.naviMarke.classList.add('hidden');
    }
  }

  setWetterState(automatik: boolean, wetter: WetterArt): void {
    if (automatik) {
      for (const { preset, btn } of this.zeitButtons) {
        btn.classList.toggle('active', preset === 'auto');
      }
    }
    for (const { wetter: w, btn } of this.wetterButtons) {
      btn.classList.toggle('active', w === wetter);
    }
  }

  setAdminSpots(spots: [string, number, number][]): void {
    this.adminSpots.innerHTML = '';
    for (const [label, x, z] of spots) {
      const b = el('button', 'btn small', this.adminSpots, label) as HTMLButtonElement;
      b.onclick = () => this.cb.onTeleport(label, x, z);
    }
  }

  /** Gebiete-Liste neu aufbauen, aktuelles Gebiet markiert. */
  setGebiete(gebiete: GebietInfo[], aktuelleId: string | null): void {
    this.gebiete = gebiete;
    this.aktuellesGebiet = aktuelleId;
    this.gebieteListe.innerHTML = '';
    for (const g of gebiete) {
      const hier = g.id === aktuelleId;
      const b = el('button', `btn gebiet${hier ? ' hier' : ''}`, this.gebieteListe) as HTMLButtonElement;
      const kopf = el('span', 'gebiet-kopf', b,
        `${g.icon} ${g.name}${hier ? ' · 📍 du bist hier' : ''}`);
      kopf.setAttribute('aria-current', hier ? 'true' : 'false');
      el('span', 'gebiet-text', b, g.beschreibung);
      b.onclick = () => this.cb.onTravel(g.id);
    }
    // Zusatz-Orte der Karte auch als Knöpfe (Dorf/Ruinen/Friedhof)
    for (const ort of KARTE.orte) {
      if (gebiete.some((g) => g.id === ort.id) || ort.id === 'keller') continue;
      const b = el('button', 'btn gebiet ort', this.gebieteListe) as HTMLButtonElement;
      el('span', 'gebiet-kopf', b, `${ort.icon} ${ort.name}`);
      el('span', 'gebiet-text', b, 'Reisepunkt auf der Karte – anklicken oder hier wählen.');
      b.onclick = () => this.cb.onKartenReise(ort.name, ort.x, ort.z);
    }
    if (this.gebieteOpen) this.karteZeichnen();
  }

  /** Spielerposition für die große Karte (main.ts meldet laufend). */
  setKartenSpieler(x: number, z: number, yaw: number, imKeller: boolean): void {
    this.spielerKarte = { x, z, yaw, imKeller };
    if (this.gebieteOpen) this.karteZeichnen();
    // Strand B: Dienst-Weg + Schilder + Hilfe-Entfernungen live halten.
    this.hilfePanel?.setSpielerPos(x, z);
    this.dienstNaviAktualisieren();
    this.schilderAktualisieren();
  }

  setQuest(title: string, text: string): void {
    this.questTitle.textContent = title ? `📜 ${title.replace(/^Quest:\s*/, '')}` : 'Quest';
    this.questText.textContent = text;
    this.questBox.style.display = text && this.einstellungen.hudAn
      && this.einstellungen.questtrackerAn ? '' : 'none';
    const treffer = text.match(/\((\d+)\/(\d+)\)/);
    if (treffer) {
      this.questFortschritt.classList.remove('hidden');
      this.questFill.style.width = `${(Number(treffer[1]) / Number(treffer[2])) * 100}%`;
    } else {
      this.questFortschritt.classList.add('hidden');
    }
  }

  setQuestlog(eintraege: QuestlogEintrag[], codex: CodexEintragHud[] = [], entscheidungen: { frage: string; wahl: string; folge: string }[] = []): void {
    const symbol = { aktiv: '▶', erledigt: '✅', offen: '○' } as const;
    const statusText = { aktiv: 'Aktiv', erledigt: 'Erledigt', offen: 'Noch offen' } as const;
    this.questlogBody.innerHTML = '';
    if (!eintraege.length) {
      el('div', 'questlog-leer', this.questlogBody,
        'Noch keine Quest. Sprich mit Bürgermeisterin Elna auf dem Marktplatz von Grauwacht.');
    }
    for (const e of eintraege) {
      const box = el('div',
        `questlog-eintrag ${e.status}${e.verfolgt ? ' verfolgt' : ''}${e.questId && e.status !== 'erledigt' ? ' klickbar' : ''}`,
        this.questlogBody);
      const kopf = el('div', 'questlog-kopf', box);
      el('span', '', kopf, `${symbol[e.status]} ${e.titel}`);
      el('span', 'questlog-status', kopf,
        e.verfolgt ? '🧭 wird verfolgt' : statusText[e.status]);
      el('div', 'questlog-text', box, e.text);
      if (e.zielLabel && e.status !== 'erledigt') {
        el('div', 'questlog-ziel', box, `🧭 Ziel: ${e.zielLabel}`);
      }
      if (e.entscheidungText) el('div', 'questlog-entscheidung', box, e.entscheidungText);
      if (e.wendung) el('div', 'questlog-wendung', box, `🔍 Wendung: ${e.wendung}`);
      if (e.questId && e.status !== 'erledigt') {
        box.title = 'Klicken: Diese Quest verfolgen (Navi zeigt den Weg)';
        box.onclick = () => this.cb.onQuestWaehlen?.(e.questId!);
      }
    }
    if (entscheidungen.length) {
      el('div', 'questlog-codex-titel', this.questlogBody, '⚖ Deine Entscheidungen');
      for (const e of entscheidungen) {
        const box = el('div', 'questlog-eintrag erledigt', this.questlogBody);
        el('div', 'questlog-kopf', box, `⚖ ${e.wahl}`);
        el('div', 'questlog-text', box, `${e.frage} – ${e.folge}`);
      }
    }
    if (codex.length) {
      el('div', 'questlog-codex-titel', this.questlogBody, `📖 Story-Codex (${codex.length}) – Bücher, Briefe, Gebiete`);
      for (const c of codex) {
        const det = document.createElement('details');
        det.className = 'questlog-eintrag erledigt codex-eintrag';
        const sum = document.createElement('summary');
        sum.textContent = c.titel;
        det.appendChild(sum);
        const txt = document.createElement('div');
        txt.className = 'questlog-text';
        txt.textContent = c.text;
        det.appendChild(txt);
        this.questlogBody.appendChild(det);
      }
    }
  }

  toast(text: string): void {
    const t = el('div', 'toast', this.toasts, text);
    window.setTimeout(() => t.classList.add('fade'), 4200);
    window.setTimeout(() => t.remove(), 5200);
    while (this.toasts.children.length > 5) this.toasts.firstChild?.remove();
  }
  setPerf(html: string): void { this.perfBox.innerHTML = html; }
  setMouseHint(text: string | null): void {
    if (text) { this.mouseHint.textContent = text; this.mouseHint.classList.remove('hidden'); }
    else this.mouseHint.classList.add('hidden');
  }
  setPrompt(text: string | null): void {
    if (text) { this.promptBox.textContent = text; this.promptBox.classList.remove('hidden'); }
    else this.promptBox.classList.add('hidden');
  }

  drawMinimap(mapSize: number, player: { x: number; z: number; yaw: number },
              dots: MinimapDot[],
              lines: { points: { x: number; z: number }[]; color: string; width: number }[] = [],
              labels: { x: number; z: number; text: string }[] = []): void {
    const ctx = this.minimap.getContext('2d')!;
    const S = 148;
    const view = mapSize > 600 ? 460 : mapSize;
    const cx = Math.max(-mapSize / 2 + view / 2, Math.min(mapSize / 2 - view / 2, player.x));
    const cz = Math.max(-mapSize / 2 + view / 2, Math.min(mapSize / 2 - view / 2, player.z));
    const px = (x: number) => ((x - (cx - view / 2)) / view) * S;
    const pz = (z: number) => ((z - (cz - view / 2)) / view) * S;
    ctx.fillStyle = 'rgba(24,34,26,0.88)';
    ctx.fillRect(0, 0, S, S);
    for (const line of lines) {
      ctx.strokeStyle = line.color;
      ctx.lineWidth = Math.max(1, (line.width / view) * S);
      ctx.beginPath();
      line.points.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(px(pt.x), pz(pt.z)); else ctx.lineTo(px(pt.x), pz(pt.z));
      });
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.font = 'bold 10px system-ui';
    for (const l of labels) {
      const x = px(l.x), z = pz(l.z);
      if (x < -30 || x > S + 30 || z < 0 || z > S) continue;
      ctx.fillStyle = 'rgba(255,215,94,0.9)';
      ctx.fillText(l.text, x - ctx.measureText(l.text).width / 2, z);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
    for (const d of dots) {
      let x = px(d.x), z = pz(d.z);
      if (x < 0 || x > S || z < 0 || z > S) {
        if (!d.clamp) continue;
        x = Math.max(7, Math.min(S - 7, x));
        z = Math.max(7, Math.min(S - 7, z));
      }
      ctx.fillStyle = d.color;
      ctx.beginPath();
      if (d.diamond) {
        const r = d.r ?? 5;
        ctx.moveTo(x, z - r); ctx.lineTo(x + r, z); ctx.lineTo(x, z + r); ctx.lineTo(x - r, z);
        ctx.closePath();
      } else {
        ctx.arc(x, z, d.r ?? 2.4, 0, Math.PI * 2);
      }
      ctx.fill();
      if (d.diamond) { ctx.strokeStyle = '#201806'; ctx.lineWidth = 1.2; ctx.stroke(); }
    }
    // Strand B: Dienste als farbige Punkte mit Symbol (Schmiede/Lager/…)
    ctx.font = '11px system-ui';
    ctx.textAlign = 'center';
    const gezeichnet: [number, number][] = [];
    const prioritaet = ['schmiede', 'lager', 'schneiderei', 'spiegeltisch', 'bauplatz', 'haendler'];
    for (const ort of [...DIENSTE].sort((a, b) =>
      prioritaet.indexOf(a.art) - prioritaet.indexOf(b.art))) {
      const ox = px(ort.x), oz = pz(ort.z);
      if (ox < 6 || ox > S - 6 || oz < 6 || oz > S - 6) continue;
      // Stadt-Dienste liegen eng beieinander: nicht verklumpen lassen.
      if (gezeichnet.some(([gx, gz]) => Math.hypot(gx - ox, gz - oz) < 17)) continue;
      gezeichnet.push([ox, oz]);
      ctx.beginPath();
      ctx.arc(ox, oz, 8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10,13,18,0.85)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = ort.farbe;
      ctx.stroke();
      ctx.fillText(ort.icon, ox, oz + 4);
    }
    ctx.textAlign = 'left';
    const x = px(player.x), z = pz(player.z);
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.moveTo(x + fx * 7, z + fz * 7);
    ctx.lineTo(x - fz * 4 - fx * 4, z + fx * 4 - fz * 4);
    ctx.lineTo(x + fz * 4 - fx * 4, z - fx * 4 - fz * 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 11px system-ui';
    ctx.fillText('N', S / 2 - 4, 13);
  }

  // ---------- Große Karte (Canvas) ----------
  private kartePunkt(x: number, z: number): [number, number] {
    const W = this.karteCanvas.width, H = this.karteCanvas.height;
    return [
      ((x - KARTE.xMin) / (KARTE.xMax - KARTE.xMin)) * W,
      ((z - KARTE.zMin) / (KARTE.zMax - KARTE.zMin)) * H,
    ];
  }

  private karteOrtBei(ev: MouseEvent): typeof KARTE.orte[number] | null {
    const rect = this.karteCanvas.getBoundingClientRect();
    const mx = ((ev.clientX - rect.left) / rect.width) * this.karteCanvas.width;
    const my = ((ev.clientY - rect.top) / rect.height) * this.karteCanvas.height;
    let best: typeof KARTE.orte[number] | null = null;
    let bestD = 30;
    for (const ort of KARTE.orte) {
      const [x, y] = this.kartePunkt(ort.x, ort.z);
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) { bestD = d; best = ort; }
    }
    return best;
  }

  private karteHoverPruefen(ev: MouseEvent): void {
    const ort = this.karteOrtBei(ev);
    const id = ort?.id ?? null;
    this.karteCanvas.style.cursor = ort ? 'pointer' : 'default';
    if (id !== this.karteHover) {
      this.karteHover = id;
      this.karteInfo.textContent = ort
        ? `${ort.icon} ${ort.name} – klicken, um dorthin zu reisen.`
        : 'Du bist der goldene Pfeil. Klicke einen Ort an, um dorthin zu reisen.';
      this.karteZeichnen();
    }
  }

  private karteKlick(ev: MouseEvent): void {
    const ort = this.karteOrtBei(ev);
    if (!ort) return;
    if (this.gebiete.some((g) => g.id === ort.id)) this.cb.onTravel(ort.id);
    else this.cb.onKartenReise(ort.name, ort.x, ort.z);
  }

  private karteZeichnen(): void {
    const ctx = this.karteCanvas.getContext('2d');
    if (!ctx) return;
    const W = this.karteCanvas.width, H = this.karteCanvas.height;
    const P = (x: number, z: number) => this.kartePunkt(x, z);
    const zufall = kartenZufall(20261227);

    // Land
    const land = ctx.createLinearGradient(0, 0, 0, H);
    land.addColorStop(0, '#3d4a38');
    land.addColorStop(0.45, '#55663f');
    land.addColorStop(1, '#2e4a2c');
    ctx.fillStyle = land;
    ctx.fillRect(0, 0, W, H);

    // Felder um Grauwacht
    const felder: [number, number, number, number, string][] = [
      [90, -140, 190, 130, 'rgba(190,160,80,0.34)'], [110, 30, 170, 120, 'rgba(150,170,80,0.3)'],
      [-300, -60, 150, 150, 'rgba(170,150,90,0.28)'], [-290, 300, 160, 140, 'rgba(140,165,85,0.28)'],
      [120, -620, 200, 150, 'rgba(185,165,95,0.28)'],
    ];
    for (const [x, z, w, h, farbe] of felder) {
      const [px, py] = P(x, z);
      const [qx, qy] = P(x + w, z + h);
      ctx.fillStyle = farbe;
      ctx.fillRect(px, py, qx - px, qy - py);
      ctx.strokeStyle = 'rgba(60,50,25,0.35)';
      ctx.strokeRect(px, py, qx - px, qy - py);
    }

    // Meer / Bucht im Nordwesten
    ctx.fillStyle = '#2c5a78';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(...P(-120, -850));
    ctx.bezierCurveTo(...P(-230, -720), ...P(-300, -620), ...P(-265, -500));
    ctx.bezierCurveTo(...P(-240, -420), ...P(-330, -380), ...P(-430, -350));
    ctx.lineTo(0, P(0, -350)[1]);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(190,225,245,0.75)';
    ctx.font = 'italic 600 13px Georgia, serif';
    ctx.fillText('Salzmeer', 18, 74);

    // Waldflächen (Eichenwald Süden, Hain im Westen/Norden)
    const baum = (x: number, z: number, s: number) => {
      const [px, py] = P(x, z);
      ctx.fillStyle = 'rgba(24,58,30,0.9)';
      ctx.beginPath();
      ctx.moveTo(px, py - s);
      ctx.lineTo(px - s * 0.72, py + s * 0.7);
      ctx.lineTo(px + s * 0.72, py + s * 0.7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(90,140,70,0.8)';
      ctx.beginPath(); ctx.arc(px, py - s * 0.25, s * 0.42, 0, Math.PI * 2); ctx.fill();
    };
    for (let i = 0; i < 210; i++) {
      const x = -360 + zufall() * 720;
      const z = 400 + zufall() * 430;
      if (Math.abs(x) < 34 && z > 420) continue; // Waldweg frei lassen
      baum(x, z, 5 + zufall() * 5);
    }
    for (let i = 0; i < 46; i++) baum(-400 + zufall() * 190, -120 + zufall() * 430, 4.5 + zufall() * 4);
    for (let i = 0; i < 30; i++) baum(230 + zufall() * 180, -820 + zufall() * 300, 4.5 + zufall() * 4);

    // Berge an den Rändern
    const berg = (x: number, z: number, s: number) => {
      const [px, py] = P(x, z);
      ctx.fillStyle = 'rgba(120,118,112,0.95)';
      ctx.beginPath();
      ctx.moveTo(px, py - s);
      ctx.lineTo(px - s * 0.9, py + s * 0.75);
      ctx.lineTo(px + s * 0.9, py + s * 0.75);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(240,244,248,0.95)';
      ctx.beginPath();
      ctx.moveTo(px, py - s);
      ctx.lineTo(px - s * 0.32, py - s * 0.35);
      ctx.lineTo(px + s * 0.32, py - s * 0.35);
      ctx.closePath(); ctx.fill();
    };
    for (let i = 0; i < 9; i++) berg(360 + zufall() * 55, -760 + i * 185 + zufall() * 60, 13 + zufall() * 8);
    for (let i = 0; i < 6; i++) berg(-395 + zufall() * 40, 180 + i * 120 + zufall() * 50, 12 + zufall() * 8);

    // Fluss Salzach
    ctx.strokeStyle = '#4d94c4';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.beginPath();
    KARTE.fluss.forEach(([x, z], i) => {
      const [px, py] = P(x, z);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.strokeStyle = 'rgba(180,220,245,0.8)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.save();
    const [fx, fy] = P(238, 120);
    ctx.translate(fx, fy); ctx.rotate(1.15);
    ctx.fillStyle = 'rgba(205,235,250,0.9)';
    ctx.font = 'italic 600 12px Georgia, serif';
    ctx.fillText('Salzach', 0, 0);
    ctx.restore();

    // Wege
    for (const weg of KARTE.wege) {
      ctx.strokeStyle = 'rgba(216,190,140,0.95)';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([]);
      ctx.beginPath();
      weg.forEach(([x, z], i) => {
        const [px, py] = P(x, z);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,95,55,0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Regionsnamen groß im Hintergrund
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,231,195,0.34)';
    ctx.font = '800 25px Georgia, serif';
    ctx.fillText('EICHENWALD', ...P(-40, 500));
    ctx.fillText('SALZBUCHT', ...P(90, -700));
    ctx.fillText('GRAUWACHT', ...P(150, -130));
    ctx.textAlign = 'left';

    // Orte: Symbol + Name, Reisepunkt-Ring
    for (const ort of KARTE.orte) {
      const [px, py] = P(ort.x, ort.z);
      const hier = ort.id === this.aktuellesGebiet
        || (ort.id === 'keller' && this.spielerKarte.imKeller);
      const hover = ort.id === this.karteHover;
      ctx.beginPath();
      ctx.arc(px, py, hover ? 17 : 14, 0, Math.PI * 2);
      ctx.fillStyle = hier ? 'rgba(255,215,94,0.92)' : hover ? 'rgba(255,240,200,0.95)' : 'rgba(16,20,26,0.82)';
      ctx.fill();
      ctx.lineWidth = hier || hover ? 2.6 : 1.6;
      ctx.strokeStyle = '#ffd75e';
      ctx.stroke();
      ctx.font = '15px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(ort.icon, px, py + 5);
      ctx.font = '800 13.5px system-ui';
      const labelBreite = ctx.measureText(ort.name).width;
      const lx = Math.min(Math.max(px, labelBreite / 2 + 4), W - labelBreite / 2 - 4);
      ctx.fillStyle = 'rgba(10,13,18,0.72)';
      const ly = ort.id === 'keller' ? py + 30 : py - 21;
      ctx.fillRect(lx - labelBreite / 2 - 5, ly - 12, labelBreite + 10, 17);
      ctx.fillStyle = hier ? '#ffd75e' : '#f4e7c3';
      ctx.fillText(ort.name, lx, ly + 1);
      ctx.textAlign = 'left';
    }

    // Strand B: Dienst-Marker (Schmiede/Lager/Schneiderei/Spiegel/Bauplatz)
    ctx.textAlign = 'center';
    const markerGesetzt: [number, number][] = [];
    const markerPrio = ['schmiede', 'lager', 'schneiderei', 'spiegeltisch', 'bauplatz', 'haendler'];
    for (const ort of [...DIENSTE].sort((a, b) =>
      markerPrio.indexOf(a.art) - markerPrio.indexOf(b.art))) {
      const [ox, oy] = P(ort.x, ort.z);
      if (ox < 8 || ox > W - 8 || oy < 8 || oy > H - 8) continue;
      if (markerGesetzt.some(([gx, gy]) => Math.hypot(gx - ox, gy - oy) < 19)) continue;
      markerGesetzt.push([ox, oy]);
      ctx.beginPath();
      ctx.arc(ox, oy, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10,13,18,0.88)';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = ort.farbe;
      ctx.stroke();
      ctx.font = '11px system-ui';
      ctx.fillText(ort.icon, ox, oy + 4);
    }
    ctx.textAlign = 'left';

    // Quest-Ziel (v1.1.3): goldene Raute + Name
    if (this.kartenZiel) {
      const [zx, zy] = P(
        Math.min(KARTE.xMax, Math.max(KARTE.xMin, this.kartenZiel.x)),
        Math.min(KARTE.zMax, Math.max(KARTE.zMin, this.kartenZiel.z)));
      ctx.fillStyle = '#ffd75e';
      ctx.strokeStyle = '#201806';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(zx, zy - 13); ctx.lineTo(zx + 10, zy); ctx.lineTo(zx, zy + 13); ctx.lineTo(zx - 10, zy);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.font = '900 12.5px system-ui';
      ctx.textAlign = 'center';
      const zl = `🧭 ${this.kartenZiel.label}`;
      const zb = ctx.measureText(zl).width;
      const zlx = Math.min(Math.max(zx, zb / 2 + 4), W - zb / 2 - 4);
      ctx.fillStyle = 'rgba(10,13,18,0.78)';
      ctx.fillRect(zlx - zb / 2 - 5, zy + 15, zb + 10, 18);
      ctx.fillStyle = '#ffd75e';
      ctx.fillText(zl, zlx, zy + 29);
      ctx.textAlign = 'left';
    }

    // Spieler: Sichtkegel + Pfeil (im Keller am Taverne-Punkt)
    const sx = this.spielerKarte.imKeller ? 26 : this.spielerKarte.x;
    const sz = this.spielerKarte.imKeller ? 34 : this.spielerKarte.z;
    const [px, py] = P(
      Math.min(KARTE.xMax, Math.max(KARTE.xMin, sx)),
      Math.min(KARTE.zMax, Math.max(KARTE.zMin, sz)));
    const fx2 = Math.sin(this.spielerKarte.yaw), fz2 = Math.cos(this.spielerKarte.yaw);
    const winkel = Math.atan2(fz2, fx2);
    ctx.fillStyle = 'rgba(255,215,94,0.28)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 34, winkel - 0.42, winkel + 0.42);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd75e';
    ctx.strokeStyle = '#201806';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + fx2 * 11, py + fz2 * 11);
    ctx.lineTo(px - fz2 * 6.5 - fx2 * 6, py + fx2 * 6.5 - fz2 * 6);
    ctx.lineTo(px + fz2 * 6.5 - fx2 * 6, py - fx2 * 6.5 - fz2 * 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.font = '800 11px system-ui';
    ctx.fillStyle = '#ffd75e';
    ctx.fillText('Du', px + 12, py - 8);

    // Kompassrose + Rahmen + Maßstab
    const kx = W - 36, ky = 38;
    ctx.strokeStyle = 'rgba(255,215,94,0.85)';
    ctx.fillStyle = 'rgba(10,13,18,0.65)';
    ctx.beginPath(); ctx.arc(kx, ky, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.moveTo(kx, ky - 19); ctx.lineTo(kx - 5, ky + 4); ctx.lineTo(kx + 5, ky + 4);
    ctx.closePath(); ctx.fill();
    ctx.font = '900 13px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('N', kx, ky + 18);
    ctx.textAlign = 'left';
    const [mx1] = P(0, 0); const [mx2] = P(200, 0);
    ctx.strokeStyle = 'rgba(244,231,195,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(16, H - 16); ctx.lineTo(16 + (mx2 - mx1), H - 16); ctx.stroke();
    ctx.fillStyle = '#f4e7c3';
    ctx.font = '700 11px system-ui';
    ctx.fillText('200 m', 16, H - 23);
    ctx.strokeStyle = 'rgba(201,162,39,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  }

  // ---------- Panels ----------
  /** 5 Charakter-Slots im Hauptmenü: wählen, neu erstellen, löschen. */
  setCharakterSlots(slots: CharakterSlotInfo[], aktivIndex: number, quelle: string): void {
    if (!this.menuCharakterSlots) return;
    this.menuCharakterSlots.replaceChildren();
    const kopf = el('div', 'charakter-slots-kopf', this.menuCharakterSlots);
    el('span', '', kopf, '🧍 Charakter wählen');
    el('span', 'charakter-slots-quelle', kopf, quelle);
    const reihe = el('div', 'charakter-slots-reihe', this.menuCharakterSlots);
    slots.slice(0, 5).forEach((slot, i) => {
      const karte = el('div',
        `charakter-slot${i === aktivIndex ? ' aktiv' : ''}${slot.name ? '' : ' leer'}`,
        reihe);
      karte.setAttribute('role', 'button');
      karte.setAttribute('tabindex', '0');
      karte.title = slot.name
        ? `${slot.name} spielen (Slot ${i + 1})`
        : `Neuen Charakter in Slot ${i + 1} erstellen`;
      const waehlen = () => this.cb.onCharakterSlotWaehlen?.(i);
      karte.onclick = waehlen;
      karte.onkeydown = (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); waehlen(); }
      };
      el('div', 'charakter-slot-nr', karte, `Slot ${i + 1}${i === aktivIndex ? ' · aktiv' : ''}`);
      el('div', 'charakter-slot-name', karte, slot.name ?? '＋ Neuer Charakter');
      el('div', 'charakter-slot-meta', karte, slot.name
        ? `Stufe ${slot.level ?? 1} · ${slot.gold ?? 0} Gold`
        : 'Leer – klicken zum Erstellen');
      if (slot.name) {
        const loeschen = el('button', 'charakter-slot-loeschen', karte, '🗑') as HTMLButtonElement;
        loeschen.type = 'button';
        loeschen.title = `${slot.name} endgültig löschen`;
        loeschen.setAttribute('aria-label', `${slot.name} löschen`);
        loeschen.onclick = (ev) => {
          ev.stopPropagation();
          this.cb.onCharakterSlotLoeschen?.(i);
        };
      }
    });
  }

  showMenu(show: boolean): void {
    this.menuOffen = show;
    this.menuBox.classList.toggle('hidden', !show);
    this.anzeigeAnwenden();
  }
  showEsc(show: boolean): void {
    this.escOpen = show;
    this.escBox.classList.toggle('hidden', !show);
    this.anzeigeAnwenden();
  }
  showGebiete(show: boolean): void {
    this.gebieteOpen = show;
    this.gebieteBox.classList.toggle('hidden', !show);
    if (show) {
      this.karteDiensteZeichnen();
      this.karteZeichnen();
      this.tutorialEreignis('karte');
    }
  }
  toggleGebiete(): void { this.showGebiete(!this.gebieteOpen); }
  showQuestlog(show: boolean): void {
    this.questlogOpen = show;
    this.questlogBox.classList.toggle('hidden', !show);
  }
  toggleQuestlog(): void {
    this.showQuestlog(!this.questlogOpen);
    if (this.questlogOpen) this.tutorialEreignis('questlog');
  }
  toggleLog(): void { this.logOpen = !this.logOpen; this.logBox.classList.toggle('hidden', !this.logOpen); }
  showDialog(name: string, text: string): void {
    this.dialogOpen = true;
    this.dialogName.textContent = name;
    this.dialogText.textContent = text;
    this.dialogBox.classList.remove('hidden');
  }
  hideDialog(): void { this.dialogOpen = false; this.dialogBox.classList.add('hidden'); this.szeneBox.classList.add('hidden'); }
  get szeneOpen(): boolean { return !this.szeneBox.classList.contains('hidden'); }
  showSzene(zeilen: SzeneZeile[], entscheidung: SzeneEntscheidung | null,
    callback: (optionId: string | null) => void): void {
    this.szeneZeilen = zeilen; this.szeneIndex = 0;
    this.szeneEntscheidung = entscheidung; this.szeneCallback = callback;
    this.dialogOpen = true;
    this.dialogBox.classList.add('hidden');
    this.szeneBox.classList.remove('hidden');
    this.szeneZeigen();
  }
  private szeneZeigen(): void {
    const zeile = this.szeneZeilen[this.szeneIndex];
    if (!zeile) return;
    this.szeneName.textContent = zeile.stimmung ? `${zeile.sprecher} · ${zeile.stimmung}` : zeile.sprecher;
    this.szeneText.textContent = zeile.text;
    this.szeneWahl.classList.add('hidden');
    this.szeneWeiter.textContent = this.szeneIndex < this.szeneZeilen.length - 1
      ? `Weiter (E) · ${this.szeneIndex + 1}/${this.szeneZeilen.length}`
      : (this.szeneEntscheidung ? '⚖ Entscheiden' : 'Schließen (E)');
  }
  szeneWeiterKlick(): void {
    if (this.szeneIndex < this.szeneZeilen.length - 1) {
      this.szeneIndex++; this.szeneZeigen(); return;
    }
    if (this.szeneEntscheidung) {
      const ent = this.szeneEntscheidung;
      this.szeneEntscheidung = null;
      this.szeneName.textContent = '⚖ Deine Entscheidung';
      this.szeneText.textContent = ent.frage;
      this.szeneWahl.innerHTML = '';
      this.szeneWahl.classList.remove('hidden');
      for (const opt of ent.optionen) {
        const b = el('button', 'btn szene-option', this.szeneWahl, opt.label) as HTMLButtonElement;
        b.title = opt.folge;
        b.onclick = () => {
          this.szeneBox.classList.add('hidden');
          this.dialogOpen = false;
          const cb = this.szeneCallback; this.szeneCallback = null;
          cb?.(opt.id);
        };
      }
      this.szeneWeiter.textContent = 'Wähle oben';
      return;
    }
    this.szeneBox.classList.add('hidden');
    this.dialogOpen = false;
    const cb = this.szeneCallback; this.szeneCallback = null;
    cb?.(null);
  }
  /** Alte Inventar-Anzeige (v0.9.2-Liste) – bleibt für Kompatibilität. */
  toggleInventory(items: { name: string; count: number; hint: string }[], gold: number): void {
    this.inventoryOpen = !this.inventoryOpen;
    if (this.inventoryOpen) {
      this.invAktuell = null;
      for (const bereich of [this.invAusruestung, this.invStats, this.invDetail, this.invMaterial]) {
        bereich.style.display = 'none';
      }
      this.invBody.style.cssText = '';
      this.invBody.innerHTML = items.map((i) => {
        const teile = i.name.split(' ');
        const symbol = teile.length > 1 ? teile[0] : '🎒';
        const name = teile.length > 1 ? teile.slice(1).join(' ') : i.name;
        return `<div class="inv-karte${i.count <= 0 ? ' leer' : ''}">
          <div class="inv-symbol">${symbol}<span class="inv-anzahl">× ${i.count}</span></div>
          <div class="inv-name">${name}</div>
          <div class="inv-hinweis">${i.hint}</div>
        </div>`;
      }).join('');
      this.invGold.innerHTML = `<span>🪙 Gold</span><b>${gold}</b>`;
    }
    this.invBox.classList.toggle('hidden', !this.inventoryOpen);
  }

  // ---------- Neues Inventar (v1.0.0, game/items.ts) ----------
  setInventarCallbacks(cb: InventarCallbacks): void { this.invCallbacks = cb; }

  /** Inventar öffnen und anzeigen (Taste I in main.ts). */
  showInventar(inventar: Inventar, gold: number, spielerLevel = 1): void {
    this.invAktuell = inventar;
    this.invGoldWert = gold;
    this.invLevel = spielerLevel;
    this.inventoryOpen = true;
    this.invBox.classList.remove('hidden');
    this.inventarZeichnen();
    this.tutorialEreignis('inventar');
  }

  hideInventar(): void {
    this.inventoryOpen = false;
    this.invBox.classList.add('hidden');
  }

  toggleInventar(inventar: Inventar, gold: number, spielerLevel = 1): void {
    if (this.inventoryOpen) this.hideInventar();
    else this.showInventar(inventar, gold, spielerLevel);
  }

  /** Nach Ausrüsten/Benutzen/Loot neu zeichnen (nur wenn offen). */
  inventarAktualisieren(inventar?: Inventar, gold?: number, spielerLevel?: number): void {
    if (inventar) this.invAktuell = inventar;
    if (gold !== undefined) this.invGoldWert = gold;
    if (spielerLevel !== undefined) this.invLevel = spielerLevel;
    if (this.inventoryOpen && this.invAktuell) this.inventarZeichnen();
  }

  private inventarZeichnen(): void {
    const inv = this.invAktuell;
    if (!inv) return;
    // Explizite Werte: display='' würde das Inline-Grid/Flex löschen.
    this.invAusruestung.style.display = 'grid';
    this.invStats.style.display = 'flex';
    this.invDetail.style.display = 'block';
    this.invMaterial.style.display = 'flex';
    const zahl = (v: number): string => v.toFixed(1).replace('.', ',').replace(',0', '');

    // Ausrüstungs-Slots (Klick = ablegen)
    this.invAusruestung.innerHTML = '';
    for (const slot of Object.keys(SLOT_LABELS) as AusruestungsSlot[]) {
      const def = inv.ausgeruesteteDef(slot);
      const farbe = def ? SELTENHEITEN[def.seltenheit].farbe : 'rgba(255,255,255,.18)';
      const btn = el('button', 'inv-slot', this.invAusruestung) as HTMLButtonElement;
      btn.style.cssText =
        `padding:8px 4px;border-radius:10px;cursor:${def ? 'pointer' : 'default'};` +
        `background:rgba(255,255,255,.05);border:2px solid ${farbe};color:#f0e8da;` +
        'font:inherit;text-align:center;line-height:1.3;min-width:0;overflow:hidden';
      btn.title = def ? `${def.name} – Klick legt ab` : `${SLOT_LABELS[slot]}: leer`;
      const icon = el('div', '', btn, def ? def.icon : SLOT_ICONS[slot]);
      icon.style.cssText = `font-size:26px;${def ? '' : 'opacity:.35'}`;
      const label = el('div', '', btn, SLOT_LABELS[slot]);
      label.style.cssText = 'font-size:11.5px;color:#cdbfa3;font-weight:700';
      const name = el('div', '', btn, def ? def.name : '—');
      name.style.cssText =
        `font-size:12px;font-weight:800;color:${def ? farbe : '#8a7a5e'};` +
        'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      if (def) {
        btn.onclick = () => {
          this.invCallbacks.onAblegen?.(slot);
          this.inventarAktualisieren();
        };
        btn.onmouseenter = () => this.inventarDetail(def, 'Klick: ablegen');
      }
    }

    // Kampfwerte
    const st = inv.stats(this.invLevel);
    const minderung = Math.round((1 - st.schadensFaktor) * 100);
    this.invStats.textContent =
      `⚔ Schaden ${st.schaden} · Tempo ${zahl(st.tempo)}/s · Reichweite ${zahl(st.reichweite)} m` +
      ` · DPS ${zahl(st.dps)} · 🛡 Rüstung ${st.ruestung} (−${minderung} % Schaden)` +
      (st.maxHpBonus ? ` · ❤ +${st.maxHpBonus} max. Leben` : '');

    // Raster (6 Spalten, Seltenheits-Rahmen, Klick = ausrüsten/benutzen)
    this.invBody.innerHTML = '';
    this.invBody.style.cssText =
      'display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px';
    inv.slots.forEach((slot, index) => {
      const def = slot ? itemDef(slot.id) : undefined;
      const btn = el('button', 'inv-zelle', this.invBody) as HTMLButtonElement;
      if (!slot || !def) {
        btn.style.cssText =
          'min-height:66px;min-width:0;border-radius:10px;background:rgba(255,255,255,.03);' +
          'border:1px dashed rgba(255,255,255,.15);color:#8a7a5e;font:inherit;cursor:default';
        btn.textContent = '·';
        btn.disabled = true;
        return;
      }
      const farbe = SELTENHEITEN[def.seltenheit].farbe;
      btn.style.cssText =
        'position:relative;min-height:66px;min-width:0;overflow:hidden;padding:5px 2px;border-radius:10px;cursor:pointer;' +
        `background:rgba(255,255,255,.05);border:2px solid ${farbe};color:#f0e8da;font:inherit;` +
        (SELTENHEITEN[def.seltenheit].rang >= 2 ? `box-shadow:0 0 10px ${farbe}55;` : '');
      const icon = el('div', '', btn, def.icon);
      icon.style.cssText = 'font-size:24px;line-height:1.15';
      const name = el('div', '', btn, def.name);
      name.style.cssText =
        `font-size:11px;font-weight:800;color:${farbe};line-height:1.2;` +
        'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      if (slot.anzahl > 1) {
        const badge = el('span', '', btn, `×${slot.anzahl}`);
        badge.style.cssText =
          'position:absolute;top:3px;right:5px;font-size:12px;font-weight:900;color:#ffd75e;' +
          'background:rgba(8,10,14,.8);border-radius:999px;padding:0 6px';
      }
      const aktion = def.slot ? 'Klick: ausrüsten'
        : def.art === 'verbrauch' ? 'Klick: benutzen' : 'Material für Handwerk/Handel';
      btn.title = `${def.name} (${SELTENHEITEN[def.seltenheit].label}) – ${aktion}`;
      btn.onmouseenter = () => this.inventarDetail(def, aktion);
      btn.onfocus = () => this.inventarDetail(def, aktion);
      btn.onclick = () => {
        if (def.slot) this.invCallbacks.onAusruesten?.(index);
        else if (def.art === 'verbrauch') this.invCallbacks.onBenutzen?.(def.id, index);
        else { this.inventarDetail(def, aktion); return; }
        this.inventarAktualisieren();
      };
    });

    // Materialien als Chips
    this.invMaterial.innerHTML = '';
    const materialien = inv.materialien();
    if (materialien.length) {
      const titel = el('span', '', this.invMaterial, '🧱 Materialien:');
      titel.style.cssText = 'font-weight:800;color:#cdbfa3;align-self:center';
      for (const { def, anzahl } of materialien) {
        const chip = el('span', '', this.invMaterial, `${def.icon} ${def.name} ×${anzahl}`);
        chip.style.cssText =
          'padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.06);' +
          `border:1px solid ${SELTENHEITEN[def.seltenheit].farbe}88;color:#f0e8da;font-weight:700`;
      }
    }
    this.invGold.innerHTML = `<span>🪙 Gold</span><b>${this.invGoldWert}</b>`;
    this.inventarDetail(null, '');
  }

  /** Detail-/Tooltip-Zeile mit Vergleich zum ausgerüsteten Teil. */
  private inventarDetail(def: ItemDef | null, aktion: string): void {
    if (!def || !this.invAktuell) {
      this.invDetail.textContent =
        'Fahre über einen Gegenstand für Details. Klick rüstet Waffen/Rüstung aus ' +
        'oder benutzt Tränke und Essen. Klick auf einen Ausrüstungs-Slot legt das Teil ab.';
      return;
    }
    const seltenheit = SELTENHEITEN[def.seltenheit];
    const teile: string[] = [
      `${def.icon} ${def.name} – ${seltenheit.label}` +
      (def.level > 1 ? ` · ab Stufe ${def.level}` : '') +
      ` · Wert ${def.wert} Gold`,
    ];
    if (def.art === 'waffe') {
      teile.push(`⚔ ${def.schaden} Schaden · ${String(def.tempo).replace('.', ',')} Angriffe/s` +
        ` · Reichweite ${String(def.reichweite).replace('.', ',')} m`);
    }
    if (def.ruestung || def.maxHpBonus) {
      teile.push(`🛡 ${def.ruestung ?? 0} Rüstung` +
        (def.maxHpBonus ? ` · ❤ +${def.maxHpBonus} max. Leben` : ''));
    }
    if (def.heilung) teile.push(`❤ Heilt ${def.heilung} Leben`);
    if (def.art !== 'waffe' && def.art !== 'ruestung') teile.push(def.beschreibung);
    const v = this.invAktuell.vergleich(def.id, this.invLevel);
    if (v) {
      const diff = (label: string, wert: number): string =>
        wert === 0 ? '' : ` ${label} ${wert > 0 ? '+' : ''}${String(wert).replace('.', ',')}`;
      const diffs = diff('Schaden', v.schadenDiff) + diff('DPS', v.dpsDiff)
        + diff('Rüstung', v.ruestungDiff) + diff('Leben', v.maxHpDiff);
      teile.push(v.aktuell
        ? `Vergleich mit ${v.aktuell.name}:${diffs || ' gleich stark'}${v.besser ? ' ✅ besser' : ''}`
        : `Slot ${SLOT_LABELS[v.slot]} ist leer – direkt anziehen ✅`);
    }
    if (aktion) teile.push(aktion);
    this.invDetail.innerHTML = '';
    const kopf = el('div', '', this.invDetail, teile[0]);
    kopf.style.cssText = `font-weight:900;color:${seltenheit.farbe};font-size:15.5px`;
    for (const zeile of teile.slice(1)) el('div', '', this.invDetail, zeile);
  }
  toggleAdmin(info: string): void {
    this.adminOpen = !this.adminOpen;
    this.adminInfo.textContent = info;
    this.adminBox.classList.toggle('hidden', !this.adminOpen);
  }
  setAdminInfo(info: string): void { if (this.adminOpen) this.adminInfo.textContent = info; }
  showLoading(text: string, frac: number): void {
    this.loadingBox.classList.remove('hidden');
    this.loadText.textContent = text;
    this.loadBar.style.width = `${Math.round(frac * 100)}%`;
    this.loadProzent.textContent = `${Math.round(frac * 100)} %`;
    if (this.tippTimer === null) {
      this.loadTipp.textContent = LADE_TIPPS[this.tippIndex % LADE_TIPPS.length];
      this.tippTimer = window.setInterval(() => {
        this.tippIndex++;
        this.loadTipp.classList.add('wechsel');
        window.setTimeout(() => {
          this.loadTipp.textContent = LADE_TIPPS[this.tippIndex % LADE_TIPPS.length];
          this.loadTipp.classList.remove('wechsel');
        }, 260);
      }, 3000);
    }
  }
  hideLoading(): void {
    this.loadingBox.classList.add('hidden');
    if (this.tippTimer !== null) {
      window.clearInterval(this.tippTimer);
      this.tippTimer = null;
    }
  }

  /**
   * Welt-Aufbau ohne Ladescreen (Strand B): kleine Karte unten links,
   * Welt bleibt sichtbar/bedienbar. Alias auf showLoading – main kann
   * schrittweise melden, waehrend Chunks/Texturen sichtbar aufbauen.
   */
  weltAufbauFortschritt(text: string, frac: number): void {
    this.showLoading(text, frac);
  }
  weltAufbauFertig(): void {
    this.loadBar.style.width = '100%';
    this.loadProzent.textContent = '100 %';
    this.loadText.textContent = 'Fertig – viel Erfolg!';
    window.setTimeout(() => this.hideLoading(), 650);
  }

  // ---------- Benchmark ----------
  /** Fortschritt während der Kamerafahrt (Welt bleibt sichtbar). */
  showBenchmarkProgress(punktIndex: number, punkteGesamt: number, name: string,
                        phase: string, fortschritt: number, fps: number): void {
    this.benchmarkOpen = true;
    this.benchBox.classList.remove('hidden');
    this.benchBox.classList.remove('bench-fertig');
    this.benchLauf.classList.remove('hidden');
    this.benchErgebnis.classList.add('hidden');
    this.benchPunkt.textContent = `Segment ${punktIndex} von ${punkteGesamt}: ${name}`;
    this.benchPhase.textContent = phase;
    this.benchBar.style.width = `${Math.round(Math.min(1, Math.max(0, fortschritt)) * 100)}%`;
    this.benchFps.textContent = fps > 0 ? `Gerade: ${Math.round(fps)} FPS` : '';
  }

  /** Großer Ergebnis-Screen: Tabelle + Systeminfo + kopierbarer Log. */
  showBenchmarkResult(bericht: BenchmarkBericht): void {
    this.benchmarkOpen = true;
    this.benchLogText = bericht.log;
    this.benchBox.classList.remove('hidden');
    this.benchBox.classList.add('bench-fertig');
    this.benchLauf.classList.add('hidden');
    this.benchErgebnis.classList.remove('hidden');
    const gesamt = benchmarkGesamt(bericht.ergebnisse);
    const z1 = (n: number) => n.toFixed(1).replace('.', ',');
    this.benchKopf.innerHTML =
      `<b>${bericht.abgebrochen ? 'Abgebrochen – Teilergebnis' : 'Fertig'}:</b> ` +
      `${bericht.ergebnisse.length} von ${bericht.segmenteGesamt} Flug-Segmenten · ` +
      `FPS Ø gesamt <b>${z1(gesamt.fpsAvg)}</b> (${benchmarkUrteil(gesamt.fpsAvg)}) · ` +
      `schlechtestes 1 % Low ${z1(gesamt.fpsLow1)} FPS · ` +
      `Ladezeit ${bericht.ladezeitMs !== null ? `${z1(bericht.ladezeitMs / 1000)} s` : 'unbekannt'} · ` +
      `Laufdauer ${z1(bericht.dauerS)} s<br>` +
      `<span class="bench-kopf-hinweis">Position, Tageszeit und Wetter sind wieder ` +
      `wie vorher – nichts wurde gespeichert.</span>`;
    const zeilen = bericht.ergebnisse.map((e) => {
      const klasse = e.fpsAvg >= 55 ? 'gut' : e.fpsAvg >= 40 ? 'ok' : e.fpsAvg >= 28 ? 'zaeh' : 'schlecht';
      return `<tr class="${klasse}"><td>${e.name}</td>` +
        `<td><b>${z1(e.fpsAvg)}</b></td><td>${z1(e.fpsMin)}</td><td>${z1(e.fpsLow1)}</td>` +
        `<td>${z1(e.frameMsAvg)} ms</td><td>${Math.round(e.drawCallsAvg)} / ${Math.round(e.drawCallsMax)}</td>` +
        `<td>${Math.round(e.dreieckeAvg / 1000)}k / ${Math.round(e.dreieckeMax / 1000)}k</td>` +
        `<td>${e.texturen} · ${z1(e.vramMB)} MB</td></tr>`;
    }).join('');
    this.benchTabelle.innerHTML =
      `<table class="bench-tabelle"><thead><tr><th>Segment</th><th>FPS Ø</th>` +
      `<th>FPS min</th><th>1 % Low</th><th>Framezeit Ø</th><th>Draw Calls Ø/max</th>` +
      `<th>Dreiecke Ø/max</th><th>Texturen · VRAM ≈</th></tr></thead>` +
      `<tbody>${zeilen || '<tr><td colspan="8">Keine Segmente abgeschlossen.</td></tr>'}</tbody></table>`;
    const sys = bericht.system;
    this.benchSystem.textContent =
      `GPU: ${sys.gpu} · Fenster ${sys.fenster}, echte Pixel ${sys.zeichenflaeche} ` +
      `(PixelRatio ${z1(sys.pixelRatio)}) · ` +
      `CPU-Kerne: ${sys.cpuKerne ?? 'unbekannt'} · ` +
      `RAM: ${sys.ramGB !== null ? `ca. ${sys.ramGB} GB` : 'nicht verfügbar'} · ` +
      `Version ${bericht.version} · ${bericht.datum}`;
    this.benchLog.value = bericht.log;
    this.benchKopiert.textContent = '';
  }

  hideBenchmark(): void {
    this.benchmarkOpen = false;
    this.benchBox.classList.add('hidden');
    this.benchBox.classList.remove('bench-fertig');
  }

  /** Log kopieren: Clipboard-API, Fallback Textarea markieren + execCommand. */
  private async benchmarkLogKopieren(): Promise<void> {
    const text = this.benchLogText || this.benchLog.value;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch { ok = false; }
    if (!ok) {
      this.benchLog.focus();
      this.benchLog.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
    }
    this.benchKopiert.textContent = ok
      ? '✅ Log kopiert – einfach einfügen (Strg+V).'
      : '⚠ Kopieren ging nicht automatisch – der Log oben ist markiert, bitte Strg+C drücken.';
    this.toast(ok ? '📋 Benchmark-Log kopiert' : '⚠ Log bitte mit Strg+C kopieren');
  }

  /** Log als .txt herunterladen (Blob, kein Server). */
  private benchmarkLogHerunterladen(): void {
    const blob = new Blob([this.benchLogText || this.benchLog.value],
      { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stempel = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    a.href = url;
    a.download = `auralis-benchmark-${stempel}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    this.benchKopiert.textContent = '⬇ Log als .txt heruntergeladen.';
  }
  showError(text: string): void {
    this.errorBox.textContent = `⚠ Fehler: ${text}`;
    this.errorBox.classList.remove('hidden');
  }
}
