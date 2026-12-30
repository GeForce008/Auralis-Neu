// Node-Test Strand A Welt/Grafik (v1.5.0).
// Aufruf: node tools/test-strand-a.mjs
// Prüft: Welt-Ereignisse (Kalender/Phasen/Buffs/Requisiten-Typen),
// Gasthaus/Gilde (Kauf/Stapel/Gründen/Beitreten), Waffen Speer/Armbrust,
// Finn-Brunnen-Fall (Ursache + patrolZiel), Nachtlicht ohne Aufploppen
// (Fade statt Teleport, Hysterese), Grafik-Shader-Anker, neue Haustypen
// im Katalog (Geometrie/Collider/begehbar), figures-Waffenmodelle.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from '../node_modules/typescript/lib/typescript.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = join(ROOT, 'tools', '.test-strand-a-tmp');
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
let fails = 0;
const check = (name, ok, extra = '') => {
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + (extra ? ' – ' + extra : ''));
  if (!ok) fails++;
};

// TS-Module inkl. relativer Imports + three/addons transpilieren.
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
    const kopf = m.slice(0, m.indexOf("from")) + 'from ';
    if (spec === 'three')
      return kopf + `'${pathToFileURL(join(ROOT, 'node_modules/three/build/three.module.js')).href}'`;
    if (spec.startsWith('three/addons/'))
      return kopf + `'${pathToFileURL(join(ROOT, 'node_modules/three/examples/jsm', spec.slice(13))).href}'`;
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

const ereignisse = await lade('src/game/welt-ereignisse.ts');
const gasthaus = await lade('src/game/gasthaus-gilde.ts');
const npcZiele = await lade('src/game/npc-ziele.ts');
const items = await lade('src/game/items.ts');
const nachtlicht = await lade('src/engine/nachtlicht.ts');
const grafik = await lade('src/engine/grafik-material.ts');
const sicht = await lade('src/engine/sichtbarkeit.ts');
const catalog = await lade('src/world/catalog.ts');
const figures = await lade('src/entities/figures.ts');
const THREE = await import(pathToFileURL(join(ROOT, 'node_modules/three/build/three.module.js')).href);

// --- Welt-Ereignisse ---
{
  const { EREIGNISSE, WeltEreignisse } = ereignisse;
  check('Ereignisse: 8 Definitionen, IDs eindeutig',
    EREIGNISSE.length === 8 && new Set(EREIGNISSE.map((e) => e.id)).size === 8);
  const typen = new Set(catalog.CATALOG_TYPES);
  const fehlend = EREIGNISSE.flatMap((e) => e.requisiten.map((r) => r.typ)).filter((t) => !typen.has(t));
  check('Ereignisse: alle Requisiten sind echte Katalog-Typen', fehlend.length === 0, fehlend.join(','));
  check('Ereignisse: jedes hat sichtbare Veränderung + Meldungen',
    EREIGNISSE.every((e) => e.sichtbar.length > 20 && e.requisiten.length >= 2
      && Object.values(e.meldung).every((m) => m.length > 5)));
  // Determinismus: zwei Kalender, gleicher Seed -> gleiche Vorschau
  const a = new WeltEreignisse(42), b = new WeltEreignisse(42);
  check('Ereignisse: Kalender deterministisch',
    JSON.stringify(a.vorschau(1, 21)) === JSON.stringify(b.vorschau(1, 21)),
    `${a.vorschau(1, 21).length} Termine in 21 Tagen`);
  check('Ereignisse: in 21 Tagen passiert sichtbar etwas', a.vorschau(1, 21).length >= 8);
  // Phasenmaschine an einem erzwungenen Ereignis
  const def = { ...EREIGNISSE[0], alleTage: 1, phaseTag: 0, abTag: 1, startStunde: 8, dauerStunden: 10 };
  // Seed suchen, bei dem Tag 5 stattfindet (80-%-Regel)
  let seed = 1; const probe = new WeltEreignisse(seed, [def]);
  while (!probe.findetStatt(def, 5) && seed < 500) { seed++; Object.assign(probe, new WeltEreignisse(seed, [def])); }
  const kal = new WeltEreignisse(seed, [def]);
  const phasen = [];
  for (const [tag, std] of [[5, 1], [5, 3], [5, 9], [5, 12], [5, 17.5], [5, 19], [6, 1]])
    phasen.push(...kal.tick(tag, std).map((w) => w.phase));
  check('Ereignisse: Phasen angekündigt->aktiv->abklingend->vorbei, je einmal',
    JSON.stringify(phasen) === JSON.stringify(['angekuendigt', 'aktiv', 'abklingend', 'vorbei']),
    phasen.join('>'));
  const kal2 = new WeltEreignisse(seed, [def]);
  kal2.tick(5, 10); // mitten hinein laden
  check('Ereignisse: Einstieg mitten im Ereignis meldet aktiv + Buff',
    kal2.sichtbare().length === 1 && kal2.aktiveBuffs().length === 1
    && kal2.faktoren().gold > 1);
}

