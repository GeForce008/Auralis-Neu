// Auralis Neu – Aktions-Animationen (v1.4.0): kleiner Zustandsautomat,
// der einmalige Aktionen (Loot, Bauen, Teleport, Tod …) mit Dauer und
// Fortschritt 0..1 an animateFigure()/animateCreature() weitergibt.
// Daueraktionen (Schwimmen, Bogen spannen) setzt main.ts direkt.

import type { FigureAction, FigureActionArt } from '../entities/figures';

export class AktionsSpieler {
  private art: FigureActionArt = 'keine';
  private zeit = 0;
  private dauer = 0;
  private staerke = 1;
  private prioritaet = 0;

  /** Aktion starten; höhere Priorität verdrängt laufende (Tod > Treffer > Loot). */
  trigger(art: FigureActionArt, dauer = 0.6, prioritaet = 1, staerke = 1): void {
    if (this.dauer > 0 && prioritaet < this.prioritaet) return;
    this.art = art;
    this.zeit = 0;
    this.dauer = Math.max(0.05, dauer);
    this.prioritaet = prioritaet;
    this.staerke = staerke;
  }

  update(dt: number): void {
    if (this.dauer <= 0) return;
    this.zeit += dt;
    if (this.zeit >= this.dauer) {
      this.art = 'keine';
      this.zeit = 0;
      this.dauer = 0;
      this.prioritaet = 0;
    }
  }

  get laeuft(): boolean { return this.dauer > 0; }
  get aktuelleArt(): FigureActionArt { return this.art; }

  /** Aktuelle Aktion für animateFigure oder undefined (Idle/Lauf). */
  current(): FigureAction | undefined {
    if (this.dauer <= 0 || this.art === 'keine') return undefined;
    return {
      art: this.art,
      t: Math.min(1, this.zeit / this.dauer),
      staerke: this.staerke,
    };
  }

  abbrechen(): void {
    this.art = 'keine';
    this.zeit = 0;
    this.dauer = 0;
    this.prioritaet = 0;
  }
}

/** Standard-Dauern je Aktion (Sekunden), damit Aufrufer kurz bleiben. */
export const AKTIONS_DAUER: Partial<Record<FigureActionArt, number>> = {
  landen: 0.32, sammeln: 0.62, bauen: 0.58, loot: 0.72, zauber: 0.55,
  treffer: 0.38, tod: 1.15, levelup: 1.25, teleport: 0.85,
  trinken: 0.8, ausweichen: 0.45,
};
