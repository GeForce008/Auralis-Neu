// Auralis Neu – Hausbau / Spieler-Basis (v1.0.0, Strang B)
//
// Bauen nur auf dem eigenen Grundstück (markierte Zone), im Bau-Modus
// mit Ghost-Vorschau (grün = gültig, rot = ungültig + Grund).
// Bauteile: Boden, Wand, Wand mit Fenster, Tür, Dach, Treppe und
// Möbel (Tisch, Bett, Truhe, Werkbank, Kamin, Zaun) – alle mit
// Materialkosten. Verbrauch: erst Inventar, dann Hauslager
// (materialVerbrauchen aus lager.ts). Entfernen gibt die Hälfte zurück.
//
// Darstellung: Alle platzierten Teile werden zu EINEM Mesh gemerged
// (Vertex-Farben, prozedurale Boxen/Zylinder/Prismen, keine fremden
// Assets) => 1 Draw Call für die ganze Basis, egal wie groß.
// Dazu Ghost (1) und Grundstücks-Markierung (2) im Bau-Modus.
//
// Kollision: kollisionSegmente() liefert BoxCollider im Format von
// src/world/collision.ts (Wände/Zaun/Möbel blockieren, Tür hat eine
// echte Lücke, Boden/Dach/Treppe blockieren nicht). Der Parent hängt
// sie an die CollisionWorld (siehe Integrations-Bericht).
//
// Serialisierung ist Firebase-tauglich (reines JSON, versioniert).

import * as THREE from 'three';
import {
  materialName, materialPruefen, materialVerbrauchen, kostenText,
  type InventarSchnittstelle, type Kosten, type Fehlbestand,
} from './lager';
import type { BoxCollider } from '../world/collision';

export type BauteilArt =
  | 'boden' | 'wand' | 'wandFenster' | 'tuer' | 'dach' | 'treppe'
  | 'tisch' | 'bett' | 'truhe' | 'werkbank' | 'kamin' | 'zaun';

export interface BauteilDef {
  name: string;
  kosten: Kosten;
  /** Fußabdruck in Metern (Breite x Tiefe), Höhe. Raster ist 1 m. */
  breite: number; tiefe: number; hoehe: number;
  /** Darf nur auf Wänden sitzen (Dach). */
  brauchtWand?: boolean;
}

export const BAUTEILE: Record<BauteilArt, BauteilDef> = {
  boden:      { name: 'Boden',          kosten: { holz: 4, stein: 2 },              breite: 2,   tiefe: 2,   hoehe: 0.2 },
  wand:       { name: 'Wand',           kosten: { holz: 6, lehm: 2 },               breite: 2,   tiefe: 0.18, hoehe: 2.4 },
  wandFenster:{ name: 'Wand mit Fenster', kosten: { holz: 6, lehm: 2, stein: 1 },   breite: 2,   tiefe: 0.18, hoehe: 2.4 },
  tuer:       { name: 'Tür',            kosten: { holz: 8, eisenerz: 1 },           breite: 2,   tiefe: 0.18, hoehe: 2.4 },
  // Fußabdruck 2x2 (Raster), das sichtbare Prisma hat 2,3 m Überstand –
  // sonst würden Nachbar-Dächer als Überlappung abgelehnt.
  dach:       { name: 'Dach',           kosten: { holz: 6, stroh: 6 },              breite: 2,   tiefe: 2,   hoehe: 1.1, brauchtWand: true },
  treppe:     { name: 'Treppe',         kosten: { holz: 8, stein: 2 },              breite: 1.6, tiefe: 2,   hoehe: 2.0 },
  tisch:      { name: 'Tisch',          kosten: { holz: 4 },                        breite: 1.4, tiefe: 0.8, hoehe: 0.8 },
  bett:       { name: 'Bett',           kosten: { holz: 6, stroh: 4 },              breite: 1,   tiefe: 2,   hoehe: 0.6 },
  truhe:      { name: 'Truhe',          kosten: { holz: 5, eisenerz: 1 },           breite: 1,   tiefe: 0.6, hoehe: 0.7 },
  werkbank:   { name: 'Werkbank',       kosten: { holz: 6, stein: 2, eisenerz: 2 }, breite: 1.6, tiefe: 0.8, hoehe: 1.0 },
  kamin:      { name: 'Kamin',          kosten: { stein: 10, lehm: 4 },             breite: 1.2, tiefe: 0.8, hoehe: 2.4 },
  zaun:       { name: 'Zaun',           kosten: { holz: 3 },                        breite: 2,   tiefe: 0.14, hoehe: 1.1 },
};
export const BAUTEIL_ARTEN = Object.keys(BAUTEILE) as BauteilArt[];

/** Grundstück der Spieler-Basis (Mitte, Größe, Drehung, Bodenhöhe). */
export interface Grundstueck {
  id: string;
  x: number; z: number;
  breite: number; tiefe: number;
  yaw: number;
  /** Bodenhöhe am Grundstück (Parent: terrain.heightAt der Mitte). */
  hoehe: number;
}

export interface BauTeil {
  id: string;
  art: BauteilArt;
  x: number; y: number; z: number;
  yaw: number;
}

