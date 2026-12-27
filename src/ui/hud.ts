// Auralis Neu – UI (deutsch, v0.9.0): Hauptmenü, HUD mit Kompass,
// Quest-Tracker klein links, Minimap, große Karte (M, Canvas),
// Einstellungen im ESC-Menü, Questlog (J), Inventar, Ladebildschirm
// mit Tipps, Perf-Overlay, Debug-Log, Dialog, Admin, Tag/Nacht + Wetter.
// Meldungen erscheinen klein links, nie Bildschirmmitte.

import { logLines, onLog } from '../engine/log';
import type { WetterArt, ZeitPreset } from '../engine/wetter';
import {
  benchmarkGesamt, benchmarkUrteil, type BenchmarkBericht,
} from '../engine/benchmark';

export const SPIEL_VERSION = '0.9.0';

export interface GebietInfo {
  id: string;
  name: string;
  icon: string;
  beschreibung: string;
  /** Reisepunkt auf der Karte (Weltkoordinaten), falls vorhanden. */
  x?: number;
  z?: number;
}

/** Einstellungen (ESC-Menü), in localStorage gespeichert. */
export interface Einstellungen {
  musik: number;    // 0..1
  effekte: number;  // 0..1
  maus: number;     // Faktor 0.4..2
  schatten: boolean;
  stumm: boolean;
}

const EINSTELLUNGEN_KEY = 'auralis-neu-einstellungen-v1';
const EINSTELLUNGEN_STANDARD: Einstellungen = {
  musik: 0.55, effekte: 0.9, maus: 1, schatten: true, stumm: false,
};

function einstellungenLaden(): Einstellungen {
  try {
    const raw = localStorage.getItem(EINSTELLUNGEN_KEY);
    if (!raw) return { ...EINSTELLUNGEN_STANDARD };
    const p = JSON.parse(raw) as Partial<Einstellungen>;
    const zahl = (v: unknown, standard: number, min: number, max: number): number =>
      typeof v === 'number' && Number.isFinite(v)
        ? Math.min(max, Math.max(min, v)) : standard;
    return {
      musik: zahl(p.musik, EINSTELLUNGEN_STANDARD.musik, 0, 1),
      effekte: zahl(p.effekte, EINSTELLUNGEN_STANDARD.effekte, 0, 1),
      maus: zahl(p.maus, EINSTELLUNGEN_STANDARD.maus, 0.4, 2),
      schatten: typeof p.schatten === 'boolean' ? p.schatten : true,
      stumm: typeof p.stumm === 'boolean' ? p.stumm : false,
    };
  } catch {
    return { ...EINSTELLUNGEN_STANDARD };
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
  'Tipp: ESC öffnet Pause und Einstellungen (Ton, Maus, Schatten).',
];

// Karten-Geografie (grob, aus welt.json: Wege/Fluss/Orte). Nord = oben (-Z).
const KARTE = {
  xMin: -430, xMax: 430, zMin: -850, zMax: 850,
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
  ] as { id: string; name: string; icon: string; x: number; z: number; art: string }[],
};

