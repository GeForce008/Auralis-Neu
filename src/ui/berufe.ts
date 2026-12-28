// Auralis Neu – Berufe-UI (Strand B UI/Erklären).
//
// Zeigt alle Berufe mit Stufe, Fortschritt, „was bringt das“ und
// „wo übe ich das aus“ (echte Orte aus ui/orte.ts). Die UI vergibt
// KEINE Erfahrung selbst – das Spiel meldet Stände über
// hud.setBerufe(stand) / hud.berufXp(id, xp) (Hooks für main.ts,
// Spiellogik-Strang entscheidet, wofür es XP gibt). Ohne Meldung
// zeigt das Panel ehrlich Stufe 1 / 0 XP und erklärt die Berufe.
//
// XP-Kurve: Stufe n braucht 100 * n XP bis zur nächsten Stufe
// (Stufe 1→2: 100, 2→3: 200, …), Obergrenze Stufe 20.

import { DIENSTE, type DienstArt } from './orte';

export type BerufId =
  | 'schmieden' | 'schneidern' | 'holzfaellen'
  | 'bergbau' | 'sammeln' | 'bauen';

export interface BerufDef {
  id: BerufId;
  name: string;
  icon: string;
  farbe: string;
  /** Was der Beruf ist – einfache Sprache. */
  beschreibung: string;
  /** Konkreter Nutzen im Spiel. */
  nutzen: string;
  /** Wie man XP bekommt (für die Anzeige; Vergabe macht main). */
  xpFuer: string;
  /** Dienst-Art für „wo“ (Ort aus orte.ts) oder freier Text. */
  woDienst?: DienstArt;
  woText: string;
}

export const BERUFE: BerufDef[] = [
  {
    id: 'schmieden', name: 'Schmieden', icon: '⚒', farbe: '#ff9a4d',
    beschreibung: 'Waffen verbessern, verzaubern und anpassen – nur an der Schmiede beim Schmied.',
    nutzen: 'Stärkere Waffen (+9 % Schaden je Stufe, bis +5) und Verzauberungen wie Feuer oder Frost.',
    xpFuer: 'Waffe verbessern oder verzaubern, Erz verarbeiten.',
    woDienst: 'schmiede', woText: 'An jeder Schmiede, z. B. bei Bram in Grauwacht.',
  },
  {
    id: 'schneidern', name: 'Schneidern', icon: '🧵', farbe: '#c98fd9',
    beschreibung: 'Aus Wolle, Leder und Stoff Kleidung und Rüstung nähen.',
    nutzen: 'Bessere Kleidung, Umhänge und leichte Rüstung aus eigenen Materialien.',
    xpFuer: 'Stoffe kaufen/verarbeiten, Kleidung herstellen.',
    woDienst: 'schneiderei', woText: 'An der Schneiderei / den Stoffständen am Markt.',
  },
  {
    id: 'holzfaellen', name: 'Holzfällen', icon: '🪓', farbe: '#a8d68a',
    beschreibung: 'Bäume fällen und Holz sammeln – mit der Axt als Waffe/Werkzeug.',
    nutzen: 'Holz fürs Bauen, Möbel und Lagerfeuer.',
    xpFuer: 'Bäume abbauen (Holz ernten).',
    woText: 'Überall, wo Bäume stehen – am meisten im Eichenwald und bei Fichtenhain (Sägewerk).',
  },
  {
    id: 'bergbau', name: 'Bergbau', icon: '⛏', farbe: '#9fd4e8',
    beschreibung: 'Stein und Erz aus Felsen und Adern schlagen – mit der Spitzhacke.',
    nutzen: 'Stein fürs Bauen, Eisen/Kupfer/Gold für die Schmiede.',
    xpFuer: 'Felsen und Erzadern abbauen.',
    woText: 'An Felsen und Erzadern, reiche Vorkommen bei Steinfall und in den Minen.',
  },
  {
    id: 'sammeln', name: 'Sammeln', icon: '🌿', farbe: '#7fd4a8',
    beschreibung: 'Kräuter, Stroh, Lehm und Salz von Hand einsammeln.',
    nutzen: 'Material für Bauen (Lehm, Stroh), Kochen und Tränke.',
    xpFuer: 'Stroh, Lehm, Salz und Kräuter ernten.',
    woText: 'Auf Feldern und Wiesen, Salz an den Salzbergen der Salzbucht.',
  },
  {
    id: 'bauen', name: 'Bauen', icon: '🏠', farbe: '#d9b45c',
    beschreibung: 'Dein eigenes Haus auf deinem Bauplatz errichten und einrichten.',
    nutzen: 'Eigenes Haus mit Bett, Truhe, Werkbank und Hauslager.',
    xpFuer: 'Bauteile platzieren (Boden, Wand, Dach, Möbel).',
    woDienst: 'bauplatz', woText: 'Auf deinem Bauplatz östlich von Grauwacht (Taste B).',
  },
];

