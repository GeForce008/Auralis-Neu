// Auralis Neu v1.5.0 – Strand C: Story-Cutscenes (Kamera + Letterbox
// + Dialog-/Stimmen-Hooks).
//
// Ergänzt die bestehende HUD-Szene (hud.ts showSzene, nur Text) um
// echte Kameraarbeit: Schwenks/Fahrten zwischen Sprechern, Letterbox-
// Balken, Kapitel-Intros, Überspringen, Entscheidungen am Szenenende.
// Dieses Modul besitzt KEINE THREE-Objekte und kein HUD: main.ts
// bekommt pro Frame Kamera-Position/Blickziel und Ereignisse und
// setzt sie auf die echte Kamera (Input-Sperre ebenfalls dort).
//
// Ablauf einer Zeile: Untertitel zeigen → Stimme sprechen (stimme.ts)
// → weiter, wenn TTS fertig ODER Mindestdauer vorbei + Klick/E.
// Ohne TTS (aus/nicht verfügbar) taktet die geschätzte Sprechdauer,
// die Szene hängt nie. prefers-reduced-motion: keine Kamerafahrten,
// nur Schnitte + Fade der Balken (ui_design_no_0815 Regel 8).

import type { DialogZeile, EntscheidungDef } from './quests';
import { KAPITEL, NPCS } from './story';
import { sprechDauerMs, stimmProfil } from '../engine/stimme';

export interface Vec3 { x: number; y: number; z: number }

export type EasingArt = 'sanft' | 'linear' | 'dramatisch';

export interface KameraShot {
  von: Vec3;
  zu: Vec3;
  blickVon: Vec3;
  blickZu: Vec3;
  dauerSek: number;
  easing?: EasingArt;
}

export interface CutsceneZeile extends DialogZeile {
  /** Shot-Index, ab dem diese Zeile läuft (Standard: Zeilen-Index). */
  shot?: number;
  /** Mindest-Anzeigedauer (ms); Standard aus Textlänge geschätzt. */
  minMs?: number;
}

export interface CutsceneDef {
  id: string;
  titel: string;
  shots: KameraShot[];
  zeilen: CutsceneZeile[];
  entscheidung?: EntscheidungDef;
  /** Erzähler-Intro vor der ersten Zeile (optional). */
  intro?: string;
}

export type CutsceneEreignis =
  | { art: 'start'; id: string; titel: string }
  | { art: 'zeile'; index: number; zeile: CutsceneZeile; dauerMs: number }
  | { art: 'entscheidung'; entscheidung: EntscheidungDef }
  | { art: 'ende'; id: string; uebersprungen: boolean };

export interface CutsceneHooks {
  onEreignis?: (e: CutsceneEreignis) => void;
  /** Dialogzeile vorlesen; Rückgabe = geschätzte Dauer (ms).
   *  onEnde darf früher feuern (echtes TTS-Ende). */
  sprechen?: (sprecher: string, text: string, onEnde: () => void) => number;
  /** Input sperren/freigeben (main.ts: Steuerung + HUD-Prompt). */
  onInputSperre?: (gesperrt: boolean) => void;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t),
});

export function easing(art: EasingArt, t: number): number {
  const x = clamp(t, 0, 1);
  switch (art) {
    case 'linear': return x;
    case 'dramatisch': return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    default: return x * x * (3 - 2 * x); // smoothstep, sanft rein/raus
  }
}

/** Kamera-Stand eines Shots zum Zeitpunkt t (0..1). Rein/testbar. */
export function shotKamera(shot: KameraShot, t: number,
                           reduziert = false): { pos: Vec3; blick: Vec3 } {
  if (reduziert) return { pos: { ...shot.zu }, blick: { ...shot.blickZu } };
  const e = easing(shot.easing ?? 'sanft', t);
  return { pos: lerp3(shot.von, shot.zu, e), blick: lerp3(shot.blickVon, shot.blickZu, e) };
}

