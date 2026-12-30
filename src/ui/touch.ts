// TOUCH (Strang 5, Handy-Version): virtuelle Steuerung für Touch-Geräte.
// Joystick links (analog, ganz durchdrücken = Sprint), Kamera-Wischen
// rechts (zwei Finger = Zoom), Knöpfe für Angriff/Ausweichen/Blocken/
// Springen/Interagieren/Heiltrank + Menü-Reihe (Inventar/Quest/Karte/
// PERF/Pause). Bogen: Angriff-Knopf halten = spannen, loslassen =
// schießen (main.ts verdrahtet das über die Aktions-Callbacks).
//
// Regeln (Ronny): KEINE Auto-Qualität. Das Handy-Preset wird nur
// manuell gewählt (Einstellungen) oder einmalig beim ersten
// Touch-Start mit Ja/Nein angeboten – nie heimlich angewendet.
// Schärfe (PixelRatio) und Texturpaket (1024) fasst das Preset
// bewusst NICHT an. Desktop bleibt unverändert: Alles hier erscheint
// nur auf Touch-Geräten (pointer: coarse; ?touch=1 erzwingt es zum
// Testen, ?touch=0 schaltet es ab).

/** Joystick-Auslenkung: x rechts+, y unten+ (Bildschirm), je -1..1. */
export interface TouchVektor {
  x: number;
  y: number;
  /** Analog-Stärke 0..1 nach Totzone (0 = steht). */
  staerke: number;
  /** Ganz durchgedrückt (>= 93 % Roh-Auslenkung) = Sprint. */
  sprint: boolean;
}

export const JOYSTICK_TOTZONE = 0.14;
export const JOYSTICK_SPRINT_AB = 0.93;

/**
 * Reine Joystick-Logik (testbar ohne DOM): dx/dy = Finger-Versatz zum
 * Joystick-Mittelpunkt in Pixeln, radius = maximaler Knopf-Weg.
 * Totzone gegen Zittern, danach linear bis 1; Richtung bleibt exakt.
 */
export function joystickVektor(dx: number, dy: number, radius: number,
                               totzone = JOYSTICK_TOTZONE): TouchVektor {
  const r = Math.max(1, radius);
  const roh = Math.min(1, Math.hypot(dx, dy) / r);
  if (!Number.isFinite(roh) || roh <= totzone) {
    return { x: 0, y: 0, staerke: 0, sprint: false };
  }
  const staerke = Math.min(1, (roh - totzone) / (1 - totzone));
  const laenge = Math.hypot(dx, dy) || 1;
  return {
    x: (dx / laenge) * staerke,
    y: (dy / laenge) * staerke,
    staerke,
    sprint: roh >= JOYSTICK_SPRINT_AB,
  };
}

export interface TouchUmgebung {
  /** matchMedia('(pointer: coarse)').matches – primäre Eingabe ist Finger. */
  groberZeiger?: boolean;
  /** 'ontouchstart' in window. */
  touchStart?: boolean;
  /** navigator.maxTouchPoints. */
  touchPunkte?: number;
  /** ?touch=1 / ?touch=0 aus der URL (Test/Notaus), sonst null. */
  erzwingen?: boolean | null;
}

/**
 * Touch-Gerät? Entscheidend ist der PRIMÄRE Zeiger (pointer: coarse):
 * Handy/Tablet = ja, Desktop/Laptop mit Touchscreen (primär Maus) =
 * nein, damit der Desktop unverändert bleibt. Nur wenn matchMedia
 * nichts hergibt, zählt ontouchstart + Touchpunkte als Rückfall.
 */
export function istTouchGeraet(u: TouchUmgebung): boolean {
  if (u.erzwingen === true) return true;
  if (u.erzwingen === false) return false;
  if (typeof u.groberZeiger === 'boolean') return u.groberZeiger;
  return u.touchStart === true && (u.touchPunkte ?? 0) > 0;
}

