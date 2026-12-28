// Auralis Neu – Lager-System (v1.0.0, Strang B)
//
// Strikt getrennte Lager, wie Ronny es will:
//  - Stadtlager je Stadt-ID (grauwacht, salzbucht, handelsstadt, doerfer)
//  - Hauslager je Haus-ID (Spieler-Basis + betretbare Häuser)
// Ein Lager ist NUR am jeweiligen Ort erreichbar: Jede Operation bekommt
// den aktuellen Ort des Spielers mit und wird mit deutscher Meldung
// abgelehnt, wenn er nicht zum Lager passt. Es gibt bewusst KEINEN
// globalen Zugriff, der diese Prüfung umgeht (kein „Bank von überall“).
//
// Reine Logik ohne Three.js/DOM – in Node testbar. Das Inventar (Strang A)
// wird über die schmale InventarSchnittstelle angebunden; der Parent
// schreibt einen kleinen Adapter, mehr nicht.
//
// Bau-Material-Verbrauch (materialVerbrauchen): zuerst Inventar, dann
// Hauslager. Atomar: Reicht es insgesamt nicht, wird NICHTS abgezogen
// und die Fehlbestand-Liste sagt genau, was fehlt.

/** Material-IDs (von Strang A definiert, hier nur als Strings genutzt). */
export const MATERIAL_IDS = [
  'holz', 'stein', 'eisenerz', 'kupfererz', 'golderz',
  'obsidian', 'schwefel', 'salz', 'lehm', 'stroh',
] as const;
export type MaterialId = (typeof MATERIAL_IDS)[number];

/** Deutsche Anzeigenamen für Meldungen/UI (Fallback: die ID selbst). */
export const MATERIAL_NAMEN: Record<string, string> = {
  holz: 'Holz', stein: 'Stein', eisenerz: 'Eisenerz', kupfererz: 'Kupfererz',
  golderz: 'Golderz', obsidian: 'Obsidian', schwefel: 'Schwefel',
  salz: 'Salz', lehm: 'Lehm', stroh: 'Stroh',
};
export function materialName(id: string): string {
  return MATERIAL_NAMEN[id] ?? id;
}

/** Bekannte Stadtlager. Neue Städte hier ergänzen (IDs sind stabil). */
export const STADT_LAGER_IDS = ['grauwacht', 'salzbucht', 'handelsstadt', 'doerfer'] as const;
export const STADT_NAMEN: Record<string, string> = {
  grauwacht: 'Grauwacht', salzbucht: 'Salzbucht',
  handelsstadt: 'Handelsstadt', doerfer: 'Dörfer',
};

/** Kostenliste, z. B. { holz: 6, stein: 2 }. Schlüssel = Item-/Material-ID. */
export type Kosten = Record<string, number>;

/**
 * Schmale Inventar-Schnittstelle. Der Parent adaptiert das Strang-A-
 * Inventar darauf:
 *   const inv: InventarSchnittstelle = {
 *     anzahl: (id) => inventar.anzahl(id),
 *     entnehmen: (id, n) => inventar.entnehmen(id, n),   // false = zu wenig, nichts abgezogen
 *     hinzufuegen: (id, n) => inventar.hinzufuegen(id, n), // false = voll, nichts hinzugefügt
 *   };
 * Vertrag: entnehmen/hinzufuegen sind atomar (ganz oder gar nicht).
 */
export interface InventarSchnittstelle {
  anzahl(id: string): number;
  entnehmen(id: string, n: number): boolean;
  hinzufuegen(id: string, n: number): boolean;
}

/** Ein Lager-Ort: Stadtlager einer Stadt oder Hauslager eines Hauses. */
export interface LagerOrt {
  art: 'stadt' | 'haus';
  id: string;
}
export const stadtOrt = (id: string): LagerOrt => ({ art: 'stadt', id });
export const hausOrt = (id: string): LagerOrt => ({ art: 'haus', id });

export interface Stapel {
  id: string;
  anzahl: number;
}

