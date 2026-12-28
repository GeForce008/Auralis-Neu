// Auralis Neu – Dynamische Welt-Ereignisse (v1.5.0, Strand A Welt/Grafik).
// Reine Logik: kein DOM, kein Three.js – in Node testbar (tools/test-strand-a.mjs).
//
// Was hier passiert: Die Welt ist nicht mehr jeden Tag gleich. Ein
// deterministischer Kalender (Seed + Spieltag) würfelt Ereignisse wie
// Markttag, Salzfest, Wolfsrudel-Wanderung oder Ascheregen. Jedes Ereignis
// beschreibt SICHTBARE Veränderungen als Daten (Requisiten aus dem
// Katalog, Zusatz-NPCs, Licht-/Wetter-Tönung, Buffs), die der Koordinator
// in main.ts nur noch spawnen/anzeigen muss – dieses Modul spawnt selbst
// nichts und kennt keine Szene.
//
// Ablauf je Ereignis: angekündigt (Vorlauf, Aushang/Toast klein links)
// -> aktiv (Requisiten/NPCs stehen in der Welt) -> abklingend (Requisiten
// werden abgebaut, Buff läuft aus) -> vorbei. Phasenwechsel meldet
// tick() als Liste, damit main.ts genau einmal spawnt/entfernt statt
// jeden Frame zu prüfen.
//
// Integration (Koordinator, main.ts):
//   import { WeltEreignisse } from './game/welt-ereignisse';
//   const ereignisse = new WeltEreignisse();
//   // pro Logik-Takt (1 s reicht):
//   for (const w of ereignisse.tick(spielTag, stunde)) {
//     if (w.phase === 'aktiv') spawnRequisiten(w.def);      // def.requisiten
//     if (w.phase === 'vorbei') entferneRequisiten(w.def);
//     hud.toast(w.def.meldung[w.phase]);                    // klein links
//   }
//   ereignisse.aktiveBuffs() -> Buff-Liste für Kampf/Loot anwenden.

export type EreignisPhase = 'angekuendigt' | 'aktiv' | 'abklingend' | 'vorbei';

export interface EreignisRequisit {
  /** Katalog-Typ (catalog.ts), z. B. 'wimpelkette', 'marktstand', 'lagerfeuer'. */
  typ: string;
  /** Offset zum Ereignis-Zentrum in Metern (lokal, ry dreht mit). */
  dx: number; dz: number; ry?: number; s?: number;
}

export interface EreignisNpc {
  /** Anzeigename inkl. Rolle, z. B. 'Gauklerin Mira' (figures.ts leitet Aussehen ab). */
  name: string;
  kind: 'haendler' | 'questgeber' | 'wache' | 'gegner' | 'tier';
  dx: number; dz: number; patrol: number; level?: number;
}

export interface EreignisBuff {
  id: string;
  label: string;
  /** Multiplikatoren (1 = neutral), Koordinator wendet sie an. */
  xpFaktor: number;
  goldFaktor: number;
  schadenFaktor: number;
}

export interface EreignisDef {
  id: string;
  name: string;
  /** Region-ID aus welt.json ('grauwacht' | 'hafen' | …) oder 'welt'. */
  region: string;
  /** Zentrum in Weltkoordinaten (nur welt-Map; Dungeons bleiben ereignisfrei). */
  x: number; z: number;
  /** Startstunde (0–24) und Dauer in Spielstunden. */
  startStunde: number; dauerStunden: number;
  /** Wie oft: alle N Spieltage, versetzt um `phaseTag` (deterministisch). */
  alleTage: number; phaseTag: number;
  /** Mindest-Spieltag, ab dem es auftreten darf (Einführung schonen). */
  abTag: number;
  beschreibung: string;
  meldung: Record<EreignisPhase, string>;
  requisiten: EreignisRequisit[];
  npcs: EreignisNpc[];
  buff?: EreignisBuff;
  /** Wetter-/Licht-Tönung während 'aktiv' (Koordinator: wetter/grading). */
  stimmung?: { wetter?: 'klar' | 'bewoelkt' | 'regen' | 'nebel'; nachtBoost?: number };
  /** Sichtbare Veränderung in einem Satz (für Aushang/Questlog). */
  sichtbar: string;
}

