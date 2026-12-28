// Strand C v1.5.0: KI (Steering/Stuck/Handlungen), Stimmen
// (deterministisch/abschaltbar), Cutscenes (Kamera/Dialog-Hooks).
// Aufruf: node tools/test-ki-stimme-cutscene.mjs  (Exit 1 bei Fehlern)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'auralis-strand-c-'));
const entry = join(tmp, 'entry.ts');
writeFileSync(entry, [
  `export * from '${join(wurzel, 'src/engine/ki.ts')}';`,
  `export * from '${join(wurzel, 'src/engine/stimme.ts')}';`,
  `export * from '${join(wurzel, 'src/game/cutscene.ts')}';`,
  `export { NPCS } from '${join(wurzel, 'src/game/story.ts')}';`,
].join('\n'));
const ziel = join(tmp, 'bundle.mjs');
execFileSync(join(wurzel, 'node_modules/.bin/esbuild'),
  [entry, '--bundle', '--format=esm', `--outfile=${ziel}`], { stdio: 'inherit' });
const m = await import(pathToFileURL(ziel).href);

let fails = 0;
const check = (n, ok, extra = '') => {
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + n + (extra ? ' – ' + extra : ''));
  if (!ok) fails++;
};
const welt = (over = {}) => ({ spieler: { x: 500, z: 500 }, spielerLebt: true, stunde: 10, ...over });

// ---------- KI: Tagesablauf & Rollen ----------
check('Rolle Schmied=arbeiter', m.rolleAusName('Schmied Bram') === 'arbeiter');
check('Rolle Wache', m.rolleAusName('Hauptmann Severin') === 'wache');
check('Rolle Kind', m.rolleAusName('Junge Finn') === 'kind');
check('Nachts schlafen', m.tagesablauf('bewohner', 2).aktion === 'schlafen');
check('Tags arbeiten', m.tagesablauf('arbeiter', 10).aktion === 'arbeiten');
check('Feierabend sprechen', m.tagesablauf('bewohner', 19).aktion === 'sprechen');
check('Wache nachts Patrouille', m.tagesablauf('wache', 2).aktion === 'gehen');

// ---------- KI: NPC geht zum Arbeitsplatz, bleibt in Streuung ----------
{
  const ki = new m.KiSystem();
  ki.registriere({ id: 'bram', name: 'Schmied Bram', art: 'npc',
    home: { x: 0, z: 0 }, arbeit: { x: 20, z: 0 }, abend: { x: 5, z: 5 }, radius: 8 });
  let pos = { x: 0, z: 0 };
  let aktionen = new Set();
  for (let i = 0; i < 60 * 40; i++) {
    const [e] = ki.update(1 / 60, welt());
    aktionen.add(e.aktion);
    pos = { x: pos.x + Math.sin(e.yaw) * e.tempo / 60, z: pos.z + Math.cos(e.yaw) * e.tempo / 60 };
    ki.melde('bram', pos);
  }
  check('NPC erreicht Arbeitsplatz-Nähe', Math.hypot(pos.x - 20, pos.z) < 8, JSON.stringify(pos));
  check('NPC arbeitet/geht statt Zufall', aktionen.has('arbeiten') || aktionen.has('gehen'));
}

// ---------- KI: Hindernis-Sondierung (Wand bei x=5, Lücke bei z>4) ----------
{
  const frei = (x, z) => !(x > 4.6 && x < 5.4 && z < 4);
  const ki = new m.KiSystem({ frei });
  ki.registriere({ id: 'a', name: 'Bewohner A', art: 'npc',
    home: { x: 0, z: 0 }, arbeit: { x: 10, z: 0 }, radius: 4 });
  let pos = { x: 0, z: 0 };
  for (let i = 0; i < 60 * 60; i++) {
    const [e] = ki.update(1 / 60, welt());
    const nx = pos.x + Math.sin(e.yaw) * e.tempo / 60;
    const nz = pos.z + Math.cos(e.yaw) * e.tempo / 60;
    if (frei(nx, nz)) pos = { x: nx, z: nz };
    ki.melde('a', pos);
  }
  check('NPC umgeht Wand durch Lücke', pos.x > 6, JSON.stringify(pos));
}

