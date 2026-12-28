// Auralis Neu – Reine Logik für Cloud-Welt + Spielerdaten (ohne Firebase).
//
// Bewusst frei von Firebase-Imports, damit die Logik mit einem Mock
// testbar ist (tools/test-cloud.mjs). src/net/firebase.ts nutzt sie.
//
// Firestore-Aufbau:
//   welt/live                      Index-Dokument (Version je Map)
//   welt/live/chunks/<mapId>_<i>   Map-JSON in Stücken (Firestore-Limit 1 MB/Dokument)
//   spieler/<uid>                  Charakterstand, nur der Spieler selbst
//
// Eine veröffentlichte Map ist die Quelle der Wahrheit: Die Maps im Repo
// (src/maps/*.json) sind Startwert und Offline-Ersatz. Wer die Welt ändern
// will, veröffentlicht aus dem Editor – nicht per Repo-Edit.

import { validateMap, type GameMap } from '../world/mapformat';

/** Zeichen pro Chunk – deutlich unter dem 1-MB-Limit eines Firestore-Dokuments. */
export const CHUNK_ZEICHEN = 700_000;

export interface WeltMapEintrag {
  /** Steigt bei jedem Veröffentlichen um 1. */
  version: number;
  /** Zeitpunkt der Veröffentlichung (Millisekunden seit 1970). */
  updatedAtMs: number;
  /** UID des Herausgebers. */
  authorUid: string;
  /** Anzeigename der Map. */
  name: string;
  /** Anzahl der Chunks unter welt/live/chunks/<mapId>_<i>. */
  chunks: number;
  /** Länge des Map-JSON in Zeichen. */
  zeichen: number;
}

export interface WeltIndex {
  format: 1;
  maps: Record<string, WeltMapEintrag>;
}

export function leererWeltIndex(): WeltIndex {
  return { format: 1, maps: {} };
}

/** Map-JSON in Chunks schneiden (Reihenfolge = Index im Array). */
export function mapInChunks(mapJson: string, chunkZeichen = CHUNK_ZEICHEN): string[] {
  if (chunkZeichen < 1) throw new Error('Chunk-Größe ungültig');
  const teile: string[] = [];
  for (let i = 0; i < mapJson.length; i += chunkZeichen) {
    teile.push(mapJson.slice(i, i + chunkZeichen));
  }
  return teile.length ? teile : [''];
}

/** Chunks wieder zusammensetzen und als Map-Format v1 prüfen. */
export function mapAusChunks(
  teile: (string | undefined)[],
  erwartet: number,
): { ok: true; map: GameMap; json: string } | { ok: false; errors: string[] } {
  if (teile.length !== erwartet || teile.some((t) => typeof t !== 'string')) {
    return { ok: false, errors: [`Chunks unvollständig: ${teile.filter((t) => typeof t === 'string').length}/${erwartet}`] };
  }
  const json = (teile as string[]).join('');
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, errors: ['Map-JSON aus der Cloud ist kein gültiges JSON'] };
  }
  const check = validateMap(parsed);
  if (!check.ok) return { ok: false, errors: check.errors };
  return { ok: true, map: check.map, json };
}

/** Map vor dem Veröffentlichen prüfen (gleiche Validierung wie beim Laden). */
export function mapZumVeroeffentlichen(
  map: GameMap,
): { ok: true; json: string; chunks: string[] } | { ok: false; errors: string[] } {
  const check = validateMap(structuredClone(map));
  if (!check.ok) return { ok: false, errors: check.errors };
  const json = JSON.stringify(check.map);
  return { ok: true, json, chunks: mapInChunks(json) };
}

/** Neuer Index-Eintrag für eine Veröffentlichung (Version steigt um 1). */
export function neuerEintrag(
  alt: WeltMapEintrag | undefined,
  map: GameMap,
  jsonZeichen: number,
  chunkAnzahl: number,
  authorUid: string,
  jetztMs: number,
): WeltMapEintrag {
  return {
    version: (alt?.version ?? 0) + 1,
    updatedAtMs: jetztMs,
    authorUid,
    name: map.name,
    chunks: chunkAnzahl,
    zeichen: jsonZeichen,
  };
}

/**
 * Ist der Cloud-Stand neuer als der, den dieses Gerät schon kennt?
 * Unbekannt (noch nie geladen) zählt als älter – dann gilt die Cloud.
 */
export function istNeuer(remote: WeltMapEintrag, bekannteVersion: number | null): boolean {
  return bekannteVersion === null || remote.version > bekannteVersion;
}

