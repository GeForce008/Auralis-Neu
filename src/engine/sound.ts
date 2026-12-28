// Auralis Neu – Sounddesign (v0.7.0 Teil C, NUR Spiel, nie Editor).
// Alles prozedural per WebAudio: keine Dateien, keine Lizenzfragen.
// v1.1.1 (Ronnys Bugliste): insgesamt sanfter/wärmer – Grillen tiefer,
// langsamer und deutlich leiser, Musik mit Lowpass, leiseren Spitzen,
// längeren Takten und mehr Pausen, Ambiente/Effekte ohne schrille Kanten.
// Lautstärke-Einstellungen und API sind dabei unverändert geblieben.
//
// Aufbau: Master -> Musik-, Effekt-, Ambiente- und UI-Bus (alle vier
// getrennt regelbar, Einstellungsmenü). Dazu Stumm als Master-Schalter.
//
// Musik: pro Region ein eigenes, sanftes Muster (Akkorde + Arpeggio),
// Wechsel mit Crossfade über eigene Regions-Gains. Ambiente: Stadt
// (Murmel + ferne Glocken), Wald (Vögel/Wind/Blätter), Hafen (Möwen/
// Wellen), Nacht (Grillen/Eule), Keller (Tropfen). Schritte je Untergrund.
//
// Einbindung (main.ts):
//   sound.unlock() bei erster Geste (wie bisher).
//   pro Frame: sound.update(dt, { draussen, regen, tag, region: aktuelleRegion() })
//     region = 'grauwacht'|'wald'|'hafen'|'keller' – Nacht wird aus `tag`
//     abgeleitet (draußen + Nacht = Nacht-Musik/Ambiente).
//   Alternativ direkt: sound.setRegion('stadt'|'wald'|'hafen'|'nacht'|'keller'|'aus')
//   Schritte: sound.schritt(untergrund, sprint) mit
//     untergrund = 'gras'|'weg'|'stein'|'sand'|'holz'
//     (alter Aufruf schritt(sprint:boolean) geht weiter).
//   Lautstärke: setMusikLautstaerke(0..1) / setEffektLautstaerke(0..1).

export type MusikRegion = 'stadt' | 'wald' | 'hafen' | 'nacht' | 'keller' | 'aus';
export type Untergrund = 'gras' | 'weg' | 'stein' | 'sand' | 'holz';

export interface SoundZustand {
  bereit: boolean;
  stumm: boolean;
  lautstaerke: number; // Master 0..1 (alt)
  musikLautstaerke: number; // 0..1
  effektLautstaerke: number; // 0..1
  ambienteLautstaerke: number; // 0..1
  uiLautstaerke: number; // 0..1
  region: MusikRegion;
  musikLaeuft: boolean;
  regen: boolean;
  umgebung: boolean;
}

export interface SoundUmgebung {
  draussen: boolean;
  regen: boolean;
  tag: boolean;
  /** Regions-ID aus der Map ('grauwacht'|'wald'|'hafen'|'keller') oder MusikRegion. */
  region?: string;
}

/** Map-Regions-ID + Tageszeit -> Musik/Ambiente-Region. */
export function regionAusGebiet(regionId: string | undefined, draussen: boolean, tag: boolean): MusikRegion {
  if (!draussen || regionId === 'keller') return 'keller';
  if (!tag) return 'nacht';
  if (regionId === 'wald') return 'wald';
  if (regionId === 'hafen') return 'hafen';
  return 'stadt';
}

const SPEICHER_KEY = 'auralis-neu-sound';
const endlich = (w: number, ersatz = 0): number => (Number.isFinite(w) ? w : ersatz);
const clamp01 = (w: number) => Math.min(1, Math.max(0, endlich(w)));
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- Musik-Muster je Region ----------
// Akkorde als MIDI-Noten (Pad), Arpeggio zieht aus Akkord + Oktave.
// takte = Akkordfolge, taktDauer in Sekunden, arpSchritt = Abstand der
// Arpeggio-Noten (0 = kein Arpeggio), arpDichte = Wahrscheinlichkeit.
interface MusikMuster {
  takte: number[][];
  taktDauer: number;
  arpSchritt: number;
  arpDichte: number;
  padTyp: OscillatorType;
  arpTyp: OscillatorType;
  padLaut: number;
  arpLaut: number;
  bass: boolean;
  /** Lowpass-Grenze der Region (Hz): nimmt den Höhen die Schärfe. */
  filterHz: number;
}

const MUSTER: Record<Exclude<MusikRegion, 'aus'>, MusikMuster> = {
  // Grauwacht: warmes C-Dur, Laute/Harfe-Gefühl. Pad bleibt Dreieck
  // (durch den Lowpass warm), Arpeggio jetzt Sinus statt Dreieck.
  stadt: {
    takte: [
      [48, 55, 59, 64], // Cmaj7 (C G B E)
      [45, 52, 55, 60], // Am7
      [41, 48, 53, 57], // Fmaj7
      [43, 50, 55, 59], // G6
    ],
    taktDauer: 6.4, arpSchritt: 0.8, arpDichte: 0.5,
    padTyp: 'triangle', arpTyp: 'sine', padLaut: 0.028, arpLaut: 0.03, bass: true,
    filterHz: 1800,
  },
  // Eichenwald: D-Dorisch, langsam, viel Luft. Schlussakkord jetzt Am7
  // statt A7sus mit C# – keine Spannungsspitze mehr vor dem Neustart.
  wald: {
    takte: [
      [50, 57, 60, 64], // Dm9-artig (D A C E)
      [48, 55, 59, 62], // Cadd9
      [46, 53, 57, 60], // Bb maj7
      [45, 52, 55, 60], // Am7 (A E G C)
    ],
    taktDauer: 8.0, arpSchritt: 2.0, arpDichte: 0.38,
    padTyp: 'sine', arpTyp: 'sine', padLaut: 0.03, arpLaut: 0.027, bass: true,
    filterHz: 1500,
  },
  // Salzbucht: G-Dur, wellenförmiges Arpeggio wie Wasser am Kai.
  hafen: {
    takte: [
      [43, 50, 55, 59], // G
      [40, 47, 52, 55], // Em7
      [48, 55, 59, 62], // Cadd9
      [50, 57, 62, 66], // D
    ],
    taktDauer: 6.8, arpSchritt: 0.85, arpDichte: 0.55,
    padTyp: 'triangle', arpTyp: 'sine', padLaut: 0.026, arpLaut: 0.028, bass: true,
    filterHz: 1700,
  },
  // Nacht: A-Moll, sehr sparsam. Schlussakkord Em7 statt E7 mit G# –
  // der Leitton war der schrillste Ton der ganzen Nachtmusik.
  nacht: {
    takte: [
      [45, 52, 57, 60], // Am
      [41, 48, 53, 57], // Fmaj7
      [43, 50, 55, 59], // G
      [40, 47, 52, 55], // Em7 (E B E G)
    ],
    taktDauer: 9.0, arpSchritt: 2.25, arpDichte: 0.3,
    padTyp: 'sine', arpTyp: 'sine', padLaut: 0.027, arpLaut: 0.024, bass: true,
    filterHz: 1300,
  },
  // Keller: fast keine Musik – nur ein tiefer, seltener Bordun-Ton.
  keller: {
    takte: [
      [38, 45, 50], // D A D
      [36, 43, 48], // C G C
    ],
    taktDauer: 11.0, arpSchritt: 0, arpDichte: 0,
    padTyp: 'sine', arpTyp: 'sine', padLaut: 0.02, arpLaut: 0, bass: false,
    filterHz: 700,
  },
};

