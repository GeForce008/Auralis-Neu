// Auralis Neu v1.0.0 – Quest-System (Strang D, reine Logik, kein Rendering).
//
// Dieses Modul kennt weder Three.js noch HUD noch Maps. main.ts meldet nur
// Ereignisse (onKill/onSammeln/onOrt/onSprechen), zeigt die zurückgegebenen
// QuestEreignisse als kleine Meldungen links (hud.toast) und den Leitfaden
// im Questtracker (hud.setQuest). Belohnungen zahlt main.ts aus – die Engine
// liefert sie im Ereignis 'abgeschlossen' mit, sie fasst kein Gold/XP an.
//
// Quest-Ablauf:
//   gesperrt ──(Voraussetzung erfüllt)──► verfuegbar
//   verfuegbar ──(mit Geber sprechen / annehmen())──► aktiv
//   aktiv: Schritte der Reihe nach; letzter Schritt sprich=Geber schließt
//          direkt ab, sonst 'abgabebereit' und Abgabe beim Geber.
//   aktiv ──► abgeschlossen (schaltet Folge-Quests/Kapitel frei)

export type QuestArt = 'haupt' | 'neben';
export type SchrittTyp = 'sprich' | 'toete' | 'sammle' | 'gehe' | 'boss';
export type QuestStatus = 'gesperrt' | 'verfuegbar' | 'aktiv' | 'abgeschlossen';
export type Seltenheit = 'gewoehnlich' | 'ungewoehnlich' | 'selten' | 'episch' | 'legendaer';

/** Ziel für HUD-Kompass/Karte. Auflösung durch main.ts, in dieser Reihenfolge:
 *  1. `npc` → Live-Position des NPCs mit diesem Namen (Korbin fährt umher!),
 *  2. `x`/`z` → feste Koordinaten in der Oberwelt (mapId 'welt'),
 *  3. `region` → Regionsmitte aus map.regions bzw. Dungeon-Portal.
 *  So bleiben Marker auch richtig, wenn Strang C neue Regionen anders legt. */
export interface QuestMarker {
  /** Regions-ID, z. B. 'grauwacht' | 'wald' | 'hafen' | 'keller' | 'vulkan'. */
  region: string;
  /** Map-ID, falls Dungeon-Instanz (z. B. 'keller'); Standard 'welt'. */
  mapId?: string;
  /** NPC-Name exakt wie in der Map (für sprich-Schritte). */
  npc?: string;
  x?: number;
  z?: number;
  /** Anzeigename des Ziels, z. B. 'Marktplatz von Grauwacht'. */
  label: string;
}

export interface QuestSchritt {
  typ: SchrittTyp;
  /** sprich: NPC-Name · toete/boss: Gegner-Art (Teilstring, s. passtGegner)
   *  sammle: Item-ID · gehe: Regions-ID. */
  ziel: string;
  /** Standard 1. Bei boss immer 1. */
  anzahl?: number;
  /** Anweisung für Questtracker/Leitfaden, deutsch, ohne Fortschrittszähler
   *  (den hängt die Engine bei anzahl > 1 als „(2/5)“ an). */
  text: string;
  marker: QuestMarker;
}

export interface BelohnungItem {
  /** Item-ID als String (Katalog Strang A), z. B. 'trank', 'stahlschwert'. */
  id: string;
  anzahl: number;
  /** Wunsch-Seltenheit für den Katalog; die Engine wertet sie nicht aus. */
  seltenheit?: Seltenheit;
}

export interface QuestBelohnung {
  gold: number;
  xp: number;
  items: BelohnungItem[];
}

export interface DialogZeile { sprecher: string; text: string; stimmung?: string }
export interface EntscheidungsOption {
  id: string; label: string; folge: string;
  ansehen?: Record<string, number>; gold?: number; xp?: number;
}
export interface EntscheidungDef {
  id: string; frage: string; zeitpunkt: 'annahme' | 'abgabe';
  optionen: EntscheidungsOption[];
}
export interface LoreDef {
  id: string; titel: string; art: 'buch' | 'brief' | 'gebiet' | 'person';
  text: string; region?: string;
}
export interface QuestDef {
  /** Stabile ID, nie wiederverwenden, z. B. 'haupt_01_ratten_im_keller'. */
  id: string;
  titel: string;
  /** Hauptstory-Kapitel 1..n; Nebenquests: Kapitel, ab dem sie auftauchen. */
  kapitel: number;
  art: QuestArt;
  /** NPC-Name des Gebers exakt wie in der Map, z. B. 'Bürgermeisterin Elna'. */
  geber: string;
  /** Heimat-Region des Gebers (Regions-ID). */
  region: string;
  /** Kurzbeschreibung fürs Questlog. */
  beschreibung: string;
  schritte: QuestSchritt[];
  belohnung: QuestBelohnung;
  /** Quest-IDs, die abgeschlossen sein müssen (Kapitel-Freischaltung). */
  voraussetzung?: string[];
  /** Mindestlevel; wirkt nur, wenn main.ts das Level meldet (setLevel). */
  minLevel?: number;
  /** Dialog beim Annehmen (beim Geber). */
  dialogAnnahme: string;
  /** Dialog beim Geber, solange die Quest läuft. Platzhalter {fortschritt}. */
  dialogFortschritt?: string;
  /** Dialog beim Abgeben/Abschließen beim Geber. */
  dialogAbgabe: string;
  /** Dialog beim Geber nach Abschluss. */
  dialogNachher?: string;
  /** v1.5.0 Story-Tiefe: Cutscene-artige Mehrsprecher-Szenen. */
  szeneAnnahme?: DialogZeile[];
  szeneAbgabe?: DialogZeile[];
  entscheidung?: EntscheidungDef;
  /** Lore-ID, die bei Abschluss in den Codex kommt. */
  lore?: string;
  /** Sichtbare Weltveränderung nach Abschluss. */
  weltFolge?: string;
  /** Wendung/Geheimnis fürs Questlog (erst nach Abschluss sichtbar). */
  wendung?: string;
}

