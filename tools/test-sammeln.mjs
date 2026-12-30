// Node-Test Sammel-Knoten (v1.1.1 Bugliste Strand 4).
// Aufruf: node tools/test-sammeln.mjs   (aus beliebigem Verzeichnis)
// Prüft: Knoten nur an echten Map-Objekten (Position = Objektposition,
// kein Zufalls-Punkt), Salzgrotte nur Salz + Spitzhacke (kein Holz),
// Salz in der Welt nur an Salzberg/Salzpfanne, Maps ohne Rohstoff-
// Objekte ohne Knoten, Werkzeug-/Erschöpfungs-/Respawn-Regeln und
// Erreichbarkeit großer Objekte ab der Objektkante.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from '../node_modules/typescript/lib/typescript.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const check = (name, ok, extra = '') => {
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (extra ? ' – ' + extra : ''));
  if (!ok) fails++;
};
const transpile = (rel) => ts.transpileModule(readFileSync(join(ROOT, rel), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const dataUrl = (js) => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');

// sammeln.ts importiert three (nur Group) + lager (materialName):
// three durch Minimal-Stub ersetzen, lager echt einbinden.
const threeStub = dataUrl('export class Group { constructor(){ this.name=""; } add(){} remove(){} }');
const lagerUrl = dataUrl(transpile('src/game/lager.ts'));
const sammelnJs = transpile('src/game/sammeln.ts')
  .replaceAll("from 'three'", `from '${threeStub}'`)
  .replaceAll("from './lager'", `from '${lagerUrl}'`);
const { SammelSystem, KNOTEN_DEFS, knotenArtFuerObjekt } = await import(dataUrl(sammelnJs));

const fakeScene = { add() {}, remove() {} };
const maps = readdirSync(join(ROOT, 'src/maps')).filter((f) => f.endsWith('.json')).sort()
  .map((f) => JSON.parse(readFileSync(join(ROOT, 'src/maps', f), 'utf8')));

const BAUM_TYPEN = ['baum', 'kiefer', 'tanne', 'birke', 'eiche-alt', 'toter-baum', 'baumstumpf'];
const proMap = new Map();
for (const map of maps) {
  const sys = new SammelSystem(fakeScene, {});
  const { anzahl } = sys.spawnAusMap(map, { hoeheBei: () => 0 });
  const knoten = sys.knotenListe();
  proMap.set(map.id, { sys, knoten, map });
  const objekte = new Map(map.objects.map((o) => [o.id, o]));
  const zaehler = {};
  for (const k of knoten) zaehler[k.art] = (zaehler[k.art] ?? 0) + 1;
  console.log(`MAP ${map.id}: ${anzahl} Knoten`, JSON.stringify(zaehler));

  // Jeder Knoten hängt an einem echten Objekt, exakt an dessen Position.
  check(`${map.id}: jeder Knoten an echtem Objekt`, knoten.every((k) => {
    const o = objekte.get(k.objektId);
    return o && o.type === k.objektTyp && o.x === k.x && o.z === k.z
      && knotenArtFuerObjekt(o.type, map.id, o.id)?.art === k.art;
  }));
  check(`${map.id}: keine doppelten Knoten-IDs`,
    new Set(knoten.map((k) => k.id)).size === knoten.length);
  check(`${map.id}: Holz nur von Baum-Objekten`,
    knoten.filter((k) => KNOTEN_DEFS[k.art].material === 'holz')
      .every((k) => BAUM_TYPEN.includes(k.objektTyp)));
  // Determinismus: zweiter Spawn = gleiche IDs/Arten/Positionen.
  const sys2 = new SammelSystem(fakeScene, {});
  sys2.spawnAusMap(map, { hoeheBei: () => 0 });
  check(`${map.id}: Spawn deterministisch`,
    JSON.stringify(sys2.knotenListe().map((k) => [k.id, k.art, k.x, k.z]))
    === JSON.stringify(knoten.map((k) => [k.id, k.art, k.x, k.z])));
}

// 1) Salzgrotte: nur Salz an Kristallen/Stalagmiten/Salzbergen/Pfannen.
{
  const { sys, knoten } = proMap.get('salzgrotte');
  check('Salzgrotte: Knoten vorhanden', knoten.length > 0, `${knoten.length}`);
  check('Salzgrotte: alle Knoten Salz (kein Baum/Holz)',
    knoten.every((k) => k.art === 'salz' && KNOTEN_DEFS[k.art].material === 'salz'));
  check('Salzgrotte: Salz nur an Kristall/Stalagmit/Salzberg/Salzpfanne',
    knoten.every((k) => ['eis-kristall', 'stalagmit', 'salzberg', 'salzpfanne'].includes(k.objektTyp)));
  const k = knoten[0];
  check('Salzgrotte: Axt wird abgelehnt (Spitzhacke nötig)',
    sys.abbauen(k.id, 'axt').ok === false && sys.abbauen(k.id, null).ok === false);
  const r = sys.abbauen(k.id, 'spitzhacke');
  check('Salzgrotte: Spitzhacke gibt Salz', r.ok && r.ertrag.id === 'salz' && r.ertrag.anzahl > 0,
    JSON.stringify(r.ertrag));
  check('Salzgrotte: Hinweis nennt Salzfelsen/Spitzhacke/Salz',
    /Salzfelsen.*Spitzhacke.*Salz/.test(sys.hinweis(k)), sys.hinweis(k));
}

// 2) Welt (Salzbucht = Region hafen): Salz nur an Salzberg/Salzpfanne.
{
  const { knoten } = proMap.get('welt');
  const salz = knoten.filter((k) => k.art === 'salz');
  check('Welt: Salz-Knoten vorhanden', salz.length > 0, `${salz.length}`);
  check('Welt: Salz nur an Salzberg/Salzpfanne',
    salz.every((k) => ['salzberg', 'salzpfanne'].includes(k.objektTyp)));
  check('Welt: Stroh nur an Heuballen/Heuschober',
    knoten.filter((k) => k.art === 'strohfeld')
      .every((k) => ['heuballen', 'heuschober'].includes(k.objektTyp)));
  check('Welt: Eis-Kristall (Bergdorf) ist kein Knoten',
    knoten.every((k) => k.objektTyp !== 'eis-kristall'));
  check('Welt: Lehm nur an sichtbarer Lehmgrube, kein Schwefel ohne Objekt',
    knoten.filter((k) => k.art === 'lehmgrube').every((k) => k.objektTyp === 'lehmgrube')
    && knoten.every((k) => k.art !== 'schwefel'));
}

// 3) Eishöhle: Kristalle sind Deko, Stalagmiten Stein – kein Salz.
{
  const { knoten } = proMap.get('eishoehle');
  check('Eishöhle: kein Salz', knoten.every((k) => k.art !== 'salz'));
  check('Eishöhle: Eis-Kristall ohne Knoten, Stalagmit = Fels',
    knoten.every((k) => k.objektTyp !== 'eis-kristall')
    && knoten.filter((k) => k.objektTyp === 'stalagmit').every((k) => k.art === 'fels'));
}

// 4) Maps ohne Rohstoff-Objekte: keine Knoten erfunden.
for (const id of ['kanalisation', 'tempel']) {
  check(`${id}: 0 Knoten (keine Rohstoff-Objekte)`, proMap.get(id).knoten.length === 0);
}
{
  const sys = new SammelSystem(fakeScene, {});
  const leer = { id: 'leer', name: 'Leer', size: 64, objects: [], regions: [] };
  check('Leere Map: 0 Knoten', sys.spawnAusMap(leer).anzahl === 0);
  const nurDeko = { ...leer, id: 'deko', objects: [
    { id: 'h1', type: 'haus', x: 0, y: 0, z: 0, ry: 0, s: 1 },
    { id: 'k1', type: 'kiste', x: 5, y: 0, z: 0, ry: 0, s: 1 },
  ] };
  check('Nur Deko/Gebäude: 0 Knoten', sys.spawnAusMap(nurDeko).anzahl === 0);
}

// 5) Mine: Erzadern geben Erz (Eisen/Kupfer/Gold), Spitzhacke nötig.
{
  const { sys, knoten } = proMap.get('mine');
  const erz = knoten.filter((k) => k.objektTyp === 'erz-ader');
  check('Mine: Erzadern vorhanden', erz.length > 0, `${erz.length}`);
  check('Mine: Erzadern = Eisen/Kupfer/Gold',
    erz.every((k) => ['eisenerz', 'kupfererz', 'golderz'].includes(k.art)),
    JSON.stringify(erz.reduce((a, k) => ({ ...a, [k.art]: (a[k.art] ?? 0) + 1 }), {})));
  check('Mine: Axt an Erzader abgelehnt', sys.abbauen(erz[0].id, 'eisenaxt').ok === false);
}

// 6) Großes Objekt erreichbar: Spieler an der Kollision-Kante des
//    größten Salzbergs (Radius > Interaktionsdistanz ab Zentrum).
{
  const { sys, knoten } = proMap.get('salzgrotte');
  const gross = knoten.reduce((a, k) => (k.radius > a.radius ? k : a));
  check('Salzgrotte: größter Salzberg-Radius > 3,4 m', gross.radius > 3.4,
    `r=${gross.radius.toFixed(2)}`);
  const anKante = { x: gross.x + gross.radius + 0.4, z: gross.z };
  check('Salzgrotte: Knoten an Objektkante gefunden (E-Reichweite 3,4)',
    sys.naechsterKnoten(anKante, 3.4)?.id === gross.id);
  check('Salzgrotte: weit weg kein Knoten',
    sys.naechsterKnoten({ x: gross.x + 60, z: gross.z + 60 }, 3.4) === null);
}

// 7) Erschöpfung + Respawn + falsches Werkzeug ohne Zustandswechsel.
{
  const sys = new SammelSystem(fakeScene, {});
  sys.spawnAusMap({ id: 'test', name: 'Test', size: 64, regions: [], objects: [
    { id: 'b1', type: 'baum', x: 0, y: 0, z: 0, ry: 0, s: 1 },
  ] });
  const k = sys.knotenListe()[0];
  check('Baum: Spitzhacke abgelehnt, kein Treffer verbraucht',
    sys.abbauen(k.id, 'spitzhacke').ok === false && k.restTreffer === KNOTEN_DEFS.baum.treffer);
  let r;
  for (let i = 0; i < KNOTEN_DEFS.baum.treffer; i++) r = sys.abbauen(k.id, 'axt');
  check('Baum: nach Treffern erschöpft, Ertrag Holz',
    r.ok && r.erschoepft && r.ertrag.id === 'holz' && !k.bereit);
  check('Baum: erschöpft kein E-Knoten + Abbau abgelehnt',
    sys.naechsterKnoten({ x: 1, z: 0 }, 3.4) === null && sys.abbauen(k.id, 'axt').ok === false);
  const wieder = sys.update(KNOTEN_DEFS.baum.respawnSek + 1);
  check('Baum: Respawn nach Timer', wieder.includes(k.id) && k.bereit
    && k.restTreffer === KNOTEN_DEFS.baum.treffer);
  check('Draw Calls der Knoten = 0 (Map-Objekt ist die Darstellung)', sys.drawCalls === 0);
}

console.log(fails === 0 ? '\nALLE TESTS OK' : `\n${fails} FEHLER`);
process.exit(fails === 0 ? 0 : 1);