/** Gesamt-/Zeilen-Dauer schätzen (für Fortschritt + Skip-Anzeige). */
export function cutsceneDauerMs(def: CutsceneDef): number {
  const zeilenMs = def.zeilen.reduce(
    (s, z) => s + (z.minMs ?? sprechDauerMs(z.text, stimmProfil(z.sprecher).rate)), 0);
  const introMs = def.intro ? sprechDauerMs(def.intro, stimmProfil('Erzähler').rate) : 0;
  return introMs + zeilenMs;
}

export class CutsceneSpieler {
  private def: CutsceneDef | null = null;
  private hooks: CutsceneHooks;
  private reduziert: boolean;
  private zeileIdx = -1;
  private zeileT = 0;
  private zeileDauerMs = 0;
  private stimmeFertig = true;
  private introLaeuft = false;
  private entscheidungOffen = false;
  kamera: { pos: Vec3; blick: Vec3 } | null = null;

  constructor(hooks: CutsceneHooks = {}, opt: { reduziert?: boolean } = {}) {
    this.hooks = hooks;
    this.reduziert = opt.reduziert
      ?? (typeof window !== 'undefined'
        && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) ?? false;
  }

  laeuft(): boolean { return this.def !== null; }
  aktuelleZeile(): CutsceneZeile | null {
    return this.def && this.zeileIdx >= 0 ? this.def.zeilen[this.zeileIdx] ?? null : null;
  }

  starten(def: CutsceneDef): void {
    if (this.def) this.beenden(true);
    this.def = def;
    this.zeileIdx = -1;
    this.entscheidungOffen = false;
    this.hooks.onInputSperre?.(true);
    this.hooks.onEreignis?.({ art: 'start', id: def.id, titel: def.titel });
    if (def.intro) {
      this.introLaeuft = true;
      this.zeileT = 0;
      this.stimmeFertig = false;
      this.zeileDauerMs = this.hooks.sprechen
        ? this.hooks.sprechen('Erzähler', def.intro, () => { this.stimmeFertig = true; })
        : sprechDauerMs(def.intro, stimmProfil('Erzähler').rate);
      if (!this.hooks.sprechen) this.stimmeFertig = true;
    } else {
      this.naechsteZeile();
    }
    this.kameraAktualisieren(0);
  }

  /** Weiter (E/Klick): erst Stimme zu Ende lassen, dann nächste Zeile.
   *  Doppel-Weiter überspringt die laufende Zeile bewusst. */
  weiter(): void {
    if (!this.def || this.entscheidungOffen) return;
    if (!this.stimmeFertig && this.zeileT * 1000 < this.zeileDauerMs * 0.6) {
      this.stimmeFertig = true; // erster Druck: Zeile als gelesen markieren
      this.zeileT = this.zeileDauerMs / 1000;
      return;
    }
    if (this.introLaeuft) { this.introLaeuft = false; this.naechsteZeile(); return; }
    this.naechsteZeile();
  }

  /** Alles überspringen (Esc/Überspringen-Button). Entscheidung bleibt. */
  ueberspringen(): void {
    if (!this.def) return;
    if (this.def.entscheidung && !this.entscheidungOffen) {
      this.entscheidungOffen = true;
      this.hooks.onEreignis?.({ art: 'entscheidung', entscheidung: this.def.entscheidung });
      return;
    }
    this.beenden(true);
  }

  /** main.ts meldet die getroffene Entscheidung → Szene endet. */
  entscheidungGetroffen(): void {
    if (this.def) this.beenden(false);
  }

  /** Pro Frame: Kamera + Auto-Weiter nach Zeilen-Dauer. */
  update(dt: number): { pos: Vec3; blick: Vec3 } | null {
    if (!this.def) return null;
    this.zeileT += clamp(dt, 0, 0.1);
    this.kameraAktualisieren(this.zeileT);
    const dauerVorbei = this.zeileT * 1000 >= this.zeileDauerMs;
    if (dauerVorbei && this.stimmeFertig && !this.entscheidungOffen) {
      if (this.introLaeuft) { this.introLaeuft = false; this.naechsteZeile(); }
      else this.naechsteZeile();
    }
    return this.kamera;
  }

