// Auralis Neu – Hilfe / Erklären (Strand B UI/Erklären).
//
// Ein Panel, fünf Reiter, einfache Sprache:
//  1. Erste Schritte + Steuerung (alle Tasten, auch Bauen/Lager)
//  2. Stadt & Dienste: Lager/Schmiede/Schneiderei/Händler/Spiegeltisch
//     mit Entfernung ab Spielerposition + „Weg zeigen“ (Kompass-Navi)
//  3. Inventar erklärt (Ausrüsten, Seltenheit, Materialien, Lager G/H)
//  4. Bauen erklärt (Bauplatz, Tasten, alle Bauteile mit echten Kosten
//     aus game/bauen.ts, Material-Reihenfolge Inventar → Hauslager)
//  5. Berufe & Handwerk (Kurzfassung + Knopf zum Berufe-Panel)
//
// Öffnen: Menü-/ESC-Knopf, HUD-„?“-Knopf oder hud.showHilfe().
// Taste F2 ist der Vorschlag für main.ts (H ist schon Lager-Entnehmen).

import { BAUTEILE, BAUTEIL_ARTEN } from '../game/bauen';
import { SELTENHEITEN } from '../game/items';
import { materialName } from '../game/lager';
import { BERUFE } from './berufe';
import { DIENSTE, wegText, type DienstOrt } from './orte';

export type HilfeReiter = 'start' | 'stadt' | 'inventar' | 'bauen' | 'berufe';

export interface HilfeCallbacks {
  /** Weg per Kompass-Navi zeigen (hud verdrahtet das intern). */
  onWegZeigen?: (ort: DienstOrt) => void;
  /** Tutorial von vorne starten. */
  onTutorialNeu?: () => void;
  /** Berufe-Panel öffnen. */
  onBerufeOeffnen?: () => void;
  onSchliessen?: () => void;
}

const REITER: { id: HilfeReiter; label: string }[] = [
  { id: 'start', label: '▶ Erste Schritte' },
  { id: 'stadt', label: '🏰 Stadt & Dienste' },
  { id: 'inventar', label: '🎒 Inventar' },
  { id: 'bauen', label: '🏠 Bauen' },
  { id: 'berufe', label: '⚒ Berufe' },
];

const STEUERUNG: [string, string][] = [
  ['W A S D', 'Laufen (Shift = Sprint, Leertaste = Springen)'],
  ['Maus', 'Kamera drehen (Klick ins Spiel fängt die Maus)'],
  ['F7', 'Maus frei / wieder fangen'],
  ['V', 'Ansicht wechseln (von hinten / aus den Augen)'],
  ['E', 'Sprechen, Portal, Spiegeltisch, Schmied'],
  ['Linksklick', 'Angriff / Schuss'],
  ['Rechtsklick halten', 'Zielen / Bogen spannen'],
  ['Q', 'Heiltrank trinken'],
  ['I', 'Inventar öffnen/schließen'],
  ['M', 'Karte öffnen/schließen'],
  ['J', 'Questlog (Klick = Quest verfolgen)'],
  ['C', 'Charakter ansehen (Aussehen: Spiegeltisch, Waffe: Schmiede)'],
  ['B', 'Bau-Modus an/aus (nur auf deinem Bauplatz sinnvoll)'],
  ['Tab / R / X', 'Im Bau-Modus: Teil wählen / drehen / entfernen'],
  ['G / H', 'Stadtlager: Materialien einlagern / alles entnehmen'],
  ['F2', 'Diese Hilfe'],
  ['ESC', 'Pause & Einstellungen'],
  ['Rad', 'Kamera-Zoom'],
];

