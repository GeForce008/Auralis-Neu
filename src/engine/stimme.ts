// Auralis Neu v1.5.0 – Strand C: Sprachausgabe.
// v1.7.0 (Ronny): Nur Questgeber + Hauptstory/Cutscenes sprechen.
// Alle anderen NPCs schweigen (Dialogtext bleibt lesbar) – das
// Dauergequatsche der ganzen Stadt nervte.
//
// Web Speech API (speechSynthesis), keine Audiodateien, keine Kosten.
// Jeder Charakter bekommt eine EIGENE, deterministische Stimme:
//   - Bekannte Story-Charaktere haben handgesetzte Profile (Alter,
//     Geschlecht, Temperament) – Elna klingt nicht wie Bram.
//   - Jeder andere Name wird per Namens-Hash auf Pitch/Tempo/Voice
//     abgebildet: gleicher Name = immer gleiche Stimme, auf jedem
//     Gerät so ähnlich wie die installierten Stimmen es erlauben.
// Abschaltbar (persistiert), Lautstärke nach Spieler-Distanz,
// Prioritäts-Warteschlange (Cutscene > Dialog > Gruß), Untertitel-
// Hook fürs HUD, Satz-Chunking gegen Chrome-Abbruch bei Langtexten.
//
// Ehrliche Grenze: Welche deutschen Stimmen existieren, hängt vom
// Gerät/Browser ab (Windows: Hedda/Katja/Stefan …, Android: Google
// TTS). Fehlt jede de-Stimme, wird mit Standardstimme + Profil-
// Pitch/Tempo gesprochen statt gar nicht. TTS ist keine echte
// Synchronstimme – aber jeder Charakter klingt erkennbar anders.

import { namensSeed, seedRng } from './ki';

export type StimmGeschlecht = 'weiblich' | 'maennlich' | 'neutral';

export interface StimmProfil {
  name: string;
  geschlecht: StimmGeschlecht;
  /** 0.5..2 (Web-Speech-Skala), 1 = normal. */
  pitch: number;
  /** 0.5..2, 1 = normal. */
  rate: number;
  /** Basis-Lautstärke 0..1 vor Distanz-Dämpfung. */
  volume: number;
  /** Index in die sortierte de-Stimmenliste (deterministisch). */
  stimmenIndex: number;
}

export interface SprechOptionen {
  /** Höher = wichtiger; verdrängt Niedrigeres in der Warteschlange. */
  prioritaet?: number;
  /** Sofort sprechen, Laufendes abbrechen (Cutscene/Dialog). */
  sofort?: boolean;
  /** Distanz zum Spieler (m) für Lautstärke; >45 m = stumm. */
  distanz?: number;
  stimmung?: string;
  onEnde?: () => void;
}

export interface Untertitel {
  sprecher: string;
  text: string;
  /** Geschätzte Sprechdauer (ms) für Untertitel-/Cutscene-Timing. */
  dauerMs: number;
}