export type QuestEreignisArt =
  | 'angenommen' | 'fortschritt' | 'schritt-fertig'
  | 'abgabebereit' | 'abgeschlossen' | 'freigeschaltet';

export interface QuestEreignis {
  art: QuestEreignisArt;
  questId: string;
  titel: string;
  /** Fertiger deutscher Meldungstext für hud.toast (klein links). */
  text: string;
  /** Nur bei 'abgeschlossen': von main.ts auszuzahlen. */
  belohnung?: QuestBelohnung;
}

/** Ergebnis von onSprechen(): Dialogtext für hud.showDialog + Ereignisse. */
export interface SprechErgebnis {
  dialog: string | null;
  questId: string | null;
  ereignisse: QuestEreignis[];
  szene?: DialogZeile[];
  entscheidung?: EntscheidungDef;
  phase?: 'annahme' | 'abgabe' | 'fortschritt' | 'nachher';
}

/** Der Leitfaden: immer die nächste Hauptstory-Quest als Führung. */
export interface Leitfaden {
  questId: string | null;
  kapitel: number;
  titel: string;
  /** Aktuelle Anweisung inkl. Fortschritt, z. B. „Besiege … (2/3)“. */
  anweisung: string;
  marker: QuestMarker | null;
  status: QuestStatus | 'fertig';
  /** true, wenn die ganze Hauptstory abgeschlossen ist. */
  fertig: boolean;
}

export interface QuestlogEintrag {
  questId: string;
  titel: string;
  text: string;
  status: 'aktiv' | 'offen' | 'erledigt';
  art: QuestArt;
  kapitel: number;
  entscheidungText?: string;
  wendung?: string;
}
export interface CodexEintrag { id: string; titel: string; text: string; art: string }

export interface KapitelStatus {
  kapitel: number;
  titel: string;
  hauptGesamt: number;
  hauptAbgeschlossen: number;
  /** Mindestens eine Hauptquest des Kapitels ist erreichbar/erledigt. */
  freigeschaltet: boolean;
  abgeschlossen: boolean;
}

interface AktivStand {
  /** Index des aktuellen Schritts. */
  schritt: number;
  /** Fortschritt im aktuellen Schritt (Kills/Sammelstücke). */
  fortschritt: number;
  /** Alle Schritte fertig, Abgabe beim Geber steht noch aus. */
  abgabebereit: boolean;
}

/** Speicherform v2 (Charakterstand). Alte Form {state,kills} wird migriert. */
export interface QuestSpeicherstand {
  version: 2;
  aktiv: Record<string, AktivStand>;
  abgeschlossen: string[];
  entscheidungen?: Record<string, string>;
  lore?: string[];
  ansehen?: Record<string, number>;
  besuchteRegionen?: string[];
}

/** Alte Einzel-Quest aus main.ts v0.9.x („Ratten im Keller“). */
export interface AlteRattenQuest {
  state: 'sprich' | 'ratten' | 'abgabe' | 'fertig';
  kills: number;
}

const norm = (s: string): string => s.trim().toLowerCase();

/** Gegner-Abgleich: Ziel ist Teilstring der Gegner-Art oder umgekehrt.
 *  'ratte' trifft 'Kellerratte', 'wolf' trifft 'Eichenwolf' und 'Leitwolf',
 *  'leitwolf' trifft nur den Leitwolf. Groß-/Kleinschreibung egal. */
export function passtGegner(ziel: string, art: string): boolean {
  const z = norm(ziel), a = norm(art);
  return z.length > 0 && (a.includes(z) || z.includes(a));
}