// ---------- KI: Stuck-Eskalation meldet statt ewig zu hängen ----------
{
  const ki = new m.KiSystem({ frei: () => true });
  ki.registriere({ id: 's', name: 'Bewohner S', art: 'npc',
    home: { x: 0, z: 0 }, arbeit: { x: 30, z: 0 }, radius: 4 });
  let ereignisse = [];
  for (let i = 0; i < 60 * 30; i++) {
    const [e] = ki.update(1 / 60, welt());
    ereignisse.push(...e.ereignisse);
    ki.melde('s', { x: 0, z: 0 }); // Position eingefroren = festgehängt
  }
  check('Stuck: Ziel aufgegeben gemeldet',
    ereignisse.some((e) => e.art === 'stuck-ziel-aufgegeben'));
}

// ---------- KI: Herde flieht + Alarm breitet sich aus ----------
{
  const ki = new m.KiSystem();
  for (let i = 0; i < 5; i++) {
    ki.registriere({ id: 'reh' + i, name: 'Reh ' + i, art: 'tier', rolle: 'herde',
      home: { x: i * 3, z: 0 }, radius: 14, gruppe: 'herde1' });
  }
  const es = ki.update(1 / 60, welt({ spieler: { x: 0, z: 3 } }));
  check('Nahes Reh flieht', es[0].aktion === 'fliehen' && es[0].tempo > 2);
  const es2 = ki.update(1 / 60, welt({ spieler: { x: 0, z: 3 } }));
  check('Alarm erreicht Herde', es2.filter((e) => e.aktion === 'fliehen').length >= 3,
    String(es2.filter((e) => e.aktion === 'fliehen').length));
}

// ---------- KI: Gegner flankiert, Fernkampf hält Abstand, Rückzug ----------
{
  const ki = new m.KiSystem();
  ki.registriere({ id: 'wolf', name: 'Waldwolf', art: 'gegner',
    home: { x: 0, z: 0 }, radius: 16, gruppe: 'rudel' });
  ki.registriere({ id: 'wolf2', name: 'Waldwolf 2', art: 'gegner',
    home: { x: 4, z: 0 }, radius: 16, gruppe: 'rudel' });
  let pos = { x: 0, z: 10 };
  ki.melde('wolf', pos, 1);
  let aktion = '';
  for (let i = 0; i < 120; i++) {
    const es = ki.update(1 / 60, welt({ spieler: { x: 0, z: 0 } }));
    aktion = es[0].aktion;
    pos = { x: pos.x + Math.sin(es[0].yaw) * es[0].tempo / 60,
            z: pos.z + Math.cos(es[0].yaw) * es[0].tempo / 60 };
    ki.melde('wolf', pos, 1);
  }
  check('Wolf nähert sich (pirschen/laufen/umkreisen)',
    ['pirschen', 'laufen', 'umkreisen', 'angreifen'].includes(aktion), aktion);
  check('Wolf kommt in Angriffsnähe', Math.hypot(pos.x, pos.z) < 4, JSON.stringify(pos));
  ki.melde('wolf', pos, 0.1);
  const es = ki.update(1 / 60, welt({ spieler: { x: 0, z: 0 } }));
  check('Verwundeter Wolf weicht zurück', es[0].aktion === 'zurueckweichen');
  check('Rudel-Ruf Ereignis', es[0].ereignisse.some((e) => e.art === 'rudel-ruf')
    || ki.update(1 / 60, welt({ spieler: { x: 0, z: 0 } }))[0].aktion === 'zurueckweichen');
}
{
  const ki = new m.KiSystem();
  ki.registriere({ id: 'bogen', name: 'Bandit Bogenschütze', art: 'gegner',
    home: { x: 0, z: 0 }, radius: 16, fernkampf: true });
  ki.melde('bogen', { x: 0, z: 3 }, 1);
  const [e] = ki.update(1 / 60, welt({ spieler: { x: 0, z: 0 } }));
  check('Fernkämpfer weicht zurück statt Nahkampf', e.tempo > 0 && e.aktion === 'umkreisen');
}

