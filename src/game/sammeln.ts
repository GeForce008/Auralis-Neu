// Auralis Neu – Sammel-Knoten (v1.1.1, Bugliste Strand 4)
//
// Abbaubare Rohstoff-Knoten hängen an ECHTEN Map-Objekten (map.objects):
// Nur wo sichtbar etwas steht, kann abgebaut werden – Baum-Objekte geben
// Holz, Fels/Erz-Objekte Stein/Erz, Salzfelsen/Salzpfannen Salz,
// Heu Stroh. Keine Zufalls-Punkte mehr (früher verteilte spawnAusMap
// Knoten frei in Regionen; so gab in der Salzgrotte ein „Baum“ Holz,
// obwohl dort gar kein Baum steht). Hat eine Map keine passenden
// Objekte, hat sie keine Knoten – es wird nichts erfunden.
//
// Regeln:
//  - Ein Knoten je passendem Map-Objekt, Position exakt am Objekt,
//    stabile ID aus der Objekt-ID (Editor/Spiel-Gleichstand).
//  - Keine eigene Knoten-Geometrie: Das Map-Objekt selbst ist die
//    sichtbare Darstellung (0 zusätzliche Draw Calls). Erschöpfte
//    Knoten zeigen keinen E-Hinweis mehr, das Objekt bleibt stehen
//    und der Knoten respawnt nach Timer.
//  - Abbau nur mit passendem Werkzeug (Axt/Spitzhacke), Ertrag pro
//    Treffer. Salz braucht die Spitzhacke.
//  - Salz-Kontext: In Maps mit „salz“ in der ID (Salzgrotte) sind die
//    sichtbaren Kristalle/Stalagmiten Salzformationen und geben Salz.
//    Außerhalb (Eishöhle, Bergdorf) ist ein Eis-Kristall nur Deko und
//    ein Stalagmit Stein.
//  - Lehm: Es gibt (noch) keinen Katalog-Typ „lehmgrube“; sobald der
//    Editor so ein Objekt setzen kann, wird es hier automatisch zum
//    Lehm-Knoten. Bis dahin gibt es bewusst keine Lehm-Knoten statt
//    unsichtbarer Zufalls-Gruben.
//
// Der Parent ruft abbauen() bei Interaktion (Taste E) und legt den
// Ertrag ins Inventar; Meldungen sind deutsch und klein zeigbar.

import * as THREE from 'three';
import { materialName } from './lager';
import type { GameMap, MapObject } from '../world/mapformat';

export type WerkzeugArt = 'axt' | 'spitzhacke' | 'keines';

export type KnotenArt =
  | 'baum' | 'fels' | 'eisenerz' | 'kupfererz' | 'golderz'
  | 'obsidian' | 'schwefel' | 'salz' | 'lehmgrube' | 'strohfeld';

export interface KnotenDef {
  name: string;
  /** Material-ID, die der Knoten gibt (Strang-A-IDs). */
  material: string;
  werkzeug: WerkzeugArt;
  /** Treffer bis zur Erschöpfung. */
  treffer: number;
  ertragMin: number;
  ertragMax: number;
  /** Bonus auf den letzten Treffer. */
  bonusLetzter: number;
  respawnSek: number;
  /** Mindest-Interaktionsradius in Metern (große Objekte: siehe Knoten). */
  radius: number;
}

