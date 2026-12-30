// Auralis Neu – Kampfsystem wie New World (Strang 3): Ausweichen mit
// Ausdauer + i-Frames, Blocken (Schild besser als Waffe), leichter vs.
// schwerer Angriff (Klick vs. Halten/Aufladen), 3 Fähigkeiten mit
// Cooldown je Waffentyp-Gruppe (Tasten 1/2/3 – E ist Interagieren,
// Q Trank, R Bauen-Drehen, darum NICHT Q/E/R) und Waffen-Fortschritt
// je Waffentyp (XP durch Nutzung, Stufen schalten Boni frei).
// Blocken = F halten (F war nur Admin-Fliegen bei offenem Admin-Panel,
// das bleibt so), Ausweichen bleibt Alt.
// Reine Logik: kein DOM, kein Three.js – in Node testbar
// (tools/test-kampf.mjs). main.ts verdrahtet Eingabe/Animation/HUD.

import type { WaffenArt } from './items';

export const WAFFEN_ARTEN: WaffenArt[] = [
  'schwert', 'axt', 'bogen', 'stab', 'dolch', 'streitkolben', 'speer', 'armbrust',
];

export const WAFFEN_LABELS: Record<WaffenArt, string> = {
  schwert: 'Schwert', axt: 'Axt', bogen: 'Bogen', stab: 'Stab',
  dolch: 'Dolch', streitkolben: 'Streitkolben', speer: 'Speer', armbrust: 'Armbrust',
};

/** Fähigkeits-Gruppen: ähnliche Waffen teilen sich die 3 Fähigkeiten. */
export type WaffenGruppe = 'klinge' | 'schwer' | 'stangen' | 'fern' | 'magie';

export function gruppeFuer(art: WaffenArt): WaffenGruppe {
  switch (art) {
    case 'schwert': case 'dolch': return 'klinge';
    case 'axt': case 'streitkolben': return 'schwer';
    case 'speer': return 'stangen';
    case 'bogen': case 'armbrust': return 'fern';
    case 'stab': return 'magie';
  }
}

// ---------- Zahlen (eine Stelle zum Balancieren) ----------
export const AUSDAUER_MAX = 100;
export const AUSDAUER_REGEN = 20;          // pro Sekunde
export const AUSDAUER_REGEN_VERZOEGERUNG = 0.8; // s Ruhe nach Verbrauch
export const AUSWEICHEN_KOSTEN = 35;
export const AUSWEICHEN_IFRAMES = 0.35;    // s unverwundbar
export const AUSWEICHEN_DAUER = 0.45;      // s Roll-/Dash-Dauer
export const AUSWEICHEN_DISTANZ = 4.2;     // m
export const BLOCK_REDUKTION_WAFFE = 0.5;  // 50 % weniger Schaden
export const BLOCK_REDUKTION_SCHILD = 0.8; // 80 % weniger Schaden
export const BLOCK_AUSDAUER_BASIS = 10;    // + Anteil des Rohschadens
export const BLOCK_AUSDAUER_ANTEIL = 0.55;
export const BLOCK_AUSDAUER_SCHILD_FAKTOR = 0.55; // Schild blockt billiger
export const BLOCK_BRUCH_DAUER = 1.0;      // s wehrlos bei leerer Ausdauer
export const SCHWER_MIN_HALTEN = 0.35;     // s halten = schwerer Angriff
export const SCHWER_VOLL_HALTEN = 0.9;     // s halten = volle Ladung
export const SCHWER_MIN_FAKTOR = 1.3;
export const SCHWER_MAX_FAKTOR = 1.9;
export const SCHWER_AUSDAUER = 15;         // bei voller Ladung, anteilig
export const SCHWER_COOLDOWN_FAKTOR = 1.7; // schwer = langsamer danach
export const KRIT_CHANCE_BASIS = 0.12;
export const KRIT_FAKTOR = 1.8;

