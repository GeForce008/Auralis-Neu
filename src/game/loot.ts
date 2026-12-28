// Auralis Neu – Loot (v1.0.0, Strang A): gewichtete Drops je Gegner-Art/
// Stufe/Boss + Loot-Beam in der Welt (Lichtstrahl + Boden-Glanz +
// schwebendes Symbol in Seltenheitsfarbe, EIN Mesh = 1 Draw Call je Drop).
// Pool-Logik ist rein (Node-testbar), nur LootSystem braucht Three.js.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  RUESTUNG, SELTENHEITEN, WAFFEN, itemDef, type Seltenheit,
} from './items';

export type LootDrop =
  | { art: 'item'; id: string; anzahl: number }
  | { art: 'gold'; betrag: number };

export function dropName(drop: LootDrop): string {
  if (drop.art === 'gold') return `${drop.betrag} Gold`;
  const def = itemDef(drop.id);
  const name = def ? `${def.icon} ${def.name}` : drop.id;
  return drop.anzahl > 1 ? `${name} ×${drop.anzahl}` : name;
}

export function dropSeltenheit(drop: LootDrop): Seltenheit {
  if (drop.art === 'gold') return 'ungewoehnlich';
  return itemDef(drop.id)?.seltenheit ?? 'gewoehnlich';
}

