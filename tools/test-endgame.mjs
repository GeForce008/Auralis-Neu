// Node-Test Endgame (Strang 4): Weltbosse, Raid, PvP-Arena, Gilden-Krieg.
// Aufruf: node tools/test-endgame.mjs
// Prüft: Spawn-Zeitplan/Ankündigung, Boss-Phasen (Adds/Fläche/Enrage),
// Raid-Boss-Kette + wöchentliche Sperre, PvP-Ehre/Rangliste (NPC!),
// Gilden-Krieg-Punkte/Wellen/Sieg/Niederlage, Save-Migration (alter Save
// ohne Endgame-Feld), Belohnungs-Item-IDs existieren, Modell-Stichworte
// in Bossnamen, Integrations-Anker in main.ts/hilfe.ts.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from '../node_modules/typescript/lib/typescript.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = join(ROOT, 'tools', '.test-endgame-tmp');
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
let fails = 0;
const check = (name, ok, extra = '') => {
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (extra ? ' – ' + extra : ''));
  if (!ok) fails++;
};

const fertig = new Map();
function ladeDatei(rel) {
  const abs = resolve(ROOT, rel);
  if (fertig.has(abs)) return fertig.get(abs);
  const ziel = join(TMP, rel.replace(/[^a-z0-9]+/gi, '_') + '.mjs');
  fertig.set(abs, ziel);
  let js = ts.transpileModule(readFileSync(abs, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  js = js.replace(/^import[^;]*?from\s+'([^']+)'/gm, (m, spec) => {
    const kopf = m.slice(0, m.indexOf('from')) + 'from ';
    if (spec.startsWith('.')) {
      const depRel = join(dirname(rel), spec + '.ts');
      return kopf + `'${pathToFileURL(ladeDatei(depRel)).href}'`;
    }
    return m;
  });
  writeFileSync(ziel, js);
  return ziel;
}
const lade = async (rel) => import(pathToFileURL(ladeDatei(rel)).href);

const eg = await lade('src/game/endgame.ts');
const items = await lade('src/game/items.ts');
const { WELTBOSSE, weltbossStatus, BossKampf, RAID, RaidLauf, wocheSchluessel,
  PVP_ZONE, HERAUSFORDERER, herausfordererFuer, pvpRangliste, pvpRangTitel,
  GILDEN_KRIEG, kriegWelle, kriegVerbuendete, KriegLauf, EndgameStand } = eg;

// --- Weltbosse: Definitionen + Zeitplan ---
check('Weltbosse: 2 Bosse, IDs eindeutig',
  WELTBOSSE.length === 2 && new Set(WELTBOSSE.map((b) => b.id)).size === 2);
check('Weltbosse: Modell-Stichworte (Pyroth/Leitwolf) + Boss-HP-Faktor-Namen',
  /Pyroth/.test(WELTBOSSE[0].name) && /Leitwolf/.test(WELTBOSSE[1].name));
{
  const pyroth = WELTBOSSE[0]; // alle 3 Tage, phaseTag 1 -> Spawn-Tage 2,5,8.. 18 Uhr, 6 Std.
  check('Zeitplan: Tag 2, 17:30 angekündigt',
    weltbossStatus(pyroth, 2, 17.5, null).phase === 'angekuendigt');
  check('Zeitplan: Tag 2, 18:00 aktiv',
    weltbossStatus(pyroth, 2, 18, null).phase === 'aktiv');
  check('Zeitplan: Tag 2, 23:59 noch aktiv, Tag 3, 0:01 weg',
    weltbossStatus(pyroth, 2, 23.99, null).phase === 'aktiv'
    && weltbossStatus(pyroth, 3, 0.01, null).phase === 'weg');
  check('Zeitplan: besiegt bleibt besiegt (kein Respawn im Fenster)',
    weltbossStatus(pyroth, 2, 20, 2).phase === 'besiegt');
  check('Zeitplan: nächster Termin Tag 5 genannt',
    weltbossStatus(pyroth, 3, 10, 2).text.includes('Tag 5'));
  check('Zeitplan: vor erstem Spawn (Tag 1) weg + Termin Tag 2',
    weltbossStatus(pyroth, 1, 10, null).phase === 'weg'
    && weltbossStatus(pyroth, 1, 10, null).text.includes('Tag 2'));
  const fenrir = WELTBOSSE[1]; // phaseTag 2 -> Spawn-Tage 1,4,7.. 21 Uhr
  check('Zeitplan Fenrir: Tag 1, 21 Uhr aktiv (nachts)',
    weltbossStatus(fenrir, 1, 21, null).phase === 'aktiv');
}

