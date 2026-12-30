// Auralis Neu – Nachtlicht-Pool ohne Aufploppen (v1.5.0, Strand A).
//
// PROBLEM bisher (main.ts, Logik-Takt): Die 8 Pool-Punktlichter wurden
// jeden Frame auf die 8 nächsten Quellen unter 95 m TELEPORTIERT und mit
// harter Intensität 42·nachtFaktor geschaltet. Folgen: Die 9. Laterne
// ploppt schlagartig an, sobald sie in die Top 8 rutscht (oder eine
// nähere aus den Top 8 fällt); an der 95-m-Grenze springt Licht an/aus;
// beim Laufen wechselt die Zuordnung ständig -> sichtbares Flackern der
// Lichtkegel auf Boden/Wänden. Das emissive Glas leuchtet immer, nur das
// echte Licht poppt – genau der Effekt, den Ronny sieht.
//
// LÖSUNG hier (gleiche 8 Lichter, gleiche Quellen, kein Mehrverbrauch):
//  1. Hysterese: Ein Licht bleibt an seiner Quelle, bis ein Herausforderer
//     deutlich näher ist (Faktor 0,72) oder die Quelle zu weit weg ist.
//  2. Nie teleportieren, solange Intensität > 0: erst ausfaden (0,35 s),
//     dann umziehen, dann einfaden. Kein sichtbarer Sprung.
//  3. Weiche Distanzkurve: volle Stärke bis 55 m, smoothstep-Auslauf bis
//     95 m statt harter Grenze.
//  4. Exponentielles Dämpfen (frame-rate-unabhängig, 1-exp(-dt·k)) für
//     Intensität und Nachtfaktor-Übergang; subtiles Flackern nur bei
//     Feuer-Quellen (deterministisch, ±9 %, kein Strobo), Laternen
//     „atmen“ kaum sichtbar (±1,5 %).
//
// Grafik-Paket nach v1.7.2 (Nacht Laternen warm): warme Quellen werden
// Richtung Bernstein gezogen (Portal-Lila bleibt), der Lichtpool ist
// größer/weicher (30 m, Decay 1,75, Intensität 52) und die Dämmerungs-
// Kurve (nacht^0,8) lässt Laternen früher gegen das Blaugrau tragen.
//
// Integration (Koordinator ersetzt den nachtLichter-Block in main.ts):
//   import { NachtlichtPool } from './engine/nachtlicht';
//   const pool = new NachtlichtPool(scene, 8);
//   pool.setQuellen(lichtQuellen);            // nach Map-Laden
//   pool.update(dt, player.pos, nachtFaktor); // pro Frame
// Quellen-Format wie bisher: {x,y,z,farbe}; optional feuer:true.

import * as THREE from 'three';

export interface LichtQuelle {
  x: number; y: number; z: number; farbe: number;
  /** Feuer/Fackel: leichtes Flackern. Laterne/Teleporter: ruhig. */
  feuer?: boolean;
}

export interface NachtlichtOptionen {
  maxIntensitaet?: number;   // Standard 52 (größerer, weicherer Pool)
  volleWeite?: number;       // volle Stärke bis hier (55 m)
  grenzWeite?: number;       // ab hier aus (95 m, wie bisher)
  hysterese?: number;        // Herausforderer muss um diesen Faktor näher sein (0,72)
  fadeRate?: number;         // Dämpfungs-k für Ein-/Ausfaden (3,5 ≈ 0,6 s sichtbar)
}

/** Bernstein-Zielton für warme Nachtquellen. */
const BERNSTEIN = new THREE.Color(0xff9a2e);

interface Slot {
  licht: THREE.PointLight;
  quelle: LichtQuelle | null;
  /** Ziel-Quelle, auf die nach dem Ausfaden umgezogen wird. */
  wartet: LichtQuelle | null;
  intensitaet: number;
  phase: number;
}

/** Weiche Distanzkurve 1 -> 0 (smoothstep), exportiert für Tests. */
export function distanzFaktor(d: number, volleWeite = 55, grenzWeite = 95): number {
  if (d <= volleWeite) return 1;
  if (d >= grenzWeite) return 0;
  const t = (d - volleWeite) / (grenzWeite - volleWeite);
  return 1 - t * t * (3 - 2 * t);
}

/** Frame-rate-unabhängiges Annähern (Skill-Regel: nie fester Lerp-Faktor). */
export function daempfen(aktuell: number, ziel: number, dt: number, k: number): number {
  return aktuell + (ziel - aktuell) * (1 - Math.exp(-Math.max(0, dt) * k));
}

export class NachtlichtPool {
  private slots: Slot[] = [];
  private quellen: LichtQuelle[] = [];
  private opt: Required<NachtlichtOptionen>;
  private zeit = 0;

  constructor(scene: THREE.Scene, anzahl = 8, optionen: NachtlichtOptionen = {}) {
    this.opt = {
      maxIntensitaet: optionen.maxIntensitaet ?? 52,
      volleWeite: optionen.volleWeite ?? 55,
      grenzWeite: optionen.grenzWeite ?? 95,
      hysterese: optionen.hysterese ?? 0.72,
      fadeRate: optionen.fadeRate ?? 3.5,
    };
    for (let i = 0; i < anzahl; i++) {
      const licht = new THREE.PointLight(0xffa63d, 0, 30, 1.75);
      scene.add(licht);
      this.slots.push({ licht, quelle: null, wartet: null, intensitaet: 0, phase: i * 1.7 });
    }
  }