/** Schwerer Angriff: Haltezeit → Schadensfaktor (1 = nur leichter Klick). */
export function schwererFaktor(halteSek: number): number {
  if (!Number.isFinite(halteSek) || halteSek < SCHWER_MIN_HALTEN) return 1;
  const t = Math.min(1, (halteSek - SCHWER_MIN_HALTEN) / (SCHWER_VOLL_HALTEN - SCHWER_MIN_HALTEN));
  return SCHWER_MIN_FAKTOR + (SCHWER_MAX_FAKTOR - SCHWER_MIN_FAKTOR) * t;
}

/** Ladung 0..1 für die Anzeige (Fadenkreuz-Ring), 0 unter der Schwelle. */
export function schwereLadung(halteSek: number): number {
  if (!Number.isFinite(halteSek) || halteSek < SCHWER_MIN_HALTEN) return 0;
  return Math.min(1, (halteSek - SCHWER_MIN_HALTEN) / (SCHWER_VOLL_HALTEN - SCHWER_MIN_HALTEN));
}

/**
 * Gegner-Stagger (Taumeln, kein Angriff/Bewegung): nur schwere Treffer,
 * Fähigkeiten und Krits werfen Gegner aus dem Tritt.
 */
export function staggerDauer(faktor: number, kritisch: boolean, faehigkeitStagger = 0): number {
  let s = faehigkeitStagger;
  if (faktor >= SCHWER_MIN_FAKTOR) s = Math.max(s, 0.55 + (faktor - SCHWER_MIN_FAKTOR) * 0.7);
  if (kritisch) s = Math.max(s, 0.45);
  return Math.min(1.6, s);
}

// ---------- Fähigkeiten (3 je Gruppe, Tasten 1/2/3) ----------
export type FaehigkeitArt = 'schlag' | 'flaeche' | 'stoss' | 'schuss';

export interface FaehigkeitDef {
  id: string;
  name: string;
  icon: string;
  beschreibung: string;
  cooldown: number;      // s
  faktor: number;        // Schadensfaktor je Treffer/Projektil
  art: FaehigkeitArt;    // schlag = Bogen vor dir, flaeche = um dich,
                         // stoss = Dash nach vorn + Schlag, schuss = Projektil(e)
  reichweiteBonus: number; // m zusätzlich zur Waffen-Reichweite
  radius: number;        // nur flaeche: Radius in m
  stagger: number;       // s Taumeln beim Treffer
  projektile: number;    // nur schuss
}

const f = (id: string, name: string, icon: string, cooldown: number, faktor: number,
  art: FaehigkeitArt, beschreibung: string, extra: Partial<FaehigkeitDef> = {}): FaehigkeitDef => ({
  id, name, icon, cooldown, faktor, art, beschreibung,
  reichweiteBonus: 0, radius: 0, stagger: 0, projektile: 1, ...extra,
});

