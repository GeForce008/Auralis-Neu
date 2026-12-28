// Auralis Neu – Mock-Test der Cloud-Logik (ohne Firebase, ohne Netz).
// Prüft Upload-/Download-Paket: Chunking, Validierung, Versionen,
// Welt-Index und Charakterstand. Lauf: npm run test:cloud
// (bündelt src/net/welt-paket.ts per esbuild nach /tmp und führt es aus).

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const ziel = join(mkdtempSync(join(tmpdir(), 'auralis-cloud-test-')), 'welt-paket.mjs');
execFileSync(join(wurzel, 'node_modules/.bin/esbuild'), [
  join(wurzel, 'src/net/welt-paket.ts'),
  '--bundle', '--format=esm', `--outfile=${ziel}`,
], { stdio: 'inherit' });
const {
  mapInChunks, mapAusChunks, mapZumVeroeffentlichen, neuerEintrag,
  istNeuer, weltIndexLesen, charakterLesen, CHUNK_ZEICHEN,
  editorEntwurfPaket, editorEntwurfIndexLesen, charakterSlotsLesen, leereCharakterSlots, CHARAKTER_SLOTS_MAX,
} = await import(pathToFileURL(ziel).href);

let fehler = 0;
function pruefe(name, bedingung) {
  console.log(`${bedingung ? 'OK  ' : 'FEHL'} ${name}`);
  if (!bedingung) fehler++;
}

// Echte Maps aus dem Repo als Testdaten
for (const id of ['welt', 'keller']) {
  const map = JSON.parse(readFileSync(join(wurzel, `src/maps/${id}.json`), 'utf8'));
  const paket = mapZumVeroeffentlichen(map);
  pruefe(`${id}: zum Veröffentlichen gültig`, paket.ok);
  if (!paket.ok) continue;
  pruefe(`${id}: 1 Chunk bei ${paket.json.length} Zeichen`, paket.chunks.length === 1);
  const zurueck = mapAusChunks(paket.chunks, paket.chunks.length);
  pruefe(`${id}: Roundtrip identisch`, zurueck.ok && zurueck.json === paket.json
    && zurueck.map.id === id && zurueck.map.objects.length === map.objects.length);
}

// Große Map: Chunking über der Grenze + Reihenfolge
const gross = {
  version: 1, id: 'teststadt', name: 'Teststadt', size: 512,
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { seed: 1, heightScale: 0, texture: 'grass' },
  objects: [], npcs: [], portals: [],
};
for (let i = 0; i < 20000; i++) {
  gross.objects.push({ id: `haus-${i}`, type: 'haus', x: i % 200, y: 0, z: i % 180, ry: 0.123, s: 1 });
}
const grossPaket = mapZumVeroeffentlichen(gross);
pruefe('große Map gültig', grossPaket.ok);
pruefe(`große Map gechunkt (${grossPaket.json.length} Zeichen → ${grossPaket.chunks.length} Chunks)`,
  grossPaket.chunks.length > 1 && grossPaket.chunks.every((c) => c.length <= CHUNK_ZEICHEN));
const grossZurueck = mapAusChunks(grossPaket.chunks, grossPaket.chunks.length);
pruefe('große Map Roundtrip (20.000 Objekte)', grossZurueck.ok
  && grossZurueck.map.objects.length === 20000 && grossZurueck.json === grossPaket.json);

// Fehlerfälle: fehlender Chunk, kaputtes JSON, ungültige Map
pruefe('fehlender Chunk wird abgelehnt',
  !mapAusChunks([grossPaket.chunks[0], undefined], grossPaket.chunks.length).ok);
pruefe('kaputtes JSON wird abgelehnt', !mapAusChunks(['{kein json'], 1).ok);
pruefe('ungültige Map wird nicht veröffentlicht',
  !mapZumVeroeffentlichen({ ...gross, version: 2 }).ok);
pruefe('doppelte IDs werden abgelehnt',
  !mapZumVeroeffentlichen({ ...gross, objects: [gross.objects[0], gross.objects[0]] }).ok);

// Versionen + Index
const e1 = neuerEintrag(undefined, gross, 100, 1, 'uid-ronny', 1000);
const e2 = neuerEintrag(e1, gross, 120, 1, 'uid-ronny', 2000);
pruefe('Version steigt 1 → 2', e1.version === 1 && e2.version === 2 && e2.updatedAtMs === 2000);
pruefe('istNeuer: unbekannt < v1, v1 < v2, v2 = v2',
  istNeuer(e1, null) && istNeuer(e2, 1) && !istNeuer(e2, 2) && !istNeuer(e1, 5));
const index = weltIndexLesen({ format: 1, maps: { welt: e2, kaputt: { version: 'x' }, leer: null } });
pruefe('Index defensiv gelesen (Kaputtes raus)',
  index.maps.welt.version === 2 && !index.maps.kaputt && !index.maps.leer);
pruefe('Index aus Müll = leer', Object.keys(weltIndexLesen('müll').maps).length === 0);
pruefe('Chunk-Grenze exakt', mapInChunks('x'.repeat(10), 10).length === 1
  && mapInChunks('x'.repeat(11), 10).length === 2 && mapInChunks('', 10).length === 1);