/** Handgesetzte Profile der Story-Charaktere (story.ts-Namen exakt). */
const BEKANNTE: Record<string, Partial<StimmProfil>> = {
  'Bürgermeisterin Elna': { geschlecht: 'weiblich', pitch: 0.92, rate: 0.94 },
  'Wirtin Marla': { geschlecht: 'weiblich', pitch: 1.08, rate: 1.02 },
  'Schmied Bram': { geschlecht: 'maennlich', pitch: 0.62, rate: 0.88 },
  'Händler Tammo': { geschlecht: 'maennlich', pitch: 0.95, rate: 1.08 },
  'Fahrender Händler Korbin': { geschlecht: 'maennlich', pitch: 1.05, rate: 1.12 },
  'Jägerin Fenja': { geschlecht: 'weiblich', pitch: 0.98, rate: 0.96 },
  'Förster Hagen': { geschlecht: 'maennlich', pitch: 0.7, rate: 0.85 },
  'Kapitänin Runa': { geschlecht: 'weiblich', pitch: 0.88, rate: 1.0 },
  'Fischhändler Ole': { geschlecht: 'maennlich', pitch: 0.8, rate: 0.95 },
  'Händlerin Sigrun': { geschlecht: 'weiblich', pitch: 1.12, rate: 1.04 },
  'Bäuerin Frieda': { geschlecht: 'weiblich', pitch: 1.15, rate: 0.98 },
  'Junge Finn': { geschlecht: 'maennlich', pitch: 1.55, rate: 1.1 },
  'Mädchen Lotta': { geschlecht: 'weiblich', pitch: 1.6, rate: 1.08 },
  'Gildemeisterin Vera': { geschlecht: 'weiblich', pitch: 0.85, rate: 0.92 },
  'Händler Pius': { geschlecht: 'maennlich', pitch: 1.0, rate: 1.05 },
  'Alchemistin Mira': { geschlecht: 'weiblich', pitch: 1.18, rate: 1.06 },
  'Hauptmann Severin': { geschlecht: 'maennlich', pitch: 0.68, rate: 0.9 },
  'Schmiedemeisterin Odette': { geschlecht: 'weiblich', pitch: 0.9, rate: 0.97 },
  'Diebin Lene': { geschlecht: 'weiblich', pitch: 1.05, rate: 1.14 },
  'Fischerin Alva': { geschlecht: 'weiblich', pitch: 1.02, rate: 1.0 },
  'Netzmacher Joris': { geschlecht: 'maennlich', pitch: 0.85, rate: 0.93 },
  'Bergmann Kolja': { geschlecht: 'maennlich', pitch: 0.66, rate: 0.9 },
  'Älteste Hilda': { geschlecht: 'weiblich', pitch: 0.8, rate: 0.84 },
  'Holzfäller Bertram': { geschlecht: 'maennlich', pitch: 0.72, rate: 0.92 },
  'Sägemüllerin Ida': { geschlecht: 'weiblich', pitch: 1.1, rate: 1.03 },
  'Bergführerin Talia': { geschlecht: 'weiblich', pitch: 1.0, rate: 1.02 },
  'Glutschmiedin Yara': { geschlecht: 'weiblich', pitch: 0.94, rate: 0.99 },
  'Aschenpriesterin Nyra': { geschlecht: 'weiblich', pitch: 0.82, rate: 0.88 },
  'Aschenfürst Malachar': { geschlecht: 'maennlich', pitch: 0.5, rate: 0.8 },
  'Erzähler': { geschlecht: 'neutral', pitch: 0.78, rate: 0.9 },
  'Erzählerin': { geschlecht: 'neutral', pitch: 0.95, rate: 0.9 },
};

const WEIBLICH_MUSTER = /in\b|frau|mädchen|mutter|priesterin|königin|hexe|wirtin|jägerin|kapitänin|bäuerin|händlerin|schmiedemeisterin|alchemistin|gildemeisterin|diebin|fischerin|älteste|sägemüllerin|bergführerin|glutschmiedin|aschenpriesterin|bürgermeisterin/i;
const KIND_MUSTER = /junge|mädchen|kind/i;
const ALT_MUSTER = /älteste|förster|hagen|hilda|greis|oma|opa/i;

/** Deterministisches Stimmprofil für jeden Namen. */
export function stimmProfil(name: string): StimmProfil {
  const bekannt = BEKANNTE[name];
  const rng = seedRng(namensSeed('stimme:' + name));
  const geschlecht: StimmGeschlecht = bekannt?.geschlecht
    ?? (WEIBLICH_MUSTER.test(name) ? 'weiblich' : 'maennlich');
  const kind = KIND_MUSTER.test(name);
  const alt = ALT_MUSTER.test(name);
  const basisPitch = kind ? 1.5 : alt ? 0.78
    : geschlecht === 'weiblich' ? 1.08 : 0.82;
  return {
    name,
    geschlecht,
    pitch: bekannt?.pitch ?? round2(basisPitch + (rng() - 0.5) * 0.34),
    rate: bekannt?.rate ?? round2((alt ? 0.87 : 0.98) + (rng() - 0.5) * 0.22),
    volume: bekannt?.volume ?? 1,
    stimmenIndex: Math.floor(rng() * 997),
  };
}

/** Erzähler + Hauptstory-Figuren sprechen immer (Cutscenes/Kapitel). */
export const STORY_SPRECHER = new Set([
  'Erzähler', 'Erzählerin', 'Aschenfürst Malachar', 'Diebin Lene',
]);

/**
 * Darf diese Figur hörbar sprechen? Nur Questgeber (aus den
 * Quest-Definitionen) und Story-Sprecher. Rest: stumm.
 */