export const BERUF_MAX_STUFE = 20;

/** XP, die von Stufe `stufe` bis zur nächsten nötig sind. */
export function berufXpBisNaechste(stufe: number): number {
  return stufe >= BERUF_MAX_STUFE ? 0 : 100 * Math.max(1, stufe);
}

/** Gesamt-XP → Stufe + Fortschritt in der Stufe (rein, testbar). */
export function berufFortschritt(gesamtXp: number): {
  stufe: number; xpInStufe: number; xpBisNaechste: number; anteil: number;
} {
  let xp = Math.max(0, Math.floor(Number.isFinite(gesamtXp) ? gesamtXp : 0));
  let stufe = 1;
  while (stufe < BERUF_MAX_STUFE && xp >= berufXpBisNaechste(stufe)) {
    xp -= berufXpBisNaechste(stufe);
    stufe++;
  }
  const bis = berufXpBisNaechste(stufe);
  return {
    stufe, xpInStufe: xp, xpBisNaechste: bis,
    anteil: bis > 0 ? Math.min(1, xp / bis) : 1,
  };
}

/** Stand je Beruf: Gesamt-XP. Fehlende Berufe = 0 XP. */
export type BerufeStand = Partial<Record<BerufId, number>>;

export interface BerufeCallbacks {
  /** „Weg zeigen“ zu einem Dienst-Ort (Navi setzen). */
  onWegZeigen?: (dienstId: string) => void;
  onSchliessen?: () => void;
}

