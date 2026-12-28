// Auralis Neu – Gasthaus + Gildenhaus (v1.5.0, Strand A Welt/Grafik).
// Reine Logik: kein DOM, kein Three.js – in Node testbar.
// Daten/Logik hier, Anzeige/Interaktion macht der Koordinator (main/hud):
//   - Gasthaus: Karte (Essen/Trinken/Zimmer) kaufen -> zeitlich begrenzter
//     Buff (gestapelt nach Regeln unten) + Heilung/Ruhe. Wirtin Marla in
//     Grauwacht (16,5/30,5, Story) ist der erste Gasthof; weitere Orte
//     stehen als Daten bereit, sobald ihre Gebäude in der Map stehen
//     (Katalog-Typen 'gasthaus'/'gildenhaus' sind neu in catalog.ts).
//   - Gilde: gründen (Name/Wappenfarbe/Gold), Beispielgilden beitreten,
//     Ränge, Gilden-Buff nach Stufe, Mitgliederliste, Verlassen.
//     Zustand ist JSON-serialisierbar für den Charakterstand (Firebase).
// Buffs wirken über faktoren() – Koordinator multipliziert XP/Gold/
// Schaden und addiert maxHpBonus, exakt wie bei welt-ereignisse.ts.

export interface BuffWirkung {
  xpFaktor: number; goldFaktor: number; schadenFaktor: number;
  maxHpBonus: number; tempoFaktor: number;
}
const NEUTRAL: BuffWirkung = { xpFaktor: 1, goldFaktor: 1, schadenFaktor: 1, maxHpBonus: 0, tempoFaktor: 1 };

// ---------- Gasthaus ----------

export interface GasthausOrt {
  id: string; name: string; ort: string; wirt: string;
  x: number; z: number; /** Katalog-Typ des Gebäudes. */ gebaeude: string;
}
export const GASTHAEUSER: GasthausOrt[] = [
  { id: 'taverne-grauwacht', name: 'Taverne „Zum Salzkrug“', ort: 'Grauwacht', wirt: 'Wirtin Marla', x: 16.5, z: 30.5, gebaeude: 'gasthaus' },
  { id: 'gasthaus-salzbucht', name: 'Gasthaus „Anker & Salz“', ort: 'Salzbucht', wirt: 'Wirt Joris', x: -40, z: -548, gebaeude: 'gasthaus' },
  { id: 'gasthaus-goldmarkt', name: 'Gasthof „Goldene Waage“', ort: 'Goldmarkt', wirt: 'Wirtin Gesine', x: 498, z: -20, gebaeude: 'gasthaus' },
  { id: 'gasthaus-fichtenhain', name: 'Schenke „Fichtenzapfen“', ort: 'Fichtenhain', wirt: 'Wirt Bruno', x: -418, z: 548, gebaeude: 'gasthaus' },
];

