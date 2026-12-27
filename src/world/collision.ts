// Auralis Neu – Kollision: Kreise aus Katalog-Fußabdruck × Skalierung.
// resolve() schiebt eine Position aus allen Kreisen heraus (2 Durchläufe,
// damit Ecken zwischen zwei Objekten nicht klemmen). Portale sind Trigger.

import * as THREE from 'three';
import { CATALOG } from './catalog';
import type { GameMap, MapPortal } from './mapformat';

export interface Collider { x: number; z: number; r: number; id: string }

export class CollisionWorld {
  colliders: Collider[] = [];
  private halfSize: number;

  constructor(map: GameMap) {
    this.halfSize = map.size / 2 - 1.2;
    for (const o of map.objects) {
      const entry = CATALOG[o.type];
      if (!entry || entry.footprint <= 0) continue;
      this.colliders.push({ x: o.x, z: o.z, r: entry.footprint * o.s, id: o.id });
    }
  }

  /** Schiebt pos (x/z) aus Kollisionen + Map-Grenze heraus. Gibt true zurück, wenn korrigiert. */
  resolve(pos: THREE.Vector3, radius: number): boolean {
    let moved = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders) {
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const min = c.r + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2) || 0.001;
          const push = (min - d);
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
          moved = true;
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