function el(tag: string, cls: string, parent: HTMLElement, html = ''): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export class HilfePanel {
  element: HTMLDivElement;
  open = false;
  private reiter: HilfeReiter = 'start';
  private inhalt!: HTMLDivElement;
  private reiterBtns = new Map<HilfeReiter, HTMLButtonElement>();
  private cb: HilfeCallbacks = {};
  /** Spielerposition für Entfernungen (hud meldet laufend). */
  private spieler = { x: 0, z: 42 };

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'panel hilfe hidden';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Hilfe');
    const kopf = el('div', 'panel-kopf', this.element);
    el('div', 'panel-title', kopf, '❓ Hilfe – so geht Auralis');
    el('span', 'panel-taste', kopf, 'F2 / Schließen-Knopf');
    const tabs = el('div', 'hilfe-tabs', this.element);
    tabs.setAttribute('role', 'tablist');
    for (const r of REITER) {
      const b = el('button', 'btn small option hilfe-tab', tabs, r.label) as HTMLButtonElement;
      b.setAttribute('role', 'tab');
      b.onclick = () => this.zeigeReiter(r.id);
      this.reiterBtns.set(r.id, b);
    }
    this.inhalt = el('div', 'hilfe-inhalt', this.element) as HTMLDivElement;
    const close = el('button', 'btn big hilfe-schliessen', this.element,
      'Schließen') as HTMLButtonElement;
    close.onclick = () => { this.hide(); this.cb.onSchliessen?.(); };
  }

  setCallbacks(cb: HilfeCallbacks): void { this.cb = cb; }

  setSpielerPos(x: number, z: number): void {
    this.spieler = { x, z };
    if (this.open && this.reiter === 'stadt') this.zeichnen();
  }

  show(reiter: HilfeReiter = 'start'): void {
    this.open = true;
    this.element.classList.remove('hidden');
    this.zeigeReiter(reiter);
  }

  hide(): void {
    this.open = false;
    this.element.classList.add('hidden');
  }

  toggle(reiter: HilfeReiter = 'start'): void {
    if (this.open) this.hide(); else this.show(reiter);
  }

  private zeigeReiter(reiter: HilfeReiter): void {
    this.reiter = reiter;
    for (const [id, btn] of this.reiterBtns) {
      btn.classList.toggle('active', id === reiter);
      btn.setAttribute('aria-selected', id === reiter ? 'true' : 'false');
    }
    this.zeichnen();
  }

  private zeichnen(): void {
    this.inhalt.innerHTML = '';
    switch (this.reiter) {
      case 'start': this.reiterStart(); break;
      case 'stadt': this.reiterStadt(); break;
      case 'inventar': this.reiterInventar(); break;
      case 'bauen': this.reiterBauen(); break;
      case 'berufe': this.reiterBerufe(); break;
    }
    this.inhalt.scrollTop = 0;
  }

  private absatz(text: string, cls = 'hilfe-text'): void {
    el('p', cls, this.inhalt, text);
  }

  private reiterStart(): void {
    this.absatz('Willkommen in Grauwacht! Sprich zuerst mit <b>Bürgermeisterin Elna</b> ' +
      'auf dem Marktplatz (Taste <kbd>E</kbd>) – sie gibt dir deine erste Quest. ' +
      'Der goldene ◆-Marker auf dem Kompass oben zeigt immer zum Questziel.');
    const tut = el('button', 'btn hilfe-aktion', this.inhalt,
      '▶ Tutorial „Erste Schritte“ von vorne') as HTMLButtonElement;
    tut.onclick = () => { this.hide(); this.cb.onTutorialNeu?.(); };
    el('div', 'admin-label', this.inhalt, 'Steuerung – alle Tasten:');
    const tabelle = el('div', 'hilfe-tasten', this.inhalt);
    for (const [taste, was] of STEUERUNG) {
      el('span', 'hilfe-taste', tabelle, `<kbd>${taste}</kbd>`);
      el('span', 'hilfe-was', tabelle, was);
    }
    this.absatz('Meldungen erscheinen klein links. Das ❤-Band oben links ist dein Leben, ' +
      'darunter Erfahrung und Gold. Die Minikarte rechts oben zeigt Dienste als ' +
      'farbige Punkte – Klick darauf öffnet die große Karte.');
  }

  private reiterStadt(): void {
    this.absatz('Alles Wichtige in der Stadt auf einen Blick. <b>„Weg zeigen“</b> setzt ' +
      'eine Marke auf Kompass und Karte – einfach dem ◆ folgen. In der Nähe ' +
      'erscheinen zusätzlich Schilder am Bildschirmrand.');
    let stadt = '';
    for (const ort of DIENSTE) {
      if (ort.stadt !== stadt) {
        stadt = ort.stadt;
        el('div', 'admin-label hilfe-stadt', this.inhalt, `🏰 ${stadt}`);
      }
      const karte = el('div', 'hilfe-dienst', this.inhalt);
      karte.style.setProperty('--dienst-farbe', ort.farbe);
      const kopf = el('div', 'hilfe-dienst-kopf', karte);
      el('span', 'hilfe-dienst-name', kopf, `${ort.icon} ${ort.name}`);
      el('span', 'hilfe-dienst-dist', kopf,
        wegText(this.spieler.x, this.spieler.z, ort).split('· ')[1] ?? 'du bist da');
      el('p', 'hilfe-text', karte, ort.beschreibung);
      el('p', 'hilfe-weg', karte, `🧭 ${ort.weg}${ort.taste ? ` · <kbd>${ort.taste}</kbd>` : ''}`);
      const btn = el('button', 'btn small hilfe-weg-btn', karte,
        `🧭 Weg zeigen: ${ort.name}`) as HTMLButtonElement;
      btn.onclick = () => { this.hide(); this.cb.onWegZeigen?.(ort); };
    }
  }

  private reiterInventar(): void {
    this.absatz('Mit <kbd>I</kbd> öffnest du das Inventar. Oben deine <b>Ausrüstung</b> ' +
      '(Waffe, Schild, Kopf, Brust, Beine), darunter deine <b>Kampfwerte</b>, ' +
      'dann das <b>Raster</b> mit allen Gegenständen.');
    const liste = el('ul', 'hilfe-liste', this.inhalt);
    for (const punkt of [
      '<b>Klick auf Waffe/Rüstung</b> im Raster = ausrüsten. Klick auf einen Ausrüstungs-Slot oben = ablegen.',
      '<b>Klick auf Trank/Essen</b> = benutzen. Heiltrank geht auch schnell mit <kbd>Q</kbd>.',
      '<b>Darüberfahren</b> zeigt Details und den Vergleich mit dem, was du gerade trägst (✅ = besser).',
      '<b>Materialien</b> (Holz, Erz, Wolle …) stehen unten als Chips – sie sind für Handwerk, Bauen und Handel.',
      '<b>Gold</b> steht ganz unten. Händler zahlen für Beute, Quests geben Gold als Belohnung.',
    ]) el('li', '', liste, punkt);
    el('div', 'admin-label', this.inhalt, 'Rahmenfarbe = Seltenheit:');
    const selten = el('div', 'hilfe-seltenheit', this.inhalt);
    for (const info of Object.values(SELTENHEITEN)) {
      const chip = el('span', 'hilfe-chip', selten, info.label);
      chip.style.borderColor = info.farbe;
      chip.style.color = info.farbe;
    }
    el('div', 'admin-label', this.inhalt, 'Stadtlager – mehr Platz:');
    this.absatz('In einer Stadt lagert <kbd>G</kbd> alle Materialien ins <b>Stadtlager</b> ein, ' +
      '<kbd>H</kbd> nimmt alles wieder heraus. <b>Jede Stadt hat ihr eigenes Lager</b> – ' +
      'was in Grauwacht liegt, ist in Salzbucht nicht da. Dein <b>Hauslager</b> am Bauplatz ' +
      'ist wieder ein eigenes Lager und füttert das Bauen mit Material.');
  }

  private reiterBauen(): void {
    this.absatz('Östlich von Grauwacht liegt <b>dein Bauplatz</b> (markierte Fläche, ' +
      'siehe Karte <kbd>M</kbd> → 🏠). Dort baust du dein eigenes Haus.');
    const liste = el('ul', 'hilfe-liste', this.inhalt);
    for (const punkt of [
      '<kbd>B</kbd> schaltet den Bau-Modus an/aus. Die <b>Vorschau</b> zeigt das Teil: <b>grün = geht</b>, <b>rot = geht nicht</b> (Grund steht oben im Hinweis).',
      '<kbd>Tab</kbd> wählt das nächste Bauteil, <kbd>R</kbd> dreht es, <b>Linksklick</b> baut, <kbd>X</kbd> entfernt das Teil unter dem Fadenkreuz.',
      'Entfernen gibt die <b>Hälfte des Materials zurück</b>.',
      'Material wird zuerst aus dem <b>Inventar</b> genommen, dann aus dem <b>Hauslager</b> am Bauplatz. Fehlt etwas, sagt dir die Vorschau genau, was fehlt.',
      'Gute Reihenfolge: <b>Boden → Wände/Tür → Dach</b> (Dach braucht Wände darunter) → Möbel wie Bett, Truhe, Werkbank, Kamin.',
      'Holz gibt es an Bäumen, Stein an Felsen, Stroh auf Feldern – Werkzeug ist deine ausgerüstete Axt/Spitzhacke.',
    ]) el('li', '', liste, punkt);
    el('div', 'admin-label', this.inhalt, 'Alle Bauteile und Kosten:');
    const tabelle = el('div', 'hilfe-bauteile', this.inhalt);
    for (const art of BAUTEIL_ARTEN) {
      const def = BAUTEILE[art];
      const kosten = Object.entries(def.kosten)
        .map(([id, n]) => `${n}× ${materialName(id)}`).join(' + ');
      el('span', 'hilfe-bauteil-name', tabelle,
        `${def.name}${def.brauchtWand ? ' (braucht Wand)' : ''}`);
      el('span', 'hilfe-bauteil-kosten', tabelle, kosten);
    }
  }

  private reiterBerufe(): void {
    this.absatz('Berufe steigen durchs Tun – keine Anmeldung nötig. ' +
      'Fällen, abbauen, sammeln, bauen und schmieden gibt Erfahrung.');
    const liste = el('div', 'hilfe-berufe', this.inhalt);
    for (const beruf of BERUFE) {
      const zeile = el('div', 'hilfe-beruf', liste);
      el('span', 'hilfe-beruf-name', zeile, `${beruf.icon} ${beruf.name}`);
      el('span', 'hilfe-beruf-text', zeile, beruf.beschreibung);
    }
    const btn = el('button', 'btn hilfe-aktion', this.inhalt,
      '⚒ Berufe-Panel mit Stufen öffnen') as HTMLButtonElement;
    btn.onclick = () => { this.hide(); this.cb.onBerufeOeffnen?.(); };
    this.absatz('<b>Wichtig:</b> Waffe anpassen, verbessern und verzaubern geht ' +
      '<b>nur an der Schmiede beim Schmied</b> – überall sonst ist das im ' +
      'Charakter-Fenster (<kbd>C</kbd>) gesperrt. Aussehen änderst du am ' +
      '<b>Spiegeltisch</b> in Marlas Taverne.');
  }
}
