// Auralis Neu – Tutorial / Erste Schritte (Strand B UI/Erklären).
//
// Kleine Karte links unten, nie Bildschirmmitte, blockiert nichts.
// Schritte haken sich über Ereignisse ab, die main.ts meldet
// (hud.tutorialEreignis('inventar') usw.). Ohne main-Hooks kann der
// Spieler jeden Schritt auch per „Erledigt“-Knopf abhaken – das
// Tutorial hängt nie fest. Fortschritt liegt in localStorage,
// Neustart über Hilfe → „Tutorial von vorne“.
//
// Hook-Vertrag für main.ts (alles optional):
//   hud.startTutorial()                 beim Spielstart (nur wenn neu)
//   hud.tutorialEreignis('laufen' | 'kamera' | 'sprechen' | 'inventar'
//     | 'karte' | 'schmiede' | 'lager' | 'bauen' | 'questlog')

export type TutorialEreignis =
  | 'laufen' | 'kamera' | 'sprechen' | 'inventar' | 'karte'
  | 'schmiede' | 'lager' | 'bauen' | 'questlog';

export interface TutorialSchritt {
  id: TutorialEreignis;
  titel: string;
  /** Einfache Sprache, ein klarer Schritt. */
  text: string;
  taste: string;
}

export const TUTORIAL_SCHRITTE: TutorialSchritt[] = [
  {
    id: 'laufen', titel: 'Laufen', taste: 'W A S D',
    text: 'Laufe mit W, A, S, D. Shift macht dich schneller, Leertaste springt.',
  },
  {
    id: 'kamera', titel: 'Umschauen', taste: 'Maus',
    text: 'Klicke ins Spiel, dann dreht die Maus die Kamera. F7 gibt die Maus wieder frei, V wechselt die Ansicht.',
  },
  {
    id: 'sprechen', titel: 'Erste Quest holen', taste: 'E',
    text: 'Gehe zu Bürgermeisterin Elna auf dem Marktplatz und sprich mit E mit ihr. Sie hat Arbeit für dich.',
  },
  {
    id: 'inventar', titel: 'Inventar ansehen', taste: 'I',
    text: 'Mit I öffnest du dein Inventar. Klick rüstet Waffen und Rüstung aus, Tränke werden benutzt. Q trinkt einen Heiltrank.',
  },
  {
    id: 'karte', titel: 'Karte öffnen', taste: 'M',
    text: 'Mit M siehst du die Karte. Dort stehen auch Schmiede, Stadtlager und Schneiderei – mit „Weg zeigen“ führt dich der Kompass hin.',
  },
  {
    id: 'schmiede', titel: 'Schmiede finden', taste: '⚒ Schild',
    text: 'Folge dem ⚒-Schild zu Bram, dem Schmied. Nur bei ihm kannst du deine Waffe verbessern, verzaubern und anpassen.',
  },
  {
    id: 'lager', titel: 'Stadtlager benutzen', taste: 'G / H',
    text: 'In der Stadt lagert G deine Materialien ins Stadtlager ein, H nimmt sie wieder heraus. Jede Stadt hat ihr eigenes Lager.',
  },
  {
    id: 'bauen', titel: 'Eigenes Haus bauen', taste: 'B',
    text: 'Östlich von Grauwacht ist dein Bauplatz. B startet den Bau-Modus: Tab wählt das Teil, R dreht, Klick baut, X entfernt.',
  },
  {
    id: 'questlog', titel: 'Questlog', taste: 'J',
    text: 'Mit J siehst du alle Quests. Klick auf eine Quest, dann zeigt dir der Kompass den Weg. Viel Erfolg!',
  },
];

const SPEICHER_KEY = 'auralis-neu-tutorial-v1';

interface TutorialStand { erledigt: string[]; uebersprungen: boolean }

function standLaden(): TutorialStand {
  try {
    const raw = localStorage.getItem(SPEICHER_KEY);
    if (!raw) return { erledigt: [], uebersprungen: false };
    const p = JSON.parse(raw) as Partial<TutorialStand>;
    return {
      erledigt: Array.isArray(p.erledigt) ? p.erledigt.filter((s) => typeof s === 'string') : [],
      uebersprungen: p.uebersprungen === true,
    };
  } catch {
    return { erledigt: [], uebersprungen: false };
  }
}