export interface VorschauErgebnis {
  gueltig: boolean;
  /** Gründe, warum nicht (leer wenn gültig) – deutsch, HUD-tauglich. */
  gruende: string[];
  art: BauteilArt;
  x: number; y: number; z: number; yaw: number;
  kosten: Kosten;
  /** true/false wenn Materialquellen gesetzt sind, sonst null. */
  bezahlbar: boolean | null;
  fehlend: Fehlbestand[];
}

export interface BauErgebnis {
  ok: boolean;
  meldung: string;
  teil?: BauTeil;
  /** Beim Entfernen zurückgegebenes Material. */
  rueckgabe?: { id: string; anzahl: number }[];
  fehlend?: Fehlbestand[];
}

/** Serialisierte Basis für Firebase (Charakterstand). */
export interface BasisStand {
  version: 1;
  grundstueck: Grundstueck | null;
  teile: BauTeil[];
  naechsteId: number;
}

export interface BauOptionen {
  /** Kreativ-Modus: Platzieren ohne Material (Standard aus). */
  kreativ?: boolean;
  /** Obergrenze platzierter Teile (Standard 400). */
  maxTeile?: number;
}

const RASTER = 1;            // Snap-Raster in Metern (grundstücks-lokal)
const YAW_SCHRITT = Math.PI / 4; // Drehung in 45°-Schritten
const UEBERLAPP_TOLERANZ = 0.12; // Ecken von Wänden dürfen sich berühren

// ---------- Geometrie-Bausteine (lokal, Ursprung = Fußabdruck-Mitte, y=0 unten) ----------

interface Stueck { geo: THREE.BufferGeometry; farbe: number }