/** Definitions-Check für Tests/Log: liefert Fehlertexte, wirft nie. */
export function pruefeQuestDefs(defs: QuestDef[]): string[] {
  const fehler: string[] = [];
  const ids = new Set<string>();
  for (const d of defs) {
    if (ids.has(d.id)) fehler.push(`Doppelte Quest-ID: ${d.id}`);
    ids.add(d.id);
    if (!d.schritte.length) fehler.push(`${d.id}: keine Schritte`);
    if (!d.geber) fehler.push(`${d.id}: kein Geber`);
    if (d.belohnung.gold < 0 || d.belohnung.xp < 0) fehler.push(`${d.id}: negative Belohnung`);
    d.schritte.forEach((s, i) => {
      if (!s.ziel) fehler.push(`${d.id} Schritt ${i + 1}: kein Ziel`);
      if ((s.anzahl ?? 1) < 1) fehler.push(`${d.id} Schritt ${i + 1}: anzahl < 1`);
      if (s.typ === 'boss' && (s.anzahl ?? 1) !== 1) fehler.push(`${d.id} Schritt ${i + 1}: boss mit anzahl != 1`);
      if (!s.marker?.region || !s.marker?.label) fehler.push(`${d.id} Schritt ${i + 1}: Marker ohne Region/Label`);
    });
    for (const v of d.voraussetzung ?? []) {
      if (v === d.id) fehler.push(`${d.id}: Voraussetzung ist sie selbst`);
    }
    for (const [name, szene] of [['szeneAnnahme', d.szeneAnnahme], ['szeneAbgabe', d.szeneAbgabe]] as const) {
      if (szene && (szene.length < 2 || szene.some((z) => !z.sprecher || !z.text))) {
        fehler.push(`${d.id}: ${name} braucht >=2 Zeilen mit Sprecher/Text`);
      }
    }
    if (d.entscheidung) {
      const oids = new Set(d.entscheidung.optionen.map((o) => o.id));
      if (!d.entscheidung.id || d.entscheidung.optionen.length < 2 || oids.size !== d.entscheidung.optionen.length) {
        fehler.push(`${d.id}: Entscheidung braucht ID und >=2 eindeutige Optionen`);
      }
      if (d.entscheidung.optionen.some((o) => !o.label || !o.folge)) fehler.push(`${d.id}: Entscheidungsoption ohne Label/Folge`);
    }
  }
  for (const d of defs) {
    for (const v of d.voraussetzung ?? []) {
      if (!ids.has(v)) fehler.push(`${d.id}: unbekannte Voraussetzung ${v}`);
    }
  }
  return fehler;
}

export class QuestSystem {
  private readonly defs: QuestDef[];
  private readonly nachId = new Map<string, QuestDef>();
  private aktiv = new Map<string, AktivStand>();
  private abgeschlossenSet = new Set<string>();
  private entscheidungen = new Map<string, string>();
  private loreSet = new Set<string>();
  private ansehenMap = new Map<string, number>();
  private besuchteRegionen = new Set<string>();
  private readonly loreDefs: LoreDef[];
  /** null = Level-Gate aus (main.ts meldet das Level noch nicht). */
  private level: number | null = null;

  constructor(defs: QuestDef[], loreDefs: LoreDef[] = []) {
    this.defs = [...defs];
    this.loreDefs = [...loreDefs];
    for (const d of defs) this.nachId.set(d.id, d);
  }
  entscheidungVon(id: string): string | undefined { return this.entscheidungen.get(id); }
  ansehenVon(name: string): number { return this.ansehenMap.get(name) ?? 0; }
  istAbgeschlossen(id: string): boolean { return this.abgeschlossenSet.has(id); }
  loreFreigeschaltet(id: string): boolean { return this.loreSet.has(id); }
  codex(): CodexEintrag[] {
    return this.loreDefs.filter((l) => this.loreSet.has(l.id))
      .map((l) => ({ id: l.id, titel: l.titel, text: l.text, art: l.art }));
  }
  entscheidungenListe(): { questId: string; frage: string; wahl: string; folge: string }[] {
    const out = [];
    for (const d of this.defs) {
      if (!d.entscheidung) continue;
      const wahl = this.entscheidungen.get(d.entscheidung.id);
      const opt = d.entscheidung.optionen.find((o) => o.id === wahl);
      if (opt) out.push({ questId: d.id, frage: d.entscheidung.frage, wahl: opt.label, folge: opt.folge });
    }
    return out;
  }
  entscheidungTreffen(questId: string, optionId: string): QuestEreignis[] {
    const d = this.nachId.get(questId);
    if (!d?.entscheidung || this.entscheidungen.has(d.entscheidung.id)) return [];
    const opt = d.entscheidung.optionen.find((o) => o.id === optionId);
    if (!opt) return [];
    this.entscheidungen.set(d.entscheidung.id, opt.id);
    for (const [name, wert] of Object.entries(opt.ansehen ?? {})) {
      this.ansehenMap.set(name, (this.ansehenMap.get(name) ?? 0) + wert);
    }
    return [{
      art: 'fortschritt', questId: d.id, titel: d.titel,
      text: `⚖ Entscheidung: ${opt.label} – ${opt.folge}`,
      belohnung: { gold: opt.gold ?? 0, xp: opt.xp ?? 0, items: [] },
    }];
  }
  private loreGeben(id: string | undefined, questId: string, titel: string): QuestEreignis[] {
    if (!id || this.loreSet.has(id)) return [];
    const lore = this.loreDefs.find((l) => l.id === id);
    if (!lore) return [];
    this.loreSet.add(id);
    return [{ art: 'fortschritt', questId, titel, text: `📖 Codex: ${lore.titel} (J)` }];
  }

