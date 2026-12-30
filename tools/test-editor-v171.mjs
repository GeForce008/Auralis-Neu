// v1.7.2 Editor-Anpassung: PBR-Modelle sind echte Map-Objekte.
// Prüft Katalog (Typen/Kategorie/Gasthaus/Gildenhaus/Häuser), Seed-
// Migration alter Maps (kein Verschwinden, kein Wiederbeleben nach
// Löschen), welt.json-Stand und Versionsgleichheit Spiel/Editor.
// Aufruf: node tools/test-editor-v171.mjs  (Exit 1 bei Fehlern)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'auralis-v171-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, [
  `export { CATALOG, istPbrTyp, PBR_TYPES } from '${join(wurzel, 'src/world/catalog.ts')}';`,
  `export { brauchtPbrSeed, pbrSeedObjekte, pbrPlatzierungenAusMap, PBR_MODELLE } from '${join(wurzel, 'src/world/pbr-seed.ts')}';`,
  `export { validateMap } from '${join(wurzel, 'src/world/mapformat.ts')}';`,
  `export { SPIEL_VERSION } from '${join(wurzel, 'src/version.ts')}';`,
  `export { CHANGELOG } from '${join(wurzel, 'src/ui/changelog.ts')}';`,
  `export { EREIGNISSE } from '${join(wurzel, 'src/game/welt-ereignisse.ts')}';`,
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

// ---------- Version ----------
check('Version 1.10.0 (Spiel = Editor, eine Quelle)', m.SPIEL_VERSION === '1.10.0');
check('Hauptmenü-Changelog oben v1.10.0', m.CHANGELOG[0]?.version === '1.10.0');
const pkg = JSON.parse(readFileSync(join(wurzel, 'package.json'), 'utf8'));
check('package.json 1.10.0', pkg.version === '1.10.0');

// ---------- Katalog: neue Inhalte platzierbar ----------
for (const typ of ['pbr-fass', 'pbr-kiste', 'pbr-tisch', 'pbr-felsen']) {
  const e = m.CATALOG[typ];
  check(`Katalog ${typ} in Kategorie PBR-Modelle`,
    !!e && e.category === 'PBR-Modelle' && m.istPbrTyp(typ) && e.build().length > 0,
    e ? `${e.name}, Höhe ${e.height} m` : 'fehlt');
}
for (const typ of ['gasthaus', 'gildenhaus', 'haus-reihenhaus', 'haus-fischer',
  'haus-berg', 'bruecke', 'steinbruecke']) {
  check(`Katalog ${typ} vorhanden (Editor erbt Spiel-Katalog)`, !!m.CATALOG[typ],
    m.CATALOG[typ]?.name ?? 'fehlt');
}
check('PBR-Höhen = glTF-Zielhöhen',
  m.PBR_MODELLE.every((d) => Math.abs(m.CATALOG[d.typ].height - d.hoehe) < 0.01));

// ---------- Seed-Migration ----------
const welt = JSON.parse(readFileSync(join(wurzel, 'src/maps/welt.json'), 'utf8'));
check('welt.json gültig (Format v1)', m.validateMap(structuredClone(welt)).ok);
const pbrInWelt = welt.objects.filter((o) => m.istPbrTyp(o.type));
check('welt.json trägt 71 PBR-Objekte + Marker',
  pbrInWelt.length === 71 && welt.pbrSeedMigriert === true, `${pbrInWelt.length}`);
check('welt.json braucht keinen Seed mehr', !m.brauchtPbrSeed(welt));
const ids = new Set(welt.objects.map((o) => o.id));
check('PBR-IDs eindeutig', pbrInWelt.every((o) => ids.has(o.id))
  && new Set(pbrInWelt.map((o) => o.id)).size === pbrInWelt.length);

// Alte Cloud-Map (vor v1.7.2): keine PBR-Objekte, kein Marker.
const alt = structuredClone(welt);
alt.objects = alt.objects.filter((o) => !m.istPbrTyp(o.type));
delete alt.pbrSeedMigriert;
check('Alte Map: Seed wird gebraucht (nichts verschwindet)', m.brauchtPbrSeed(alt));
let orte = 0;
for (const liste of m.pbrPlatzierungenAusMap(alt).values()) orte += liste.length;
check('Alte Map: Spiel zeigt 71 Seed-Vorkommen', orte === 71, `${orte}`);

// Mapper hat alle PBR gelöscht und veröffentlicht: Marker bleibt.
const leer = structuredClone(welt);
leer.objects = leer.objects.filter((o) => !m.istPbrTyp(o.type));
check('Gelöschte PBR bleiben gelöscht (kein Wiederbeleben)',
  !m.brauchtPbrSeed(leer) && m.pbrPlatzierungenAusMap(leer).size === 0);

// Dungeon ohne PBR bekommt keinen Oberwelt-Seed, eigene PBR gehen aber.
const dungeon = { ...structuredClone(welt), id: 'keller', objects: [], pbrSeedMigriert: undefined };
check('Dungeon: kein Seed', !m.brauchtPbrSeed(dungeon));
dungeon.objects = [{ id: 'pbr-fass-1', type: 'pbr-fass', x: 1, y: 0, z: 2, ry: 0, s: 1 }];
check('Dungeon: eigenes PBR-Objekt wird gerendert',
  m.pbrPlatzierungenAusMap(dungeon).get('fass')?.length === 1);

// Seed-Objekte = exakt die v1.7.0-Orte.
const seed = m.pbrSeedObjekte();
check('Seed = 71 Objekte mit stabilen IDs',
  seed.length === 71 && seed.every((o) => o.id.startsWith(`${o.type}-seed-`)));

// ---------- Ereignis-Orte für Editor-Karte ----------
check('8 Ereignis-Orte mit Koordinaten',
  m.EREIGNISSE.length === 8
  && m.EREIGNISSE.every((e) => Number.isFinite(e.x) && Number.isFinite(e.z)));

console.log(fails ? `\n${fails} FEHLER` : '\nAlle v1.7.2-Editor-Tests OK');
process.exit(fails ? 1 : 0);
