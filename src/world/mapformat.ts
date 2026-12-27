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
  toPortal: string;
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
    if (!p.toMap || !p.toPortal) errors.push(`Portal ${p.id} ohne Ziel`);
  }
  if (errors.length) return { ok: false, errors };
  const map = m as GameMap;
  map.objects ??= []; map.npcs ??= []; map.portals ??= [];
  return { ok: true, map };
}

let idCounter = 0;
export function newId(type: string): string {
  idCounter += 1;
  return `${type}-${Date.now().toString(36)}${idCounter.toString(36)}`;
}
