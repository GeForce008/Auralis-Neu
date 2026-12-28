// Auralis Neu – Sammel-Knoten (v1.0.0, Strang B)
//
// Abbaubare Rohstoff-Knoten in der Welt: Baum=Holz, Fels=Stein,
// Erzadern (Eisen/Kupfer/Gold), Obsidian+Schwefel am Vulkan,
// Salz in der Salzbucht, dazu Lehmgrube und Strohfeld, damit auch
// Lehm/Stroh (Bau-Material) in der Welt zu finden sind.
//
// Regeln:
//  - Positionen deterministisch aus Seed (gleicher Seed = gleiche Welt,
//    wichtig für Editor/Spiel-Gleichstand und Tests).
//  - Knoten stehen nicht auf Wegen/Flüssen (Abstand zur Weg-Linie)
//    und nicht dicht an der Regionsmitte (Stadtplatz bleibt frei).
//  - Abbau nur mit passendem Werkzeug (Axt/Spitzhacke), Ertrag pro
//    Treffer, Knoten erschöpft sich und respawnt nach Timer.
//  - Darstellung: InstancedMesh je Knoten-Art und Bauteil (Stamm+Krone
//    usw.) => ca. 2 Draw Calls pro vorhandener Art, egal wie viele
//    Knoten. Erschöpfte Knoten werden per Null-Skalierung versteckt.
//  - Prozedurale Meshes/Farben, keine fremden Assets.
//
// Der Parent ruft abbauen() bei Interaktion (Taste E) und legt den
// Ertrag ins Inventar; Meldungen sind deutsch und klein zeigbar.

import * as THREE from 'three';
import { materialName } from './lager';
import type { GameMap, MapRegion } from '../world/mapformat';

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
  /** Kollisionsradius (für Parent, falls Knoten blockieren sollen). */
  radius: number;
}

export const KNOTEN_DEFS: Record<KnotenArt, KnotenDef> = {
  baum:      { name: 'Baum',       material: 'holz',      werkzeug: 'axt',        treffer: 4, ertragMin: 2, ertragMax: 3, bonusLetzter: 2, respawnSek: 180, radius: 0.45 },
  fels:      { name: 'Fels',       material: 'stein',     werkzeug: 'spitzhacke', treffer: 4, ertragMin: 2, ertragMax: 3, bonusLetzter: 2, respawnSek: 180, radius: 0.9 },
  eisenerz:  { name: 'Eisenader',  material: 'eisenerz',  werkzeug: 'spitzhacke', treffer: 5, ertragMin: 1, ertragMax: 2, bonusLetzter: 2, respawnSek: 300, radius: 0.9 },
  kupfererz: { name: 'Kupferader', material: 'kupfererz', werkzeug: 'spitzhacke', treffer: 5, ertragMin: 1, ertragMax: 2, bonusLetzter: 2, respawnSek: 300, radius: 0.9 },
  golderz:   { name: 'Goldader',   material: 'golderz',   werkzeug: 'spitzhacke', treffer: 5, ertragMin: 1, ertragMax: 1, bonusLetzter: 2, respawnSek: 600, radius: 0.9 },
  obsidian:  { name: 'Obsidian',   material: 'obsidian',  werkzeug: 'spitzhacke', treffer: 4, ertragMin: 1, ertragMax: 2, bonusLetzter: 1, respawnSek: 420, radius: 0.8 },
  schwefel:  { name: 'Schwefel',   material: 'schwefel',  werkzeug: 'spitzhacke', treffer: 4, ertragMin: 1, ertragMax: 2, bonusLetzter: 1, respawnSek: 420, radius: 0.8 },
  salz:      { name: 'Salzhaufen', material: 'salz',      werkzeug: 'spitzhacke', treffer: 3, ertragMin: 2, ertragMax: 3, bonusLetzter: 1, respawnSek: 240, radius: 0.8 },
  lehmgrube: { name: 'Lehmgrube',  material: 'lehm',      werkzeug: 'spitzhacke', treffer: 3, ertragMin: 2, ertragMax: 3, bonusLetzter: 1, respawnSek: 240, radius: 1.0 },
  strohfeld: { name: 'Stroh',      material: 'stroh',     werkzeug: 'keines',     treffer: 3, ertragMin: 2, ertragMax: 3, bonusLetzter: 1, respawnSek: 240, radius: 0.7 },
};