export const KNOTEN_DEFS: Record<KnotenArt, KnotenDef> = {
  baum:      { name: 'Baum',       material: 'holz',      werkzeug: 'axt',        treffer: 4, ertragMin: 2, ertragMax: 3, bonusLetzter: 2, respawnSek: 180, radius: 0.45 },
  fels:      { name: 'Fels',       material: 'stein',     werkzeug: 'spitzhacke', treffer: 4, ertragMin: 2, ertragMax: 3, bonusLetzter: 2, respawnSek: 180, radius: 0.9 },
  eisenerz:  { name: 'Eisenader',  material: 'eisenerz',  werkzeug: 'spitzhacke', treffer: 5, ertragMin: 1, ertragMax: 2, bonusLetzter: 2, respawnSek: 300, radius: 0.9 },
  kupfererz: { name: 'Kupferader', material: 'kupfererz', werkzeug: 'spitzhacke', treffer: 5, ertragMin: 1, ertragMax: 2, bonusLetzter: 2, respawnSek: 300, radius: 0.9 },
  golderz:   { name: 'Goldader',   material: 'golderz',   werkzeug: 'spitzhacke', treffer: 5, ertragMin: 1, ertragMax: 1, bonusLetzter: 2, respawnSek: 600, radius: 0.9 },
  obsidian:  { name: 'Obsidian',   material: 'obsidian',  werkzeug: 'spitzhacke', treffer: 4, ertragMin: 1, ertragMax: 2, bonusLetzter: 1, respawnSek: 420, radius: 0.8 },
  // Schwefel kommt laut Story aus Beute (Glutbestien), nicht aus Knoten;
  // die Definition bleibt für API-Kompatibilität, es spawnt kein Knoten.
  schwefel:  { name: 'Schwefel',   material: 'schwefel',  werkzeug: 'spitzhacke', treffer: 4, ertragMin: 1, ertragMax: 2, bonusLetzter: 1, respawnSek: 420, radius: 0.8 },
  salz:      { name: 'Salzfelsen', material: 'salz',      werkzeug: 'spitzhacke', treffer: 3, ertragMin: 2, ertragMax: 3, bonusLetzter: 1, respawnSek: 240, radius: 0.8 },
  lehmgrube: { name: 'Lehmgrube',  material: 'lehm',      werkzeug: 'spitzhacke', treffer: 3, ertragMin: 2, ertragMax: 3, bonusLetzter: 1, respawnSek: 240, radius: 1.0 },
  strohfeld: { name: 'Stroh',      material: 'stroh',     werkzeug: 'keines',     treffer: 3, ertragMin: 2, ertragMax: 3, bonusLetzter: 1, respawnSek: 240, radius: 0.7 },
};

/**
 * Katalog-Typ (src/world/catalog.ts) -> Knoten-Art + sichtbarer
 * Objekt-Radius bei Skala 1 (= footprint im Katalog). Nur Typen, die
 * sichtbar Rohstoff sind. Alles andere (Häuser, Kisten, Mauern, Deko)
 * ist kein Abbau-Punkt.
 */
const OBJEKT_KNOTEN: Record<string, { art: KnotenArt; radius: number }> = {
  // Bäume -> Holz (Axt)
  'baum':         { art: 'baum', radius: 0.55 },
  'kiefer':       { art: 'baum', radius: 0.5 },
  'tanne':        { art: 'baum', radius: 0.5 },
  'birke':        { art: 'baum', radius: 0.42 },
  'eiche-alt':    { art: 'baum', radius: 0.95 },
  'toter-baum':   { art: 'baum', radius: 0.72 },
  'baumstumpf':   { art: 'baum', radius: 0.68 },
  // Fels -> Stein (Spitzhacke). Klippe/Felsbogen bewusst nicht: zu groß
  // (Kollision hielte den Spieler vom Knoten fern), Landschaft statt Rohstoff.
  'fels':         { art: 'fels', radius: 1.5 },
  'stalagmit':    { art: 'fels', radius: 0.95 },
  // Erzader -> Eisen/Kupfer/Gold, deterministisch je Objekt (siehe unten)
  'erz-ader':     { art: 'eisenerz', radius: 1.45 },
  'obsidian-fels': { art: 'obsidian', radius: 1.7 },
  // Salz -> Salz (Spitzhacke)
  'salzberg':     { art: 'salz', radius: 2.7 },
  'salzpfanne':   { art: 'salz', radius: 0 },
  // Heu -> Stroh (Hände)
  'heuballen':    { art: 'strohfeld', radius: 0.85 },
  'heuschober':   { art: 'strohfeld', radius: 2.3 },
  // Lehmgrube: Katalog-Typ existiert noch nicht, Mapping steht bereit.
  'lehmgrube':    { art: 'lehmgrube', radius: 1.0 },
};