  /** Spielerlevel melden (aktiviert minLevel-Gates). Bei Levelaufstieg rufen. */
  setLevel(level: number): void {
    this.level = Math.max(1, Math.floor(level));
  }

  def(id: string): QuestDef | undefined {
    return this.nachId.get(id);
  }

  alleDefs(): QuestDef[] {
    return [...this.defs];
  }

  status(id: string): QuestStatus {
    if (this.abgeschlossenSet.has(id)) return 'abgeschlossen';
    if (this.aktiv.has(id)) return 'aktiv';
    const d = this.nachId.get(id);
    if (!d) return 'gesperrt';
    const vorausOk = (d.voraussetzung ?? []).every((v) => this.abgeschlossenSet.has(v));
    const levelOk = this.level === null || d.minLevel === undefined || this.level >= d.minLevel;
    return vorausOk && levelOk ? 'verfuegbar' : 'gesperrt';
  }

  istAbgabebereit(id: string): boolean {
    return this.aktiv.get(id)?.abgabebereit ?? false;
  }

  aktuellerSchritt(id: string): QuestSchritt | null {
    const stand = this.aktiv.get(id);
    const d = this.nachId.get(id);
    if (!stand || !d || stand.abgabebereit) return null;
    return d.schritte[stand.schritt] ?? null;
  }

  /** Fortschritt im aktuellen Schritt, z. B. {stand:2, ziel:3}. */
  fortschritt(id: string): { stand: number; ziel: number } | null {
    const stand = this.aktiv.get(id);
    const schritt = this.aktuellerSchritt(id);
    if (!stand || !schritt) return null;
    return { stand: stand.fortschritt, ziel: schritt.anzahl ?? 1 };
  }

  verfuegbareQuests(): QuestDef[] {
    return this.defs.filter((d) => this.status(d.id) === 'verfuegbar');
  }

  aktiveQuests(): QuestDef[] {
    return this.defs.filter((d) => this.status(d.id) === 'aktiv');
  }

  abgeschlosseneQuests(): QuestDef[] {
    return this.defs.filter((d) => this.status(d.id) === 'abgeschlossen');
  }

  /** Verfügbare Quests eines Gebers (für „!“-Marker über NPCs). */
  verfuegbarBei(geberName: string): QuestDef[] {
    return this.verfuegbareQuests().filter((d) => norm(d.geber) === norm(geberName));
  }

  /** Hat dieser NPC gerade etwas Quest-Relevantes? (Marker ! / ? im HUD) */
  npcMarkierung(name: string): 'verfuegbar' | 'abgabe' | 'aktiv' | null {
    const n = norm(name);
    for (const d of this.defs) {
      if (norm(d.geber) !== n) continue;
      const st = this.status(d.id);
      if (st === 'aktiv' && this.istAbgabebereit(d.id)) return 'abgabe';
      if (st === 'verfuegbar') return 'verfuegbar';
    }
    for (const d of this.aktiveQuests()) {
      const s = this.aktuellerSchritt(d.id);
      if (s?.typ === 'sprich' && norm(s.ziel) === n) return 'abgabe';
      if (norm(d.geber) === n) return 'aktiv';
    }
    return null;
  }

  /** Quest direkt annehmen (ohne Dialog). Normalweg ist onSprechen(geber). */
  annehmen(id: string): QuestEreignis[] {
    const d = this.nachId.get(id);
    if (!d || this.status(id) !== 'verfuegbar') return [];
    this.aktiv.set(id, { schritt: 0, fortschritt: 0, abgabebereit: false });
    return [{
      art: 'angenommen', questId: id, titel: d.titel,
      text: `📜 Neue Quest: ${d.titel}`,
    }];
  }