export interface MinimapDot { x: number; z: number; color: string; r?: number }
export interface QuestlogEintrag { titel: string; text: string; status: 'aktiv' | 'erledigt' | 'offen' }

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
  private questBox!: HTMLElement; private questTitle!: HTMLElement; private questText!: HTMLElement;
  private questFortschritt!: HTMLElement; private questFill!: HTMLElement;
  private toasts!: HTMLElement;
  private perfBox!: HTMLElement;
  private logBox!: HTMLElement; private logBody!: HTMLElement;
  private dialogBox!: HTMLElement; private dialogName!: HTMLElement; private dialogText!: HTMLElement;
  private invBox!: HTMLElement; private invBody!: HTMLElement; private invGold!: HTMLElement;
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
  private regler: Record<'musik' | 'effekte' | 'maus', { input: HTMLInputElement; wert: HTMLElement }> =
    {} as Record<'musik' | 'effekte' | 'maus', { input: HTMLInputElement; wert: HTMLElement }>;
  private schattenBtn!: HTMLButtonElement;
  private stummBtn!: HTMLButtonElement;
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
    try {
      localStorage.setItem(EINSTELLUNGEN_KEY, JSON.stringify(this.einstellungen));
    } catch { /* Speicher blockiert: gilt nur für diese Sitzung */ }
    this.cb.onEinstellungen({ ...this.einstellungen });
  }

  private reglerZeile(parent: HTMLElement, key: 'musik' | 'effekte' | 'maus',
                      label: string, min: number, max: number, schritt: number): void {
    const zeile = el('div', 'regler-zeile', parent);
    el('span', 'regler-label', zeile, label);
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min); input.max = String(max); input.step = String(schritt);
    input.className = 'laut-regler';
    input.setAttribute('aria-label', label);
    zeile.appendChild(input);
    const wert = el('span', 'regler-wert', zeile, '');
    this.regler[key] = { input, wert };
    input.oninput = () => {
      this.einstellungen[key] = Number(input.value);
      this.reglerAnzeige();
      this.einstellungenSpeichern();
    };
  }

  private reglerAnzeige(): void {
    const e = this.einstellungen;
    this.regler.musik.input.value = String(e.musik);
    this.regler.musik.wert.textContent = `${Math.round(e.musik * 100)} %`;
    this.regler.effekte.input.value = String(e.effekte);
    this.regler.effekte.wert.textContent = `${Math.round(e.effekte * 100)} %`;
    this.regler.maus.input.value = String(e.maus);
    this.regler.maus.wert.textContent = `${Math.round(e.maus * 100)} %`;
    this.schattenBtn.textContent = e.schatten ? '🌤 Schatten: an' : '🌑 Schatten: aus';
    this.schattenBtn.classList.toggle('active', e.schatten);
    this.stummBtn.textContent = e.stumm ? '🔇 Ton: stumm' : '🔊 Ton: an';
    this.stummBtn.classList.toggle('active', e.stumm);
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

    // Kompass oben Mitte
    const kompass = el('div', 'kompass', r);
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
    this.kompassOrt = el('div', 'kompass-ort', kompass, 'Grauwacht');

    // HUD links oben: Stufe, Leben, Erfahrung, Gold
    const hud = el('div', 'hud', r);
    const kopf = el('div', 'hud-kopf', hud);
    this.levelBadge = el('div', 'level-badge', kopf, '1');
    const bars = el('div', 'bars', kopf);
    this.hpBar = el('div', 'bar hp', bars);
    this.hpFill = el('div', 'fill', this.hpBar);
    this.hpText = el('span', 'bar-text', this.hpBar, '❤ 100 / 100');
    const xp = el('div', 'bar xp', bars);
    this.xpFill = el('div', 'fill', xp);
    this.levelText = el('span', 'bar-text', xp, 'Stufe 1 · 0/100 XP');
    const meta = el('div', 'hud-meta', hud);
    this.goldText = el('span', 'gold-pill', meta, '🪙 0 Gold');
    this.wetterText = el('span', 'wetter-text', meta, '🕐 --:--');
    this.coordsText = el('span', 'coords', hud, '0, 0');

    // Quest-Tracker klein links + Meldungen darunter
    this.questBox = el('div', 'quest-tracker', r);
    const qKopf = el('div', 'quest-kopf', this.questBox);
    this.questTitle = el('span', 'quest-title', qKopf, 'Quest');
    el('span', 'quest-taste', qKopf, 'J = Questlog');
    this.questText = el('div', 'quest-text', this.questBox, '');
    this.questFortschritt = el('div', 'quest-fortschritt hidden', this.questBox);
    this.questFill = el('div', 'quest-fill', this.questFortschritt);
    this.toasts = el('div', 'toasts', r);

    // Minimap rechts oben + Perf darunter
    const right = el('div', 'right-stack', r);
    this.minimap = document.createElement('canvas');
    this.minimap.width = 148; this.minimap.height = 148;
    this.minimap.className = 'minimap';
    this.minimap.title = 'Karte öffnen (M)';
    this.minimap.onclick = () => this.showGebiete(true);
    right.appendChild(this.minimap);
    this.perfBox = el('div', 'perf', right, 'PERF …');

    this.promptBox = el('div', 'prompt hidden', r);
    el('div', 'crosshair', r, '·');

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

    // Inventar: Kartenraster, große Schrift
    this.invBox = el('div', 'panel inventory hidden', r);
    const invKopf = el('div', 'panel-kopf', this.invBox);
    el('div', 'panel-title', invKopf, '🎒 Inventar');
    el('span', 'panel-taste', invKopf, 'I schließt');
    this.invBody = el('div', 'inv-grid', this.invBox);
    this.invGold = el('div', 'inv-gold', this.invBox, '');

    // Questlog (J)
    this.questlogBox = el('div', 'panel questlog hidden', r);
    const qlKopf = el('div', 'panel-kopf', this.questlogBox);
    el('div', 'panel-title', qlKopf, '📜 Questlog');
    el('span', 'panel-taste', qlKopf, 'J schließt');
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
    const play = el('button', 'btn big btn-spielen', menuInhalt, '▶ Spielen') as HTMLButtonElement;
    play.onclick = () => this.cb.onPlay();
    const karteMenu = el('button', 'btn big', menuInhalt, '🗺 Karte & Reise (M)') as HTMLButtonElement;
    karteMenu.onclick = () => this.showGebiete(true);
    const benchmarkMenu = el('button', 'btn big', menuInhalt, '📊 Benchmark') as HTMLButtonElement;
    benchmarkMenu.title = 'Automatische Kamerafahrt durch 8 Messpunkte (ca. 40 Sekunden), ' +
      'danach detaillierter Log zum Kopieren';
    benchmarkMenu.onclick = () => this.cb.onBenchmark();
    const editor = el('a', 'btn big link', menuInhalt, '🛠 Editor öffnen') as HTMLAnchorElement;
    editor.href = 'editor.html';
    this.menuLoginSlot = el('div', 'menu-login-slot', menuInhalt);
    el('div', 'controls', menuInhalt, `
      <div class="controls-titel">Steuerung</div>
      <div class="controls-grid">
        <span><kbd>W A S D</kbd> Laufen</span><span><kbd>Maus</kbd> Kamera (Klick fängt)</span>
        <span><kbd>F7</kbd> Maus frei/fangen</span><span><kbd>Shift</kbd> Sprint · <kbd>Leertaste</kbd> Springen</span>
        <span><kbd>Linksklick</kbd> Schwertschlag</span><span><kbd>E</kbd> Sprechen / Portal</span>
        <span><kbd>Q</kbd> Heiltrank</span><span><kbd>M</kbd> Karte · <kbd>J</kbd> Questlog · <kbd>I</kbd> Inventar</span>
        <span><kbd>ESC</kbd> Pause &amp; Einstellungen</span><span><kbd>Rad</kbd> Zoom · <kbd>N</kbd> Zeit · <kbd>L</kbd> Log</span>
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

    const einstellungen = el('div', 'esc-optionen', escInhalt);
    el('div', 'einstellungen-titel', einstellungen, '⚙ Einstellungen');
    this.reglerZeile(einstellungen, 'musik', '🎵 Musik', 0, 1, 0.01);
    this.reglerZeile(einstellungen, 'effekte', '🔔 Effekte & Umgebung', 0, 1, 0.01);
    this.reglerZeile(einstellungen, 'maus', '🖱 Maus-Empfindlichkeit', 0.4, 2, 0.05);
    const schalterReihe = el('div', 'option-row schalter-reihe', einstellungen);
    this.schattenBtn = el('button', 'btn small option', schalterReihe, '🌤 Schatten: an') as HTMLButtonElement;
    this.schattenBtn.onclick = () => {
      this.einstellungen.schatten = !this.einstellungen.schatten;
      this.reglerAnzeige();
      this.einstellungenSpeichern();
      this.toast(this.einstellungen.schatten ? '🌤 Schatten an' : '🌑 Schatten aus');
    };
    this.stummBtn = el('button', 'btn small option', schalterReihe, '🔊 Ton: an') as HTMLButtonElement;
    this.stummBtn.onclick = () => {
      this.einstellungen.stumm = !this.einstellungen.stumm;
      this.reglerAnzeige();
      this.einstellungenSpeichern();
      this.toast(this.einstellungen.stumm ? '🔇 Ton stumm' : '🔊 Ton an');
    };
    el('div', 'einstellungen-hinweis', einstellungen,
      'Einstellungen werden auf diesem Gerät gespeichert.');
    this.zeitReihe(einstellungen);
    this.wetterReihe(einstellungen);
    this.reglerAnzeige();

    const toMenu = el('button', 'btn big', escInhalt, 'Hauptmenü') as HTMLButtonElement;
    toMenu.onclick = () => this.cb.onMainMenu();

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
    const gebieteClose = el('button', 'btn small', karteRechts, 'Schließen (M)') as HTMLButtonElement;
    gebieteClose.onclick = () => { this.showGebiete(false); this.cb.onGebieteClose(); };
    this.karteCanvas.addEventListener('click', (ev) => this.karteKlick(ev));
    this.karteCanvas.addEventListener('mousemove', (ev) => this.karteHoverPruefen(ev));
    this.karteCanvas.addEventListener('mouseleave', () => {
      this.karteHover = null;
      this.karteZeichnen();
    });

    this.mouseHint = el('div', 'mouse-hint hidden', r, '🖱 F7 = Maus frei/fangen');

    // Laden mit rotierenden Tipps + Fehler
    this.loadingBox = el('div', 'loading hidden', r);
    el('div', 'menu-verlauf', this.loadingBox);
    this.partikel(this.loadingBox, 26);
    const ladeInhalt = el('div', 'lade-inhalt', this.loadingBox);
    el('div', 'loading-title', ladeInhalt, 'AURALIS');
    el('div', 'loading-sub', ladeInhalt, `Version ${SPIEL_VERSION} · Die Welt erwacht …`);
    el('div', 'lade-ring', ladeInhalt);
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
  setCoords(x: number, y: number, z: number, mapName: string): void {
    this.coordsText.textContent = `${mapName} · ${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}`;
    this.kompassOrt.textContent = mapName;
  }
  setWetterText(text: string): void { this.wetterText.textContent = text; }

  /** Kompass: Blickrichtung in Grad (0 = Nord, 90 = Ost). */
  setKompass(grad: number): void {
    const norm = ((grad % 360) + 360) % 360;
    // 45° = 90 px; mittlere Runde beginnt bei 720 px, Zeiger in der Mitte (180 px Fenster)
    const versatz = 180 - 720 - (norm / 45) * 90 - 45;
    this.kompassBand.style.transform = `translateX(${versatz}px)`;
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
  }

  setQuest(title: string, text: string): void {
    this.questTitle.textContent = title ? `📜 ${title.replace(/^Quest:\s*/, '')}` : 'Quest';
    this.questText.textContent = text;
    this.questBox.style.display = text ? '' : 'none';
    const treffer = text.match(/\((\d+)\/(\d+)\)/);
    if (treffer) {
      this.questFortschritt.classList.remove('hidden');
      this.questFill.style.width = `${(Number(treffer[1]) / Number(treffer[2])) * 100}%`;
    } else {
      this.questFortschritt.classList.add('hidden');
    }
  }

  setQuestlog(eintraege: QuestlogEintrag[]): void {
    const symbol = { aktiv: '▶', erledigt: '✅', offen: '○' } as const;
    const statusText = { aktiv: 'Aktiv', erledigt: 'Erledigt', offen: 'Noch offen' } as const;
    this.questlogBody.innerHTML = eintraege.length
      ? eintraege.map((e) => `
        <div class="questlog-eintrag ${e.status}">
          <div class="questlog-kopf"><span>${symbol[e.status]} ${e.titel}</span>
          <span class="questlog-status">${statusText[e.status]}</span></div>
          <div class="questlog-text">${e.text}</div>
        </div>`).join('')
      : '<div class="questlog-leer">Noch keine Quest. Sprich mit Bürgermeisterin Elna auf dem Marktplatz von Grauwacht.</div>';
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
      const x = px(d.x), z = pz(d.z);
      if (x < 0 || x > S || z < 0 || z > S) continue;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(x, z, d.r ?? 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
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
  showMenu(show: boolean): void { this.menuBox.classList.toggle('hidden', !show); }
  showEsc(show: boolean): void { this.escOpen = show; this.escBox.classList.toggle('hidden', !show); }
  showGebiete(show: boolean): void {
    this.gebieteOpen = show;
    this.gebieteBox.classList.toggle('hidden', !show);
    if (show) this.karteZeichnen();
  }
  toggleGebiete(): void { this.showGebiete(!this.gebieteOpen); }
  showQuestlog(show: boolean): void {
    this.questlogOpen = show;
    this.questlogBox.classList.toggle('hidden', !show);
  }
  toggleQuestlog(): void { this.showQuestlog(!this.questlogOpen); }
  toggleLog(): void { this.logOpen = !this.logOpen; this.logBox.classList.toggle('hidden', !this.logOpen); }
  showDialog(name: string, text: string): void {
    this.dialogOpen = true;
    this.dialogName.textContent = name;
    this.dialogText.textContent = text;
    this.dialogBox.classList.remove('hidden');
  }
  hideDialog(): void { this.dialogOpen = false; this.dialogBox.classList.add('hidden'); }
  toggleInventory(items: { name: string; count: number; hint: string }[], gold: number): void {
    this.inventoryOpen = !this.inventoryOpen;
    if (this.inventoryOpen) {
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

  // ---------- Benchmark ----------
  /** Fortschritt während der Kamerafahrt (Welt bleibt sichtbar). */
  showBenchmarkProgress(punktIndex: number, punkteGesamt: number, name: string,
                        phase: string, fortschritt: number, fps: number): void {
    this.benchmarkOpen = true;
    this.benchBox.classList.remove('hidden');
    this.benchBox.classList.remove('bench-fertig');
    this.benchLauf.classList.remove('hidden');
    this.benchErgebnis.classList.add('hidden');
    this.benchPunkt.textContent = `Messpunkt ${punktIndex} von ${punkteGesamt}: ${name}`;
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
      `${bericht.ergebnisse.length} von ${bericht.punkteGesamt} Messpunkten · ` +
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
      `<table class="bench-tabelle"><thead><tr><th>Messpunkt</th><th>FPS Ø</th>` +
      `<th>FPS min</th><th>1 % Low</th><th>Framezeit Ø</th><th>Draw Calls Ø/max</th>` +
      `<th>Dreiecke Ø/max</th><th>Texturen · VRAM ≈</th></tr></thead>` +
      `<tbody>${zeilen || '<tr><td colspan="8">Keine Messpunkte abgeschlossen.</td></tr>'}</tbody></table>`;
    const sys = bericht.system;
    this.benchSystem.textContent =
      `GPU: ${sys.gpu} · Fenster ${sys.fenster}, echte Pixel ${sys.zeichenflaeche} ` +
      `(PixelRatio ${z1(sys.pixelRatio)}, volle Schärfe) · ` +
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