export interface LagerErgebnis {
  ok: boolean;
  /** Deutsche Meldung, direkt als kleine Meldung links unten zeigbar. */
  meldung: string;
  /** Nur bei inhalt(): die Stapel des Lagers, nach ID sortiert. */
  stapel?: Stapel[];
}

export interface Fehlbestand {
  id: string;
  benoetigt: number;
  vorhanden: number;
  fehlt: number;
}

export interface MaterialErgebnis {
  ok: boolean;
  meldung: string;
  /** Was fehlt (leer, wenn ok). */
  fehlend: Fehlbestand[];
  /** Aufteilung: wie viel käme/kam aus dem Inventar … */
  ausInventar: Kosten;
  /** … und wie viel aus dem Hauslager. */
  ausHauslager: Kosten;
}

/** Serialisierte Form für Firebase (Charakterstand). Versioniert. */
export interface LagerStand {
  version: 1;
  stadt: Record<string, Record<string, number>>;
  haus: Record<string, Record<string, number>>;
}

export interface LagerOptionen {
  /** Zusätzliche Stadt-IDs über STADT_LAGER_IDS hinaus. */
  stadtIds?: string[];
  /** Max. verschiedene Stapel pro Stadtlager (Standard 80). */
  kapazitaetStadt?: number;
  /** Max. verschiedene Stapel pro Hauslager (Standard 60). */
  kapazitaetHaus?: number;
}

type LagerInhalt = Map<string, number>; // itemId -> anzahl

export class LagerSystem {
  private stadtLager = new Map<string, LagerInhalt>();
  private hausLager = new Map<string, LagerInhalt>();
  private kapStadt: number;
  private kapHaus: number;

  constructor(opt: LagerOptionen = {}) {
    this.kapStadt = opt.kapazitaetStadt ?? 80;
    this.kapHaus = opt.kapazitaetHaus ?? 60;
    for (const id of [...STADT_LAGER_IDS, ...(opt.stadtIds ?? [])]) {
      if (!this.stadtLager.has(id)) this.stadtLager.set(id, new Map());
    }
  }

  // ---------- Orte verwalten ----------

  /**
   * Hauslager registrieren (Spieler-Basis + jedes betretbare Haus).
   * Idempotent: erneutes Registrieren löscht NICHTS.
   */
  registriereHaus(hausId: string): void {
    if (hausId && !this.hausLager.has(hausId)) this.hausLager.set(hausId, new Map());
  }

  stadtBekannt(id: string): boolean { return this.stadtLager.has(id); }
  hausBekannt(id: string): boolean { return this.hausLager.has(id); }
  stadtIds(): string[] { return [...this.stadtLager.keys()]; }
  hausIds(): string[] { return [...this.hausLager.keys()]; }

  /** Anzeigename eines Ortes, z. B. „Stadtlager Grauwacht“. */
  ortName(ort: LagerOrt): string {
    return ort.art === 'stadt'
      ? `Stadtlager ${STADT_NAMEN[ort.id] ?? ort.id}`
      : `Hauslager (${ort.id})`;
  }

  // ---------- Kernprüfung: nur am richtigen Ort ----------

  /**
   * Prüft, ob das Lager existiert UND der Spieler gerade dort ist.
   * aktuellerOrt = wo der Spieler steht (gleiche Form wie LagerOrt),
   * null = unterwegs / in keiner Stadt und keinem Haus.
   */
  private pruefeOrt(ort: LagerOrt, aktuellerOrt: LagerOrt | null): LagerErgebnis | null {
    const lager = ort.art === 'stadt' ? this.stadtLager : this.hausLager;
    if (!lager.has(ort.id)) {
      return {
        ok: false,
        meldung: ort.art === 'stadt'
          ? `In „${ort.id}“ gibt es kein Stadtlager.`
          : `Für Haus „${ort.id}“ gibt es kein Hauslager.`,
      };
    }
    if (!aktuellerOrt || aktuellerOrt.art !== ort.art || aktuellerOrt.id !== ort.id) {
      return {
        ok: false,
        meldung: `Das ${this.ortName(ort)} ist nur vor Ort erreichbar. `
          + (aktuellerOrt
            ? `Du bist gerade bei: ${this.ortName(aktuellerOrt)}.`
            : 'Du bist gerade an keinem Lager.'),
      };
    }
    return null;
  }

