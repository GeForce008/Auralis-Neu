// Auralis Neu – Distanz-Gating für Figuren/Objekte (v0.7.0 Teil C,
// Performance). Nur Spiel. Reine Helfer ohne eigenen Zustand: main.ts
// ruft sie im Sichtbarkeits-Takt (alle ~0,3 s) auf und spart damit
// Draw Calls in der Stadt, ohne dass etwas sichtbar verschwindet:
//   - Figuren erst ab Sichtweite komplett aus (Nebel deckt den Rand),
//   - Namensschild/HP-Balken (je 1 Sprite-Draw-Call) nur in Lesedistanz,
//   - HP-Balken optional nur, wenn er gebraucht wird (beschädigt/Kampf),
//   - Schattenwurf nur in der Nähe der Schattenkamera (±46 m).
//
// Einbindung (main.ts, ersetzt die bisherige Inline-Schleife):
//   import { npcDistanzGating } from './engine/sichtbarkeit';
//   npcDistanzGating(npcs, player.pos);   // npcs: {group,pos,alive}[]
// Optional je NPC `hpSichtbar: boolean` mitgeben (z. B. hp < maxHp),
// dann bleibt der HP-Balken bei voller Gesundheit unsichtbar.

import * as THREE from 'three';

export interface GatingEintrag {
  group: THREE.Group;
  pos: THREE.Vector3;
  alive?: boolean;
  /** false = HP-Balken-Sprite verstecken (z. B. volle Gesundheit). */
  hpSichtbar?: boolean;
}

export interface GatingOptionen {
  /** Figuren weiter weg gar nicht zeichnen (Standard 58 m). */
  sichtWeite?: number;
  /** Namensschild/HP nur näher als das (Standard 30 m, lesbar). */
  schildWeite?: number;
  /** Schattenwurf nur näher als das (Standard 52 m ≈ Schattenkamera). */
  schattenWeite?: number;
}

export interface GatingErgebnis {
  sichtbar: number;
  schilder: number;
  /** Geschätzte gesparte Draw Calls gegenüber „alles an“. */
  gespart: number;
}

/**
 * Sichtbarkeit einer Figuren-Liste nach Spielerdistanz schalten.
 * Sprites in der Gruppe gelten als Schild/HP-Balken; der zweite Sprite
 * (HP-Balken, falls vorhanden) folgt zusätzlich `hpSichtbar`.
 * Gibt Zähler fürs PERF-Overlay/Log zurück.
 */
export function npcDistanzGating(
  eintraege: readonly GatingEintrag[],
  spielerPos: THREE.Vector3,
  optionen: GatingOptionen = {},
): GatingErgebnis {
  const sichtWeite = optionen.sichtWeite ?? 58;
  const schildWeite = optionen.schildWeite ?? 30;
  const schattenWeite = optionen.schattenWeite ?? 52;
  let sichtbar = 0;
  let schilder = 0;
  let gespart = 0;

  for (const e of eintraege) {
    const d = e.pos.distanceTo(spielerPos);
    const vis = e.alive !== false && d < sichtWeite;
    if (e.group.visible !== vis) e.group.visible = vis;
    if (!vis) {
      gespart += zaehleZeichenbar(e.group);
      continue;
    }
    sichtbar++;
    let spriteIndex = 0;
    e.group.traverse((o) => {
      if (o instanceof THREE.Sprite) {
        const istHpBalken = spriteIndex > 0;
        spriteIndex++;
        const soll = d < schildWeite && (!istHpBalken || e.hpSichtbar !== false);
        if (o.visible !== soll) o.visible = soll;
        if (soll) schilder++;
        else gespart++;
      } else if (o instanceof THREE.Mesh) {
        // Schattenwurf nur, wenn die Schattenkamera die Figur erreichen
        // kann. Nur abschalten, was an war – nie ungefragt einschalten
        // (Figuren werfen absichtlich keine Schatten, siehe figures.ts).
        if (o.castShadow && d >= schattenWeite) {
          o.castShadow = false;
          o.userData.schattenGated = true;
          gespart++;
        } else if (!o.castShadow && o.userData.schattenGated === true && d < schattenWeite) {
          o.castShadow = true;
          o.userData.schattenGated = false;
        }
      }
    });
  }
  return { sichtbar, schilder, gespart };
}

function zaehleZeichenbar(group: THREE.Group): number {
  let n = 0;
  group.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) n++;
  });
  return n;
}

/**
 * Generisches Gating für einzelne Gruppen (Portale, Fauna, Deko):
 * sichtbar nur innerhalb `weite` Meter um den Spieler.
 * Gibt zurück, ob die Gruppe jetzt sichtbar ist.
 */
export function distanzGating(
  group: THREE.Object3D,
  pos: THREE.Vector3,
  spielerPos: THREE.Vector3,
  weite: number,
): boolean {
  const vis = pos.distanceTo(spielerPos) < weite;
  if (group.visible !== vis) group.visible = vis;
  return vis;
}

/**
 * Gating mit Hysterese-Band (v1.5.0, gegen Aufploppen an der Grenze):
 * Einschalten erst unter `weite`, Ausschalten erst über `weite + band`.
 * Wer genau auf der Grenze steht/läuft, sieht kein Flackern mehr.
 * Für Laternen-Glow/Portale/Deko; Figuren bleiben bei npcDistanzGating
 * (Nebel deckt dort den Rand). Zustand steckt in group.userData.
 */
export function distanzGatingHysterese(
  group: THREE.Object3D,
  pos: THREE.Vector3,
  spielerPos: THREE.Vector3,
  weite: number,
  band = 8,
): boolean {
  const d = pos.distanceTo(spielerPos);
  const warAn = group.userData.gatingAn === true;
  const an = warAn ? d < weite + band : d < weite;
  group.userData.gatingAn = an;
  if (group.visible !== an) group.visible = an;
  return an;
}