/** Umgebung aus dem echten Browser lesen (für istTouchGeraet). */
export function touchUmgebungLesen(): TouchUmgebung {
  let erzwingen: boolean | null = null;
  try {
    const p = new URLSearchParams(window.location.search).get('touch');
    if (p === '1') erzwingen = true;
    else if (p === '0') erzwingen = false;
  } catch { /* URL nicht lesbar: normal erkennen */ }
  return {
    groberZeiger: typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches : undefined,
    touchStart: 'ontouchstart' in window,
    touchPunkte: navigator.maxTouchPoints ?? 0,
    erzwingen,
  };
}

/**
 * Handy-Preset (manuell): nur Sichtweite/Schatten/Flora – die drei
 * größten Lasten auf dem Handy. PixelRatio (volle Schärfe) und
 * Texturpaket (1024) bleiben, wie sie sind (Ronny-Regel).
 * Standard zum Vergleich: Sichtweite 285 m, Schatten ultra 4096
 * (Reichweite 72 m, weich), Flora 135 %.
 */
export const HANDY_PRESET = {
  sichtweite: 180,
  schattenQualitaet: 'mittel',
  schattenWeich: false,
  schattenReichweite: 44,
  floraDichte: 0.75,
} as const;

export const HANDY_FRAGE_KEY = 'auralis-neu-handy-preset-gefragt-v1';

/** Einmalige Preset-Frage fällig? Nur Touch + noch nie beantwortet. */
export function handyFrageNoetig(gespeichert: string | null, touch: boolean): boolean {
  return touch && gespeichert === null;
}

export type TouchAktion =
  | 'angriff' | 'ausweichen' | 'blocken' | 'springen' | 'interagieren'
  | 'heiltrank' | 'inventar' | 'charakter' | 'quest' | 'karte' | 'ansicht' | 'pause';

export interface TouchCallbacks {
  /** Kamera-Wischen rechts: Pixel-Deltas wie Maus-Ziehen. */
  kamera: (dx: number, dy: number) => void;
  /** Zwei-Finger-Zoom: positives Delta = Finger auseinander = näher. */
  zoom: (delta: number) => void;
  /** Knopf gedrückt/losgelassen (main führt die Spiel-Logik aus). */
  aktion: (name: TouchAktion, gedrueckt: boolean) => void;
  /** Antwort auf die einmalige Handy-Preset-Frage (Ja = anwenden). */
  presetWahl: (ja: boolean) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, klasse: string, parent: HTMLElement, text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = klasse;
  if (text !== undefined) e.textContent = text;
  parent.appendChild(e);
  return e;
}

const KNOPF_RADIUS = 46; // px Knopf-Weg bis volle Auslenkung

export class TouchSteuerung {
  /** true auf Touch-Geräten (sonst wird gar nichts angezeigt). */
  readonly aktiv: boolean;
  /** Aktuelle Joystick-Auslenkung (main liest sie jeden Logik-Schritt). */
  vektor: TouchVektor = { x: 0, y: 0, staerke: 0, sprint: false };
  angriffGehalten = false;
  blockenGehalten = false;
  /** true, während allesLoslassen() läuft (main: Angriff abbrechen
   *  statt auslösen, wenn Panel/Pause/App-Wechsel dazwischenkommt). */
  abbruchLaeuft = false;

  private cb: TouchCallbacks;
  private wurzel: HTMLElement;
  private spielLaeuft = false;
  private joystickBasis!: HTMLElement;
  private joystickKnopf!: HTMLElement;
  private joystickZeiger: number | null = null;
  private joystickMitte = { x: 0, y: 0 };
  private kameraZeiger = new Map<number, { x: number; y: number }>();
  private pinchAbstand = 0;
  private interagierenKnopf: HTMLButtonElement | null = null;
  private promptEl: HTMLElement | null = null;
  private interagierenAktiv = false;

