// Auralis Neu v1.5.0 – Strand C: intelligente NPC-/Tier-/Gegner-KI.
//
// Reine Logik, KEIN THREE, kein DOM: main.ts meldet Positionen und
// bekommt pro Wesen eine Entscheidung (Wunsch-Yaw, Tempo, Aktion,
// Ereignisse) zurück. Dadurch ist alles hier per Node testbar
// (tools/test-ki-stimme-cutscene.mjs) und die Kollisions-/Animations-
// Hoheit bleibt bei main.ts (npcBewegen/animateFigure/animateCreature).
//
// Was die KI gegenüber der alten Patrouille in main.ts besser macht:
//  - Steering statt Geradeaus: Seek/Arrive (abbremsen am Ziel), Flee,
//    Wander, Separation (Wesen schieben sich nicht ineinander),
//    Hindernis-Sondierung über die `frei`-Probe (Wand-Folgen statt
//    Dauer-Kollision), Herden-Boids (Kohäsion/Ausrichtung/Trennung).
//  - Sinnvolle Handlungen: Tagesablauf je Rolle (Arbeit/Markt/Abend/
//    Nacht), Sozialverhalten (Spieler grüßen, Paar-Gespräche),
//    Tiere grasen/sichern/fliehen mit Alarm-Ausbreitung in der Herde,
//    Räuber pirschen/umkreisen/flankieren, Gegner weichen bei wenig
//    Leben zurück und rufen das Rudel.
//  - Stuck-Erkennung mit Eskalation: Fortschritts-Fenster statt
//    14-s-Blindtimer → Seitenschritt → Rückzug+Neuwinkel → Ziel
//    aufgeben → erst als letzte Stufe `heimTeleport`-Ereignis
//    (main.ts entscheidet, nie stilles Wegpoppen ohne Meldung).
//  - Deterministisch: Zufall je Wesen aus Namens-Seed (gleiches
//    Verhalten bei jedem Start, testbar, kein Math.random-Chaos).

export interface Vec2 { x: number; z: number }

export type KiArt = 'npc' | 'tier' | 'gegner';
export type KiRolle =
  | 'haendler' | 'wache' | 'arbeiter' | 'bewohner' | 'kind' | 'wirt'
  | 'herde' | 'scheu' | 'jaeger' | 'gegner' | 'boss';

export type KiAktion =
  | 'stehen' | 'gehen' | 'laufen' | 'arbeiten' | 'sprechen'
  | 'grasen' | 'sichern' | 'fliehen' | 'pirschen' | 'angreifen'
  | 'umkreisen' | 'zurueckweichen' | 'schlafen' | 'gruss' | 'warten';

export interface KiWesenDef {
  /** Eindeutig, z. B. MapNpc-Name + Index. Seed-Quelle. */
  id: string;
  name: string;
  art: KiArt;
  rolle?: KiRolle;
  home: Vec2;
  /** Patrouillen-/Revier-Radius um home (Meter). */
  radius?: number;
  /** Geh-/Lauftempo (m/s). Standard je Art. */
  tempo?: number;
  fluchtTempo?: number;
  /** Arbeitsplatz-Anker (Schmiede, Kai, Feld …), sonst home. */
  arbeit?: Vec2;
  /** Abend-Anker (Taverne/Marktplatz), sonst home. */
  abend?: Vec2;
  /** Herden-/Rudel-ID: Wesen mit gleicher ID beeinflussen sich. */
  gruppe?: string;
  /** Fernkämpfer halten Abstand statt Nahkampf. */
  fernkampf?: boolean;
}

export interface KiWelt {
  spieler: Vec2;
  spielerLebt: boolean;
  /** Tageszeit 0..24. */
  stunde: number;
  /** Gefahr am Punkt (z. B. Kampf in der Nähe), 0..1. Optional. */
  gefahr?: (p: Vec2) => number;
}

export interface KiEreignis {
  art: 'gruss' | 'alarm' | 'rudel-ruf' | 'stuck-ziel-aufgegeben'
    | 'heim-teleport' | 'angriff-bereit' | 'handlung';
  text: string;
}

