// Auralis Neu v1.0.0 Strang C – Prüfung aller Maps (validateMap-Logik,
// Portal-Ziele, Katalog-Typen, Boss je Dungeon, Chunk-Material-Schätzung).
// Aufruf: node tools/strang-c-pruefen.mjs   (Exit 1 bei Fehlern)

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'auralis-strang-c-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, [
  `export { validateMap } from '${join(wurzel, 'src/world/mapformat.ts')}';`,
  `export { CATALOG, CATALOG_TYPES, buildGeometry, collidersForType, TEXTURE_SETS }`,
  `  from '${join(wurzel, 'src/world/catalog.ts')}';`,
  `export { GEBIETE, MAP_IDS } from '${join(wurzel, 'src/maps/registry.ts')}';`,
].join('\n'));
const ziel = join(tmp, 'bundle.mjs');
execFileSync(join(wurzel, 'node_modules/.bin/esbuild'), [
  entry, '--bundle', '--format=esm', `--outfile=${ziel}`,
], { stdio: 'inherit' });
const { validateMap, CATALOG, CATALOG_TYPES, buildGeometry, collidersForType,
        TEXTURE_SETS, GEBIETE, MAP_IDS } = await import(pathToFileURL(ziel).href);

let fehler = 0;
const pruefe = (name, ok, extra = '') => {
  console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${extra ? ' – ' + extra : ''}`);
  if (!ok) fehler++;
};

const NEUE_TYPEN = ['dungeon-wand', 'hoehlen-wand', 'eis-wand', 'lava-see',
  'lava-fluss', 'obsidian-fels', 'asche-haufen', 'eis-kristall', 'sarkophag',
  'knochen-haufen', 'kanal-rohr', 'kanal-einstieg', 'gift-lache', 'erz-ader',
  'spinnennetz', 'stalagmit', 'feuer-schale', 'auktionshaus', 'saegewerk',
  'marktstand-stoff', 'marktstand-fisch'];
const erlaubteMaterialien = new Set([...TEXTURE_SETS, 'plain', 'emissive', 'glas']);
for (const type of NEUE_TYPEN) {
  const entry2 = CATALOG[type];
  if (!entry2) { pruefe(`Katalog-Typ ${type}`, false, 'fehlt'); continue; }
  const parts = buildGeometry(type);
  const mats = [...new Set(parts.map((p) => p.materialKey))];
  const tris = parts.reduce((a, p) => a
    + (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, 0);
  pruefe(`Katalog-Typ ${type}`, parts.length > 0
    && mats.every((m) => erlaubteMaterialien.has(m)),
    `${parts.length} Teile, ${Math.round(tris)} Dreiecke, Materialien ${mats.join('/')}, `
    + `Collider ${collidersForType(type)?.length ?? 'Fußabdruck ' + entry2.footprint}`);
}
console.log(`Katalog gesamt: ${CATALOG_TYPES.length} Typen`);

const maps = new Map();
for (const id of MAP_IDS) {
  const raw = JSON.parse(readFileSync(join(wurzel, `src/maps/${id}.json`), 'utf8'));
  const v = validateMap(raw);
  pruefe(`validateMap ${id}`, v.ok, v.ok
    ? `${raw.objects.length} Objekte, ${raw.npcs.length} NPCs, ${raw.portals.length} Portale, Größe ${raw.size}`
    : v.errors.join('; '));
  if (v.ok) maps.set(id, v.map);
  const unbekannt = [...new Set(raw.objects.map((o) => o.type))]
    .filter((t) => !CATALOG[t]);
  pruefe(`${id}: alle Objekt-Typen im Katalog`, unbekannt.length === 0, unbekannt.join(','));
  const ausserhalb = raw.objects.filter(
    (o) => Math.abs(o.x) > raw.size / 2 || Math.abs(o.z) > raw.size / 2);
  pruefe(`${id}: Objekte innerhalb der Map`, ausserhalb.length === 0,
    ausserhalb.map((o) => o.id).join(','));
  // Chunk-Material-Schätzung: distinkte Materialien je 96-m-Zelle
  // (Obergrenze der Objekt-Draw-Calls je Zelle, ohne Terrain/Flora/NPCs)
  const zellen = new Map();
  for (const o of raw.objects) {
    const key = `${Math.floor(o.x / 96)},${Math.floor(o.z / 96)}`;
    if (!zellen.has(key)) zellen.set(key, new Set());
    for (const p of buildGeometry(o.type)) zellen.get(key).add(p.materialKey);
  }
  const maxMat = Math.max(0, ...[...zellen.values()].map((s) => s.size));
  pruefe(`${id}: Materialien je 96-m-Zelle <= 14 (Draw-Call-Budget)`, maxMat <= 14,
    `max ${maxMat} in ${zellen.size} Zellen`);
}

// Portal-Ziele + Rückpaare
for (const [id, map] of maps) {
  for (const p of map.portals) {
    if (p.toPoint) continue;
    const zielMap = maps.get(p.toMap);
    pruefe(`Portal ${id}/${p.id} -> ${p.toMap}/${p.toPortal}`,
      !!zielMap && zielMap.portals.some((q) => q.id === p.toPortal));
  }
}
for (const id of MAP_IDS.filter((i) => i !== 'welt')) {
  const map = maps.get(id);
  const boss = map.npcs.filter((n) => n.kind === 'gegner' && /\(.*boss/i.test(n.name));
  pruefe(`${id}: Boss-NPC`, id === 'keller' ? true : boss.length === 1,
    boss.map((n) => `${n.name} L${n.level}`).join(''));
  const gegner = map.npcs.filter((n) => n.kind === 'gegner').length;
  console.log(`     ${id}: ${gegner} Gegner, NPC-Arten `
    + [...new Set(map.npcs.map((n) => n.kind))].join('/'));
}

// Registry <-> Welt-Regionen + Reisepunkte frei
const welt = maps.get('welt');
for (const g of GEBIETE) {
  if (g.art === 'dungeon') {
    pruefe(`Registry-Dungeon ${g.id} ist Map`, maps.has(g.id));
  } else {
    const region = welt.regions.find((r) => r.id === g.id);
    pruefe(`Registry-Region ${g.id} in welt.json`, !!region);
    const nah = welt.objects
      .map((o) => ({ o, d: Math.hypot(o.x - g.x, o.z - g.z) }))
      .filter(({ o, d }) => d < (CATALOG[o.type].footprint || 0) * o.s && d < 6)
      .map(({ o, d }) => `${o.type}@${d.toFixed(1)}m`);
    pruefe(`Reisepunkt ${g.id} (${g.x},${g.z}) nicht in Objekt`, nah.length === 0, nah.join(','));
  }
}
console.log(`Welt-Regionen: ${welt.regions.map((r) => r.id).join(', ')}`);
console.log(`Welt-Wege: ${welt.paths.map((p) => p.id).join(', ')}`);

// NPC-Vertrag Strang D (src/game/story.ts): exakte Namen + Gegner-Arten
const alleNpcs = [...maps.entries()].flatMap(([id, m]) =>
  m.npcs.map((n) => ({ ...n, map: id })));
const VERTRAG_NPCS = ['Gildemeisterin Vera', 'Händler Pius', 'Alchemistin Mira',
  'Hauptmann Severin', 'Schmiedemeisterin Odette', 'Diebin Lene',
  'Fischerin Alva', 'Netzmacher Joris', 'Bergmann Kolja', 'Älteste Hilda',
  'Holzfäller Bertram', 'Sägemüllerin Ida', 'Bergführerin Talia',
  'Glutschmiedin Yara', 'Aschenpriesterin Nyra'];
for (const name of VERTRAG_NPCS) {
  const treffer = alleNpcs.filter((n) => n.name === name
    || n.name.startsWith(name + ' ('));
  pruefe(`Vertrag-NPC „${name}“`, treffer.length >= 1,
    treffer.map((n) => `${n.map}@${n.x},${n.z} ${n.kind}`).join(' | '));
}
for (const art of ['Aschenkultist', 'Glutbestie', 'Lavaelementar', 'Salzmutter',
                   'Gruftwächter Morvain', 'Aschenfürst Malachar', 'Diebin Lene']) {
  const treffer = alleNpcs.filter((n) => n.kind === 'gegner' && n.name.includes(art));
  pruefe(`Vertrag-Gegner „${art}“`, treffer.length >= 1,
    `${treffer.length}x in ${[...new Set(treffer.map((n) => n.map))].join(',')}`);
}
for (const id of ['handelsstadt', 'fischerdorf', 'bergdorf', 'holzfaellerdorf'])
  pruefe(`Vertrag-Region ${id}`, welt.regions.some((r) => r.id === id));
pruefe('Vertrag-Region vulkan (in aschenreich.json)',
  (maps.get('aschenreich').regions ?? []).some((r) => r.id === 'vulkan'));

console.log(fehler ? `\n${fehler} Fehler` : '\nAlle Strang-C-Prüfungen OK');
process.exit(fehler ? 1 : 0);