export type GasthausArt = 'essen' | 'trinken' | 'zimmer';
export interface GasthausAngebot {
  id: string; name: string; art: GasthausArt; preis: number;
  beschreibung: string;
  /** Sofort-Heilung in HP (0 = keine). Zimmer: 'voll' = ganz heilen. */
  heilung: number | 'voll';
  /** Buff-Dauer in Spielminuten (0 = kein Buff). */
  dauerMin: number;
  wirkung: Partial<BuffWirkung>;
  buffLabel: string;
}
export const GASTHAUS_KARTE: GasthausAngebot[] = [
  { id: 'salzsuppe-haus', name: 'Marlas Salzsuppe', art: 'essen', preis: 8, heilung: 60, dauerMin: 30,
    beschreibung: 'Heiß, salzig, ehrlich. Heilt 60 Leben, +10 % max. Leben für 30 Min.',
    wirkung: { maxHpBonus: 20 }, buffLabel: 'Satt & warm' },
  { id: 'braten', name: 'Braten mit Klößen', art: 'essen', preis: 22, heilung: 120, dauerMin: 60,
    beschreibung: 'Heilt 120 Leben, +10 % Schaden für 60 Min.',
    wirkung: { schadenFaktor: 1.1 }, buffLabel: 'Gut gestärkt' },
  { id: 'fischplatte', name: 'Fischplatte der Salzbucht', art: 'essen', preis: 18, heilung: 90, dauerMin: 45,
    beschreibung: 'Heilt 90 Leben, +15 % Erfahrung für 45 Min.',
    wirkung: { xpFaktor: 1.15 }, buffLabel: 'Klarer Kopf' },
  { id: 'apfelwein', name: 'Apfelwein', art: 'trinken', preis: 6, heilung: 20, dauerMin: 20,
    beschreibung: 'Heilt 20 Leben, +8 % Tempo für 20 Min. (Nicht übertreiben.)',
    wirkung: { tempoFaktor: 1.08 }, buffLabel: 'Leicht beschwingt' },
  { id: 'kraeutertee', name: 'Kräutertee', art: 'trinken', preis: 5, heilung: 35, dauerMin: 30,
    beschreibung: 'Heilt 35 Leben, +10 % Erfahrung für 30 Min.',
    wirkung: { xpFaktor: 1.1 }, buffLabel: 'Wach & ruhig' },
  { id: 'zimmer-einfach', name: 'Zimmer für die Nacht', art: 'zimmer', preis: 30, heilung: 'voll', dauerMin: 180,
    beschreibung: 'Voll heilen und ausgeruht aufwachen: +20 % Erfahrung für 3 Std.',
    wirkung: { xpFaktor: 1.2, maxHpBonus: 10 }, buffLabel: 'Ausgeruht' },
  { id: 'zimmer-fuerstlich', name: 'Fürstenzimmer mit Bad', art: 'zimmer', preis: 90, heilung: 'voll', dauerMin: 360,
    beschreibung: 'Voll heilen, +25 % Erfahrung und +10 % Gold für 6 Std.',
    wirkung: { xpFaktor: 1.25, goldFaktor: 1.1, maxHpBonus: 25 }, buffLabel: 'Wie ein König geschlafen' },
];

export interface AktiverBuff {
  angebotId: string; label: string; art: GasthausArt;
  /** Restzeit in Spielminuten. */ restMin: number;
  wirkung: Partial<BuffWirkung>;
}

export interface KaufErgebnis {
  ok: boolean; grund?: string;
  angebot?: GasthausAngebot;
  /** Gold nach dem Kauf. */ goldDanach?: number;
  /** Heilung, die der Koordinator auf den Spieler anwendet. */
  heilung?: number | 'voll';
  /** Ersetzter Buff gleicher Art (Stapel-Regel), falls vorhanden. */
  ersetzt?: string;
}

/**
 * Gasthaus-Buffs verwalten. Stapel-Regeln (bewusst einfach, kein Buff-
 * Turm): je Art (essen/trinken/zimmer) nur EIN Buff – der neue ersetzt
 * den alten, wenn er mindestens so stark/lang ist, sonst wird er
 * abgelehnt statt Gold zu verbrennen. Verschiedene Arten stapeln.
 */
export class GasthausBuffs {
  buffs: AktiverBuff[] = [];

  kaufen(angebotId: string, gold: number): KaufErgebnis {
    const angebot = GASTHAUS_KARTE.find((a) => a.id === angebotId);
    if (!angebot) return { ok: false, grund: 'Das steht nicht auf der Karte.' };
    if (gold < angebot.preis)
      return { ok: false, grund: `Dafür fehlen ${angebot.preis - gold} Gold.` };
    const alt = this.buffs.find((b) => b.art === angebot.art);
    if (alt && alt.restMin > angebot.dauerMin && angebot.dauerMin > 0)
      return { ok: false, grund: `„${alt.label}“ wirkt noch ${Math.ceil(alt.restMin)} Min. – erst danach wieder.` };
    this.buffs = this.buffs.filter((b) => b.art !== angebot.art);
    if (angebot.dauerMin > 0)
      this.buffs.push({ angebotId: angebot.id, label: angebot.buffLabel, art: angebot.art,
        restMin: angebot.dauerMin, wirkung: angebot.wirkung });
    return { ok: true, angebot, goldDanach: gold - angebot.preis,
      heilung: angebot.heilung, ersetzt: alt?.label };
  }

