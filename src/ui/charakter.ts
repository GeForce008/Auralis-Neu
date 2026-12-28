// Auralis Neu – Charakter-UI (Strand B UI/Erklären).
//
// Drei Modi, ein Panel:
//  - 'erstellung': Spielstart. Name eingeben, Aussehen wählen,
//    Zufall/Vorlagen, „Los geht's“ (onFertig). Kamera von vorne.
//  - 'spiegel': Spiegeltisch (Marlas Taverne). Aussehen ändern,
//    Kamera von vorne, Waffe bleibt gesperrt.
//  - 'charakter': Taste C unterwegs. Übersicht; Aussehen ist hier
//    gesperrt (Spiegeltisch), Waffe gesperrt (Schmiede) – mit
//    Weg-Knöpfen dorthin. main kann per info.aussehenOffen öffnen.
//
// Waffen-Anpassung (Griff, Klinge, Verbessern, Verzaubern) geht NUR
// beim Schmied (info.beimSchmied) – sonst sind alle Waffen-Knöpfe
// deaktiviert und ein Schloss-Hinweis erklärt, wo es geht.
//
// Hooks für main.ts (4. Konstruktor-Parameter, alle optional):
//   onKamera('vorne' | 'normal', modus)  Kamera vor den Spieler / zurück
//   onFertig(anpassung, name)            Erstellung abgeschlossen
//   onWegZeigen(dienstId)                Navi zu Schmiede/Spiegeltisch
//   onSchliessen(modus)
// Bestehende Aufrufe (3 Parameter, show(a, info)) bleiben gültig.

import {
  FARB_OPTIONEN, GRIFF_OPTIONEN, HAAR_OPTIONEN, HAUT_OPTIONEN,
  KLINGE_OPTIONEN, VERZAUBERUNGEN, upgradeKosten,
  type CharakterAnpassung, type Verzauberung,
} from '../game/charakter';

export type CharakterModus = 'erstellung' | 'spiegel' | 'charakter';

export interface CharakterPanelInfo {
  gold: number;
  waffeName: string;
  /** true nur an der Schmiede beim Schmied – sonst Waffe gesperrt. */
  beimSchmied: boolean;
  material: (id: string) => number;
  /** Standard 'charakter'. */
  modus?: CharakterModus;
  /** Vorbelegter Name (Erstellung). */
  name?: string;
  /**
   * Aussehen änderbar? Standard: ja in Erstellung/Spiegel,
   * nein im Charakter-Fenster (dafür gibt es den Spiegeltisch).
   */
  aussehenOffen?: boolean;
  /** Weg-Text zur nächsten Schmiede, z. B. „42 m nach Osten“. */
  schmiedeWeg?: string;
}

export interface CharakterHooks {
  onKamera?: (stellung: 'vorne' | 'normal', modus: CharakterModus) => void;
  onFertig?: (a: CharakterAnpassung, name: string) => void;
  onWegZeigen?: (dienstId: string) => void;
  onSchliessen?: (modus: CharakterModus) => void;
}

const MATERIAL_LABEL: Record<string, string> = {
  eisenerz: 'Eisenerz', eisenbarren: 'Eisenbarren', obsidian: 'Obsidian',
  schwefel: 'Schwefel', salz: 'Salz', kupfererz: 'Kupfererz',
  spinnenseide: 'Spinnenseide', golderz: 'Golderz',
};
const materialLabel = (id: string): string => MATERIAL_LABEL[id] ?? id;
const hex = (v: number): string => `#${v.toString(16).padStart(6, '0')}`;

const FRISUREN = [
  ['kurz', 'Kurz'], ['lang', 'Lang'], ['zopf', 'Zopf'],
  ['dutt', 'Dutt'], ['glatze', 'Glatze'],
] as const;
const BAERTE = [
  ['keiner', 'Kein Bart'], ['kurz', 'Kurz'], ['lang', 'Lang'],
] as const;