/** Deterministischer Hash (FNV-1a + Finalizer) für stabile Erz-Verteilung. */
function hashText(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Finalizer: FNV-Niederbits clustern bei ähnlichen IDs (mine-c92…),
  // ohne Mischung käme fast nur eine Erzart heraus.
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return h >>> 0;
}

/**
 * Knoten-Art für ein Map-Objekt oder null (kein Abbau-Punkt).
 * mapId entscheidet den Salz-Kontext: In Salz-Maps sind Kristalle und
 * Stalagmiten Salzformationen; sonst ist der Eis-Kristall Deko (null)
 * und der Stalagmit Stein. Erzadern liefern je Objekt-ID stabil
 * Eisen (50 %), Kupfer (35 %) oder Gold (15 %).
 */
export function knotenArtFuerObjekt(
  typ: string, mapId: string, objektId = '',
): { art: KnotenArt; radius: number } | null {
  const salzMap = mapId.toLowerCase().includes('salz');
  if (salzMap && (typ === 'eis-kristall' || typ === 'stalagmit')) {
    return { art: 'salz', radius: typ === 'eis-kristall' ? 1.0 : 0.95 };
  }
  const eintrag = OBJEKT_KNOTEN[typ];
  if (!eintrag) return null;
  if (typ === 'erz-ader') {
    const w = hashText(objektId) % 100;
    const art: KnotenArt = w < 50 ? 'eisenerz' : w < 85 ? 'kupfererz' : 'golderz';
    return { art, radius: eintrag.radius };
  }
  return eintrag;
}

export interface SammelKnoten {
  id: string;
  art: KnotenArt;
  regionId: string;
  /** Map-Objekt, an dem der Knoten hängt (sichtbare Darstellung). */
  objektId: string;
  objektTyp: string;
  x: number; y: number; z: number;
  /** Drehung/Größe des Map-Objekts. */
  yaw: number;
  skala: number;
  /**
   * Sichtbarer Objekt-Radius in Metern (footprint × Skala, mind.
   * Def-Radius). Die Interaktions-Reichweite zählt ab Objektkante,
   * damit auch große Salzberge erreichbar sind, deren Kollision den
   * Spieler vom Zentrum fernhält.
   */
  radius: number;
  restTreffer: number;
  bereit: boolean;
  /** Sekunden bis Respawn (0 wenn bereit). */
  respawnRest: number;
}

export interface AbbauErgebnis {
  ok: boolean;
  meldung: string;
  /** Ertrag dieses Treffers (Parent legt ihn ins Inventar). */
  ertrag: { id: string; anzahl: number } | null;
  restTreffer: number;
  erschoepft: boolean;
}

export interface SammelOptionen {
  seed?: number;
  /** Geländehöhe; Standard 0. Parent gibt terrain.heightAt herein. */
  hoeheBei?: (x: number, z: number) => number;
}