const ring = (typ: string, r: number, n: number, ry0 = 0): EreignisRequisit[] =>
  Array.from({ length: n }, (_, i) => {
    const a = ry0 + (i / n) * Math.PI * 2;
    return { typ, dx: Math.sin(a) * r, dz: Math.cos(a) * r, ry: a + Math.PI };
  });

export const EREIGNISSE: EreignisDef[] = [
  {
    id: 'markttag-grauwacht', name: 'Markttag in Grauwacht', region: 'grauwacht',
    x: 0, z: 0, startStunde: 8, dauerStunden: 10, alleTage: 3, phaseTag: 1, abTag: 1,
    beschreibung: 'Zusatzstände rund um den Marktbrunnen, Händler aus den Dörfern, Preise purzeln.',
    sichtbar: 'Sechs Zusatzstände + Wimpelketten um den Brunnen, fremde Händler auf dem Platz.',
    meldung: {
      angekuendigt: '📜 Morgen ist Markttag in Grauwacht – Stände werden aufgebaut.',
      aktiv: '🎪 Markttag! Zusatzstände rund um den Marktbrunnen.',
      abklingend: '🎪 Der Markttag klingt aus, die Stände werden abgebaut.',
      vorbei: 'Der Marktplatz ist wieder der alte.',
    },
    requisiten: [
      ...ring('marktstand', 16, 6, 0.26), ...ring('wimpelkette', 11, 4),
      { typ: 'fass', dx: 13, dz: 9 }, { typ: 'kiste', dx: -13, dz: 9 },
      { typ: 'karren', dx: 19, dz: -4, ry: 0.7 },
    ],
    npcs: [
      { name: 'Händlerin Gesine', kind: 'haendler', dx: 15, dz: 4, patrol: 5 },
      { name: 'Händler Piet', kind: 'haendler', dx: -15, dz: -4, patrol: 5 },
      { name: 'Gauklerin Mira', kind: 'haendler', dx: 6, dz: -14, patrol: 9 },
      { name: 'Bürgerin Tale', kind: 'haendler', dx: -7, dz: 14, patrol: 11 },
    ],
    buff: { id: 'markttag', label: 'Markttag: +25 % Gold von Händlern', xpFaktor: 1, goldFaktor: 1.25, schadenFaktor: 1 },
  },
  {
    id: 'salzfest', name: 'Salzfest in der Salzbucht', region: 'hafen',
    x: -52, z: -565, startStunde: 16, dauerStunden: 8, alleTage: 7, phaseTag: 3, abTag: 2,
    beschreibung: 'Die Fischer feiern die Salzernte: Feuer am Kai, Musik, gebratener Fisch für alle.',
    sichtbar: 'Lagerfeuer + Fackeln am Kai, Wimpelketten, Fischer und Matrosen feiern bis Mitternacht.',
    meldung: {
      angekuendigt: '📜 In der Salzbucht wird das Salzfest vorbereitet.',
      aktiv: '🔥 Salzfest am Kai! Feuer, Fisch und Musik bis Mitternacht.',
      abklingend: '🔥 Das Salzfest geht zu Ende, die Feuer glühen aus.',
      vorbei: 'Am Kai ist es wieder still.',
    },
    requisiten: [
      { typ: 'lagerfeuer', dx: 0, dz: 0 }, { typ: 'lagerfeuer', dx: -9, dz: 7 },
      ...ring('fackelstaender', 12, 6), ...ring('wimpelkette', 8, 3, 0.5),
      { typ: 'bank', dx: 4, dz: -5, ry: 0.4 }, { typ: 'bank', dx: -5, dz: -6, ry: -0.3 },
      { typ: 'fass', dx: 7, dz: 5 }, { typ: 'fass', dx: 8, dz: 4 },
    ],
    npcs: [
      { name: 'Fischer Antje', kind: 'haendler', dx: 3, dz: 3, patrol: 6 },
      { name: 'Matrose Joris', kind: 'haendler', dx: -4, dz: 5, patrol: 7 },
      { name: 'Musikantin Fenja', kind: 'questgeber', dx: 1, dz: -4, patrol: 3 },
    ],
    buff: { id: 'salzfest', label: 'Salzfest: +15 % Erfahrung', xpFaktor: 1.15, goldFaktor: 1, schadenFaktor: 1 },
    stimmung: { nachtBoost: 0.25 },
  },
  {
    id: 'wolfsrudel', name: 'Wolfsrudel auf Wanderschaft', region: 'wald',
    x: 60, z: 470, startStunde: 19, dauerStunden: 9, alleTage: 4, phaseTag: 2, abTag: 2,
    beschreibung: 'Ein großes Rudel zieht durch den Eichenwald. Wer nachts unterwegs ist, sollte wachsam sein – und kann seltene Pelze erbeuten.',
    sichtbar: 'Acht Wölfe mit Leitwolf ziehen als Rudel durch den Wald statt einzeln zu streifen.',
    meldung: {
      angekuendigt: '📜 Förster Hagen warnt: Ein Wolfsrudel zieht Richtung Eichenwald.',
      aktiv: '🐺 Ein Wolfsrudel streift durch den Eichenwald!',
      abklingend: '🐺 Das Rudel zieht weiter, der Wald wird ruhiger.',
      vorbei: 'Keine Spur mehr vom Rudel.',
    },
    requisiten: [{ typ: 'baumstumpf', dx: 0, dz: 0 }, { typ: 'knochen-haufen', dx: 3, dz: 2 }],
    npcs: [
      { name: 'Leitwolf', kind: 'gegner', dx: 0, dz: 0, patrol: 34, level: 7 },
      ...Array.from({ length: 7 }, (_, i) => ({
        name: 'Eichenwolf', kind: 'gegner' as const,
        dx: Math.sin(i * 0.9) * 7, dz: Math.cos(i * 0.9) * 7, patrol: 30, level: 4,
      })),
    ],
    buff: { id: 'wolfsrudel', label: 'Rudeljagd: +30 % Erfahrung im Wald', xpFaktor: 1.3, goldFaktor: 1, schadenFaktor: 1 },
    stimmung: { wetter: 'nebel' },
  },
  {
    id: 'karawane', name: 'Händlerkarawane in Goldmarkt', region: 'handelsstadt',
    x: 520, z: -38, startStunde: 9, dauerStunden: 11, alleTage: 5, phaseTag: 0, abTag: 3,
    beschreibung: 'Eine Karawane aus dem Süden macht in Goldmarkt halt: seltene Ware, aber auch Taschendiebe.',
    sichtbar: 'Karren und Zelte vor dem Auktionshaus, fremde Händler, Wachen patrouillieren doppelt.',
    meldung: {
      angekuendigt: '📜 Eine Händlerkarawane ist auf dem Weg nach Goldmarkt.',
      aktiv: '🐫 Die Karawane ist da – seltene Ware vor dem Auktionshaus!',
      abklingend: '🐫 Die Karawane packt zusammen.',
      vorbei: 'Die Karawane ist weitergezogen.',
    },
    requisiten: [
      { typ: 'karren', dx: -8, dz: 6, ry: 0.4 }, { typ: 'karren', dx: 9, dz: 8, ry: -0.5 },
      { typ: 'zelt', dx: -13, dz: -4, ry: 0.9 }, { typ: 'zelt', dx: 14, dz: -5, ry: -0.8 },
      { typ: 'lagerfeuer', dx: 0, dz: 10 }, ...ring('kiste', 6, 4, 0.4),
    ],
    npcs: [
      { name: 'Karawanenhändlerin Saba', kind: 'haendler', dx: -6, dz: 4, patrol: 4 },
      { name: 'Karawanenhändler Omid', kind: 'haendler', dx: 7, dz: 6, patrol: 4 },
      { name: 'Wache Rieke', kind: 'wache', dx: 0, dz: -8, patrol: 14 },
      { name: 'Wache Tammo', kind: 'wache', dx: 12, dz: 0, patrol: 14 },
    ],
    buff: { id: 'karawane', label: 'Karawane: +20 % Gold', xpFaktor: 1, goldFaktor: 1.2, schadenFaktor: 1 },
  },
  {
    id: 'ascheregen', name: 'Ascheregen über den Ruinen', region: 'welt',
    x: 285, z: -185, startStunde: 13, dauerStunden: 6, alleTage: 6, phaseTag: 4, abTag: 4,
    beschreibung: 'Wind trägt Asche vom Aschenreich herüber. Die Ruinen glühen, Ascheblumen blühen auf.',
    sichtbar: 'Grauer Himmel, Aschehaufen wachsen, Ascheblumen (sammelbar) erscheinen an den Ruinen.',
    meldung: {
      angekuendigt: '📜 Der Wind dreht – Asche zieht von den Ruinen herüber.',
      aktiv: '🌋 Ascheregen über den Ruinen! Ascheblumen blühen auf.',
      abklingend: '🌋 Der Ascheregen lässt nach.',
      vorbei: 'Die Luft ist wieder klar.',
    },
    requisiten: [
      ...ring('asche-haufen', 14, 5, 0.3), { typ: 'feuer-schale', dx: 0, dz: 0 },
      { typ: 'blumenbeet', dx: 6, dz: -6 }, { typ: 'blumenbeet', dx: -7, dz: 5 },
    ],
    npcs: [
      { name: 'Aschenkultist', kind: 'gegner', dx: 4, dz: 4, patrol: 16, level: 8 },
      { name: 'Aschenkultist', kind: 'gegner', dx: -5, dz: -3, patrol: 16, level: 8 },
    ],
    stimmung: { wetter: 'bewoelkt', nachtBoost: 0.15 },
  },
  {
    id: 'erntefest', name: 'Erntefest in Fichtenhain', region: 'holzfaellerdorf',
    x: -430, z: 561, startStunde: 15, dauerStunden: 9, alleTage: 7, phaseTag: 5, abTag: 2,
    beschreibung: 'Holzfäller und Bauern feiern die Ernte mit Heuballen-Wettrollen und Apfelwein.',
    sichtbar: 'Heuballen, Bänke und Stände im Dorfzentrum, alle sind draußen.',
    meldung: {
      angekuendigt: '📜 In Fichtenhain wird das Erntefest vorbereitet.',
      aktiv: '🌾 Erntefest in Fichtenhain!',
      abklingend: '🌾 Das Erntefest klingt aus.',
      vorbei: 'In Fichtenhain kehrt Alltag ein.',
    },
    requisiten: [
      ...ring('heuballen', 10, 5), { typ: 'marktstand', dx: 8, dz: -6, ry: -0.6 },
      { typ: 'marktstand', dx: -9, dz: -5, ry: 0.6 }, ...ring('wimpelkette', 7, 3),
      { typ: 'bank', dx: 0, dz: 8 }, { typ: 'fass', dx: 5, dz: 7 },
    ],
    npcs: [
      { name: 'Bäuerin Wilma', kind: 'haendler', dx: 6, dz: -4, patrol: 5 },
      { name: 'Holzfäller Bruno', kind: 'haendler', dx: -6, dz: 3, patrol: 8 },
      { name: 'Musikant Emil', kind: 'questgeber', dx: 0, dz: 5, patrol: 3 },
    ],
    buff: { id: 'erntefest', label: 'Erntefest: +10 % Erfahrung, +10 % Gold', xpFaktor: 1.1, goldFaktor: 1.1, schadenFaktor: 1 },
  },
  {
    id: 'sternschnuppen', name: 'Sternschnuppennacht', region: 'welt',
    x: 0, z: 300, startStunde: 22, dauerStunden: 5, alleTage: 5, phaseTag: 3, abTag: 1,
    beschreibung: 'Klarer Himmel, Sternschnuppen über der ganzen Welt. Wer draußen ist, sammelt Glück.',
    sichtbar: 'Außergewöhnlich klarer Nachthimmel, Laternen wirken heller, Leute stehen draußen und schauen hoch.',
    meldung: {
      angekuendigt: '📜 Heute Nacht soll es Sternschnuppen geben.',
      aktiv: '✨ Sternschnuppennacht! Wünsch dir was.',
      abklingend: '✨ Die letzten Sternschnuppen verglühen.',
      vorbei: 'Der Himmel ist wieder gewöhnlich schön.',
    },
    requisiten: [{ typ: 'bank', dx: 0, dz: 0 }, { typ: 'lagerfeuer', dx: 4, dz: 3 }],
    npcs: [
      { name: 'Bürgerin Alma', kind: 'haendler', dx: 2, dz: 2, patrol: 4 },
      { name: 'Bürger Hugo', kind: 'haendler', dx: -3, dz: 1, patrol: 4 },
    ],
    buff: { id: 'sternschnuppen', label: 'Sternenglück: +20 % Erfahrung nachts', xpFaktor: 1.2, goldFaktor: 1, schadenFaktor: 1 },
    stimmung: { wetter: 'klar' },
  },
  {
    id: 'banditen-strasse', name: 'Banditen an der Salzstraße', region: 'welt',
    x: 20, z: -300, startStunde: 10, dauerStunden: 12, alleTage: 4, phaseTag: 0, abTag: 3,
    beschreibung: 'Banditen haben ein Lager an der Salzstraße aufgeschlagen und überfallen Reisende. Die Wache zahlt für jeden, der sie vertreibt.',
    sichtbar: 'Zeltlager mit Feuer direkt an der Straße, Wegelagerer lauern Reisenden auf.',
    meldung: {
      angekuendigt: '📜 Reisende berichten von Banditen an der Salzstraße.',
      aktiv: '⚔️ Banditenlager an der Salzstraße – Vorsicht, Reisender!',
      abklingend: '⚔️ Die Banditen ziehen sich zurück.',
      vorbei: 'Die Salzstraße ist wieder sicher.',
    },
    requisiten: [
      { typ: 'zelt', dx: -6, dz: 0, ry: 1.2 }, { typ: 'zelt', dx: 7, dz: -4, ry: -1.0 },
      { typ: 'lagerfeuer', dx: 0, dz: 0 }, { typ: 'karren', dx: 3, dz: 7, ry: 2.4 },
      ...ring('kiste', 5, 3, 0.8),
    ],
    npcs: [
      { name: 'Bandit', kind: 'gegner', dx: 2, dz: 2, patrol: 18, level: 6 },
      { name: 'Bandit', kind: 'gegner', dx: -4, dz: -2, patrol: 18, level: 6 },
      { name: 'Räuber', kind: 'gegner', dx: 6, dz: -5, patrol: 20, level: 7 },
      { name: 'Räuber', kind: 'gegner', dx: -7, dz: 4, patrol: 20, level: 7 },
    ],
    buff: { id: 'banditen', label: 'Kopfgeld: +40 % Gold von Banditen', xpFaktor: 1, goldFaktor: 1.4, schadenFaktor: 1 },
  },
];

