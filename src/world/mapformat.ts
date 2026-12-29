// Auralis Neu – Map-Format v1 (Vertrag zwischen Spiel, Editor und zweiter KI)
// Siehe MAP-FORMAT.md. Änderungen nur mit Versionserhöhung + Migration.

export interface Vec3 { x: number; y: number; z: number }

export interface MapObject {
  /** Stabile ID, nie wiederverwenden. Format: "<typ>-<laufnummer>" oder UUID. */
  id: string;
  /** Katalog-Typ, siehe src/world/catalog.ts (CATALOG). */
  type: string;
  x: number; y: number; z: number;
  /** Rotation um Y in Radiant. */
  ry: number;
  /** Gleichmäßige Skalierung (1 = Katalog-Standardgröße). */
  s: number;
  /** Optionale Zusatzdaten je Typ (z. B. Farbvariante). */
  props?: Record<string, string | number | boolean>;
}

export interface MapNpc {
  id: string;
  kind: 'haendler' | 'questgeber' | 'wache' | 'gegner' | 'tier';
  name: string;
  x: number; z: number; ry: number;
  level: number;
  /** Patrouillenradius in Metern (0 = steht). */
  patrol?: number;
}

export interface MapPortal {
  id: string;
  x: number; z: number; ry: number;
  label: string;
  /** Ziel-Map-ID (Datei src/maps/<toMap>.json). */
  toMap: string;
  /** Portal-ID in der Ziel-Map, an der man exakt herauskommt. */
  toPortal?: string;
  /** Optionaler Schnellreise-Zielpunkt in derselben Map (v0.4.0). */
  toPoint?: { x: number; z: number; yaw: number };
}

/** Punkt einer Weg-/Flusslinie. y nur bei Flüssen: Wasserhöhe an diesem Punkt. */
export interface MapLinePoint { x: number; z: number; y?: number }

/** Region innerhalb der einen Oberwelt (Grauwacht/Eichenwald/Salzbucht). */
export interface MapRegion {
  id: string;
  name: string;
  art: 'stadt' | 'gebiet' | 'dungeon';
  beschreibung: string;
  /** Reisepunkt / Regionsmitte in Weltkoordinaten. */
  x: number; z: number; yaw: number;
  /** Radius für Regions-Erkennung und Flora-Dichte. */
  r: number;
}

/** Gehweg/Straße als Linie; wird als Band aufs Terrain gelegt und glättet es. */
export interface MapPath {
  id: string;
  name: string;
  kind: 'pflaster' | 'weg' | 'sandweg';
  width: number;
  points: MapLinePoint[];
}

/** Fluss als Linie; gräbt ein Bett ins Terrain, Wasser folgt den Punkt-Höhen. */
export interface MapRiver {
  id: string;
  name: string;
  width: number;
  depth: number;
  points: MapLinePoint[];
}

/** Editor-Bodenpinsel: weicher Kreis, der den Boden dynamisch übermalt (v0.6.0). */
export interface GroundPaint {
  x: number; z: number;
  /** Radius in Metern (Rand läuft weich aus). */
  r: number;
  kind: 'gras' | 'moos' | 'dirt' | 'sand' | 'fels' | 'pflaster';
}

/** Deterministische Flora-Streuung (keine tausend Einzelobjekte in der JSON). */
export interface FloraSettings {
  seed: number;
  /** 0..2, 1 = normal. */
  density: number;
}

/**
 * Terraforming (Editor-Landschaftspinsel): Höhen-Deltas über dem
 * analytischen Noise-Terrain. Sparse Grid: Nur berührte Chunks stehen
 * in der JSON. Ein Chunk deckt HEIGHT_DELTA_CHUNK_CELLS×… Zellen ab und
 * speichert (…+1)² Vertex-Werte (Rand-Vertices sind mit Nachbar-Chunks
 * geteilt und werden beim Malen in allen betroffenen Chunks gleich
 * gehalten). Vertex (ix,iz) liegt bei (-size/2 + ix*cell, -size/2 + iz*cell),
 * dazwischen wird bilinear interpoliert. Spiel und Editor lesen dieselbe
 * Formel (Terrain.deltaAt in src/world/terrain.ts).
 */
