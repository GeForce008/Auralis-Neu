// Editor-Entwurf-Sicherung (v1.1.5): dreifach gestaffelt, damit Ronnys
// Mapping-Arbeit nicht verloren geht.
//
// 1. IndexedDB (Hauptspeicher, großzügiges Limit, überlebt Cache-Löschung)
// 2. localStorage-Spiegel (sofort/synchron, Fallback wenn IndexedDB fehlt
//    oder geleert wurde – und umgekehrt)
// 3. Cloud-Entwurf in Firebase (src/net/firebase.ts, nur eigenes Konto) –
//    die einzige Stufe, die auch komplettes Browserdaten-Löschen überlebt.
//
// Ehrliche Grenze: Wer ALLE Browserdaten löscht, löscht IndexedDB UND
// localStorage. Ohne Anmeldung (Cloud-Entwurf) ist der Entwurf dann weg.
//
// Der Entwurf wird nie automatisch statt der Live-Map geladen – er wird
// per Banner angeboten (v1.1.2-Verhalten bleibt).

import { validateMap, type GameMap } from '../world/mapformat';

export const DRAFT_PREFIX = 'auralis-neu-editor-entwurf:';
const DB_NAME = 'auralis-neu-editor';
const DB_STORE = 'entwuerfe';

export type EntwurfQuelle = 'lokal' | 'cloud';

export interface Entwurf {
  map: GameMap;
  /** ISO-Zeit des Autosaves. */
  savedAt: string;
  savedAtMs: number;
  quelle: EntwurfQuelle;
}

/** Rohdaten (localStorage/IndexedDB) defensiv zu einem Entwurf machen. */
export function entwurfAusRohdaten(raw: unknown, quelle: EntwurfQuelle): Entwurf | null {
  if (!raw || typeof raw !== 'object') return null;
  const dok = raw as { savedAt?: unknown; savedAtMs?: unknown; map?: unknown };
  const check = validateMap(dok.map);
  if (!check.ok) return null;
  const ms = typeof dok.savedAtMs === 'number' && Number.isFinite(dok.savedAtMs)
    ? dok.savedAtMs
    : typeof dok.savedAt === 'string' ? Date.parse(dok.savedAt) : NaN;
  const savedAtMs = Number.isFinite(ms) ? ms : 0;
  return {
    map: check.map,
    savedAt: new Date(savedAtMs || Date.now()).toISOString(),
    savedAtMs,
    quelle,
  };
}

/** Neuester von mehreren Entwürfen (null-sicher); bei Gleichstand gewinnt der erste. */
export function neuesterEntwurf(...entwuerfe: (Entwurf | null)[]): Entwurf | null {
  let best: Entwurf | null = null;
  for (const e of entwuerfe) {
    if (e && (!best || e.savedAtMs > best.savedAtMs)) best = e;
  }
  return best;
}

// ---------------------------------------------------------- localStorage

export function entwurfLocalStorageSpeichern(map: GameMap, savedAtMs: number): boolean {
  try {
    localStorage.setItem(DRAFT_PREFIX + map.id, JSON.stringify({
      savedAt: new Date(savedAtMs).toISOString(), savedAtMs, map,
    }));
    return true;
  } catch (err) {
    console.warn('[Editor] Entwurf-localStorage-Spiegel fehlgeschlagen:', err);
    return false;
  }
}

export function entwurfLocalStorageLaden(mapId: string): Entwurf | null {
  try {
    const raw = localStorage.getItem(DRAFT_PREFIX + mapId);
    if (!raw) return null;
    return entwurfAusRohdaten(JSON.parse(raw) as unknown, 'lokal');
  } catch {
    return null;
  }
}

export function entwurfLocalStorageLoeschen(mapId: string): void {
  try { localStorage.removeItem(DRAFT_PREFIX + mapId); } catch { /* ignorieren */ }
}

// ---------------------------------------------------------- IndexedDB

let dbPromise: Promise<IDBDatabase | null> | null = null;

function dbOeffnen(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(DB_STORE)) {
          req.result.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        console.warn('[Editor] IndexedDB nicht verfügbar, localStorage gilt:', req.error);
        resolve(null);
      };
      req.onblocked = () => resolve(null);
    } catch (err) {
      console.warn('[Editor] IndexedDB-Start fehlgeschlagen, localStorage gilt:', err);
      resolve(null);
    }
  });
  return dbPromise;
}