  private inhaltMap(ort: LagerOrt): LagerInhalt {
    return (ort.art === 'stadt' ? this.stadtLager : this.hausLager).get(ort.id)!;
  }

  private static gueltigeAnzahl(n: number): boolean {
    return Number.isInteger(n) && n > 0;
  }

  // ---------- Ansehen / Einlagern / Entnehmen ----------

  /** Inhalt eines Lagers – nur am Ort selbst einsehbar. */
  inhalt(ort: LagerOrt, aktuellerOrt: LagerOrt | null): LagerErgebnis {
    const fehler = this.pruefeOrt(ort, aktuellerOrt);
    if (fehler) return fehler;
    const stapel = [...this.inhaltMap(ort).entries()]
      .map(([id, anzahl]) => ({ id, anzahl }))
      .sort((a, b) => a.id.localeCompare(b.id));
    return { ok: true, meldung: `${this.ortName(ort)}: ${stapel.length} Stapel.`, stapel };
  }

  /**
   * Aus dem Inventar ins Lager legen. Atomar: Bei jedem Fehler bleibt
   * das Inventar unverändert.
   */
  einlagern(
    ort: LagerOrt, aktuellerOrt: LagerOrt | null,
    inventar: InventarSchnittstelle, itemId: string, n: number,
  ): LagerErgebnis {
    const fehler = this.pruefeOrt(ort, aktuellerOrt);
    if (fehler) return fehler;
    if (!LagerSystem.gueltigeAnzahl(n)) {
      return { ok: false, meldung: `Ungültige Anzahl: ${n}.` };
    }
    const map = this.inhaltMap(ort);
    const kapazitaet = ort.art === 'stadt' ? this.kapStadt : this.kapHaus;
    if (!map.has(itemId) && map.size >= kapazitaet) {
      return { ok: false, meldung: `${this.ortName(ort)} ist voll (${kapazitaet} Stapel).` };
    }
    if (inventar.anzahl(itemId) < n) {
      return {
        ok: false,
        meldung: `Du hast nur ${inventar.anzahl(itemId)}× ${materialName(itemId)} dabei, nicht ${n}.`,
      };
    }
    if (!inventar.entnehmen(itemId, n)) {
      return { ok: false, meldung: `${materialName(itemId)} konnte nicht aus dem Inventar genommen werden.` };
    }
    map.set(itemId, (map.get(itemId) ?? 0) + n);
    return { ok: true, meldung: `${n}× ${materialName(itemId)} ins ${this.ortName(ort)} gelegt.` };
  }

  /**
   * Aus dem Lager ins Inventar nehmen. Atomar: Ist das Inventar voll,
   * bleibt alles im Lager.
   */
  entnehmen(
    ort: LagerOrt, aktuellerOrt: LagerOrt | null,
    inventar: InventarSchnittstelle, itemId: string, n: number,
  ): LagerErgebnis {
    const fehler = this.pruefeOrt(ort, aktuellerOrt);
    if (fehler) return fehler;
    if (!LagerSystem.gueltigeAnzahl(n)) {
      return { ok: false, meldung: `Ungültige Anzahl: ${n}.` };
    }
    const map = this.inhaltMap(ort);
    const vorhanden = map.get(itemId) ?? 0;
    if (vorhanden < n) {
      return {
        ok: false,
        meldung: `Im ${this.ortName(ort)} liegen nur ${vorhanden}× ${materialName(itemId)}, nicht ${n}.`,
      };
    }
    if (!inventar.hinzufuegen(itemId, n)) {
      return { ok: false, meldung: 'Dein Inventar ist voll – nichts entnommen.' };
    }
    if (vorhanden === n) map.delete(itemId);
    else map.set(itemId, vorhanden - n);
    return { ok: true, meldung: `${n}× ${materialName(itemId)} aus dem ${this.ortName(ort)} genommen.` };
  }