  private naechsteZeile(): void {
    if (!this.def) return;
    this.zeileIdx++;
    const zeile = this.def.zeilen[this.zeileIdx];
    if (!zeile) {
      if (this.def.entscheidung && !this.entscheidungOffen) {
        this.entscheidungOffen = true;
        this.hooks.onEreignis?.({ art: 'entscheidung', entscheidung: this.def.entscheidung });
      } else {
        this.beenden(false);
      }
      return;
    }
    this.zeileT = 0;
    this.stimmeFertig = false;
    const geschaetzt = zeile.minMs
      ?? sprechDauerMs(zeile.text, stimmProfil(zeile.sprecher).rate);
    this.zeileDauerMs = this.hooks.sprechen
      ? Math.max(geschaetzt, this.hooks.sprechen(zeile.sprecher, zeile.text,
          () => { this.stimmeFertig = true; }))
      : geschaetzt;
    if (!this.hooks.sprechen) this.stimmeFertig = true;
    this.hooks.onEreignis?.({ art: 'zeile', index: this.zeileIdx, zeile,
      dauerMs: this.zeileDauerMs });
    this.kameraAktualisieren(0);
  }

  private kameraAktualisieren(zeileT: number): void {
    if (!this.def || this.def.shots.length === 0) { this.kamera = null; return; }
    const zeile = this.aktuelleZeile();
    const shotIdx = clamp(zeile?.shot ?? Math.max(0, this.zeileIdx),
      0, this.def.shots.length - 1);
    const shot = this.def.shots[shotIdx];
    const t = shot.dauerSek > 0 ? zeileT / shot.dauerSek : 1;
    this.kamera = shotKamera(shot, t, this.reduziert);
  }

  private beenden(uebersprungen: boolean): void {
    const def = this.def;
    this.def = null;
    this.kamera = null;
    this.hooks.onInputSperre?.(false);
    if (def) this.hooks.onEreignis?.({ art: 'ende', id: def.id, uebersprungen });
  }
}

// ---------- Szenen aus vorhandenen Daten bauen ----------

/**
 * Quest-Szene (szeneAnnahme/szeneAbgabe aus story.ts) → Cutscene:
 * Kamera fährt abwechselnd über die Schulter der Sprecher.
 * `positionVon` liefert die Live-Position eines NPCs (main.ts),
 * ohne Angabe wird um den Spieler-Anker inszeniert.
 */
export function cutsceneAusDialog(
  id: string, titel: string, zeilen: DialogZeile[],
  anker: Vec3,
  positionVon?: (name: string) => Vec3 | null,
  entscheidung?: EntscheidungDef,
): CutsceneDef {
  const shots: KameraShot[] = zeilen.map((zeile, i) => {
    const sprecherPos = positionVon?.(zeile.sprecher) ?? anker;
    const kopf: Vec3 = { x: sprecherPos.x, y: sprecherPos.y + 1.55, z: sprecherPos.z };
    // Wechsel: gerade Zeilen näher (Close-up), ungerade weiter (Halbtotale).
    const abstand = i % 2 === 0 ? 3.2 : 5.2;
    const winkel = (i * 0.9) % (Math.PI * 2);
    const von: Vec3 = {
      x: kopf.x + Math.sin(winkel) * (abstand + 1.6),
      y: kopf.y + 0.7,
      z: kopf.z + Math.cos(winkel) * (abstand + 1.6),
    };
    const zu: Vec3 = {
      x: kopf.x + Math.sin(winkel + 0.35) * abstand,
      y: kopf.y + 0.25,
      z: kopf.z + Math.cos(winkel + 0.35) * abstand,
    };
    return { von, zu, blickVon: kopf, blickZu: kopf,
             dauerSek: Math.max(2.5, sprechDauerMs(zeile.text) / 1000),
             easing: i === 0 ? 'dramatisch' : 'sanft' };
  });
  return { id, titel, shots, zeilen: zeilen.map((z) => ({ ...z })), entscheidung };
}

