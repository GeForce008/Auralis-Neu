// Auralis Neu – Sound (Stufe 2, NUR Spiel, nie Editor).
// Alles prozedural per WebAudio: keine Dateien, keine Lizenzfragen.
// Start erst nach Nutzer-Klick/Taste (Autoplay-Regel der Browser):
// main.ts ruft unlock() bei der ersten Geste auf.

export interface SoundZustand {
  bereit: boolean;
  stumm: boolean;
  lautstaerke: number; // 0..1
  regen: boolean;
  umgebung: boolean;
}

const SPEICHER_KEY = 'auralis-neu-sound';

export class SoundSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private rauschPuffer: AudioBuffer | null = null;
  private regenGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private umgebungLaeuft = false;
  private vogelTimer = 4;
  private regenAn = false;

  lautstaerke = 0.8;
  stumm = false;

  constructor() {
    try {
      const raw = localStorage.getItem(SPEICHER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { lautstaerke?: unknown; stumm?: unknown };
        if (typeof parsed.lautstaerke === 'number') {
          this.lautstaerke = Math.min(1, Math.max(0, parsed.lautstaerke));
        }
        if (typeof parsed.stumm === 'boolean') this.stumm = parsed.stumm;
      }
    } catch {
      // Kaputte Einstellung: Standardwerte gelten, kein Absturz.
    }
  }

  private speichern(): void {
    try {
      localStorage.setItem(SPEICHER_KEY,
        JSON.stringify({ lautstaerke: this.lautstaerke, stumm: this.stumm }));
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
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.master.gain.value = this.stumm ? 0 : this.lautstaerke;
      // Ein Rausch-Puffer für Schritte, Wind und Regen (wiederverwendet).
      const laenge = this.ctx.sampleRate * 2;
      this.rauschPuffer = this.ctx.createBuffer(1, laenge, this.ctx.sampleRate);
      const daten = this.rauschPuffer.getChannelData(0);
      for (let i = 0; i < laenge; i++) daten[i] = Math.random() * 2 - 1;
      this.umgebungStarten();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setLautstaerke(wert: number): void {
    this.lautstaerke = Math.min(1, Math.max(0, wert));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(
        this.stumm ? 0 : this.lautstaerke, this.ctx.currentTime, 0.03);
    }
    this.speichern();
  }

  setStumm(stumm: boolean): void {
    this.stumm = stumm;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(
        this.stumm ? 0 : this.lautstaerke, this.ctx.currentTime, 0.03);
    }
    this.speichern();
  }

  zustand(): SoundZustand {
    return {
      bereit: this.ctx !== null && this.ctx.state === 'running',
      stumm: this.stumm,
      lautstaerke: this.lautstaerke,
      regen: this.regenAn,
      umgebung: this.umgebungLaeuft,
    };
  }

  // ---------- Umgebung: Wind (immer draußen), Regen, Vögel am Tag ----------
  private umgebungStarten(): void {
    if (!this.ctx || !this.master || !this.rauschPuffer || this.umgebungLaeuft) return;
    const ctx = this.ctx;

    // Wind: gefiltertes Rauschen, langsam atmende Lautstärke.
    const windQuelle = ctx.createBufferSource();
    windQuelle.buffer = this.rauschPuffer;
    windQuelle.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 380;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.028;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoStaerke = ctx.createGain();
    lfoStaerke.gain.value = 0.014;
    lfo.connect(lfoStaerke);
    lfoStaerke.connect(this.windGain.gain);
    windQuelle.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    windQuelle.start();
    lfo.start();

    // Regen: helleres Rauschen, Lautstärke wird in update() geregelt.
    const regenQuelle = ctx.createBufferSource();
    regenQuelle.buffer = this.rauschPuffer;
    regenQuelle.loop = true;
    regenQuelle.playbackRate.value = 0.7;
    const regenFilter = ctx.createBiquadFilter();
    regenFilter.type = 'bandpass';
    regenFilter.frequency.value = 1600;
    regenFilter.Q.value = 0.4;
    this.regenGain = ctx.createGain();
    this.regenGain.gain.value = 0;
    regenQuelle.connect(regenFilter);
    regenFilter.connect(this.regenGain);
    this.regenGain.connect(this.master);
    regenQuelle.start();

    this.umgebungLaeuft = true;
  }

  /**
   * Pro Frame: Regen-Geräusch an/aus, Wind im Dungeon leiser,
   * Vogelzwitschern nur draußen am Tag bei trockenem Wetter.
   */
  update(dt: number, umgebung: { draussen: boolean; regen: boolean; tag: boolean }): void {
    if (!this.ctx || !this.umgebungLaeuft) return;
    const jetzt = this.ctx.currentTime;
    this.regenAn = umgebung.draussen && umgebung.regen;
    if (this.regenGain) {
      this.regenGain.gain.setTargetAtTime(this.regenAn ? 0.11 : 0, jetzt, 0.6);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(umgebung.draussen ? 0.028 : 0.006, jetzt, 0.8);
    }
    if (umgebung.draussen && umgebung.tag && !umgebung.regen) {
      this.vogelTimer -= dt;
      if (this.vogelTimer <= 0) {
        this.vogelTimer = 3 + Math.random() * 7;
        this.vogel();
      }
    }
  }

  private vogel(): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const grund = 2300 + Math.random() * 900;
    // Zwei kurze Zwitscher-Silben mit Frequenz-Bogen.
    for (let i = 0; i < 2; i++) {
      const t = t0 + i * 0.16;
      osc.frequency.setValueAtTime(grund, t);
      osc.frequency.exponentialRampToValueAtTime(grund * 1.35, t + 0.05);
      osc.frequency.exponentialRampToValueAtTime(grund * 0.9, t + 0.11);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.035, t + 0.03);
      gain.gain.linearRampToValueAtTime(0, t + 0.12);
    }
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.4);
  }

  // ---------- Einmal-Geräusche ----------
  private rauschen(dauer: number, filterTyp: BiquadFilterType,
    freqVon: number, freqBis: number, laut: number): void {
    if (!this.ctx || !this.master || !this.rauschPuffer) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const quelle = ctx.createBufferSource();
    quelle.buffer = this.rauschPuffer;
    quelle.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = ctx.createBiquadFilter();
    filter.type = filterTyp;
    filter.frequency.setValueAtTime(freqVon, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqBis), t0 + dauer);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(laut, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dauer);
    quelle.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    quelle.start(t0, Math.random() * 1.5);
    quelle.stop(t0 + dauer + 0.02);
  }

  private ton(typ: OscillatorType, freqVon: number, freqBis: number,
    dauer: number, laut: number, verzoegerung = 0): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + verzoegerung;
    const osc = ctx.createOscillator();
    osc.type = typ;
    osc.frequency.setValueAtTime(freqVon, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqBis), t0 + dauer);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(laut, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dauer);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dauer + 0.02);
  }

  /** Schritt: dumpfer Rausch-Tupfer, Sprint etwas heller/lauter. */
  schritt(sprint: boolean): void {
    this.rauschen(0.09, 'lowpass', sprint ? 750 : 520, 180, sprint ? 0.16 : 0.11);
  }

  /** Schwertschwung: Rauschen mit fallendem Bandpass („Wusch“). */
  schwert(): void {
    this.rauschen(0.18, 'bandpass', 1900, 420, 0.22);
  }

  /** Treffer auf Gegner: dumpfer Schlag + kurzes Reißen. */
  treffer(): void {
    this.ton('triangle', 170, 65, 0.16, 0.3);
    this.rauschen(0.1, 'bandpass', 900, 300, 0.16);
  }

  /** Spieler wird getroffen. */
  schaden(): void {
    this.ton('sawtooth', 220, 90, 0.2, 0.12);
  }

  /** Portal / Reise: aufsteigender magischer Ton. */
  portal(): void {
    this.ton('sine', 320, 920, 0.65, 0.16);
    this.ton('sine', 640, 1840, 0.65, 0.06, 0.05);
    this.rauschen(0.55, 'bandpass', 600, 2400, 0.05);
  }

  /** UI-Klick. */
  klick(): void {
    this.ton('triangle', 720, 560, 0.06, 0.08);
  }

  /** Quest angenommen/abgeschlossen, Stufenaufstieg. */
  quest(): void {
    this.ton('sine', 660, 660, 0.14, 0.12);
    this.ton('sine', 880, 880, 0.22, 0.12, 0.13);
  }
}