  /**
   * Mit einem NPC sprechen. Reihenfolge: Abgabe beim Geber → sprich-Schritt
   * einer aktiven Quest → Annahme einer verfügbaren Quest dieses Gebers
   * (Hauptstory zuerst) → Fortschritts-/Nachher-Dialog des Gebers.
   * Ist der erste Schritt „sprich mit Geber“, gilt er durch die Annahme als
   * erledigt. Ist der letzte Schritt „sprich mit Geber“, schließt das
   * Gespräch die Quest ab (Belohnung im Ereignis).
   */
  onSprechen(name: string): SprechErgebnis {
    const n = norm(name);
    // 1) Abgabebereite Quest beim Geber abgeben.
    for (const d of this.aktiveQuests()) {
      if (norm(d.geber) === n && this.istAbgabebereit(d.id)) {
        return { dialog: d.dialogAbgabe, questId: d.id, ereignisse: this.abschliessen(d),
          szene: d.szeneAbgabe, phase: 'abgabe',
          entscheidung: d.entscheidung?.zeitpunkt === 'abgabe' && !this.entscheidungen.has(d.entscheidung.id) ? d.entscheidung : undefined };
      }
    }
    // 2) Aktiver sprich-Schritt mit diesem NPC als Ziel.
    for (const d of this.aktiveQuests()) {
      const s = this.aktuellerSchritt(d.id);
      if (s?.typ === 'sprich' && norm(s.ziel) === n) {
        const istLetzter = (this.aktiv.get(d.id)?.schritt ?? 0) === d.schritte.length - 1;
        const dialog = istLetzter && norm(d.geber) === n
          ? d.dialogAbgabe
          : d.dialogFortschritt ?? d.dialogAnnahme;
        const ereignisse = this.schrittErledigt(d);
        const fertig = istLetzter && norm(d.geber) === n;
        return { dialog, questId: d.id, ereignisse,
          szene: fertig ? d.szeneAbgabe : undefined, phase: fertig ? 'abgabe' : 'fortschritt',
          entscheidung: fertig && d.entscheidung?.zeitpunkt === 'abgabe' && !this.entscheidungen.has(d.entscheidung.id) ? d.entscheidung : undefined };
      }
    }
    // 3) Verfügbare Quest dieses Gebers annehmen (Haupt vor Neben).
    const angeboten = this.verfuegbarBei(name)
      .sort((a, b) => (a.art === b.art ? a.kapitel - b.kapitel : a.art === 'haupt' ? -1 : 1));
    if (angeboten.length) {
      const d = angeboten[0];
      const ereignisse = this.annehmen(d.id);
      const erster = this.aktuellerSchritt(d.id);
      if (erster?.typ === 'sprich' && norm(erster.ziel) === n) {
        ereignisse.push(...this.schrittErledigt(d, true));
      }
      return { dialog: d.dialogAnnahme, questId: d.id, ereignisse,
        szene: d.szeneAnnahme, phase: 'annahme',
        entscheidung: d.entscheidung?.zeitpunkt === 'annahme' && !this.entscheidungen.has(d.entscheidung.id) ? d.entscheidung : undefined };
    }
    // 4) Geber einer laufenden / abgeschlossenen Quest: Status-Dialog.
    for (const d of this.aktiveQuests()) {
      if (norm(d.geber) === n) {
        const f = this.fortschritt(d.id);
        const dialog = (d.dialogFortschritt ?? d.beschreibung)
          .replace('{fortschritt}', f ? `${f.stand}/${f.ziel}` : '');
        return { dialog, questId: d.id, ereignisse: [], phase: 'fortschritt' };
      }
    }
    for (const d of this.abgeschlosseneQuests()) {
      if (norm(d.geber) === n && d.dialogNachher) {
        return { dialog: d.dialogNachher, questId: d.id, ereignisse: [], phase: 'nachher' };
      }
    }
    return { dialog: null, questId: null, ereignisse: [] };
  }

  /** Gegner besiegt. art = NPC-Name/Art aus der Map, z. B. 'Kellerratte'. */
  onKill(art: string): QuestEreignis[] {
    return this.fortschrittMelden(
      (s) => (s.typ === 'toete' || s.typ === 'boss') && passtGegner(s.ziel, art), 1);
  }

  /** Gegenstand erhalten/gesammelt (Loot, Kauf, Fund). */
  onSammeln(itemId: string, anzahl = 1): QuestEreignis[] {
    return this.fortschrittMelden(
      (s) => s.typ === 'sammle' && norm(s.ziel) === norm(itemId), Math.max(1, anzahl));
  }

  /** Region betreten (Regions-ID aus aktuelleRegion() / Dungeon-Map-ID). */
  onOrt(region: string): QuestEreignis[] {
    const ereignisse = this.fortschrittMelden(
      (s) => s.typ === 'gehe' && norm(s.ziel) === norm(region), 1);
    if (!this.besuchteRegionen.has(region)) {
      this.besuchteRegionen.add(region);
      const lore = this.loreDefs.find((l) => l.art === 'gebiet' && l.region === region);
      if (lore && !this.loreSet.has(lore.id)) {
        this.loreSet.add(lore.id);
        ereignisse.push({ art: 'fortschritt', questId: '', titel: lore.titel,
          text: `📖 Gebietsgeschichte: ${lore.titel} (Codex J)` });
      }
    }
    return ereignisse;
  }