const KAPITEL_INTROS: Record<number, { intro: string; sprecher: string; zeile: string }> = {
  1: { intro: 'Grauwacht. Eine Stadt, die auf einem Siegel steht – und so tut, als wäre das normal.',
       sprecher: 'Bürgermeisterin Elna', zeile: 'Du bist also der, von dem Marla spricht. Gut. Wir haben ein Problem im Keller – und es kratzt.' },
  2: { intro: 'Der Eichenwald ist verstummt. Kein Vogel, kein Wind. Nur Asche zwischen den Wurzeln.',
       sprecher: 'Jägerin Fenja', zeile: 'Hörst du das? Nichts. Genau das macht mir Angst. Die Wölfe sind nicht das Problem – sie sind das Symptom.' },
  3: { intro: 'Die Salzbucht glitzert, und jeder hier lächelt eine Spur zu breit. Salz und Lügen.',
       sprecher: 'Kapitänin Runa', zeile: 'An Land gelten meine Regeln, Fremder. Und die erste lautet: Frag nicht, was in den Fässern ist.' },
  4: { intro: 'Goldmarkt. Hier fließt Gold – und neuerdings auch etwas Dunkleres durch die Lagerhäuser.',
       sprecher: 'Gildemeisterin Vera', zeile: 'Die Gilde blutet, und ich will wissen, wer das Messer hält. Diskret. Schnell. Endgültig.' },
  5: { intro: 'Die tiefen Orte rufen. Gruften, Grotten, Kerne – Auralis zeigt, was unter seiner Haut liegt.',
       sprecher: 'Förster Hagen', zeile: 'Der Wald soll schlafen dürfen. Aber etwas unter ihm ist aufgewacht, und es träumt von Feuer.' },
  6: { intro: 'Das Aschenreich. Der Boden glüht, die Luft schmeckt nach Schwefel und alten Schwüren.',
       sprecher: 'Aschenpriesterin Nyra', zeile: 'Du trägst die Siegel wie eine Kette, Held. Ich weiß, wem sie gehört. Und ich habe ihn verraten.' },
  7: { intro: 'Der Aschenkern. Hier endet die Geschichte der Aschekrone – so oder so.',
       sprecher: 'Aschenfürst Malachar', zeile: 'Komm näher, Siegelträger. Ich habe dreihundert Jahre auf jemanden gewartet, der mich loslässt.' },
};

/** Kapitel-Intro-Cutscene (1..7) mit Erzähler + Schlüsselfigur. */
export function kapitelCutscene(kapitel: number, anker: Vec3): CutsceneDef | null {
  const daten = KAPITEL_INTROS[kapitel];
  const titel = KAPITEL[kapitel];
  if (!daten || !titel) return null;
  const npc = NPCS.find((n) => n.name === daten.sprecher);
  const ziel: Vec3 = npc?.x !== undefined && npc?.z !== undefined
    ? { x: npc.x, y: anker.y, z: npc.z } : anker;
  const def = cutsceneAusDialog(`kapitel_${kapitel}`, titel,
    [{ sprecher: daten.sprecher, text: daten.zeile }], ziel);
  def.intro = daten.intro;
  // Eröffnungsfahrt: weit oben → auf die Figur zu (Establishing Shot).
  def.shots.unshift({
    von: { x: ziel.x + 26, y: ziel.y + 18, z: ziel.z + 26 },
    zu: { x: ziel.x + 7, y: ziel.y + 3.2, z: ziel.z + 7 },
    blickVon: { x: ziel.x, y: ziel.y + 2, z: ziel.z },
    blickZu: { x: ziel.x, y: ziel.y + 1.6, z: ziel.z },
    dauerSek: Math.max(4, sprechDauerMs(daten.intro) / 1000),
    easing: 'dramatisch',
  });
  for (const z of def.zeilen) z.shot = 1;
  return def;
}

// ---------- Letterbox-Bühne (eigenes DOM, nicht hud.ts) ----------

/**
 * Letterbox + Untertitel + Skip als eigenes Overlay. Look: dunkles
 * Anthrazit + Messinglinie (Auralis-Thema), Balken fahren per
 * transform ein (kein Layout-Thrash), Untertitel groß und lesbar,
 * Skip-Button ≥44 px. In Node (Tests) ist die Klasse inert.
 */