/** Drei fertige Looks für die Erstellung (ein Klick, dann feinjustieren). */
const VORLAGEN: { name: string; aussehen: CharakterAnpassung['aussehen'] }[] = [
  {
    name: 'Waldläufer',
    aussehen: { haut: 0xdfae86, haar: 0x3a2a1c, frisur: 'lang', bart: 'kurz', kleidung: 0x3f5a3a, hose: 0x443a32, umhang: 0x3f5a3a, breite: 0.96 },
  },
  {
    name: 'Stadtwache',
    aussehen: { haut: 0xe8c39a, haar: 0x17130f, frisur: 'kurz', bart: 'keiner', kleidung: 0x37586e, hose: 0x33373d, umhang: 0x66282f, breite: 1.1 },
  },
  {
    name: 'Seefahrerin',
    aussehen: { haut: 0xc68f62, haar: 0x8a3d24, frisur: 'zopf', bart: 'keiner', kleidung: 0x66282f, hose: 0x37586e, umhang: 0x1e2024, breite: 1 },
  },
];

export class CharakterPanel {
  element: HTMLDivElement;
  open = false;
  private modus: CharakterModus = 'charakter';
  private nameWert = '';

  constructor(
    private onChange: (a: CharakterAnpassung) => void,
    private onUpgrade: () => void,
    private onEnchant: (v: Verzauberung) => void,
    private hooks: CharakterHooks = {},
  ) {
    this.element = document.createElement('div');
    this.element.className = 'panel charakter hidden';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Charakter');
  }

  setHooks(hooks: CharakterHooks): void { this.hooks = hooks; }

  show(a: CharakterAnpassung, info: CharakterPanelInfo): void {
    this.open = true;
    this.modus = info.modus ?? 'charakter';
    this.nameWert = info.name ?? this.nameWert;
    this.element.classList.remove('hidden');
    // v1.7.0 (Ronny): Erstellung/Spiegel = Bühne. Alles andere
    // ausblenden, nur Charaktermenü rechts, Charakter links groß.
    const buehne = this.modus !== 'charakter';
    this.element.classList.toggle('charakter-buehne-panel', buehne);
    document.body.classList.toggle('charakter-buehne-aktiv', buehne);
    this.render(a, info);
    if (buehne) this.hooks.onKamera?.('vorne', this.modus);
  }

  /** Bequem-Hooks für main: Erstellung beim Spielstart / Spiegeltisch. */
  showErstellung(a: CharakterAnpassung, info: CharakterPanelInfo): void {
    this.show(a, { ...info, modus: 'erstellung' });
  }

  showSpiegel(a: CharakterAnpassung, info: CharakterPanelInfo): void {
    this.show(a, { ...info, modus: 'spiegel' });
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.element.classList.add('hidden');
    this.element.classList.remove('charakter-buehne-panel');
    document.body.classList.remove('charakter-buehne-aktiv');
    if (this.modus !== 'charakter') this.hooks.onKamera?.('normal', this.modus);
    this.hooks.onSchliessen?.(this.modus);
  }