function idbAktion<T>(
  modus: IDBTransactionMode,
  aktion: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  return dbOeffnen().then((db) => new Promise<T | null>((resolve) => {
    if (!db) { resolve(null); return; }
    try {
      const tx = db.transaction(DB_STORE, modus);
      const req = aktion(tx.objectStore(DB_STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        console.warn('[Editor] IndexedDB-Aktion fehlgeschlagen:', req.error);
        resolve(null);
      };
      tx.onerror = () => resolve(null);
    } catch (err) {
      console.warn('[Editor] IndexedDB-Transaktion fehlgeschlagen:', err);
      resolve(null);
    }
  }));
}

export async function entwurfIndexedDbSpeichern(map: GameMap, savedAtMs: number): Promise<boolean> {
  const ok = await idbAktion('readwrite', (store) => store.put({
    savedAt: new Date(savedAtMs).toISOString(), savedAtMs, map,
  }, map.id));
  return ok !== null;
}

export async function entwurfIndexedDbLaden(mapId: string): Promise<Entwurf | null> {
  const raw = await idbAktion<unknown>('readonly', (store) => store.get(mapId));
  return entwurfAusRohdaten(raw, 'lokal');
}

export async function entwurfIndexedDbLoeschen(mapId: string): Promise<void> {
  await idbAktion('readwrite', (store) => store.delete(mapId));
}

// ---------------------------------------------------------- kombiniert

export interface SicherungsErgebnis {
  savedAtMs: number;
  localStorage: boolean;
  indexedDb: boolean;
}

/**
 * Entwurf lokal sichern: localStorage synchron (sofort reload-sicher),
 * IndexedDB asynchron hinterher. Rückgabe sagt ehrlich, was geklappt hat.
 */
export async function entwurfLokalSichern(map: GameMap): Promise<SicherungsErgebnis> {
  const savedAtMs = Date.now();
  const ls = entwurfLocalStorageSpeichern(map, savedAtMs);
  const idb = await entwurfIndexedDbSpeichern(map, savedAtMs);
  return { savedAtMs, localStorage: ls, indexedDb: idb };
}

/**
 * Lokalen Entwurf laden: neuester Stand aus IndexedDB oder
 * localStorage-Spiegel – was auch immer noch da ist (Cache-Teillöschung).
 * Fehlt der Spiegel, wird er aus dem gefundenen Stand wieder aufgefüllt.
 */
export async function entwurfLokalLaden(mapId: string): Promise<Entwurf | null> {
  const [idb, ls] = await Promise.all([
    entwurfIndexedDbLaden(mapId),
    Promise.resolve(entwurfLocalStorageLaden(mapId)),
  ]);
  const best = neuesterEntwurf(idb, ls);
  if (best) {
    // Spiegel heilen: die fehlende/ältere Stufe auf den neuesten Stand bringen.
    if (!ls || ls.savedAtMs < best.savedAtMs) {
      entwurfLocalStorageSpeichern(best.map, best.savedAtMs);
    }
    if (!idb || idb.savedAtMs < best.savedAtMs) {
      void entwurfIndexedDbSpeichern(best.map, best.savedAtMs);
    }
  }
  return best;
}

export async function entwurfLokalLoeschen(mapId: string): Promise<void> {
  entwurfLocalStorageLoeschen(mapId);
  await entwurfIndexedDbLoeschen(mapId);
}

/**
 * Browser bitten, die Editor-Daten nicht automatisch zu räumen
 * (persistenter Speicher). Ergebnis ist nur ein Wunsch an den Browser –
 * gegen manuelles „Browserdaten löschen“ hilft nur der Cloud-Entwurf.
 */
export function dauerhaftenSpeicherAnfragen(): void {
  try {
    void navigator.storage?.persist?.().then((ok) => {
      console.info(`[Editor] Dauerhafter Speicher ${ok ? 'gewährt' : 'nicht gewährt'} (Entwurf-Sicherung).`);
    }).catch(() => { /* egal */ });
  } catch { /* egal */ }
}
