// Fotorealismus v1.10.0: Blender-Haus, CC0-Foto-Boden, Licht.
import { readFileSync, existsSync, statSync } from 'node:fs';
let fehler = 0;
const ok = (n, b) => { console.log((b ? 'OK  ' : 'FEHL') + ' ' + n); if (!b) fehler++; };
const lies = (p) => readFileSync(p, 'utf8');

// 1 Blender-Haus: eingebettete glTF, meshopt, WebP 1024, Dreiecke
const hausPfad = 'public/modelle/fachwerkhaus_blender.gltf';
ok('Blender-Haus vorhanden', existsSync(hausPfad));
const haus = JSON.parse(lies(hausPfad));
ok('Haus eingebettet (nur Data-URIs)',
  [...(haus.buffers || []), ...(haus.images || [])]
    .every((x) => !x.uri || x.uri.startsWith('data:')));
ok('Haus meshoptimizer + WebP Extensions',
  haus.extensionsRequired?.includes('EXT_meshopt_compression')
  && haus.extensionsRequired?.includes('EXT_texture_webp'));
const tris = haus.meshes.reduce((a, m) => a + m.primitives
  .reduce((b, pr) => b + haus.accessors[pr.indices].count / 3, 0), 0);
ok(`Haus Dreiecke ${tris} = 3556`, tris === 3556);
ok(`Haus Größe ${Math.round(statSync(hausPfad).size / 1024)} KB < 700 KB`,
  statSync(hausPfad).size < 700 * 1024);
ok('Haus 15 Texturen (5 Sets diff/nor/rough)', haus.images.length === 15);
ok('Haus Lizenz eigenes Werk in extras',
  /Eigenes Werk/.test(haus.asset?.extras?.lizenz ?? ''));

const katalog = lies('src/world/catalog.ts');
ok('Katalog pbr-haus-blender + Kollision',
  katalog.includes("'pbr-haus-blender':")
  && katalog.includes("ende(p, 'pbr-haus-blender')")
  && katalog.includes("'pbr-haus-blender'] as const"));
ok('TEXTURE_SETS enthält felsboden', katalog.includes("'felsboden'"));
const seed = lies('src/world/pbr-seed.ts');
ok('Seed-Def haus-blender Sichtweite 340',
  seed.includes("typ: 'pbr-haus-blender'") && seed.includes('sichtweite: 340'));
const welt = JSON.parse(lies('src/maps/welt.json'));
ok('Welt 3 Blender-Häuser',
  welt.objects.filter((o) => o.type === 'pbr-haus-blender').length === 3);
ok('MeshoptDecoder im Loader',
  lies('src/world/pbr-modelle.ts').includes('setMeshoptDecoder'));

// 2 Boden CC0-KTX2
for (const f of ['felsboden_diff.ktx2', 'felsboden_nor.ktx2', 'felsboden_rough.ktx2']) {
  const p = `public/texturen/${f}`;
  const magic = existsSync(p) && readFileSync(p).subarray(0, 4).toString('hex');
  ok(`${f} KTX2-Magic`, magic === 'ab4b5458');
}
ok('felsboden_diff.ktx2.b64 vorhanden + dekodierbar',
  Buffer.from(lies('public/texturen/felsboden_diff.ktx2.b64'), 'base64')
    .subarray(0, 4).toString('hex') === 'ab4b5458');
const ground = lies('src/world/ground.ts');
ok('Boden-Shader uTexFels in Fels- + Erd-Layer',
  ground.includes('uniform sampler2D uTexFels')
  && (ground.match(/gDetail\(uTexFels/g) || []).length === 2);
ok('Loader übergibt fels-Textur',
  lies('src/world/loader.ts').includes("fels: tex('felsboden')"));
ok('main lädt felsboden-Set', lies('src/main.ts').includes("'felsboden'"));
const editorMat = lies('src/editor/materials.ts');
ok('Editor kennt felsboden + uTexFels',
  editorMat.includes("'felsboden'") && editorMat.includes("felsboden: 'uTexFels'"));

// 3 Licht Spiel = Editor
const wetter = lies('src/engine/wetter.ts');
ok('Sonne Tag 3.15 / Fülllicht 0.92 / Nebel 95-600',
  wetter.includes('sonnenStaerke: 3.15') && wetter.includes('hemiStaerke: 0.92')
  && wetter.includes('nebelNah = 95, nebelFern = 600'));
ok('Exposure Spiel 1.12', lies('src/main.ts').includes('exposure: 1.12'));
const editor = lies('src/editor/editor.ts');
ok('Editor Licht wie Spiel (Sonne/Hemi/Exposure/normalBias)',
  editor.includes('DirectionalLight(0xfff0d2, 3.05)')
  && editor.includes('0x4a5238, 0.92')
  && editor.includes('toneMappingExposure = 1.12')
  && editor.includes('shadow.normalBias = 0.05'));

// Version eine Quelle + Lizenzen
ok('Version >=1.10.0 (eine Quelle)', lies('src/version.ts').includes("'1.11.0'")
  && lies('package.json').includes('"version": "1.11.0"'));
const liz = lies('LIZENZEN.md');
ok('LIZENZEN: Blender-Haus + Aerial Ground Rock CC0',
  liz.includes('fachwerkhaus_blender.gltf') && liz.includes('Aerial Ground Rock'));

console.log(fehler ? `\n${fehler} FEHLER` : '\nAlle v1.10.0-Checks grün');
process.exit(fehler ? 1 : 0);