export interface SammelKnoten {
  id: string;
  art: KnotenArt;
  regionId: string;
  x: number; y: number; z: number;
  /** Deterministische Drehung/Größe (stabil über Respawn). */
  yaw: number;
  skala: number;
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

/** Eingabe für verteilen(): eine Region mit gewünschten Knoten-Zahlen. */
export interface SammelRegion {
  id: string;
  x: number; z: number; r: number;
  /** Anzahl je Art; fehlend = Standard-Verteilung nach Regions-ID. */
  arten?: Partial<Record<KnotenArt, number>>;
}

export interface SammelOptionen {
  seed?: number;
  /** Geländehöhe; Standard 0. Parent gibt terrain.heightAt herein. */
  hoeheBei?: (x: number, z: number) => number;
  /** Weg-/Flusslinien, auf denen keine Knoten stehen dürfen. */
  sperrlinien?: { points: { x: number; z: number }[]; width: number }[];
  /** Mindestabstand zwischen Knoten in Metern (Standard 7). */
  mindestAbstand?: number;
  /** Freihalte-Radius um die Regionsmitte (Standard 14 m). */
  mitteFreiRadius?: number;
}

/** Standard-Verteilung je Regions-ID (Heuristik, per arten überschreibbar). */
function standardArten(regionId: string): Partial<Record<KnotenArt, number>> {
  const id = regionId.toLowerCase();
  if (id.includes('salz') || id.includes('hafen')) {
    return { salz: 26, fels: 8, baum: 10, lehmgrube: 6, strohfeld: 8 };
  }
  if (id.includes('vulkan') || id.includes('asche') || id.includes('feuer')) {
    return { obsidian: 14, schwefel: 14, fels: 12, eisenerz: 8, golderz: 3 };
  }
  if (id.includes('wald')) {
    return { baum: 46, fels: 10, eisenerz: 6, kupfererz: 4, lehmgrube: 5, strohfeld: 6 };
  }
  if (id.includes('grauwacht') || id.includes('stadt') || id.includes('dorf')) {
    // In der Stadt selbst fast nichts – Rohstoffe gehören in die Wildnis.
    return { baum: 8, fels: 4, lehmgrube: 4, strohfeld: 10 };
  }
  return { baum: 24, fels: 14, eisenerz: 7, kupfererz: 5, golderz: 2, lehmgrube: 5, strohfeld: 7 };
}

/** Deterministischer Zufall (mulberry32). */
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

function hashText(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Abstand Punkt zu Strecke (2D). */
function abstandZuStrecke(
  px: number, pz: number, ax: number, az: number, bx: number, bz: number,
): number {
  const dx = bx - ax, dz = bz - az;
  const laenge2 = dx * dx + dz * dz;
  const t = laenge2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / laenge2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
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

interface InstanzTeil {
  mesh: THREE.InstancedMesh;
  /** Knoten-IDs in Instanz-Reihenfolge. */
  knotenIds: string[];
  /** Lokaler Versatz/Skalierung des Bauteils relativ zum Knoten. */
  versatzY: number;
  skalaFaktor: number;
}

export class SammelSystem {
  readonly gruppe = new THREE.Group();
  private knoten = new Map<string, SammelKnoten>();
  private teile: InstanzTeil[] = [];
  private ertragRng: () => number;
  private hoeheBei: (x: number, z: number) => number;

  constructor(private scene: THREE.Scene, opt: SammelOptionen = {}) {
    this.hoeheBei = opt.hoeheBei ?? (() => 0);
    this.ertragRng = rngAus((opt.seed ?? 1337) ^ 0x9e3779b9);
    this.gruppe.name = 'sammel-knoten';
    scene.add(this.gruppe);
  }

  // ---------- Verteilung ----------

  /**
   * Knoten aus einer Map verteilen: Regionen aus map.regions,
   * Wege/Flüsse aus map.paths/map.rivers werden freigehalten.
   * Ersetzt eine vorherige Verteilung vollständig.
   */
  spawnAusMap(map: GameMap, opt: SammelOptionen = {}): { anzahl: number; meldung: string } {
    const regionen: SammelRegion[] = (map.regions ?? []).map((r: MapRegion) => ({
      id: r.id, x: r.x, z: r.z, r: r.r,
    }));
    if (regionen.length === 0) {
      regionen.push({ id: map.id, x: 0, z: 0, r: map.size / 2 - 8 });
    }
    const sperrlinien = [
      ...(map.paths ?? []).map((p) => ({ points: p.points, width: p.width })),
      ...(map.rivers ?? []).map((p) => ({ points: p.points, width: p.width })),
    ];
    return this.verteilen(regionen, { sperrlinien, ...opt });
  }

  /**
   * Knoten deterministisch in Regionen verteilen (Seed + Regions-ID +
   * Art bestimmen jede Position). Nicht auf Sperrlinien (Wege/Flüsse),
   * nicht in der Regionsmitte, Mindestabstand untereinander.
   * Knoten, die nach 60 Versuchen keinen freien Platz finden, entfallen
   * (gezählt in der Meldung, nicht still).
   */
  verteilen(regionen: SammelRegion[], opt: SammelOptionen = {}): { anzahl: number; meldung: string } {
    this.leeren();
    if (opt.hoeheBei) this.hoeheBei = opt.hoeheBei;
    const seed = opt.seed ?? 1337;
    const mindest = opt.mindestAbstand ?? 7;
    const mitteFrei = opt.mitteFreiRadius ?? 14;
    const sperrlinien = opt.sperrlinien ?? [];
    let entfallen = 0;

    const aufSperrlinie = (x: number, z: number): boolean => {
      for (const linie of sperrlinien) {
        const frei = linie.width / 2 + 2.5;
        for (let i = 0; i + 1 < linie.points.length; i++) {
          const a = linie.points[i], b = linie.points[i + 1];
          if (abstandZuStrecke(x, z, a.x, a.z, b.x, b.z) < frei) return true;
        }
      }
      return false;
    };

    for (const region of regionen) {
      const arten = region.arten ?? standardArten(region.id);
      for (const [art, anzahl] of Object.entries(arten) as [KnotenArt, number][]) {
        const rng = rngAus(seed ^ hashText(`${region.id}:${art}`));
        for (let i = 0; i < anzahl; i++) {
          let platz: { x: number; z: number } | null = null;
          for (let versuch = 0; versuch < 60 && !platz; versuch++) {
            // Gleichmäßig in der Scheibe, äußere 8 % bleiben frei (Rand).
            const winkel = rng() * Math.PI * 2;
            const radius = Math.sqrt(rng()) * region.r * 0.92;
            const x = region.x + Math.cos(winkel) * radius;
            const z = region.z + Math.sin(winkel) * radius;
            if (Math.hypot(x - region.x, z - region.z) < mitteFrei) continue;
            if (aufSperrlinie(x, z)) continue;
            let zuNah = false;
            for (const k of this.knoten.values()) {
              if (Math.hypot(k.x - x, k.z - z) < mindest) { zuNah = true; break; }
            }
            if (!zuNah) platz = { x, z };
          }
          if (!platz) { entfallen++; continue; }
          const id = `sammel-${region.id}-${art}-${i}`;
          this.knoten.set(id, {
            id, art, regionId: region.id,
            x: platz.x, y: this.hoeheBei(platz.x, platz.z), z: platz.z,
            yaw: rng() * Math.PI * 2,
            skala: 0.85 + rng() * 0.45,
            restTreffer: KNOTEN_DEFS[art].treffer,
            bereit: true, respawnRest: 0,
          });
        }
      }
    }
    this.meshesAufbauen();
    const anzahl = this.knoten.size;
    return {
      anzahl,
      meldung: `${anzahl} Sammel-Knoten verteilt`
        + (entfallen ? ` (${entfallen} ohne freien Platz entfallen).` : '.'),
    };
  }

  // ---------- Abbau ----------

  knotenListe(): SammelKnoten[] { return [...this.knoten.values()]; }
  knotenInfo(id: string): SammelKnoten | null { return this.knoten.get(id) ?? null; }
  get anzahl(): number { return this.knoten.size; }

  /** Nächster bereiter Knoten für die E-Interaktion (null = keiner nah). */
  naechsterKnoten(pos: { x: number; z: number }, maxDist = 3.2): SammelKnoten | null {
    let bester: SammelKnoten | null = null;
    let besteDist = maxDist;
    for (const k of this.knoten.values()) {
      if (!k.bereit) continue;
      const d = Math.hypot(k.x - pos.x, k.z - pos.z);
      if (d < besteDist) { besteDist = d; bester = k; }
    }
    return bester;
  }

  /** Hinweistext fürs HUD, z. B. „E: Baum fällen (Axt)“. */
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
      this.instanzAktualisieren(k);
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
        this.instanzAktualisieren(k);
        wiederBereit.push(k.id);
      }
    }
    return wiederBereit;
  }