export const FAEHIGKEITEN: Record<WaffenGruppe, [FaehigkeitDef, FaehigkeitDef, FaehigkeitDef]> = {
  klinge: [
    f('wirbelklinge', 'Wirbelklinge', '🌀', 8, 1.6, 'flaeche',
      'Drehschlag: trifft alle Gegner um dich herum.', { radius: 3.4, stagger: 0.4 }),
    f('ausfallschritt', 'Ausfallschritt', '💨', 6, 1.4, 'stoss',
      'Sprung nach vorn mit Stich – Gegner taumelt.', { stagger: 0.7 }),
    f('klingentanz', 'Klingentanz', '⚔️', 14, 2.4, 'schlag',
      'Wuchtiger Doppelhieb vor dir.', { reichweiteBonus: 0.6, stagger: 0.9 }),
  ],
  schwer: [
    f('spaltschlag', 'Spaltschlag', '🪓', 9, 1.9, 'schlag',
      'Alles in den Schlag: Gegner taumelt lange.', { stagger: 1.2 }),
    f('bodenbeben', 'Bodenbeben', '🌋', 12, 1.5, 'flaeche',
      'Schlag in den Boden: alle um dich taumeln.', { radius: 4.2, stagger: 1.4 }),
    f('hinrichtung', 'Hinrichtung', '☠️', 16, 2.8, 'schlag',
      'Der finale Hieb – langsam, aber verheerend.', { stagger: 1.0 }),
  ],
  stangen: [
    f('speer-stoss', 'Durchstoß', '🔱', 6, 1.5, 'schlag',
      'Langer Stoß weit vor dir.', { reichweiteBonus: 2.0, stagger: 0.7 }),
    f('fegender-speer', 'Fegender Speer', '🌪️', 10, 1.4, 'flaeche',
      'Weiter Schwung um dich herum.', { radius: 4.0, stagger: 0.6 }),
    f('kronenstoss', 'Kronenstoß', '👑', 15, 2.5, 'stoss',
      'Ansturm mit der Speerspitze voraus.', { reichweiteBonus: 1.2, stagger: 1.1 }),
  ],
  fern: [
    f('schnellschuss', 'Schnellschuss', '🏹', 5, 1.1, 'schuss',
      'Sofortiger voller Schuss ohne Spannen.'),
    f('pfeilhagel', 'Pfeilhagel', '🌧️', 12, 0.75, 'schuss',
      'Drei Schüsse schnell hintereinander.', { projektile: 3 }),
    f('durchschuss', 'Durchschuss', '🎯', 15, 2.3, 'schuss',
      'Ein Schuss mit voller Wucht – Ziel taumelt.', { stagger: 1.0 }),
  ],
  magie: [
    f('arkanstoss', 'Arkanstoß', '✨', 7, 1.6, 'schuss',
      'Verdichteter Zauberstoß.'),
    f('arkannova', 'Arkannova', '💜', 12, 1.6, 'flaeche',
      'Magie-Explosion um dich – Gegner taumeln.', { radius: 4.6, stagger: 0.9 }),
    f('aetherblitz', 'Ätherblitz', '⚡', 16, 2.7, 'schuss',
      'Gebündelter Blitz mit Taumel-Wirkung.', { stagger: 1.0 }),
  ],
};

export function faehigkeitenFuer(art: WaffenArt): [FaehigkeitDef, FaehigkeitDef, FaehigkeitDef] {
  return FAEHIGKEITEN[gruppeFuer(art)];
}

// ---------- Waffen-Fortschritt (XP je Waffentyp, Stufen 1–10) ----------
/** Kumulierte XP-Schwellen: Index = Stufe-1. */
export const WAFFEN_STUFEN_XP = [0, 60, 150, 300, 500, 800, 1200, 1700, 2400, 3300];
export const WAFFEN_MAX_STUFE = WAFFEN_STUFEN_XP.length;

export function waffenStufe(xp: number): number {
  const x = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  let stufe = 1;
  for (let i = 0; i < WAFFEN_STUFEN_XP.length; i++) {
    if (x >= WAFFEN_STUFEN_XP[i]) stufe = i + 1;
  }
  return stufe;
}

export interface WaffenBoni {
  stufe: number;
  /** +2 % Schaden je Stufe über 1 (max +18 %). */
  schadenFaktor: number;
  /** +3 max. Ausdauer je Stufe über 1 (max +27). */
  ausdauerBonus: number;
  /** −1,5 % Fähigkeits-Cooldown je Stufe über 1 (max −13,5 %). */
  cooldownFaktor: number;
  /** +0,5 Prozentpunkte Krit-Chance je Stufe über 1 (max +4,5). */
  kritBonus: number;
}

export function waffenBoni(xp: number): WaffenBoni {
  const stufe = waffenStufe(xp);
  const ueber = stufe - 1;
  return {
    stufe,
    schadenFaktor: 1 + ueber * 0.02,
    ausdauerBonus: ueber * 3,
    cooldownFaktor: 1 - ueber * 0.015,
    kritBonus: ueber * 0.005,
  };
}

/** XP für einen Treffer: schwer/Fähigkeit zählt mehr, starke Gegner auch. */
export function xpFuerTreffer(art: 'leicht' | 'schwer' | 'faehigkeit', gegnerLevel = 1): number {
  const basis = art === 'faehigkeit' ? 8 : art === 'schwer' ? 7 : 4;
  return basis + Math.max(0, Math.floor(gegnerLevel) - 1);
}

