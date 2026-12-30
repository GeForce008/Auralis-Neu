// Strang 2 (v1.9.0-Paket): CC0-Häuser/Bäume – Modelle, Katalog, Welt, Lizenzen.
import { readFileSync, existsSync, statSync } from 'node:fs';
let fehler = 0;
const ok = (n, b) => { console.log((b ? 'OK  ' : 'FEHL') + ' ' + n); if (!b) fehler++; };

const modelle = {
  'building_home_a_red': 1011, 'building_home_b_red': 1393,
  'building_blacksmith_red': 2410, 'fir_sapling': 12191,
  'pine_sapling_small': 11319, 'island_tree_02': 14281,
};
function bildGroesse(uri) {
  const buf = Buffer.from(uri.split(',')[1], 'base64');
  if (buf[0] === 0x89) return [buf.readUInt32BE(16), buf.readUInt32BE(20)]; // PNG
  for (let i = 2; i < buf.length - 9;) { // JPEG-Segmente
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3)
      return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  return [0, 0];
}
for (const [m, trisSoll] of Object.entries(modelle)) {
  const p = `public/modelle/${m}.gltf`;
  ok(`${m} vorhanden`, existsSync(p));
  if (!existsSync(p)) continue;
  const d = JSON.parse(readFileSync(p, 'utf8'));
  ok(`${m} eingebettet (keine externen URIs)`,
    [...(d.buffers || []), ...(d.images || [])]
      .every(x => !x.uri || x.uri.startsWith('data:')));
  const tris = d.meshes.reduce((a, mesh) => a + mesh.primitives
    .reduce((b, pr) => b + d.accessors[pr.indices].count / 3, 0), 0);
  ok(`${m} Dreiecke ${tris} < 15000`, tris < 15000 && tris === trisSoll);
  ok(`${m} Größe ${Math.round(statSync(p).size / 1024)} KB < 900 KB`,
    statSync(p).size < 900 * 1024);
  ok(`${m} Texturen 512`,
    (d.images || []).every(img => bildGroesse(img.uri).every(v => v === 512)));
  ok(`${m} CC0-Quelle in asset.extras`,
    d.asset?.extras?.lizenz === 'CC0 1.0' && !!d.asset?.extras?.quelle);
}

const katalog = readFileSync('src/world/catalog.ts', 'utf8');
const typen = ['pbr-haus-a', 'pbr-haus-b', 'pbr-haus-schmiede',
  'pbr-baum-tanne', 'pbr-baum-kiefer', 'pbr-baum-laub'];
for (const t of typen) {
  ok(`Katalog ${t} (PBR-Modelle)`,
    katalog.includes(`'${t}':`) && katalog.includes(`'${t}',`) || katalog.includes(`'${t}']`));
}
ok('Haus-Kollision als Box (colliders)', katalog.includes("ende(p, 'pbr-haus-a')")
  && katalog.includes("ende(p, 'pbr-haus-schmiede')"));

const seed = readFileSync('src/world/pbr-seed.ts', 'utf8');
for (const t of typen) ok(`Seed-Def ${t}`, seed.includes(`typ: '${t}'`));
ok('Sichtweite Häuser 320 / Bäume 220',
  (seed.match(/sichtweite: 320/g) || []).length === 3
  && (seed.match(/sichtweite: 220/g) || []).length === 3);

const welt = JSON.parse(readFileSync('src/maps/welt.json', 'utf8'));
const neu = welt.objects.filter(o => typen.includes(o.type));
ok(`Welt neue Orte 15 (${neu.length})`, neu.length === 15);
ok('IDs eindeutig', new Set(welt.objects.map(o => o.id)).size === welt.objects.length);
const alt = welt.objects.filter(o => !typen.includes(o.type));
const minAbstand = Math.min(...neu.map(o =>
  Math.min(...alt.map(a => Math.hypot(a.x - o.x, a.z - o.z)))));
ok(`Kein Überbauen: min. Abstand zu Bestand ${minAbstand.toFixed(1)} m > 8 m`,
  minAbstand > 8);

const liz = readFileSync('LIZENZEN.md', 'utf8');
for (const m of Object.keys(modelle)) ok(`Lizenz-Eintrag ${m}`, liz.includes(m));
ok('Lizenz Kay Lousberg + Poly Haven',
  liz.includes('Kay Lousberg') && liz.includes('polyhaven.com/a/fir_sapling'));

console.log(fehler ? `\n${fehler} FEHLER` : '\nALLE OK');
process.exit(fehler ? 1 : 0);