  /**
   * Leitfaden: immer die nächste Hauptstory-Quest.
   * Aktive Hauptquest → verfügbare Hauptquest (niedrigstes Kapitel) →
   * gesperrte Hauptquest (zeigt, was fehlt) → fertig.
   */
  leitfaden(): Leitfaden {
    const haupt = this.defs.filter((d) => d.art === 'haupt')
      .sort((a, b) => a.kapitel - b.kapitel || a.id.localeCompare(b.id));
    const naechste = haupt.find((d) => this.status(d.id) === 'aktiv')
      ?? haupt.find((d) => this.status(d.id) === 'verfuegbar')
      ?? haupt.find((d) => this.status(d.id) === 'gesperrt');
    if (!naechste) {
      const letztes = haupt.length ? Math.max(...haupt.map((d) => d.kapitel)) : 0;
      return {
        questId: null, kapitel: letztes, titel: 'Die Aschekrone',
        anweisung: 'Die Hauptstory ist abgeschlossen. Auralis gehört dir – Nebenquests warten noch.',
        marker: null, status: 'fertig', fertig: true,
      };
    }
    const st = this.status(naechste.id);
    if (st === 'aktiv') {
      if (this.istAbgabebereit(naechste.id)) {
        return {
          questId: naechste.id, kapitel: naechste.kapitel, titel: naechste.titel,
          anweisung: `Kehre zu ${naechste.geber} zurück und gib die Quest ab.`,
          marker: { region: naechste.region, npc: naechste.geber, label: naechste.geber },
          status: st, fertig: false,
        };
      }
      const s = this.aktuellerSchritt(naechste.id)!;
      return {
        questId: naechste.id, kapitel: naechste.kapitel, titel: naechste.titel,
        anweisung: this.anweisungMitFortschritt(naechste.id, s),
        marker: s.marker, status: st, fertig: false,
      };
    }
    // Verfügbar (oder gesperrt): zum Geber führen.
    return {
      questId: naechste.id, kapitel: naechste.kapitel, titel: naechste.titel,
      anweisung: st === 'verfuegbar'
        ? `Sprich mit ${naechste.geber} (${naechste.schritte[0].marker.label}).`
        : `Noch gesperrt: ${naechste.titel} – erst die vorherige Hauptquest abschließen`
          + (naechste.minLevel && this.level !== null && this.level < naechste.minLevel
            ? ` und Stufe ${naechste.minLevel} erreichen.` : '.'),
      marker: {
        region: naechste.region, npc: naechste.geber,
        x: naechste.schritte[0].marker.x, z: naechste.schritte[0].marker.z,
        label: naechste.geber,
      },
      status: st, fertig: false,
    };
  }

  /** Marker der aktiven Quest (Standard: Leitfaden-Quest) für Kompass/Karte. */
  marker(questId?: string): QuestMarker | null {
    if (!questId) return this.leitfaden().marker;
    const d = this.nachId.get(questId);
    if (!d || this.status(questId) !== 'aktiv') return null;
    if (this.istAbgabebereit(questId)) {
      return { region: d.region, npc: d.geber, label: d.geber };
    }
    return this.aktuellerSchritt(questId)?.marker ?? null;
  }

  /** Einträge für hud.setQuestlog(): aktiv zuerst, dann offen, dann erledigt. */
  questlog(): QuestlogEintrag[] {
    const rang = { aktiv: 0, offen: 1, erledigt: 2 } as const;
    const eintraege: QuestlogEintrag[] = [];
    for (const d of this.defs) {
      const st = this.status(d.id);
      if (st === 'gesperrt') continue; // Spoiler/Überflutung vermeiden
      let text = d.beschreibung;
      let status: QuestlogEintrag['status'] = 'offen';
      if (st === 'aktiv') {
        status = 'aktiv';
        text = this.istAbgabebereit(d.id)
          ? `Kehre zu ${d.geber} zurück.`
          : this.anweisungMitFortschritt(d.id, this.aktuellerSchritt(d.id)!);
      } else if (st === 'abgeschlossen') {
        status = 'erledigt';
      } else {
        text = `Sprich mit ${d.geber} (${d.schritte[0].marker.label}). ${d.beschreibung}`;
      }
      const wahl = d.entscheidung ? this.entscheidungen.get(d.entscheidung.id) : undefined;
      const opt = d.entscheidung?.optionen.find((o) => o.id === wahl);
      eintraege.push({
        questId: d.id, titel: `${d.art === 'haupt' ? '★ ' : ''}${d.titel}`,
        text, status, art: d.art, kapitel: d.kapitel,
        entscheidungText: opt ? `⚖ ${opt.label} – ${opt.folge}` : undefined,
        wendung: st === 'abgeschlossen' ? d.wendung : undefined,
      });
    }
    return eintraege.sort((a, b) =>
      rang[a.status] - rang[b.status] || a.kapitel - b.kapitel
      || a.titel.localeCompare(b.titel));
  }