// --- Boss-Phasen ---
{
  const def = WELTBOSSE[0];
  const kampf = new BossKampf({ name: def.name, addsAnzahl: def.adds.anzahl, flaeche: def.flaeche });
  check('Phase 1: keine Ereignisse bei 100 % HP',
    kampf.tick(1, 1, true).length === 0 && kampf.phase === 1);
  const ev2 = kampf.tick(0.1, 0.66, true);
  check('Phase 2 bei 66 %: Phase + Adds einmalig',
    kampf.phase === 2 && ev2.some((e) => e.art === 'phase')
    && ev2.some((e) => e.art === 'adds' && e.anzahl === def.adds.anzahl));
  check('Phase 2: Adds nicht doppelt',
    !kampf.tick(0.1, 0.6, true).some((e) => e.art === 'adds'));
  // Flächenangriff: Timer ablaufen lassen -> Warnung, dann Explosion.
  let warnung = null, explosion = null;
  for (let t = 0; t < 30 && !explosion; t += 0.5) {
    for (const e of kampf.tick(0.5, 0.6, true)) {
      if (e.art === 'flaeche-warnung') warnung = e;
      if (e.art === 'flaeche-explosion') explosion = e;
    }
  }
  check('Flächenangriff: erst Warnung (Radius/Warnzeit), dann Explosion (Schaden)',
    !!warnung && warnung.radius === def.flaeche.radius && warnung.warnSekunden > 0
    && !!explosion && explosion.schaden === def.flaeche.schaden);
  const ev3 = kampf.tick(0.1, 0.33, true);
  check('Phase 3 bei 33 %: Enrage + 1,5× Schaden',
    kampf.phase === 3 && kampf.enrage && kampf.schadenFaktor() === 1.5
    && ev3.some((e) => e.art === 'enrage'));
}
{
  // Enrage auch über Zeit (240 s Kampf), Fläche nur im Kampf.
  const kampf = new BossKampf({ name: 'Test', addsAnzahl: 0,
    flaeche: { warnSekunden: 2, radius: 5, schaden: 10, alleSekunden: 5 } });
  kampf.tick(0.1, 0.5, true); // Phase 2
  check('Fläche: kein Timer ohne Kampf (Spieler weg)',
    kampf.tick(60, 0.5, false).every((e) => e.art !== 'flaeche-warnung'));
  const ev = kampf.tick(250, 0.5, true); // Kampfzeit gesamt > 240 s
  check('Enrage nach 240 s Kampfzeit', kampf.enrage && ev.some((e) => e.art === 'enrage'));
}

// --- Raid: Kette + wöchentliche Sperre ---
check('Raid: 3 Bosse, Map aschenkern, empfohlen 15',
  RAID.bosse.length === 3 && RAID.mapId === 'aschenkern' && RAID.empfohlen === 15);
check('Raid-Bossnamen: Modell-Stichworte Pyroth/Sethos/Malachar',
  /Pyroth/.test(RAID.bosse[0].name) && /Sethos/.test(RAID.bosse[1].name)
  && /Malachar/.test(RAID.bosse[2].name));
{
  const lauf = new RaidLauf();
  check('Raid-Kette: Start = Boss 1', lauf.starten().id === RAID.bosse[0].id);
  check('Raid-Kette: Boss 1 tot -> Boss 2',
    lauf.bossBesiegt().naechster.id === RAID.bosse[1].id);
  check('Raid-Kette: Boss 2 tot -> Boss 3',
    lauf.bossBesiegt().naechster.id === RAID.bosse[2].id);
  const ende = lauf.bossBesiegt();
  check('Raid-Kette: Boss 3 tot -> geschafft, Lauf inaktiv',
    ende.geschafft && !lauf.aktiv && lauf.aktuellerBoss() === null);
}
{
  // 2026-12-28 ist ein Montag, 2027-01-03 Sonntag (gleiche Woche), 01-04 Montag.
  const mo = new Date(2026, 11, 28), so = new Date(2027, 0, 3), mo2 = new Date(2027, 0, 4);
  check('Wochen-Schlüssel: Mo und So gleiche Woche, nächster Mo neue',
    wocheSchluessel(mo) === wocheSchluessel(so) && wocheSchluessel(mo) !== wocheSchluessel(mo2),
    `${wocheSchluessel(mo)} / ${wocheSchluessel(mo2)}`);
  const stand = new EndgameStand();
  check('Raid-Sperre: frisch offen', !stand.raidGesperrt(mo));
  stand.raidSieg(mo);
  check('Raid-Sperre: nach Sieg bis Sonntag gesperrt, Montag wieder offen',
    stand.raidGesperrt(so) && !stand.raidGesperrt(mo2) && stand.daten.raidSiege === 1);
}