  private render(a: CharakterAnpassung, info: CharakterPanelInfo): void {
    const e = this.element;
    e.innerHTML = '';
    const modus = this.modus;
    const aussehenOffen = info.aussehenOffen ?? modus !== 'charakter';
    const waffeOffen = info.beimSchmied;

    const titel = modus === 'erstellung' ? '🧍 Erstelle deinen Charakter'
      : modus === 'spiegel' ? '🪞 Spiegeltisch – Aussehen ändern'
      : '🧍 Charakter & Waffe';
    const kopf = document.createElement('div');
    kopf.className = 'panel-kopf';
    kopf.innerHTML = `<div class="panel-title">${titel}</div>` +
      `<span class="panel-taste">🪙 ${info.gold} Gold</span>`;
    e.appendChild(kopf);

    if (modus !== 'charakter') {
      const hinweis = document.createElement('p');
      hinweis.className = 'charakter-hinweis';
      hinweis.textContent = modus === 'erstellung'
        ? 'Die Kamera steht vor dir – du siehst jede Änderung sofort. Name und Aussehen kannst du später am Spiegeltisch in Marlas Taverne ändern.'
        : 'Die Kamera steht vor dir. Waffe ändern geht nur an der Schmiede beim Schmied.';
      e.appendChild(hinweis);
    }

    // Name (nur Erstellung)
    if (modus === 'erstellung') {
      const zeile = document.createElement('label');
      zeile.className = 'charakter-name-zeile';
      zeile.innerHTML = '<span>Name</span>';
      const input = document.createElement('input');
      input.className = 'charakter-name';
      input.type = 'text';
      input.maxLength = 24;
      input.placeholder = 'Wie heißt dein Charakter?';
      input.value = this.nameWert;
      input.setAttribute('aria-label', 'Charaktername');
      input.oninput = () => { this.nameWert = input.value; };
      zeile.appendChild(input);
      e.appendChild(zeile);

      const vorlagen = document.createElement('div');
      vorlagen.className = 'charakter-vorlagen';
      const vt = document.createElement('span');
      vt.className = 'charakter-label';
      vt.textContent = 'Vorlagen:';
      vorlagen.appendChild(vt);
      for (const v of VORLAGEN) {
        const b = document.createElement('button');
        b.className = 'btn small charakter-vorlage';
        b.textContent = v.name;
        b.onclick = () => {
          Object.assign(a.aussehen, structuredClone(v.aussehen));
          this.onChange(a);
          this.render(a, info);
        };
        vorlagen.appendChild(b);
      }
      const zufall = document.createElement('button');
      zufall.className = 'btn small charakter-vorlage';
      zufall.textContent = '🎲 Zufällig';
      zufall.title = 'Zufälliges Aussehen würfeln';
      zufall.onclick = () => {
        const wahl = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
        a.aussehen.haut = wahl(HAUT_OPTIONEN)[1];
        a.aussehen.haar = wahl(HAAR_OPTIONEN)[1];
        a.aussehen.frisur = wahl(FRISUREN)[0];
        a.aussehen.bart = wahl(BAERTE)[0];
        a.aussehen.kleidung = wahl(FARB_OPTIONEN)[1];
        a.aussehen.hose = wahl(FARB_OPTIONEN)[1];
        a.aussehen.umhang = wahl(FARB_OPTIONEN)[1];
        this.onChange(a);
        this.render(a, info);
      };
      vorlagen.appendChild(zufall);
      e.appendChild(vorlagen);
    }

    const grid = document.createElement('div');
    grid.className = 'charakter-grid';
    e.appendChild(grid);
    const left = document.createElement('div');
    const right = document.createElement('div');
    grid.append(left, right);

    const abschnitt = (p: HTMLElement, t: string): void => {
      const h = document.createElement('h3');
      h.className = 'charakter-abschnitt';
      h.textContent = t;
      p.appendChild(h);
    };

    // Farb-Swatches: Knopf mit Farbpunkt + Name, aktiv = Messing-Ring.
    const swatches = (
      p: HTMLElement, label: string,
      opts: readonly (readonly [string, number])[],
      val: number, offen: boolean, set: (v: number) => void,
    ): void => {
      const wrap = document.createElement('div');
      wrap.className = 'charakter-zeile';
      const l = document.createElement('span');
      l.className = 'charakter-label';
      l.textContent = label;
      wrap.appendChild(l);
      const reihe = document.createElement('div');
      reihe.className = 'charakter-swatches';
      reihe.setAttribute('role', 'group');
      reihe.setAttribute('aria-label', label);
      for (const [name, v] of opts) {
        const b = document.createElement('button');
        b.className = `charakter-swatch${v === val ? ' aktiv' : ''}`;
        b.style.setProperty('--swatch', hex(v));
        b.title = offen ? `${label}: ${name}` : `${label}: ${name} (gesperrt)`;
        b.setAttribute('aria-label', `${label} ${name}`);
        b.setAttribute('aria-pressed', v === val ? 'true' : 'false');
        b.disabled = !offen;
        b.onclick = () => {
          set(v);
          this.onChange(a);
          for (const kind of reihe.children) {
            const kb = kind as HTMLButtonElement;
            const aktiv = kb === b;
            kb.classList.toggle('aktiv', aktiv);
            kb.setAttribute('aria-pressed', aktiv ? 'true' : 'false');
          }
          const wert = wrap.querySelector('.charakter-wert');
          if (wert) wert.textContent = name;
        };
        reihe.appendChild(b);
      }
      const wert = document.createElement('span');
      wert.className = 'charakter-wert';
      wert.textContent = opts.find(([, v]) => v === val)?.[0] ?? '';
      wrap.append(reihe, wert);
      p.appendChild(wrap);
    };

    // Segment-Knöpfe für Frisur/Bart.
    const segmente = <T extends string>(
      p: HTMLElement, label: string,
      opts: readonly (readonly [T, string])[],
      val: T, offen: boolean, set: (v: T) => void,
    ): void => {
      const wrap = document.createElement('div');
      wrap.className = 'charakter-zeile';
      const l = document.createElement('span');
      l.className = 'charakter-label';
      l.textContent = label;
      wrap.appendChild(l);
      const reihe = document.createElement('div');
      reihe.className = 'charakter-segmente';
      reihe.setAttribute('role', 'group');
      reihe.setAttribute('aria-label', label);
      for (const [v, name] of opts) {
        const b = document.createElement('button');
        b.className = `btn small charakter-segment${v === val ? ' active' : ''}`;
        b.textContent = name;
        b.disabled = !offen;
        b.setAttribute('aria-pressed', v === val ? 'true' : 'false');
        b.onclick = () => {
          set(v);
          this.onChange(a);
          for (const kind of reihe.children) {
            const kb = kind as HTMLButtonElement;
            const aktiv = kb === b;
            kb.classList.toggle('active', aktiv);
            kb.setAttribute('aria-pressed', aktiv ? 'true' : 'false');
          }
        };
        reihe.appendChild(b);
      }
      wrap.appendChild(reihe);
      p.appendChild(wrap);
    };

    // ---- Links: Aussehen ----
    abschnitt(left, aussehenOffen ? 'Aussehen' : 'Aussehen 🔒');
    if (!aussehenOffen) {
      const sperre = document.createElement('div');
      sperre.className = 'charakter-sperre';
      sperre.innerHTML = '<span>🔒 Aussehen änderst du am <b>Spiegeltisch</b> in Marlas Taverne ' +
        '(südlich vom Marktplatz in Grauwacht) – dort steht die Kamera vor dir.</span>';
      const weg = document.createElement('button');
      weg.className = 'btn small charakter-weg';
      weg.textContent = '🧭 Weg zum Spiegeltisch zeigen';
      weg.onclick = () => { this.hide(); this.hooks.onWegZeigen?.('grauwacht-spiegeltisch'); };
      sperre.appendChild(weg);
      left.appendChild(sperre);
    }
    swatches(left, 'Haut', HAUT_OPTIONEN, a.aussehen.haut, aussehenOffen, (v) => { a.aussehen.haut = v; });
    swatches(left, 'Haarfarbe', HAAR_OPTIONEN, a.aussehen.haar, aussehenOffen, (v) => { a.aussehen.haar = v; });
    segmente(left, 'Frisur', FRISUREN, a.aussehen.frisur, aussehenOffen, (v) => { a.aussehen.frisur = v; });
    segmente(left, 'Bart', BAERTE, a.aussehen.bart, aussehenOffen, (v) => { a.aussehen.bart = v; });
    swatches(left, 'Kleidung', FARB_OPTIONEN, a.aussehen.kleidung, aussehenOffen, (v) => { a.aussehen.kleidung = v; });
    swatches(left, 'Hose', FARB_OPTIONEN, a.aussehen.hose, aussehenOffen, (v) => { a.aussehen.hose = v; });
    swatches(left, 'Umhang', FARB_OPTIONEN, a.aussehen.umhang, aussehenOffen, (v) => { a.aussehen.umhang = v; });
    const rangeZeile = document.createElement('label');
    rangeZeile.className = 'charakter-zeile';
    rangeZeile.innerHTML = '<span class="charakter-label">Körperbau</span>';
    const r = document.createElement('input');
    r.className = 'charakter-regler';
    r.type = 'range';
    r.min = '0.88'; r.max = '1.18'; r.step = '0.02';
    r.value = String(a.aussehen.breite);
    r.disabled = !aussehenOffen;
    r.setAttribute('aria-label', 'Körperbau');
    r.oninput = () => { a.aussehen.breite = Number(r.value); this.onChange(a); };
    rangeZeile.appendChild(r);
    left.appendChild(rangeZeile);

    // ---- Rechts: Waffe (nur Schmiede; auf der Bühne ausgeblendet) ----
    if (modus === 'charakter') {
    abschnitt(right, `${info.waffeName} +${a.waffe.stufe}${waffeOffen ? '' : ' 🔒'}`);
    if (!waffeOffen) {
      const sperre = document.createElement('div');
      sperre.className = 'charakter-sperre';
      sperre.innerHTML = '<span>🔒 <b>Waffe anpassen, verbessern und verzaubern geht nur an der ' +
        'Schmiede beim Schmied</b> (Bram in Grauwacht, östlich vom Marktplatz' +
        `${info.schmiedeWeg ? ` · ${info.schmiedeWeg}` : ''}). ` +
        'Sprich ihn mit <kbd>E</kbd> an, dann ist hier alles offen.</span>';
      const weg = document.createElement('button');
      weg.className = 'btn small charakter-weg';
      weg.textContent = '🧭 Weg zur Schmiede zeigen';
      weg.onclick = () => { this.hide(); this.hooks.onWegZeigen?.('grauwacht-schmiede'); };
      sperre.appendChild(weg);
      right.appendChild(sperre);
    } else {
      const offen = document.createElement('p');
      offen.className = 'charakter-hinweis';
      offen.textContent = '⚒ Du bist beim Schmied – Griff, Klinge, Verbessern und Verzaubern sind offen.';
      right.appendChild(offen);
    }
    swatches(right, 'Griff', GRIFF_OPTIONEN, a.waffe.griff, waffeOffen, (v) => { a.waffe.griff = v; });
    swatches(right, 'Klinge / Metall', KLINGE_OPTIONEN, a.waffe.klinge, waffeOffen, (v) => { a.waffe.klinge = v; });

    const kosten = upgradeKosten(a.waffe.stufe);
    const up = document.createElement('button');
    up.className = 'btn charakter-upgrade';
    up.disabled = !waffeOffen || !kosten;
    up.textContent = kosten
      ? `⬆ Waffe auf +${a.waffe.stufe + 1} verbessern (+9 % Schaden) · ${kosten.gold} Gold + ${kosten.anzahl}× ${materialLabel(kosten.material)} (hast ${info.material(kosten.material)})`
      : '⭐ Waffe maximal verbessert (+5)';
    up.title = waffeOffen ? 'Beim Schmied verbessern' : 'Nur an der Schmiede beim Schmied';
    up.onclick = () => this.onUpgrade();
    right.appendChild(up);

    for (const [id, v] of Object.entries(VERZAUBERUNGEN)) {
      if (id === 'keine') continue;
      const b = document.createElement('button');
      b.className = 'btn small charakter-verzauberung';
      b.disabled = !waffeOffen || a.waffe.verzauberung === id;
      b.textContent = `${v.label} · ${v.kosten} Gold + ${v.anzahl}× ${materialLabel(v.material)} ` +
        `(hast ${info.material(v.material)})${a.waffe.verzauberung === id ? ' · aktiv' : ''}`;
      b.title = waffeOffen ? 'Beim Schmied verzaubern' : 'Nur an der Schmiede beim Schmied';
      b.onclick = () => this.onEnchant(id as Verzauberung);
      right.appendChild(b);
    }

    }
    // ---- Fußzeile je Modus ----
    const fuss = document.createElement('div');
    fuss.className = 'charakter-fuss';
    if (modus === 'erstellung') {
      const fertig = document.createElement('button');
      fertig.className = 'btn big btn-spielen charakter-fertig';
      fertig.textContent = '▶ Los geht’s!';
      fertig.onclick = () => {
        const name = this.nameWert.trim();
        this.hide();
        this.hooks.onFertig?.(a, name);
      };
      fuss.appendChild(fertig);
    } else {
      const close = document.createElement('button');
      close.className = 'btn big charakter-fertig';
      close.textContent = modus === 'spiegel' ? 'Fertig – sieht gut aus ✓' : 'Schließen (C)';
      close.onclick = () => this.hide();
      fuss.appendChild(close);
    }
    e.appendChild(fuss);
  }
}