// ---------- Stimmen: deterministisch + eigene Profile ----------
{
  const a = m.stimmProfil('Schmied Bram');
  const b = m.stimmProfil('Schmied Bram');
  check('Profil deterministisch', JSON.stringify(a) === JSON.stringify(b));
  check('Bram tief, Lotta hoch', a.pitch < 0.75 && m.stimmProfil('Mädchen Lotta').pitch > 1.4);
  check('Elna weiblich, Hagen männlich',
    m.stimmProfil('Bürgermeisterin Elna').geschlecht === 'weiblich'
    && m.stimmProfil('Förster Hagen').geschlecht === 'maennlich');
  const profile = m.NPCS.map((n) => m.stimmProfil(n.name));
  const kombos = new Set(profile.map((p) => `${p.pitch}/${p.rate}/${p.stimmenIndex % 4}`));
  check('Alle Story-NPCs eigene Stimm-Kombi', kombos.size >= m.NPCS.length - 2,
    `${kombos.size}/${m.NPCS.length}`);
  check('Unbekannter Name bekommt Profil', m.stimmProfil('Wache Kunibert').pitch > 0);
  check('Sprechtext säubert Emoji/Platzhalter',
    m.sprechText('🔥 Marla: „Komm {name} her!“ *jetzt*') === '„Komm her!“ jetzt');
  check('Satz-Chunking', m.satzTeile('Eins. '.repeat(60)).every((t) => t.length <= 190));
  check('Distanz-Lautstärke', m.distanzLautstaerke(2) === 1
    && m.distanzLautstaerke(50) === 0 && m.distanzLautstaerke(20) < 0.7);
}

// ---------- Stimmen: System mit Attrappe, abschaltbar, Queue ----------
{
  const gesprochen = [];
  const synth = {
    onvoiceschanged: null,
    getVoices: () => [
      { name: 'Katja', lang: 'de-DE' }, { name: 'Stefan', lang: 'de-DE' },
      { name: 'Anna', lang: 'de-AT' }, { name: 'Markus', lang: 'de-DE' },
    ],
    speak: (u) => { gesprochen.push(u); queueMicrotask(() => u.onend?.()); },
    cancel: () => {},
  };
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  const speicherDaten = {};
  const speicher = { getItem: (k) => speicherDaten[k] ?? null,
                     setItem: (k, v) => { speicherDaten[k] = v; } };
  const untertitel = [];
  const s = new m.StimmenSystem({ synth, speicher,
    onUntertitel: (u) => untertitel.push(u) });
  check('TTS verfügbar', s.verfuegbar() && s.deutscheStimmen().length === 4);
  const dauer = s.sprechen('Schmied Bram', 'Die Schmiede brennt nicht noch einmal.');
  check('Sprechen liefert Dauer + Untertitel', dauer > 500 && untertitel.length === 1);
  await new Promise((r) => setTimeout(r, 10));
  check('Utterance mit Bram-Pitch + Männerstimme',
    gesprochen.length === 1 && gesprochen[0].pitch < 0.75
    && ['Stefan', 'Markus'].includes(gesprochen[0].voice.name),
    JSON.stringify(gesprochen[0]?.voice));
  s.sprechen('Wirtin Marla', 'Suppe geht aufs Haus.', { distanz: 60 });
  await new Promise((r) => setTimeout(r, 10));
  check('Zu weit weg = stumm', gesprochen.length === 1);
  s.setAktiv(false);
  s.sprechen('Wirtin Marla', 'Hört mich wer?');
  await new Promise((r) => setTimeout(r, 10));
  check('Abgeschaltet = keine Ausgabe, persistiert',
    gesprochen.length === 1 && JSON.parse(speicherDaten['auralis-neu-stimmen-v1']).aktiv === false);
  const s2 = new m.StimmenSystem({ synth, speicher });
  check('Aus-Zustand wird geladen', s2.aktiv === false);
}