  /** Kapitel-Übersicht (Titel optional aus story.ts KAPITEL übergeben). */
  kapitelStatus(titel: Record<number, string> = {}): KapitelStatus[] {
    const kapitel = [...new Set(this.defs.filter((d) => d.art === 'haupt').map((d) => d.kapitel))]
      .sort((a, b) => a - b);
    return kapitel.map((k) => {
      const haupt = this.defs.filter((d) => d.art === 'haupt' && d.kapitel === k);
      const fertig = haupt.filter((d) => this.status(d.id) === 'abgeschlossen').length;
      return {
        kapitel: k,
        titel: titel[k] ?? `Kapitel ${k}`,
        hauptGesamt: haupt.length,
        hauptAbgeschlossen: fertig,
        freigeschaltet: haupt.some((d) => this.status(d.id) !== 'gesperrt'),
        abgeschlossen: fertig === haupt.length,
      };
    });
  }

  serialize(): QuestSpeicherstand {
    const aktiv: Record<string, AktivStand> = {};
    for (const [id, stand] of this.aktiv) aktiv[id] = { ...stand };
    return { version: 2, aktiv, abgeschlossen: [...this.abgeschlossenSet],
      entscheidungen: Object.fromEntries(this.entscheidungen),
      lore: [...this.loreSet], ansehen: Object.fromEntries(this.ansehenMap),
      besuchteRegionen: [...this.besuchteRegionen] };
  }

  /**
   * Stand laden. Akzeptiert v2 und die alte Ratten-Form {state,kills}
   * (Migration, s. migriereAlteRattenQuest). Unbekannte IDs werden ignoriert,
   * Werte defensiv geklemmt – ein kaputter Stand darf nie das Spiel killen.
   * Gibt Warnungen fürs Debug-Log zurück (nie still schlucken).
   */
  laden(roh: unknown): string[] {
    const warnungen: string[] = [];
    this.aktiv.clear();
    this.abgeschlossenSet.clear();
    this.entscheidungen.clear(); this.loreSet.clear();
    this.ansehenMap.clear(); this.besuchteRegionen.clear();
    if (!roh || typeof roh !== 'object') return warnungen;
    const daten = roh as Partial<QuestSpeicherstand> & Partial<AlteRattenQuest>;
    if (daten.version !== 2) {
      if (typeof daten.state === 'string') {
        const migriert = migriereAlteRattenQuest({
          state: daten.state as AlteRattenQuest['state'],
          kills: typeof daten.kills === 'number' ? daten.kills : 0,
        });
        warnungen.push(`Queststand migriert: alte Ratten-Quest (${daten.state}) → v2`);
        return [...warnungen, ...this.laden(migriert)];
      }
      if (Object.keys(daten).length) warnungen.push('Queststand unbekannt – frisch gestartet');
      return warnungen;
    }
    for (const id of daten.abgeschlossen ?? []) {
      if (this.nachId.has(id)) this.abgeschlossenSet.add(id);
      else warnungen.push(`Queststand: unbekannte abgeschlossene Quest ${String(id)} ignoriert`);
    }
    for (const [id, wahl] of Object.entries(daten.entscheidungen ?? {})) {
      if (typeof wahl === 'string') this.entscheidungen.set(id, wahl);
    }
    for (const id of daten.lore ?? []) if (typeof id === 'string') this.loreSet.add(id);
    for (const [name, wert] of Object.entries(daten.ansehen ?? {})) {
      if (typeof wert === 'number' && Number.isFinite(wert)) this.ansehenMap.set(name, wert);
    }
    for (const r of daten.besuchteRegionen ?? []) if (typeof r === 'string') this.besuchteRegionen.add(r);
    for (const [id, stand] of Object.entries(daten.aktiv ?? {})) {
      const d = this.nachId.get(id);
      if (!d || this.abgeschlossenSet.has(id)) {
        warnungen.push(`Queststand: unbekannte aktive Quest ${id} ignoriert`);
        continue;
      }
      const schritt = Math.min(Math.max(0, Math.floor(stand?.schritt ?? 0)), d.schritte.length - 1);
      const ziel = d.schritte[schritt].anzahl ?? 1;
      this.aktiv.set(id, {
        schritt,
        fortschritt: Math.min(Math.max(0, Math.floor(stand?.fortschritt ?? 0)), ziel),
        abgabebereit: stand?.abgabebereit === true,
      });
    }
    return warnungen;
  }

  // ---------- intern ----------

  private anweisungMitFortschritt(id: string, schritt: QuestSchritt): string {
    const f = this.fortschritt(id);
    return f && f.ziel > 1 ? `${schritt.text} (${f.stand}/${f.ziel})` : schritt.text;
  }