/** Fremden Index defensiv lesen (Firestore-Daten sind nie vertrauenswürdig). */
export function weltIndexLesen(raw: unknown): WeltIndex {
  const index = leererWeltIndex();
  if (!raw || typeof raw !== 'object') return index;
  const maps = (raw as { maps?: unknown }).maps;
  if (!maps || typeof maps !== 'object') return index;
  for (const [id, wert] of Object.entries(maps as Record<string, unknown>)) {
    const e = wert as Partial<WeltMapEintrag> | null;
    if (!e || typeof e !== 'object') continue;
    if (typeof e.version !== 'number' || typeof e.chunks !== 'number' || e.chunks < 1) continue;
    index.maps[id] = {
      version: e.version,
      updatedAtMs: typeof e.updatedAtMs === 'number' ? e.updatedAtMs : 0,
      authorUid: typeof e.authorUid === 'string' ? e.authorUid : '',
      name: typeof e.name === 'string' ? e.name : id,
      chunks: e.chunks,
      zeichen: typeof e.zeichen === 'number' ? e.zeichen : 0,
    };
  }
  return index;
}

// ---------- Spielerdaten (Charakterstand pro Konto) ----------

export type QuestStand = 'sprich' | 'ratten' | 'abgabe' | 'fertig';

export interface CharakterStand {
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  gold: number;
  mapId: string;
  x: number;
  z: number;
  yaw: number;
  /** v1.0.0 Quest-System-Stand oder alter Ratten-Stand (Migration). */
  quest: unknown;
  /** v1.0.0 InventarStand oder alte Liste [{id,count}] (Migration). */
  items: unknown;
  lager?: unknown;
  basis?: unknown;
  anpassung?: unknown;
  /** v1.6.0: Name, Berufe, Gasthaus-Buffs, Gilde, Spieltag, Kapitel. */
  v160?: unknown;
}

export interface SpielerDokument {
  format: 1;
  updatedAtMs: number;
  charakter: CharakterStand;
}

const QUEST_STAENDE: QuestStand[] = ['sprich', 'ratten', 'abgabe', 'fertig'];

function zahl(wert: unknown, ersatz: number, min: number, max: number): number {
  return typeof wert === 'number' && Number.isFinite(wert)
    ? Math.min(max, Math.max(min, wert))
    : ersatz;
}

/** Fremden Charakterstand defensiv lesen; null = kein brauchbarer Stand. */
export function charakterLesen(raw: unknown): CharakterStand | null {
  if (!raw || typeof raw !== 'object') return null;
  const dok = raw as Partial<SpielerDokument>;
  const c = dok.charakter as Partial<CharakterStand> | undefined;
  if (!c || typeof c !== 'object') return null;
  const maxHp = zahl(c.maxHp, 100, 1, 100_000);
  // Quest/Inventar/Lager/Basis defensiv durchreichen: die Game-Systeme
  // validieren selbst und migrieren alte Stände (v0.9.2 -> v1.0.0).
  const quest = c.quest && typeof c.quest === 'object' ? c.quest : { state: 'sprich', kills: 0 };
  const items = c.items && typeof c.items === 'object' ? c.items : [];
  return {
    level: Math.floor(zahl(c.level, 1, 1, 999)),
    xp: zahl(c.xp, 0, 0, 1_000_000),
    hp: zahl(c.hp, maxHp, 1, maxHp),
    maxHp,
    gold: Math.floor(zahl(c.gold, 0, 0, 1_000_000_000)),
    mapId: typeof c.mapId === 'string' && c.mapId ? c.mapId : 'grauwacht',
    x: zahl(c.x, 0, -4096, 4096),
    z: zahl(c.z, 0, -4096, 4096),
    yaw: zahl(c.yaw, Math.PI, -Math.PI * 4, Math.PI * 4),
    quest, items, lager: c.lager, basis: c.basis, anpassung: c.anpassung, v160: c.v160,
  };
}


// ---------- Charakter-Slots (v1.6.1: 5 Charaktere pro Konto) ----------

export const CHARAKTER_SLOTS_MAX = 5;

export interface CharakterSlot {
  id: string;
  name: string;
  erstelltAmMs: number;
  zuletztGespieltMs: number;
  stand: CharakterStand;
}

export interface CharakterSlotsStand {
  format: 2;
  aktivIndex: number;
  slots: (CharakterSlot | null)[];
}

function slotName(stand: CharakterStand, ersatz: string): string {
  const v160 = stand.v160 as { name?: unknown } | undefined;
  return typeof v160?.name === 'string' && v160.name.trim()
    ? v160.name.trim().slice(0, 24) : ersatz;
}

export function leereCharakterSlots(): CharakterSlotsStand {
  return { format: 2, aktivIndex: 0, slots: Array(CHARAKTER_SLOTS_MAX).fill(null) };
}

/**
 * Slot-Stand defensiv lesen. Alte Dokumente mit nur `charakter`
 * (bis v1.6.0) migrieren verlustfrei in Slot 1. Kaputte Slots werden
 * leer statt das ganze Konto zu blockieren; immer exakt 5 Slots.
 */