// --- PvP-Arena (NPC-Herausforderer) ---
check('PvP-Zone: markiertes Gebiet mit Radius + ehrliche Beschreibung',
  PVP_ZONE.radius >= 30 && PVP_ZONE.beschreibung.includes('NPC'));
{
  const a = herausfordererFuer(0, 10), b = herausfordererFuer(3, 10), c = herausfordererFuer(99, 10);
  check('Herausforderer: Serie macht härter, Champion bleibt Maximum',
    a.level === 9 && b.level === 12 && c.def === b.def && b.def.ehre > a.def.ehre);
  check('Herausforderer-Namen: Bandit/Räuber-Modelle',
    HERAUSFORDERER.every((h) => /Bandit|Räuber/.test(h.name)));
  const liste = pvpRangliste('Ronny', 250);
  check('Rangliste: sortiert, Spieler einsortiert + markiert',
    liste.every((r, i) => i === 0 || liste[i - 1].ehre >= r.ehre)
    && liste.find((r) => r.spieler)?.name === 'Ronny'
    && liste[0].ehre === 420);
  check('Rangtitel: steigt mit Ehre',
    pvpRangTitel(0) !== pvpRangTitel(100) && pvpRangTitel(600) === 'Arena-Legende');
}

// --- Gilden-Krieg ---
{
  check('Krieg-Wellen: 4/5/5 Gegner, Hauptmann in Welle 3 stärker',
    kriegWelle(1, 10, 'X').length === 4 && kriegWelle(2, 10, 'X').length === 5
    && kriegWelle(3, 10, 'X').some((g) => g.name.includes('hauptmann') && g.level >= 13));
  check('Krieg-Verbündete: 2 Gilden-NPCs', kriegVerbuendete('Meine Gilde', 10).length === 2);
  const krieg = new KriegLauf();
  krieg.starten('Meine Gilde', 'Händlergilde von Goldmarkt');
  let r;
  for (let i = 0; i < 4; i++) r = krieg.gegnerBesiegt();
  check('Krieg-Punkte: Welle 1 = 4×10 + 25 Bonus = 65, Welle 2 startet',
    r.punkte === 65 && r.welleGeschafft && krieg.welle === 2 && krieg.gegnerUebrig === 5);
  krieg.spielerGestorben();
  check('Krieg-Punkte: eigener Tod −15', krieg.punkte === 50);
  for (let i = 0; i < 5; i++) r = krieg.gegnerBesiegt();
  check('Krieg: Welle 2 geschafft -> 125 Punkte, Welle 3',
    r.punkte === 125 && krieg.welle === 3);
  for (let i = 0; i < 5; i++) r = krieg.gegnerBesiegt();
  check('Krieg-Sieg: alle Wellen weg (200 Punkte)',
    r.ausgang === 'sieg' && r.punkte === 200);
  const krieg2 = new KriegLauf();
  krieg2.starten('A', 'B');
  check('Krieg-Niederlage: Zeit abgelaufen ohne Punkte',
    krieg2.tick(GILDEN_KRIEG.zeitSekunden + 1) === 'niederlage');
  check('Krieg-Tracker: Welle/Punkte/Zeit im Text',
    /Welle 1\/3/.test(krieg2.trackerText()) && /Punkte/.test(krieg2.trackerText()));
}