  // ---------- Darstellung (Instancing) ----------

  /** Bauteile je Art: Geometrie + Farbe + Höhenversatz. Prozedural, eigen. */
  private bauteile(art: KnotenArt): { geo: THREE.BufferGeometry; farbe: number; y: number; s: number; rauheit?: number }[] {
    switch (art) {
      case 'baum': return [
        { geo: new THREE.CylinderGeometry(0.22, 0.34, 2.6, 7), farbe: 0x6b4a2f, y: 1.3, s: 1 },
        { geo: new THREE.ConeGeometry(1.7, 3.6, 8), farbe: 0x3f6b2f, y: 4.2, s: 1 },
        { geo: new THREE.ConeGeometry(1.15, 2.4, 8), farbe: 0x4a7a36, y: 5.9, s: 1 },
      ];
      case 'fels': return [
        { geo: new THREE.DodecahedronGeometry(1.05, 0), farbe: 0x8a8d90, y: 0.65, s: 1 },
      ];
      case 'eisenerz': return [
        { geo: new THREE.DodecahedronGeometry(1.0, 0), farbe: 0x7d7a76, y: 0.6, s: 1 },
        { geo: new THREE.OctahedronGeometry(0.34, 0), farbe: 0xb87333, y: 1.15, s: 1 },
      ];
      case 'kupfererz': return [
        { geo: new THREE.DodecahedronGeometry(1.0, 0), farbe: 0x7d7a76, y: 0.6, s: 1 },
        { geo: new THREE.OctahedronGeometry(0.34, 0), farbe: 0x3fa08a, y: 1.15, s: 1 },
      ];
      case 'golderz': return [
        { geo: new THREE.DodecahedronGeometry(1.0, 0), farbe: 0x6e6a63, y: 0.6, s: 1 },
        { geo: new THREE.OctahedronGeometry(0.36, 0), farbe: 0xf2c230, y: 1.18, s: 1, rauheit: 0.35 },
      ];
      case 'obsidian': return [
        { geo: new THREE.ConeGeometry(0.85, 2.1, 6), farbe: 0x17131f, y: 1.0, s: 1, rauheit: 0.25 },
        { geo: new THREE.ConeGeometry(0.45, 1.3, 6), farbe: 0x241c33, y: 0.6, s: 1, rauheit: 0.25 },
      ];
      case 'schwefel': return [
        { geo: new THREE.DodecahedronGeometry(0.85, 0), farbe: 0x5c5348, y: 0.5, s: 1 },
        { geo: new THREE.OctahedronGeometry(0.42, 0), farbe: 0xe8d33a, y: 1.0, s: 1 },
      ];
      case 'salz': return [
        { geo: new THREE.ConeGeometry(1.05, 1.15, 9), farbe: 0xf4f1e8, y: 0.55, s: 1 },
        { geo: new THREE.OctahedronGeometry(0.3, 0), farbe: 0xffffff, y: 1.2, s: 1, rauheit: 0.4 },
      ];
      case 'lehmgrube': return [
        { geo: new THREE.SphereGeometry(1.15, 10, 7), farbe: 0x9a6b4a, y: 0.12, s: 1 },
      ];
      case 'strohfeld': return [
        { geo: new THREE.ConeGeometry(0.95, 1.5, 8), farbe: 0xd9b95c, y: 0.72, s: 1 },
      ];
    }
  }

