// Strand B UI/Erklären: Logik-Tests für ui/orte, ui/berufe, ui/tutorial
// (reine Funktionen) + Quelltext-Prüfungen der Sperr-/Hook-Verträge.
// Aufruf: node tools/test-ui-erklaeren.mjs
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

let fails = 0;
const check = (name, ok) => {
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name);
  if (!ok) fails++;
};

async function modulLaden(pfad) {
  const r = await build({
    entryPoints: [new URL(pfad, import.meta.url).pathname],
    bundle: true, write: false, format: 'esm', platform: 'node',
    // DOM-Klassen werden nur definiert, nicht ausgeführt.
    external: ['three'],
  });
  return import('data:text/javascript;base64,' +
    Buffer.from(r.outputFiles[0].text).toString('base64'));
}

const orte = await modulLaden('../src/ui/orte.ts');
const berufe = await modulLaden('../src/ui/berufe.ts');
const tutorial = await modulLaden('../src/ui/tutorial.ts');

// --- Orte: echte Koordinaten, alle Pflicht-Dienste in Grauwacht ---
const grauwacht = orte.DIENSTE.filter((d) => d.stadt === 'Grauwacht');
for (const art of ['schmiede', 'lager', 'schneiderei', 'spiegeltisch']) {
  check(`Grauwacht hat ${art}`, grauwacht.some((d) => d.art === art));
}
const bram = orte.dienstOrt('grauwacht-schmiede');
check('Bram an Schmiede (27,13 aus welt.json)', bram.x === 27 && bram.z === 13);
check('Bauplatz (86,86 wie main)', orte.dienstOrt('bauplatz').x === 86);
check('Jede Stadt hat Schmiede+Lager',
  ['Grauwacht', 'Salzbucht', 'Goldmarkt'].every((stadt) =>
    ['schmiede', 'lager'].every((art) =>
      orte.DIENSTE.some((d) => d.stadt === stadt && d.art === art))));
check('IDs eindeutig',
  new Set(orte.DIENSTE.map((d) => d.id)).size === orte.DIENSTE.length);

// Peilung: Spawn (0,42) -> Schmiede (27,13) liegt nordöstlich.
const grad = orte.peilungGrad(0, 42, bram);
check('Peilung Spawn->Bram NO', grad > 20 && grad < 70);
check('Himmelsrichtung Nord', orte.himmelsrichtung(0) === 'Norden');
check('Himmelsrichtung Ost', orte.himmelsrichtung(90) === 'Osten');
check('WegText mit Entfernung', /m nach/.test(orte.wegText(0, 42, bram)));
check('WegText angekommen', orte.wegText(27, 13, bram).includes('du bist da'));
const naechste = orte.naechsteDienste(0, 42, { maxEntfernung: 160, anzahl: 3 });
check('Naechste Dienste sortiert + begrenzt',
  naechste.length === 3 && naechste[0].dist <= naechste[1].dist);
check('Naechste Schmiede ab Spawn = Bram',
  orte.naechsterDienst(0, 42, 'schmiede').ort.id === 'grauwacht-schmiede');

// --- Berufe: XP-Kurve ---
check('6 Berufe inkl. Schmieden/Schneidern',
  berufe.BERUFE.length === 6 &&
  berufe.BERUFE.some((b) => b.id === 'schmieden') &&
  berufe.BERUFE.some((b) => b.id === 'schneidern'));
check('0 XP = Stufe 1', berufe.berufFortschritt(0).stufe === 1);
check('100 XP = Stufe 2', berufe.berufFortschritt(100).stufe === 2);
check('299 XP = Stufe 2, fast 3',
  berufe.berufFortschritt(299).stufe === 2 &&
  berufe.berufFortschritt(299).anteil > 0.99);
check('300 XP = Stufe 3', berufe.berufFortschritt(300).stufe === 3);
check('Obergrenze Stufe 20', berufe.berufFortschritt(999999).stufe === 20);
check('Negativ/NaN sicher',
  berufe.berufFortschritt(-5).stufe === 1 &&
  berufe.berufFortschritt(NaN).stufe === 1);
check('Jeder Beruf erklaert Nutzen+Ort',
  berufe.BERUFE.every((b) => b.nutzen.length > 10 && b.woText.length > 10));

// --- Tutorial: Schritte decken Pflicht-Themen ab ---
const ids = tutorial.TUTORIAL_SCHRITTE.map((s) => s.id);
for (const id of ['laufen', 'sprechen', 'inventar', 'karte', 'schmiede', 'lager', 'bauen']) {
  check(`Tutorial-Schritt ${id}`, ids.includes(id));
}
check('Tutorial-Texte einfach + Taste genannt',
  tutorial.TUTORIAL_SCHRITTE.every((s) => s.text.length > 30 && s.taste.length > 0));

// --- Quelltext-Verträge (Sperren/Hooks/kein Ladescreen) ---
const charakter = readFileSync(new URL('../src/ui/charakter.ts', import.meta.url), 'utf8');
check('Waffe nur beim Schmied (waffeOffen = beimSchmied)',
  charakter.includes('const waffeOffen = info.beimSchmied'));
check('Griff/Klinge gesperrt ohne Schmied',
  charakter.includes("swatches(right, 'Griff', GRIFF_OPTIONEN, a.waffe.griff, waffeOffen") &&
  charakter.includes("swatches(right, 'Klinge / Metall', KLINGE_OPTIONEN, a.waffe.klinge, waffeOffen"));
check('Upgrade/Verzaubern deaktiviert ohne Schmied',
  charakter.includes('up.disabled = !waffeOffen') &&
  charakter.includes('b.disabled = !waffeOffen'));
check('Kamera-vorne-Hook Erstellung/Spiegel',
  charakter.includes("onKamera?.('vorne', this.modus)") &&
  charakter.includes("onKamera?.('normal', this.modus)"));
check('Erstellung mit Name + Fertig-Hook',
  charakter.includes('showErstellung') && charakter.includes('onFertig'));

const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
check('Kein Ladescreen: Aufbau-Karte statt Vollbild',
  hud.includes("loading welt-aufbau") && hud.includes('weltAufbauFortschritt'));
check('Hilfe/Berufe/Tutorial im HUD verdrahtet',
  hud.includes('showHilfe') && hud.includes('showBerufe') &&
  hud.includes('startTutorial') && hud.includes('dienstWegZeigen'));
check('Karte umfasst Goldmarkt/Steinfall (xMax 740)',
  hud.includes('xMax: 740') && hud.includes("id: 'handelsstadt'"));
check('Dienst-Schilder + Aktionsleiste',
  hud.includes('dienst-schilder') && hud.includes('hotbar-knopf'));

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
check('Aufbau-Karte blockiert nichts (pointer-events none)',
  /\.loading\.welt-aufbau \{[^}]*pointer-events: none/.test(css));
check('Reduced Motion respektiert', css.includes('prefers-reduced-motion'));

console.log(fails ? `${fails} FEHLER` : 'Alle Tests bestanden.');
process.exitCode = fails ? 1 : 0;