  constructor(root: HTMLElement, cb: TouchCallbacks) {
    this.cb = cb;
    this.aktiv = istTouchGeraet(touchUmgebungLesen());
    this.wurzel = el('div', 'touch-steuerung hidden', root);
    if (!this.aktiv) return; // Desktop: leere, versteckte Hülle, sonst nichts
    document.body.classList.add('touch-aktiv');
    this.wurzel.setAttribute('aria-label', 'Touch-Steuerung');
    this.baueKameraZone();
    this.baueJoystick();
    this.baueKampfKnoepfe();
    this.baueMenueReihe();
    this.baueQuerHinweis(root);
    this.frageVielleichtZeigen(root);
    // Finger vom Bildschirm / App-Wechsel: nichts darf hängen bleiben.
    window.addEventListener('blur', () => this.allesLoslassen());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.allesLoslassen();
    });
  }

  /**
   * Overlay nur im laufenden Spiel zeigen (main meldet jeden Frame:
   * gestartet, nicht pausiert, kein Panel/Dialog offen). Beim
   * Verstecken werden alle gehaltenen Eingaben sauber losgelassen.
   */
  setSichtbar(spielLaeuft: boolean): void {
    if (!this.aktiv) return;
    if (spielLaeuft !== this.spielLaeuft) {
      this.spielLaeuft = spielLaeuft;
      this.wurzel.classList.toggle('hidden', !spielLaeuft);
      // Für CSS: Querformat-Hinweis im Spiel tiefer setzen (HUD frei).
      document.body.classList.toggle('touch-spiel-laeuft', spielLaeuft);
      if (!spielLaeuft) this.allesLoslassen();
    }
    // E-Knopf leuchtet, wenn es gerade etwas zu tun gibt (Prompt da).
    if (spielLaeuft && this.interagierenKnopf) {
      if (!this.promptEl) this.promptEl = document.querySelector('.prompt');
      const aktiv = !!this.promptEl && !this.promptEl.classList.contains('hidden');
      if (aktiv !== this.interagierenAktiv) {
        this.interagierenAktiv = aktiv;
        this.interagierenKnopf.classList.toggle('bereit', aktiv);
      }
    }
  }

  private allesLoslassen(): void {
    this.vektor = { x: 0, y: 0, staerke: 0, sprint: false };
    this.joystickZeiger = null;
    this.kameraZeiger.clear();
    this.pinchAbstand = 0;
    if (this.joystickKnopf) this.joystickKnopf.style.transform = '';
    if (this.joystickBasis) this.joystickBasis.classList.remove('aktiv', 'sprint');
    this.abbruchLaeuft = true;
    try {
      if (this.angriffGehalten) {
        this.angriffGehalten = false;
        this.cb.aktion('angriff', false);
      }
      if (this.blockenGehalten) {
        this.blockenGehalten = false;
        this.cb.aktion('blocken', false);
      }
      this.cb.aktion('springen', false);
    } finally {
      this.abbruchLaeuft = false;
    }
    this.wurzel.querySelectorAll('.touch-knopf.gedrueckt')
      .forEach((b) => b.classList.remove('gedrueckt'));
  }

  // ---------- Kamera-Wischen (rechte Bildhälfte) + Pinch-Zoom ----------
  private baueKameraZone(): void {
    const zone = el('div', 'touch-kamera-zone', this.wurzel);
    zone.setAttribute('aria-hidden', 'true');
    zone.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      zone.setPointerCapture(ev.pointerId);
      this.kameraZeiger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      this.pinchAbstand = this.zeigerAbstand();
    });
    zone.addEventListener('pointermove', (ev) => {
      const alt = this.kameraZeiger.get(ev.pointerId);
      if (!alt) return;
      ev.preventDefault();
      const dx = ev.clientX - alt.x, dy = ev.clientY - alt.y;
      this.kameraZeiger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.kameraZeiger.size >= 2) {
        // Zwei Finger: Abstand ändern = Zoom, kein Kamera-Schwenk.
        const abstand = this.zeigerAbstand();
        if (this.pinchAbstand > 0 && abstand > 0) {
          this.cb.zoom(abstand - this.pinchAbstand);
        }
        this.pinchAbstand = abstand;
      } else if (dx !== 0 || dy !== 0) {
        this.cb.kamera(dx, dy);
      }
    });
    const ende = (ev: PointerEvent) => {
      this.kameraZeiger.delete(ev.pointerId);
      this.pinchAbstand = this.zeigerAbstand();
    };
    zone.addEventListener('pointerup', ende);
    zone.addEventListener('pointercancel', ende);
    zone.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  private zeigerAbstand(): number {
    const p = [...this.kameraZeiger.values()];
    if (p.length < 2) return 0;
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }

  // ---------- Virtueller Joystick links (schwebend) ----------
  private baueJoystick(): void {
    const zone = el('div', 'touch-joystick-zone', this.wurzel);
    zone.setAttribute('aria-label', 'Bewegen: ziehen, ganz durchdrücken = Sprint');
    this.joystickBasis = el('div', 'touch-joystick', zone);
    el('span', 'touch-joystick-ring', this.joystickBasis);
    this.joystickKnopf = el('span', 'touch-joystick-knopf', this.joystickBasis, '✥');
    el('span', 'touch-joystick-label', this.joystickBasis, 'Laufen');

    zone.addEventListener('pointerdown', (ev) => {
      if (this.joystickZeiger !== null) return;
      ev.preventDefault();
      zone.setPointerCapture(ev.pointerId);
      this.joystickZeiger = ev.pointerId;
      // Schwebend: Basis springt unter den Finger (innerhalb der Zone).
      const zr = zone.getBoundingClientRect();
      const x = Math.min(Math.max(ev.clientX, zr.left + 64), zr.right - 64);
      const y = Math.min(Math.max(ev.clientY, zr.top + 64), zr.bottom - 64);
      this.joystickMitte = { x, y };
      this.joystickBasis.style.left = `${x - zr.left}px`;
      this.joystickBasis.style.top = `${y - zr.top}px`;
      this.joystickBasis.classList.add('aktiv');
      this.joystickBewegen(ev);
    });
    zone.addEventListener('pointermove', (ev) => {
      if (ev.pointerId === this.joystickZeiger) this.joystickBewegen(ev);
    });
    const ende = (ev: PointerEvent) => {
      if (ev.pointerId !== this.joystickZeiger) return;
      this.joystickZeiger = null;
      this.vektor = { x: 0, y: 0, staerke: 0, sprint: false };
      this.joystickKnopf.style.transform = '';
      this.joystickBasis.classList.remove('aktiv', 'sprint');
      this.joystickBasis.style.left = '';
      this.joystickBasis.style.top = '';
    };
    zone.addEventListener('pointerup', ende);
    zone.addEventListener('pointercancel', ende);
    zone.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  private joystickBewegen(ev: PointerEvent): void {
    const dx = ev.clientX - this.joystickMitte.x;
    const dy = ev.clientY - this.joystickMitte.y;
    this.vektor = joystickVektor(dx, dy, KNOPF_RADIUS);
    const laenge = Math.hypot(dx, dy);
    const begrenzt = laenge > KNOPF_RADIUS ? KNOPF_RADIUS / laenge : 1;
    this.joystickKnopf.style.transform =
      `translate(calc(-50% + ${dx * begrenzt}px), calc(-50% + ${dy * begrenzt}px))`;
    this.joystickBasis.classList.toggle('sprint', this.vektor.sprint);
  }

  // ---------- Knöpfe ----------
  private knopf(parent: HTMLElement, klasse: string, icon: string,
                label: string, aktion: TouchAktion | 'perf'): HTMLButtonElement {
    const b = el('button', `touch-knopf ${klasse}`, parent) as HTMLButtonElement;
    b.type = 'button';
    b.innerHTML = `<span class="touch-knopf-icon" aria-hidden="true">${icon}</span>` +
      `<span class="touch-knopf-label">${label}</span>`;
    b.setAttribute('aria-label', label);
    b.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      b.setPointerCapture(ev.pointerId);
      b.classList.add('gedrueckt');
      if (aktion === 'perf') {
        // PERF ein-/ausblenden (nur Anzeige, Einstellung bleibt).
        const aus = document.body.classList.toggle('touch-perf-aus');
        b.classList.toggle('bereit', !aus);
        return;
      }
      if (aktion === 'angriff') this.angriffGehalten = true;
      if (aktion === 'blocken') this.blockenGehalten = true;
      this.cb.aktion(aktion, true);
    });
    const los = (ev: PointerEvent) => {
      ev.preventDefault();
      if (!b.classList.contains('gedrueckt')) return;
      b.classList.remove('gedrueckt');
      if (aktion === 'perf') return;
      if (aktion === 'angriff') this.angriffGehalten = false;
      if (aktion === 'blocken') this.blockenGehalten = false;
      this.cb.aktion(aktion, false);
    };
    b.addEventListener('pointerup', los);
    b.addEventListener('pointercancel', los);
    b.addEventListener('contextmenu', (ev) => ev.preventDefault());
    return b;
  }

  private baueKampfKnoepfe(): void {
    const cluster = el('div', 'touch-kampf', this.wurzel);
    this.knopf(cluster, 'touch-angriff', '⚔', 'Angriff', 'angriff');
    this.knopf(cluster, 'touch-springen', '⬆', 'Springen', 'springen');
    this.knopf(cluster, 'touch-ausweichen', '💨', 'Ausweichen', 'ausweichen');
    this.knopf(cluster, 'touch-blocken', '🛡', 'Blocken', 'blocken');
    this.interagierenKnopf =
      this.knopf(cluster, 'touch-interagieren', 'E', 'Sprechen / Tun', 'interagieren');
    this.knopf(cluster, 'touch-heiltrank', '🧪', 'Heiltrank', 'heiltrank');
  }

  private baueMenueReihe(): void {
    const reihe = el('div', 'touch-menue', this.wurzel);
    this.knopf(reihe, 'touch-menue-knopf', '🎒', 'Inventar', 'inventar');
    this.knopf(reihe, 'touch-menue-knopf', '🧍', 'Charakter', 'charakter');
    this.knopf(reihe, 'touch-menue-knopf', '📜', 'Quest', 'quest');
    this.knopf(reihe, 'touch-menue-knopf', '🗺', 'Karte', 'karte');
    const perf = this.knopf(reihe, 'touch-menue-knopf', '📊', 'PERF', 'perf');
    perf.classList.add('bereit');
    this.knopf(reihe, 'touch-menue-knopf', '👁', 'Ansicht', 'ansicht');
    this.knopf(reihe, 'touch-menue-knopf', '☰', 'Pause', 'pause');
  }

  // ---------- Querformat-Hinweis (nur Hochformat, wegklickbar) ----------
  private baueQuerHinweis(root: HTMLElement): void {
    const hinweis = el('div', 'touch-quer-hinweis', root);
    el('span', '', hinweis,
      '📱 Tipp: Handy quer drehen – so hast du Joystick, Kamera und Knöpfe bequem nebeneinander.');
    const zu = el('button', 'touch-quer-zu', hinweis, '✕') as HTMLButtonElement;
    zu.type = 'button';
    zu.setAttribute('aria-label', 'Hinweis schließen');
    zu.onclick = () => hinweis.remove();
  }

  // ---------- Einmalige Handy-Preset-Frage (Ja/Nein, nie heimlich) ----------
  private frageVielleichtZeigen(root: HTMLElement): void {
    let gespeichert: string | null = null;
    try { gespeichert = localStorage.getItem(HANDY_FRAGE_KEY); } catch { /* egal */ }
    if (!handyFrageNoetig(gespeichert, this.aktiv)) return;
    const box = el('div', 'touch-preset-frage', root);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Handy-Preset anwenden?');
    el('div', 'touch-preset-titel', box, '📱 Handy-Preset anwenden?');
    el('div', 'touch-preset-text', box,
      `Sichtweite ${HANDY_PRESET.sichtweite} m · Schatten mittel (1024, ` +
      `${HANDY_PRESET.schattenReichweite} m) · Flora ${Math.round(HANDY_PRESET.floraDichte * 100)} %. ` +
      'Schärfe und Texturen bleiben voll – nichts wird heimlich abgesenkt. ' +
      'Ändern geht jederzeit unter Einstellungen → Grafik → 📱 Handy.');
    const reihe = el('div', 'touch-preset-reihe', box);
    const antwort = (ja: boolean) => {
      try { localStorage.setItem(HANDY_FRAGE_KEY, ja ? 'ja' : 'nein'); } catch { /* egal */ }
      box.remove();
      this.cb.presetWahl(ja);
    };
    const jaBtn = el('button', 'btn touch-preset-ja', reihe,
      'Ja, Handy-Preset') as HTMLButtonElement;
    jaBtn.onclick = () => antwort(true);
    const neinBtn = el('button', 'btn touch-preset-nein', reihe,
      'Nein, alles lassen') as HTMLButtonElement;
    neinBtn.onclick = () => antwort(false);
  }
}