  private meshesAufbauen(): void {
    this.meshesEntfernen();
    const nachArt = new Map<KnotenArt, SammelKnoten[]>();
    for (const k of this.knoten.values()) {
      const liste = nachArt.get(k.art) ?? [];
      liste.push(k);
      nachArt.set(k.art, liste);
    }
    for (const [art, liste] of nachArt) {
      for (const teil of this.bauteile(art)) {
        const material = new THREE.MeshStandardMaterial({
          color: teil.farbe, roughness: teil.rauheit ?? 0.9, metalness: 0.0, flatShading: true,
        });
        const mesh = new THREE.InstancedMesh(teil.geo, material, liste.length);
        mesh.castShadow = art === 'baum' || art === 'fels';
        mesh.receiveShadow = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const instanz: InstanzTeil = {
          mesh, knotenIds: liste.map((k) => k.id),
          versatzY: teil.y, skalaFaktor: teil.s,
        };
        liste.forEach((k, i) => mesh.setMatrixAt(i, this.matrixFuer(k, instanz)));
        mesh.instanceMatrix.needsUpdate = true;
        this.gruppe.add(mesh);
        this.teile.push(instanz);
      }
    }
  }

  private matrixFuer(k: SammelKnoten, teil: InstanzTeil): THREE.Matrix4 {
    const s = k.bereit ? k.skala * teil.skalaFaktor : 0; // erschöpft = versteckt
    const m = new THREE.Matrix4();
    m.compose(
      new THREE.Vector3(k.x, k.y + teil.versatzY * k.skala, k.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), k.yaw),
      new THREE.Vector3(s, s, s),
    );
    return m;
  }

  private instanzAktualisieren(k: SammelKnoten): void {
    for (const teil of this.teile) {
      const i = teil.knotenIds.indexOf(k.id);
      if (i < 0) continue;
      teil.mesh.setMatrixAt(i, this.matrixFuer(k, teil));
      teil.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private meshesEntfernen(): void {
    for (const teil of this.teile) {
      this.gruppe.remove(teil.mesh);
      teil.mesh.geometry.dispose();
      (teil.mesh.material as THREE.Material).dispose();
      teil.mesh.dispose();
    }
    this.teile = [];
  }

  private leeren(): void {
    this.meshesEntfernen();
    this.knoten.clear();
  }

  /** Aus der Szene entfernen und GPU-Ressourcen freigeben. */
  dispose(): void {
    this.leeren();
    this.scene.remove(this.gruppe);
  }

  /** Draw Calls der Knoten-Darstellung (fürs PERF-Budget < 150 gesamt). */
  get drawCalls(): number { return this.teile.length; }
}