// --- Gasthaus + Gilde ---
{
  const { GasthausBuffs, GildenStand, BEISPIELGILDEN, GASTHAEUSER } = gasthaus;
  const buffs = new GasthausBuffs();
  const k1 = buffs.kaufen('braten', 100);
  check('Gasthaus: Braten kaufen (Gold/Heilung/Buff)',
    k1.ok && k1.goldDanach === 78 && k1.heilung === 120 && buffs.faktoren().schadenFaktor > 1);
  check('Gasthaus: zu wenig Gold abgelehnt', !buffs.kaufen('zimmer-fuerstlich', 10).ok);
  const k2 = buffs.kaufen('salzsuppe-haus', 100); // gleiche Art, kürzer -> abgelehnt
  check('Gasthaus: schwächerer Essen-Buff ersetzt stärkeren nicht', !k2.ok, k2.grund);
  check('Gasthaus: Trinken stapelt mit Essen', buffs.kaufen('apfelwein', 100).ok
    && buffs.buffs.length === 2 && buffs.faktoren().tempoFaktor > 1);
  const weg = buffs.tick(25);
  check('Gasthaus: Buff läuft ab und meldet sich', weg.length === 1 && buffs.buffs.length === 1);
  const geladen = GasthausBuffs.laden(buffs.serialisieren());
  check('Gasthaus: Serialisieren/Laden', geladen.buffs.length === 1);
  check('Gasthaus: Orte mit Wirt + Gebäude-Typ im Katalog',
    GASTHAEUSER.every((g) => g.wirt && catalog.CATALOG[g.gebaeude]));

  const stand = new GildenStand();
  check('Gilde: Beitreten unter Stufe abgelehnt', !stand.beitreten('haendlergilde', 'Ronny', 3, 1).ok);
  const bei = stand.beitreten('haendlergilde', 'Ronny', 6, 1);
  check('Gilde: Beispielgilde beitreten (Vera ist Meisterin)',
    bei.ok && stand.meinRang === 'anwaerter'
    && stand.gilde.mitglieder[0].name === 'Gildemeisterin Vera'
    && stand.anzeige().includes('Anwärter'));
  check('Gilde: Welt-Vorlage bleibt unverändert',
    !BEISPIELGILDEN[0].mitglieder.some((m) => m.name === 'Ronny'));
  stand.rangPruefen('Ronny', 2);
  check('Gilde: Anwärter wird Mitglied', stand.meinRang === 'mitglied');
  check('Gilde: Buff wirkt', stand.faktoren().goldFaktor > 1 && stand.faktoren().maxHpBonus > 0);
  check('Gilde: zweite Gilde abgelehnt', !stand.beitreten('salzkronen', 'Ronny', 9, 2).ok);
  check('Gilde: Verlassen', stand.verlassen('Ronny').ok && !stand.gilde);
  const gruendung = stand.gruenden('Salz und Stahl', 'Wir halten die Straße.', 0x9c3b32, 'Ronny', 6, 800, 3);
  check('Gilde: Gründen kostet 500, Spieler ist Meister',
    gruendung.ok && gruendung.goldDanach === 300 && stand.meinRang === 'gildenmeister');
  const stand2 = GildenStand.laden(JSON.parse(JSON.stringify(stand.serialisieren())));
  check('Gilde: Serialisieren/Laden (JSON)', stand2.gilde?.name === 'Salz und Stahl');
  check('Gilde: Name zu kurz / Gold fehlt abgelehnt',
    !new GildenStand().gruenden('AB', '', 0, 'X', 9, 9999, 1).ok
    && !new GildenStand().gruenden('Guter Name', '', 0, 'X', 9, 100, 1).ok);
}

