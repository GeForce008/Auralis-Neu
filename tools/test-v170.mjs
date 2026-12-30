// v1.7.0: Nur Questgeber/Hauptstory sprechen, Changelog-Daten,
// PBR-Modell-Definitionen + eingebettete glTF-Dateien (CC0).
// Aufruf: node tools/test-v170.mjs  (Exit 1 bei Fehlern)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'auralis-v170-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, [
  `export { darfSprechen, STORY_SPRECHER } from '${join(wurzel, 'src/engine/stimme.ts')}';`,
  `export { ALLE_QUESTS } from '${join(wurzel, 'src/game/story.ts')}';`,
  `export { CHANGELOG } from '${join(wurzel, 'src/ui/changelog.ts')}';`,
  `export { PBR_MODELLE } from '${join(wurzel, 'src/world/pbr-modelle.ts')}';`,
].join('\n'));
const ziel = join(tmp, 'bundle.mjs');
execFileSync(join(wurzel, 'node_modules/.bin/esbuild'),
  [entry, '--bundle', '--format=esm', `--outfile=${ziel}`], { stdio: 'inherit' });
const m = await import(pathToFileURL(ziel).href);

let fails = 0;
const check = (n, ok, extra = '') => {
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + n + (extra ? ' – ' + extra : ''));
  if (!ok) fails++;
};

// ---------- Stimmen-Gate ----------
const geber = new Set(m.ALLE_QUESTS.map((q) => q.geber));
check('Questgeber vorhanden', geber.size >= 15, `${geber.size} Geber`);
for (const name of ['Bürgermeisterin Elna', 'Wirtin Marla', 'Schmied Bram',
  'Jägerin Fenja', 'Aschenpriesterin Nyra']) {
  check(`Questgeber spricht: ${name}`, m.darfSprechen(name, geber));
}
for (const name of ['Bürgerin Finn', 'Stadtwache', 'Bürger', 'Händler Pius',
  'Netzmacher Joris', 'Mädchen Lotta', 'Hofhund']) {
  check(`Nicht-Questgeber schweigt: ${name}`, !m.darfSprechen(name, geber));
}
check('Erzähler spricht (Hauptstory)', m.darfSprechen('Erzähler', geber));
check('Malachar spricht (Hauptstory)', m.darfSprechen('Aschenfürst Malachar', geber));

// ---------- Changelog ----------
check('Changelog neueste zuerst',
  m.CHANGELOG[0]?.version === '1.11.0' && m.CHANGELOG[1]?.version === '1.10.0');
check('Changelog Einträge vollständig',
  m.CHANGELOG.every((e) => e.version && e.datum && e.titel && e.punkte.length >= 2),
  `${m.CHANGELOG.length} Einträge`);
const versionen = m.CHANGELOG.map((e) => e.version);
check('Changelog Versionen eindeutig', new Set(versionen).size === versionen.length);

// ---------- PBR-Modelle ----------
check('16 PBR-Modelle', m.PBR_MODELLE.length === 16);
let vorkommen = 0, dreiecke = 0;
for (const def of m.PBR_MODELLE) {
  vorkommen += def.platzierungen.length;
  dreiecke += def.dreiecke;
  const pfad = join(wurzel, 'public/modelle', def.datei);
  const groesse = statSync(pfad).size;
  const gltf = JSON.parse(readFileSync(pfad, 'utf8'));
  const eingebettet = (gltf.buffers ?? []).every((b) => !b.uri || b.uri.startsWith('data:')) // meshopt-Fallback-Puffer ohne URI
    && (gltf.images ?? []).every((i) => i.uri?.startsWith('data:image/'));
  const pbr = (gltf.materials ?? []).some((mat) =>
    mat.pbrMetallicRoughness?.baseColorTexture && (mat.normalTexture || def.id.startsWith('haus-')));
  check(`PBR ${def.id}: glTF eingebettet + PBR-Material`,
    eingebettet && pbr && groesse < 1024 * 1024,
    `${Math.round(groesse / 1024)} KB, ${def.platzierungen.length} Vorkommen`);
  check(`PBR ${def.id}: Lizenz vermerkt (CC0 oder Eigenwerk)`,
    gltf.asset?.extras?.lizenz === 'CC0 1.0'
    || /Eigenes Werk/.test(gltf.asset?.extras?.lizenz ?? ''));
}
check('PBR Vorkommen >= 20', vorkommen >= 20, `${vorkommen}`);
check('PBR Dreiecke Budget < 90k (16 Modelle)', dreiecke < 90000, `${dreiecke}`);

console.log(fails ? `\n${fails} FEHLER` : '\nAlle v1.7.0-Tests OK');
process.exit(fails ? 1 : 0);