/** Deterministischer Zufall (Tests/Seeds), Rückgabe 0..1. */
export function lootZufall(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gewichtete Auswahl; null bei leerer Liste/Gesamtgewicht 0. */
export function gewichteteWahl<T>(
  eintraege: readonly { wert: T; gewicht: number }[],
  rng: () => number = Math.random,
): T | null {
  let gesamt = 0;
  for (const e of eintraege) if (e.gewicht > 0) gesamt += e.gewicht;
  if (gesamt <= 0) return null;
  let wurf = rng() * gesamt;
  for (const e of eintraege) {
    if (e.gewicht <= 0) continue;
    wurf -= e.gewicht;
    if (wurf < 0) return e.wert;
  }
  return eintraege[eintraege.length - 1].wert;
}

// ---------- Loot-Pool ----------

export type GegnerArt =
  | 'ratte' | 'wolf' | 'spinne' | 'skelett' | 'bandit' | 'wildschwein' | 'sonstige';

/** Gegner-Art aus dem Map-Namen (wie main.ts die Modelle wählt). */
export function gegnerArt(name: string): GegnerArt {
  const n = name.toLowerCase();
  if (n.includes('ratte')) return 'ratte';
  if (n.includes('wolf')) return 'wolf';
  if (n.includes('spinne')) return 'spinne';
  if (n.includes('skelett')) return 'skelett';
  if (n.includes('bandit') || n.includes('räuber') || n.includes('raeuber')) return 'bandit';
  if (n.includes('wildschwein') || n.includes('keiler')) return 'wildschwein';
  return 'sonstige';
}

interface PoolEintrag { id: string; gewicht: number; min: number; max: number }

/** Material-/Verbrauchs-Pool je Art (Ausrüstung wird getrennt gerollt). */
const POOLS: Record<GegnerArt, PoolEintrag[]> = {
  ratte: [
    { id: 'rattenzahn', gewicht: 50, min: 1, max: 2 },
    { id: 'kraeuter', gewicht: 20, min: 1, max: 1 },
    { id: 'brot', gewicht: 15, min: 1, max: 1 },
    { id: 'apfel', gewicht: 15, min: 1, max: 1 },
  ],
  wolf: [
    { id: 'wolfspelz', gewicht: 45, min: 1, max: 1 },
    { id: 'leder', gewicht: 30, min: 1, max: 2 },
    { id: 'knochen', gewicht: 25, min: 1, max: 2 },
  ],
  spinne: [
    { id: 'spinnenseide', gewicht: 55, min: 1, max: 2 },
    { id: 'schwefel', gewicht: 20, min: 1, max: 1 },
    { id: 'kraeuter', gewicht: 25, min: 1, max: 2 },
  ],
  skelett: [
    { id: 'knochen', gewicht: 45, min: 1, max: 3 },
    { id: 'eisenerz', gewicht: 25, min: 1, max: 2 },
    { id: 'obsidian', gewicht: 15, min: 1, max: 1 },
    { id: 'trank', gewicht: 15, min: 1, max: 1 },
  ],
  bandit: [
    { id: 'leder', gewicht: 30, min: 1, max: 2 },
    { id: 'trank', gewicht: 25, min: 1, max: 1 },
    { id: 'kupfererz', gewicht: 20, min: 1, max: 2 },
    { id: 'salz', gewicht: 25, min: 1, max: 3 },
  ],
  wildschwein: [
    { id: 'leder', gewicht: 50, min: 1, max: 2 },
    { id: 'knochen', gewicht: 30, min: 1, max: 2 },
    { id: 'kraeuter', gewicht: 20, min: 1, max: 1 },
  ],
  sonstige: [
    { id: 'holz', gewicht: 30, min: 1, max: 2 },
    { id: 'stein', gewicht: 30, min: 1, max: 2 },
    { id: 'kraeuter', gewicht: 20, min: 1, max: 1 },
    { id: 'trank', gewicht: 20, min: 1, max: 1 },
  ],
};

/** Seltenheits-Gewichte für Ausrüstungs-Drops (Boss verschiebt nach oben). */
const SELTENHEIT_GEWICHT: Record<Seltenheit, number> = {
  gewoehnlich: 55, ungewoehnlich: 70, selten: 34, episch: 10, legendaer: 1.8,
};
const SELTENHEIT_GEWICHT_BOSS: Record<Seltenheit, number> = {
  gewoehnlich: 25, ungewoehnlich: 60, selten: 45, episch: 18, legendaer: 3,
};

export interface LootOptionen {
  boss?: boolean;
  rng?: () => number;
  /** Pity-System: Ausrüstung garantiert (nach mehreren Kills ohne Teil). */
  garantiert?: boolean;
}

/**
 * Drops für einen besiegten Gegner: immer Gold, 1–2 Pool-Items
 * (Boss: 2–3), dazu Ausrüstungs-Chance (normal 18 % + Stufe, Boss 100 %,
 * dann evtl. ein zweites Teil). Ausrüstung nur bis Stufe+2, damit nichts
 * Unbenutzbares fällt – Legendäres bleibt entsprechend selten.
 */
export function lootFuerGegner(name: string, level: number, opts: LootOptionen = {}): LootDrop[] {
  const rng = opts.rng ?? Math.random;
  const boss = opts.boss ?? /hauptmann|leitwolf|boss|könig|koenig/i.test(name);
  const art = gegnerArt(name);
  const drops: LootDrop[] = [];

  const goldBasis = art === 'ratte' ? 4 : art === 'bandit' ? 18 : 9;
  const gold = Math.round(
    (goldBasis * 1.8 + level * 4) * (0.85 + rng() * 0.7) * (boss ? 3.2 : 1),
  );
  drops.push({ art: 'gold', betrag: Math.max(1, gold) });

  const poolWuerfe = boss ? 3 + (rng() < 0.7 ? 1 : 0) : 2 + (rng() < 0.45 ? 1 : 0);
  for (let i = 0; i < poolWuerfe; i++) {
    const eintrag = gewichteteWahl(
      POOLS[art].map((e) => ({ wert: e, gewicht: e.gewicht })), rng,
    );
    if (eintrag) {
      const anzahl = eintrag.min + Math.floor(rng() * (eintrag.max - eintrag.min + 1));
      drops.push({ art: 'item', id: eintrag.id, anzahl });
    }
  }

  const ausruestungChance = boss || opts.garantiert ? 1 : Math.min(0.68, 0.38 + level * 0.025);
  const teile = (rng() < ausruestungChance ? 1 : 0) + (boss && rng() < 0.45 ? 1 : 0);
  const gewichte = boss ? SELTENHEIT_GEWICHT_BOSS : SELTENHEIT_GEWICHT;
  for (let i = 0; i < teile; i++) {
    const kandidaten = [...WAFFEN, ...RUESTUNG].filter((d) => d.level <= level + 2);
    const teil = gewichteteWahl(
      kandidaten.map((d) => ({ wert: d, gewicht: gewichte[d.seltenheit] })), rng,
    );
    if (teil) drops.push({ art: 'item', id: teil.id, anzahl: 1 });
  }
  return drops;
}

// ---------- Loot-Beam in der Welt ----------

export interface LootSystemOptionen {
  /** Wird bei jedem Aufsammeln gerufen (Gold automatisch, Items per E). */
  onAufsammeln?: (drop: LootDrop) => void;
  /** Radius für E-Aufsammeln/Prompt in Metern (Standard 2.6). */
  radius?: number;
  /** Gold wird beim Darüberlaufen in diesem Radius eingesammelt (Standard 1.5). */
  goldRadius?: number;
  /** Sekunden bis ein Drop verschwindet (Standard 180). */
  lebensdauer?: number;
  /** Max. gleichzeitige Drops, älteste verschwinden zuerst (Standard 60). */
  maxDrops?: number;
}

interface AktiverDrop {
  drop: LootDrop;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  alter: number;
  phase: number;
}

function tinted(roh: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  // Oktaeder ist nicht-indiziert, Zylinder/Kreis schon – Merge braucht
  // einheitlich nicht-indizierte Geometrien.
  const geo = roh.index ? roh.toNonIndexed() : roh;
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Beam + Boden-Glanz + schwebendes Symbol als EIN gemergtes Mesh. */
function dropMesh(drop: LootDrop): THREE.Mesh {
  const seltenheit = dropSeltenheit(drop);
  const farbe = drop.art === 'gold' ? 0xffd75e : SELTENHEITEN[seltenheit].farbeHex;
  const rang = SELTENHEITEN[seltenheit].rang;
  const hoehe = 2.4 + rang * 0.65; // Seltenere Drops strahlen höher
  const beam = new THREE.CylinderGeometry(0.1, 0.24, hoehe, 12, 1, true);
  beam.translate(0, hoehe / 2, 0);
  const boden = new THREE.CircleGeometry(0.42 + rang * 0.05, 20);
  boden.rotateX(-Math.PI / 2);
  boden.translate(0, 0.03, 0);
  const ring = new THREE.RingGeometry(0.34 + rang * 0.05, 0.44 + rang * 0.05, 20);
  ring.rotateX(-Math.PI / 2);
  ring.translate(0, 0.045, 0);

  // Schwebendes Symbol je Art: Waffe spitz, Verbrauch rund, Material eckig, Gold Münze.
  let symbol: THREE.BufferGeometry;
  const def = drop.art === 'item' ? itemDef(drop.id) : undefined;
  if (drop.art === 'gold') {
    symbol = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14);
    symbol.rotateX(Math.PI / 2.4);
  } else if (def?.art === 'waffe') {
    symbol = new THREE.OctahedronGeometry(0.2);
    symbol.scale(0.55, 1.7, 0.55);
  } else if (def?.art === 'verbrauch') {
    symbol = new THREE.SphereGeometry(0.16, 12, 10);
  } else if (def?.art === 'ruestung') {
    symbol = new THREE.OctahedronGeometry(0.2);
    symbol.scale(1.15, 1.3, 0.45);
  } else {
    symbol = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    symbol.rotateY(Math.PI / 4);
  }
  symbol.translate(0, 0.62, 0);

  const geo = mergeGeometries(
    [tinted(beam, farbe), tinted(boden, farbe), tinted(ring, farbe), tinted(symbol, farbe)],
    false,
  );
  if (!geo) throw new Error('Loot-Geometrie konnte nicht gemergt werden');
  const mesh = new THREE.Mesh(geo, LootSystem.material);
  mesh.renderOrder = 6;
  return mesh;
}

export class LootSystem {
  /** Geteiltes Material aller Drops (transparent, leuchtet ohne Lichtquelle). */
  static material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.82,
    depthWrite: false, side: THREE.DoubleSide,
  });

  private scene: THREE.Scene;
  private drops: AktiverDrop[] = [];
  private onAufsammeln?: (drop: LootDrop) => void;
  private radius: number;
  private goldRadius: number;
  private lebensdauer: number;
  private maxDrops: number;
  private zeit = 0;

  constructor(scene: THREE.Scene, opts: LootSystemOptionen = {}) {
    this.scene = scene;
    this.onAufsammeln = opts.onAufsammeln;
    this.radius = opts.radius ?? 2.6;
    this.goldRadius = opts.goldRadius ?? 1.5;
    this.lebensdauer = opts.lebensdauer ?? 180;
    this.maxDrops = opts.maxDrops ?? 60;
  }

  get anzahl(): number { return this.drops.length; }
  positionen(): { x:number; z:number; seltenheit:Seltenheit; gold:boolean }[] {
    return this.drops.map(d=>({x:d.pos.x,z:d.pos.z,seltenheit:dropSeltenheit(d.drop),gold:d.drop.art==='gold'}));
  }

  /** Drops um `pos` streuen (kleiner Kreis, damit Beams nicht überlagern). */
  spawn(pos: THREE.Vector3 | { x: number; y: number; z: number }, drops: LootDrop[]): void {
    drops.forEach((drop, i) => {
      const winkel = (i / Math.max(1, drops.length)) * Math.PI * 2 + 0.6;
      const abstand = drops.length > 1 ? 0.55 : 0;
      const p = new THREE.Vector3(
        pos.x + Math.cos(winkel) * abstand,
        pos.y,
        pos.z + Math.sin(winkel) * abstand,
      );
      const mesh = dropMesh(drop);
      mesh.position.copy(p);
      this.scene.add(mesh);
      this.drops.push({ drop, mesh, pos: p, alter: 0, phase: i * 1.37 });
    });
    while (this.drops.length > this.maxDrops) this.entfernen(this.drops[0]);
  }

  /**
   * Pro Frame: Animation, Gold-Auto-Aufsammeln, Ablauf.
   * Rückgabe: nächster Item-Drop in E-Reichweite (für Prompt
   * „E – <Name> aufheben“) oder null.
   */
  update(dt: number, spielerPos: THREE.Vector3 | { x: number; y: number; z: number }): LootDrop | null {
    this.zeit += dt;
    let naechster: AktiverDrop | null = null;
    let naechsterAbstand = this.radius;
    for (const d of [...this.drops]) {
      d.alter += dt;
      if (d.alter > this.lebensdauer) { this.entfernen(d); continue; }
      const abstand = Math.hypot(d.pos.x - spielerPos.x, d.pos.z - spielerPos.z);
      if (d.drop.art === 'gold' && abstand <= this.goldRadius) {
        this.einsammeln(d);
        continue;
      }
      // Schweben + Drehen + sanftes Pulsieren (Symbol hängt im Beam).
      d.mesh.rotation.y = this.zeit * 1.6 + d.phase;
      d.mesh.position.y = d.pos.y + Math.sin(this.zeit * 2.4 + d.phase) * 0.07;
      const puls = 1 + Math.sin(this.zeit * 3 + d.phase) * 0.06;
      d.mesh.scale.set(puls, 1, puls);
      if (d.drop.art === 'item' && abstand < naechsterAbstand) {
        naechster = d;
        naechsterAbstand = abstand;
      }
    }
    return naechster?.drop ?? null;
  }

  /**
   * Nächsten Item-Drop in Reichweite aufsammeln (Taste E).
   * Rückgabe: der Drop (Callback feuert auch) oder null.
   */
  aufsammelnNaechstes(
    spielerPos: THREE.Vector3 | { x: number; y: number; z: number },
  ): LootDrop | null {
    let bester: AktiverDrop | null = null;
    let besterAbstand = this.radius;
    for (const d of this.drops) {
      if (d.drop.art !== 'item') continue;
      const abstand = Math.hypot(d.pos.x - spielerPos.x, d.pos.z - spielerPos.z);
      if (abstand < besterAbstand) { bester = d; besterAbstand = abstand; }
    }
    if (!bester) return null;
    const drop = bester.drop;
    this.einsammeln(bester);
    return drop;
  }

  /** Alle Drops entfernen (Map-Wechsel/Dispose). Material bleibt geteilt. */
  leeren(): void {
    for (const d of [...this.drops]) this.entfernen(d);
  }

  dispose(): void {
    this.leeren();
  }

  private einsammeln(d: AktiverDrop): void {
    this.entfernen(d);
    this.onAufsammeln?.(d.drop);
  }

  private entfernen(d: AktiverDrop): void {
    this.scene.remove(d.mesh);
    d.mesh.geometry.dispose();
    this.drops = this.drops.filter((x) => x !== d);
  }
}