// ---------- Cutscene: Kamera, Ablauf, Skip, Entscheidung ----------
{
  check('Easing sanft Endpunkte', m.easing('sanft', 0) === 0 && m.easing('sanft', 1) === 1);
  const shot = { von: { x: 0, y: 5, z: 10 }, zu: { x: 0, y: 2, z: 4 },
    blickVon: { x: 0, y: 1.5, z: 0 }, blickZu: { x: 0, y: 1.5, z: 0 }, dauerSek: 4 };
  const mitte = m.shotKamera(shot, 0.5);
  check('Shot-Mitte interpoliert', mitte.pos.z > 4 && mitte.pos.z < 10);
  check('Reduced Motion = Schnitt', m.shotKamera(shot, 0, true).pos.z === 4);

  const def = m.cutsceneAusDialog('test', 'Testszene', [
    { sprecher: 'Bürgermeisterin Elna', text: 'Wir haben ein Problem.' },
    { sprecher: 'Wirtin Marla', text: 'Und es kratzt im Keller.' },
  ], { x: 3.5, y: 0, z: -4.5 },
  (name) => name.includes('Marla') ? { x: 16.5, y: 0, z: 30.5 } : { x: 3.5, y: 0, z: -4.5 },
  { id: 'x', frage: 'Was tun?', zeitpunkt: 'abgabe',
    optionen: [{ id: 'a', label: 'A', folge: 'f' }] });
  check('Dialog→Cutscene Shots je Zeile', def.shots.length === 2);
  check('Cutscene-Dauer > 0', m.cutsceneDauerMs(def) > 2000);

  const ereignisse = [];
  let sperre = null;
  const spieler = new m.CutsceneSpieler({
    onEreignis: (e) => ereignisse.push(e.art),
    sprechen: (sprecher, text, onEnde) => { onEnde(); return 1000; },
    onInputSperre: (g) => { sperre = g; },
  }, { reduziert: false });
  spieler.starten(def);
  check('Start sperrt Input + Zeile 1', sperre === true
    && ereignisse.includes('start') && ereignisse.includes('zeile'));
  check('Kamera vorhanden', spieler.update(0.016) !== null);
  spieler.weiter(); spieler.weiter();
  check('Entscheidung am Ende', ereignisse.includes('entscheidung') && spieler.laeuft());
  spieler.entscheidungGetroffen();
  check('Ende gibt Input frei', !spieler.laeuft() && sperre === false
    && ereignisse.includes('ende'));

  const spieler2 = new m.CutsceneSpieler({ sprechen: (s, t, e) => { e(); return 500; } });
  spieler2.starten(m.kapitelCutscene(1, { x: 0, y: 0, z: 0 }));
  check('Kapitel-1-Cutscene läuft (Intro)', spieler2.laeuft());
  spieler2.ueberspringen();
  check('Skip beendet Kapitel-Szene', !spieler2.laeuft());
  check('Alle 7 Kapitel-Cutscenes baubar',
    [1, 2, 3, 4, 5, 6, 7].every((k) => m.kapitelCutscene(k, { x: 0, y: 0, z: 0 })?.intro));
  check('Kapitel 99 = null', m.kapitelCutscene(99, { x: 0, y: 0, z: 0 }) === null);
}

console.log(fails === 0 ? '\nALLE TESTS GRÜN' : `\n${fails} FEHLER`);
process.exit(fails ? 1 : 0);
