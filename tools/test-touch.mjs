// TOUCH (Strang 5, Handy-Version): Joystick-Logik, Touch-Erkennung,
// Handy-Preset-Werte + Verdrahtung in main/hud/style/index.
// Echte Logik statt Textsuche: touch.ts wird mit dem TypeScript-
// Compiler des Projekts transpiliert und importiert (kein DOM nötig,
// die reinen Funktionen laufen oben ohne Browser).
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

let fehler = 0;
const ok = (n, b) => { console.log((b ? 'OK  ' : 'FEHL') + ' ' + n); if (!b) fehler++; };
const nah = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

const quelle = readFileSync('src/ui/touch.ts', 'utf8');
const js = ts.transpileModule(quelle, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const tmp = join(mkdtempSync(join(tmpdir(), 'auralis-touch-')), 'touch.mjs');
writeFileSync(tmp, js);
const T = await import(pathToFileURL(tmp).href);

// --- Joystick-Vektor ---
const R = 46;
let v = T.joystickVektor(0, 0, R);
ok('Joystick Mitte = steht', v.x === 0 && v.y === 0 && v.staerke === 0 && !v.sprint);
v = T.joystickVektor(R * 0.1, 0, R); // in der Totzone (14 %)
ok('Joystick Totzone schluckt Zittern', v.staerke === 0 && v.x === 0);
v = T.joystickVektor(R, 0, R);
ok('Joystick voll rechts: x=1, Stärke 1, Sprint', nah(v.x, 1) && nah(v.staerke, 1) && v.sprint);
v = T.joystickVektor(0, -R, R);
ok('Joystick voll hoch: y=-1 (vorwärts)', nah(v.y, -1) && v.sprint);
v = T.joystickVektor(R * 0.5, 0, R);
ok('Joystick halb: analog ~0,42, kein Sprint',
  nah(v.staerke, (0.5 - 0.14) / 0.86, 1e-9) && !v.sprint && nah(v.x, v.staerke));
v = T.joystickVektor(R * 0.92, 0, R);
ok('Joystick 92 %: noch kein Sprint', !v.sprint);
v = T.joystickVektor(R * 0.93, 0, R);
ok('Joystick 93 %: Sprint', v.sprint);
v = T.joystickVektor(R * 3, R * 3, R); // weit über den Rand
ok('Joystick über Rand: Stärke gedeckelt 1, Diagonale exakt',
  nah(v.staerke, 1) && nah(v.x, Math.SQRT1_2, 1e-9) && nah(v.y, Math.SQRT1_2, 1e-9));
v = T.joystickVektor(-R, R, R);
ok('Joystick links-runter: x<0, y>0', v.x < 0 && v.y > 0);
v = T.joystickVektor(Number.NaN, 0, R);
ok('Joystick NaN = steht (kein NaN ins Spiel)', v.staerke === 0 && v.x === 0);

// --- Touch-Erkennung ---
ok('Handy (pointer: coarse) = Touch', T.istTouchGeraet({ groberZeiger: true }) === true);
ok('Desktop (pointer: fine) = kein Touch, auch mit Touchscreen',
  T.istTouchGeraet({ groberZeiger: false, touchStart: true, touchPunkte: 10 }) === false);
ok('Rückfall ohne matchMedia: ontouchstart + Punkte = Touch',
  T.istTouchGeraet({ touchStart: true, touchPunkte: 5 }) === true);
ok('Rückfall ohne Touchpunkte = kein Touch',
  T.istTouchGeraet({ touchStart: true, touchPunkte: 0 }) === false);
ok('?touch=1 erzwingt, ?touch=0 schaltet ab',
  T.istTouchGeraet({ groberZeiger: false, erzwingen: true }) === true
  && T.istTouchGeraet({ groberZeiger: true, erzwingen: false }) === false);

// --- Handy-Preset: Werte + Schärfe-Regel ---
const P = T.HANDY_PRESET;
ok(`Preset Sichtweite 180 m (${P.sichtweite})`, P.sichtweite === 180);
ok('Preset Schatten mittel (1024), nicht weich, 44 m',
  P.schattenQualitaet === 'mittel' && P.schattenWeich === false
  && P.schattenReichweite === 44);
ok(`Preset Flora 75 % (${P.floraDichte})`, P.floraDichte === 0.75);
ok('Preset fasst Schärfe/Texturen NICHT an (kein pixelRatio/texturPaket)',
  !('pixelRatio' in P) && !('texturPaket' in P));
ok('Preset senkt nur Last (Sichtweite/Schatten/Flora unter Standard)',
  P.sichtweite < 285 && P.floraDichte < 1.35 && P.schattenReichweite < 72);

// --- Einmal-Frage ---
ok('Preset-Frage: Touch + nie gefragt = zeigen',
  T.handyFrageNoetig(null, true) === true);
ok('Preset-Frage: beantwortet (ja/nein) = nie wieder',
  T.handyFrageNoetig('ja', true) === false
  && T.handyFrageNoetig('nein', true) === false);
ok('Preset-Frage: Desktop = nie', T.handyFrageNoetig(null, false) === false);

// --- Verdrahtung ---
const main = readFileSync('src/main.ts', 'utf8');
const hud = readFileSync('src/ui/hud.ts', 'utf8');
const css = readFileSync('src/style.css', 'utf8');
const index = readFileSync('index.html', 'utf8');
ok('main: TouchSteuerung eingebaut + Sichtbarkeit je Frame',
  main.includes('new TouchSteuerung(') && main.includes('touch.setSichtbar('));
ok('main: Joystick analog + Sprint in der Bewegung',
  main.includes('touch.vektor.staerke') && main.includes('touch.vektor.sprint')
  && main.includes('speed * analog'));
ok('main: Blocken = KeyF, Springen = Space (Kampf-Logik unverändert)',
  main.includes("keys.add('KeyF')") && main.includes("keys.add('Space')"));
ok('main: Bogen halten = spannen, loslassen = schießen',
  main.includes('bogenLaedt = true') && main.includes('bogenLadung > 0.3'));
ok('main: kein Pointer Lock / Maus-Angriff auf Touch',
  main.includes('if (touch.aktiv) return; // TOUCH')
  && main.includes("ev.pointerType === 'touch'"));
ok('hud: Handy-Preset-Knopf + handyPresetAnwenden',
  hud.includes("presetBtn('📱 Handy', 'handy')")
  && hud.includes('handyPresetAnwenden()'));
ok('hud: Quest-Tracker einklappbar + Panel-Schließen-Knöpfe',
  hud.includes('quest-klapp') && hud.includes('touch-panel-zu'));
ok('css: Touch nur mit body.touch-aktiv, Safe-Areas, Querformat-Hinweis',
  css.includes('body.touch-aktiv') && css.includes('env(safe-area-inset-')
  && css.includes('@media (orientation: portrait)')
  && css.includes('.touch-quer-hinweis'));
ok('css: Hotbar/Kompass auf Touch aus, PERF ausblendbar',
  css.includes('body.touch-aktiv .hotbar')
  && css.includes('body.touch-aktiv.touch-perf-aus .perf'));
ok('index: viewport-fit=cover für Safe-Areas', index.includes('viewport-fit=cover'));
ok('touch.ts: alle Pflicht-Knöpfe vorhanden',
  ['Angriff', 'Ausweichen', 'Blocken', 'Springen', 'Sprechen / Tun',
    'Inventar', 'Quest', 'Karte'].every((s) => quelle.includes(s)));

console.log(fehler ? `\n${fehler} FEHLER` : '\nALLE OK');
process.exit(fehler ? 1 : 0);