export const HEIGHT_DELTA_CHUNK_CELLS = 16;
/** Vertex-Werte je Chunk-Kante (Zellen + 1). */
export const HEIGHT_DELTA_CHUNK_VERTS = HEIGHT_DELTA_CHUNK_CELLS + 1;

export interface HeightDeltaChunk {
  /** Chunk-Index im Grid (Vertex-Bereich cx*16 .. cx*16+16). */
  cx: number; cz: number;
  /** HEIGHT_DELTA_CHUNK_VERTS² Delta-Werte in Metern, Zeilen-major (iz, dann ix). */
  v: number[];
}

export interface HeightDeltas {
  /** Grid-Abstand der Vertices in Metern (große Welt 4 m, kleine Maps feiner). */
  cell: number;
  chunks: HeightDeltaChunk[];
}

export interface GameMap {
  version: 1;
  id: string;
  name: string;
  /** Kantenlänge der quadratischen Map in Metern. */
  size: number;
  spawn: { x: number; z: number; yaw: number };
  terrain: {
    seed: number;
    /** Maximale Hügelhöhe in Metern (0 = flach, z. B. Dungeon). */
    heightScale: number;
    /** Boden-Textur-Set, siehe TEXTURE_SETS in catalog.ts. */
    texture: string;
    /** Abflachungs-Zonen (Stadtplätze): Höhe wird dort gegen 0 gezogen. */
    flatten?: { x: number; z: number; r: number }[];
    /**
     * Terraforming-Deltas des Editors (optional, alte Maps ohne Feld
     * laden unverändert). Wird auf die Noise-Höhe addiert, BEVOR Wege
     * glätten und Flüsse ihr Bett graben – Wege/Flüsse/Objekte/Kollision
     * folgen also automatisch der neuen Höhe.
     */
    deltas?: HeightDeltas;
  };
  objects: MapObject[];
  npcs: MapNpc[];
  portals: MapPortal[];
  /** Ab v0.4.0 optional, alte Maps ohne diese Felder laden weiter. */
  regions?: MapRegion[];
  paths?: MapPath[];
  rivers?: MapRiver[];
  flora?: FloraSettings;
  /** Ab v0.6.0 optional: Bodenpinsel-Kreise des Editors. */
  groundPaint?: GroundPaint[];
  /**
   * Ab v1.7.1 optional: Die früher hartcodierten PBR-Platzierungen wurden
   * als echte Map-Objekte (pbr-fass/-kiste/-tisch/-felsen) übernommen.
   * Fehlt das Feld UND gibt es keine PBR-Objekte, ist die Map von vor
   * v1.7.1: Spiel zeigt die Seed-Platzierungen, Editor übernimmt sie
   * einmalig als Objekte. Ist es true, heißt „keine PBR-Objekte“ echt
   * keine (vom Mapper gelöscht) – nichts wird wiederbelebt.
   */
  pbrSeedMigriert?: boolean;
}