export class SoundSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musikBus: GainNode | null = null;
  private effektBus: GainNode | null = null;
  private ambienteBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private hall: ConvolverNode | null = null;
  private hallGain: GainNode | null = null;
  private rauschPuffer: AudioBuffer | null = null;
  private umgebungLaeuft = false;
  private regenAn = false;
  private draussen = true;
  private tag = true;

  // Ambiente-Loops (Gain je Quelle, Crossfade über Zielwerte)
  private windGain: GainNode | null = null;
  private regenGain: GainNode | null = null;
  private murmelGain: GainNode | null = null;
  private wellenGain: GainNode | null = null;
  private wellenFilter: BiquadFilterNode | null = null;
  private grillenGain: GainNode | null = null;

  // Musik
  private region: MusikRegion = 'stadt';
  /** true, sobald main.ts die Region vorgibt (update-region/setGebiet). */
  private regionVonMain = false;
  private regionsGains = new Map<MusikRegion, GainNode>();
  private taktIndex = 0;
  private naechsterTakt = 0; // AudioContext-Zeit
  private arpIndex = 0;
  private musikGestartet = false;

  // Ambiente-Einzelereignisse (Timer in Sekunden)
  private vogelTimer = 3;
  private glockenTimer = 14;
  private moewenTimer = 5;
  private eulenTimer = 9;
  private tropfenTimer = 2.5;
  private blaetterTimer = 6;
  private schrittSeite = 1; // Stereo-Wechsel links/rechts

  lautstaerke = 0.8;
  musikLautstaerke = 0.55;
  effektLautstaerke = 0.9;
  ambienteLautstaerke = 0.9;
  uiLautstaerke = 0.9;
  stumm = false;

  constructor() {
    try {
      const raw = localStorage.getItem(SPEICHER_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Record<string, unknown>;
        if (typeof p.lautstaerke === 'number') this.lautstaerke = clamp01(p.lautstaerke);
        if (typeof p.musikLautstaerke === 'number') this.musikLautstaerke = clamp01(p.musikLautstaerke);
        if (typeof p.effektLautstaerke === 'number') this.effektLautstaerke = clamp01(p.effektLautstaerke);
        if (typeof p.ambienteLautstaerke === 'number') this.ambienteLautstaerke = clamp01(p.ambienteLautstaerke);
        if (typeof p.uiLautstaerke === 'number') this.uiLautstaerke = clamp01(p.uiLautstaerke);
        if (typeof p.stumm === 'boolean') this.stumm = p.stumm;
      }
    } catch {
      // Kaputte Einstellung: Standardwerte gelten, kein Absturz.
    }
  }

  private speichern(): void {
    try {
      localStorage.setItem(SPEICHER_KEY, JSON.stringify({
        lautstaerke: this.lautstaerke,
        musikLautstaerke: this.musikLautstaerke,
        effektLautstaerke: this.effektLautstaerke,
        ambienteLautstaerke: this.ambienteLautstaerke,
        uiLautstaerke: this.uiLautstaerke,
        stumm: this.stumm,
      }));
    } catch {
      // Speicher voll/blockiert: Einstellung gilt nur für diese Sitzung.
    }
  }

  /** Bei erster Nutzer-Geste aufrufen (Klick/Taste). Idempotent. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;

      // Kompressor als Sicherheitsnetz gegen Clipping bei vielen Quellen.
      // Weiches Knie + etwas längeres Release: Spitzen werden gerundet,
      // statt hart abgeschnitten zu pumpen.
      const kompressor = ctx.createDynamicsCompressor();
      kompressor.threshold.value = -19;
      kompressor.knee.value = 20;
      kompressor.ratio.value = 5;
      kompressor.attack.value = 0.008;
      kompressor.release.value = 0.35;
      kompressor.connect(ctx.destination);

      this.master = ctx.createGain();
      this.master.gain.value = this.stumm ? 0 : this.lautstaerke;
      this.master.connect(kompressor);

      this.musikBus = ctx.createGain();
      this.musikBus.gain.value = this.musikLautstaerke;
      this.musikBus.connect(this.master);

      this.effektBus = ctx.createGain();
      this.effektBus.gain.value = this.effektLautstaerke;
      this.effektBus.connect(this.master);

      // Ambiente + UI hängen direkt am Master (nicht mehr am Effekt-Bus),
      // damit alle vier Regler wirklich unabhängig voneinander sind.
      this.ambienteBus = ctx.createGain();
      this.ambienteBus.gain.value = this.ambienteLautstaerke;
      this.ambienteBus.connect(this.master);

      this.uiBus = ctx.createGain();
      this.uiBus.gain.value = this.uiLautstaerke;
      this.uiBus.connect(this.master);

      // Prozeduraler Hall (abklingendes Rauschen als Impulsantwort):
      // Musik/Glocken bekommen Raum, ohne eine einzige Datei.
      this.hall = ctx.createConvolver();
      const hallLaenge = Math.floor(ctx.sampleRate * 2.4);
      const impuls = ctx.createBuffer(2, hallLaenge, ctx.sampleRate);
      for (let kanal = 0; kanal < 2; kanal++) {
        const d = impuls.getChannelData(kanal);
        for (let i = 0; i < hallLaenge; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / hallLaenge, 2.6);
        }
      }
      this.hall.buffer = impuls;
      // Hall-Rückweg durch einen Lowpass: der Raum klingt warm und fern
      // statt hell zu zischen (vorher ging das volle Spektrum durch).
      const hallFilter = ctx.createBiquadFilter();
      hallFilter.type = 'lowpass';
      hallFilter.frequency.value = 2400;
      hallFilter.Q.value = 0.4;
      this.hallGain = ctx.createGain();
      this.hallGain.gain.value = 0.38;
      this.hall.connect(hallFilter);
      hallFilter.connect(this.hallGain);
      this.hallGain.connect(this.master);

      // Ein Rausch-Puffer für Schritte, Wind, Regen, Wellen (wiederverwendet).
      const laenge = ctx.sampleRate * 2;
      this.rauschPuffer = ctx.createBuffer(1, laenge, ctx.sampleRate);
      const daten = this.rauschPuffer.getChannelData(0);
      for (let i = 0; i < laenge; i++) daten[i] = Math.random() * 2 - 1;

      // Regions-Gains für Musik-Crossfade (nur aktive Region ist laut),
      // jede Region hinter ihrem eigenen Lowpass (filterHz im Muster).
      for (const r of Object.keys(MUSTER) as Array<Exclude<MusikRegion, 'aus'>>) {
        const g = ctx.createGain();
        g.gain.value = r === this.region ? 1 : 0;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = Math.min(20000, Math.max(100, endlich(MUSTER[r].filterHz, 1600)));
        filter.Q.value = 0.4;
        g.connect(filter);
        filter.connect(this.musikBus);
        this.regionsGains.set(r, g);
      }

      this.umgebungStarten();
      this.naechsterTakt = ctx.currentTime + 0.15;
      this.musikGestartet = true;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  // ---------- Lautstärken ----------
  setLautstaerke(wert: number): void {
    this.lautstaerke = clamp01(wert);
    this.master?.gain.setTargetAtTime(
      this.stumm ? 0 : this.lautstaerke, this.ctx?.currentTime ?? 0, 0.03);
    this.speichern();
  }

  setMusikLautstaerke(wert: number): void {
    this.musikLautstaerke = clamp01(wert);
    this.musikBus?.gain.setTargetAtTime(
      this.musikLautstaerke, this.ctx?.currentTime ?? 0, 0.05);
    this.speichern();
  }

  setEffektLautstaerke(wert: number): void {
    this.effektLautstaerke = clamp01(wert);
    this.effektBus?.gain.setTargetAtTime(
      this.effektLautstaerke, this.ctx?.currentTime ?? 0, 0.05);
    this.speichern();
  }

  /** Alias (HUD/Einstellungen nennen den Regler „Effekte“). */
  setEffekteLautstaerke(wert: number): void {
    this.setEffektLautstaerke(wert);
  }

  setAmbienteLautstaerke(wert: number): void {
    this.ambienteLautstaerke = clamp01(wert);
    this.ambienteBus?.gain.setTargetAtTime(
      this.ambienteLautstaerke, this.ctx?.currentTime ?? 0, 0.05);
    this.speichern();
  }

  setUiLautstaerke(wert: number): void {
    this.uiLautstaerke = clamp01(wert);
    this.uiBus?.gain.setTargetAtTime(
      this.uiLautstaerke, this.ctx?.currentTime ?? 0, 0.03);
    this.speichern();
  }

  setStumm(stumm: boolean): void {
    this.stumm = stumm;
    this.master?.gain.setTargetAtTime(
      this.stumm ? 0 : this.lautstaerke, this.ctx?.currentTime ?? 0, 0.03);
    this.speichern();
  }

  zustand(): SoundZustand {
    return {
      bereit: this.ctx !== null && this.ctx.state === 'running',
      stumm: this.stumm,
      lautstaerke: this.lautstaerke,
      musikLautstaerke: this.musikLautstaerke,
      effektLautstaerke: this.effektLautstaerke,
      ambienteLautstaerke: this.ambienteLautstaerke,
      uiLautstaerke: this.uiLautstaerke,
      region: this.region,
      musikLaeuft: this.musikGestartet && this.region !== 'aus',
      regen: this.regenAn,
      umgebung: this.umgebungLaeuft,
    };
  }

  // ---------- Region / Musik-Wechsel ----------
  /**
   * Musik + Ambiente auf eine Region stellen (Crossfade ~4 s).
   * 'aus' = Musik aus, Ambiente bleibt (Wind/Regen laufen weiter).
   */
  setRegion(region: MusikRegion): void {
    this.regionVonMain = true;
    this.regionWechseln(region);
  }

  private regionWechseln(region: MusikRegion): void {
    if (region === this.region) return;
    const alt = this.region;
    this.region = region;
    this.taktIndex = 0;
    this.arpIndex = 0;
    if (this.ctx) {
      const jetzt = this.ctx.currentTime;
      const altGain = this.regionsGains.get(alt);
      if (altGain) {
        altGain.gain.cancelScheduledValues(jetzt);
        altGain.gain.setTargetAtTime(0, jetzt, 1.4); // ~4 s ausblenden
      }
      const neuGain = this.regionsGains.get(region);
      if (neuGain) {
        neuGain.gain.cancelScheduledValues(jetzt);
        neuGain.gain.setTargetAtTime(1, jetzt, 1.4);
      }
      // Neuer Takt startet bald, damit der Wechsel nicht erst nach
      // einem vollen alten Takt hörbar wird.
      this.naechsterTakt = Math.min(this.naechsterTakt, jetzt + 0.8);
    }
  }

  /** Bequemer Einstieg aus main.ts: Map-Region + draußen/Tag. */
  setGebiet(regionId: string | undefined, draussen: boolean, tag: boolean): void {
    this.regionVonMain = true;
    this.setRegion(regionAusGebiet(regionId, draussen, tag));
  }

  // ---------- Ambiente-Loops ----------
  private loopRauschen(filterTyp: BiquadFilterType, freq: number, q: number,
    rate: number): { quelle: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } {
    const ctx = this.ctx!;
    const quelle = ctx.createBufferSource();
    quelle.buffer = this.rauschPuffer;
    quelle.loop = true;
    quelle.playbackRate.value = Math.min(4, Math.max(0.1, endlich(rate, 1)));
    const filter = ctx.createBiquadFilter();
    filter.type = filterTyp;
    filter.frequency.value = Math.min(20000, Math.max(20, endlich(freq, 800)));
    filter.Q.value = Math.min(20, Math.max(0.01, endlich(q, 0.8)));
    const gain = ctx.createGain();
    gain.gain.value = 0;
    quelle.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienteBus!);
    quelle.start();
    return { quelle, filter, gain };
  }

  private umgebungStarten(): void {
    if (!this.ctx || !this.ambienteBus || !this.rauschPuffer || this.umgebungLaeuft) return;
    const ctx = this.ctx;

    // Wind: gefiltertes Rauschen, langsam atmende Lautstärke.
    const wind = this.loopRauschen('lowpass', 380, 0.5, 1);
    this.windGain = wind.gain;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.07;
    const windLfoStaerke = ctx.createGain();
    windLfoStaerke.gain.value = 0.008;
    windLfo.connect(windLfoStaerke);
    windLfoStaerke.connect(this.windGain.gain);
    windLfo.start();

    // Regen: Rauschen, aber tiefer angesetzt – 1600 Hz zischte zu hell.
    this.regenGain = this.loopRauschen('bandpass', 1100, 0.4, 0.7).gain;

    // Stadt-Murmel: dunkles, waberndes Stimmen-Band (zwei Filter + LFO).
    const murmel = this.loopRauschen('bandpass', 520, 0.9, 0.5);
    this.murmelGain = murmel.gain;
    const murmelLfo = ctx.createOscillator();
    murmelLfo.frequency.value = 0.23;
    const murmelLfoStaerke = ctx.createGain();
    murmelLfoStaerke.gain.value = 130;
    murmelLfo.connect(murmelLfoStaerke);
    murmelLfoStaerke.connect(murmel.filter.frequency);
    murmelLfo.start();

    // Wellen: tiefes Rauschen, Filter + Lautstärke rollen langsam an/ab.
    const wellen = this.loopRauschen('lowpass', 620, 0.6, 0.42);
    this.wellenGain = wellen.gain;
    this.wellenFilter = wellen.filter;
    const wellenLfo = ctx.createOscillator();
    wellenLfo.frequency.value = 0.09; // ~11 s pro Welle
    const wellenLfoFilter = ctx.createGain();
    wellenLfoFilter.gain.value = 220;
    wellenLfo.connect(wellenLfoFilter);
    wellenLfoFilter.connect(wellen.filter.frequency);
    const wellenLfoGain = ctx.createGain();
    wellenLfoGain.gain.value = 0.018;
    wellenLfo.connect(wellenLfoGain);
    wellenLfoGain.connect(this.wellenGain.gain);
    wellenLfo.start();

    // Grillen (v1.1.1 komplett entschärft): vorher zwei hohe Sinus-
    // Pfeifen (4250/4680 Hz) mit harter Rechteck-Pulsung (17/21 Hz) –
    // genau der nervige Ton aus Ronnys Bugliste. Jetzt deutlich tiefer
    // und wärmer (1780/2140 Hz, hinter einem Lowpass), langsame Sinus-
    // Pulsung (5/6,3 Hz, nie ganz aus), stereo verteilt, plus ein
    // langsames Atmen (~20 s), damit es nie als Dauerpfeifen steht.
    // Zielpegel in update(): 0,005 statt 0,016.
    this.grillenGain = ctx.createGain();
    this.grillenGain.gain.value = 0;
    const grillenFilter = ctx.createBiquadFilter();
    grillenFilter.type = 'lowpass';
    grillenFilter.frequency.value = 2600;
    grillenFilter.Q.value = 0.4;
    const grillenAtem = ctx.createGain();
    grillenAtem.gain.value = 0.78;
    const atemLfo = ctx.createOscillator();
    atemLfo.type = 'sine';
    atemLfo.frequency.value = 0.05;
    const atemStaerke = ctx.createGain();
    atemStaerke.gain.value = 0.22;
    atemLfo.connect(atemStaerke);
    atemStaerke.connect(grillenAtem.gain);
    atemLfo.start();
    this.grillenGain.connect(grillenFilter);
    grillenFilter.connect(grillenAtem);
    grillenAtem.connect(this.ambienteBus);
    for (const [freq, pulsHz, panWert] of [[1780, 5, -0.45], [2140, 6.3, 0.45]] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      // Leichte Tonhöhen-Drift, damit kein starrer Messton entsteht.
      const drift = ctx.createOscillator();
      drift.type = 'sine';
      drift.frequency.value = 0.11 + pulsHz * 0.01;
      const driftStaerke = ctx.createGain();
      driftStaerke.gain.value = 18;
      drift.connect(driftStaerke);
      driftStaerke.connect(osc.frequency);
      const am = ctx.createGain();
      am.gain.value = 0.55;
      const amLfo = ctx.createOscillator();
      amLfo.type = 'sine';
      amLfo.frequency.value = pulsHz;
      const amStaerke = ctx.createGain();
      amStaerke.gain.value = 0.35; // Puls pendelt 0,2..0,9, kein An/Aus
      amLfo.connect(amStaerke);
      amStaerke.connect(am.gain);
      const pegel = ctx.createGain();
      pegel.gain.value = 0.35;
      const pan = ctx.createStereoPanner();
      pan.pan.value = panWert;
      osc.connect(am);
      am.connect(pegel);
      pegel.connect(pan);
      pan.connect(this.grillenGain);
      osc.start();
      amLfo.start();
      drift.start();
    }

    this.umgebungLaeuft = true;
  }

  /**
   * Pro Frame: Ambiente-Ziele + Einzelereignisse + Musik-Scheduler.
   * `region` ist die Map-Regions-ID (grauwacht/wald/hafen/keller);
   * ohne Angabe bleibt die per setRegion() gesetzte Region.
   */
  update(dt: number, umgebung: SoundUmgebung): void {
    dt = Math.min(0.25, Math.max(0, endlich(dt)));
    this.draussen = umgebung.draussen;
    this.tag = umgebung.tag;
    if (umgebung.region !== undefined) {
      this.setGebiet(umgebung.region, umgebung.draussen, umgebung.tag);
    } else if (!this.regionVonMain && this.region !== 'aus') {
      // Fallback ohne Regions-Angabe aus main.ts: Stadt/Nacht/Keller
      // aus draußen+Tag ableiten (Wald/Hafen brauchen die Region).
      this.regionWechseln(regionAusGebiet(undefined, umgebung.draussen, umgebung.tag));
    }
    if (!this.ctx || !this.umgebungLaeuft) return;
    const jetzt = this.ctx.currentTime;
    const r = this.region;
    this.regenAn = umgebung.draussen && umgebung.regen;

    // Loop-Zielpegel je Region/Wetter (weiche Übergänge = Crossfade).
    const ziel = (g: GainNode | null, wert: number, tau = 0.9) =>
      g?.gain.setTargetAtTime(clamp01(wert), jetzt, Math.max(0.01, endlich(tau, 0.9)));
    ziel(this.regenGain, this.regenAn ? 0.07 : 0, 1.0);
    ziel(this.windGain, !umgebung.draussen ? 0.004
      : r === 'wald' ? 0.03 : r === 'hafen' ? 0.026 : r === 'nacht' ? 0.015 : 0.018, 1.1);
    ziel(this.murmelGain, r === 'stadt' && !this.regenAn ? 0.036 : 0, 1.4);
    ziel(this.wellenGain, r === 'hafen' ? 0.055 : 0, 1.5);
    ziel(this.grillenGain, r === 'nacht' && !this.regenAn ? 0.005 : 0, 1.8);

    // Einzelereignisse je Region.
    const tick = (timer: number, min: number, max: number, fn: () => void): number => {
      timer -= dt;
      if (timer <= 0) {
        fn();
        return min + Math.random() * (max - min);
      }
      return timer;
    };
    if (umgebung.draussen && !umgebung.regen) {
      if (r === 'wald' && umgebung.tag) {
        this.vogelTimer = tick(this.vogelTimer, 4, 11, () => this.vogel());
        this.blaetterTimer = tick(this.blaetterTimer, 7, 16, () => this.blaetterRascheln());
      } else if (r === 'stadt' && umgebung.tag) {
        this.vogelTimer = tick(this.vogelTimer, 10, 22, () => this.vogel(true));
        this.glockenTimer = tick(this.glockenTimer, 34, 70, () => this.glocke());
      } else if (r === 'hafen') {
        this.moewenTimer = tick(this.moewenTimer, 6, 15, () => this.moewe());
        if (umgebung.tag) this.vogelTimer = tick(this.vogelTimer, 12, 24, () => this.vogel(true));
      } else if (r === 'nacht') {
        this.eulenTimer = tick(this.eulenTimer, 14, 32, () => this.eule());
      }
    }
    if (r === 'keller') {
      this.tropfenTimer = tick(this.tropfenTimer, 1.8, 5.5, () => this.tropfen());
    }

    this.musikPlanen();
  }

  // ---------- Musik-Scheduler (Lookahead über update) ----------
  private musikPlanen(): void {
    if (!this.ctx || this.region === 'aus' || !this.musikGestartet) return;
    const ctx = this.ctx;
    // Nach Tab-Wechsel nicht hunderte Takte nachholen.
    if (this.naechsterTakt < ctx.currentTime - 0.5) {
      this.naechsterTakt = ctx.currentTime + 0.1;
    }
    while (this.naechsterTakt < ctx.currentTime + 1.2) {
      this.taktSpielen(this.region, this.naechsterTakt);
      this.naechsterTakt += MUSTER[this.region].taktDauer;
      this.taktIndex++;
    }
  }

  private taktSpielen(region: Exclude<MusikRegion, 'aus'>, t0: number): void {
    const muster = MUSTER[region];
    const ziel = this.regionsGains.get(region);
    if (!ziel) return;
    const akkorde = muster.takte;
    const akkord = akkorde[this.taktIndex % akkorde.length];
    const dauer = muster.taktDauer;

    // Atempause: jeder achte Takt bleibt fast leer (Pad nur angedeutet,
    // kein Arpeggio) – gegen das Wiederholungs-Nerven der Endlosschleife.
    const atemPause = this.taktIndex % 8 === 7;
    const padFaktor = atemPause ? 0.55 : 1;
    // Bass-Grundton (weich, eine Oktave unter dem Akkord).
    if (muster.bass) {
      this.note(midi(akkord[0] - 12), t0, dauer * 1.05, 'sine', 0.045 * padFaktor, ziel, dauer * 0.35);
    }
    // Pad: Akkordtöne leicht verstimmt doppelt (wärmer, weniger synthetisch).
    for (const m of akkord) {
      this.note(midi(m), t0, dauer * 1.08, muster.padTyp, muster.padLaut * padFaktor, ziel, dauer * 0.38, -4);
      this.note(midi(m), t0, dauer * 1.08, muster.padTyp, muster.padLaut * 0.55 * padFaktor, ziel, dauer * 0.38, 5);
    }
    // Arpeggio: Akkordtöne + Oktave, Muster wechselt je Takt
    // (aufwärts / wellenförmig / abwärts), mit Lücken (Dichte).
    if (muster.arpSchritt > 0 && !atemPause) {
      // Ohne den höchsten Oktavton (akkord[2]+12): der stach heraus.
      const toene = [...akkord.slice(1), akkord[0] + 12, akkord[1] + 12];
      const schritte = Math.floor(dauer / muster.arpSchritt);
      const richtung = this.taktIndex % 3;
      for (let i = 0; i < schritte; i++) {
        if (Math.random() > muster.arpDichte) continue;
        const idx = richtung === 0 ? i % toene.length
          : richtung === 1 ? (toene.length - 1 - Math.abs(((i % (2 * toene.length - 2)) + toene.length - 1) % (2 * toene.length - 2) - (toene.length - 1)))
          : toene.length - 1 - (i % toene.length);
        const t = t0 + i * muster.arpSchritt + (Math.random() - 0.5) * 0.05;
        // Engere Lautstärke-Streuung: keine einzelnen Spitzen mehr.
        const laut = muster.arpLaut * (0.85 + Math.random() * 0.2);
        // Weicher Anschlag (70 ms statt 12 ms): Zupfen statt Piepsen.
        this.note(midi(toene[idx]), t, muster.arpSchritt * 2.6, muster.arpTyp, laut, ziel, 0.07);
        // Nur noch ein Hauch Spieluhr-Oberton nachts (vorher auch Stadt,
        // mehr als doppelt so laut und mit hartem Anschlag).
        if (region === 'nacht') {
          this.note(midi(toene[idx]) * 2, t, muster.arpSchritt * 1.4, 'sine', laut * 0.14, ziel, 0.05);
        }
      }
    }
    this.arpIndex++;
  }

  /** Eine Musiknote mit weicher Hülle, trocken + Hall-Anteil. */
  private note(freq: number, t0: number, dauer: number, typ: OscillatorType,
    laut: number, ziel: GainNode, attack: number, detuneCent = 0): void {
    if (!this.ctx || !Number.isFinite(freq) || freq <= 0) return;
    const ctx = this.ctx;
    t0 = endlich(t0, ctx.currentTime);
    dauer = Math.max(0.05, endlich(dauer, 0.3));
    laut = clamp01(laut);
    attack = Math.max(0.005, endlich(attack, 0.02));
    const osc = ctx.createOscillator();
    osc.type = typ;
    osc.frequency.value = Math.min(20000, Math.max(20, freq));
    osc.detune.value = endlich(detuneCent);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(laut, t0 + Math.max(0.03, attack));
    gain.gain.setTargetAtTime(0.0001, t0 + Math.max(attack, dauer * 0.6), dauer * 0.26);
    osc.connect(gain);
    gain.connect(ziel);
    if (this.hall) {
      const send = ctx.createGain();
      send.gain.value = 0.22;
      gain.connect(send);
      send.connect(this.hall);
    }
    osc.start(t0);
    osc.stop(t0 + dauer + 0.4);
  }

  // ---------- Ambiente-Einzelgeräusche ----------
  private vogel(fern = false): void {
    if (!this.ctx || !this.ambienteBus) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    const grund = 1750 + Math.random() * 700;
    const silben = 2 + Math.floor(Math.random() * 3);
    const laut = fern ? 0.01 : 0.02;
    for (let i = 0; i < silben; i++) {
      const t = t0 + i * (0.15 + Math.random() * 0.05);
      osc.frequency.setValueAtTime(grund * (0.95 + Math.random() * 0.15), t);
      osc.frequency.exponentialRampToValueAtTime(grund * 1.22, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(grund * 0.92, t + 0.12);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(laut, t + 0.05);
      gain.gain.linearRampToValueAtTime(0, t + 0.12);
    }
    osc.connect(gain);
    gain.connect(pan);
    pan.connect(this.ambienteBus);
    osc.start(t0);
    osc.stop(t0 + silben * 0.22 + 0.2);
  }

  /** Ferne Kirchenglocke: unharmonische Teiltöne + Hall. */
  private glocke(): void {
    if (!this.ctx || !this.ambienteBus) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const grund = [196, 220, 174.6][Math.floor(Math.random() * 3)]; // G3/A3/F3
    const schlaege = 2 + Math.floor(Math.random() * 2);
    for (let s = 0; s < schlaege; s++) {
      const t = t0 + s * 1.9;
      for (const [faktor, laut, dauer] of [
        [0.5, 0.034, 3.6], [1, 0.05, 3.2], [1.19, 0.026, 2.2],
        [1.5, 0.019, 1.7], [2.0, 0.028, 2.6], [2.74, 0.007, 1.1],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = grund * faktor;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(laut, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0004, t + dauer);
        osc.connect(gain);
        gain.connect(this.ambienteBus);
        if (this.hall) {
          const send = ctx.createGain();
          send.gain.value = 0.45;
          gain.connect(send);
          send.connect(this.hall);
        }
        osc.start(t);
        osc.stop(t + dauer + 0.1);
      }
    }
  }

  /** Möwenschrei: fallender, leicht rauer Ruf mit Vibrato. */
  private moewe(): void {
    if (!this.ctx || !this.ambienteBus) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const rufe = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < rufe; i++) {
      const t = t0 + i * 0.55;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const grund = 1050 + Math.random() * 250;
      osc.frequency.setValueAtTime(grund, t);
      osc.frequency.exponentialRampToValueAtTime(grund * 1.12, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(grund * 0.62, t + 0.42);
      const vib = ctx.createOscillator();
      vib.frequency.value = 18;
      const vibStaerke = ctx.createGain();
      vibStaerke.gain.value = 30;
      vib.connect(vibStaerke);
      vibStaerke.connect(osc.frequency);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1500;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.026, t + 0.1);
      gain.gain.setTargetAtTime(0.0005, t + 0.3, 0.09);
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(pan);
      pan.connect(this.ambienteBus);
      osc.start(t);
      osc.stop(t + 0.6);
      vib.start(t);
      vib.stop(t + 0.6);
    }
  }

  /** Eule: zwei tiefe, weiche „Huh“-Rufe. */
  private eule(): void {
    if (!this.ctx || !this.ambienteBus) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    for (const [versatz, dauer] of [[0, 0.32], [0.55, 0.55]] as const) {
      const t = t0 + versatz;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392, t);
      osc.frequency.exponentialRampToValueAtTime(349, t + dauer);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.038, t + 0.09);
      gain.gain.setTargetAtTime(0.0005, t + dauer * 0.7, 0.1);
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.2 - 0.6;
      osc.connect(gain);
      gain.connect(pan);
      pan.connect(this.ambienteBus);
      if (this.hall) {
        const send = ctx.createGain();
        send.gain.value = 0.35;
        gain.connect(send);
        send.connect(this.hall);
      }
      osc.start(t);
      osc.stop(t + dauer + 0.3);
    }
  }

  private blaetterRascheln(): void {
    this.rauschen(0.9, 'bandpass', 2400, 1300, 0.013, this.ambienteBus, Math.random() * 1.2 - 0.6);
  }

  /** Wassertropfen im Keller: kurzer Sinus-Plink mit Hall. */
  private tropfen(): void {
    if (!this.ctx || !this.ambienteBus) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const grund = 700 + Math.random() * 450;
    osc.frequency.setValueAtTime(grund, t);
    osc.frequency.exponentialRampToValueAtTime(grund * 0.45, t + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.028, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.22);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    osc.connect(gain);
    gain.connect(pan);
    pan.connect(this.ambienteBus);
    if (this.hall) {
      const send = ctx.createGain();
      send.gain.value = 0.55;
      gain.connect(send);
      send.connect(this.hall);
    }
    osc.start(t);
    osc.stop(t + 0.3);
  }

  // ---------- Einmal-Geräusche (Effekt-Bus) ----------
  private rauschen(dauer: number, filterTyp: BiquadFilterType,
    freqVon: number, freqBis: number, laut: number,
    ziel: GainNode | null = this.effektBus, panWert = 0, q = 0.8): void {
    if (!this.ctx || !ziel || !this.rauschPuffer) return;
    const ctx = this.ctx;
    dauer = Math.max(0.02, endlich(dauer, 0.1));
    freqVon = Math.min(20000, Math.max(40, endlich(freqVon, 800)));
    freqBis = Math.min(20000, Math.max(40, endlich(freqBis, 400)));
    laut = clamp01(laut);
    panWert = Math.min(1, Math.max(-1, endlich(panWert)));
    q = Math.min(20, Math.max(0.01, endlich(q, 0.8)));
    const t0 = ctx.currentTime;
    const quelle = ctx.createBufferSource();
    quelle.buffer = this.rauschPuffer;
    quelle.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = ctx.createBiquadFilter();
    filter.type = filterTyp;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqVon, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqBis), t0 + dauer);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(laut, t0 + Math.min(0.01, dauer * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dauer);
    quelle.connect(filter);
    filter.connect(gain);
    if (panWert !== 0) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = panWert;
      gain.connect(pan);
      pan.connect(ziel);
    } else {
      gain.connect(ziel);
    }
    quelle.start(t0, Math.random() * 1.5);
    quelle.stop(t0 + dauer + 0.02);
  }

  private ton(typ: OscillatorType, freqVon: number, freqBis: number,
    dauer: number, laut: number, verzoegerung = 0, panWert = 0,
    ziel: GainNode | null = this.effektBus): void {
    if (!this.ctx || !ziel) return;
    const ctx = this.ctx;
    dauer = Math.max(0.02, endlich(dauer, 0.15));
    freqVon = Math.min(20000, Math.max(30, endlich(freqVon, 440)));
    freqBis = Math.min(20000, Math.max(30, endlich(freqBis, 440)));
    laut = clamp01(laut);
    panWert = Math.min(1, Math.max(-1, endlich(panWert)));
    const t0 = ctx.currentTime + Math.max(0, endlich(verzoegerung));
    const osc = ctx.createOscillator();
    osc.type = typ;
    osc.frequency.setValueAtTime(freqVon, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqBis), t0 + dauer);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(laut, t0 + Math.min(0.025, dauer * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dauer);
    osc.connect(gain);
    if (panWert !== 0) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = panWert;
      gain.connect(pan);
      pan.connect(ziel);
    } else {
      gain.connect(ziel);
    }
    osc.start(t0);
    osc.stop(t0 + dauer + 0.02);
  }

  /**
   * Schritt je Untergrund. Neuer Aufruf: schritt('gras'|'weg'|'stein'|
   * 'sand'|'holz', sprint). Alter Aufruf schritt(sprint) bleibt gültig
   * (klingt wie 'weg'). Links/rechts wechselt leicht im Stereo-Bild.
   */
  schritt(untergrund: Untergrund | boolean, sprint = false): void {
    const art: Untergrund = typeof untergrund === 'boolean' ? 'weg' : untergrund;
    const schnell = typeof untergrund === 'boolean' ? untergrund : sprint;
    this.schrittSeite = -this.schrittSeite;
    const pan = this.schrittSeite * 0.16;
    const lautFaktor = schnell ? 1.35 : 1;
    switch (art) {
      case 'gras':
        // Weiches Rascheln + dumpfer Tritt.
        this.rauschen(0.13, 'bandpass', 1800, 700, 0.038 * lautFaktor, this.effektBus, pan, 0.6);
        this.rauschen(0.09, 'lowpass', 420, 150, 0.07 * lautFaktor, this.effektBus, pan);
        break;
      case 'stein':
        // Harter Klick + kurzes Klacken (Pflaster/Steinboden).
        this.rauschen(0.05, 'bandpass', 1400, 900, 0.055 * lautFaktor, this.effektBus, pan, 0.9);
        this.ton('triangle', 220 + Math.random() * 50, 115, 0.07, 0.075 * lautFaktor, 0, pan);
        break;
      case 'sand':
        // Längeres, körniges Zischen.
        this.rauschen(0.19, 'bandpass', 2200, 1000, 0.05 * lautFaktor, this.effektBus, pan, 0.5);
        this.rauschen(0.1, 'lowpass', 500, 180, 0.04 * lautFaktor, this.effektBus, pan);
        break;
      case 'holz':
        // Hohler Klopf-Ton (Steg/Brücke/Boden), Tonhöhe wechselt je Fuß.
        this.ton('triangle', this.schrittSeite > 0 ? 165 : 148, 82, 0.13, 0.12 * lautFaktor, 0, pan);
        this.rauschen(0.05, 'bandpass', 800, 450, 0.038 * lautFaktor, this.effektBus, pan, 1.6);
        break;
      default: // 'weg' – Erde/Kies knirscht.
        this.rauschen(0.11, 'bandpass', 950, 380, 0.082 * lautFaktor, this.effektBus, pan, 0.7);
        this.rauschen(0.08, 'lowpass', schnell ? 650 : 480, 180,
          (schnell ? 0.105 : 0.078), this.effektBus, pan);
    }
  }

  /** Schwertschwung: Stereo-Wusch + leiser Metall-Glanz. */
  schwert(): void {
    this.schrittSeite = -this.schrittSeite;
    this.rauschen(0.2, 'bandpass', 1600, 340, 0.14, this.effektBus, this.schrittSeite * 0.35, 1.3);
    this.ton('sine', 2400 + Math.random() * 350, 1500, 0.14, 0.01, 0.02, this.schrittSeite * 0.3);
  }

  /** Treffer auf Gegner: dumpfer Schlag + Rüstung/Klingen-Klirren. */
  treffer(): void {
    this.ton('triangle', 175, 62, 0.17, 0.22);
    this.rauschen(0.1, 'bandpass', 850, 280, 0.11, this.effektBus, 0, 1);
    this.ton('sine', 2100 + Math.random() * 600, 1700, 0.07, 0.012, 0.01);
  }

  /** Spieler wird getroffen: tiefer Stoß + kurzer Schmerz-Ton. */
  schaden(): void {
    this.ton('sawtooth', 200, 80, 0.22, 0.07);
    this.ton('triangle', 130, 58, 0.2, 0.16);
    this.rauschen(0.12, 'lowpass', 620, 190, 0.08);
  }

  /** Blocken/Parieren: helles Metall-Klingen. */
  blocken(): void {
    this.ton('triangle', 2400, 2300, 0.16, 0.022);
    this.ton('sine', 3600, 3450, 0.22, 0.016);
    this.rauschen(0.06, 'bandpass', 2600, 3200, 0.025, this.effektBus, 0, 1);
  }

  /** Gegner besiegt: fallender Ton + Münz-/Beute-Klimpern. */
  gegnerTod(): void {
    this.ton('triangle', 320, 70, 0.4, 0.14);
    this.ton('sine', 1320, 1320, 0.1, 0.034, 0.16);
    this.ton('sine', 1760, 1760, 0.16, 0.032, 0.24);
  }

  /** Portal / Reise: aufsteigender magischer Ton mit Hall. */
  portal(): void {
    this.ton('sine', 320, 880, 0.65, 0.11);
    this.ton('sine', 640, 1560, 0.65, 0.035, 0.05);
    this.ton('sine', 480, 1180, 0.7, 0.028, 0.1);
    this.rauschen(0.55, 'bandpass', 550, 1800, 0.033, this.effektBus, 0, 1.2);
  }

  /** UI-Klick: kurzes, weiches Ticken (eigener UI-Kanal). */
  klick(): void {
    this.ton('triangle', 620, 500, 0.06, 0.05, 0, 0, this.uiBus);
    this.rauschen(0.03, 'bandpass', 1800, 1400, 0.01, this.uiBus, 0, 0.9);
  }

  /** Menü/Fenster öffnen bzw. schließen (UI-Kanal). */
  oeffnen(): void {
    this.rauschen(0.16, 'bandpass', 480, 1200, 0.036, this.uiBus, 0, 1.1);
    this.ton('sine', 500, 720, 0.14, 0.038, 0, 0, this.uiBus);
  }

  schliessen(): void {
    this.rauschen(0.14, 'bandpass', 1100, 420, 0.033, this.uiBus, 0, 1.1);
    this.ton('sine', 650, 450, 0.13, 0.035, 0, 0, this.uiBus);
  }

  /** Kaufen/Verkaufen: Münzen klimpern (UI-Kanal). */
  kaufen(): void {
    for (let i = 0; i < 3; i++) {
      this.ton('triangle', 1900 + Math.random() * 500, 1800, 0.07, 0.02, i * 0.055, 0, this.uiBus);
    }
    this.ton('sine', 2500, 2500, 0.18, 0.026, 0.17, 0, this.uiBus);
  }

  /** Fehler/Ablehnung in der UI: tiefer Doppel-Ton, nicht schrill. */
  fehler(): void {
    this.ton('triangle', 196, 185, 0.14, 0.07, 0, 0, this.uiBus);
    this.ton('triangle', 165, 155, 0.2, 0.07, 0.15, 0, this.uiBus);
  }

  /** Quest angenommen/abgeschlossen: kleine Fanfare (Dur-Dreiklang). */
  quest(): void {
    this.ton('sine', 659, 659, 0.16, 0.08);
    this.ton('sine', 880, 880, 0.18, 0.08, 0.12);
    this.ton('sine', 1175, 1175, 0.34, 0.07, 0.24);
    this.ton('triangle', 440, 440, 0.4, 0.038, 0.24);
  }

  /** Stufenaufstieg: größere Fanfare als Quest. */
  levelUp(): void {
    const toene = [523, 659, 784, 1047];
    toene.forEach((f, i) => this.ton('triangle', f, f, 0.32, 0.082, i * 0.11));
    this.ton('sine', 1319, 1319, 0.5, 0.045, 0.44);
    this.rauschen(0.5, 'bandpass', 800, 2300, 0.026, this.effektBus, 0, 1.1);
  }

  /** Heiltrank / Heilung: warmer, aufsteigender Ton. */
  heilung(): void {
    this.ton('sine', 440, 840, 0.45, 0.07);
    this.ton('sine', 660, 1180, 0.45, 0.036, 0.08);
  }

  /** Bogen spannen (Ladung 0..1): Sehne/Holz knarzt leise. */
  bogenSpannen(ladung = 0.5): void {
    const l = Math.min(1, Math.max(0, ladung));
    this.rauschen(0.16, 'bandpass', 420 + l * 520, 300 + l * 260, 0.018 + l * 0.02,
      this.effektBus, 0, 2.2);
    this.ton('triangle', 110 + l * 55, 92 + l * 45, 0.14, 0.018);
  }

  /** Pfeilschuss: Sehnenschnappen + Pfeilzischen (Kraft 0..1). */
  schuss(kraft = 1): void {
    const k = Math.min(1, Math.max(0.15, kraft));
    this.ton('triangle', 190, 70, 0.11, 0.09 + k * 0.07);
    this.rauschen(0.28, 'bandpass', 2600, 700, 0.035 + k * 0.075,
      this.effektBus, 0, 1.15);
  }

  /** Zauber wirken: aufsteigendes Glitzern, kein schriller Ton. */
  zauber(): void {
    this.ton('sine', 520, 1240, 0.42, 0.055);
    this.ton('sine', 780, 1560, 0.38, 0.032, 0.07);
    this.rauschen(0.4, 'bandpass', 900, 2400, 0.025, this.effektBus, 0, 1.2);
  }

  /** Ins Wasser / Schwimmzug: weiches Platschen. */
  platschen(kraft = 0.5): void {
    const k = Math.min(1, Math.max(0.1, kraft));
    this.rauschen(0.34, 'lowpass', 900, 260, 0.045 + k * 0.075, this.effektBus, 0, 0.7);
    this.rauschen(0.2, 'bandpass', 1500, 650, 0.02 + k * 0.035, this.effektBus, 0, 0.8);
  }

  /** Bauen/Sammeln: Holz-/Stein-Klopfen. */
  hammer(): void {
    this.ton('triangle', 150, 72, 0.12, 0.13);
    this.rauschen(0.06, 'bandpass', 950, 420, 0.055, this.effektBus, 0, 1.1);
  }
}