  /** Spielzeit vergeht; liefert abgelaufene Buff-Labels (für Toast). */
  tick(minuten: number): string[] {
    const weg: string[] = [];
    for (const b of this.buffs) b.restMin -= minuten;
    this.buffs = this.buffs.filter((b) => {
      if (b.restMin > 0) return true;
      weg.push(b.label); return false;
    });
    return weg;
  }

  faktoren(): BuffWirkung {
    const f = { ...NEUTRAL };
    for (const b of this.buffs) {
      f.xpFaktor *= b.wirkung.xpFaktor ?? 1;
      f.goldFaktor *= b.wirkung.goldFaktor ?? 1;
      f.schadenFaktor *= b.wirkung.schadenFaktor ?? 1;
      f.tempoFaktor *= b.wirkung.tempoFaktor ?? 1;
      f.maxHpBonus += b.wirkung.maxHpBonus ?? 0;
    }
    return f;
  }

  serialisieren(): AktiverBuff[] { return this.buffs.map((b) => ({ ...b })); }
  static laden(daten: unknown): GasthausBuffs {
    const g = new GasthausBuffs();
    if (Array.isArray(daten))
      g.buffs = daten.filter((b): b is AktiverBuff =>
        !!b && typeof b === 'object' && typeof (b as AktiverBuff).restMin === 'number'
        && (b as AktiverBuff).restMin > 0
        && GASTHAUS_KARTE.some((a) => a.id === (b as AktiverBuff).angebotId));
    return g;
  }
}

// ---------- Gilde ----------

export type GildenRang = 'anwaerter' | 'mitglied' | 'offizier' | 'gildenmeister';
export const RANG_LABELS: Record<GildenRang, string> = {
  anwaerter: 'Anwärter', mitglied: 'Mitglied', offizier: 'Offizier', gildenmeister: 'Gildenmeister',
};
export interface GildenMitglied { name: string; rang: GildenRang; beigetretenTag: number }
export interface Gilde {
  id: string; name: string; motto: string;
  /** Wappenfarbe als Hex (Banner/Name im HUD). */ wappenFarbe: number;
  stufe: number; /** 1..5, steigt mit Mitgliederzahl/Beiträgen (Koordinator). */
  heimat: string; x: number; z: number;
  mitglieder: GildenMitglied[];
  /** Beispielgilde aus der Welt (beitretbar, nicht löschbar). */
  beispiel: boolean;
  /** Mindest-Spielerstufe zum Beitreten. */ minLevel: number;
}