// ---------- Spielstand (rückwärtskompatibel) ----------
export interface KampfStand {
  version: 1;
  waffenXp: Record<WaffenArt, number>;
}

export function leererKampfStand(): KampfStand {
  return {
    version: 1,
    waffenXp: Object.fromEntries(WAFFEN_ARTEN.map((a) => [a, 0])) as Record<WaffenArt, number>,
  };
}

/**
 * Alten/kaputten Stand tolerant lesen: fehlt das Feld (alle Stände vor
 * diesem Paket) oder sind Einträge Müll, wird 0 genommen statt zu werfen –
 * der restliche Charakterstand lädt unverändert weiter.
 */
export function kampfStandLesen(raw: unknown): KampfStand {
  const stand = leererKampfStand();
  if (!raw || typeof raw !== 'object') return stand;
  const quelle = (raw as { waffenXp?: unknown }).waffenXp;
  if (!quelle || typeof quelle !== 'object') return stand;
  for (const art of WAFFEN_ARTEN) {
    const wert = (quelle as Record<string, unknown>)[art];
    if (typeof wert === 'number' && Number.isFinite(wert)) {
      stand.waffenXp[art] = Math.min(999_999, Math.max(0, Math.floor(wert)));
    }
  }
  return stand;
}

// ---------- Laufzeit-Zustand ----------
export interface BlockErgebnis {
  /** Schaden, der nach Block + Rüstung noch ankommt (vor Rüstungsfaktor). */
  schaden: number;
  ausdauerKosten: number;
  /** Ausdauer reichte nicht: Block bricht, Spieler ist kurz wehrlos. */
  gebrochen: boolean;
}

export class KampfSystem {
  ausdauer = AUSDAUER_MAX;
  /** Waffen-XP je Art (wird gespeichert). */
  waffenXp: Record<WaffenArt, number> = leererKampfStand().waffenXp;
  private regenSperre = 0;
  private iframesT = 0;
  private ausweichT = 0;
  private gebrochenT = 0;
  private cooldowns = new Map<string, number>();
  /** Wird von main gesetzt, solange F gehalten wird. */
  blockt = false;

  maxAusdauer(art: WaffenArt): number {
    return AUSDAUER_MAX + waffenBoni(this.waffenXp[art]).ausdauerBonus;
  }

  get unverwundbar(): boolean { return this.iframesT > 0; }
  get weichtAus(): boolean { return this.ausweichT > 0; }
  get blockGebrochen(): boolean { return this.gebrochenT > 0; }
  /** Kann gerade angreifen/Fähigkeit nutzen (nicht wehrlos, blockt nicht). */
  get handlungsfaehig(): boolean { return this.gebrochenT <= 0 && !this.blockt; }

  update(dt: number, art: WaffenArt): void {
    const d = Math.max(0, Math.min(0.25, dt));
    this.iframesT = Math.max(0, this.iframesT - d);
    this.ausweichT = Math.max(0, this.ausweichT - d);
    this.gebrochenT = Math.max(0, this.gebrochenT - d);
    this.regenSperre = Math.max(0, this.regenSperre - d);
    for (const [id, rest] of this.cooldowns) {
      const neu = rest - d;
      if (neu <= 0) this.cooldowns.delete(id); else this.cooldowns.set(id, neu);
    }
    if (this.regenSperre <= 0) {
      // Beim Blocken regeneriert Ausdauer nur langsam (wie New World).
      const rate = AUSDAUER_REGEN * (this.blockt ? 0.35 : 1);
      this.ausdauer = Math.min(this.maxAusdauer(art), this.ausdauer + rate * d);
    }
    this.ausdauer = Math.min(this.ausdauer, this.maxAusdauer(art));
  }

  /** Ausdauer ausgeben; false = zu wenig (nichts abgezogen). */
  ausgeben(kosten: number): boolean {
    if (kosten <= 0) return true;
    if (this.ausdauer < kosten) return false;
    this.ausdauer -= kosten;
    this.regenSperre = AUSDAUER_REGEN_VERZOEGERUNG;
    return true;
  }

