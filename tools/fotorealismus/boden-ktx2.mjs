// CC0-Bodentextur (Poly Haven aerial_ground_rock, Rob Tuytel, CC0)
// als KTX2-Set 'felsboden' (diff/nor/rough, 1024) nach public/texturen/.
// diff zusätzlich als .b64-Textdatei (v1.7.2-Weg, Connector = nur Text;
// nor/rough sind Binärdateien wie alle anderen Sets – Upload-Liste
// kennzeichnet sie, siehe Bericht).
import fs from 'node:fs';
import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';

const imageDecoder = async (b) => {
  const { data, info } = await sharp(b).ensureAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const sets = [
  ['aerial_ground_rock_diff_1k.jpg', 'felsboden_diff.ktx2', false],
  ['aerial_ground_rock_nor_gl_1k.jpg', 'felsboden_nor.ktx2', false], // UASTC: Normalen ohne Block-Artefakte
  ['aerial_ground_rock_rough_1k.jpg', 'felsboden_rough.ktx2', false],
];
for (const [quelle, ziel, uastc] of sets) {
  const jpg = fs.readFileSync(`tools/tooling/cc0/${quelle}`);
  const ktx = Buffer.from(await encodeToKTX2(jpg, {
    isUASTC: uastc, generateMipmap: true, imageDecoder,
  }));
  fs.writeFileSync(`public/texturen/${ziel}`, ktx);
  console.log(ziel, ktx.length, 'Bytes, Magic', ktx.subarray(0, 4).toString('hex'));
  if (ziel.endsWith('_diff.ktx2')) {
    fs.writeFileSync(`public/texturen/${ziel}.b64`, ktx.toString('base64'));
    console.log(`${ziel}.b64`, ktx.toString('base64').length, 'Zeichen');
  }
}