export function darfSprechen(name: string, questGeber: ReadonlySet<string>): boolean {
  return STORY_SPRECHER.has(name) || questGeber.has(name);
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Dialogtext fürs Vorlesen säubern (Emoji/Markdown/Platzhalter raus). */
export function sprechText(text: string): string {
  return text
    .replace(/\{[^}]*\}/g, '')
    .replace(/[*_#>`~]/g, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/^[A-Za-zÄÖÜäöüß .'-]+:\s*[„"]/u, '„') // "Marla: „…" → nur Satz
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lange Texte satzweise teilen (Chrome bricht >~200 Zeichen gern ab). */
export function satzTeile(text: string, maxZeichen = 180): string[] {
  const saetze = text.match(/[^.!?…]+[.!?…]+["“”']?\s*|[^.!?…]+$/g) ?? [text];
  const teile: string[] = [];
  let aktuell = '';
  for (const satz of saetze) {
    if (aktuell && (aktuell + satz).length > maxZeichen) {
      teile.push(aktuell.trim());
      aktuell = satz;
    } else {
      aktuell += satz;
    }
  }
  if (aktuell.trim()) teile.push(aktuell.trim());
  return teile.filter(Boolean);
}

/** Geschätzte Sprechdauer – für Untertitel/Cutscene ohne TTS-Ende. */
export function sprechDauerMs(text: string, rate = 1): number {
  const zeichen = sprechText(text).length;
  // ~14 Zeichen/Sekunde bei rate 1 (deutsche TTS-Erfahrungswert).
  return Math.round(clamp((zeichen / (14 * rate)) * 1000, 900, 30000));
}

/** Lautstärke aus Distanz: nah voll, ab 45 m stumm. */
export function distanzLautstaerke(distanz: number | undefined): number {
  if (distanz === undefined) return 1;
  if (distanz <= 3) return 1;
  if (distanz >= 45) return 0;
  return round2(1 - (distanz - 3) / 42);
}

interface Wartender {
  profil: StimmProfil;
  text: string;
  prioritaet: number;
  volume: number;
  onEnde?: () => void;
}

export interface StimmenOptionen {
  /** Startzustand; sonst aus localStorage (Standard: an). */
  aktiv?: boolean;
  masterLautstaerke?: number;
  onUntertitel?: (u: Untertitel) => void;
  /** Für Tests: eigene speechSynthesis-Attrappe. */
  synth?: SpeechSynthesis | null;
  speicher?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

const SPEICHER_KEY = 'auralis-neu-stimmen-v1';

export class StimmenSystem {
  private synth: SpeechSynthesis | null;
  private speicher: Pick<Storage, 'getItem' | 'setItem'> | null;
  private onUntertitel?: (u: Untertitel) => void;
  private warteschlange: Wartender[] = [];
  private sprichtGerade = false;
  private stimmenCache: SpeechSynthesisVoice[] = [];
  aktiv: boolean;
  masterLautstaerke: number;

  constructor(opt: StimmenOptionen = {}) {
    this.synth = opt.synth !== undefined ? opt.synth
      : (typeof window !== 'undefined' && 'speechSynthesis' in window
        ? window.speechSynthesis : null);
    this.speicher = opt.speicher !== undefined ? opt.speicher
      : (typeof localStorage !== 'undefined' ? localStorage : null);
    this.onUntertitel = opt.onUntertitel;
    this.masterLautstaerke = clamp(opt.masterLautstaerke ?? 1, 0, 1);
    this.aktiv = opt.aktiv ?? this.gespeichertAktiv();
    if (this.synth) {
      this.stimmenLaden();
      // Stimmen laden asynchron nach (Chrome) – Cache aktualisieren.
      this.synth.onvoiceschanged = () => this.stimmenLaden();
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) this.stopp();
        });
      }
    }
  }

  private gespeichertAktiv(): boolean {
    try {
      const raw = this.speicher?.getItem(SPEICHER_KEY);
      if (raw) return (JSON.parse(raw) as { aktiv?: boolean }).aktiv !== false;
    } catch { /* kaputter Speicher = Standard an */ }
    return true;
  }

  /** An/aus – persistiert, Aus stoppt sofort alles Laufende. */
  setAktiv(aktiv: boolean): void {
    this.aktiv = aktiv;
    try { this.speicher?.setItem(SPEICHER_KEY, JSON.stringify({ aktiv })); }
    catch { /* Speicher voll/blockiert: Zustand gilt für die Sitzung */ }
    if (!aktiv) this.stopp();
  }

  setMasterLautstaerke(v: number): void {
    this.masterLautstaerke = clamp(v, 0, 1);
  }

  /** Ist TTS auf diesem Gerät überhaupt verfügbar? */
  verfuegbar(): boolean { return this.synth !== null; }

  /** Deutsche Stimmen (sortiert = deterministische Auswahlbasis). */
  deutscheStimmen(): SpeechSynthesisVoice[] {
    return this.stimmenCache
      .filter((s) => s.lang.toLowerCase().startsWith('de'))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private stimmenLaden(): void {
    this.stimmenCache = this.synth?.getVoices() ?? [];
  }

  /**
   * Passende Systemstimme zum Profil: Geschlecht per Namens-Heuristik
   * filtern (Katja/Hedda/Anna … vs. Stefan/Markus …), darin per
   * stimmenIndex deterministisch wählen. Ohne de-Stimme: null
   * (Browser-Standard + Pitch/Rate tragen die Unterscheidung).
   */
  stimmeFuer(profil: StimmProfil): SpeechSynthesisVoice | null {
    const de = this.deutscheStimmen();
    if (de.length === 0) return null;
    const weiblichNamen = /katja|hedda|anna|petra|marlene|vicki|amala|female|frau/i;
    const maennlichNamen = /stefan|markus|conrad|klaus|yannick|male|mann/i;
    let pool = de;
    if (profil.geschlecht === 'weiblich') {
      const f = de.filter((s) => weiblichNamen.test(s.name));
      if (f.length) pool = f;
    } else if (profil.geschlecht === 'maennlich') {
      const m = de.filter((s) => maennlichNamen.test(s.name));
      if (m.length) pool = m;
    }
    return pool[profil.stimmenIndex % pool.length];
  }

  /**
   * Charakter spricht. Gibt die geschätzte Dauer (ms) zurück – auch
   * wenn TTS aus/nicht verfügbar ist (Untertitel/Cutscene takten
   * damit weiter, statt zu hängen).
   */
  sprechen(name: string, text: string, opt: SprechOptionen = {}): number {
    const profil = stimmProfil(name);
    const sauber = sprechText(text);
    const dauer = sprechDauerMs(sauber, profil.rate);
    this.onUntertitel?.({ sprecher: name, text: sauber, dauerMs: dauer });
    if (!this.aktiv || !this.synth || !sauber) {
      opt.onEnde?.();
      return dauer;
    }
    const volume = profil.volume * this.masterLautstaerke
      * distanzLautstaerke(opt.distanz);
    if (volume <= 0.01) { opt.onEnde?.(); return dauer; }
    const eintrag: Wartender = {
      profil, text: sauber,
      prioritaet: opt.prioritaet ?? 0, volume, onEnde: opt.onEnde,
    };
    if (opt.sofort) {
      this.warteschlange = [];
      this.synth.cancel();
      this.sprichtGerade = false;
      this.warteschlange.unshift(eintrag);
    } else {
      // Nach Priorität einreihen, Laufendes nie unterbrechen.
      const idx = this.warteschlange.findIndex((w) => w.prioritaet < eintrag.prioritaet);
      if (idx === -1) this.warteschlange.push(eintrag);
      else this.warteschlange.splice(idx, 0, eintrag);
      // Warteschlange deckeln: alte Grüße verfallen statt Stau.
      if (this.warteschlange.length > 6) {
        const verworfen = this.warteschlange.splice(6);
        for (const v of verworfen) v.onEnde?.();
      }
    }
    this.naechster();
    return dauer;
  }

  /** Erzähler-Stimme für Cutscene-/Kapitel-Texte. */
  erzaehlen(text: string, opt: SprechOptionen = {}): number {
    return this.sprechen('Erzähler', text, { prioritaet: 5, ...opt });
  }

  stopp(): void {
    const wartend = this.warteschlange;
    this.warteschlange = [];
    this.sprichtGerade = false;
    this.synth?.cancel();
    for (const w of wartend) w.onEnde?.();
  }

  spricht(): boolean { return this.sprichtGerade; }
  wartend(): number { return this.warteschlange.length; }

  private naechster(): void {
    if (this.sprichtGerade || !this.synth) return;
    const eintrag = this.warteschlange.shift();
    if (!eintrag) return;
    this.sprichtGerade = true;
    const teile = satzTeile(eintrag.text);
    let rest = teile.length;
    const fertig = () => {
      if (--rest > 0) return;
      this.sprichtGerade = false;
      eintrag.onEnde?.();
      this.naechster();
    };
    for (const teil of teile) {
      const u = new SpeechSynthesisUtterance(teil);
      u.lang = 'de-DE';
      u.pitch = clamp(eintrag.profil.pitch, 0.5, 2);
      u.rate = clamp(eintrag.profil.rate, 0.5, 2);
      u.volume = clamp(eintrag.volume, 0, 1);
      const stimme = this.stimmeFuer(eintrag.profil);
      if (stimme) u.voice = stimme;
      u.onend = fertig;
      u.onerror = fertig; // Fehler darf die Schlange nie blockieren
      this.synth.speak(u);
    }
    if (teile.length === 0) fertig();
  }
}
