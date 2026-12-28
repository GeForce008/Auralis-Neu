// Auralis Neu – Test der Editor-Entwurf-Sicherung (v1.1.5, ohne Browser).
// Prüft die reine Logik aus src/editor/entwurf-speicher.ts: Rohdaten
// defensiv lesen, neuester Entwurf gewinnt (IndexedDB vs. localStorage
// vs. Cloud). Lauf: npm run test:entwurf

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const ziel = join(mkdtempSync(join(tmpdir(), 'auralis-entwurf-test-')), 'entwurf.mjs');
execFileSync(join(wurzel, 'node_modules/.bin/esbuild'), [
  join(wurzel, 'src/editor/entwurf-speicher.ts'),
  '--bundle', '--format=esm', `--outfile=${ziel}`,
], { stdio: 'inherit' });
const { entwurfAusRohdaten, neuesterEntwurf } = await import(pathToFileURL(ziel).href);

let fehler = 0;
function pruefe(name, bedingung) {
  console.log(`${bedingung ? 'OK  ' : 'FEHL'} ${name}`);
  if (!bedingung) fehler++;
}

const welt = JSON.parse(readFileSync(join(wurzel, 'src/maps/welt.json'), 'utf8'));

// Neueres Format (savedAtMs) + altes Format (nur savedAt-ISO, vor v1.1.5)
const neu = entwurfAusRohdaten({ savedAtMs: 2000, map: welt }, 'lokal');
pruefe('Entwurf mit savedAtMs gelesen', neu?.savedAtMs === 2000 && neu.map.id === 'welt'
  && neu.map.objects.length === welt.objects.length && neu.quelle === 'lokal');
const alt = entwurfAusRohdaten(
  { savedAt: new Date(1000).toISOString(), map: welt }, 'lokal');
pruefe('Alter Entwurf (nur savedAt) gelesen', alt?.savedAtMs === 1000);
const cloud = entwurfAusRohdaten({ savedAtMs: 3000, map: welt }, 'cloud');
pruefe('Cloud-Entwurf gelesen', cloud?.quelle === 'cloud' && cloud.savedAtMs === 3000);

// Müll wird verworfen, nie als Entwurf angeboten
pruefe('Müll = null', entwurfAusRohdaten(null, 'lokal') === null
  && entwurfAusRohdaten('x', 'lokal') === null
  && entwurfAusRohdaten({}, 'lokal') === null
  && entwurfAusRohdaten({ savedAtMs: 1, map: { version: 2 } }, 'lokal') === null
  && entwurfAusRohdaten({ savedAtMs: 1, map: null }, 'cloud') === null);

// Neuester gewinnt – egal aus welcher Stufe (Cache-Teillöschung-Szenarien)
pruefe('Neuester gewinnt (Cloud > lokal neu > lokal alt)',
  neuesterEntwurf(alt, neu, cloud) === cloud
  && neuesterEntwurf(neu, alt) === neu
  && neuesterEntwurf(null, alt, null) === alt
  && neuesterEntwurf(null, null) === null
  && neuesterEntwurf() === null);
pruefe('Gleichstand: erster gewinnt (lokal vor Cloud bei gleicher Zeit)',
  neuesterEntwurf(neu, { ...cloud, savedAtMs: 2000 }) === neu);

console.log(fehler ? `\n${fehler} Fehler` : '\nAlle Entwurf-Tests OK');
process.exit(fehler ? 1 : 0);