  /** Ausweichen starten (Alt): kostet Ausdauer, gibt i-Frames. */
  ausweichenStarten(): boolean {
    if (this.ausweichT > 0 || this.gebrochenT > 0) return false;
    if (!this.ausgeben(AUSWEICHEN_KOSTEN)) return false;
    this.iframesT = AUSWEICHEN_IFRAMES;
    this.ausweichT = AUSWEICHEN_DAUER;
    this.blockt = false;
    return true;
  }

  /**
   * Geblockter Treffer: Schaden reduziert (Schild 80 %, Waffe 50 %),
   * kostet Ausdauer (Schild billiger). Reicht die Ausdauer nicht,
   * bricht der Block: voller Schaden + kurze Wehrlosigkeit.
   */
  blockTreffer(dmgRoh: number, hatSchild: boolean): BlockErgebnis {
    const kosten = Math.round((BLOCK_AUSDAUER_BASIS + dmgRoh * BLOCK_AUSDAUER_ANTEIL)
      * (hatSchild ? BLOCK_AUSDAUER_SCHILD_FAKTOR : 1));
    if (this.ausdauer < kosten) {
      this.ausdauer = 0;
      this.regenSperre = AUSDAUER_REGEN_VERZOEGERUNG + 0.6;
      this.gebrochenT = BLOCK_BRUCH_DAUER;
      this.blockt = false;
      return { schaden: dmgRoh, ausdauerKosten: kosten, gebrochen: true };
    }
    this.ausdauer -= kosten;
    this.regenSperre = AUSDAUER_REGEN_VERZOEGERUNG;
    const reduktion = hatSchild ? BLOCK_REDUKTION_SCHILD : BLOCK_REDUKTION_WAFFE;
    return {
      schaden: Math.max(0, dmgRoh * (1 - reduktion)),
      ausdauerKosten: kosten, gebrochen: false,
    };
  }

  cooldownRest(def: FaehigkeitDef): number {
    return this.cooldowns.get(def.id) ?? 0;
  }

  /** Anteil 0..1 für die HUD-Abdunklung (1 = gerade benutzt). */
  cooldownAnteil(def: FaehigkeitDef, art: WaffenArt): number {
    const gesamt = def.cooldown * waffenBoni(this.waffenXp[art]).cooldownFaktor;
    return gesamt > 0 ? Math.min(1, this.cooldownRest(def) / gesamt) : 0;
  }

  /** Fähigkeit auslösen: setzt Cooldown (mit Waffen-Stufen-Bonus). */
  faehigkeitStarten(def: FaehigkeitDef, art: WaffenArt): boolean {
    if (this.cooldownRest(def) > 0 || this.gebrochenT > 0) return false;
    this.cooldowns.set(def.id, def.cooldown * waffenBoni(this.waffenXp[art]).cooldownFaktor);
    return true;
  }

  /** Waffen-XP gutschreiben; meldet Stufenaufstieg für den Toast. */
  waffenXpGeben(art: WaffenArt, xp: number): { stufe: number; aufgestiegen: boolean } {
    const vorher = waffenStufe(this.waffenXp[art]);
    this.waffenXp[art] = Math.min(999_999, this.waffenXp[art] + Math.max(0, Math.floor(xp)));
    const nachher = waffenStufe(this.waffenXp[art]);
    return { stufe: nachher, aufgestiegen: nachher > vorher };
  }

  boni(art: WaffenArt): WaffenBoni {
    return waffenBoni(this.waffenXp[art]);
  }

  serialisieren(): KampfStand {
    return { version: 1, waffenXp: { ...this.waffenXp } };
  }

  /** Stand übernehmen (alte Stände ohne Kampf-Feld = alles Stufe 1). */
  laden(raw: unknown): void {
    this.waffenXp = kampfStandLesen(raw).waffenXp;
    this.ausdauer = AUSDAUER_MAX;
    this.cooldowns.clear();
    this.iframesT = 0; this.ausweichT = 0; this.gebrochenT = 0;
    this.blockt = false;
  }
}
