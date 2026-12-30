// Kampf-System (Strang 3): reine Logik aus src/game/kampf.ts +
// Verdrahtungs-Checks in main.ts/hud.ts/hilfe.ts.
// Aufruf: node tools/test-kampf.mjs
import { readFileSync } from 'node:fs';
import ts from '../node_modules/typescript/lib/typescript.js';

let fails = 0;
const check = (name, ok, extra = '') => {
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (extra ? ' – ' + extra : ''));
  if (!ok) fails++;
};
const nah = (a, b, eps = 0.001) => Math.abs(a - b) <= eps;

const js = ts.transpileModule(
  readFileSync(new URL('../src/game/kampf.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } },
).outputText;
const k = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

// --- Ausdauer / Ausweichen / i-Frames ---
{
  const s = new k.KampfSystem();
  check('Ausdauer startet voll (100)', s.ausdauer === 100 && s.maxAusdauer('schwert') === 100);
  check('Ausweichen kostet 35', s.ausweichenStarten() && s.ausdauer === 65);
  check('i-Frames aktiv', s.unverwundbar && s.weichtAus);
  check('Kein Doppel-Ausweichen in der Rolle', !s.ausweichenStarten());
  for (let i = 0; i < 30; i++) s.update(1 / 60, 'schwert'); // 0,5 s
  check('i-Frames nach 0,35 s vorbei', !s.unverwundbar);
  check('Regen erst nach Verzögerung', s.ausdauer === 65, `ausdauer=${s.ausdauer}`);
  for (let i = 0; i < 180; i++) s.update(1 / 60, 'schwert'); // +3 s (0,8 Verzögerung + 35/20 Regen)
  check('Ausdauer regeneriert bis voll', s.ausdauer === 100, `ausdauer=${s.ausdauer}`);
  s.ausdauer = 20;
  check('Ausweichen ohne Ausdauer abgelehnt', !s.ausweichenStarten() && s.ausdauer === 20);
}

// --- Blocken: Reduktion, Schild besser + billiger, Block-Bruch ---
{
  const s = new k.KampfSystem();
  const ohne = s.blockTreffer(20, false);
  check('Block ohne Schild: 50 % Reduktion', nah(ohne.schaden, 10) && !ohne.gebrochen,
    `schaden=${ohne.schaden} kosten=${ohne.ausdauerKosten}`);
  const s2 = new k.KampfSystem();
  const mit = s2.blockTreffer(20, true);
  check('Block mit Schild: 80 % Reduktion', nah(mit.schaden, 4),
    `schaden=${mit.schaden} kosten=${mit.ausdauerKosten}`);
  check('Schild blockt billiger', mit.ausdauerKosten < ohne.ausdauerKosten);
  const s3 = new k.KampfSystem();
  s3.ausdauer = 5; s3.blockt = true;
  const bruch = s3.blockTreffer(30, false);
  check('Block-Bruch bei leerer Ausdauer: voller Schaden + wehrlos',
    bruch.gebrochen && bruch.schaden === 30 && s3.blockGebrochen && !s3.blockt
    && s3.ausdauer === 0 && !s3.handlungsfaehig);
  for (let i = 0; i < 70; i++) s3.update(1 / 60, 'schwert'); // >1 s
  check('Nach Block-Bruch wieder handlungsfähig', !s3.blockGebrochen);
}

// --- Leichter vs. schwerer Angriff ---
check('Kurzer Klick = leicht (Faktor 1)', k.schwererFaktor(0.1) === 1 && k.schwererFaktor(0.34) === 1);
check('Halten 0,35 s = schwer ab 1,3', nah(k.schwererFaktor(0.35), 1.3));
check('Volle Ladung 0,9 s = 1,9', nah(k.schwererFaktor(0.9), 1.9) && nah(k.schwererFaktor(5), 1.9));
check('Schwer > leicht, monoton',
  k.schwererFaktor(0.6) > k.schwererFaktor(0.4) && k.schwererFaktor(0.4) > 1);
check('Ladung 0..1 für Anzeige', k.schwereLadung(0.2) === 0 && nah(k.schwereLadung(0.9), 1));
check('Stagger: leicht 0, schwer >0, Krit >0, Fähigkeit zählt',
  k.staggerDauer(1, false) === 0 && k.staggerDauer(1.9, false) > 0.9
  && k.staggerDauer(1, true) > 0 && k.staggerDauer(1, false, 1.2) === 1.2);

// --- Fähigkeiten: 3 je Gruppe, Cooldown ---
{
  const gruppen = ['klinge', 'schwer', 'stangen', 'fern', 'magie'];
  check('5 Gruppen × 3 Fähigkeiten mit Cooldown/Faktor',
    gruppen.every((g) => k.FAEHIGKEITEN[g].length === 3
      && k.FAEHIGKEITEN[g].every((d) => d.cooldown >= 5 && d.faktor > 0.5 && d.name && d.icon)));
  check('Gruppen-Zuordnung aller 8 Waffenarten',
    k.gruppeFuer('schwert') === 'klinge' && k.gruppeFuer('dolch') === 'klinge'
    && k.gruppeFuer('axt') === 'schwer' && k.gruppeFuer('streitkolben') === 'schwer'
    && k.gruppeFuer('speer') === 'stangen' && k.gruppeFuer('bogen') === 'fern'
    && k.gruppeFuer('armbrust') === 'fern' && k.gruppeFuer('stab') === 'magie');
  const ids = gruppen.flatMap((g) => k.FAEHIGKEITEN[g].map((d) => d.id));
  check('Fähigkeits-IDs eindeutig', new Set(ids).size === ids.length);
  const s = new k.KampfSystem();
  const def = k.faehigkeitenFuer('schwert')[0];
  check('Fähigkeit startet + Cooldown läuft', s.faehigkeitStarten(def, 'schwert')
    && nah(s.cooldownRest(def), def.cooldown) && nah(s.cooldownAnteil(def, 'schwert'), 1));
  check('Während Cooldown gesperrt', !s.faehigkeitStarten(def, 'schwert'));
  for (let i = 0; i < def.cooldown * 60 + 2; i++) s.update(1 / 60, 'schwert');
  check('Nach Cooldown wieder bereit', s.cooldownRest(def) === 0
    && s.faehigkeitStarten(def, 'schwert'));
}

// --- Waffen-XP / Stufen / Boni ---
{
  check('Stufen-Schwellen', k.waffenStufe(0) === 1 && k.waffenStufe(59) === 1
    && k.waffenStufe(60) === 2 && k.waffenStufe(3300) === 10 && k.waffenStufe(999999) === 10);
  const b1 = k.waffenBoni(0), b10 = k.waffenBoni(3300);
  check('Stufe 1 ohne Boni', b1.schadenFaktor === 1 && b1.ausdauerBonus === 0 && b1.kritBonus === 0);
  check('Stufe 10 Boni (+18 % Schaden, +27 Ausdauer, −13,5 % CD, +4,5 Krit)',
    nah(b10.schadenFaktor, 1.18) && b10.ausdauerBonus === 27
    && nah(b10.cooldownFaktor, 0.865) && nah(b10.kritBonus, 0.045));
  check('XP: Fähigkeit > schwer > leicht, Gegner-Stufe zählt',
    k.xpFuerTreffer('faehigkeit', 1) > k.xpFuerTreffer('schwer', 1)
    && k.xpFuerTreffer('schwer', 1) > k.xpFuerTreffer('leicht', 1)
    && k.xpFuerTreffer('leicht', 5) > k.xpFuerTreffer('leicht', 1));
  const s = new k.KampfSystem();
  let aufstieg = false;
  for (let i = 0; i < 20 && !aufstieg; i++) {
    aufstieg = s.waffenXpGeben('bogen', k.xpFuerTreffer('leicht', 1)).aufgestiegen;
  }
  check('XP durch Nutzung → Stufenaufstieg nur bei dieser Waffe',
    aufstieg && s.boni('bogen').stufe === 2 && s.boni('schwert').stufe === 1);
  check('Max-Ausdauer steigt mit Waffen-Stufe', s.maxAusdauer('bogen') === 103);
}

// --- Save-Migration: alte Stände ohne Kampf-Feld laden ---
{
  const alt = k.kampfStandLesen(undefined);
  check('Alter Stand (kein Feld) = alles Stufe 1',
    Object.values(alt.waffenXp).every((x) => x === 0));
  check('Kaputter Stand wirft nicht',
    Object.values(k.kampfStandLesen('müll').waffenXp).every((x) => x === 0)
    && Object.values(k.kampfStandLesen({ waffenXp: 42 }).waffenXp).every((x) => x === 0));
  const gemischt = k.kampfStandLesen({
    version: 1, waffenXp: { schwert: 500, bogen: -10, stab: 'x', unbekannt: 999 },
  });
  check('Gültige XP bleibt, Müll geklemmt/ignoriert',
    gemischt.waffenXp.schwert === 500 && gemischt.waffenXp.bogen === 0
    && gemischt.waffenXp.stab === 0 && !('unbekannt' in gemischt.waffenXp));
  const s = new k.KampfSystem();
  s.waffenXpGeben('axt', 300);
  const rund = new k.KampfSystem();
  rund.laden(JSON.parse(JSON.stringify(s.serialisieren())));
  check('Serialisieren/Laden-Rundlauf', rund.waffenXp.axt === 300 && rund.boni('axt').stufe === 4);
  rund.laden(null);
  check('Laden(null) setzt zurück (neuer Charakter)', rund.waffenXp.axt === 0);
}

// --- Verdrahtung in main/hud/hilfe (Tasten, HUD, Save) ---
{
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const hud = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
  const hilfe = readFileSync(new URL('../src/ui/hilfe.ts', import.meta.url), 'utf8');
  check('Tasten 1/2/3 Fähigkeiten, Alt Ausweichen, F Blocken',
    main.includes("ev.code === 'Digit1'") && main.includes("ev.code === 'Digit3'")
    && main.includes('ausweichenStartenSpieler()') && main.includes("keys.has('KeyF')"));
  check('E bleibt Interagieren, Q Trank (keine Kollision)',
    main.includes("ev.code === 'KeyE'") && main.includes("ev.code === 'KeyQ') usePotion()"));
  check('Schwerer Angriff per Halten verdrahtet',
    main.includes('schwererFaktor(halteSek)') && main.includes('linkeMaustasteSeit'));
  check('i-Frames + Block + Stagger in main',
    main.includes('kampf.unverwundbar') && main.includes('kampf.blockTreffer')
    && main.includes('n.staggerT'));
  check('Kampf im Charakterstand gespeichert/geladen',
    main.includes('kampf: kampf.serialisieren()') && main.includes('kampf.laden(d.kampf)'));
  check('HUD: Ausdauer-Balken + Cooldown-Anzeige + Knöpfe',
    hud.includes('setKampf') && hud.includes('kampf-cd') && hud.includes('onFaehigkeit'));
  check('Hilfe erklärt Kampf-Tasten',
    hilfe.includes('1 / 2 / 3') && hilfe.includes('F halten') && hilfe.includes('Alt'));
}

console.log(fails ? `\n${fails} FEHLER` : '\nALLE OK');
process.exit(fails ? 1 : 0);
