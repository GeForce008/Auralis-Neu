// Node-Test Item-Katalog (v1.1.0-Bugfix „Unbekannte Item-ID: stroh“).
// Aufruf: node tools/test-items.mjs   (aus beliebigem Verzeichnis)
// Prüft: MATERIAL_IDS aus lager.ts im Katalog, stroh/lehm hinzufügen/
// entfernen, alle Item-ID-Literale in src/game/*.ts + src/main.ts gegen den
// Katalog (Loot/Quest-Belohnungen/Kosten/Sammeln/Aufrufe) und defensives
// Inventar-Laden bei unbekannter ID aus altem Spielstand (kein Wurf).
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

// items.ts/lager.ts sind reine Logik ohne Imports: direkt transpilieren.
async function ladeModul(rel) {
  const js = ts.transpileModule(readFileSync(join(ROOT, rel), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}
const { ALLE_ITEMS, MATERIALIEN, Inventar, itemDef, startInventar } = await ladeModul('src/game/items.ts');
const { MATERIAL_IDS } = await ladeModul('src/game/lager.ts');
const katalog = new Map(ALLE_ITEMS.map((i) => [i.id, i]));

// 1) Keine doppelten IDs, alle MATERIAL_IDS als Material im Katalog.
check('Katalog ohne doppelte IDs', katalog.size === ALLE_ITEMS.length, `${ALLE_ITEMS.length} Items`);
for (const id of MATERIAL_IDS) {
  check(`MATERIAL_IDS: ${id} im Katalog`, katalog.get(id)?.art === 'material');
}

// 2) stroh/lehm vollständig definiert + Inventar-Rundlauf.
for (const id of ['stroh', 'lehm']) {
  const def = itemDef(id);
  check(`${id}: Definition mit Icon/Wert/Beschreibung`,
    !!def && def.art === 'material' && !!def.icon && def.wert > 0 && def.beschreibung.length > 10,
    def ? `${def.icon} ${def.name}, Wert ${def.wert}` : 'fehlt');
  const inv = new Inventar();
  check(`${id}: hinzufuegen 7`, inv.hinzufuegen(id, 7) === 0 && inv.anzahlVon(id) === 7);
  check(`${id}: entfernen 3`, inv.entfernen(id, 3) === 3 && inv.anzahlVon(id) === 4);
  check(`${id}: Rest entfernen`, inv.entfernen(id, 99) === 4 && inv.anzahlVon(id) === 0);
  check(`${id}: in materialien()`, (() => { inv.hinzufuegen(id, 2); return inv.materialien().some((m) => m.def.id === id && m.anzahl === 2); })());
}
check('MATERIALIEN enthält stroh+lehm', ['stroh', 'lehm'].every((id) => MATERIALIEN.some((m) => m.id === id)));

// 3) Konsistenz-Audit: ID-Literale in src/game/*.ts (ohne items.ts) + main.ts.
const dateien = readdirSync(join(ROOT, 'src/game'))
  .filter((f) => f.endsWith('.ts') && f !== 'items.ts').map((f) => 'src/game/' + f)
  .concat(['src/main.ts']);
const muster = [
  /\b(?:itemErhalten|hinzufuegen|entfernen|anzahlVon|hat|benutzen|vergleich|itemDef|itemDefPflicht|onSammeln)\(\s*'([a-z0-9-]+)'/g,
  /\bid:\s*'([a-z0-9-]+)'[^}]{0,140}?\b(?:anzahl|gewicht|seltenheit|count)\b/g, // Loot-Pool, Quest-Belohnung
  /\bmaterial:\s*'([a-z0-9-]+)'/g, // Sammel-Knoten
  /\bsammle\(\s*'([a-z0-9-]+)'/g, // Quest-Sammelziel
];
const gefunden = new Map();
const merke = (id, wo) => { if (!gefunden.has(id)) gefunden.set(id, []); gefunden.get(id).push(wo); };
for (const datei of dateien) {
  const text = readFileSync(join(ROOT, datei), 'utf8');
  const zeileVon = (idx) => text.slice(0, idx).split('\n').length;
  for (const re of muster) for (const m of text.matchAll(re)) merke(m[1], `${datei}:${zeileVon(m.index)}`);
  for (const m of text.matchAll(/\bkosten:\s*\{([^}]*)\}/g)) { // Bau-Kosten-Schlüssel
    for (const k of m[1].matchAll(/([a-z][a-z0-9-]*)\s*:/g)) merke(k[1], `${datei}:${zeileVon(m.index)}`);
  }
  for (const m of text.matchAll(/\b(?:MATERIAL_IDS|ITEM_IDS)\b[^=]*=\s*\[([\s\S]*?)\]/g)) {
    const ohneKommentar = m[1].split('\n').filter((z) => !z.trim().startsWith('//')).join('\n');
    for (const s of ohneKommentar.matchAll(/'([a-z0-9-]+)'/g)) merke(s[1], `${datei}:${zeileVon(m.index)}`);
  }
  for (const m of text.matchAll(/\bMATERIAL_NAMEN\b[^=]*=\s*\{([\s\S]*?)\};/g)) {
    for (const k of m[1].matchAll(/([a-z][a-z0-9-]*)\s*:/g)) merke(k[1], `${datei}:${zeileVon(m.index)}`);
  }
}
// Raid-Boss-IDs (endgame.ts) sind keine Items – Muster-Fehlalarm ausschließen.
const fehlend = [...gefunden.keys()].filter((id) => !katalog.has(id) && !id.startsWith('raid-'));
check(`Audit: alle ${gefunden.size} ID-Literale im Katalog`, fehlend.length === 0,
  fehlend.map((id) => `${id} (${gefunden.get(id).join(', ')})`).join('; '));

// 4) Laden mit unbekannter ID (alter Spielstand): kein Wurf, übersprungen,
//    bekannte Einträge bleiben, Warnung nur einmal je ID.
const warnungen = [];
const origWarn = console.warn;
console.warn = (...a) => warnungen.push(a.join(' '));
let geladen;
try {
  const stand = {
    version: 2,
    slots: [{ id: 'stroh', anzahl: 5 }, { id: 'gibts-nicht-mehr', anzahl: 3 }, { id: 'lehm', anzahl: 2 }, null],
    ausruestung: { waffe: 'schwert', schild: 'altes-schild-x', kopf: null, brust: null, beine: null },
    gold: 42,
  };
  geladen = Inventar.deserialisieren(stand);
  Inventar.deserialisieren(stand); // zweites Laden: keine zweite Warnung je ID
  const alt = Inventar.deserialisieren([{ id: 'schwert', count: 1 }, { id: 'uralt-item', count: 9 }, { id: 'trank', count: 2 }]);
  check('Alt-Liste: unbekannte ID übersprungen, Rest da',
    alt.ausruestung.waffe === 'schwert' && alt.anzahlVon('trank') === 2);
} finally {
  console.warn = origWarn;
}
check('Laden wirft nicht und behält bekannte Items',
  !!geladen && geladen.anzahlVon('stroh') === 5 && geladen.anzahlVon('lehm') === 2
  && geladen.anzahlVon('gibts-nicht-mehr') === 0 && geladen.ausruestung.waffe === 'schwert'
  && geladen.ausruestung.schild === null && geladen.gold === 42);
check('Warnung je unbekannter ID nur einmal (3 IDs, 2× geladen)',
  warnungen.length === 3, warnungen.join(' | '));

// 5) Programmierfehler bleibt sichtbar: hinzufuegen mit unbekannter ID wirft.
let wirft = false;
try { new Inventar().hinzufuegen('gibts-nicht'); } catch { wirft = true; }
check('hinzufuegen(unbekannt) wirft weiterhin', wirft);
check('startInventar unverändert', startInventar().ausruestung.waffe === 'schwert');

console.log(fails ? `\n${fails} FEHLER` : '\nAlle Tests bestanden.');
process.exitCode = fails ? 1 : 0;