  /**
   * Ein Lager als InventarSchnittstelle – für Bauen/Craften vor Ort.
   * Gibt null zurück, wenn der Spieler nicht an diesem Ort ist
   * (dann darf aus diesem Lager auch nichts verbraucht werden).
   */
  lagerAlsInventar(ort: LagerOrt, aktuellerOrt: LagerOrt | null): InventarSchnittstelle | null {
    if (this.pruefeOrt(ort, aktuellerOrt)) return null;
    const map = this.inhaltMap(ort);
    const kapazitaet = ort.art === 'stadt' ? this.kapStadt : this.kapHaus;
    return {
      anzahl: (id) => map.get(id) ?? 0,
      entnehmen: (id, n) => {
        const vorhanden = map.get(id) ?? 0;
        if (!LagerSystem.gueltigeAnzahl(n) || vorhanden < n) return false;
        if (vorhanden === n) map.delete(id);
        else map.set(id, vorhanden - n);
        return true;
      },
      hinzufuegen: (id, n) => {
        if (!LagerSystem.gueltigeAnzahl(n)) return false;
        if (!map.has(id) && map.size >= kapazitaet) return false;
        map.set(id, (map.get(id) ?? 0) + n);
        return true;
      },
    };
  }

  /** Bequemlichkeit: Hauslager der Basis als Inventar (nur in der Basis). */
  hauslagerAlsInventar(hausId: string, aktuellerOrt: LagerOrt | null): InventarSchnittstelle | null {
    return this.lagerAlsInventar(hausOrt(hausId), aktuellerOrt);
  }

  // ---------- Serialisierung (Firebase) ----------

  serialisieren(): LagerStand {
    const dump = (quelle: Map<string, LagerInhalt>) => {
      const ziel: Record<string, Record<string, number>> = {};
      for (const [ortId, map] of quelle) {
        if (map.size === 0) continue; // leere Lager nicht speichern
        ziel[ortId] = Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
      }
      return ziel;
    };
    return { version: 1, stadt: dump(this.stadtLager), haus: dump(this.hausLager) };
  }

  /**
   * Stand laden (ersetzt den aktuellen). Unbekannte Haus-IDs werden
   * registriert statt verworfen (kein Datenverlust), unbekannte Städte
   * ebenfalls übernommen. Kaputte Einträge werden gemeldet, nicht
   * still geschluckt; gültige Einträge laden trotzdem.
   */
  laden(stand: unknown): { ok: boolean; meldung: string; fehler: string[] } {
    const fehler: string[] = [];
    if (!stand || typeof stand !== 'object') {
      return { ok: false, meldung: 'Lagerstand ist leer oder kaputt – nichts geladen.', fehler: ['kein Objekt'] };
    }
    const s = stand as Partial<LagerStand>;
    if (s.version !== 1) fehler.push(`unbekannte Version: ${String(s.version)}`);

    const lies = (
      roh: Record<string, Record<string, number>> | undefined,
      ziel: Map<string, LagerInhalt>, art: string,
    ) => {
      ziel.clear();
      for (const [ortId, stapel] of Object.entries(roh ?? {})) {
        const map: LagerInhalt = new Map();
        for (const [itemId, n] of Object.entries(stapel ?? {})) {
          if (Number.isInteger(n) && n > 0) map.set(itemId, n);
          else fehler.push(`${art} ${ortId}: ungültige Anzahl bei ${itemId} (${String(n)})`);
        }
        ziel.set(ortId, map);
      }
    };
    // Bekannte Städte immer vorhanden, auch wenn im Stand leer/fehlend.
    const bekannteStaedte = this.stadtIds();
    lies(s.stadt, this.stadtLager, 'Stadtlager');
    for (const id of bekannteStaedte) {
      if (!this.stadtLager.has(id)) this.stadtLager.set(id, new Map());
    }
    lies(s.haus, this.hausLager, 'Hauslager');

    return {
      ok: fehler.length === 0,
      meldung: fehler.length === 0
        ? 'Lagerstand geladen.'
        : `Lagerstand mit ${fehler.length} Fehler(n) geladen – Details im Log.`,
      fehler,
    };
  }
}

