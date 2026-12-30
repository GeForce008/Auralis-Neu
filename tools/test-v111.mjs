// v1.11 Fotorealismus Bestand
import { readFileSync } from 'node:fs';
let f=0; const ok=(n,b)=>{console.log((b?'OK  '+n:'FEHL '+n)); if(!b)f++};
const lies=p=>readFileSync(p,'utf8');
const g=lies('src/engine/grafik-material.ts');
ok('Triplanar Mikrodetail', g.includes('triplanares Mikro-Detail') && g.includes('grafik-v3-foto'));
ok('plain Preset staerker', g.includes('variation: 0.62'));
const c=lies('src/world/catalog.ts');
ok('UV-Kachel 1.7', c.includes('/ 1.7') && !c.includes('/ 2.4'));
ok('Laub moss PBR', c.includes("materialKey: 'moss' }); // v1.11"));
ok('Runde Deko feiner', c.includes('SphereGeometry(r, 16, 11)'));
const fig=lies('src/entities/figures.ts');
ok('Figuren Korn', fig.includes('Stoff/Haut-Korn') && fig.includes('Fell/Knochen-Korn'));
const css=lies('src/style.css');
ok('Dialog keine Ueberlappung', css.includes('.dialog { bottom: 138px; z-index: 60; }'));
ok('Editor Look', lies('src/editor/materials.ts').includes('Editor = Spiel-Look'));
ok('Version 1.11.0', lies('src/version.ts').includes("'1.11.0'") && lies('package.json').includes('"version": "1.11.0"'));
console.log(f?f+' FEHLER':'Alle v1.11-Checks gruen'); process.exit(f?1:0);