/** Deterministischer Zufall (mulberry32) für den Ertrag. */
function rngAus(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Werkzeug-Angabe normalisieren: akzeptiert 'axt'/'spitzhacke'/'keines',
 * null (bloße Hände) und Item-IDs wie 'eisenaxt' oder 'spitzhacke-eisen'.
 */
export function werkzeugArt(w: string | null | undefined): WerkzeugArt {
  if (!w) return 'keines';
  const s = w.toLowerCase();
  if (s.includes('spitzhacke') || s.includes('hacke')) return 'spitzhacke';
  if (s.includes('axt') || s.includes('beil')) return 'axt';
  return 'keines';
}

export class SammelSystem {
  /** Leer: Knoten haben keine eigene Geometrie (Map-Objekt ist sichtbar). */
  readonly gruppe = new THREE.Group();
  private knoten = new Map<string, SammelKnoten>();
  private ertragRng: () => number;
  private hoeheBei: (x: number, z: number) => number;

  constructor(private scene: THREE.Scene, opt: SammelOptionen = {}) {
    this.hoeheBei = opt.hoeheBei ?? (() => 0);
    this.ertragRng = rngAus((opt.seed ?? 1337) ^ 0x9e3779b9);
    this.gruppe.name = 'sammel-knoten';
    scene.add(this.gruppe);
  }

  // ---------- Verteilung: nur an echten Map-Objekten ----------

  /**
   * Knoten aus den Objekten einer Map erzeugen: ein Knoten je Objekt,
   * dessen Typ sichtbar Rohstoff ist (siehe OBJEKT_KNOTEN). Keine
   * Zufalls-Positionen, keine Knoten ohne Objekt. Ersetzt eine
   * vorherige Verteilung vollständig.
   */
  spawnAusMap(map: GameMap, opt: SammelOptionen = {}): { anzahl: number; meldung: string } {
    this.knoten.clear();
    if (opt.hoeheBei) this.hoeheBei = opt.hoeheBei;
    if (opt.seed !== undefined) this.ertragRng = rngAus(opt.seed ^ 0x9e3779b9);
    const regionen = map.regions ?? [];
    for (const o of map.objects ?? []) {
      const treffer = knotenArtFuerObjekt(o.type, map.id, o.id);
      if (!treffer) continue;
      const knoten = this.knotenFuerObjekt(o, treffer, this.regionBei(regionen, o, map.id));
      // Doppelte Objekt-IDs in kaputten Maps: erster Knoten gewinnt.
      if (!this.knoten.has(knoten.id)) this.knoten.set(knoten.id, knoten);
    }
    const anzahl = this.knoten.size;
    return {
      anzahl,
      meldung: anzahl > 0
        ? `${anzahl} Sammel-Knoten an Map-Objekten (${map.id}).`
        : `Keine Sammel-Knoten in ${map.id} (keine Rohstoff-Objekte auf der Map).`,
    };
  }

  private knotenFuerObjekt(
    o: MapObject,
    treffer: { art: KnotenArt; radius: number },
    regionId: string,
  ): SammelKnoten {
    const def = KNOTEN_DEFS[treffer.art];
    return {
      id: `sammel-${o.id}`,
      art: treffer.art,
      regionId,
      objektId: o.id,
      objektTyp: o.type,
      x: o.x, y: this.hoeheBei(o.x, o.z) + (o.y ?? 0), z: o.z,
      yaw: o.ry ?? 0,
      skala: o.s ?? 1,
      radius: Math.max(def.radius, treffer.radius * (o.s ?? 1)),
      restTreffer: def.treffer,
      bereit: true, respawnRest: 0,
    };
  }

  /** Nächste Region, in deren Radius das Objekt liegt, sonst Map-ID. */
  private regionBei(
    regionen: { id: string; x: number; z: number; r: number }[],
    o: MapObject, mapId: string,
  ): string {
    let beste: string | null = null;
    let besteNorm = Infinity;
    for (const r of regionen) {
      const norm = Math.hypot(o.x - r.x, o.z - r.z) / r.r;
      if (norm <= 1 && norm < besteNorm) { besteNorm = norm; beste = r.id; }
    }
    return beste ?? mapId;
  }

  // ---------- Abbau ----------

  knotenListe(): SammelKnoten[] { return [...this.knoten.values()]; }
  knotenInfo(id: string): SammelKnoten | null { return this.knoten.get(id) ?? null; }
  get anzahl(): number { return this.knoten.size; }

  /**
   * Nächster bereiter Knoten für die E-Interaktion (null = keiner nah).
   * maxDist zählt ab Objektkante (plus 0,9 m Spielraum wie früher ab
   * Zentrum kleiner Knoten): Große Objekte wie ein Salzberg sind so
   * erreichbar, obwohl ihre Kollision das Zentrum blockiert.
   */
  naechsterKnoten(pos: { x: number; z: number }, maxDist = 3.2): SammelKnoten | null {
    let bester: SammelKnoten | null = null;
    let besteKante = maxDist - 0.9;
    for (const k of this.knoten.values()) {
      if (!k.bereit) continue;
      const kante = Math.hypot(k.x - pos.x, k.z - pos.z) - k.radius;
      if (kante < besteKante) { besteKante = kante; bester = k; }
    }
    return bester;
  }

  /** Hinweistext fürs HUD, z. B. „Baum abbauen (Axt) – gibt Holz“. */
  hinweis(k: SammelKnoten): string {
    const def = KNOTEN_DEFS[k.art];
    const werkzeug = def.werkzeug === 'axt' ? 'Axt'
      : def.werkzeug === 'spitzhacke' ? 'Spitzhacke' : 'Hände';
    return `${def.name} abbauen (${werkzeug}) – gibt ${materialName(def.material)}`;
  }

  /**
   * Ein Abbau-Treffer. werkzeug: 'axt'/'spitzhacke'/Item-ID/null.
   * Falsches Werkzeug oder erschöpfter Knoten => Ablehnung mit Meldung,
   * kein Ertrag, kein Zustandswechsel.
   */
  abbauen(knotenId: string, werkzeug: string | null | undefined): AbbauErgebnis {
    const k = this.knoten.get(knotenId);
    if (!k) {
      return { ok: false, meldung: 'Diesen Sammel-Knoten gibt es nicht.', ertrag: null, restTreffer: 0, erschoepft: false };
    }
    const def = KNOTEN_DEFS[k.art];
    if (!k.bereit) {
      return {
        ok: false,
        meldung: `${def.name} ist erschöpft und wächst nach (${Math.ceil(k.respawnRest)} s).`,
        ertrag: null, restTreffer: 0, erschoepft: true,
      };
    }
    const art = werkzeugArt(werkzeug);
    if (def.werkzeug !== 'keines' && art !== def.werkzeug) {
      const braucht = def.werkzeug === 'axt' ? 'eine Axt' : 'eine Spitzhacke';
      return {
        ok: false,
        meldung: `Für ${def.name} brauchst du ${braucht}.`,
        ertrag: null, restTreffer: k.restTreffer, erschoepft: false,
      };
    }
    k.restTreffer--;
    let menge = def.ertragMin
      + Math.floor(this.ertragRng() * (def.ertragMax - def.ertragMin + 1));
    const erschoepft = k.restTreffer <= 0;
    if (erschoepft) {
      menge += def.bonusLetzter;
      k.bereit = false;
      k.respawnRest = def.respawnSek;
    }
    return {
      ok: true,
      meldung: `+${menge}× ${materialName(def.material)}`
        + (erschoepft ? ` – ${def.name} erschöpft.` : ` (${k.restTreffer} Treffer übrig).`),
      ertrag: { id: def.material, anzahl: menge },
      restTreffer: Math.max(0, k.restTreffer),
      erschoepft,
    };
  }

  /** Respawn-Timer laufen lassen; gibt IDs der wieder bereiten Knoten zurück. */
  update(dtSek: number): string[] {
    const wiederBereit: string[] = [];
    for (const k of this.knoten.values()) {
      if (k.bereit) continue;
      k.respawnRest -= dtSek;
      if (k.respawnRest <= 0) {
        k.bereit = true;
        k.respawnRest = 0;
        k.restTreffer = KNOTEN_DEFS[k.art].treffer;
        wiederBereit.push(k.id);
      }
    }
    return wiederBereit;
  }

  /** Aus der Szene entfernen (keine eigene Geometrie freizugeben). */
  dispose(): void {
    this.knoten.clear();
    this.scene.remove(this.gruppe);
  }

  /** Draw Calls der Knoten-Darstellung: 0, das Map-Objekt ist sichtbar. */
  get drawCalls(): number { return 0; }
}
