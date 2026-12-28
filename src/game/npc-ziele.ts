// Auralis Neu – NPC-Patrouillenziele ohne Hindernis-Treffer (v1.5.0).
// Reine Logik: kein DOM, kein Three.js – in Node testbar.
//
// BUG „Bürgerin Finn am Brunnen“ (Ursache in den Daten, gefunden 2026-12-28):
// Ambient-NPCs werden in main.ts spawnNpcs() als Ring um einen Ortsmittel-
// punkt gesetzt. Erster Ort: ['Bürgerin', 0, 6, 5, patrol 16], Namen der
// Reihe nach Marta/Jonas/Lena/Finn/Greta. Finn (i=3) landet bei
//   a = 3/5·2π, r = 4  ->  Heimat (-2,35 / 2,76), Patrol-Radius 16.
// Der Marktbrunnen steht in welt.json als 'brunnen-1' exakt auf (0,0),
// Katalog-footprint 2,0 m -> Kollisionskreis r=2,0. Finns Heimat ist nur
// 3,63 m vom Brunnenzentrum entfernt, ihre Patrol-Scheibe (r=16 um die
// Heimat) enthält den Brunnen komplett. Das Patrol-Ziel wird in main.ts
// gleichverteilt in der Scheibe gewürfelt – ohne Prüfung, ob das Ziel in
// einem Collider liegt. Landet das Ziel im Brunnen (oder dahinter auf der
// Linie), läuft sie an die Brunnenwand, npcBewegen() sondiert ±35°/±70°
// und drückt sie am Rand entlang, bis nach 14 s die Stuck-Erkennung das
// Ziel aufgibt. Von außen: „Bürgerin Finn klebt minutenlang am Brunnen“.
// Gleiches gilt für jeden NPC, dessen Patrol-Scheibe ein Hindernis
// schneidet (Marktstände, Häuser) – Finn ist nur der sichtbarste Fall,
// weil der Brunnen mitten auf dem Platz steht und sie am nächsten wohnt.
//
// Fix ohne main.ts-Umbau: dieses Modul. Koordinator ersetzt beim Würfeln
// des Patrol-Ziels die Zufalls-Scheibe durch patrolZiel() und gibt die
// Hindernis-Kreise der Umgebung mit (aus CollisionWorld.colliders:
// {x,z,r} bzw. Boxen als umschreibender Kreis). Ziele in Hindernissen
// werden verworfen und neu gewürfelt; nach `versuche` Fehlwürfen kommt
// die Heimat zurück (NPC bleibt stehen statt zu kleben). Zusätzlich
// heimatKorrigieren(): eine Heimat IN einem Hindernis wird radial heraus-
// geschoben (Spawn-Sicherheit für künftige Ambient-Ringe).

export interface HindernisKreis { x: number; z: number; r: number }
export interface Punkt { x: number; z: number }

/** Liegt der Punkt (mit NPC-Radius) in einem Hindernis? */
export function punktBlockiert(p: Punkt, hindernisse: readonly HindernisKreis[],
                               npcRadius = 0.4): HindernisKreis | null {
  for (const h of hindernisse) {
    const dx = p.x - h.x, dz = p.z - h.z;
    const rr = h.r + npcRadius;
    if (dx * dx + dz * dz < rr * rr) return h;
  }
  return null;
}

/**
 * Neues Patrol-Ziel in der Scheibe um `home`, garantiert außerhalb aller
 * Hindernisse. `zufall` ist injizierbar (Tests/Determinismus).
 * Rückgabe: Ziel oder `home` (stehen bleiben), wenn die Scheibe voll ist.
 */
export function patrolZiel(home: Punkt, patrolRadius: number,
                           hindernisse: readonly HindernisKreis[],
                           zufall: () => number = Math.random,
                           versuche = 12, npcRadius = 0.4): Punkt {
  if (!(patrolRadius > 0)) return { ...home };
  // Nur Hindernisse nahe der Scheibe prüfen (billig, auch bei 1485 Objekten).
  const nah = hindernisse.filter((h) =>
    Math.hypot(h.x - home.x, h.z - home.z) < patrolRadius + h.r + npcRadius);
  for (let i = 0; i < versuche; i++) {
    const a = zufall() * Math.PI * 2;
    // sqrt-Verteilung = gleichmäßig über die Fläche statt Klumpen im Zentrum.
    const r = Math.sqrt(zufall()) * patrolRadius;
    const ziel = { x: home.x + Math.sin(a) * r, z: home.z + Math.cos(a) * r };
    if (!punktBlockiert(ziel, nah, npcRadius)) return ziel;
  }
  return { ...home };
}

/**
 * Heimat aus einem Hindernis herausschieben (radial, +0,3 m Luft).
 * Gibt den korrigierten Punkt zurück; unverändert, wenn schon frei.
 */
export function heimatKorrigieren(home: Punkt, hindernisse: readonly HindernisKreis[],
                                  npcRadius = 0.4): Punkt {
  let p = { ...home };
  for (let runde = 0; runde < 4; runde++) {
    const h = punktBlockiert(p, hindernisse, npcRadius);
    if (!h) return p;
    let dx = p.x - h.x, dz = p.z - h.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-6) { dx = 1; dz = 0; } // exakt im Zentrum: nach Osten raus
    const zielD = h.r + npcRadius + 0.3;
    p = { x: h.x + (dx / (d || 1)) * zielD, z: h.z + (dz / (d || 1)) * zielD };
  }
  return p;
}

/** Dokumentierte Finn-Daten (main.ts spawnNpcs + welt.json brunnen-1). */
export const FINN_FALL = {
  name: 'Bürgerin Finn',
  home: { x: -2.351141009169892, z: 2.76393202249979 },
  patrol: 16,
  brunnen: { x: 0, z: 0, r: 2.0 },
} as const;