/** Deterministischer Hash (Seed+Tag+ID) – gleicher Kalender auf jedem Gerät. */
export function ereignisHash(seed: number, tag: number, id: string): number {
  let h = (seed * 2654435761 + tag * 40503) | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967295;
}

export interface EreignisWechsel {
  def: EreignisDef;
  phase: EreignisPhase;
  /** Spieltag, an dem das Ereignis gestartet ist (Instanz-Schlüssel). */
  startTag: number;
}

interface Laufend { def: EreignisDef; startTag: number; phase: EreignisPhase }

/**
 * Ereignis-Kalender + Phasenmaschine. Zeit = Spieltag (1-basiert) +
 * Stunde (0–24, darf über Mitternacht laufen: Dauer zählt ab Start).
 * Ankündigung: 6 Spielstunden vor Start. Abklingend: letzte Stunde.
 */
export class WeltEreignisse {
  private laufend = new Map<string, Laufend>();
  constructor(private seed = 20261228, private defs: EreignisDef[] = EREIGNISSE) {}

  /** Findet das Ereignis heute? Deterministisch je Seed/Tag/Def. */
  findetStatt(def: EreignisDef, tag: number): boolean {
    if (tag < def.abTag) return false;
    if ((tag + def.phaseTag) % def.alleTage !== 0) return false;
    // Nicht jedes Mal: 80 % der fälligen Tage (Kalender bleibt unberechenbar,
    // aber auf allen Geräten gleich – wichtig fürs Zusammenspiel).
    return ereignisHash(this.seed, tag, def.id) < 0.8;
  }

