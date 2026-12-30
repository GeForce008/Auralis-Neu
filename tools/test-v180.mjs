// v1.8.0 Grafik-Paket: PBR-Modelle, Katalog, Welt, Version, HUD.
import { readFileSync, existsSync, statSync } from 'node:fs';
let fehler = 0;
const ok = (n, b) => { console.log((b ? 'OK  ' : 'FEHL') + ' ' + n); if (!b) fehler++; };
const modelle = ['painted_wooden_bench','wooden_lantern_01','wooden_bucket_01','stone_fire_pit','fern_02'];
for (const m of modelle) {
  const p = `public/modelle/${m}.gltf`;
  ok(`${m} vorhanden`, existsSync(p));
  if (!existsSync(p)) continue;
  const d = JSON.parse(readFileSync(p, 'utf8'));
  ok(`${m} eingebettet (keine externen URIs)`,
    [...(d.buffers||[]), ...(d.images||[])].every(x => !x.uri || x.uri.startsWith('data:')));
  ok(`${m} Größe < 900 KB (${Math.round(statSync(p).size/1024)} KB)`, statSync(p).size < 900*1024);
}
const katalog = readFileSync('src/world/catalog.ts', 'utf8');
for (const t of ['pbr-bank','pbr-laterne','pbr-eimer','pbr-feuerstelle','pbr-farn'])
  ok(`Katalog ${t}`, katalog.includes(`'${t}':`));
const welt = JSON.parse(readFileSync('src/maps/welt.json', 'utf8'));
const neu = welt.objects.filter(o => ['pbr-bank','pbr-laterne','pbr-eimer','pbr-feuerstelle','pbr-farn'].includes(o.type));
ok(`Welt neue PBR-Orte 26 (${neu.length})`, neu.length === 26);
ok('IDs eindeutig', new Set(welt.objects.map(o=>o.id)).size === welt.objects.length);
ok('Version 1.11.0', readFileSync('src/version.ts','utf8').includes("'1.11.0'"));
ok('Changelog 1.8.0', readFileSync('src/ui/changelog.ts','utf8').includes("version: '1.8.0'"));
const liz = readFileSync('LIZENZEN.md','utf8');
for (const m of modelle) ok(`Lizenz ${m}`, liz.includes(m));
console.log(fehler ? `\n${fehler} FEHLER` : '\nALLE OK');
process.exit(fehler ? 1 : 0);