/** Beispielgilden: die Händlergilde ist Story-Kanon (Vera, Goldmarkt). */
export const BEISPIELGILDEN: Gilde[] = [
  { id: 'haendlergilde', name: 'Händlergilde von Goldmarkt',
    motto: 'Gold fließt, Asche nicht.', wappenFarbe: 0xc9a227, stufe: 4,
    heimat: 'Gildenhaus in Goldmarkt', x: 532, z: -52, beispiel: true, minLevel: 5,
    mitglieder: [
      { name: 'Gildemeisterin Vera', rang: 'gildenmeister', beigetretenTag: 1 },
      { name: 'Händler Tammo', rang: 'offizier', beigetretenTag: 1 },
      { name: 'Händlerin Gesine', rang: 'mitglied', beigetretenTag: 2 },
      { name: 'Händler Piet', rang: 'mitglied', beigetretenTag: 3 },
    ] },
  { id: 'salzkronen', name: 'Die Salzkronen',
    motto: 'Wer das Meer kennt, fürchtet keinen Sturm.', wappenFarbe: 0x3d7ea6, stufe: 3,
    heimat: 'Gildenhaus an der Salzbucht', x: -30, z: -540, beispiel: true, minLevel: 3,
    mitglieder: [
      { name: 'Kapitän Korbin', rang: 'gildenmeister', beigetretenTag: 1 },
      { name: 'Fischer Antje', rang: 'offizier', beigetretenTag: 1 },
      { name: 'Matrose Joris', rang: 'mitglied', beigetretenTag: 2 },
    ] },
  { id: 'eichenwaechter', name: 'Eichenwächter',
    motto: 'Der Wald gibt, der Wald nimmt.', wappenFarbe: 0x4e7a3a, stufe: 2,
    heimat: 'Gildenhaus in Fichtenhain', x: -442, z: 572, beispiel: true, minLevel: 2,
    mitglieder: [
      { name: 'Förster Hagen', rang: 'gildenmeister', beigetretenTag: 1 },
      { name: 'Holzfäller Bruno', rang: 'mitglied', beigetretenTag: 1 },
    ] },
];

/** Gilden-Buff nach Stufe: klein, aber spürbar; kein Pflicht-Zwang. */
export function gildenBuff(stufe: number): BuffWirkung {
  const s = Math.max(1, Math.min(5, Math.floor(stufe)));
  return { xpFaktor: 1 + s * 0.02, goldFaktor: 1 + s * 0.03,
    schadenFaktor: 1 + s * 0.01, maxHpBonus: s * 5, tempoFaktor: 1 };
}

export const GILDEN_GRUENDUNG = { gold: 500, minLevel: 5, nameMin: 3, nameMax: 28 };

export interface GildenErgebnis { ok: boolean; grund?: string; gilde?: Gilde; goldDanach?: number }

/** Spieler-Gildenzustand: genau eine Gilde oder keine. */
export class GildenStand {
  gilde: Gilde | null = null;
  meinRang: GildenRang | null = null;

  /** Beispielgilde beitreten (Kopie, Welt-Daten bleiben unverändert). */
  beitreten(gildenId: string, spielerName: string, spielerLevel: number, tag: number): GildenErgebnis {
    if (this.gilde) return { ok: false, grund: `Du bist schon bei „${this.gilde.name}“ – erst austreten.` };
    const vorlage = BEISPIELGILDEN.find((g) => g.id === gildenId);
    if (!vorlage) return { ok: false, grund: 'Diese Gilde gibt es nicht.' };
    if (spielerLevel < vorlage.minLevel)
      return { ok: false, grund: `„${vorlage.name}“ nimmt erst ab Stufe ${vorlage.minLevel} auf (du: ${spielerLevel}).` };
    this.gilde = structuredClone(vorlage);
    this.gilde.mitglieder.push({ name: spielerName, rang: 'anwaerter', beigetretenTag: tag });
    this.meinRang = 'anwaerter';
    return { ok: true, gilde: this.gilde };
  }