  /** Phase einer Instanz zu (tag, stunde); null = (noch) nichts. */
  phaseVon(def: EreignisDef, startTag: number, tag: number, stunde: number): EreignisPhase | null {
    const jetzt = tag * 24 + stunde;
    const start = startTag * 24 + def.startStunde;
    const ende = start + def.dauerStunden;
    if (jetzt < start - 6) return null;
    if (jetzt < start) return 'angekuendigt';
    if (jetzt < ende - 1) return 'aktiv';
    if (jetzt < ende) return 'abklingend';
    return 'vorbei';
  }

  /**
   * Zeit fortschreiben; liefert nur echte Phasenwechsel (einmalig).
   * Beim ersten Aufruf mitten in einem Ereignis kommt 'aktiv' sofort,
   * damit Requisiten nach dem Laden stehen (kein Warten auf den Start).
   */
  tick(tag: number, stunde: number): EreignisWechsel[] {
    const wechsel: EreignisWechsel[] = [];
    // Instanzen von gestern/heute/morgen prüfen (Ankündigung + Überhang).
    for (const def of this.defs) {
      for (const startTag of [tag - 1, tag, tag + 1]) {
        if (!this.findetStatt(def, startTag)) continue;
        const schluessel = `${def.id}@${startTag}`;
        const phase = this.phaseVon(def, startTag, tag, stunde);
        const bisher = this.laufend.get(schluessel);
        if (!phase) continue;
        if (!bisher) {
          if (phase === 'vorbei') continue; // verpasst, nicht nachmelden
          this.laufend.set(schluessel, { def, startTag, phase });
          wechsel.push({ def, phase, startTag });
        } else if (bisher.phase !== phase) {
          bisher.phase = phase;
          wechsel.push({ def, phase, startTag });
          if (phase === 'vorbei') this.laufend.delete(schluessel);
        }
      }
    }
    return wechsel;
  }