export function validateMap(raw: unknown): { ok: true; map: GameMap } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const m = raw as Partial<GameMap>;
  if (!m || typeof m !== 'object') return { ok: false, errors: ['Map ist kein Objekt'] };
  if (m.version !== 1) errors.push(`version muss 1 sein, ist ${String(m.version)}`);
  if (!m.id) errors.push('id fehlt');
  if (!m.name) errors.push('name fehlt');
  if (!m.size || m.size < 32 || m.size > 4096) errors.push('size ungültig (32..4096)');
  if (!m.spawn) errors.push('spawn fehlt');
  if (!m.terrain) errors.push('terrain fehlt');
  const ids = new Set<string>();
  for (const o of m.objects ?? []) {
    if (!o.id || !o.type) errors.push(`Objekt ohne id/type: ${JSON.stringify(o)}`);
    else if (ids.has(o.id)) errors.push(`Doppelte Objekt-ID: ${o.id}`);
    else ids.add(o.id);
  }
  for (const n of m.npcs ?? []) {
    if (ids.has(n.id)) errors.push(`Doppelte ID: ${n.id}`); else ids.add(n.id);
  }
  for (const p of m.portals ?? []) {
    if (ids.has(p.id)) errors.push(`Doppelte ID: ${p.id}`); else ids.add(p.id);
    if (!p.toMap || (!p.toPortal && !p.toPoint)) errors.push(`Portal ${p.id} ohne Ziel`);
  }
  const lineCheck = (kind: string, id: string, width: number, points?: MapLinePoint[]): void => {
    if (!id) errors.push(`${kind} ohne id`);
    else if (ids.has(id)) errors.push(`Doppelte ID: ${id}`);
    else ids.add(id);
    if (!Number.isFinite(width) || width < 0.5 || width > 40) errors.push(`${kind} ${id}: Breite ungültig`);
    if (!Array.isArray(points) || points.length < 2) errors.push(`${kind} ${id}: mindestens 2 Punkte nötig`);
    else if (points.some((q) => !Number.isFinite(q.x) || !Number.isFinite(q.z))) {
      errors.push(`${kind} ${id}: Punkt ohne gültige Koordinaten`);
    }
  };
  for (const r of m.regions ?? []) {
    if (!r.id || !r.name) errors.push('Region ohne id/name');
    else if (ids.has(`region:${r.id}`)) errors.push(`Doppelte Regions-ID: ${r.id}`);
    else ids.add(`region:${r.id}`);
    if (!Number.isFinite(r.x) || !Number.isFinite(r.z) || !(r.r > 0)) errors.push(`Region ${r.id}: Lage/Radius ungültig`);
  }
  for (const path of m.paths ?? []) lineCheck('Weg', path.id, path.width, path.points);
  for (const river of m.rivers ?? []) {
    lineCheck('Fluss', river.id, river.width, river.points);
    if (!Number.isFinite(river.depth) || river.depth < 0.1 || river.depth > 8) {
      errors.push(`Fluss ${river.id}: Tiefe ungültig`);
    }
  }
  const deltas = m.terrain?.deltas;
  if (deltas !== undefined) {
    if (!deltas || typeof deltas !== 'object'
      || !Number.isFinite(deltas.cell) || deltas.cell < 0.5 || deltas.cell > 16) {
      errors.push('terrain.deltas: cell ungültig (0,5..16 m)');
    } else if (!Array.isArray(deltas.chunks) || deltas.chunks.length > 8192) {
      errors.push('terrain.deltas: chunks ungültig');
    } else {
      const gridVerts = Math.round((m.size ?? 0) / deltas.cell);
      const seenChunks = new Set<string>();
      for (const c of deltas.chunks) {
        const key = `${c?.cx},${c?.cz}`;
        if (!c || !Number.isInteger(c.cx) || !Number.isInteger(c.cz)
          || c.cx < 0 || c.cz < 0
          || c.cx * HEIGHT_DELTA_CHUNK_CELLS > gridVerts
          || c.cz * HEIGHT_DELTA_CHUNK_CELLS > gridVerts) {
          errors.push(`terrain.deltas: Chunk-Lage ungültig (${key})`);
        } else if (seenChunks.has(key)) {
          errors.push(`terrain.deltas: Chunk doppelt (${key})`);
        } else if (!Array.isArray(c.v)
          || c.v.length !== HEIGHT_DELTA_CHUNK_VERTS * HEIGHT_DELTA_CHUNK_VERTS
          || c.v.some((v) => !Number.isFinite(v) || Math.abs(v) > 80)) {
          errors.push(`terrain.deltas: Chunk ${key} braucht ${HEIGHT_DELTA_CHUNK_VERTS ** 2} Werte in ±80 m`);
        }
        seenChunks.add(key);
      }
    }
  }
  for (const g of m.groundPaint ?? []) {
    if (!Number.isFinite(g.x) || !Number.isFinite(g.z) || !(g.r >= 1 && g.r <= 120)
      || !['gras', 'moos', 'dirt', 'sand', 'fels', 'pflaster'].includes(g.kind)) {
      errors.push(`Bodenpinsel ungültig: ${JSON.stringify(g)}`);
    }
  }
  if (m.pbrSeedMigriert !== undefined && typeof m.pbrSeedMigriert !== 'boolean') {
    errors.push('pbrSeedMigriert muss true/false sein');
  }
  if (errors.length) return { ok: false, errors };
  const map = m as GameMap;
  map.objects ??= []; map.npcs ??= []; map.portals ??= [];
  map.regions ??= []; map.paths ??= []; map.rivers ??= [];
  return { ok: true, map };
}

let idCounter = 0;
export function newId(type: string): string {
  idCounter += 1;
  return `${type}-${Date.now().toString(36)}${idCounter.toString(36)}`;
}