export interface KiEntscheidung {
  id: string;
  /** Wunsch-Blick-/Laufrichtung (rad, atan2-Konvention wie main.ts). */
  yaw: number;
  /** Gewünschtes Tempo (m/s), 0 = stehen. */
  tempo: number;
  aktion: KiAktion;
  ziel: Vec2 | null;
  ereignisse: KiEreignis[];
}

export interface KiOptionen {
  /** Probe: ist der Punkt für ein Wesen begehbar? (Kollision/Wasser) */
  frei?: (x: number, z: number) => boolean;
}

interface Wesen {
  def: KiWesenDef;
  pos: Vec2;
  yaw: number;
  hpAnteil: number;
  ziel: Vec2 | null;
  aktion: KiAktion;
  warteT: number;
  wanderWinkel: number;
  alarmT: number;
  aggroT: number;
  grussCd: number;
  gespraechMit: string | null;
  gespraechT: number;
  // Stuck: Fortschritt Richtung Ziel im Zeitfenster
  stuckFensterT: number;
  stuckBesteDist: number;
  stuckStufe: number;
  ausweichT: number;
  ausweichYaw: number;
  flankSeite: 1 | -1;
  ausweichSeite: 1 | -1;
  flankT: number;
  rng: () => number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const yawZu = (von: Vec2, zu: Vec2) => Math.atan2(zu.x - von.x, zu.z - von.z);

/** Kleiner Winkelunterschied a-b in (-π, π]. */
export function winkelDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Deterministischer Seed aus einem Namen (FNV-1a). */
export function namensSeed(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function seedRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rolle aus NPC-Name/Kind ableiten (gleiche Heuristik wie figures). */
export function rolleAusName(name: string, kind = ''): KiRolle {
  const n = name.toLowerCase();
  if (kind === 'gegner') return /boss|leitwolf|hauptmann|fürst|mutter|wächter|elementar|bestie/.test(n) ? 'boss' : 'gegner';
  if (kind === 'tier') return /wolf|fuchs|keiler|wildschwein/.test(n) ? 'jaeger' : 'herde';
  if (/wache|hauptmann|förster|jäger/.test(n)) return 'wache';
  if (/händler|händlerin|fischhändler/.test(n)) return 'haendler';
  if (/wirt|wirtin/.test(n)) return 'wirt';
  if (/schmied|arbeiter|träger|matrose|fischer|bergmann|holzfäller|salzarbeiter|bäuerin|netzmacher|säge/.test(n)) return 'arbeiter';
  if (/junge|mädchen|kind/.test(n)) return 'kind';
  return 'bewohner';
}

interface TagesPunkt { aktion: KiAktion; anker: 'home' | 'arbeit' | 'abend'; streuung: number }

/** Tagesablauf je Rolle: sinnvolle Orte statt Zufalls-Patrouille. */
export function tagesablauf(rolle: KiRolle, stunde: number): TagesPunkt {
  const h = ((stunde % 24) + 24) % 24;
  if (rolle === 'kind') {
    if (h < 6.5 || h >= 20) return { aktion: 'schlafen', anker: 'home', streuung: 1.5 };
    if (h < 12) return { aktion: 'gehen', anker: 'abend', streuung: 9 };   // spielen am Platz
    if (h < 17) return { aktion: 'gehen', anker: 'home', streuung: 12 };   // herumstromern
    return { aktion: 'gehen', anker: 'abend', streuung: 7 };
  }
  if (rolle === 'wache') {
    // Wachen patrouillieren auch nachts (kleinerer Radius).
    if (h < 5 || h >= 22) return { aktion: 'gehen', anker: 'home', streuung: 6 };
    return { aktion: 'gehen', anker: 'arbeit', streuung: 14 };
  }
  if (rolle === 'wirt') {
    if (h < 5.5) return { aktion: 'schlafen', anker: 'home', streuung: 1.5 };
    return { aktion: 'arbeiten', anker: 'arbeit', streuung: 3.5 };
  }
  if (h < 6 || h >= 22.5) return { aktion: 'schlafen', anker: 'home', streuung: 1.8 };
  if (h < 8) return { aktion: 'gehen', anker: 'abend', streuung: 5 };      // Morgen am Markt/Brunnen
  if (h < 17.5) return { aktion: rolle === 'haendler' ? 'sprechen' : 'arbeiten', anker: 'arbeit', streuung: rolle === 'haendler' ? 4 : 6 };
  if (h < 20.5) return { aktion: 'sprechen', anker: 'abend', streuung: 6 }; // Feierabend-Gespräche
  return { aktion: 'gehen', anker: 'home', streuung: 3 };
}

export class KiSystem {
  private wesen = new Map<string, Wesen>();
  private frei: (x: number, z: number) => boolean;
  private zeit = 0;

  constructor(opt: KiOptionen = {}) {
    this.frei = opt.frei ?? (() => true);
  }

  registriere(def: KiWesenDef, start?: Vec2): void {
    const rng = seedRng(namensSeed(def.id));
    this.wesen.set(def.id, {
      def: { ...def, rolle: def.rolle ?? rolleAusName(def.name, def.art === 'npc' ? '' : def.art) },
      pos: start ? { ...start } : { ...def.home },
      yaw: rng() * Math.PI * 2,
      hpAnteil: 1,
      ziel: null, aktion: 'stehen', warteT: rng() * 2,
      wanderWinkel: rng() * Math.PI * 2,
      alarmT: 0, aggroT: 0, grussCd: 20 + rng() * 40,
      gespraechMit: null, gespraechT: 0,
      stuckFensterT: 0, stuckBesteDist: Infinity, stuckStufe: 0,
      ausweichT: 0, ausweichYaw: 0,
      flankSeite: rng() < 0.5 ? -1 : 1, flankT: 0,
      ausweichSeite: rng() < 0.5 ? -1 : 1,
      rng,
    });
  }

  entferne(id: string): void { this.wesen.delete(id); }
  leeren(): void { this.wesen.clear(); }
  anzahl(): number { return this.wesen.size; }

  /** main.ts meldet Ist-Position/Leben zurück (Kollision bleibt dort). */
  melde(id: string, pos: Vec2, hpAnteil = 1): void {
    const w = this.wesen.get(id);
    if (!w) return;
    w.pos = { ...pos };
    w.hpAnteil = clamp(hpAnteil, 0, 1);
  }

  /** Treffer/Provozieren: Gegner & Räuber werden aggro, Herde alarmiert. */
  provoziere(id: string, sekunden = 12): void {
    const w = this.wesen.get(id);
    if (!w) return;
    w.aggroT = Math.max(w.aggroT, sekunden);
    w.alarmT = Math.max(w.alarmT, 6);
    this.alarmAusbreiten(w, 30);
  }

  private alarmAusbreiten(quelle: Wesen, radius: number): void {
    for (const w of this.wesen.values()) {
      if (w === quelle) continue;
      const gleicheGruppe = quelle.def.gruppe && w.def.gruppe === quelle.def.gruppe;
      if ((gleicheGruppe || dist(w.pos, quelle.pos) < radius)
        && dist(w.pos, quelle.pos) < radius * 1.6) {
        w.alarmT = Math.max(w.alarmT, 5);
        if (w.def.art === 'gegner' || w.def.rolle === 'jaeger') {
          w.aggroT = Math.max(w.aggroT, 10);
        }
      }
    }
  }

  /**
   * Ein KI-Schritt für alle Wesen. dt wird gekappt (Tab-Wechsel darf
   * keine Teleports erzeugen). Rückgabe: eine Entscheidung je Wesen.
   */
  update(dtRoh: number, welt: KiWelt): KiEntscheidung[] {
    const dt = clamp(dtRoh, 0, 0.1);
    this.zeit += dt;
    const alle = [...this.wesen.values()];
    return alle.map((w) => this.schritt(w, alle, dt, welt));
  }

  // ---------- Steering-Bausteine ----------

  /** Arrive: volles Tempo fern, sanft abbremsen nahe am Ziel. */
  private arriveTempo(w: Wesen, ziel: Vec2, maxTempo: number): number {
    const d = dist(w.pos, ziel);
    if (d < 0.45) return 0;
    return maxTempo * clamp(d / 2.2, 0.25, 1);
  }

  /** Separation: Nachbarn näher als `mindest` wegdrücken (Yaw-Korrektur). */
  private separation(w: Wesen, alle: Wesen[], mindest: number): Vec2 {
    let x = 0, z = 0;
    for (const o of alle) {
      if (o === w) continue;
      const d = dist(w.pos, o.pos);
      if (d > 0.001 && d < mindest) {
        const s = (mindest - d) / mindest;
        x += ((w.pos.x - o.pos.x) / d) * s;
        z += ((w.pos.z - o.pos.z) / d) * s;
      }
    }
    return { x, z };
  }

  /**
   * Hindernis-Sondierung: Wunsch-Yaw prüfen, sonst ±30°/±60°/±95°
   * (Wand entlang gleiten statt stecken bleiben). `frei` kommt aus
   * main.ts (Kollisions-Probe). Gibt null, wenn alles zu ist.
   */
  private sondiere(w: Wesen, wunschYaw: number, probeWeite = 1.1): number | null {
    // Alle Kandidaten bewerten statt ersten freien nehmen: Fortschritt
    // Richtung Ziel + Fernprobe (2,4 m) frei + beharrliche Ausweich-
    // seite (Wand entlang statt links/rechts zu pendeln). Stuck dreht
    // die Seite um (s. stuckPruefe), dann wird die andere Seite versucht.
    let bester: number | null = null;
    let besterWert = -Infinity;
    for (const v of [0, 0.52, -0.52, 1.05, -1.05, 1.65, -1.65, 2.2, -2.2]) {
      const yaw = wunschYaw + v;
      // Zwischenpunkte mitprüfen: sonst schneidet der Schritt
      // Wandecken, deren Endpunkt schon wieder frei liegt.
      let wegFrei = true;
      for (const f of [0.35, 0.7, 1]) {
        if (!this.frei(w.pos.x + Math.sin(yaw) * probeWeite * f,
                       w.pos.z + Math.cos(yaw) * probeWeite * f)) {
          wegFrei = false; break;
        }
      }
      if (!wegFrei) continue;
      const fernFrei = this.frei(w.pos.x + Math.sin(yaw) * 2.4,
                                 w.pos.z + Math.cos(yaw) * 2.4);
      const wert = Math.cos(v) + (fernFrei ? 0.45 : -0.6)
        + (Math.sign(v) === w.ausweichSeite ? 0.45 : 0);
      if (wert > besterWert) { besterWert = wert; bester = yaw; }
    }
    return bester;
  }

  /** Wunschrichtung + Separation mischen und sondieren. */
  private lenke(w: Wesen, alle: Wesen[], ziel: Vec2, tempo: number,
                mindestAbstand = 1.1): { yaw: number; tempo: number } {
    let dx = ziel.x - w.pos.x, dz = ziel.z - w.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    const sep = this.separation(w, alle, mindestAbstand);
    dx += sep.x * 1.4; dz += sep.z * 1.4;
    const wunsch = Math.atan2(dx, dz);
    if (w.ausweichT > 0) {
      // Wand-Folgen durchziehen, aber abbrechen sobald der direkte
      // Weg frei ist (Lücke gefunden) statt stur weiterzulaufen.
      const direktFrei = this.frei(w.pos.x + Math.sin(wunsch) * 1.6,
                                   w.pos.z + Math.cos(wunsch) * 1.6);
      if (!direktFrei) return { yaw: w.ausweichYaw, tempo: tempo * 0.9 };
      w.ausweichT = 0;
    }
    const yaw = this.sondiere(w, wunsch);
    if (yaw === null) return { yaw: wunsch + Math.PI, tempo: tempo * 0.5 };
    if (Math.abs(winkelDiff(yaw, wunsch)) > 0.9) {
      // Starke Ausweichrichtung festhalten (Commitment): sonst
      // pendelt die Sondierung an der Wand hin und her.
      w.ausweichYaw = yaw;
      w.ausweichT = 3.5;
      return { yaw, tempo: tempo * 0.9 };
    }
    // Sanft drehen statt Yaw-Sprung (Animation wirkt sonst wie Teleport).
    const maxDreh = 3.2 * 0.05 + Math.abs(winkelDiff(yaw, w.yaw)) * 0.35;
    const gedreht = w.yaw + clamp(winkelDiff(yaw, w.yaw), -maxDreh, maxDreh);
    return { yaw: gedreht, tempo };
  }

  // ---------- Stuck-Eskalation ----------

  private stuckPruefe(w: Wesen, dt: number, ereignisse: KiEreignis[]): void {
    if (!w.ziel || w.aktion === 'stehen' || w.aktion === 'schlafen'
      || w.aktion === 'arbeiten' || w.aktion === 'grasen') {
      w.stuckFensterT = 0; w.stuckBesteDist = Infinity;
      return;
    }
    const d = dist(w.pos, w.ziel);
    if (d < w.stuckBesteDist - 0.6) { // echter Fortschritt
      w.stuckBesteDist = d; w.stuckFensterT = 0; w.stuckStufe = 0;
      return;
    }
    w.stuckFensterT += dt;
    if (w.stuckFensterT < 6.5) return; // lang genug, um an einer Wand entlang die Lücke zu finden
    w.stuckFensterT = 0;
    w.stuckBesteDist = d;
    w.stuckStufe++;
    if (w.stuckStufe === 1) {
      // Seitenschritt: 1,2 s quer zur Zielrichtung (deterministisch Seite).
      w.ausweichSeite = w.ausweichSeite === 1 ? -1 : 1;
      w.ausweichYaw = yawZu(w.pos, w.ziel) + w.ausweichSeite * (Math.PI / 2);
      w.ausweichT = 1.2;
    } else if (w.stuckStufe === 2) {
      // Rückzug + neuer Anlaufwinkel.
      w.ausweichYaw = yawZu(w.pos, w.ziel) + Math.PI + (w.rng() - 0.5);
      w.ausweichT = 1.0;
    } else if (w.stuckStufe === 3) {
      ereignisse.push({ art: 'stuck-ziel-aufgegeben',
        text: `${w.def.name} kommt nicht weiter und sucht sich ein neues Ziel.` });
      w.ziel = null; w.warteT = 0.5; w.stuckStufe = 0;
    } else {
      // Letzte Stufe: main.ts darf ans Zuhause setzen – aber gemeldet.
      ereignisse.push({ art: 'heim-teleport',
        text: `${w.def.name} hing fest und wurde an den Heimatpunkt zurückgesetzt.` });
      w.ziel = null; w.stuckStufe = 0; w.warteT = 1;
    }
  }

  // ---------- Haupt-Schritt je Wesen ----------

  private schritt(w: Wesen, alle: Wesen[], dt: number, welt: KiWelt): KiEntscheidung {
    const ereignisse: KiEreignis[] = [];
    w.alarmT = Math.max(0, w.alarmT - dt);
    w.aggroT = Math.max(0, w.aggroT - dt);
    w.grussCd = Math.max(0, w.grussCd - dt);
    w.ausweichT = Math.max(0, w.ausweichT - dt);
    w.flankT = Math.max(0, w.flankT - dt);
    const spielerDist = dist(w.pos, welt.spieler);
    const gehTempo = w.def.tempo ?? (w.def.art === 'tier' ? 1.15 : 1.7);
    const fluchtTempo = w.def.fluchtTempo ?? gehTempo * 3.1;
    const radius = w.def.radius ?? 10;
    const entscheidung = (yaw: number, tempo: number, aktion: KiAktion): KiEntscheidung => {
      w.yaw = yaw; w.aktion = tempo > 0.05 && aktion === 'stehen' ? 'gehen' : aktion;
      this.stuckPruefe(w, dt, ereignisse);
      return { id: w.def.id, yaw, tempo, aktion: w.aktion, ziel: w.ziel, ereignisse };
    };

    // 1) Gefahr/Flucht schlägt alles (außer Boss/Gegner im Kampf).
    const gefahr = welt.gefahr ? welt.gefahr(w.pos) : 0;
    const scheu = w.def.art === 'tier' && w.def.rolle !== 'jaeger';
    if (scheu && welt.spielerLebt
      && (spielerDist < 8.5 || w.alarmT > 0 || gefahr > 0.4)) {
      if (w.alarmT <= 0 && spielerDist < 8.5) {
        ereignisse.push({ art: 'alarm', text: `${w.def.name} schreckt auf und flieht.` });
        this.alarmAusbreiten(w, 26);
      }
      w.alarmT = Math.max(w.alarmT, 2.5);
      // Fluchtziel: weg vom Spieler, aber im Revier bleiben (Kurve heim).
      const weg = { x: w.pos.x + (w.pos.x - welt.spieler.x) * 2.2,
                    z: w.pos.z + (w.pos.z - welt.spieler.z) * 2.2 };
      const heimZug = clamp((dist(w.pos, w.def.home) - radius) / radius, 0, 1);
      w.ziel = { x: weg.x + (w.def.home.x - weg.x) * heimZug * 0.7,
                 z: weg.z + (w.def.home.z - weg.z) * heimZug * 0.7 };
      const l = this.lenke(w, alle, w.ziel, fluchtTempo, 1.6);
      return entscheidung(l.yaw, l.tempo, 'fliehen');
    }
    if (w.def.art === 'npc' && gefahr > 0.65) {
      w.ziel = { ...w.def.home };
      const l = this.lenke(w, alle, w.ziel, fluchtTempo * 0.75);
      return entscheidung(l.yaw, this.arriveTempo(w, w.ziel, l.tempo) || l.tempo, 'fliehen');
    }

    // 2) Kampf-KI (Gegner + Räuber): pirschen, flankieren, Abstand
    //    halten (Fernkampf), bei wenig Leben zurückweichen + Rudel rufen.
    const kaempfer = w.def.art === 'gegner' || w.def.rolle === 'jaeger';
    const sichtweite = w.def.rolle === 'boss' ? 20 : 14;
    if (kaempfer && welt.spielerLebt
      && (spielerDist < sichtweite || w.aggroT > 0)) {
      if (w.aggroT <= 0 && spielerDist < sichtweite) {
        ereignisse.push({ art: 'alarm', text: `${w.def.name} hat dich bemerkt.` });
        this.alarmAusbreiten(w, 28);
      }
      w.aggroT = Math.max(w.aggroT, spielerDist < sichtweite + 6 ? 6 : 0);
      const kampfTempo = w.def.fluchtTempo ?? 3.6;
      if (w.hpAnteil < 0.22 && w.def.rolle !== 'boss') {
        if (w.flankT <= 0) {
          ereignisse.push({ art: 'rudel-ruf', text: `${w.def.name} weicht zurück und ruft Verstärkung!` });
          this.alarmAusbreiten(w, 36);
          w.flankT = 8;
        }
        w.ziel = { x: w.pos.x + (w.pos.x - welt.spieler.x) * 1.6,
                   z: w.pos.z + (w.pos.z - welt.spieler.z) * 1.6 };
        const l = this.lenke(w, alle, w.ziel, kampfTempo);
        return entscheidung(l.yaw, l.tempo, 'zurueckweichen');
      }
      const wunschAbstand = w.def.fernkampf ? 9 : 1.45;
      if (spielerDist > wunschAbstand + 5 && w.def.rolle === 'jaeger') {
        // Pirschen: geduckt-schnell, aber nicht frontal – Bogen laufen.
        if (w.flankT <= 0) { w.flankSeite = w.rng() < 0.5 ? -1 : 1; w.flankT = 2.5; }
        const basis = yawZu(w.pos, welt.spieler) + w.flankSeite * 0.55;
        w.ziel = { x: w.pos.x + Math.sin(basis) * 6, z: w.pos.z + Math.cos(basis) * 6 };
        const l = this.lenke(w, alle, w.ziel, kampfTempo * 0.72, 1.8);
        return entscheidung(l.yaw, l.tempo, 'pirschen');
      }
      if (spielerDist <= wunschAbstand + 0.4 && !w.def.fernkampf) {
        w.ziel = { ...welt.spieler };
        return entscheidung(yawZu(w.pos, welt.spieler), 0, 'angreifen');
      }
      if (w.def.fernkampf && spielerDist < wunschAbstand - 2.5) {
        // Fernkämpfer weicht zurück, Blick bleibt auf dem Spieler.
        w.ziel = { x: w.pos.x + (w.pos.x - welt.spieler.x),
                   z: w.pos.z + (w.pos.z - welt.spieler.z) };
        const l = this.lenke(w, alle, w.ziel, kampfTempo * 0.8);
        return entscheidung(yawZu(w.pos, welt.spieler), l.tempo, 'umkreisen');
      }
      // Flankieren: Zielpunkt seitlich versetzt, Seite wechselt.
      if (w.flankT <= 0) { w.flankSeite = w.flankSeite === 1 ? -1 : 1; w.flankT = 3 + w.rng() * 2; }
      const quer = yawZu(w.pos, welt.spieler) + w.flankSeite * (Math.PI / 2);
      const versatz = clamp(spielerDist * 0.35, 1.2, 4.5);
      w.ziel = { x: welt.spieler.x + Math.sin(quer) * versatz * 0.4,
                 z: welt.spieler.z + Math.cos(quer) * versatz * 0.4 };
      const l = this.lenke(w, alle, w.ziel, kampfTempo, 1.7);
      return entscheidung(l.yaw, l.tempo, spielerDist < 6 ? 'umkreisen' : 'laufen');
    }
    // Leine: Gegner/Räuber kehren ins Revier zurück statt ewig zu folgen.
    if (kaempfer && dist(w.pos, w.def.home) > radius * 2.4) {
      w.ziel = { ...w.def.home };
      const l = this.lenke(w, alle, w.ziel, gehTempo * 1.6);
      return entscheidung(l.yaw, this.arriveTempo(w, w.ziel, l.tempo), 'gehen');
    }

    // 3) Tiere im Frieden: Herden-Boids + Grasen/Sichern im Wechsel.
    if (w.def.art === 'tier') {
      return this.tierFrieden(w, alle, dt, gehTempo, radius, entscheidung);
    }

    // 4) NPCs: Gespräch > Gruß > Tagesablauf.
    if (w.gespraechMit) {
      w.gespraechT -= dt;
      const partner = this.wesen.get(w.gespraechMit);
      if (!partner || w.gespraechT <= 0 || dist(w.pos, partner.pos) > 3.2) {
        w.gespraechMit = null;
      } else {
        w.ziel = null;
        return entscheidung(yawZu(w.pos, partner.pos), 0, 'sprechen');
      }
    }
    if (welt.spielerLebt && spielerDist < 4.2 && w.grussCd <= 0
      && w.def.rolle !== 'wache') {
      w.grussCd = 90 + w.rng() * 90;
      ereignisse.push({ art: 'gruss', text: `${w.def.name} nickt dir zu.` });
      return entscheidung(yawZu(w.pos, welt.spieler), 0, 'gruss');
    }
    // Paar-Gespräch suchen (Feierabend/Markt): naher NPC ohne Partner.
    const punkt = tagesablauf(w.def.rolle ?? 'bewohner', welt.stunde);
    if ((punkt.aktion === 'sprechen' || punkt.aktion === 'arbeiten')
      && w.rng() < dt * 0.05) {
      const partner = alle.find((o) => o !== w && o.def.art === 'npc'
        && !o.gespraechMit && dist(o.pos, w.pos) < 5);
      if (partner) {
        w.gespraechMit = partner.def.id; partner.gespraechMit = w.def.id;
        w.gespraechT = partner.gespraechT = 6 + w.rng() * 8;
        ereignisse.push({ art: 'handlung',
          text: `${w.def.name} unterhält sich mit ${partner.def.name}.` });
      }
    }

    const anker = punkt.anker === 'arbeit' ? (w.def.arbeit ?? w.def.home)
      : punkt.anker === 'abend' ? (w.def.abend ?? w.def.home) : w.def.home;
    return this.ankerVerhalten(w, alle, dt, anker, punkt, gehTempo, entscheidung);
  }

  /** Zum Anker gehen, dort handeln (arbeiten/reden/schlafen), streunen. */
  private ankerVerhalten(
    w: Wesen, alle: Wesen[], dt: number, anker: Vec2, punkt: TagesPunkt,
    gehTempo: number,
    entscheidung: (yaw: number, tempo: number, aktion: KiAktion) => KiEntscheidung,
  ): KiEntscheidung {
    const ankerDist = dist(w.pos, anker);
    if (!w.ziel || dist(w.ziel, anker) > punkt.streuung + radiusReserve(w)) {
      if (ankerDist > punkt.streuung) {
        w.ziel = { ...anker };
      } else if (w.warteT > 0) {
        w.warteT -= dt;
        // Am Platz handeln, Blick langsam wandern lassen (lebendig).
        const yaw = w.yaw + Math.sin(this.zeit * 0.35 + namensSeed(w.def.id) % 7) * 0.004;
        return entscheidung(yaw, 0, punkt.aktion === 'gehen' ? 'stehen' : punkt.aktion);
      } else {
        // Neues Streu-Ziel um den Anker – nur auf freiem Boden.
        for (let versuch = 0; versuch < 6; versuch++) {
          const a = w.rng() * Math.PI * 2;
          const r = Math.sqrt(w.rng()) * punkt.streuung;
          const kandidat = { x: anker.x + Math.sin(a) * r, z: anker.z + Math.cos(a) * r };
          if (this.frei(kandidat.x, kandidat.z)) { w.ziel = kandidat; break; }
        }
        w.ziel = w.ziel ?? { ...anker };
        w.warteT = punkt.aktion === 'schlafen' ? 20 : 2.5 + w.rng() * 5;
      }
    }
    const tempo = this.arriveTempo(w, w.ziel, gehTempo);
    if (tempo === 0) {
      w.ziel = null;
      return entscheidung(w.yaw, 0, punkt.aktion === 'gehen' ? 'stehen' : punkt.aktion);
    }
    const l = this.lenke(w, alle, w.ziel, tempo);
    return entscheidung(l.yaw, l.tempo, 'gehen');
  }

  private tierFrieden(
    w: Wesen, alle: Wesen[], dt: number, gehTempo: number, radius: number,
    entscheidung: (yaw: number, tempo: number, aktion: KiAktion) => KiEntscheidung,
  ): KiEntscheidung {
    // Herde: Kohäsion zum Gruppen-Schwerpunkt + Ausrichtung.
    const gruppe = w.def.gruppe
      ? alle.filter((o) => o.def.gruppe === w.def.gruppe && o !== w)
      : [];
    let schwer: Vec2 | null = null;
    if (gruppe.length > 0) {
      schwer = { x: 0, z: 0 };
      for (const o of gruppe) { schwer.x += o.pos.x; schwer.z += o.pos.z; }
      schwer.x /= gruppe.length; schwer.z /= gruppe.length;
    }
    if (w.warteT > 0) {
      w.warteT -= dt;
      // Grasen mit Sicherungs-Blicken (Kopf hoch alle paar Sekunden).
      const sichern = Math.sin(this.zeit * 0.5 + (namensSeed(w.def.id) % 11)) > 0.72;
      return entscheidung(w.yaw + (sichern ? 0.01 : 0), 0, sichern ? 'sichern' : 'grasen');
    }
    if (!w.ziel || dist(w.pos, w.ziel) < 0.6) {
      // Wander-Ziel: Revier + Herdenzug, nur freier Boden.
      for (let versuch = 0; versuch < 6; versuch++) {
        w.wanderWinkel += (w.rng() - 0.5) * 1.6;
        const r = 3 + w.rng() * Math.max(2, radius - 3);
        let kandidat = { x: w.def.home.x + Math.sin(w.wanderWinkel) * r,
                         z: w.def.home.z + Math.cos(w.wanderWinkel) * r };
        if (schwer && dist(w.pos, schwer) > 7) {
          kandidat = { x: schwer.x + (w.rng() - 0.5) * 6,
                       z: schwer.z + (w.rng() - 0.5) * 6 };
        }
        if (this.frei(kandidat.x, kandidat.z)) { w.ziel = kandidat; break; }
      }
      w.ziel = w.ziel ?? { ...w.def.home };
      w.warteT = 3 + w.rng() * 7; // nach dem Laufen grasen
      // Wartezeit gilt erst am Ziel – hier nur vormerken über Zielwechsel:
      w.warteT = 0;
    }
    const tempo = this.arriveTempo(w, w.ziel, gehTempo);
    if (tempo === 0) {
      w.ziel = null; w.warteT = 3 + w.rng() * 7;
      return entscheidung(w.yaw, 0, 'grasen');
    }
    const l = this.lenke(w, alle, w.ziel, tempo, 1.5);
    return entscheidung(l.yaw, l.tempo, 'gehen');
  }
}

function radiusReserve(w: Wesen): number {
  return (w.def.radius ?? 10) * 0.6;
}
