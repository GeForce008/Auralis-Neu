// Auralis Neu – Kollision (v0.7.0): Wand-Segmente statt Voll-Kreise.
// Gebäude liefern ColliderSpecs aus dem Katalog (Wände mit Türlücke, Möbel,
// Pfeiler, Zäune); alles andere behält seinen footprint-Kreis. Dadurch kann
// man durch offene Türen in Häuser laufen, Wände/Fenster blockieren exakt
// dort, wo sie sichtbar stehen, und es gibt keine Phantom-Kollisionen mehr
// (früher: Kreis ums ganze Haus, Mauer-Enden waren durchlässig).
// resolve() schiebt eine Position aus allen Körpern heraus (2 Durchläufe,
// damit Ecken nicht klemmen). Ein Grid-Index hält die Prüfung billig,
// auch mit 58 NPCs im 60-Hz-Schritt. Portale sind Trigger.

import * as THREE from 'three';
import { CATALOG, collidersForType } from './catalog';
import type { GameMap, MapPortal } from './mapformat';

export interface Collider {
  x: number; z: number; r: number; id: string;
  /** Welt-Höhen-Spanne (v1.1.6 Brücken), undefined = immer. */
  y0?: number; y1?: number;
}

/** Gedrehte Box in Weltkoordinaten (hw/hd = halbe Breite/Tiefe). */
export interface BoxCollider {
  x: number; z: number; hw: number; hd: number;
  cos: number; sin: number; id: string;
  /** Welt-Höhen-Spanne (v1.1.6 Brücken), undefined = immer. */
  y0?: number; y1?: number;
}

type Body =
  | { kind: 'kreis'; c: Collider }
  | { kind: 'box'; b: BoxCollider };

export interface BuildingInfo {
  id: string;
  type: string;
  name: string;
}

interface Building extends BuildingInfo {
  x: number; z: number; cos: number; sin: number; s: number;
  cx: number; cz: number; hw: number; hd: number; r: number;
}

const CELL = 10; // Grid-Zellgröße in Metern

export class CollisionWorld {
  /** Alle Kreis-Körper (Kompatibilität/Debug). */
  colliders: Collider[] = [];
  /** Alle Box-Körper (Wände, Möbel, Pfeiler). */
  boxes: BoxCollider[] = [];
  private grid = new Map<string, Body[]>();
  private buildings: Building[] = [];
  private zusatz: Body[] = [];
  private halfSize: number;

  /**
   * heightAt: Terrainhöhe für die Welt-Höhe höhenbewusster Collider
   * (Brücken-Geländer/Pfeiler, v1.1.6). Ohne Angabe Basis 0.
   */
  constructor(map: GameMap, heightAt?: (x: number, z: number) => number) {
    this.halfSize = map.size / 2 - 1.2;
    for (const o of map.objects) {
      const entry = CATALOG[o.type];
      if (!entry) continue;
      const specs = collidersForType(o.type);
      if (specs) {
        const cos = Math.cos(o.ry), sin = Math.sin(o.ry);
        for (const sp of specs) {
          // Lokal -> Welt: erst skalieren, dann um Y drehen, dann verschieben
          const lx = sp.x * o.s, lz = sp.z * o.s;
          const wx = o.x + lx * cos + lz * sin;
          const wz = o.z - lx * sin + lz * cos;
          const basisY = (heightAt ? heightAt(o.x, o.z) : 0) + o.y;
          const y0 = sp.y0 !== undefined ? basisY + sp.y0 * o.s : undefined;
          const y1 = sp.y1 !== undefined ? basisY + sp.y1 * o.s : undefined;
          if (sp.r !== undefined) {
            const c: Collider = { x: wx, z: wz, r: sp.r * o.s, id: o.id, y0, y1 };
            this.colliders.push(c);
            this.insert({ kind: 'kreis', c }, wx, wz, c.r);
          } else {
            const ry = o.ry + (sp.ry ?? 0);
            const b: BoxCollider = {
              x: wx, z: wz,
              hw: ((sp.w ?? 0) / 2) * o.s, hd: ((sp.d ?? 0) / 2) * o.s,
              cos: Math.cos(ry), sin: Math.sin(ry), id: o.id, y0, y1,
            };
            this.boxes.push(b);
            // AABB-Radius der gedrehten Box fürs Grid
            const rad = Math.hypot(b.hw, b.hd);
            this.insert({ kind: 'box', b }, wx, wz, rad);
          }
        }
      } else if (entry.footprint > 0) {
        const c: Collider = { x: o.x, z: o.z, r: entry.footprint * o.s, id: o.id };
        this.colliders.push(c);
        this.insert({ kind: 'kreis', c }, c.x, c.z, c.r);
      }
      if (entry.enterable && entry.raum) {
        this.buildings.push({
          id: o.id, type: o.type, name: entry.name,
          x: o.x, z: o.z, cos: Math.cos(o.ry), sin: Math.sin(o.ry), s: o.s,
          cx: entry.raum.cx ?? 0, cz: entry.raum.cz ?? 0,
          hw: (entry.raum.w ?? 0) / 2, hd: (entry.raum.d ?? 0) / 2,
          r: entry.raum.r ?? 0,
        });
      }
    }
  }

