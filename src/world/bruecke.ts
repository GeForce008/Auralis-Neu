// Auralis Neu – Brücken-Geometrie (v1.1.6, Brücke komplett neu).
// EINE Quelle für Modell (catalog.ts) UND Begehbarkeit (terrain.groundAt)
// UND Geländer-/Pfeiler-Kollision (catalog-Collider): Deckprofil, Breiten
// und Rampen stehen nur hier, damit sichtbares Deck und Bodenhöhe nie
// auseinanderlaufen (vorher: Steinbrücke war gar kein Deck, Holzbrücke
// hatte eigene Zahlen in terrain.ts).
//
// Lokal: Längsachse Z, Deckmitte z=0, Boden/Basis y=0 (Objekt sitzt auf
// der Terrainhöhe seiner Mitte, meist Flussbett). Das Deck steigt als
// flacher Bogen von deckEndY an den Enden auf deckCrownY in der Mitte,
// dahinter fällt eine Rampe (Uferanschluss) bis rampEndY ab. Alle Maße
// in Metern bei Skalierung s=1; Map-Objekte skalieren wie bisher
// (Salzach-Brücken s=1,7 → Deck ~21 m lang, ~5,8 m breit).

export interface BrueckenSpec {
  /** Halbe Decklänge (Deck von -deckHalfZ bis +deckHalfZ). */
  deckHalfZ: number;
  /** Halbe begehbare Breite (zwischen den Geländern). */
  walkHalfX: number;
  /** Deck-Oberkante am Deckende / in der Mitte (Bogen). */
  deckEndY: number;
  deckCrownY: number;
  /** Rampen-Ende (Uferanschluss): |z| und Höhe dort. */
  rampHalfZ: number;
  rampEndY: number;
  /** Geländer-/Brüstungs-Oberkante über dem Deck. */
  railHeight: number;
}

export const HOLZBRUECKE: BrueckenSpec = {
  deckHalfZ: 6.2,
  walkHalfX: 1.5,
  deckEndY: 1.32,
  deckCrownY: 2.08,
  rampHalfZ: 9.4,
  rampEndY: 0.3,
  railHeight: 1.05,
};

export const STEINBRUECKE: BrueckenSpec = {
  deckHalfZ: 6.6,
  walkHalfX: 1.7,
  deckEndY: 1.58,
  deckCrownY: 2.38,
  rampHalfZ: 10.0,
  rampEndY: 0.32,
  railHeight: 0.95,
};

export function brueckenSpec(type: string): BrueckenSpec | null {
  if (type === 'bruecke') return HOLZBRUECKE;
  if (type === 'steinbruecke') return STEINBRUECKE;
  return null;
}

/** Deck-Oberkante (lokal) an Position z, inkl. Ufer-Rampen. */
export function brueckenDeckY(spec: BrueckenSpec, z: number): number {
  const az = Math.abs(z);
  if (az <= spec.deckHalfZ) {
    const t = az / spec.deckHalfZ;
    return spec.deckEndY + (spec.deckCrownY - spec.deckEndY) * (1 - t * t);
  }
  if (az <= spec.rampHalfZ) {
    const t = (az - spec.deckHalfZ) / (spec.rampHalfZ - spec.deckHalfZ);
    // Weich auslaufende Rampe statt Knick am Deckende.
    const s = t * t * (3 - 2 * t);
    return spec.deckEndY + (spec.rampEndY - spec.deckEndY) * s;
  }
  return spec.rampEndY;
}

/** Steigung des Decks (dy/dz) für geneigte Deck-/Geländer-Segmente. */
export function brueckenDeckSlope(spec: BrueckenSpec, z: number): number {
  const e = 0.05;
  return (brueckenDeckY(spec, z + e) - brueckenDeckY(spec, z - e)) / (2 * e);
}