// Charakterstand defensiv
const stand = charakterLesen({
  format: 1, updatedAtMs: 5,
  charakter: {
    level: 3, xp: 40, hp: 9999, maxHp: 124, gold: 77, mapId: 'keller',
    x: 1.5, z: -2, yaw: 1, quest: { state: 'ratten', kills: 2 },
    items: [{ id: 'trank', count: 4 }, { id: 5, count: 1 }, { id: 'brot', count: -1 }],
  },
});
pruefe('Charakter gelesen + HP gedeckelt', stand?.level === 3 && stand.hp === 124
  && stand.mapId === 'keller' && stand.quest.state === 'ratten' && stand.quest.kills === 2);
pruefe('Items v1.0 durchgereicht (Inventar validiert selbst)', Array.isArray(stand.items) && stand.items.length === 3);
pruefe('Charakter aus Müll = null', charakterLesen(null) === null && charakterLesen({}) === null);
pruefe('Quest-Stand durchgereicht (QuestSystem validiert/migriert)',
  charakterLesen({ charakter: { quest: { state: 'hack' } } })?.quest.state === 'hack'
  && charakterLesen({ charakter: {} })?.quest.state === 'sprich');


// Charakter-Slots v1.6.1: Altstand migriert, exakt 5, kaputte Slots leer
const altSlots = charakterSlotsLesen({
  format: 1, charakter: {
    level: 7, xp: 12, hp: 90, maxHp: 160, gold: 321, mapId: 'welt',
    x: 1, z: 2, yaw: 0, quest: {}, items: [],
    v160: { name: 'RonnyAlt', erstellungFertig: true },
  },
});
pruefe('Altstand migriert in Slot 1, 4 Slots frei',
  altSlots?.slots.length === CHARAKTER_SLOTS_MAX
  && altSlots.slots[0]?.name === 'RonnyAlt'
  && altSlots.slots[0]?.stand.level === 7
  && altSlots.slots.slice(1).every((slot) => slot === null));
const fuenf = charakterSlotsLesen({ charakterSlots: {
  format: 2, aktivIndex: 4,
  slots: [
    null,
    { id: 'b', name: 'Berta', stand: { level: 3, gold: 9, quest: {}, items: [] } },
    { id: 'kaputt', name: 'Kaputt', stand: null },
    null,
    { id: 'e', name: 'Emil', stand: { level: 9, gold: 99, quest: {}, items: [] } },
    { id: 'sechster', name: 'Zu viel', stand: { level: 1, quest: {}, items: [] } },
  ],
} });
pruefe('Slots defensiv: exakt 5, kaputter leer, 6. verworfen, aktiv bleibt',
  fuenf?.slots.length === 5 && fuenf.aktivIndex === 4
  && fuenf.slots[1]?.name === 'Berta' && fuenf.slots[2] === null
  && fuenf.slots[4]?.name === 'Emil');
pruefe('Leere Slots = 5 leere Plätze',
  leereCharakterSlots().slots.length === 5
  && leereCharakterSlots().slots.every((slot) => slot === null));
pruefe('Slot-Müll = null', charakterSlotsLesen(null) === null
  && charakterSlotsLesen({ charakterSlots: { slots: 'x' } }) === null);
pruefe('Lokaler Slot-Stand ohne Cloud-Hülle lesbar',
  charakterSlotsLesen({ format: 2, aktivIndex: 0, slots: [
    { id: 'a', name: 'Lokal', stand: { level: 2, quest: {}, items: [] } },
    null, null, null, null,
  ] })?.slots[0]?.name === 'Lokal');

// Editor-Cloud-Entwurf (v1.1.5): Paket + Index, nie Live-Map
const weltMap = JSON.parse(readFileSync(join(wurzel, 'src/maps/welt.json'), 'utf8'));
const entwurfPaket = editorEntwurfPaket(weltMap, 4242);
pruefe('Cloud-Entwurf-Paket gültig', entwurfPaket.ok
  && entwurfPaket.eintrag.updatedAtMs === 4242
  && entwurfPaket.eintrag.objekte === weltMap.objects.length
  && entwurfPaket.eintrag.chunks === entwurfPaket.chunks.length);
const entwurfZurueck = entwurfPaket.ok
  ? mapAusChunks(entwurfPaket.chunks, entwurfPaket.chunks.length) : { ok: false };
pruefe('Cloud-Entwurf Roundtrip identisch', entwurfZurueck.ok
  && entwurfZurueck.map.id === 'welt'
  && entwurfZurueck.map.objects.length === weltMap.objects.length);
pruefe('Ungültiger Entwurf wird nicht gesichert',
  !editorEntwurfPaket({ ...weltMap, version: 2 }, 1).ok);
const entwurfIndex = editorEntwurfIndexLesen({
  format: 1,
  maps: {
    welt: entwurfPaket.ok ? entwurfPaket.eintrag : null,
    geloescht: null, kaputt: { chunks: 'x' }, ohneZeit: { chunks: 1 },
  },
});
pruefe('Entwurfs-Index defensiv gelesen (Gelöschtes/Kaputtes raus)',
  entwurfIndex.maps.welt?.updatedAtMs === 4242
  && !entwurfIndex.maps.geloescht && !entwurfIndex.maps.kaputt
  && !entwurfIndex.maps.ohneZeit);
pruefe('Entwurfs-Index aus Müll = leer',
  Object.keys(editorEntwurfIndexLesen('müll').maps).length === 0);

console.log(fehler ? `\n${fehler} Fehler` : '\nAlle Cloud-Tests OK');
process.exit(fehler ? 1 : 0);