// ---------- Bau-Material: erst Inventar, dann Hauslager ----------

function kostenEintraege(kosten: Kosten): [string, number][] {
  return Object.entries(kosten).filter(([, n]) => Number.isInteger(n) && n > 0);
}

/** „6× Holz, 2× Stein“ – für UI/Meldungen. */
export function kostenText(kosten: Kosten): string {
  const teile = kostenEintraege(kosten).map(([id, n]) => `${n}× ${materialName(id)}`);
  return teile.length ? teile.join(', ') : 'kostenlos';
}

/**
 * Nur prüfen, nichts abziehen: Reichen Inventar + Hauslager?
 * Reihenfolge der Deckung: zuerst Inventar, Rest aus dem Hauslager.
 * hauslager = null heißt: kein Hauslager erreichbar (nicht in der Basis).
 */
export function materialPruefen(
  kosten: Kosten,
  inventar: InventarSchnittstelle,
  hauslager: InventarSchnittstelle | null,
): MaterialErgebnis {
  const fehlend: Fehlbestand[] = [];
  const ausInventar: Kosten = {};
  const ausHauslager: Kosten = {};
  for (const [id, benoetigt] of kostenEintraege(kosten)) {
    const imInventar = Math.max(0, inventar.anzahl(id));
    const imHaus = hauslager ? Math.max(0, hauslager.anzahl(id)) : 0;
    const vonInventar = Math.min(benoetigt, imInventar);
    const vonHaus = Math.min(benoetigt - vonInventar, imHaus);
    if (vonInventar > 0) ausInventar[id] = vonInventar;
    if (vonHaus > 0) ausHauslager[id] = vonHaus;
    const vorhanden = imInventar + imHaus;
    if (vorhanden < benoetigt) {
      fehlend.push({ id, benoetigt, vorhanden, fehlt: benoetigt - vorhanden });
    }
  }
  const ok = fehlend.length === 0;
  return {
    ok,
    meldung: ok
      ? `Material reicht: ${kostenText(kosten)}.`
      : 'Material fehlt: ' + fehlend
        .map((f) => `${f.fehlt}× ${materialName(f.id)} (hast ${f.vorhanden}/${f.benoetigt})`)
        .join(', ') + '.',
    fehlend, ausInventar, ausHauslager,
  };
}

/**
 * Material verbrauchen: ZUERST Inventar, DANN Hauslager. Atomar –
 * reicht es nicht, wird nichts abgezogen. Schlägt ein Abzug trotz
 * Prüfung fehl (Adapter-Vertrag gebrochen), wird alles zurückgerollt.
 */
export function materialVerbrauchen(
  kosten: Kosten,
  inventar: InventarSchnittstelle,
  hauslager: InventarSchnittstelle | null,
): MaterialErgebnis {
  const pruefung = materialPruefen(kosten, inventar, hauslager);
  if (!pruefung.ok) return pruefung;

  const abgezogen: { quelle: InventarSchnittstelle; id: string; n: number }[] = [];
  const abziehen = (quelle: InventarSchnittstelle, liste: Kosten): boolean => {
    for (const [id, n] of Object.entries(liste)) {
      if (!quelle.entnehmen(id, n)) return false;
      abgezogen.push({ quelle, id, n });
    }
    return true;
  };
  const okInventar = abziehen(inventar, pruefung.ausInventar);
  const okHaus = okInventar && (!hauslager || abziehen(hauslager, pruefung.ausHauslager));
  if (!okInventar || !okHaus) {
    for (const a of abgezogen.reverse()) a.quelle.hinzufuegen(a.id, a.n);
    return {
      ok: false,
      meldung: 'Material konnte nicht abgezogen werden – nichts verbraucht.',
      fehlend: [], ausInventar: {}, ausHauslager: {},
    };
  }
  return { ...pruefung, meldung: `Verbraucht: ${kostenText(kosten)}.` };
}