function box(b: number, h: number, t: number, x: number, y: number, z: number, farbe: number, ry = 0): Stueck {
  const geo = new THREE.BoxGeometry(b, h, t);
  if (ry) geo.rotateY(ry);
  geo.translate(x, y, z);
  return { geo, farbe };
}
function zylinder(rOben: number, rUnten: number, h: number, x: number, y: number, z: number, farbe: number): Stueck {
  const geo = new THREE.CylinderGeometry(rOben, rUnten, h, 9);
  geo.translate(x, y, z);
  return { geo, farbe };
}
/** Dach-Prisma: First entlang X, Traufe an ±Z. */
function prisma(b: number, h: number, t: number, farbe: number): Stueck {
  const hb = b / 2, ht = t / 2;
  // Ecken: A(-hb,0,-ht) B(hb,0,-ht) C(hb,0,ht) D(-hb,0,ht) E(-hb,h,0) F(hb,h,0)
  const A = [-hb, 0, -ht], B = [hb, 0, -ht], C = [hb, 0, ht], D = [-hb, 0, ht];
  const E = [-hb, h, 0], F = [hb, h, 0];
  const flaechen = [
    [A, B, F, A, F, E],       // Nordseite
    [C, D, E, C, E, F],       // Südseite
    [D, A, E],                // Giebel West
    [B, C, F],                // Giebel Ost
    [A, D, C, A, C, B],       // Unterseite
  ];
  const pos: number[] = [];
  for (const f of flaechen) for (const v of f) pos.push(v[0], v[1], v[2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return { geo, farbe };
}

const FARBE = {
  holzHell: 0xa97c50, holzDunkel: 0x6b4a2f, putz: 0xe6dcc4, stein: 0x8a8d90,
  steinDunkel: 0x5f6266, stroh: 0xc9a94e, stoff: 0x7a3b3b, stoffHell: 0xe8e2d4,
  eisen: 0x3c4046, dunkel: 0x1c1a18, glas: 0x9fc4d8,
};

/** Prozedurales Mesh je Bauteil als Stücke-Liste (eigene Geometrie). */
function bauteilStuecke(art: BauteilArt): Stueck[] {
  switch (art) {
    case 'boden': return [
      box(2, 0.16, 2, 0, 0.12, 0, FARBE.holzHell),
      box(2.04, 0.1, 0.18, 0, 0.05, -0.93, FARBE.holzDunkel),
      box(2.04, 0.1, 0.18, 0, 0.05, 0.93, FARBE.holzDunkel),
    ];
    case 'wand': return [
      box(2, 2.4, 0.16, 0, 1.2, 0, FARBE.putz),
      box(0.14, 2.4, 0.2, -0.93, 1.2, 0, FARBE.holzDunkel),
      box(0.14, 2.4, 0.2, 0.93, 1.2, 0, FARBE.holzDunkel),
      box(2, 0.14, 0.2, 0, 2.33, 0, FARBE.holzDunkel),
      box(2, 0.14, 0.2, 0, 0.07, 0, FARBE.holzDunkel),
      box(0.12, 2.4, 0.19, 0, 1.2, 0, FARBE.holzDunkel),
    ];
    case 'wandFenster': return [
      box(0.55, 2.4, 0.16, -0.725, 1.2, 0, FARBE.putz),
      box(0.55, 2.4, 0.16, 0.725, 1.2, 0, FARBE.putz),
      box(0.9, 0.9, 0.16, 0, 0.45, 0, FARBE.putz),          // unter Fenster
      box(0.9, 0.5, 0.16, 0, 2.15, 0, FARBE.putz),          // über Fenster
      box(0.86, 0.96, 0.04, 0, 1.4, 0, FARBE.glas),         // Scheibe
      box(0.07, 1.0, 0.2, 0, 1.4, 0, FARBE.holzDunkel),     // Kreuz
      box(0.9, 0.07, 0.2, 0, 1.4, 0, FARBE.holzDunkel),
      box(0.14, 2.4, 0.2, -0.93, 1.2, 0, FARBE.holzDunkel),
      box(0.14, 2.4, 0.2, 0.93, 1.2, 0, FARBE.holzDunkel),
      box(2, 0.14, 0.2, 0, 2.33, 0, FARBE.holzDunkel),
    ];
    case 'tuer': {
      // Rahmen mit echter Öffnung (0,9 m), Blatt offen angeschlagen –
      // so stimmen Bild und Kollision überein (Durchgang ist frei).
      const blatt = new THREE.BoxGeometry(0.88, 2.0, 0.06);
      blatt.translate(0.44, 1.0, 0);
      blatt.rotateY(-1.15);
      blatt.translate(-0.45, 0, 0);
      return [
        box(0.55, 2.4, 0.16, -0.725, 1.2, 0, FARBE.putz),
        box(0.55, 2.4, 0.16, 0.725, 1.2, 0, FARBE.putz),
        box(0.9, 0.35, 0.16, 0, 2.225, 0, FARBE.putz),
        box(0.12, 2.05, 0.22, -0.51, 1.025, 0, FARBE.holzDunkel),
        box(0.12, 2.05, 0.22, 0.51, 1.025, 0, FARBE.holzDunkel),
        box(1.14, 0.12, 0.22, 0, 2.08, 0, FARBE.holzDunkel),
        { geo: blatt, farbe: FARBE.holzHell },
        box(0.14, 2.4, 0.2, -0.93, 1.2, 0, FARBE.holzDunkel),
        box(0.14, 2.4, 0.2, 0.93, 1.2, 0, FARBE.holzDunkel),
      ];
    }
    case 'dach': return [
      prisma(2.3, 1.1, 2.3, FARBE.stroh),
      box(2.34, 0.1, 0.16, 0, 1.08, 0, FARBE.holzDunkel), // Firstbalken
    ];
    case 'treppe': {
      const stuecke: Stueck[] = [];
      for (let i = 0; i < 5; i++) {
        stuecke.push(box(1.6, 0.4 * (i + 1), 0.42, 0, 0.2 * (i + 1), -0.79 + i * 0.4, FARBE.holzHell));
      }
      return stuecke;
    }
    case 'tisch': return [
      box(1.4, 0.08, 0.8, 0, 0.76, 0, FARBE.holzHell),
      box(0.09, 0.72, 0.09, -0.6, 0.36, -0.3, FARBE.holzDunkel),
      box(0.09, 0.72, 0.09, 0.6, 0.36, -0.3, FARBE.holzDunkel),
      box(0.09, 0.72, 0.09, -0.6, 0.36, 0.3, FARBE.holzDunkel),
      box(0.09, 0.72, 0.09, 0.6, 0.36, 0.3, FARBE.holzDunkel),
    ];
    case 'bett': return [
      box(1, 0.28, 2, 0, 0.22, 0, FARBE.holzDunkel),
      box(0.92, 0.18, 1.9, 0, 0.45, 0, FARBE.stoffHell),
      box(0.92, 0.1, 1.25, 0, 0.56, 0.3, FARBE.stoff),
      box(0.7, 0.14, 0.42, 0, 0.58, -0.68, 0xffffff),
      box(1, 0.85, 0.09, 0, 0.42, -0.98, FARBE.holzDunkel),
    ];
    case 'truhe': return [
      box(1, 0.5, 0.6, 0, 0.25, 0, FARBE.holzDunkel),
      box(1.04, 0.18, 0.64, 0, 0.59, 0, FARBE.holzHell),
      box(0.1, 0.7, 0.66, -0.32, 0.35, 0, FARBE.eisen),
      box(0.1, 0.7, 0.66, 0.32, 0.35, 0, FARBE.eisen),
      box(0.16, 0.2, 0.05, 0, 0.45, 0.33, FARBE.eisen),
    ];
    case 'werkbank': return [
      box(1.6, 0.12, 0.8, 0, 0.94, 0, FARBE.holzHell),
      box(0.12, 0.88, 0.12, -0.68, 0.44, -0.28, FARBE.holzDunkel),
      box(0.12, 0.88, 0.12, 0.68, 0.44, -0.28, FARBE.holzDunkel),
      box(0.12, 0.88, 0.12, -0.68, 0.44, 0.28, FARBE.holzDunkel),
      box(0.12, 0.88, 0.12, 0.68, 0.44, 0.28, FARBE.holzDunkel),
      box(0.34, 0.22, 0.3, -0.5, 1.11, 0, FARBE.steinDunkel), // Amboss-Block
      box(0.5, 0.06, 0.34, 0.35, 1.03, 0, FARBE.eisen),       // Werkzeug-Platte
    ];
    case 'kamin': return [
      box(1.2, 2.4, 0.8, 0, 1.2, 0, FARBE.stein),
      box(0.66, 0.72, 0.1, 0, 0.42, 0.37, FARBE.dunkel),      // Feueröffnung
      box(1.36, 0.12, 0.94, 0, 1.12, 0, FARBE.holzDunkel),    // Sims
      box(0.8, 0.7, 0.55, 0, 2.05, 0, FARBE.steinDunkel),     // Schornstein-Ansatz
    ];
    case 'zaun': return [
      box(0.12, 1.1, 0.12, -0.9, 0.55, 0, FARBE.holzDunkel),
      box(0.12, 1.1, 0.12, 0.9, 0.55, 0, FARBE.holzDunkel),
      box(0.1, 0.95, 0.1, 0, 0.48, 0, FARBE.holzDunkel),
      box(2, 0.11, 0.06, 0, 0.92, 0, FARBE.holzHell),
      box(2, 0.11, 0.06, 0, 0.45, 0, FARBE.holzHell),
    ];
  }
}

/** Stücke zu einer Geometrie mergen (Vertex-Farben, optional transformiert). */
function mergeStuecke(stuecke: { stueck: Stueck; matrix?: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const farbe = new THREE.Color();
  for (const { stueck, matrix } of stuecke) {
    const geo = stueck.geo.index ? stueck.geo.toNonIndexed() : stueck.geo.clone();
    if (matrix) geo.applyMatrix4(matrix);
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    farbe.setHex(stueck.farbe);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(farbe.r, farbe.g, farbe.b);
    }
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

// ---------- 2D-Geometrie (Fußabdrücke) ----------

interface Ecke { x: number; z: number }
function ecken(x: number, z: number, breite: number, tiefe: number, yaw: number): Ecke[] {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const hb = breite / 2, ht = tiefe / 2;
  return [[-hb, -ht], [hb, -ht], [hb, ht], [-hb, ht]].map(([lx, lz]) => ({
    x: x + lx * cos + lz * sin,
    z: z - lx * sin + lz * cos,
  }));
}
/** Überlappen zwei gedrehte Rechtecke (SAT) um mehr als die Toleranz? */
function ueberlappt(a: Ecke[], b: Ecke[]): boolean {
  const achsen: Ecke[] = [];
  for (const r of [a, b]) {
    for (let i = 0; i < 2; i++) {
      const dx = r[i + 1].x - r[i].x, dz = r[i + 1].z - r[i].z;
      const l = Math.hypot(dx, dz) || 1;
      achsen.push({ x: -dz / l, z: dx / l });
    }
  }
  for (const achse of achsen) {
    const proj = (r: Ecke[]) => {
      const werte = r.map((e) => e.x * achse.x + e.z * achse.z);
      return [Math.min(...werte), Math.max(...werte)] as const;
    };
    const [aMin, aMax] = proj(a);
    const [bMin, bMax] = proj(b);
    const ueber = Math.min(aMax, bMax) - Math.max(aMin, bMin);
    if (ueber <= UEBERLAPP_TOLERANZ) return false; // getrennt oder nur berührend
  }
  return true;
}
function punktInTeil(px: number, pz: number, teil: BauTeil, rand = 0): boolean {
  const def = BAUTEILE[teil.art];
  const dx = px - teil.x, dz = pz - teil.z;
  const cos = Math.cos(teil.yaw), sin = Math.sin(teil.yaw);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.abs(lx) <= def.breite / 2 + rand && Math.abs(lz) <= def.tiefe / 2 + rand;
}

export class BauSystem {
  readonly gruppe = new THREE.Group();
  private teile: BauTeil[] = [];
  private naechsteId = 1;
  private grundstueck: Grundstueck | null = null;
  private modusAn_ = false;
  private gewaehlt: BauteilArt = 'boden';
  private drehung = 0; // Zusatz-Drehung des Ghosts (45°-Schritte)
  private letzteVorschau: VorschauErgebnis | null = null;
  private inventar: InventarSchnittstelle | null = null;
  private hauslager: InventarSchnittstelle | null = null;
  private kreativ: boolean;
  private maxTeile: number;

  private basisMesh: THREE.Mesh | null = null;
  private ghost: THREE.Mesh | null = null;
  private ghostMaterial: THREE.MeshStandardMaterial;
  private markierung: THREE.Group | null = null;

  constructor(private scene: THREE.Scene, opt: BauOptionen = {}) {
    this.kreativ = opt.kreativ ?? false;
    this.maxTeile = opt.maxTeile ?? 400;
    this.gruppe.name = 'spieler-basis';
    this.ghostMaterial = new THREE.MeshStandardMaterial({
      transparent: true, opacity: 0.55, depthWrite: false,
      color: 0x37d353, roughness: 0.8,
    });
    scene.add(this.gruppe);
  }

  // ---------- Grundstück & Materialquellen ----------

  /** Grundstück setzen/ändern; Markierung wird neu gezeichnet. */
  setGrundstueck(g: Grundstueck | null): void {
    this.grundstueck = g;
    this.markierungAufbauen();
  }
  grundstueckInfo(): Grundstueck | null { return this.grundstueck; }

  /**
   * Materialquellen fürs Bauen: Inventar + (nur in der Basis
   * erreichbares) Hauslager, z. B. aus LagerSystem.hauslagerAlsInventar().
   * Ohne Quellen ist Platzieren nur im Kreativ-Modus möglich.
   */
  setMaterialQuellen(
    inventar: InventarSchnittstelle | null,
    hauslager: InventarSchnittstelle | null,
  ): void {
    this.inventar = inventar;
    this.hauslager = hauslager;
  }
  setKreativ(an: boolean): void { this.kreativ = an; }

  // ---------- Bau-Modus ----------

  modusAn(): void {
    this.modusAn_ = true;
    if (this.markierung) this.markierung.visible = true;
    this.ghostAufbauen();
  }
  modusAus(): void {
    this.modusAn_ = false;
    this.letzteVorschau = null;
    if (this.ghost) this.ghost.visible = false;
    if (this.markierung) this.markierung.visible = false;
  }
  istModusAn(): boolean { return this.modusAn_; }

  teilWaehlen(art: BauteilArt): void {
    this.gewaehlt = art;
    if (this.modusAn_) this.ghostAufbauen();
  }
  gewaehltesTeil(): BauteilArt { return this.gewaehlt; }
  /** Nächstes Bauteil in der Liste (für Tab/Mausrad), gibt die Art zurück. */
  naechstesTeil(): BauteilArt {
    const i = BAUTEIL_ARTEN.indexOf(this.gewaehlt);
    this.teilWaehlen(BAUTEIL_ARTEN[(i + 1) % BAUTEIL_ARTEN.length]);
    return this.gewaehlt;
  }
  /** Ghost um 45° drehen (Taste R), schritte = ±1. */
  drehen(schritte = 1): void {
    this.drehung = ((this.drehung + schritte * YAW_SCHRITT) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  }
  kostenFuer(art: BauteilArt): Kosten { return { ...BAUTEILE[art].kosten }; }

  // ---------- Vorschau / Platzieren / Entfernen ----------

  /**
   * Ghost an Zielposition zeigen. pos = Zielpunkt des Spielers
   * (z. B. Spielerpos + Blickrichtung × 3, y = Gelände-/Zielhöhe),
   * yaw = Blickrichtung. Position rastet aufs 1-m-Raster des
   * Grundstücks, Drehung auf 45° (+ R-Drehung). Gibt Gültigkeit,
   * Gründe, Kosten und Bezahlbarkeit zurück (fürs HUD).
   */
  vorschau(pos: { x: number; y: number; z: number }, yaw: number): VorschauErgebnis {
    const art = this.gewaehlt;
    const def = BAUTEILE[art];
    const gruende: string[] = [];
    let x = pos.x, z = pos.z;
    let teilYaw = Math.round((yaw + this.drehung) / YAW_SCHRITT) * YAW_SCHRITT;

    if (!this.modusAn_) gruende.push('Bau-Modus ist aus.');
    if (!this.grundstueck) gruende.push('Kein Grundstück festgelegt.');
    if (this.teile.length >= this.maxTeile) gruende.push(`Basis ist voll (${this.maxTeile} Teile).`);

    if (this.grundstueck) {
      const g = this.grundstueck;
      // Welt -> grundstücks-lokal, aufs Raster, zurück in die Welt.
      const dx = pos.x - g.x, dz = pos.z - g.z;
      const cos = Math.cos(g.yaw), sin = Math.sin(g.yaw);
      let lx = dx * cos - dz * sin;
      let lz = dx * sin + dz * cos;
      lx = Math.round(lx / RASTER) * RASTER;
      lz = Math.round(lz / RASTER) * RASTER;
      x = g.x + lx * cos + lz * sin;
      z = g.z - lx * sin + lz * cos;
      teilYaw = g.yaw + Math.round((yaw + this.drehung - g.yaw) / YAW_SCHRITT) * YAW_SCHRITT;

      // Alle Fußabdruck-Ecken müssen im Grundstück liegen.
      for (const e of ecken(x, z, def.breite, def.tiefe, teilYaw)) {
        const ex = e.x - g.x, ez = e.z - g.z;
        const elx = ex * cos - ez * sin;
        const elz = ex * sin + ez * cos;
        if (Math.abs(elx) > g.breite / 2 + 0.01 || Math.abs(elz) > g.tiefe / 2 + 0.01) {
          gruende.push('Außerhalb deines Grundstücks.');
          break;
        }
      }
    }

    const y = this.zielHoehe(art, x, z, pos.y, gruende);

    // Überlappung mit vorhandenen Teilen (gleiche Höhenlage).
    const meineEcken = ecken(x, z, def.breite, def.tiefe, teilYaw);
    for (const t of this.teile) {
      const td = BAUTEILE[t.art];
      const yUeber = Math.min(y + def.hoehe, t.y + td.hoehe) - Math.max(y, t.y);
      if (yUeber <= 0.05) continue;
      if (ueberlappt(meineEcken, ecken(t.x, t.z, td.breite, td.tiefe, t.yaw))) {
        gruende.push(`Dort steht schon: ${td.name}.`);
        break;
      }
    }

    // Bezahlbarkeit (nur Info fürs HUD; platzieren() prüft verbindlich).
    let bezahlbar: boolean | null = null;
    let fehlend: Fehlbestand[] = [];
    if (this.kreativ) bezahlbar = true;
    else if (this.inventar) {
      const p = materialPruefen(def.kosten, this.inventar, this.hauslager);
      bezahlbar = p.ok;
      fehlend = p.fehlend;
      if (!p.ok) gruende.push(p.meldung);
    }

    const ergebnis: VorschauErgebnis = {
      gueltig: gruende.length === 0, gruende, art,
      x, y, z, yaw: teilYaw, kosten: { ...def.kosten }, bezahlbar, fehlend,
    };
    this.letzteVorschau = ergebnis;

    if (this.ghost && this.modusAn_) {
      this.ghost.visible = true;
      this.ghost.position.set(x, y, z);
      this.ghost.rotation.y = teilYaw;
      this.ghostMaterial.color.setHex(ergebnis.gueltig ? 0x37d353 : 0xd73a31);
    }
    return ergebnis;
  }

  /** Basishöhe eines neuen Teils: Boden/Wand darunter entscheidet. */
  private zielHoehe(art: BauteilArt, x: number, z: number, zielY: number, gruende: string[]): number {
    const bodenHoehe = this.grundstueck?.hoehe ?? 0;
    if (art === 'boden') return bodenHoehe;
    const def = BAUTEILE[art];
    // Stützen unter dem Fußabdruck suchen (Mitte + Ecken, mit Rand).
    const probePunkte = [{ x, z }, ...ecken(x, z, def.breite * 0.7, def.tiefe * 0.7, 0)];
    let besteStuetze: number | null = null;
    for (const t of this.teile) {
      const istWand = t.art === 'wand' || t.art === 'wandFenster' || t.art === 'tuer' || t.art === 'kamin';
      const istBoden = t.art === 'boden';
      if (def.brauchtWand ? !istWand : !(istWand || istBoden)) continue;
      if (!probePunkte.some((p) => punktInTeil(p.x, p.z, t, 0.6))) continue;
      const oberkante = t.y + BAUTEILE[t.art].hoehe;
      // Dach sitzt immer auf der höchsten Wand darunter (Zielhöhe egal,
      // sonst müsste der Spieler exakt auf die Wandoberkante zielen).
      // Andere Teile: nur Stützen bis kurz über Zielhöhe (Etagen-Wahl).
      const erlaubt = def.brauchtWand || oberkante <= zielY + 1.4;
      if (erlaubt && (besteStuetze === null || oberkante > besteStuetze)) {
        besteStuetze = oberkante;
      }
    }
    if (def.brauchtWand && besteStuetze === null) {
      // Mittel-Kachel eines großen Dachs: Nachbar-Dach trägt mit.
      for (const t of this.teile) {
        if (t.art !== 'dach') continue;
        if (Math.hypot(t.x - x, t.z - z) <= 2.15) {
          besteStuetze = t.y;
          break;
        }
      }
    }
    if (def.brauchtWand && besteStuetze === null) {
      gruende.push('Dach braucht Wände darunter.');
      return bodenHoehe + BAUTEILE.wand.hoehe;
    }
    return besteStuetze ?? bodenHoehe;
  }

  /**
   * Teil an der letzten Vorschau-Position platzieren. Verbraucht
   * Material (Inventar vor Hauslager), außer im Kreativ-Modus.
   */
  platzieren(): BauErgebnis {
    const v = this.letzteVorschau;
    if (!this.modusAn_ || !v) {
      return { ok: false, meldung: 'Erst Bau-Modus an und Vorschau zeigen.' };
    }
    if (!v.gueltig) {
      return { ok: false, meldung: v.gruende[0] ?? 'Hier geht das nicht.', fehlend: v.fehlend };
    }
    if (!this.kreativ) {
      if (!this.inventar) {
        return { ok: false, meldung: 'Materialquelle nicht gesetzt (Inventar fehlt).' };
      }
      const verbrauch = materialVerbrauchen(v.kosten, this.inventar, this.hauslager);
      if (!verbrauch.ok) {
        return { ok: false, meldung: verbrauch.meldung, fehlend: verbrauch.fehlend };
      }
    }
    const teil: BauTeil = {
      id: `bau-${this.naechsteId++}`, art: v.art, x: v.x, y: v.y, z: v.z, yaw: v.yaw,
    };
    this.teile.push(teil);
    this.basisAufbauen();
    return {
      ok: true,
      meldung: `${BAUTEILE[v.art].name} gebaut (${kostenText(v.kosten)}).`,
      teil,
    };
  }

  /**
   * Teil entfernen: per ID, per Zielpunkt (nächstes Teil ≤ 2 m) oder
   * ohne Angabe an der letzten Vorschau-Position. Gibt die Hälfte der
   * Kosten zurück (abgerundet) ins Inventar, Rest ins Hauslager.
   */
  entfernen(ziel?: string | { x: number; y: number; z: number }): BauErgebnis {
    let index = -1;
    if (typeof ziel === 'string') {
      index = this.teile.findIndex((t) => t.id === ziel);
    } else {
      const p = ziel ?? this.letzteVorschau;
      if (p) {
        let beste = 2.0;
        this.teile.forEach((t, i) => {
          const d = Math.hypot(t.x - p.x, t.z - p.z) + Math.abs(t.y - p.y) * 0.5;
          if (d < beste) { beste = d; index = i; }
        });
      }
    }
    if (index < 0) return { ok: false, meldung: 'Kein Bauteil zum Entfernen gefunden.' };
    const [teil] = this.teile.splice(index, 1);
    this.basisAufbauen();

    const rueckgabe: { id: string; anzahl: number }[] = [];
    if (!this.kreativ) {
      for (const [id, n] of Object.entries(BAUTEILE[teil.art].kosten)) {
        const zurueck = Math.floor(n / 2);
        if (zurueck <= 0) continue;
        const insInventar = this.inventar?.hinzufuegen(id, zurueck) ?? false;
        const insHaus = !insInventar && (this.hauslager?.hinzufuegen(id, zurueck) ?? false);
        if (insInventar || insHaus) rueckgabe.push({ id, anzahl: zurueck });
      }
    }
    const text = rueckgabe.length
      ? ' Zurück: ' + rueckgabe.map((r) => `${r.anzahl}× ${materialName(r.id)}`).join(', ') + '.'
      : '';
    return { ok: true, meldung: `${BAUTEILE[teil.art].name} entfernt.${text}`, teil, rueckgabe };
  }

  // ---------- Abfragen / Kollision ----------

  teileListe(): BauTeil[] { return [...this.teile]; }
  get anzahlTeile(): number { return this.teile.length; }

  /**
   * Kollisions-Segmente aller Teile als BoxCollider (Format von
   * collision.ts). Wände/Fenster/Zaun/Kamin/Möbel blockieren, die Tür
   * lässt eine 0,9-m-Lücke, Boden/Dach/Treppe blockieren nicht
   * (Treppe: Parent hebt Spieler über treppenHoeheBei() an).
   * Nach jedem platzieren()/entfernen()/laden() neu abholen.
   */
  kollisionSegmente(): BoxCollider[] {
    const segmente: BoxCollider[] = [];
    const box = (t: BauTeil, lx: number, lz: number, breite: number, tiefe: number) => {
      const cos = Math.cos(t.yaw), sin = Math.sin(t.yaw);
      segmente.push({
        x: t.x + lx * cos + lz * sin,
        z: t.z - lx * sin + lz * cos,
        hw: breite / 2, hd: tiefe / 2,
        cos, sin, id: t.id,
      });
    };
    for (const t of this.teile) {
      const def = BAUTEILE[t.art];
      switch (t.art) {
        case 'wand': case 'wandFenster': case 'zaun':
          box(t, 0, 0, def.breite, Math.max(def.tiefe, 0.16));
          break;
        case 'tuer': // zwei Seiten, Mitte (0,9 m) bleibt offen
          box(t, -0.725, 0, 0.55, 0.18);
          box(t, 0.725, 0, 0.55, 0.18);
          break;
        case 'tisch': case 'bett': case 'truhe': case 'werkbank': case 'kamin':
          box(t, 0, 0, def.breite, def.tiefe);
          break;
        case 'boden': case 'dach': case 'treppe':
          break; // begehbar / über Kopfhöhe
      }
    }
    return segmente;
  }

  /**
   * Begehbare Höhe der Basis an (x,z): Boden-Oberkante und Treppen-
   * Stufen. -Infinity, wenn dort kein Basis-Boden ist. Parent:
   * spielerY = max(terrain, bau.begehbareHoeheBei(x, z)).
   */
  begehbareHoeheBei(x: number, z: number): number {
    let hoehe = -Infinity;
    for (const t of this.teile) {
      if (t.art === 'boden' && punktInTeil(x, z, t)) {
        hoehe = Math.max(hoehe, t.y + BAUTEILE.boden.hoehe);
      } else if (t.art === 'treppe' && punktInTeil(x, z, t)) {
        const dx = x - t.x, dz = z - t.z;
        const lz = dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw);
        const stufe = Math.max(0, Math.min(4, Math.floor((lz + 1) / 0.4)));
        hoehe = Math.max(hoehe, t.y + 0.4 * (stufe + 1));
      }
    }
    return hoehe;
  }

  // ---------- Serialisierung (Firebase) ----------

  serialisieren(): BasisStand {
    return {
      version: 1,
      grundstueck: this.grundstueck ? { ...this.grundstueck } : null,
      teile: this.teile.map((t) => ({ ...t })),
      naechsteId: this.naechsteId,
    };
  }

  /**
   * Basis laden (ersetzt die aktuelle). Ungültige Teile werden
   * gemeldet und übersprungen, gültige laden – kein stilles Schlucken.
   */
  laden(stand: unknown): { ok: boolean; meldung: string; fehler: string[] } {
    const fehler: string[] = [];
    if (!stand || typeof stand !== 'object') {
      return { ok: false, meldung: 'Basisstand ist leer oder kaputt – nichts geladen.', fehler: ['kein Objekt'] };
    }
    const s = stand as Partial<BasisStand>;
    if (s.version !== 1) fehler.push(`unbekannte Version: ${String(s.version)}`);
    this.setGrundstueck(s.grundstueck ?? null);
    this.teile = [];
    let maxId = 0;
    for (const roh of s.teile ?? []) {
      const t = roh as Partial<BauTeil>;
      const zahlenOk = [t.x, t.y, t.z, t.yaw].every((n) => typeof n === 'number' && Number.isFinite(n));
      if (!t.id || !t.art || !(t.art in BAUTEILE) || !zahlenOk) {
        fehler.push(`ungültiges Bauteil übersprungen: ${JSON.stringify(roh)}`);
        continue;
      }
      this.teile.push({ id: t.id, art: t.art, x: t.x!, y: t.y!, z: t.z!, yaw: t.yaw! });
      const nr = Number(String(t.id).replace('bau-', ''));
      if (Number.isInteger(nr)) maxId = Math.max(maxId, nr);
    }
    this.naechsteId = Math.max(s.naechsteId ?? 1, maxId + 1);
    this.basisAufbauen();
    return {
      ok: fehler.length === 0,
      meldung: fehler.length === 0
        ? `Basis geladen (${this.teile.length} Teile).`
        : `Basis mit ${fehler.length} Fehler(n) geladen (${this.teile.length} Teile) – Details im Log.`,
      fehler,
    };
  }

  // ---------- Darstellung ----------

  /** Alle Teile zu einem Mesh mergen (1 Draw Call). */
  private basisAufbauen(): void {
    if (this.basisMesh) {
      this.gruppe.remove(this.basisMesh);
      this.basisMesh.geometry.dispose();
      this.basisMesh = null;
    }
    if (this.teile.length === 0) return;
    const stuecke: { stueck: Stueck; matrix: THREE.Matrix4 }[] = [];
    for (const t of this.teile) {
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(t.x, t.y, t.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw),
        new THREE.Vector3(1, 1, 1),
      );
      for (const stueck of bauteilStuecke(t.art)) stuecke.push({ stueck, matrix });
    }
    const geo = mergeStuecke(stuecke);
    for (const s of stuecke) s.stueck.geo.dispose();
    this.basisMesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }),
    );
    this.basisMesh.castShadow = true;
    this.basisMesh.receiveShadow = true;
    this.basisMesh.name = 'basis-gemerged';
    this.gruppe.add(this.basisMesh);
  }

  private ghostAufbauen(): void {
    if (this.ghost) {
      this.gruppe.remove(this.ghost);
      this.ghost.geometry.dispose();
      this.ghost = null;
    }
    const stuecke = bauteilStuecke(this.gewaehlt).map((stueck) => ({ stueck }));
    const geo = mergeStuecke(stuecke);
    for (const s of stuecke) s.stueck.geo.dispose();
    this.ghost = new THREE.Mesh(geo, this.ghostMaterial);
    this.ghost.visible = false;
    this.ghost.renderOrder = 10;
    this.gruppe.add(this.ghost);
  }

  /** Grundstücks-Markierung: durchscheinende Fläche + Randbalken. */
  private markierungAufbauen(): void {
    if (this.markierung) {
      this.gruppe.remove(this.markierung);
      this.markierung.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.markierung = null;
    }
    if (!this.grundstueck) return;
    const g = this.grundstueck;
    const gruppe = new THREE.Group();
    const flaeche = new THREE.Mesh(
      new THREE.PlaneGeometry(g.breite, g.tiefe),
      new THREE.MeshBasicMaterial({
        color: 0x37d353, transparent: true, opacity: 0.13, depthWrite: false,
      }),
    );
    flaeche.rotation.x = -Math.PI / 2;
    flaeche.position.y = 0.06;
    gruppe.add(flaeche);
    const randMaterial = new THREE.MeshBasicMaterial({ color: 0x37d353 });
    const rand = (b: number, t: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b, 0.12, t), randMaterial);
      m.position.set(x, 0.06, z);
      gruppe.add(m);
    };
    rand(g.breite, 0.14, 0, -g.tiefe / 2);
    rand(g.breite, 0.14, 0, g.tiefe / 2);
    rand(0.14, g.tiefe, -g.breite / 2, 0);
    rand(0.14, g.tiefe, g.breite / 2, 0);
    gruppe.position.set(g.x, g.hoehe, g.z);
    gruppe.rotation.y = g.yaw;
    gruppe.visible = this.modusAn_;
    this.markierung = gruppe;
    this.gruppe.add(gruppe);
  }

  /** Draw Calls: Basis (0/1) + Ghost/Markierung nur im Bau-Modus. */
  get drawCalls(): number {
    let n = this.basisMesh ? 1 : 0;
    if (this.modusAn_) n += (this.ghost?.visible ? 1 : 0) + (this.markierung ? 5 : 0);
    return n;
  }

  dispose(): void {
    if (this.basisMesh) this.basisMesh.geometry.dispose();
    if (this.ghost) this.ghost.geometry.dispose();
    this.ghostMaterial.dispose();
    this.setGrundstueck(null);
    this.scene.remove(this.gruppe);
  }
}