export class Tutorial {
  element: HTMLDivElement;
  /** true, solange die Karte sichtbar ist. */
  aktiv = false;
  private stand: TutorialStand = standLaden();
  private onFertig: (() => void) | null = null;

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'tutorial hidden';
    this.element.setAttribute('role', 'status');
    this.element.setAttribute('aria-live', 'polite');
  }

  /** Callback, wenn alle Schritte durch sind oder übersprungen wurde. */
  setOnFertig(cb: () => void): void { this.onFertig = cb; }

  get abgeschlossen(): boolean {
    return this.stand.uebersprungen
      || TUTORIAL_SCHRITTE.every((s) => this.stand.erledigt.includes(s.id));
  }

  get fortschritt(): { erledigt: number; gesamt: number } {
    return {
      erledigt: TUTORIAL_SCHRITTE.filter((s) => this.stand.erledigt.includes(s.id)).length,
      gesamt: TUTORIAL_SCHRITTE.length,
    };
  }

  /** Nur zeigen, wenn noch nicht abgeschlossen (erster Spielstart). */
  startWennNeu(): boolean {
    if (this.abgeschlossen) return false;
    this.zeigen();
    return true;
  }

  /** Von vorne (Hilfe-Knopf), auch wenn schon abgeschlossen. */
  neuStarten(): void {
    this.stand = { erledigt: [], uebersprungen: false };
    this.speichern();
    this.zeigen();
  }

  /** Ereignis aus dem Spiel: hakt den passenden Schritt ab. */
  ereignis(id: TutorialEreignis): void {
    if (this.stand.erledigt.includes(id)) return;
    this.stand.erledigt.push(id);
    this.speichern();
    if (this.aktiv) this.zeichnen();
    if (this.abgeschlossen) this.beenden();
  }

  verstecken(): void {
    this.aktiv = false;
    this.element.classList.add('hidden');
  }

  private zeigen(): void {
    this.aktiv = true;
    this.element.classList.remove('hidden');
    this.zeichnen();
  }

  private beenden(): void {
    this.verstecken();
    this.onFertig?.();
  }

  private speichern(): void {
    try { localStorage.setItem(SPEICHER_KEY, JSON.stringify(this.stand)); }
    catch { /* privater Modus: Tutorial läuft ohne Speichern weiter */ }
  }

  private aktuellerSchritt(): TutorialSchritt | null {
    return TUTORIAL_SCHRITTE.find((s) => !this.stand.erledigt.includes(s.id)) ?? null;
  }

  private zeichnen(): void {
    const schritt = this.aktuellerSchritt();
    const e = this.element;
    e.innerHTML = '';
    if (!schritt) { this.beenden(); return; }
    const { erledigt, gesamt } = this.fortschritt;

    const kopf = document.createElement('div');
    kopf.className = 'tutorial-kopf';
    kopf.innerHTML =
      `<span class="tutorial-titel">Erste Schritte · ${schritt.titel}</span>` +
      `<span class="tutorial-zaehler">${erledigt + 1} / ${gesamt}</span>`;
    e.appendChild(kopf);

    const balken = document.createElement('div');
    balken.className = 'tutorial-balken';
    const fill = document.createElement('div');
    fill.className = 'tutorial-fill';
    fill.style.width = `${(erledigt / gesamt) * 100}%`;
    balken.appendChild(fill);
    e.appendChild(balken);

    const text = document.createElement('p');
    text.className = 'tutorial-text';
    text.textContent = schritt.text;
    e.appendChild(text);

    const taste = document.createElement('div');
    taste.className = 'tutorial-taste';
    taste.innerHTML = `Taste: <kbd>${schritt.taste}</kbd>`;
    e.appendChild(taste);

    const btns = document.createElement('div');
    btns.className = 'tutorial-btns';
    const ok = document.createElement('button');
    ok.className = 'btn small tutorial-ok';
    ok.textContent = erledigt + 1 >= gesamt ? 'Fertig ✓' : 'Erledigt ✓ Weiter';
    ok.title = 'Schritt abhaken und weiter';
    ok.onclick = () => this.ereignis(schritt.id);
    const skip = document.createElement('button');
    skip.className = 'btn small tutorial-skip';
    skip.textContent = 'Tutorial überspringen';
    skip.title = 'Später über Hilfe (F2) wieder starten';
    skip.onclick = () => {
      this.stand.uebersprungen = true;
      this.speichern();
      this.beenden();
    };
    btns.append(ok, skip);
    e.appendChild(btns);
  }
}