export function charakterSlotsLesen(raw: unknown): CharakterSlotsStand | null {
  if (!raw || typeof raw !== 'object') return null;
  const dok = raw as { charakterSlots?: unknown; charakter?: unknown };
  // Cloud-Dokument: { charakterSlots: {...} }; lokal: Stand direkt.
  const roh = (dok.charakterSlots ?? raw) as Partial<CharakterSlotsStand>;
  if (roh && Array.isArray(roh.slots)) {
    const slots: (CharakterSlot | null)[] = Array(CHARAKTER_SLOTS_MAX).fill(null);
    roh.slots.slice(0, CHARAKTER_SLOTS_MAX).forEach((eintrag, i) => {
      if (!eintrag || typeof eintrag !== 'object') return;
      const e = eintrag as Partial<CharakterSlot>;
      const stand = charakterLesen({ charakter: e.stand });
      if (!stand) return;
      slots[i] = {
        id: typeof e.id === 'string' && e.id ? e.id.slice(0, 80) : `slot-${i + 1}`,
        name: typeof e.name === 'string' && e.name.trim()
          ? e.name.trim().slice(0, 24) : slotName(stand, `Charakter ${i + 1}`),
        erstelltAmMs: zahl(e.erstelltAmMs, Date.now(), 0, Number.MAX_SAFE_INTEGER),
        zuletztGespieltMs: zahl(e.zuletztGespieltMs, Date.now(), 0, Number.MAX_SAFE_INTEGER),
        stand,
      };
    });
    const aktivRoh = Math.floor(zahl(roh.aktivIndex, 0, 0, CHARAKTER_SLOTS_MAX - 1));
    const aktivIndex = slots[aktivRoh] ? aktivRoh
      : Math.max(0, slots.findIndex((slot) => slot !== null));
    return { format: 2, aktivIndex, slots };
  }
  const alt = charakterLesen(raw);
  if (!alt) return null;
  const jetzt = Date.now();
  const slots: (CharakterSlot | null)[] = Array(CHARAKTER_SLOTS_MAX).fill(null);
  slots[0] = {
    id: 'slot-1', name: slotName(alt, 'Reisender'),
    erstelltAmMs: jetzt, zuletztGespieltMs: jetzt, stand: alt,
  };
  return { format: 2, aktivIndex: 0, slots };
}

// ---------- Editor-Cloud-Entwurf (v1.1.5, nur eigenes Konto) ----------
//
// Firestore-Aufbau:
//   editor-drafts/<uid>                     Index: je Map ein Eintrag
//   editor-drafts/<uid>/chunks/<mapId>_<i>  Map-JSON in Stücken
//
// Der Cloud-Entwurf ist NICHT die Live-Map: Er überschreibt nie welt/live
// und wird im Editor nur per Banner angeboten. Er existiert, damit
// Mapping-Arbeit auch komplettes Browserdaten-Löschen überlebt
// (IndexedDB + localStorage wären dann weg).

export interface EditorEntwurfEintrag {
  updatedAtMs: number;
  name: string;
  chunks: number;
  zeichen: number;
  objekte: number;
}

export interface EditorEntwurfIndex {
  format: 1;
  maps: Record<string, EditorEntwurfEintrag>;
}

export function editorEntwurfPaket(
  map: GameMap,
  jetztMs: number,
): { ok: true; eintrag: EditorEntwurfEintrag; chunks: string[] } | { ok: false; errors: string[] } {
  const paket = mapZumVeroeffentlichen(map);
  if (!paket.ok) return paket;
  return {
    ok: true,
    chunks: paket.chunks,
    eintrag: {
      updatedAtMs: jetztMs,
      name: map.name,
      chunks: paket.chunks.length,
      zeichen: paket.json.length,
      objekte: map.objects.length,
    },
  };
}

/** Fremden Entwurfs-Index defensiv lesen. */
export function editorEntwurfIndexLesen(raw: unknown): EditorEntwurfIndex {
  const index: EditorEntwurfIndex = { format: 1, maps: {} };
  if (!raw || typeof raw !== 'object') return index;
  const maps = (raw as { maps?: unknown }).maps;
  if (!maps || typeof maps !== 'object') return index;
  for (const [id, wert] of Object.entries(maps as Record<string, unknown>)) {
    const e = wert as Partial<EditorEntwurfEintrag> | null;
    if (!e || typeof e !== 'object') continue;
    if (typeof e.chunks !== 'number' || e.chunks < 1) continue;
    if (typeof e.updatedAtMs !== 'number' || !Number.isFinite(e.updatedAtMs)) continue;
    index.maps[id] = {
      updatedAtMs: e.updatedAtMs,
      name: typeof e.name === 'string' ? e.name : id,
      chunks: e.chunks,
      zeichen: typeof e.zeichen === 'number' ? e.zeichen : 0,
      objekte: typeof e.objekte === 'number' ? e.objekte : 0,
    };
  }
  return index;
}