  private insert(body: Body, x: number, z: number, rad: number): void {
    // In alle Zellen eintragen, die der Körper (+ Spielerradius) berührt
    const reach = rad + 0.7;
    const x0 = Math.floor((x - reach) / CELL), x1 = Math.floor((x + reach) / CELL);
    const z0 = Math.floor((z - reach) / CELL), z1 = Math.floor((z + reach) / CELL);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = `${gx},${gz}`;
        const arr = this.grid.get(key);
        if (arr) arr.push(body);
        else this.grid.set(key, [body]);
      }
    }
  }

  /** Zusatz-Boxen (Spieler-Basis) ersetzen: alte aus Grid entfernen, neue einfügen. */
  setzeZusatzBoxen(boxes: BoxCollider[]): void {
    for (const body of this.zusatz) {
      for (const arr of this.grid.values()) {
        const i = arr.indexOf(body); if (i >= 0) arr.splice(i, 1);
      }
    }
    this.zusatz = boxes.map((b) => ({ kind: 'box' as const, b }));
    for (const body of this.zusatz) {
      const b = (body as { b: BoxCollider }).b;
      this.insert(body, b.x, b.z, Math.hypot(b.hw, b.hd));
    }
  }

  /** Schiebt pos (x/z) aus Kollisionen + Map-Grenze heraus. Gibt true zurück, wenn korrigiert. */
  resolve(pos: THREE.Vector3, radius: number): boolean {
    let moved = false;
    const key = `${Math.floor(pos.x / CELL)},${Math.floor(pos.z / CELL)}`;
    const bodies = this.grid.get(key);
    if (bodies) {
      for (let pass = 0; pass < 2; pass++) {
        for (const body of bodies) {
          // Höhenbewusst (Brücken): Füße deutlich unter/über der Spanne
          // = keine Kollision (unter der Brücke durch, auf dem Deck
          // nicht am Pfeiler hängen). 0,55 m Toleranz = Stufe/Rampe.
          const spanne = body.kind === 'kreis' ? body.c : body.b;
          if (spanne.y0 !== undefined && spanne.y1 !== undefined
            && (pos.y < spanne.y0 - 0.55 || pos.y > spanne.y1)) continue;
          if (body.kind === 'kreis') {
            const c = body.c;
            const dx = pos.x - c.x, dz = pos.z - c.z;
            const min = c.r + radius;
            const d2 = dx * dx + dz * dz;
            if (d2 < min * min) {
              const d = Math.sqrt(d2) || 0.001;
              const push = min - d;
              pos.x += (dx / d) * push;
              pos.z += (dz / d) * push;
              moved = true;
            }
          } else if (this.resolveBox(pos, radius, body.b)) {
            moved = true;
          }
        }
      }
    }
    const cl = THREE.MathUtils.clamp;
    const nx = cl(pos.x, -this.halfSize, this.halfSize);
    const nz = cl(pos.z, -this.halfSize, this.halfSize);
    if (nx !== pos.x || nz !== pos.z) moved = true;
    pos.x = nx; pos.z = nz;
    return moved;
  }

  /** Kreis gegen gedrehte Box: nächsten Punkt suchen, entlang Normale schieben. */
  private resolveBox(pos: THREE.Vector3, radius: number, b: BoxCollider): boolean {
    // In Box-lokale Koordinaten (Inverse der Y-Drehung)
    const dx = pos.x - b.x, dz = pos.z - b.z;
    const lx = dx * b.cos - dz * b.sin;
    const lz = dx * b.sin + dz * b.cos;
    const qx = THREE.MathUtils.clamp(lx, -b.hw, b.hw);
    const qz = THREE.MathUtils.clamp(lz, -b.hd, b.hd);
    let pushX: number, pushZ: number;
    if (qx === lx && qz === lz) {
      // Mittelpunkt steckt in der Box: über die kürzeste Seite heraus
      const penX = b.hw - Math.abs(lx), penZ = b.hd - Math.abs(lz);
      if (penX < penZ) {
        pushX = (lx >= 0 ? 1 : -1) * (penX + radius);
        pushZ = 0;
      } else {
        pushX = 0;
        pushZ = (lz >= 0 ? 1 : -1) * (penZ + radius);
      }
    } else {
      const ex = lx - qx, ez = lz - qz;
      const d2 = ex * ex + ez * ez;
      if (d2 >= radius * radius) return false;
      const d = Math.sqrt(d2) || 0.001;
      const push = (radius - d) / d;
      pushX = ex * push;
      pushZ = ez * push;
    }
    // Schub zurück in Weltkoordinaten drehen
    pos.x += pushX * b.cos + pushZ * b.sin;
    pos.z += -pushX * b.sin + pushZ * b.cos;
    return true;
  }

  /**
   * Steht die Position in einem betretbaren Gebäude? Für Kamera-Enge,
   * Sound-Dämpfung und HUD-Hinweise in main.ts (v0.7.0 Teil D).
   * margin: zusätzlicher Rand in Metern (z. B. 0,5 für „fast drinnen“).
   */
  insideAt(pos: THREE.Vector3, margin = 0): BuildingInfo | null {
    for (const b of this.buildings) {
      const dx = (pos.x - b.x) / b.s, dz = (pos.z - b.z) / b.s;
      if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
      const lx = dx * b.cos - dz * b.sin - b.cx;
      const lz = dx * b.sin + dz * b.cos - b.cz;
      const m = margin / b.s;
      const drin = b.r > 0
        ? Math.hypot(lx, lz) < b.r + m
        : Math.abs(lx) < b.hw + m && Math.abs(lz) < b.hd + m;
      if (drin) return { id: b.id, type: b.type, name: b.name };
    }
    return null;
  }

  /** Anzahl betretbarer Gebäude auf der Map (Log/Debug). */
  get buildingCount(): number {
    return this.buildings.length;
  }

  /** Nächstes Portal innerhalb des Trigger-Radius, sonst null. */
  portalNear(pos: THREE.Vector3, portals: MapPortal[], radius = 3.2): MapPortal | null {
    let best: MapPortal | null = null, bestD = radius;
    for (const p of portals) {
      const d = Math.hypot(pos.x - p.x, pos.z - p.z);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }
}