  /** Eigene Gilde gründen: kostet Gold, Spieler wird Gildenmeister. */
  gruenden(name: string, motto: string, wappenFarbe: number,
           spielerName: string, spielerLevel: number, gold: number, tag: number): GildenErgebnis {
    if (this.gilde) return { ok: false, grund: `Du bist schon bei „${this.gilde.name}“ – erst austreten.` };
    const sauber = name.trim().replace(/\s+/g, ' ');
    if (sauber.length < GILDEN_GRUENDUNG.nameMin || sauber.length > GILDEN_GRUENDUNG.nameMax)
      return { ok: false, grund: `Der Gildenname braucht ${GILDEN_GRUENDUNG.nameMin}–${GILDEN_GRUENDUNG.nameMax} Zeichen.` };
    if (BEISPIELGILDEN.some((g) => g.name.toLowerCase() === sauber.toLowerCase()))
      return { ok: false, grund: 'Den Namen trägt schon eine Gilde.' };
    if (spielerLevel < GILDEN_GRUENDUNG.minLevel)
      return { ok: false, grund: `Zum Gründen brauchst du Stufe ${GILDEN_GRUENDUNG.minLevel} (du: ${spielerLevel}).` };
    if (gold < GILDEN_GRUENDUNG.gold)
      return { ok: false, grund: `Gründen kostet ${GILDEN_GRUENDUNG.gold} Gold (dir fehlen ${GILDEN_GRUENDUNG.gold - gold}).` };
    this.gilde = {
      id: 'eigen-' + sauber.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-'),
      name: sauber, motto: motto.trim().slice(0, 80) || 'Gemeinsam stärker.',
      wappenFarbe: wappenFarbe & 0xffffff, stufe: 1,
      heimat: 'Gildenhaus in Grauwacht', x: 34, z: -18, beispiel: false, minLevel: 1,
      mitglieder: [{ name: spielerName, rang: 'gildenmeister', beigetretenTag: tag }],
    };
    this.meinRang = 'gildenmeister';
    return { ok: true, gilde: this.gilde, goldDanach: gold - GILDEN_GRUENDUNG.gold };
  }

  verlassen(spielerName: string): GildenErgebnis {
    if (!this.gilde) return { ok: false, grund: 'Du bist in keiner Gilde.' };
    const alt = this.gilde;
    this.gilde = null; this.meinRang = null;
    void spielerName;
    return { ok: true, gilde: alt };
  }

  /** Anwärter -> Mitglied nach 1 Spieltag Mitgliedschaft (Koordinator ruft täglich). */
  rangPruefen(spielerName: string, tag: number): GildenRang | null {
    if (!this.gilde || this.meinRang !== 'anwaerter') return this.meinRang;
    const ich = this.gilde.mitglieder.find((m) => m.name === spielerName);
    if (ich && tag > ich.beigetretenTag) {
      ich.rang = 'mitglied'; this.meinRang = 'mitglied';
    }
    return this.meinRang;
  }

  faktoren(): BuffWirkung {
    return this.gilde ? gildenBuff(this.gilde.stufe) : { ...NEUTRAL };
  }

  /** Anzeige-Zeile für HUD/Dialog, z. B. „Händlergilde · Anwärter“. */
  anzeige(): string | null {
    return this.gilde && this.meinRang
      ? `${this.gilde.name} · ${RANG_LABELS[this.meinRang]}` : null;
  }

  serialisieren(): { gilde: Gilde | null; meinRang: GildenRang | null } {
    return { gilde: this.gilde, meinRang: this.meinRang };
  }
  static laden(daten: unknown): GildenStand {
    const s = new GildenStand();
    if (daten && typeof daten === 'object') {
      const d = daten as { gilde?: Gilde | null; meinRang?: GildenRang | null };
      if (d.gilde && typeof d.gilde.name === 'string' && Array.isArray(d.gilde.mitglieder)) {
        s.gilde = d.gilde;
        s.meinRang = d.meinRang ?? 'mitglied';
      }
    }
    return s;
  }
}

/** Alle Buff-Quellen (Gasthaus + Gilde) zu einer Wirkung kombinieren. */
export function buffsKombinieren(...quellen: BuffWirkung[]): BuffWirkung {
  const f = { ...NEUTRAL };
  for (const q of quellen) {
    f.xpFaktor *= q.xpFaktor; f.goldFaktor *= q.goldFaktor;
    f.schadenFaktor *= q.schadenFaktor; f.tempoFaktor *= q.tempoFaktor;
    f.maxHpBonus += q.maxHpBonus;
  }
  return f;
}