// --- Save-Migration ---
{
  const alt = EndgameStand.laden(undefined);
  check('Save-Migration: alter Save ohne Feld -> frische Defaults',
    alt.daten.pvpEhre === 0 && alt.daten.raidWoche === null
    && alt.daten.gebietBesitzer === null);
  const kaputt = EndgameStand.laden({ pvpEhre: 'viel', raidWoche: 'gestern',
    weltbossBesiegt: { 'pyroth-weltboss': 5, 'gibts-nicht': 3, 'fenrir-weltboss': -2 },
    kriegSiege: 2.7 });
  check('Save-Migration: kaputte Werte sicher, unbekannte Boss-ID verworfen',
    kaputt.daten.pvpEhre === 0 && kaputt.daten.raidWoche === null
    && kaputt.daten.weltbossBesiegt['pyroth-weltboss'] === 5
    && !('gibts-nicht' in kaputt.daten.weltbossBesiegt)
    && !('fenrir-weltboss' in kaputt.daten.weltbossBesiegt)
    && kaputt.daten.kriegSiege === 2);
  const s = new EndgameStand();
  s.daten.pvpEhre = 123; s.daten.gebietBesitzer = 'Meine Gilde';
  s.raidSieg(new Date(2026, 11, 28));
  const rund = EndgameStand.laden(JSON.parse(JSON.stringify(s.serialisieren())));
  check('Save: Roundtrip erhält Ehre/Besitzer/Sperre',
    rund.daten.pvpEhre === 123 && rund.daten.gebietBesitzer === 'Meine Gilde'
    && rund.raidGesperrt(new Date(2027, 0, 3)));
  check('Kriegsgebiet-Bonus: +5 % Gold nur für Besitzer-Gilde',
    s.goldFaktor('Meine Gilde') === 1.05 && s.goldFaktor('Andere') === 1
    && s.goldFaktor(null) === 1);
}

// --- Belohnungen: Item-IDs existieren wirklich ---
{
  const alle = [...WELTBOSSE.map((b) => b.belohnung), ...RAID.bosse.map((b) => b.belohnung)];
  const fehlend = alle.flatMap((b) => b.items.map((i) => i.id))
    .filter((id) => !items.itemDef(id));
  check('Belohnungen: alle Item-IDs im Katalog', fehlend.length === 0, fehlend.join(','));
  check('Belohnungen: Weltboss/Raid-Endboss sind fett (Gold+XP)',
    WELTBOSSE.every((b) => b.belohnung.gold >= 300 && b.belohnung.xp >= 700)
    && RAID.bosse[2].belohnung.gold >= 800);
}

// --- Integrations-Anker main.ts / hilfe.ts ---
{
  const main = readFileSync(join(ROOT, 'src/main.ts'), 'utf8');
  const hilfe = readFileSync(join(ROOT, 'src/ui/hilfe.ts'), 'utf8');
  for (const [name, anker] of [
    ['Import endgame.ts', "from './game/endgame'"],
    ['Save-Feld endgame', 'endgame: endgameStand.serialisieren()'],
    ['Save laden (Migration)', 'EndgameStand.laden(d.endgame)'],
    ['Tick in weltTick', 'endgameTick(dt)'],
    ['Kill-Hook', 'endgameKill(n)'],
    ['Tod-Hook', 'endgameSpielerGestorben()'],
    ['Enrage-Schaden', 'endgameSchadenFaktor(n)'],
    ['Panel-Einstieg Gildenhaus/Gasthaus', 'endgamePanelOeffnen()'],
    ['Navi-Override', 'endgameZiel'],
    ['Tracker-Zeile', 'endgameTrackerText()'],
    ['Arena-Markierung', 'endgameMarkierungenSetzen'],
  ]) check(`main.ts: ${name}`, main.includes(anker));
  check('hilfe.ts: Endgame-Reiter + ehrlich NPC',
    hilfe.includes("'endgame'") && hilfe.includes('NPC-Kämpfer')
    && hilfe.includes('kein Fake-Multiplayer'));
}

rmSync(TMP, { recursive: true, force: true });
console.log(fails === 0 ? '\nALLE ENDGAME-TESTS OK' : `\n${fails} FEHLER`);
process.exit(fails === 0 ? 0 : 1);