  /** Aktuell sichtbare Ereignisse (aktiv oder abklingend). */
  sichtbare(): { def: EreignisDef; startTag: number; phase: EreignisPhase }[] {
    return [...this.laufend.values()]
      .filter((l) => l.phase === 'aktiv' || l.phase === 'abklingend')
      .map((l) => ({ def: l.def, startTag: l.startTag, phase: l.phase }));
  }

  /** Buffs aller aktiven Ereignisse (multiplikativ kombiniert vom Koordinator). */
  aktiveBuffs(): EreignisBuff[] {
    return [...this.laufend.values()]
      .filter((l) => l.phase === 'aktiv' && l.def.buff)
      .map((l) => l.def.buff!);
  }

  /** Kombinierte Faktoren aller aktiven Buffs (1 = neutral). */
  faktoren(): { xp: number; gold: number; schaden: number } {
    const f = { xp: 1, gold: 1, schaden: 1 };
    for (const b of this.aktiveBuffs()) {
      f.xp *= b.xpFaktor; f.gold *= b.goldFaktor; f.schaden *= b.schadenFaktor;
    }
    return f;
  }

  /** Nächste Ankündigungen für den Aushang (bis `tage` Tage voraus). */
  vorschau(tag: number, tage = 7): { def: EreignisDef; startTag: number }[] {
    const liste: { def: EreignisDef; startTag: number }[] = [];
    for (let t = tag; t < tag + tage; t++)
      for (const def of this.defs)
        if (this.findetStatt(def, t)) liste.push({ def, startTag: t });
    return liste.sort((a, b) => a.startTag - b.startTag);
  }
}