export class BerufePanel {
  element: HTMLDivElement;
  open = false;
  private stand: BerufeStand = {};
  private cb: BerufeCallbacks = {};

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'panel berufe hidden';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Berufe');
  }

  setCallbacks(cb: BerufeCallbacks): void { this.cb = cb; }

  /** Stand aus dem Spiel übernehmen (Hook für main.ts). */
  setStand(stand: BerufeStand): void {
    this.stand = { ...stand };
    if (this.open) this.zeichnen();
  }

  /** XP dazuzählen (Hook; meldet Stufe-auf über Rückgabewert). */
  xpDazu(id: BerufId, xp: number): { stufeVorher: number; stufeNachher: number } {
    const vorher = berufFortschritt(this.stand[id] ?? 0).stufe;
    this.stand[id] = Math.max(0, (this.stand[id] ?? 0) + xp);
    const nachher = berufFortschritt(this.stand[id] ?? 0).stufe;
    if (this.open) this.zeichnen();
    return { stufeVorher: vorher, stufeNachher: nachher };
  }

  getStand(): BerufeStand { return { ...this.stand }; }

  show(stand?: BerufeStand): void {
    if (stand) this.stand = { ...stand };
    this.open = true;
    this.element.classList.remove('hidden');
    this.zeichnen();
  }

  hide(): void {
    this.open = false;
    this.element.classList.add('hidden');
  }

  toggle(): void { if (this.open) this.hide(); else this.show(); }

  private zeichnen(): void {
    const e = this.element;
    e.innerHTML = '';
    const kopf = document.createElement('div');
    kopf.className = 'panel-kopf';
    kopf.innerHTML = '<div class="panel-title">⚒ Berufe</div>' +
      '<span class="panel-taste">Üben gibt Erfahrung · Stufe steigt automatisch</span>';
    e.appendChild(kopf);

    const intro = document.createElement('p');
    intro.className = 'berufe-intro';
    intro.textContent = 'Jeder Beruf steigt durchs Tun: fällen, abbauen, bauen, schmieden. ' +
      'Höhere Stufen schalten bessere Ergebnisse frei. „Weg zeigen“ führt dich per Kompass zum Ort.';
    e.appendChild(intro);

    const liste = document.createElement('div');
    liste.className = 'berufe-liste';
    e.appendChild(liste);

    for (const beruf of BERUFE) {
      const f = berufFortschritt(this.stand[beruf.id] ?? 0);
      const karte = document.createElement('div');
      karte.className = 'beruf-karte';
      karte.style.setProperty('--beruf-farbe', beruf.farbe);

      const zeile = document.createElement('div');
      zeile.className = 'beruf-zeile';
      zeile.innerHTML =
        `<span class="beruf-icon" aria-hidden="true">${beruf.icon}</span>` +
        `<span class="beruf-name">${beruf.name}</span>` +
        `<span class="beruf-stufe">Stufe ${f.stufe}${f.stufe >= BERUF_MAX_STUFE ? ' (max)' : ''}</span>`;
      karte.appendChild(zeile);

      const balken = document.createElement('div');
      balken.className = 'beruf-balken';
      balken.setAttribute('role', 'progressbar');
      balken.setAttribute('aria-valuenow', String(Math.round(f.anteil * 100)));
      balken.setAttribute('aria-valuemin', '0');
      balken.setAttribute('aria-valuemax', '100');
      balken.setAttribute('aria-label', `${beruf.name} Fortschritt`);
      const fill = document.createElement('div');
      fill.className = 'beruf-fill';
      fill.style.width = `${Math.round(f.anteil * 100)}%`;
      balken.appendChild(fill);
      karte.appendChild(balken);

      const xpText = document.createElement('div');
      xpText.className = 'beruf-xp';
      xpText.textContent = f.stufe >= BERUF_MAX_STUFE
        ? 'Höchste Stufe erreicht.'
        : `${f.xpInStufe} / ${f.xpBisNaechste} XP bis Stufe ${f.stufe + 1} · Erfahrung für: ${beruf.xpFuer}`;
      karte.appendChild(xpText);

      const text = document.createElement('p');
      text.className = 'beruf-text';
      text.textContent = `${beruf.beschreibung} Nutzen: ${beruf.nutzen}`;
      karte.appendChild(text);

      const wo = document.createElement('div');
      wo.className = 'beruf-wo';
      const woSpan = document.createElement('span');
      woSpan.textContent = `📍 ${beruf.woText}`;
      wo.appendChild(woSpan);
      if (beruf.woDienst) {
        // Erster (Startstadt-)Ort dieser Art als Weg-Ziel.
        const ort = DIENSTE.find((d) => d.art === beruf.woDienst);
        if (ort) {
          const btn = document.createElement('button');
          btn.className = 'btn small beruf-weg';
          btn.textContent = `🧭 Weg zeigen: ${ort.name}`;
          btn.onclick = () => this.cb.onWegZeigen?.(ort.id);
          wo.appendChild(btn);
        }
      }
      karte.appendChild(wo);
      liste.appendChild(karte);
    }

    const close = document.createElement('button');
    close.className = 'btn big berufe-schliessen';
    close.textContent = 'Schließen';
    close.onclick = () => { this.hide(); this.cb.onSchliessen?.(); };
    e.appendChild(close);
  }
}