  /** Quellen setzen (Map-Wechsel): Pool fadet aus und ordnet neu zu. */
  setQuellen(quellen: LichtQuelle[]): void {
    this.quellen = quellen;
    for (const s of this.slots) { s.wartet = null; if (s.quelle && !quellen.includes(s.quelle)) s.quelle = null; }
  }

  /** Diagnose fürs PERF-Overlay/Log. */
  stats(): { aktive: number; quellen: number } {
    return { aktive: this.slots.filter((s) => s.intensitaet > 0.5).length, quellen: this.quellen.length };
  }

  update(dt: number, spielerPos: THREE.Vector3, nachtFaktor: number): void {
    this.zeit += dt;
    const nacht = THREE.MathUtils.clamp(nachtFaktor, 0, 1);
    const { volleWeite, grenzWeite, hysterese, fadeRate, maxIntensitaet } = this.opt;

    // Kandidaten mit Distanz, nur innerhalb der Grenzweite.
    const kandidaten = this.quellen
      .map((q) => ({ q, d: Math.hypot(q.x - spielerPos.x, q.z - spielerPos.z) }))
      .filter((e) => e.d < grenzWeite)
      .sort((a, b) => a.d - b.d);

    // 1) Bestehende Zuordnung behalten (Hysterese), tote Quellen lösen.
    const belegt = new Set<LichtQuelle>();
    for (const s of this.slots) {
      if (!s.quelle) continue;
      const d = Math.hypot(s.quelle.x - spielerPos.x, s.quelle.z - spielerPos.z);
      if (d >= grenzWeite || nacht <= 0.01) { s.wartet = null; /* ausfaden lassen */ }
      else belegt.add(s.quelle);
    }
    // 2) Freie Slots an nächste unbelegte Kandidaten geben; Slots mit
    //    ferner Quelle nur umziehen, wenn Herausforderer deutlich näher.
    const frei = kandidaten.filter((e) => !belegt.has(e.q));
    for (const s of this.slots) {
      const naechster = frei[0];
      if (!s.quelle) {
        if (naechster && nacht > 0.01) { s.wartet = naechster.q; frei.shift(); belegt.add(naechster.q); }
        continue;
      }
      const dEigen = Math.hypot(s.quelle.x - spielerPos.x, s.quelle.z - spielerPos.z);
      if (naechster && dEigen >= grenzWeite) {
        s.wartet = naechster.q; frei.shift(); belegt.add(naechster.q);
      } else if (naechster && naechster.d < dEigen * hysterese
                 && this.slots.every((o) => o === s || o.quelle !== naechster.q)) {
        // Nur der Slot mit der fernsten Quelle gibt nach (ein Umzug pro
        // Herausforderer, kein Ketten-Flackern aller 8 Lichter).
        const fernster = this.slots.reduce((a, b) => {
          const da = a.quelle ? Math.hypot(a.quelle.x - spielerPos.x, a.quelle.z - spielerPos.z) : -1;
          const db = b.quelle ? Math.hypot(b.quelle.x - spielerPos.x, b.quelle.z - spielerPos.z) : -1;
          return db > da ? b : a;
        });
        if (fernster === s) { s.wartet = naechster.q; frei.shift(); belegt.add(naechster.q); }
      }
    }

    // 3) Intensitäten dämpfen; Umzug nur bei (fast) dunklem Slot.
    for (const s of this.slots) {
      if (s.wartet && s.intensitaet < 0.4) {
        s.quelle = s.wartet; s.wartet = null;
        s.licht.position.set(s.quelle.x, s.quelle.y, s.quelle.z);
        s.licht.color.setHex(s.quelle.farbe);
        // Warme Quellen (Laterne/Feuer) Richtung Bernstein ziehen,
        // damit sie gegen die kühle Nacht tragen; kalte Farben
        // (Portal-Lila u. Ä.) bleiben unverändert.
        if (s.licht.color.r > s.licht.color.b) {
          s.licht.color.lerp(BERNSTEIN, 0.32);
        }
      }
      let ziel = 0;
      if (s.quelle && !s.wartet) {
        const d = Math.hypot(s.quelle.x - spielerPos.x, s.quelle.z - spielerPos.z);
        // Dämmerungs-Kurve: Laternen tragen schon in der Dämmerung,
        // nicht erst bei voller Nacht.
        ziel = maxIntensitaet * Math.pow(nacht, 0.8)
          * distanzFaktor(d, volleWeite, grenzWeite);
        if (ziel > 0 && s.quelle.feuer) {
          // Subtiles, deterministisches Flackern (±9 %, zwei Wellen).
          ziel *= 1 + 0.09 * Math.sin(this.zeit * 11 + s.phase)
                     * Math.sin(this.zeit * 4.7 + s.phase * 2.3);
        } else if (ziel > 0) {
          // Laternen atmen kaum sichtbar (±1,5 %, langsam).
          ziel *= 1 + 0.015 * Math.sin(this.zeit * 1.3 + s.phase);
        }
      }
      s.intensitaet = daempfen(s.intensitaet, ziel, dt, fadeRate);
      if (s.intensitaet < 0.02 && ziel === 0) s.intensitaet = 0;
      s.licht.intensity = s.intensitaet;
      // Quelle loslassen, sobald dunkel und kein Umzug ansteht: Slot wird
      // für nähere Quellen frei, ohne dass etwas sichtbar springt.
      if (s.intensitaet === 0 && s.quelle && !s.wartet) {
        const d = Math.hypot(s.quelle.x - spielerPos.x, s.quelle.z - spielerPos.z);
        if (d >= grenzWeite || nacht <= 0.01) s.quelle = null;
      }
    }
  }
}
