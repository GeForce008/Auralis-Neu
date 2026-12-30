// Blender-Fachwerkhaus -> eingebettete glTF-Textdatei (Fotorealismus v1.10.0).
// Warum Text: Der GitHub-Connector pusht nur Textdateien (wie alle
// public/modelle/*.gltf). Diffuse wird auf die 1024er Originale aus
// tools/texturen-src/ zurückgesetzt (Blender-Export hatte 512),
// alle Texturen WebP (1024 bleibt), Geometrie meshoptimizer-komprimiert.
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, EXTTextureWebP])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const doc = await io.read('/home/hatch/workspace/blender-haus/fachwerkhaus.glb');
for (const tex of doc.getRoot().listTextures()) {
  const name = tex.getName();
  if (name.endsWith('_diff')) {
    const pfad = `tools/texturen-src/${name}.png`;
    if (fs.existsSync(pfad)) {
      tex.setImage(fs.readFileSync(pfad)).setMimeType('image/png');
      console.log('diffuse 1024 eingesetzt:', name);
    }
  }
}
await doc.transform(
  dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88, resize: [1024, 1024] }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
doc.getRoot().getAsset().generator = 'Auralis Neu Blender-Haus (gltf-transform/meshoptimizer)';
doc.getRoot().getAsset().extras = {
  lizenz: 'Eigenes Werk (Blender, Texturen prozedural erzeugt)',
  quelle: 'tools/fotorealismus/haus-konvertieren.mjs, Quelle ~/workspace/blender-haus/',
};

const { json, resources } = await io.writeJSON(doc);
// Ressourcen als Data-URI einbetten -> eine einzige Textdatei.
for (const buf of json.buffers ?? []) {
  if (buf.uri && resources[buf.uri]) {
    buf.uri = 'data:application/octet-stream;base64,' + Buffer.from(resources[buf.uri]).toString('base64');
  }
}
for (const img of json.images ?? []) {
  if (img.uri && resources[img.uri]) {
    img.uri = `data:${img.mimeType};base64,` + Buffer.from(resources[img.uri]).toString('base64');
  }
}
const ziel = 'public/modelle/fachwerkhaus_blender.gltf';
fs.writeFileSync(ziel, JSON.stringify(json));
const r = doc.getRoot();
let tris = 0;
for (const m of r.listMeshes()) for (const p of m.listPrimitives()) {
  tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
}
console.log(ziel, fs.statSync(ziel).size, 'Bytes, Dreiecke', tris,
  'Texturen', r.listTextures().map((t) => `${t.getName()} ${t.getSize()}`).join(', '));
