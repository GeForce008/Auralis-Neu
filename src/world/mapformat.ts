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
  for (const g of m.groundPaint ?? []) {
    if (!Number.isFinite(g.x) || !Number.isFinite(g.z) || !(g.r >= 1 && g.r <= 120)
      || !['gras', 'moos', 'dirt', 'sand', 'fels', 'pflaster'].includes(g.kind)) {
      errors.push(`Bodenpinsel ungültig: ${JSON.stringify(g)}`);
    }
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