// --- Waffen Speer/Armbrust ---
{
  const speere = items.WAFFEN.filter((w) => w.waffenArt === 'speer');
  const armbrust = items.WAFFEN.filter((w) => w.waffenArt === 'armbrust');
  check('Waffen: 5 Speere + 5 Armbrüste, Katalog 40 Waffen',
    speere.length === 5 && armbrust.length === 5 && items.WAFFEN.length === 40);
  check('Waffen: Speer längste Nahkampf-Reichweite, Armbrust langsam+härtest',
    speere.every((w) => w.reichweite >= 4.2)
    && armbrust.every((w) => w.tempo < 1 && w.reichweite >= 16));
  const dps = (w) => w.schaden * w.tempo;
  check('Waffen: DPS steigt je Stufe monoton',
    [speere, armbrust].every((liste) => liste.every((w, i) => i === 0 || dps(w) > dps(liste[i - 1]))));
  const inv = new items.Inventar();
  inv.hinzufuegen('kronenspeer'); inv.hinzufuegen('donnerarmbrust');
  check('Waffen: ausrüstbar über Inventar',
    inv.ausruesten(0, 20).ok && inv.stats(20).reichweite >= 4.5
    && inv.ausruesten(1, 20).ok && inv.stats(20).reichweite === 24);
  // figures-Modelle bauen ohne Fehler und mit Geometrie
  for (const art of ['speer', 'armbrust']) {
    const fig = figures.makeFigure({ skin: 0xd8a888, shirt: 0x445566, pants: 0x333333,
      cloak: 0x222222, hair: 0x332211, weapon: true, waffenArt: art });
    let tris = 0;
    fig.group.traverse((o) => { if (o.geometry) tris += (o.geometry.index?.count ?? 0) / 3; });
    check(`figures: ${art}-Modell baut`, !!fig.weapon && tris > 200, `${Math.round(tris)} Dreiecke`);
  }
}

// --- Finn-Brunnen-Fall ---
{
  const { FINN_FALL, patrolZiel, punktBlockiert, heimatKorrigieren } = npcZiele;
  const dBrunnen = Math.hypot(FINN_FALL.home.x - FINN_FALL.brunnen.x,
    FINN_FALL.home.z - FINN_FALL.brunnen.z);
  check('Finn: Heimat 3,63 m vom Brunnen, Patrol-Scheibe enthält Brunnen',
    Math.abs(dBrunnen - 3.63) < 0.05 && dBrunnen < FINN_FALL.patrol);
  // Alter Würfel (gleichverteilt in Scheibe) trifft den Brunnen messbar oft:
  let seed = 7; const zufall = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let trefferAlt = 0, trefferNeu = 0;
  for (let i = 0; i < 2000; i++) {
    const a = zufall() * Math.PI * 2, r = zufall() * FINN_FALL.patrol;
    const zielAlt = { x: FINN_FALL.home.x + Math.sin(a) * r, z: FINN_FALL.home.z + Math.cos(a) * r };
    if (punktBlockiert(zielAlt, [FINN_FALL.brunnen])) trefferAlt++;
    const zielNeu = patrolZiel(FINN_FALL.home, FINN_FALL.patrol, [FINN_FALL.brunnen], zufall);
    if (punktBlockiert(zielNeu, [FINN_FALL.brunnen])) trefferNeu++;
  }
  check('Finn: alter Würfel landet im Brunnen, patrolZiel nie',
    trefferAlt > 0 && trefferNeu === 0, `alt ${trefferAlt}/2000, neu ${trefferNeu}/2000`);
  const korrigiert = heimatKorrigieren({ x: 0.5, z: 0 }, [FINN_FALL.brunnen]);
  check('Finn: Heimat im Hindernis wird herausgeschoben',
    !punktBlockiert(korrigiert, [FINN_FALL.brunnen]));
}