export class CutsceneBuehne {
  private wurzel: HTMLElement | null = null;
  private nameEl: HTMLElement | null = null;
  private textEl: HTMLElement | null = null;
  private titelEl: HTMLElement | null = null;

  constructor(private onWeiter: () => void, private onSkip: () => void) {}

  zeigen(titel: string): void {
    if (typeof document === 'undefined') return;
    this.verstecken();
    const wurzel = document.createElement('div');
    wurzel.setAttribute('aria-live', 'polite');
    wurzel.style.cssText = 'position:fixed;inset:0;z-index:60;pointer-events:none;'
      + 'font-family:Georgia,"Times New Roman",serif';
    const balken = (oben: boolean) => {
      const b = document.createElement('div');
      b.style.cssText = `position:absolute;left:0;right:0;${oben ? 'top:0' : 'bottom:0'};`
        + 'height:11vh;background:#0b0906;'
        + `border-${oben ? 'bottom' : 'top'}:2px solid #c9a227;`
        + `transform:translateY(${oben ? '-100%' : '100%'});`
        + 'transition:transform 450ms ease-out';
      wurzel.appendChild(b);
      requestAnimationFrame(() => { b.style.transform = 'translateY(0)'; });
      return b;
    };
    balken(true);
    const unten = balken(false);
    this.titelEl = document.createElement('div');
    this.titelEl.textContent = titel;
    this.titelEl.style.cssText = 'position:absolute;top:2.2vh;left:0;right:0;'
      + 'text-align:center;color:#e8dcc0;font-size:clamp(15px,2.4vw,24px);'
      + 'letter-spacing:.14em;text-transform:uppercase;pointer-events:none';
    wurzel.appendChild(this.titelEl);
    const inhalt = document.createElement('div');
    inhalt.style.cssText = 'position:absolute;left:50%;bottom:2vh;'
      + 'transform:translateX(-50%);width:min(860px,94vw);text-align:center;'
      + 'pointer-events:auto';
    this.nameEl = document.createElement('div');
    this.nameEl.style.cssText = 'color:#c9a227;font-size:15px;font-weight:700;'
      + 'letter-spacing:.08em;text-transform:uppercase;margin-bottom:4px';
    this.textEl = document.createElement('div');
    this.textEl.style.cssText = 'color:#f2ead6;font-size:clamp(17px,2.2vw,22px);'
      + 'line-height:1.45;text-shadow:0 2px 8px #000;min-height:2.6em';
    const knopfReihe = document.createElement('div');
    knopfReihe.style.cssText = 'display:flex;gap:10px;justify-content:center;margin-top:8px';
    const weiter = document.createElement('button');
    weiter.textContent = 'Weiter (E)';
    weiter.style.cssText = knopfStil(true);
    weiter.onclick = () => this.onWeiter();
    const skip = document.createElement('button');
    skip.textContent = 'Überspringen';
    skip.style.cssText = knopfStil(false);
    skip.onclick = () => this.onSkip();
    knopfReihe.append(weiter, skip);
    inhalt.append(this.nameEl, this.textEl, knopfReihe);
    unten.appendChild(inhalt);
    document.body.appendChild(wurzel);
    this.wurzel = wurzel;
  }

  zeile(sprecher: string, text: string): void {
    if (this.nameEl) this.nameEl.textContent = sprecher;
    if (this.textEl) this.textEl.textContent = text;
  }

  verstecken(): void {
    this.wurzel?.remove();
    this.wurzel = null;
    this.nameEl = this.textEl = this.titelEl = null;
  }
}

function knopfStil(primaer: boolean): string {
  return 'min-height:44px;padding:10px 22px;border-radius:8px;cursor:pointer;'
    + 'font:inherit;font-size:15px;font-weight:700;'
    + (primaer
      ? 'background:#c9a227;color:#171207;border:2px solid #e8dcc0'
      : 'background:rgba(20,16,10,.85);color:#e8dcc0;border:2px solid #6e5a2a');
}