  private fortschrittMelden(passt: (s: QuestSchritt) => boolean, menge: number): QuestEreignis[] {
    const ereignisse: QuestEreignis[] = [];
    for (const d of this.aktiveQuests()) {
      const stand = this.aktiv.get(d.id)!;
      const s = this.aktuellerSchritt(d.id);
      if (!s || !passt(s)) continue;
      stand.fortschritt = Math.min(stand.fortschritt + menge, s.anzahl ?? 1);
      if (stand.fortschritt >= (s.anzahl ?? 1)) {
        ereignisse.push(...this.schrittErledigt(d));
      } else {
        ereignisse.push({
          art: 'fortschritt', questId: d.id, titel: d.titel,
          text: `📜 ${d.titel}: ${stand.fortschritt}/${s.anzahl ?? 1}`,
        });
      }
    }
    return ereignisse;
  }

  /** Aktuellen Schritt abschließen; `still` unterdrückt die Schritt-Meldung
   *  (Annahme-Gespräch erledigt Schritt 1 ohne Extra-Toast). */
  private schrittErledigt(d: QuestDef, still = false): QuestEreignis[] {
    const stand = this.aktiv.get(d.id);
    if (!stand) return [];
    const ereignisse: QuestEreignis[] = [];
    if (stand.schritt >= d.schritte.length - 1) {
      const letzter = d.schritte[stand.schritt];
      if (letzter.typ === 'sprich' && norm(letzter.ziel) === norm(d.geber)) {
        return this.abschliessen(d);
      }
      stand.abgabebereit = true;
      stand.fortschritt = 0;
      ereignisse.push({
        art: 'abgabebereit', questId: d.id, titel: d.titel,
        text: `📜 ${d.titel}: Kehre zu ${d.geber} zurück`,
      });
      return ereignisse;
    }
    stand.schritt += 1;
    stand.fortschritt = 0;
    if (!still) {
      ereignisse.push({
        art: 'schritt-fertig', questId: d.id, titel: d.titel,
        text: `📜 ${d.titel}: ${d.schritte[stand.schritt].text}`,
      });
    }
    return ereignisse;
  }

  private abschliessen(d: QuestDef): QuestEreignis[] {
    const vorherVerfuegbar = new Set(this.verfuegbareQuests().map((q) => q.id));
    this.aktiv.delete(d.id);
    this.abgeschlossenSet.add(d.id);
    const b = d.belohnung;
    const items = b.items.map((i) => `+${i.anzahl}× ${i.id}`).join(', ');
    const ereignisse: QuestEreignis[] = [{
      art: 'abgeschlossen', questId: d.id, titel: d.titel,
      text: `✅ Quest abgeschlossen: ${d.titel} (+${b.gold} Gold, +${b.xp} XP${items ? `, ${items}` : ''})`,
      belohnung: b,
    }];
    ereignisse.push(...this.loreGeben(d.lore, d.id, d.titel));
    if (d.weltFolge) ereignisse.push({ art: 'fortschritt', questId: d.id, titel: d.titel,
      text: `🌍 Die Welt verändert sich: ${d.weltFolge}` });
    for (const q of this.verfuegbareQuests()) {
      if (!vorherVerfuegbar.has(q.id)) {
        ereignisse.push({
          art: 'freigeschaltet', questId: q.id, titel: q.titel,
          text: q.art === 'haupt'
            ? `★ Neue Hauptquest: ${q.titel} – sprich mit ${q.geber}`
            : `📜 Neue Nebenquest: ${q.titel} – sprich mit ${q.geber}`,
        });
      }
    }
    return ereignisse;
  }
}

/**
 * Migration der alten Einzel-Quest (main.ts v0.9.x) auf haupt_01.
 * sprich → nichts (Quest verfügbar, Leitfaden führt zu Elna),
 * ratten → aktiv im Kill-Schritt mit kills, abgabe → aktiv im Abgabe-Schritt,
 * fertig → abgeschlossen. haupt_01 muss dafür Schritt 0 = sprich Elna,
 * Schritt 1 = toete ratte ×3, Schritt 2 = sprich Elna sein (story.ts).
 */
export function migriereAlteRattenQuest(alt: AlteRattenQuest): QuestSpeicherstand {
  const id = 'haupt_01_ratten_im_keller';
  const kills = Math.min(3, Math.max(0, Math.floor(alt.kills || 0)));
  switch (alt.state) {
    case 'fertig':
      return { version: 2, aktiv: {}, abgeschlossen: [id] };
    case 'abgabe':
      return { version: 2, aktiv: { [id]: { schritt: 2, fortschritt: 0, abgabebereit: false } }, abgeschlossen: [] };
    case 'ratten':
      return kills >= 3
        ? { version: 2, aktiv: { [id]: { schritt: 2, fortschritt: 0, abgabebereit: false } }, abgeschlossen: [] }
        : { version: 2, aktiv: { [id]: { schritt: 1, fortschritt: kills, abgabebereit: false } }, abgeschlossen: [] };
    default: // 'sprich'
      return { version: 2, aktiv: {}, abgeschlossen: [] };
  }
}