// --- Nachtlicht ohne Aufploppen ---
{
  const { NachtlichtPool, distanzFaktor, daempfen } = nachtlicht;
  check('Nachtlicht: Distanzkurve weich statt harter Grenze',
    distanzFaktor(40) === 1 && distanzFaktor(95) === 0
    && distanzFaktor(75) > 0.2 && distanzFaktor(75) < 0.8);
  check('Nachtlicht: Dämpfen frame-rate-unabhängig',
    Math.abs(daempfen(0, 42, 1 / 30, 6) - daempfen(daempfen(0, 42, 1 / 60, 6), 42, 1 / 60, 6)) < 1e-9);
  const scene = new THREE.Scene();
  const pool = new NachtlichtPool(scene, 2);
  const quellen = [
    { x: 10, y: 3.2, z: 0, farbe: 0xffb84d },
    { x: 20, y: 3.2, z: 0, farbe: 0xffb84d },
    { x: 30, y: 3.2, z: 0, farbe: 0xffb84d },
  ];
  pool.setQuellen(quellen);
  const spieler = new THREE.Vector3(0, 0, 0);
  // Einfaden: Intensität steigt stetig, kein Sprung auf 42 in einem Frame
  let vorher = 0, maxSprung = 0;
  for (let i = 0; i < 240; i++) {
    pool.update(1 / 60, spieler, 1);
    const summe = scene.children.reduce((a, l) => a + l.intensity, 0);
    maxSprung = Math.max(maxSprung, Math.abs(summe - vorher)); vorher = summe;
  }
  check('Nachtlicht: Einfaden ohne Sprung (kein Aufploppen)',
    maxSprung < 6 && vorher > 60, `max. Frame-Sprung ${maxSprung.toFixed(2)}, Summe ${vorher.toFixed(1)}`);
  // Spieler läuft weg: Lichter faden aus statt hart auszugehen
  spieler.set(300, 0, 0);
  let summe = vorher; maxSprung = 0;
  for (let i = 0; i < 240; i++) {
    pool.update(1 / 60, spieler, 1);
    const s = scene.children.reduce((a, l) => a + l.intensity, 0);
    maxSprung = Math.max(maxSprung, Math.abs(s - summe)); summe = s;
  }
  check('Nachtlicht: Ausfaden an der Grenze statt hart aus',
    maxSprung < 6 && summe < 0.1, `max. Sprung ${maxSprung.toFixed(2)}`);
  // Hysterese-Gating in sichtbarkeit.ts
  const gruppe = new THREE.Group(); const pos = new THREE.Vector3(0, 0, 0);
  const an1 = sicht.distanzGatingHysterese(gruppe, pos, new THREE.Vector3(90, 0, 0), 95, 8);
  const an2 = sicht.distanzGatingHysterese(gruppe, pos, new THREE.Vector3(100, 0, 0), 95, 8);
  const an3 = sicht.distanzGatingHysterese(gruppe, pos, new THREE.Vector3(110, 0, 0), 95, 8);
  check('Sichtbarkeit: Hysterese-Band gegen Grenz-Flackern', an1 && an2 && !an3);
}

// --- Grafik-Shader ---
{
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true });
  check('Grafik: veredeleMaterial hängt sich ein (idempotent)',
    grafik.veredeleMaterial(mat, grafik.presetFuer('stone'))
    && grafik.veredeleMaterial(mat) && mat.customProgramCacheKey().includes('grafik-v3-foto'));
  // Shader-Patch gegen einen echten three-Shader-Text-Schnipsel prüfen
  const shader = {
    uniforms: {},
    vertexShader: '#include <beginnormal_vertex>\n#include <begin_vertex>\n',
    fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>\n',
  };
  mat.onBeforeCompile(shader, null);
  check('Grafik: Anker ersetzt, Uniforms gesetzt, kein transformed vor begin_vertex',
    shader.fragmentShader.includes('grafikNoise')
    && shader.vertexShader.includes('vGrafikWelt')
    && !shader.vertexShader.includes('transformed')
    && !!shader.uniforms.uGrafikOpt && !!shader.uniforms.uBodenY);
  check('Grafik: Presets + Materialwerte für alle Textur-Sets',
    catalog.TEXTURE_SETS.every((s) => grafik.MATERIAL_WERTE[s] && grafik.presetFuer(s).variation > 0));
}

// --- Neue Haustypen ---
{
  for (const typ of ['gasthaus', 'gildenhaus', 'haus-reihenhaus', 'haus-fischer', 'haus-berg']) {
    const eintrag = catalog.CATALOG[typ];
    const teile = catalog.buildGeometry(typ);
    let tris = 0; const materialien = new Set();
    for (const t of teile) {
      tris += (t.geometry.index?.count ?? t.geometry.attributes.position.count) / 3;
      materialien.add(t.materialKey);
      if (!t.geometry.attributes.color || !t.geometry.attributes.uv) tris = -1;
    }
    const collider = catalog.collidersForType(typ);
    check(`${typ}: begehbar, Innenraum, Collider, Geometrie`,
      eintrag.enterable && !!eintrag.raum && collider?.length > 8 && tris > 800,
      `${teile.length} Teile, ${Math.round(tris)} Dreiecke, ${collider?.length} Collider, Materialien ${[...materialien].join('/')}`);
    check(`${typ}: Türlücke frei (kein Collider auf der Front-Mitte unten)`,
      !collider.some((c) => Math.abs(c.x) < 0.4 && c.z > 3.4 && (c.w ?? 0) > 1.6 && typ !== 'gildenhaus'));
  }
  check('Katalog: ENTERABLE_TYPES enthält Gasthaus+Gildenhaus',
    catalog.ENTERABLE_TYPES.includes('gasthaus') && catalog.ENTERABLE_TYPES.includes('gildenhaus'));
}

rmSync(TMP, { recursive: true, force: true });
console.log(fails ? `\n${fails} Test(s) FEHLGESCHLAGEN` : '\nAlle Tests bestanden.');
process.exit(fails ? 1 : 0);
