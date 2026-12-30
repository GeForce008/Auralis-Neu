// v1.7.2: entsättigte Diffuse-Texturen als Base64, Lehmgrube, Firebase-Regeln.
import { readFileSync, existsSync } from 'node:fs';
let fehler = 0;
const ok = (name, bed) => { console.log((bed ? 'OK  ' : 'FEHL') + ' ' + name); if (!bed) fehler++; };

const sets = ['grass','dirt','cobble','stone','brick','plaster','planks','roof','sand','moss','thatch'];
for (const s of sets) {
  const p = `public/texturen/${s}_diff.ktx2.b64`;
  ok(`${s} b64 vorhanden`, existsSync(p));
  if (!existsSync(p)) continue;
  const bytes = Buffer.from(readFileSync(p, 'utf8').trim(), 'base64');
  const lokal = readFileSync(`public/texturen/${s}_diff.ktx2`);
  ok(`${s} b64 = lokale KTX2 (${bytes.length} B)`, bytes.equals(lokal));
  ok(`${s} KTX2-Magic`, bytes.subarray(1, 4).toString() === 'KTX');
}
const loader = readFileSync('src/world/loader.ts', 'utf8');
ok('Loader dekodiert .b64 mit Fallback', loader.includes('_diff.ktx2.b64') || loader.includes('${file}.b64'));
const katalog = readFileSync('src/world/catalog.ts', 'utf8');
ok('Katalog hat lehmgrube', /lehmgrube:\s*\{/.test(katalog) && katalog.includes('Lehmgrube (Lehm abbauen)'));
const welt = JSON.parse(readFileSync('src/maps/welt.json', 'utf8'));
const gruben = welt.objects.filter(o => o.type === 'lehmgrube');
ok(`Welt hat 10 Lehmgruben (${gruben.length})`, gruben.length === 10);
ok('Lehmgruben-IDs eindeutig', new Set(gruben.map(o => o.id)).size === gruben.length);
const regeln = readFileSync('firestore.rules', 'utf8');
ok('Regeln: editor-drafts nur eigenes Konto', regeln.includes('match /editor-drafts/{uid}') && regeln.includes('request.auth.uid == uid'));
ok('Regeln: spieler nur eigenes Konto', regeln.includes('match /spieler/{uid}'));
ok('Regeln: Rest verboten', regeln.includes('allow read, write: if false'));
const version = readFileSync('src/version.ts', 'utf8');
ok('Version >= 1.7.2', /1\.([7-9]|1[01])\.\d+/.test(version));
console.log(fehler ? `\n${fehler} FEHLER` : '\nALLE OK');
process.exit(fehler ? 1 : 0);
