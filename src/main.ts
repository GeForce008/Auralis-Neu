// Auralis Neu – Spiel-Einstieg (v0.7.0: Überraschungs-Paket, EINE große Welt).
// Grauwacht + Eichenwald + Salzbucht liegen in einer 1792-m-Map (welt.json),
// nahtlos begehbar über Wege/Brücken; Gebiete-Menü M = Reisepunkte in
// derselben Map, Portale = Schnellreise, Keller = eigene Dungeon-Instanz.
// Steuerung: WASD kamera-relativ, Pointer Lock (Klick fängt Maus, F7
// frei/fangen, ESC Menü), Zoom, Sprint, Sprung. Kampf, Quest, Inventar,
// Admin, Tag/Nacht + Wetter, Sound nur im Spiel, Test-Hooks.
// Logik läuft mit festem Zeitschritt (60 Hz), Rendering pro Frame.

import * as THREE from 'three';
import { validateMap, type GameMap, type MapNpc, type MapPortal } from './world/mapformat';
import { textureSetsForTypes, catalogStats } from './world/catalog';
import { ResourceLoader } from './world/loader';
import { Terrain } from './world/terrain';
import { ChunkManager } from './world/chunks';
import { CollisionWorld } from './world/collision';
import {
  makeFigure, animateFigure, makeRat, makeWolf, makeSheep, makeChicken,
  makeDeer, makeRabbit, makeBird,
  makeBoar, makeSpider, makeSkeleton, makeBandit, makeHorse, makeCart,
  animateCart, makeFox, makeCat, makeGoat, type Cart,
  animateCreature, makeNameSprite, HpBar, disposeFigure,
  type Figure, type Creature, type FigureStyle,
} from './entities/figures';
import { Hud, SPIEL_VERSION, type GebietInfo, type Einstellungen } from './ui/hud';
import {
  benchmarkAuswerten, benchmarkLogErstellen, benchmarkSysteminfo,
  type BenchmarkBericht, type BenchmarkPunkt, type BenchmarkRohdaten,
} from './engine/benchmark';
import { log } from './engine/log';
import { WetterSystem, type WetterArt, type ZeitPreset } from './engine/wetter';
import { SoundSystem, regionAusGebiet, type Untergrund } from './engine/sound';
import { npcDistanzGating } from './engine/sichtbarkeit';
import { EffektSystem } from './engine/effekte';
import { LebenSystem } from './engine/leben';
import { LocalTransport, type Transport } from './net/transport';
import { cloud, type GeladeneMap } from './net/firebase';
import type { CharakterStand } from './net/welt-paket';
import { loginBox } from './ui/login';
import weltText from './maps/welt.json?raw';
import kellerText from './maps/keller.json?raw';
import { GEBIETE as GEBIETE_REGISTRY, WELT_ID, LEGACY_OFFSETS } from './maps/registry';

// Alle Maps generisch: Cloud-Cache/Versionen und Charakterstand-MapId
// laufen über diese Tabelle, neue Gebiete brauchen nur einen Eintrag hier
// plus einen Eintrag in GEBIETE unten.
const MAP_TEXTS: Record<string, string> = {
  welt: weltText,
  keller: kellerText,
};

/** Gebiete-Menü (M): Liste/Beschreibungen aus der Registry
 *  (src/maps/registry.ts, geteilt mit dem Editor), hier nur Icons dazu.
 *  Reisepunkte: Ankunft am Portal oder Spawn der Ziel-Map. */
const GEBIET_ICONS: Record<string, string> = {
  grauwacht: '🏰', wald: '🌲', hafen: '⚓', keller: '🍺',
};
const GEBIETE: GebietInfo[] = GEBIETE_REGISTRY.map((g) => ({
  id: g.id,
  name: g.name,
  icon: GEBIET_ICONS[g.id] ?? '📍',
  beschreibung: g.beschreibung,
  x: g.x, z: g.z,
}));
const gebietName = (id: string): string =>
  GEBIETE.find((g) => g.id === id)?.name ?? id;

/** Aktuelle Region in der einen Welt (nächste Regionsmitte). */
function aktuelleRegion(): string {
  if (!map || map.id === 'keller') return 'keller';
  let best = 'grauwacht', bestD = Infinity;
  for (const r of map.regions ?? []) {
    const d = Math.hypot(player.pos.x - r.x, player.pos.z - r.z) / r.r;
    if (d < bestD) { bestD = d; best = r.id; }
  }
  return best;
}

// Ladezeit-Messung für den Benchmark-Log (Skriptstart bis Welt bereit).
const BOOT_START = performance.now();
let ladezeitMs: number | null = null;

// ---------- Renderer / Szene ----------
const app = document.getElementById('app')!;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(window.devicePixelRatio); // volle Schärfe, keine Auto-Qualität (Blur-Fix v0.4.0)
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoft gibt es in three 0.188 nicht mehr
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b5d9);
scene.fog = new THREE.Fog(0x9dbfd9, 190, 540);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1600);

const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5c6b4a, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.radius = 4;
sun.shadow.normalBias = 0.02;
sun.shadow.camera.left = -46; sun.shadow.camera.right = 46;
sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
sun.shadow.camera.near = 5; sun.shadow.camera.far = 190;
sun.shadow.bias = -0.0006;
scene.add(sun); scene.add(sun.target);

// Tag/Nacht + Wetter (nur Darstellung) und Sound (nur Spiel, nie Editor).
const wetter = new WetterSystem(scene, sun, hemi);
const sound = new SoundSystem();
const effekte = new EffektSystem(scene);

const loader = new ResourceLoader(renderer);
const chunks = new ChunkManager(loader);
scene.add(chunks.group);
// Leben x4 (v0.9.1): Herden/Vögel/Fische/Falter/Wimpel/Meer/Boote als
// InstancedMesh-Pools (engine/leben.ts), ersetzt die alte Einzel-Fauna.
const leben = new LebenSystem(scene, (key) => loader.material(key));

// ---------- Transport (Einzelspieler, siehe net/transport.ts) ----------
const transport: Transport = new LocalTransport(20);
transport.onMessage((msg) => log.info(`Server-Bestätigung: ${msg.type}`));

// ---------- Spieler-Zustand ----------
interface Item { id: string; name: string; count: number; hint: string }
const player = {
  pos: new THREE.Vector3(0, 0, 42),
  vy: 0, grounded: true, yaw: Math.PI, speedNow: 0,
  hp: 100, maxHp: 100, xp: 0, level: 1, gold: 25,
  swingT: -1, swingCooldown: 0, fly: false, flyY: 0,
  items: [
    { id: 'schwert', name: '⚔ Eisenschwert', count: 1, hint: 'Linksklick: Schwertschlag' },
    { id: 'trank', name: '🧪 Heiltrank', count: 2, hint: 'Taste Q: heilt 45 HP' },
    { id: 'brot', name: '🍞 Brot', count: 1, hint: 'Für unterwegs (noch ohne Wirkung)' },
  ] as Item[],
};
const xpNext = () => 100 * player.level;
const potion = () => player.items.find((i) => i.id === 'trank')!;

const playerFig: Figure = makeFigure({
  skin: 0xe8b48c, shirt: 0x3f6d8e, pants: 0x4a4038, cloak: 0x7a2e35,
  hair: 0x3a2a1c, weapon: true,
});
scene.add(playerFig.group);

// ---------- Quest ----------
type QuestState = 'sprich' | 'ratten' | 'abgabe' | 'fertig';
const quest = { state: 'sprich' as QuestState, kills: 0, needed: 3 };

// ---------- NPCs ----------
interface RuntimeNpc {
  def: MapNpc;
  group: THREE.Group;
  fig: Figure | null;
  creature: Creature | null;
  pos: THREE.Vector3;
  home: THREE.Vector3;
  target: THREE.Vector3;
  yaw: number;
  hp: number; maxHp: number;
  alive: boolean; respawnT: number;
  waitT: number; attackCd: number; speedNow: number;
  hpBar: HpBar;
  cart?: Cart; horse?: Creature; routeIdx?: number; routeDir?: number; routeWait?: number;
}
let npcs: RuntimeNpc[] = [];
let portalVisuals: { def: MapPortal; group: THREE.Group; ring: THREE.Mesh }[] = [];
let mapLights: THREE.PointLight[] = [];
// Nachtlicht-Pool: wenige echte Punktlichter an den nächsten Laternen/
// Fackeln/Teleportern (Budget!), Rest leuchtet nur emissiv.
const nachtLichter: THREE.PointLight[] = [];
for (let i = 0; i < 8; i++) {
  const l = new THREE.PointLight(0xffb84d, 0, 24, 1.9);
  scene.add(l);
  nachtLichter.push(l);
}
let lichtQuellen: { x: number; y: number; z: number; farbe: number }[] = [];
let lastTravelAt = 0;

let map: GameMap | null = null;
let terrain: Terrain | null = null;
let collision: CollisionWorld | null = null;
let started = false;
let paused = false;
let traveling = false;
let ready = false;
// Benchmark-Zustand (Ablauf weiter unten, Guards oben brauchen die Flags)
let benchmarkLaeuft = false;
let benchmarkAbbruch = false;
let benchmarkPunktName: string | null = null;
let benchmarkLetzterBericht: BenchmarkBericht | null = null;

// Einstellungen (Einstellungsmenü mit Tabs): alles sofort wirksam,
// keine Auto-Qualität – Standard bleibt volle Schärfe.
let mausFaktorX = 1;
let mausFaktorY = 1;
let mausYInvertiert = false;
let laufFaktor = 1;
let sprintFaktor = 1;
let kameraMax = 18;
let kameraStandard = 9.5;
let camDist = 9.5;
let fpsLimit = 0;
let sichtweite = 205;
let letzteSchattenSignatur = '';
let floraNeuaufbauLaeuft = false;

const SCHATTEN_GROESSEN: Record<Einstellungen['schattenQualitaet'], number> = {
  aus: 0, niedrig: 512, mittel: 1024, hoch: 2048, ultra: 4096,
};

function pixelRatioWert(e: Einstellungen): number {
  return e.pixelRatio > 0 ? e.pixelRatio : window.devicePixelRatio;
}

function einstellungenAnwenden(e: Einstellungen): void {
  mausFaktorX = e.maus;
  mausFaktorY = e.mausY;
  mausYInvertiert = e.mausYInvertiert;
  laufFaktor = e.laufTempo;
  sprintFaktor = e.sprintTempo;
  kameraMax = Math.max(e.kameraMax, e.kameraDistanz);
  kameraStandard = e.kameraDistanz;
  fpsLimit = e.fpsLimit;
  sichtweite = e.sichtweite;
  camDist = Math.min(camDist, kameraMax);

  // Audio: Master + Musik/Effekte/Ambiente/UI getrennt.
  sound.setLautstaerke(e.master);
  sound.setMusikLautstaerke(e.musik);
  sound.setEffektLautstaerke(e.effekte);
  sound.setAmbienteLautstaerke(e.ambiente);
  sound.setUiLautstaerke(e.ui);
  sound.setStumm(e.stumm);

  // Grafik: PixelRatio/FOV live, Textur-/Stil-Paket, Wasser, Partikel.
  const pr = pixelRatioWert(e);
  if (Math.abs(renderer.getPixelRatio() - pr) > 0.001) {
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  if (camera.fov !== e.fov) {
    camera.fov = e.fov;
    camera.updateProjectionMatrix();
  }
  loader.setTexturPaket(e.texturPaket);
  loader.setStilPaket(e.stilPaket);
  loader.setWasserQualitaet(e.wasserQualitaet);
  effekte.setDichte(e.partikelDichte);
  // Shader-Paket: Exposure + Farbgrading-Filter + Himmel-Glut.
  // (Vignette/Filmgrain/Glow macht das CSS-Overlay im HUD.)
  const stilWerte = {
    realistisch: { exposure: 1.14, filter: '', glow: 1 },
    kino: { exposure: 1.08, filter: 'saturate(0.92) contrast(1.14)', glow: 1.25 },
    fantasy: { exposure: 1.22, filter: 'saturate(1.38) contrast(1.06)', glow: 1.6 },
    duester: { exposure: 0.94, filter: 'saturate(0.62) brightness(0.92) contrast(1.08)', glow: 0.55 },
  }[e.stilPaket];
  renderer.toneMappingExposure = stilWerte.exposure;
  renderer.domElement.style.filter = stilWerte.filter;
  wetter.setHimmelGlow(stilWerte.glow);

  // Schatten: an/aus, Karten-Größe, Reichweite, weiche Kanten – live.
  const schattenSignatur = `${e.schattenQualitaet}|${e.schattenWeich}`;
  if (schattenSignatur !== letzteSchattenSignatur) {
    const erste = letzteSchattenSignatur === '';
    letzteSchattenSignatur = schattenSignatur;
    const groesse = SCHATTEN_GROESSEN[e.schattenQualitaet];
    renderer.shadowMap.enabled = groesse > 0;
    sun.castShadow = groesse > 0;
    if (groesse > 0 && sun.shadow.mapSize.x !== groesse) {
      sun.shadow.mapSize.set(groesse, groesse);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    sun.shadow.radius = e.schattenWeich ? 7 : 4;
    if (!erste) {
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => { m.needsUpdate = true; });
        else if (mat) mat.needsUpdate = true;
      });
      log.info(`Schatten: ${e.schattenQualitaet}${e.schattenWeich ? ', weiche Kanten' : ''} (Einstellung)`);
    }
  }
  const rw = e.schattenReichweite;
  const sc = sun.shadow.camera;
  if (sc.right !== rw) {
    sc.left = -rw; sc.right = rw; sc.top = rw; sc.bottom = -rw;
    sc.far = Math.max(190, rw * 3.2);
    sc.updateProjectionMatrix();
  }
  chunks.schattenWeite = rw * 1.43;

  // Sichtweite + Nebel + Zeit/Wetter.
  chunks.viewDistance = e.sichtweite;
  if (ready) chunks.updateVisibility(player.pos);
  wetter.setNebelDichte(e.nebelDichte);
  wetter.setTageslaenge(e.tageslaenge);
  wetter.setWetterAuto(e.wetterAuto);

  // Flora-Dichte: Anzeige-Streuung neu aufbauen (Map-Daten unverändert).
  if (Math.abs(chunks.floraDichte - e.floraDichte) > 0.001) {
    chunks.floraDichte = e.floraDichte;
    if (ready && map && terrain && !floraNeuaufbauLaeuft) {
      floraNeuaufbauLaeuft = true;
      const m = map, t = terrain;
      window.setTimeout(() => {
        floraNeuaufbauLaeuft = false;
        if (map !== m || !terrain) return;
        chunks.build(m, t);
        chunks.updateVisibility(player.pos);
        log.info(`Flora neu gestreut: Dichte ${Math.round(e.floraDichte * 100)} %, ${chunks.floraCount} Büschel`);
        hud.toast(`🌿 Flora-Dichte ${Math.round(e.floraDichte * 100)} % (${chunks.floraCount} Büschel)`);
      }, 40);
    }
  }
}

const hud = new Hud(document.getElementById('ui')!, {
  onPlay: () => { if (benchmarkLaeuft) return; started = true; paused = false; hud.showMenu(false); mausFangen(); log.info('Spiel gestartet'); },
  onResume: () => { paused = false; hud.showEsc(false); mausFangen(); },
  onMainMenu: () => { charakterSpeichernBald(); paused = true; hud.showEsc(false); hud.showMenu(true); started = false; mausFreigeben(); },
  onDialogClose: () => { hud.hideDialog(); mausFangen(); },
  onTeleport: (label, x, z) => { if (benchmarkLaeuft) return; teleport(x, z); hud.toast(`Teleport: ${label}`); log.info(`Admin-Teleport nach ${label} (${x}, ${z})`); },
  onToggleFly: () => toggleFly(),
  onTravel: (mapId) => { void travelTo(mapId); },
  onGebieteClose: () => { if (paused && started) hud.showEsc(true); },
  onZeitPreset: (preset) => zeitPresetSetzen(preset),
  onWetter: (art) => wetterSetzen(art),
  onEinstellungen: (e) => einstellungenAnwenden(e),
  onKartenReise: (label, x, z) => { void kartenReise(label, x, z); },
  onBenchmark: () => { void benchmarkStarten(); },
  onBenchmarkCancel: () => benchmarkAbbrechen(),
});
hud.setGebiete(GEBIETE, null);
hud.setWetterState(wetter.automatik, wetter.wetter);
einstellungenAnwenden(hud.einstellungen);
wetter.onWetterWechsel = (art) => {
  hud.setWetterState(wetter.automatik, wetter.wetter);
  hud.toast(`🌦 Wetter wechselt: ${WETTER_LABEL[art]}`);
  log.info(`Auto-Wetterwechsel: ${art}`);
};

const WETTER_LABEL: Record<WetterArt, string> = {
  klar: '☀ Klar', bewoelkt: '☁ Bewölkt', regen: '🌧 Regen', nebel: '🌫 Nebel',
};

function zeitPresetSetzen(preset: ZeitPreset): void {
  wetter.setPreset(preset);
  hud.setWetterState(wetter.automatik, wetter.wetter);
  hud.toast(preset === 'auto'
    ? `🕐 Tageszeit läuft wieder automatisch (${wetter.uhrzeit()} Uhr)`
    : `🕐 Tageszeit: ${wetter.uhrzeit()} Uhr${map?.id === 'keller' ? ' (draußen – im Keller bleibt es dunkel)' : ''}`);
  log.info(`Tageszeit-Preset: ${preset} (${wetter.uhrzeit()} Uhr, Automatik ${wetter.automatik ? 'an' : 'aus'})`);
}

function wetterSetzen(art: WetterArt): void {
  wetter.setWeather(art);
  hud.setWetterState(wetter.automatik, wetter.wetter);
  hud.toast(`Wetter: ${WETTER_LABEL[art]}${map?.id === 'keller' ? ' (draußen – im Keller bleibt es dunkel)' : ''}`);
  log.info(`Wetter: ${art}`);
}

// ---------- Cloud: Welt + Charakterstand (Firebase, siehe FIREBASE.md) ----------
// Ohne Config bleibt alles lokal. Mit Config gilt: veröffentlichte Map ist
// die Quelle der Wahrheit, Repo-Maps sind Startwert/Offline-Ersatz.
const WELT_CACHE_PREFIX = 'auralis-neu-welt:';
const bekannteWeltVersionen = new Map<string, number | null>();

function weltCacheLaden(): void {
  for (const id of Object.keys(MAP_TEXTS)) {
    try {
      const raw = localStorage.getItem(WELT_CACHE_PREFIX + id);
      if (!raw) { bekannteWeltVersionen.set(id, null); continue; }
      const parsed = JSON.parse(raw) as { version?: unknown; json?: unknown };
      if (typeof parsed.version === 'number' && typeof parsed.json === 'string'
        && validateMap(JSON.parse(parsed.json)).ok) {
        MAP_TEXTS[id] = parsed.json;
        bekannteWeltVersionen.set(id, parsed.version);
        log.info(`Cloud-Cache: Map „${id}“ Version ${parsed.version} von diesem Gerät`);
      } else {
        bekannteWeltVersionen.set(id, null);
      }
    } catch {
      bekannteWeltVersionen.set(id, null);
    }
  }
}

function weltCacheSpeichern(id: string, geladen: GeladeneMap): void {
  bekannteWeltVersionen.set(id, geladen.eintrag.version);
  try {
    localStorage.setItem(WELT_CACHE_PREFIX + id,
      JSON.stringify({ version: geladen.eintrag.version, json: geladen.json }));
  } catch {
    log.warn(`Cloud-Cache für „${id}“ konnte nicht gespeichert werden (Speicher voll?) – Map gilt für diese Sitzung.`);
  }
}

/** Neuere Cloud-Maps übernehmen, ohne Charakter/Quest/Inventar zu verlieren. */
async function cloudMapsAnwenden(neuere: Map<string, GeladeneMap>): Promise<void> {
  if (!neuere.size) return;
  for (const [id, geladen] of neuere) {
    if (!MAP_TEXTS[id]) continue; // alte Einzel-Maps (v0.3.0) ignorieren
    MAP_TEXTS[id] = geladen.json;
    weltCacheSpeichern(id, geladen);
  }
  const aktuelle = map ? neuere.get(map.id) : undefined;
  if (aktuelle && ready && !traveling) {
    const pos = player.pos.clone();
    const yaw = player.yaw;
    traveling = true;
    try {
      await loadMap(aktuelle.map.id);
      player.pos.copy(pos);
      player.pos.y = terrain ? terrain.groundAt(pos.x, pos.z) : pos.y;
      player.yaw = yaw;
      chunks.updateVisibility(player.pos);
      hud.toast(`☁ Welt aktualisiert: „${aktuelle.map.name}“ Version ${aktuelle.eintrag.version}`);
      log.info(`Cloud: laufende Map ohne Charakterverlust aktualisiert (Version ${aktuelle.eintrag.version})`);
    } catch (err) {
      showFatal(err);
    } finally {
      traveling = false;
    }
  } else {
    for (const geladen of neuere.values()) {
      hud.toast(`☁ Neue Welt-Version: „${geladen.map.name}“ v${geladen.eintrag.version}`);
    }
  }
}

async function cloudWeltPruefen(): Promise<void> {
  if (!cloud.konfiguriert || traveling || benchmarkLaeuft) return;
  const neuere = await cloud.neuereMaps(bekannteWeltVersionen);
  await cloudMapsAnwenden(neuere);
}

// Charakterstand: laden nach Login, speichern automatisch (nie vor dem Laden,
// sonst würde ein frischer Charakter den gespeicherten überschreiben).
let profilUid: string | null = null;
let profilBereit = false;
let speichernTimer: number | null = null;

function charakterSnapshot(): CharakterStand {
  return {
    level: player.level, xp: player.xp, hp: Math.ceil(player.hp), maxHp: player.maxHp,
    gold: player.gold, mapId: map?.id ?? WELT_ID,
    x: player.pos.x, z: player.pos.z, yaw: player.yaw,
    quest: { state: quest.state, kills: quest.kills },
    items: player.items.map((i) => ({ id: i.id, count: i.count })),
  };
}

async function charakterAnwenden(standRoh: CharakterStand): Promise<void> {
  // Migration v0.3.0 -> v0.4.0: alte Einzel-Maps liegen jetzt als Regionen
  // in der einen Welt (Koordinaten um den Regions-Offset verschieben).
  const stand = { ...standRoh };
  const legacy = LEGACY_OFFSETS[stand.mapId];
  if (legacy) {
    stand.x += legacy.x;
    stand.z += legacy.z;
    log.info(`Charakterstand migriert: ${stand.mapId} -> welt (${stand.x.toFixed(0)}, ${stand.z.toFixed(0)})`);
    stand.mapId = WELT_ID;
  }
  player.level = stand.level;
  player.xp = stand.xp;
  player.maxHp = stand.maxHp;
  player.hp = Math.min(stand.hp, stand.maxHp);
  player.gold = stand.gold;
  for (const gespeichert of stand.items) {
    const item = player.items.find((i) => i.id === gespeichert.id);
    if (item) item.count = gespeichert.count;
  }
  quest.state = stand.quest.state;
  quest.kills = stand.quest.kills;
  if (stand.mapId !== map?.id && MAP_TEXTS[stand.mapId]) {
    traveling = true;
    try {
      await loadMap(stand.mapId);
    } finally {
      traveling = false;
    }
  }
  player.pos.x = stand.x;
  player.pos.z = stand.z;
  player.pos.y = terrain ? terrain.groundAt(stand.x, stand.z) : 0;
  player.yaw = stand.yaw;
  camYaw = stand.yaw;
  chunks.updateVisibility(player.pos);
  updateStatsHud();
  updateQuestHud();
}

function charakterSpeichernBald(): void {
  // Benchmark verändert Position/Zeit nur zum Messen: nie speichern.
  if (benchmarkLaeuft) return;
  if (!cloud.user || !profilBereit) return;
  if (speichernTimer !== null) window.clearTimeout(speichernTimer);
  speichernTimer = window.setTimeout(() => {
    speichernTimer = null;
    void cloud.charakterSpeichern(charakterSnapshot())
      .then(() => log.info('Cloud: Charakterstand gespeichert'))
      .catch((err: unknown) => log.warn(`Cloud: Charakterstand nicht gespeichert: ${String(err)}`));
  }, 2500);
}

const login = loginBox((user) => {
  if (!user) {
    profilUid = null;
    profilBereit = false;
    return;
  }
  if (profilUid === user.uid) return;
  profilUid = user.uid;
  profilBereit = false;
  void (async () => {
    const stand = await cloud.charakterLaden();
    if (profilUid !== user.uid) return;
    if (stand && ready) {
      await charakterAnwenden(stand);
      hud.toast(`☁ Charakterstand geladen: Stufe ${stand.level}, ${stand.gold} Gold`);
      log.info(`Cloud: Charakterstand angewendet (Stufe ${stand.level}, Map ${stand.mapId})`);
    } else if (stand) {
      // Welt lädt noch: Stand merken, nach dem Boot anwenden und erst dann
      // speichern erlauben – sonst überschreibt der frische Charakter ihn.
      pendingCharakter = stand;
      return;
    } else {
      hud.toast('☁ Neues Konto: Charakterstand wird ab jetzt online gespeichert.');
      log.info('Cloud: kein gespeicherter Charakterstand, neuer wird angelegt');
    }
    profilBereit = true;
    charakterSpeichernBald();
  })();
});
hud.menuLoginSlot.appendChild(login.element);
let pendingCharakter: CharakterStand | null = null;

window.setInterval(() => { void cloudWeltPruefen(); }, 60_000);
window.setInterval(() => { if (started) charakterSpeichernBald(); }, 30_000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') charakterSpeichernBald();
});

function toggleFly(): void {
  player.fly = !player.fly;
  player.flyY = player.pos.y;
  player.vy = 0;
  hud.toast(player.fly ? 'Fliegen AN (Leertaste hoch, C runter)' : 'Fliegen AUS');
  log.info(`Admin: Fliegen ${player.fly ? 'an' : 'aus'}`);
}

function teleport(x: number, z: number): void {
  player.pos.x = x; player.pos.z = z;
  player.pos.y = terrain ? terrain.groundAt(x, z) : 0;
  player.flyY = player.pos.y;
  player.vy = 0;
  chunks.updateVisibility(player.pos);
}

function npcStyle(def: MapNpc): FigureStyle {
  const arbeitet = /Hafenarbeiter|Träger|Fischer|Salzarbeiter|Matrose|Schmied/.test(def.name);
  const base = { skin: 0xe8b48c, hair: 0x3a2a1c, arme: arbeitet };
  if (def.name.includes('Bürgermeisterin')) return { ...base, shirt: 0x5b3a7a, pants: 0x3c2c50, cloak: 0x7a4fa3, hair: 0xd8d3c8 };
  if (def.kind === 'wache') return { ...base, shirt: 0x5a6470, pants: 0x3a4048, cloak: 0x2e4a7a, weapon: true, hood: false };
  if (def.name.includes('Schmied')) return { ...base, shirt: 0x6e4a33, pants: 0x453729, cloak: 0x3d332a, hair: 0x1f1a16 };
  if (def.name.includes('Wirtin')) return { ...base, shirt: 0x8e3b3b, pants: 0x5c4038, cloak: 0xa6533a, hair: 0x7a4a26 };
  // v0.9.1: Hafen-/Arbeitskleidung nach Rolle
  if (def.name.includes('Kapitän')) return { ...base, shirt: 0x2e4a7a, pants: 0x2b3442, cloak: 0x8e2f35, hair: 0x8a8a8a };
  if (def.name.includes('Hafenarbeiter') || def.name.includes('Träger'))
    return { ...base, shirt: 0x9c7c4c, pants: 0x5c4a33, cloak: 0x6e5a44, hair: 0x2b2118 };
  if (def.name.includes('Matrose') || def.name.includes('Seemann'))
    return { ...base, shirt: 0xd8d3c8, pants: 0x3a4a5c, cloak: 0x2e5f7a };
  if (def.name.includes('Fischer')) return { ...base, shirt: 0x3d6b6b, pants: 0x4a4038, cloak: 0x5c7c5c, hair: 0x6e5a44 };
  if (def.name.includes('Salzarbeiter') || def.name.includes('Salzsieder'))
    return { ...base, shirt: 0xe8e0cc, pants: 0x8a7a5e, cloak: 0xb8a888, hair: 0x4a3826 };
  if (def.name.includes('Jäger') || def.name.includes('Förster'))
    return { ...base, shirt: 0x4a5c3a, pants: 0x4a4030, cloak: 0x3d4a3a, hood: true };
  if (def.name.includes('Bäuerin') || def.name.includes('Bauer'))
    return { ...base, shirt: 0xa67c52, pants: 0x6b543a, cloak: 0x8a6a4a, hair: 0x7a4a26 };
  if (def.name.includes('Kind') || def.name.includes('Junge') || def.name.includes('Mädchen'))
    return { ...base, shirt: 0xc2544a, pants: 0x5c6b7a, cloak: 0xd86a5a, scale: 0.72 };
  if (def.name.includes('Marktfrau') || def.name.includes('Händlerin'))
    return { ...base, shirt: 0x7a5a7a, pants: 0x5c4038, cloak: 0x9c6a8c, hair: 0x5c3a26 };
  return { ...base, shirt: 0x4d7c3a, pants: 0x5c4a33, cloak: 0x6b8f45 };
}

/** Tier-Modell nach Name (Reh/Hase/Fuchs/Möwe/Katze/Hund statt alles Schaf). */
function tierFigur(name: string): Creature {
  if (name.includes('Huhn')) return makeChicken();
  if (name.includes('Reh') || name.includes('Hirsch')) return makeDeer();
  if (name.includes('Hase')) return makeRabbit();
  if (name.includes('Fuchs')) return makeFox();
  if (name.includes('Ziege')) return makeGoat();
  if (name.includes('Wildschwein') || name.includes('Keiler')) return makeBoar();
  if (name.includes('Pferd')) return makeHorse(0x7a5230, false);
  if (name.includes('Möwe')) return makeBird(0xd8dde2, 0xffffff);
  if (name.includes('Katze')) return makeCat();
  if (name.includes('Hund')) { const c = makeWolf(); c.group.scale.setScalar(0.85); return c; }
  return makeSheep();
}

// Route des fahrenden Händlers: Salzbucht → Grauwacht → Eichenwald und zurück
// (entlang Salzstraße/Hauptstraße/Waldweg, Halt an den Enden und in der Stadt).
const HAENDLER_ROUTE: [number, number][] = [
  [-45, -536], [-34, -480], [-8, -395], [20, -300], [-16, -185], [0, -66],
  [0, 0], [0, 60], [14, 165], [-24, 262], [18, 345], [-6, 470], [10, 600], [0, 700],
];
const HAENDLER_HALTE = new Set([0, 6, 13]);

function spawnNpcs(m: GameMap, terr: Terrain): void {
  for (const def of m.npcs) {
    const group = new THREE.Group();
    let fig: Figure | null = null;
    let creature: Creature | null = null;
    if (def.kind === 'tier') {
      creature = tierFigur(def.name);
      group.add(creature.group);
    } else if (def.kind === 'gegner' && (def.name.includes('Skelett') || def.name.includes('Bandit') || def.name.includes('Räuber'))) {
      fig = def.name.includes('Skelett') ? makeSkeleton() : makeBandit();
      group.add(fig.group);
    } else if (def.kind === 'gegner') {
      creature = def.name.includes('Wolf') ? makeWolf()
        : def.name.includes('Wildschwein') || def.name.includes('Keiler') ? makeBoar()
        : def.name.includes('Spinne') ? makeSpider() : makeRat();
      group.add(creature.group);
    } else {
      fig = makeFigure(npcStyle(def));
      group.add(fig.group);
    }
    const nameColor = def.kind === 'gegner' ? '#ff9a8a'
      : def.kind === 'questgeber' ? '#ffd75e' : def.kind === 'tier' ? '#d8d3c8' : '#ffffff';
    const label = quest.state !== 'fertig' && def.kind === 'questgeber'
      ? `❗ ${def.name}` : def.name;
    const sprite = makeNameSprite(label, nameColor);
    sprite.position.y = def.name.includes('Reh') || def.name.includes('Hirsch') ? 2.9
      : def.kind === 'tier' || def.name.toLowerCase().includes('ratte') ? 1.25 : 2.35;
    group.add(sprite);
    const hpBar = new HpBar();
    hpBar.sprite.position.y = sprite.position.y - 0.42;
    group.add(hpBar.sprite);

    const y = terr.groundAt(def.x, def.z); // Kai/Deck/Steg zählen als Boden
    const pos = new THREE.Vector3(def.x, y, def.z);
    group.traverse((o) => { o.castShadow = false; });
    group.position.copy(pos);
    group.rotation.y = def.ry;
    scene.add(group);
    const maxHp = def.kind !== 'gegner' ? 999
      : def.name.includes('Leitwolf') ? 95
      : def.name.includes('Skelett') ? 80
      : def.name.includes('Bandit') || def.name.includes('Räuber') ? 70
      : def.name.includes('Spinne') ? 60
      : def.name.includes('Wildschwein') || def.name.includes('Keiler') ? 65
      : def.name.includes('Wolf') ? 55 : 30;
    npcs.push({
      def, group, fig, creature, pos, home: pos.clone(), target: pos.clone(),
      yaw: def.ry, hp: maxHp, maxHp, alive: true, respawnT: 0,
      waitT: Math.random() * 3, attackCd: 0, speedNow: 0, hpBar,
    });
    if (def.name.includes('Fahrender Händler')) {
      const rt = npcs[npcs.length - 1];
      rt.cart = makeCart();
      rt.horse = makeHorse(0x6b4a2f, false);
      rt.routeIdx = 0; rt.routeDir = 1; rt.routeWait = 0;
      scene.add(rt.cart.group); scene.add(rt.horse.group);
      log.info('Fahrender Händler Korbin fährt seine Route Stadt ↔ Wald ↔ Hafen');
    }
  }
}

function spawnPortals(m: GameMap, terr: Terrain): void {
  for (const def of m.portals) {
    const group = new THREE.Group();
    const y = terr.heightAt(def.x, def.z);
    group.position.set(def.x, y, def.z);
    group.rotation.y = def.ry;
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x3a2a5e, emissive: 0x8a5cff, emissiveIntensity: 1.5, roughness: 0.4,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.13, 10, 28), ringMat);
    ring.position.y = 1.7;
    group.add(ring);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.28, 28),
      new THREE.MeshBasicMaterial({ color: 0x6a4fd0, transparent: true, opacity: 0.4, side: THREE.DoubleSide }),
    );
    disc.position.y = 1.7;
    group.add(disc);
    const label = makeNameSprite(`🌀 ${def.label}`, '#cdb8ff');
    label.scale.set(2.1, 0.525, 1);
    label.position.y = 3.55;
    group.add(label);
    scene.add(group);
    portalVisuals.push({ def, group, ring });
  }
}

function clearWorld(): void {
  for (const n of npcs) {
    scene.remove(n.group); disposeFigure(n.group); n.hpBar.dispose();
    if (n.cart) { scene.remove(n.cart.group); disposeFigure(n.cart.group); }
    if (n.horse) { scene.remove(n.horse.group); disposeFigure(n.horse.group); }
  }
  lichtQuellen = [];
  npcs = [];
  for (const p of portalVisuals) { scene.remove(p.group); disposeFigure(p.group); }
  portalVisuals = [];
  for (const l of mapLights) scene.remove(l);
  mapLights = [];
  leben.stoppen();
  chunks.dispose();
  if (terrain?.mesh) scene.remove(terrain.mesh);
  terrain?.dispose();
  terrain = null;
}

// ---------- Map laden / wechseln ----------
async function loadMap(id: string, arrivalPortalId?: string): Promise<void> {
  const text = MAP_TEXTS[id];
  if (!text) throw new Error(`Map unbekannt: ${id}`);
  hud.showLoading(`Map „${id}“ wird geladen …`, 0.05);
  clearWorld();
  const freed = loader.disposeAll();
  if (freed.textures > 0) {
    log.info(`Ausgeladen: ${freed.textures} Texturen, ${freed.materials} Materialien freigegeben`);
  }
  const parsed: unknown = JSON.parse(text);
  const check = validateMap(parsed);
  if (!check.ok) throw new Error(`Map ${id} ungültig: ${check.errors.join('; ')}`);
  map = check.map;
  terrain = new Terrain(map);
  collision = new CollisionWorld(map);

  const sets = new Set<string>([map.terrain.texture,
    ...textureSetsForTypes(map.objects.map((o) => o.type)),
    // Wege + Flora-Streuung + Baumkronen (moss) immer mitladen
    'cobble', 'dirt', 'sand', 'moss', 'stone', 'grass']);
  await loader.loadSets([...sets], (done, total, label) => {
    hud.showLoading(`${label} (${done}/${total})`, 0.1 + 0.7 * (total ? done / total : 1));
  });
  hud.showLoading('Welt wird gebaut …', 0.88);
  // Kurz Luft holen, damit der Ladebalken sichtbar aktualisiert
  await new Promise((r) => setTimeout(r, 10));

  const terrMesh = terrain.buildMesh(loader.terrainMaterial(map, terrain));
  scene.add(terrMesh);
  chunks.build(map, terrain);
  spawnNpcs(map, terrain);
  spawnPortals(map, terrain);
  leben.starten(map, terrain);
  // Effekte: Rauch aus Schornsteinen, Glitzer an Portalen/Teleportern,
  // Nachtlichter an Laternen/Fackeln/Teleportern (Pool, Budget!).
  const rauchHoehe: Record<string, number> = {
    lagerfeuer: 1.5, 'lager-zeltplatz': 1.6, schmiede: 5.2, leuchtturm: 4.6,
    haus: 6.4, haus2: 7.2, 'haus-klein': 5.2, 'haus-fachwerk-gross': 8.2,
    'haus-stein': 6.8, 'haus-holzhuette': 5.4, scheune: 7.0, wassermuehle: 6.4,
    kirche: 9.5, lagerhaus: 8.6,
  };
  const rauchObjekte = map.objects.filter((o) => o.type in rauchHoehe)
    .sort((a, b) => (a.type === 'lagerfeuer' || a.type === 'lager-zeltplatz' ? 0 : 1)
      - (b.type === 'lagerfeuer' || b.type === 'lager-zeltplatz' ? 0 : 1));
  effekte.setRauchQuellen(rauchObjekte
    .map((o) => new THREE.Vector3(o.x + 1.2,
      terrain!.heightAt(o.x, o.z) + o.y + rauchHoehe[o.type] * o.s, o.z - 0.8)));
  effekte.setTeleporter([
    ...map.portals.map((pt) => new THREE.Vector3(pt.x, terrain!.heightAt(pt.x, pt.z), pt.z)),
    ...map.objects.filter((o) => o.type === 'teleporter')
      .map((o) => new THREE.Vector3(o.x, terrain!.heightAt(o.x, o.z), o.z)),
  ]);
  lichtQuellen = [
    ...map.objects.filter((o) => ['lampe', 'laterne-strasse', 'fackelstaender'].includes(o.type))
      .map((o) => ({ x: o.x, y: terrain!.heightAt(o.x, o.z) + 3.2, z: o.z, farbe: 0xffb84d })),
    ...map.objects.filter((o) => o.type === 'kai')
      .map((o) => ({ x: o.x + Math.cos(o.ry) * 2.6 * o.s, y: terrain!.heightAt(o.x, o.z) + 4.2 * o.s,
        z: o.z - Math.sin(o.ry) * 2.6 * o.s, farbe: 0xffc98a })),
    ...map.objects.filter((o) => o.type === 'lagerfeuer' || o.type === 'lager-zeltplatz')
      .map((o) => ({ x: o.x, y: terrain!.heightAt(o.x, o.z) + 1.4, z: o.z, farbe: 0xff8c3a })),
    ...map.objects.filter((o) => o.type === 'teleporter')
      .map((o) => ({ x: o.x, y: terrain!.heightAt(o.x, o.z) + 2.4, z: o.z, farbe: 0x9a7bff })),
    ...map.portals.map((pt) => ({ x: pt.x, y: terrain!.heightAt(pt.x, pt.z) + 1.8, z: pt.z, farbe: 0x8a5cff })),
  ];

  // Umgebung je Map: Keller = dunkel mit Laternenlicht, Wetter aus.
  // Draußen steuert das WetterSystem Sonne/Himmel/Nebel (Tag/Nacht).
  const dark = map.id === 'keller';
  wetter.setAktiv(!dark);
  effekte.setAktiv(!dark);
  if (dark) {
    scene.background = new THREE.Color(0x241c16);
    scene.fog = new THREE.Fog(0x241c16, 42, 130);
    hemi.intensity = 0.85;
    sun.intensity = 0.9;
    sun.color.setHex(0xfff1d6);
  }
  if (dark) {
    for (const o of map.objects.filter((x) => x.type === 'lampe').slice(0, 6)) {
      const light = new THREE.PointLight(0xffb84d, 60, 26, 1.8);
      light.position.set(o.x, terrain.heightAt(o.x, o.z) + 3.4, o.z);
      scene.add(light);
      mapLights.push(light);
    }
  }
  camDist = dark ? Math.min(6.5, kameraStandard) : kameraStandard;
  lastTravelAt = performance.now();

  // Spieler platzieren: exakt am Zielportal (2,6 m davor) oder am Spawn
  const arrival = arrivalPortalId ? map.portals.find((p) => p.id === arrivalPortalId) : undefined;
  if (arrival) {
    const fx = Math.sin(arrival.ry), fz = Math.cos(arrival.ry);
    player.pos.set(arrival.x + fx * 3.6, 0, arrival.z + fz * 3.6);
    player.yaw = arrival.ry;
    camYaw = arrival.ry;
  } else {
    player.pos.set(map.spawn.x, 0, map.spawn.z);
    player.yaw = map.spawn.yaw;
    camYaw = map.spawn.yaw;
  }
  player.pos.y = terrain.groundAt(player.pos.x, player.pos.z);
  player.flyY = player.pos.y;
  player.vy = 0;
  chunks.updateVisibility(player.pos);
  // Himmel sofort richtig zeigen (nicht erst nächsten Frame abwarten)
  wetter.update(0, player.pos);
  hud.setGebiete(GEBIETE, aktuelleRegion());
  hud.setAdminSpots(adminSpotsFuer(map));

  const cs = chunks.stats();
  const rs = loader.stats();
  log.info(`Map „${map.name}“ geladen: ${cs.objects} Objekte, ${chunks.floraCount} Flora-Büschel, ${cs.cells} Zellen, ` +
    `${cs.mergedMeshes} gemergte Meshes, ${rs.textures} Texturen (${rs.vramEstimateMB} MB VRAM-Schätzung)`);
  hud.showLoading('Fertig!', 1);
  hud.hideLoading();
  updateQuestHud();
  updateStatsHud();
}

/** Admin-Teleport-Spots je Map: Grauwacht mit Marktplatz & Co., sonst
 *  Spawn + Portale der jeweiligen Map (nie fremde Koordinaten). */
function adminSpotsFuer(m: GameMap): [string, number, number][] {
  if (m.id === WELT_ID) {
    return [
      ['Marktplatz', 0, 14], ['Kirche', -30, -18], ['Südtor', 0, 48],
      ['Schmiede', 26, 14], ['Keller-Portal', 12, 22],
      ['Brücke Waldweg', 18, 345], ['Eichenwald', 0, 736],
      ['Brücke Salzstraße', -8, -395], ['Salzbucht', -45, -536],
      ['Flussufer Stadt', 185, 60], ['Spawn', m.spawn.x, m.spawn.z],
    ];
  }
  const spots: [string, number, number][] = [['Spawn', m.spawn.x, m.spawn.z]];
  for (const p of m.portals) spots.push([`Portal: ${p.label}`, p.x, p.z]);
  return spots;
}

/**
 * Reise über das Gebiete-Menü (M): ehrlicher Reisepunkt – Ankunft am
 * Portal, das zurück ins Herkunftsgebiet führt, wenn die Ziel-Map so
 * eins hat, sonst am Spawn der Ziel-Map.
 */
async function travelTo(zielId: string): Promise<void> {
  if (traveling || !ready || benchmarkLaeuft) return;
  hud.showGebiete(false);
  hud.showEsc(false);
  hud.hideDialog();
  if (hud.inventoryOpen) hud.toggleInventory(player.items, player.gold);
  const region = GEBIETE_REGISTRY.find((g) => g.id === zielId);
  if (!region) {
    hud.toast(`⚠ Gebiet unbekannt: ${zielId}`);
    log.error(`Reise: Gebiet unbekannt: ${zielId}`);
    return;
  }
  // Region in der einen Welt: Reisepunkt ohne Map-Wechsel
  if (region.art !== 'dungeon') {
    if (map?.id !== WELT_ID) {
      traveling = true;
      try { await loadMap(WELT_ID); } finally { traveling = false; }
    }
    teleport(region.x ?? 0, region.z ?? 0);
    player.yaw = region.yaw ?? Math.PI;
    camYaw = player.yaw;
    started = true;
    paused = false;
    hud.showMenu(false);
    hud.setGebiete(GEBIETE, zielId);
    hud.toast(`📍 ${region.name} – Reisepunkt in derselben Welt`);
    log.info(`Reise: Reisepunkt ${region.name} (${region.x}, ${region.z}), keine Map gewechselt`);
    sound.portal();
    charakterSpeichernBald();
    mausFangen();
    return;
  }
  // Dungeon (Keller): echte Instanz-Map
  if (map?.id === zielId) {
    hud.toast(`📍 Du bist schon im ${region.name}.`);
    if (started) paused = false;
    return;
  }
  traveling = true;
  try {
    log.info(`Reise: ${map?.id ?? '-'} → ${zielId} (Dungeon)`);
    transport.send({ type: 'portal', payload: { from: map?.id, to: zielId } });
    sound.portal();
    await loadMap(zielId, 'eingang');
    started = true;
    paused = false;
    hud.showMenu(false);
    hud.toast(`📍 ${map?.name}`);
    charakterSpeichernBald();
    mausFangen();
  } catch (err) {
    showFatal(err);
  } finally {
    traveling = false;
  }
}

/** Karten-Klick auf Dorf/Ruinen/Friedhof: Reisepunkt in derselben Welt. */
async function kartenReise(label: string, x: number, z: number): Promise<void> {
  if (traveling || !ready || benchmarkLaeuft) return;
  hud.showGebiete(false);
  hud.showEsc(false);
  if (map?.id !== WELT_ID) {
    traveling = true;
    try { await loadMap(WELT_ID); } catch (err) { showFatal(err); return; }
    finally { traveling = false; }
  }
  teleport(x, z);
  started = true;
  paused = false;
  hud.showMenu(false);
  hud.setGebiete(GEBIETE, aktuelleRegion());
  hud.toast(`📍 ${label} – Reisepunkt in derselben Welt`);
  log.info(`Kartenreise: ${label} (${x}, ${z})`);
  sound.portal();
  charakterSpeichernBald();
  mausFangen();
}

async function travelThrough(portal: MapPortal): Promise<void> {
  if (traveling) return;
  // Schnellreise innerhalb derselben Map (kein Laden, kein Ausladen)
  if (portal.toPoint && portal.toMap === map?.id) {
    teleport(portal.toPoint.x, portal.toPoint.z);
    player.yaw = portal.toPoint.yaw;
    camYaw = portal.toPoint.yaw;
    lastTravelAt = performance.now();
    sound.portal();
    hud.toast(`🌀 ${portal.label}`);
    hud.setGebiete(GEBIETE, aktuelleRegion());
    log.info(`Schnellreise: ${portal.label} -> (${portal.toPoint.x}, ${portal.toPoint.z})`);
    charakterSpeichernBald();
    return;
  }
  traveling = true;
  try {
    log.info(`Portal: ${portal.label} → ${portal.toMap}/${portal.toPortal ?? ''}`);
    transport.send({ type: 'portal', payload: { from: map?.id, to: portal.toMap } });
    sound.portal();
    await loadMap(portal.toMap, portal.toPortal);
    hud.toast(`📍 ${map?.name}`);
    charakterSpeichernBald();
  } catch (err) {
    showFatal(err);
  } finally {
    traveling = false;
  }
}

// ---------- HUD-Helfer ----------
function updateStatsHud(): void {
  hud.setStats(player.hp, player.maxHp, player.xp, xpNext(), player.level, player.gold);
}
function updateQuestHud(): void {
  if (quest.state === 'sprich') hud.setQuest('Quest: Ratten im Keller', 'Sprich mit Bürgermeisterin Elna auf dem Marktplatz.');
  else if (quest.state === 'ratten') hud.setQuest('Quest: Ratten im Keller', `Besiege 3 Ratten im Keller der Taverne. (${quest.kills}/3)`);
  else if (quest.state === 'abgabe') hud.setQuest('Quest: Ratten im Keller', 'Kehre zu Bürgermeisterin Elna zurück.');
  else hud.setQuest('', '');
  const schritte = [
    { titel: 'Mit Elna sprechen', text: 'Bürgermeisterin Elna steht auf dem Marktplatz von Grauwacht.', fertig: quest.state !== 'sprich' },
    { titel: 'Ratten im Keller besiegen', text: `Besiege 3 Ratten im Keller der Taverne (Eingang südöstlich vom Marktplatz). Fortschritt: ${quest.kills}/3`, fertig: quest.state === 'abgabe' || quest.state === 'fertig' },
    { titel: 'Belohnung abholen', text: 'Kehre zu Bürgermeisterin Elna zurück: 50 Gold, 60 XP und ein Heiltrank.', fertig: quest.state === 'fertig' },
  ];
  let aktivGesetzt = false;
  hud.setQuestlog(schritte.map((s) => {
    if (s.fertig) return { titel: s.titel, text: s.text, status: 'erledigt' as const };
    if (!aktivGesetzt) { aktivGesetzt = true; return { titel: s.titel, text: s.text, status: 'aktiv' as const }; }
    return { titel: s.titel, text: s.text, status: 'offen' as const };
  }));
}

function gainXp(amount: number): void {
  player.xp += amount;
  while (player.xp >= xpNext()) {
    player.xp -= xpNext();
    player.level++;
    player.maxHp += 12;
    player.hp = player.maxHp;
    hud.toast(`⭐ Stufe ${player.level} erreicht! HP aufgefüllt.`);
    sound.quest();
    log.info(`Stufenaufstieg: Stufe ${player.level}`);
    charakterSpeichernBald();
  }
  updateStatsHud();
}

// ---------- Interaktion / Dialoge ----------
function nearestNpc(maxDist: number): RuntimeNpc | null {
  let best: RuntimeNpc | null = null, bestD = maxDist;
  for (const n of npcs) {
    if (!n.alive) continue;
    const d = n.pos.distanceTo(player.pos);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function talkTo(n: RuntimeNpc): void {
  const name = n.def.name;
  n.yaw = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
  if (n.def.kind === 'tier') {
    hud.toast(name.includes('Huhn') ? '🐔 Gack gack.'
      : name.includes('Ziege') ? '🐐 Mecker!'
      : name.includes('Wildschwein') || name.includes('Keiler') ? '🐗 Grunz!'
      : name.includes('Möwe') ? '🕊 Kreisch!'
      : name.includes('Katze') ? '🐱 Miau.'
      : name.includes('Hund') ? '🐶 Wuff!'
      : name.includes('Reh') || name.includes('Hirsch') ? '🦌 Das Tier äugt scheu zu dir.'
      : '🐑 Mäh.');
    return;
  }
  if (n.def.kind === 'gegner') return;
  let text = '';
  if (n.def.kind === 'questgeber') {
    if (quest.state === 'sprich') {
      quest.state = 'ratten';
      text = 'Gut, dass Ihr da seid! In Wirtin Marlas Keller wimmelt es von Ratten, ' +
        'sie fressen ihre Vorräte. Besiegt 3 von ihnen – der Eingang ist bei der Taverne, ' +
        'südöstlich vom Marktplatz. Es gibt 50 Gold Belohnung!';
      hud.toast('📜 Neue Quest: Besiege 3 Ratten im Keller');
      sound.quest();
      transport.send({ type: 'quest-accept', payload: { quest: 'ratten' } });
    } else if (quest.state === 'ratten') {
      text = `Die Ratten sind noch im Keller (${quest.kills}/3 erledigt). ` +
        'Der Eingang ist bei der Taverne, südöstlich vom Marktplatz. Ihr schafft das!';
    } else if (quest.state === 'abgabe') {
      quest.state = 'fertig';
      player.gold += 50;
      gainXp(60);
      potion().count += 1;
      text = 'Ihr habt es geschafft! Marla kann wieder ruhig schlafen. ' +
        'Hier sind 50 Gold und ein Heiltrank. Grauwacht dankt Euch!';
      hud.toast('✅ Quest abgeschlossen: +50 Gold, +60 XP, +1 Heiltrank');
      sound.quest();
      transport.send({ type: 'quest-complete', payload: { quest: 'ratten' } });
      charakterSpeichernBald();
      updateStatsHud();
    } else {
      text = 'Grauwacht ist Euch dankbar. Genießt den Markttag!';
    }
    updateQuestHud();
  } else if (name.includes('Fahrender Händler')) {
    if (player.gold >= 12) {
      player.gold -= 12;
      potion().count += 1;
      text = 'Korbin hält den Karren an: „Heiltrank für 12 Gold, Reisender – günstiger als in der Stadt! ' +
        'Ich fahre Salzbucht, Grauwacht und Eichenwald ab. Halt mich einfach an, wenn du was brauchst.“';
      hud.toast('🧪 Heiltrank gekauft (−12 Gold)');
      sound.klick(); updateStatsHud();
    } else {
      text = 'Korbin lacht: „12 Gold für einen Heiltrank, Freund. Ohne Gold keine Ware – ' +
        'aber die Bürgermeisterin zahlt gut für Hilfe.“';
    }
  } else if (name.includes('Händler')) {
    if (player.gold >= 15) {
      player.gold -= 15;
      potion().count += 1;
      text = 'Ein Heiltrank für 15 Gold – gute Wahl! Taste Q, wenn es eng wird. Kommt gern wieder.';
      hud.toast('🧪 Heiltrank gekauft (−15 Gold)');
      sound.klick();
      updateStatsHud();
    } else {
      text = 'Heiltränke kosten 15 Gold, Freund. Ihr habt nicht genug dabei – ' +
        'die Bürgermeisterin sucht übrigens Hilfe, das bringt Gold.';
    }
  } else if (name.includes('Wirtin')) {
    text = 'Mein Keller ist gleich hier neben der Taverne – aber Vorsicht, ' +
      'da unten sind Ratten groß wie Katzen! Das Portal führt direkt hinunter.';
  } else if (name.includes('Schmied')) {
    text = 'Euer Schwert sieht gut aus. Linksklick und die Ratten haben nichts zu lachen, ha!';
  } else if (n.def.kind === 'wache') {
    text = 'Alles ruhig in Grauwacht. Draußen vor den Mauern streifen Wölfe umher – seid wachsam.';
  } else {
    text = 'Ein schöner Tag in Grauwacht, nicht wahr?';
  }
  hud.showDialog(name, text);
  mausFreigeben();
  log.info(`Dialog: ${name}`);
}

function interact(): void {
  if (hud.dialogOpen) { hud.hideDialog(); return; }
  const npc = nearestNpc(3.4);
  // Kurz nach Ankunft kein Portal (nicht versehentlich sofort zurück)
  const portal = map && collision && performance.now() - lastTravelAt > 1200
    ? collision.portalNear(player.pos, map.portals, 3.4) : null;
  const npcDist = npc ? npc.pos.distanceTo(player.pos) : Infinity;
  const portalDist = portal ? Math.hypot(player.pos.x - portal.x, player.pos.z - portal.z) : Infinity;
  // Was näher ist, gewinnt (Portal neben NPC bleibt benutzbar)
  if (portal && portalDist <= npcDist) { void travelThrough(portal); return; }
  if (npc && npc.def.kind !== 'gegner') { talkTo(npc); return; }
  if (portal) void travelThrough(portal);
}

// ---------- Kampf ----------
function attack(): void {
  if (player.swingCooldown > 0 || hud.dialogOpen) return;
  player.swingCooldown = 0.45;
  player.swingT = 0;
  sound.schwert();
  let getroffen = false;
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  for (const n of npcs) {
    if (!n.alive || n.def.kind !== 'gegner') continue;
    const dx = n.pos.x - player.pos.x, dz = n.pos.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 3.0) continue;
    const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
    if (dot < 0.25 && d > 1.4) continue;
    const dmg = Math.round(14 + Math.random() * 8 + player.level * 2);
    getroffen = true;
    n.hp -= dmg;
    // Kleine Schadenszahl über dem Gegner (Einstellung Spiel-Tab).
    const proj = n.pos.clone().add(new THREE.Vector3(0, 2.1, 0)).project(camera);
    if (proj.z < 1) {
      hud.schadenszahl(`−${dmg}`,
        (proj.x * 0.5 + 0.5) * window.innerWidth,
        (-proj.y * 0.5 + 0.5) * window.innerHeight);
    }
    n.hpBar.set(Math.max(0, n.hp / n.maxHp));
    // Rückstoß
    if (d > 0.01) { n.pos.x += (dx / d) * 0.55; n.pos.z += (dz / d) * 0.55; }
    transport.send({ type: 'attack', payload: { target: n.def.id, dmg } });
    log.info(`Treffer: ${n.def.name} −${dmg} HP (${Math.max(0, n.hp)}/${n.maxHp})`);
    if (n.hp <= 0) killNpc(n);
  }
  if (getroffen) sound.treffer();
}

function killNpc(n: RuntimeNpc): void {
  n.alive = false;
  n.respawnT = 25;
  n.group.visible = false;
  const isRat = n.def.name.toLowerCase().includes('ratte');
  const xp = isRat ? 25 : n.def.name.includes('Leitwolf') || n.def.name.includes('Skelett') ? 90
    : n.def.name.includes('Bandit') || n.def.name.includes('Spinne') ? 70 : 45;
  const gold = isRat ? 4 + Math.floor(Math.random() * 6)
    : n.def.name.includes('Bandit') || n.def.name.includes('Räuber') ? 22 + Math.floor(Math.random() * 18)
    : 10 + Math.floor(Math.random() * 9);
  player.gold += gold;
  gainXp(xp);
  hud.toast(`⚔ ${n.def.name} besiegt: +${xp} XP, +${gold} Gold`);
  log.info(`${n.def.name} besiegt (+${xp} XP, +${gold} Gold), Respawn in 25 s`);
  if (isRat && quest.state === 'ratten') {
    quest.kills++;
    if (quest.kills >= quest.needed) {
      quest.state = 'abgabe';
      hud.toast('📜 Quest: Kehre zu Bürgermeisterin Elna zurück');
    } else {
      hud.toast(`📜 Ratten: ${quest.kills}/${quest.needed}`);
    }
    updateQuestHud();
  }
  updateStatsHud();
}

function hurtPlayer(dmg: number, from: string): void {
  player.hp -= dmg;
  sound.schaden();
  updateStatsHud();
  log.warn(`${from} trifft dich: −${dmg} HP (${Math.max(0, Math.ceil(player.hp))}/${player.maxHp})`);
  if (player.hp <= 0) {
    player.hp = player.maxHp;
    if (map) teleport(map.spawn.x, map.spawn.z);
    hud.toast('💀 Du wurdest besiegt und wachst am Spawn wieder auf.');
    log.warn('Spieler besiegt → Respawn am Spawn');
    updateStatsHud();
  }
}

function usePotion(): void {
  const p = potion();
  if (p.count <= 0) { hud.toast('🧪 Keine Heiltränke mehr! Händler Tammo verkauft welche.'); return; }
  if (player.hp >= player.maxHp) { hud.toast('HP ist schon voll.'); return; }
  p.count--;
  player.hp = Math.min(player.maxHp, player.hp + 45);
  hud.toast(`🧪 Heiltrank benutzt (+45 HP, noch ${p.count})`);
  sound.klick();
  charakterSpeichernBald();
  updateStatsHud();
}

// ---------- Eingabe + Pointer Lock (F7 = Maus frei/fangen) ----------
const keys = new Set<string>();
let camYaw = Math.PI;
let camPitch = 0.38;
// camDist steht oben bei den Einstellungen (wird dort schon gebraucht).
let dragging = false;
let dragMoved = 0;
let downTime = 0;
let lastMouse = { x: 0, y: 0 };
let mausGefangen = false;

function mausFangen(): void {
  if (!started || paused || hud.dialogOpen || hud.inventoryOpen || hud.gebieteOpen
    || hud.questlogOpen || hud.einstellungenOpen) return;
  if (document.pointerLockElement === renderer.domElement) return;
  try {
    const p = renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
    p?.catch(() => { /* Browser lehnt ab (z. B. zu schnell nach ESC) – Klick fängt erneut */ });
  } catch { /* Pointer Lock nicht verfügbar: Ziehen geht weiter */ }
}
function mausFreigeben(): void {
  if (document.pointerLockElement) document.exitPointerLock();
}
document.addEventListener('pointerlockchange', () => {
  mausGefangen = document.pointerLockElement === renderer.domElement;
  hud.setMouseHint(started && !paused
    ? (mausGefangen ? '🖱 F7 = Maus frei/fangen' : '🖱 Klicken zum Steuern · F7 = Maus frei/fangen')
    : null);
  log.info(`Maus ${mausGefangen ? 'gefangen (Pointer Lock)' : 'frei'}`);
});

window.addEventListener('keydown', (ev) => {
  if (hud.einstellungenOpen && ev.code === 'Escape') {
    ev.preventDefault();
    hud.hideEinstellungen();
    return;
  }
  if ((ev.target as HTMLElement | null)?.closest('input, textarea, select')) return;
  if (benchmarkLaeuft) {
    if (ev.code === 'Escape') benchmarkAbbrechen();
    return; // keine Eingabe ins Spielgeschehen während der Messung
  }
  sound.unlock();
  if (ev.code === 'F1') { ev.preventDefault(); hud.toggleAdmin(adminInfo()); return; }
  if (ev.code === 'F7') {
    ev.preventDefault();
    if (mausGefangen) { mausFreigeben(); hud.toast('🖱 Maus frei – F7 oder Klick fängt sie wieder'); }
    else mausFangen();
    return;
  }
  if (ev.code === 'Space') ev.preventDefault();
  if (ev.repeat) return;
  keys.add(ev.code);
  if (ev.code === 'KeyM') {
    if (hud.gebieteOpen) {
      hud.showGebiete(false);
      if (paused && started) hud.showEsc(true); else mausFangen();
    } else {
      hud.showEsc(false);
      hud.setGebiete(GEBIETE, aktuelleRegion());
      hud.showGebiete(true);
      mausFreigeben();
    }
    return;
  }
  if (!started) return;
  if (ev.code === 'Escape') {
    if (hud.gebieteOpen) {
      hud.showGebiete(false);
      if (paused) hud.showEsc(true); else mausFangen();
    }
    else if (hud.dialogOpen) { hud.hideDialog(); mausFangen(); }
    else if (hud.questlogOpen) { hud.showQuestlog(false); if (paused) hud.showEsc(true); else mausFangen(); }
    else if (hud.inventoryOpen) { hud.toggleInventory(player.items, player.gold); mausFangen(); }
    else { paused = !paused; hud.showEsc(paused); if (paused) mausFreigeben(); else mausFangen(); }
  }
  if (ev.code === 'KeyJ' && !hud.gebieteOpen) {
    hud.toggleQuestlog();
    if (hud.questlogOpen) { hud.showEsc(false); mausFreigeben(); }
    else if (paused) hud.showEsc(true);
    else mausFangen();
    return;
  }
  if (paused || hud.gebieteOpen) return;
  if (ev.code === 'KeyE') interact();
  else if (ev.code === 'KeyQ') usePotion();
  else if (ev.code === 'KeyI') {
    hud.toggleInventory(player.items, player.gold);
    if (hud.inventoryOpen) mausFreigeben(); else mausFangen();
  }
  else if (ev.code === 'KeyL') hud.toggleLog();
  else if (ev.code === 'KeyN') {
    wetter.vorspulen(2);
    hud.toast(`🕐 Zeit vorgespult: ${wetter.uhrzeit()} Uhr${map?.id === 'keller' ? ' (draußen)' : ''}`);
    log.info(`Zeit vorgespult auf ${wetter.uhrzeit()} Uhr`);
  }
  else if (ev.code === 'KeyF') {
    if (hud.adminOpen) toggleFly();
    else hud.toast('Fliegen geht über das Admin-Menü (F1, dann F).');
  }
});
window.addEventListener('keyup', (ev) => keys.delete(ev.code));
window.addEventListener('blur', () => keys.clear());

window.addEventListener('pointerdown', (ev) => {
  sound.unlock();
  if ((ev.target as HTMLElement | null)?.closest('button, a')) sound.klick();
  // Klick irgendwo ins Spielfenster fängt die Maus (HUD liegt über Canvas)
  if (started && !paused && !hud.dialogOpen && !hud.inventoryOpen && !hud.gebieteOpen
    && !(ev.target as HTMLElement | null)?.closest('button, a, input, textarea, select')) {
    mausFangen();
  }
});

renderer.domElement.addEventListener('pointerdown', (ev) => {
  dragging = true; dragMoved = 0; downTime = performance.now();
  lastMouse = { x: ev.clientX, y: ev.clientY };
  // Klick ins Spiel fängt die Maus (außer Menüs/Dialoge sind offen)
  if (started && !paused && !hud.dialogOpen && !hud.inventoryOpen && !hud.gebieteOpen) {
    mausFangen();
  }
});
window.addEventListener('pointermove', (ev) => {
  const yRichtung = mausYInvertiert ? -1 : 1;
  if (mausGefangen) {
    if (started && !paused) {
      camYaw -= ev.movementX * 0.0026 * mausFaktorX;
      camPitch = THREE.MathUtils.clamp(
        camPitch + ev.movementY * 0.0022 * mausFaktorY * yRichtung, -0.08, 1.3);
    }
    return;
  }
  if (!dragging) return;
  const dx = ev.clientX - lastMouse.x, dy = ev.clientY - lastMouse.y;
  lastMouse = { x: ev.clientX, y: ev.clientY };
  dragMoved += Math.abs(dx) + Math.abs(dy);
  if (started && !paused) {
    camYaw -= dx * 0.0052 * mausFaktorX;
    camPitch = THREE.MathUtils.clamp(
      camPitch + dy * 0.0042 * mausFaktorY * yRichtung, -0.08, 1.3);
  }
});
window.addEventListener('pointerup', (ev) => {
  const wasDrag = dragMoved > 7 || performance.now() - downTime > 400;
  dragging = false;
  if (!wasDrag && ev.button === 0 && started && !paused
    && (ev.target === renderer.domElement || mausGefangen)) attack();
});
window.addEventListener('wheel', (ev) => {
  if (!started || hud.einstellungenOpen) return;
  camDist = THREE.MathUtils.clamp(camDist + Math.sign(ev.deltaY) * 1.1, 4, kameraMax);
}, { passive: true });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  // Gewählte PixelRatio bleibt (0 = volle Schärfe des Geräts).
  renderer.setPixelRatio(pixelRatioWert(hud.einstellungen));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function adminInfo(): string {
  const rs = loader.stats();
  return `Map: ${map?.name ?? '-'} (${map?.id ?? '-'})\n` +
    `Pos: ${player.pos.x.toFixed(1)}, ${player.pos.y.toFixed(1)}, ${player.pos.z.toFixed(1)}\n` +
    `Fliegen: ${player.fly ? 'AN' : 'aus'} · Quest: ${quest.state} (${quest.kills}/${quest.needed})\n` +
    `Zeit: ${wetter.uhrzeit()} Uhr${wetter.automatik ? ' (Automatik)' : ''} · Wetter: ${wetter.wetter}${wetter.aktiv ? '' : ' (im Keller aus)'}\n` +
    `Texturen: ${rs.textures} · Geometrien entsorgt: ${rs.geometriesDisposed}`;
}

function untergrundHier(): Untergrund {
  if (!map || map.id === 'keller') return 'stein';
  if (collision?.insideAt(player.pos, 0.4)) return 'holz';
  const r = aktuelleRegion();
  if (r === 'hafen') return 'sand';
  if (r === 'grauwacht') return 'stein';
  return 'gras';
}
// ---------- Logik-Schritt (fester Zeitschritt) ----------
const _move = new THREE.Vector3();
let schrittDistanz = 0;
function logicStep(dt: number): void {
  if (!map || !terrain || !collision) return;
  player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  if (player.swingT >= 0) {
    player.swingT += dt / 0.38;
    if (player.swingT >= 1) player.swingT = -1;
  }

  // Bewegung kamera-relativ
  const fwd = _move.set(Math.sin(camYaw), 0, Math.cos(camYaw));
  // rechts = vorwärts × oben (Kontrolle: Blick -Z → fwd=(0,0,-1), right=+X)
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const wish = new THREE.Vector3();
  if (started) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) wish.add(fwd);
    if (keys.has('KeyS') || keys.has('ArrowDown')) wish.sub(fwd);
    if (keys.has('KeyD') || keys.has('ArrowRight')) wish.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) wish.sub(right);
  }

  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const speed = player.fly ? 15 : sprint ? 8.6 * sprintFaktor : 5.2 * laufFaktor;
  if (wish.lengthSq() > 0) {
    wish.normalize();
    player.pos.addScaledVector(wish, speed * dt);
    const targetYaw = Math.atan2(wish.x, wish.z);
    let diff = targetYaw - player.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.yaw += diff * Math.min(1, dt * 14);
    player.speedNow = speed;
  } else {
    player.speedNow = 0;
  }
  if (!player.fly) collision.resolve(player.pos, 0.45);

  const groundY = terrain.groundAt(player.pos.x, player.pos.z);
  if (player.fly) {
    if (keys.has('Space')) player.flyY += 9 * dt;
    if (keys.has('KeyC')) player.flyY -= 9 * dt;
    player.flyY = Math.max(groundY, player.flyY);
    player.pos.y = player.flyY;
    player.grounded = false;
  } else {
    if (keys.has('Space') && player.grounded) { player.vy = 7.6; player.grounded = false; }
    player.vy -= 21 * dt;
    player.pos.y += player.vy * dt;
    if (player.pos.y <= groundY) {
      player.pos.y = groundY;
      player.vy = 0;
      player.grounded = true;
    }
  }
  // Schritte: alle ~2,2 m (Sprint ~3 m) ein Geräusch, nur am Boden
  if (started && player.grounded && !player.fly && player.speedNow > 0) {
    schrittDistanz += player.speedNow * dt;
    const schrittLaenge = sprint ? 3.0 : 2.2;
    if (schrittDistanz >= schrittLaenge) {
      schrittDistanz = 0;
      sound.schritt(untergrundHier(), sprint);
    }
  } else {
    schrittDistanz = Math.min(schrittDistanz, 1.2);
  }
  playerFig.group.position.copy(player.pos);
  playerFig.group.rotation.y = player.yaw;
  animateFigure(playerFig, dt, player.grounded || player.fly ? player.speedNow : 0, player.swingT);

  // NPCs
  for (const n of npcs) {
    if (!n.alive) {
      n.respawnT -= dt;
      if (n.respawnT <= 0) {
        n.alive = true;
        n.hp = n.maxHp;
        n.pos.copy(n.home);
        n.hpBar.set(1);
        n.group.visible = true;
        log.info(`${n.def.name} ist wieder da (Respawn)`);
      }
      continue;
    }
    n.attackCd = Math.max(0, n.attackCd - dt);
    const distToPlayer = n.pos.distanceTo(player.pos);
    let moveSpeed = 0;
    if (n.def.kind === 'gegner' && distToPlayer < 11 && started) {
      // Aggro: verfolgen und angreifen
      n.yaw = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
      if (distToPlayer > 1.55) {
        moveSpeed = n.def.name.includes('Wolf') ? 4.4 : n.def.name.includes('Spinne') ? 4.0 : n.def.name.includes('Wildschwein') ? 4.2 : 3.4;
        n.pos.x += Math.sin(n.yaw) * moveSpeed * dt;
        n.pos.z += Math.cos(n.yaw) * moveSpeed * dt;
        collision.resolve(n.pos, 0.4);
      } else if (n.attackCd <= 0) {
        n.attackCd = 1.3;
        hurtPlayer(n.def.name.includes('Leitwolf') ? 16 : n.def.name.includes('Wolf') ? 11
          : n.def.name.includes('Skelett') || n.def.name.includes('Bandit') ? 13
          : n.def.name.includes('Spinne') ? 9 : 6, n.def.name);
      }
    } else if (n.def.kind === 'tier' && distToPlayer < 9 && started
      && (n.def.name.includes('Reh') || n.def.name.includes('Hase')
        || n.def.name.includes('Hirsch') || n.def.name.includes('Fuchs')
        || n.def.name.includes('Wildschwein'))) {
      // Scheue Tiere fliehen vom Spieler weg
      n.yaw = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z);
      moveSpeed = n.def.name.includes('Hase') ? 4.6 : 5.4;
      n.pos.x += Math.sin(n.yaw) * moveSpeed * dt;
      n.pos.z += Math.cos(n.yaw) * moveSpeed * dt;
      collision.resolve(n.pos, 0.4);
    } else if (n.cart && n.horse && terrain) {
      // Fahrender Händler: Route abfahren, an Halten + bei Spielernähe pausieren
      const ziel = HAENDLER_ROUTE[n.routeIdx ?? 0];
      const dZiel = Math.hypot(ziel[0] - n.pos.x, ziel[1] - n.pos.z);
      const spielerNah = distToPlayer < 7 && started;
      if ((n.routeWait ?? 0) > 0 || spielerNah) {
        n.routeWait = Math.max(0, (n.routeWait ?? 0) - dt);
        moveSpeed = 0;
        if (spielerNah) n.yaw = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
      } else if (dZiel < 2.2) {
        if (HAENDLER_HALTE.has(n.routeIdx ?? 0)) n.routeWait = 14;
        if ((n.routeIdx ?? 0) >= HAENDLER_ROUTE.length - 1) n.routeDir = -1;
        if ((n.routeIdx ?? 0) <= 0) n.routeDir = 1;
        n.routeIdx = (n.routeIdx ?? 0) + (n.routeDir ?? 1);
      } else {
        n.yaw = Math.atan2(ziel[0] - n.pos.x, ziel[1] - n.pos.z);
        moveSpeed = 2.3;
        n.pos.x += Math.sin(n.yaw) * moveSpeed * dt;
        n.pos.z += Math.cos(n.yaw) * moveSpeed * dt;
      }
    } else if ((n.def.patrol ?? 0) > 0) {
      // Patrouille um den Heimatpunkt
      const dTarget = Math.hypot(n.target.x - n.pos.x, n.target.z - n.pos.z);
      if (dTarget < 0.6) {
        n.waitT -= dt;
        if (n.waitT <= 0) {
          const pr = n.def.patrol ?? 0;
          if (n.def.name.includes('Hafenarbeiter') || n.def.name.includes('Träger')) {
            // Kai entlang: Ware zwischen Schiff und Lagerhaus schleppen
            const richtung = Math.random() < 0.5 ? -1 : 1;
            n.target.set(n.home.x, 0, n.home.z + richtung * pr * (0.55 + Math.random() * 0.45));
          } else if (n.def.name.includes('Salzarbeiter')) {
            // Auf dem Laufsteg der Salzpfanne hin und her (Rechen)
            const richtung = Math.random() < 0.5 ? -1 : 1;
            n.target.set(n.home.x + richtung * pr * (0.5 + Math.random() * 0.5), 0, n.home.z);
          } else if (n.def.name.includes('Matrose')) {
            // Nur auf dem Schiffsdeck (kleiner Radius um den Mast)
            const a = Math.random() * Math.PI * 2;
            n.target.set(n.home.x + Math.sin(a) * Math.min(pr, 2.2), 0,
              n.home.z + Math.cos(a) * Math.min(pr, 5.5));
          } else {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * pr;
            n.target.set(n.home.x + Math.sin(a) * r, 0, n.home.z + Math.cos(a) * r);
          }
          n.waitT = 1.5 + Math.random() * 3.5;
        }
      } else {
        n.yaw = Math.atan2(n.target.x - n.pos.x, n.target.z - n.pos.z);
        moveSpeed = n.def.kind === 'tier' ? 1.1 : 1.7;
        n.pos.x += Math.sin(n.yaw) * moveSpeed * dt;
        n.pos.z += Math.cos(n.yaw) * moveSpeed * dt;
        if (n.def.kind !== 'tier') collision.resolve(n.pos, 0.4);
      }
    }
    n.speedNow = moveSpeed;
    n.pos.y = terrain.groundAt(n.pos.x, n.pos.z);
    n.group.position.copy(n.pos);
    n.group.rotation.y = n.yaw;
    if (n.fig) {
      const arbeitet = moveSpeed === 0 && (n.def.name.includes('Fischer')
        || n.def.name.includes('Salzarbeiter') || n.def.name.includes('Schmied')
        || n.def.name.includes('Hafenarbeiter') || n.def.name.includes('Matrose'));
      animateFigure(n.fig, dt, moveSpeed,
        arbeitet ? (performance.now() / 1400 + n.fig.phase) % 1 : -1);
    }
    if (n.creature) animateCreature(n.creature, dt, moveSpeed);
    if (n.cart && n.horse && terrain) {
      const fx = Math.sin(n.yaw), fz = Math.cos(n.yaw);
      // Pferd vor dem Händler, Karren dahinter (Händler geht neben dem Pferd)
      const hx = n.pos.x + fx * 2.6 - fz * 0.9, hz = n.pos.z + fz * 2.6 + fx * 0.9;
      n.horse.group.position.set(hx, terrain.groundAt(hx, hz), hz);
      n.horse.group.rotation.y = n.yaw;
      animateCreature(n.horse, dt, moveSpeed);
      const cx = n.pos.x - fx * 1.6 - fz * 0.9, cz = n.pos.z - fz * 1.6 + fx * 0.9;
      n.cart.group.position.set(cx, terrain.groundAt(cx, cz), cz);
      n.cart.group.rotation.y = n.yaw;
      animateCart(n.cart, dt, moveSpeed);
      const sichtbar = n.group.visible;
      n.cart.group.visible = sichtbar; n.horse.group.visible = sichtbar;
    }
  }
}

// ---------- Ambient-Leben (v0.9.1, engine/leben.ts) ----------
// Herden, Vogelschwärme/Möwen, Fische, Falter/Libellen, Wimpel im Wind,
// Salzbucht-Meer, schaukelnde Boote, Leuchtturm-Strahl: InstancedMesh-
// Pools mit Distanz-Gating statt Einzelwesen (Draw-Call-Budget).

// ---------- Kamera / Frame ----------
const camTarget = new THREE.Vector3();
function updateCamera(dt: number): void {
  const drinnen = collision?.insideAt(player.pos, 0.4);
  const effDist = drinnen ? Math.min(camDist, 2.6) : camDist;
  camTarget.copy(player.pos).add(new THREE.Vector3(0, 1.7, 0));
  const fx = Math.sin(camYaw) * Math.cos(camPitch);
  const fz = Math.cos(camYaw) * Math.cos(camPitch);
  const desired = new THREE.Vector3(
    camTarget.x - fx * effDist,
    camTarget.y + Math.sin(camPitch) * effDist,
    camTarget.z - fz * effDist,
  );
  const minY = (terrain ? terrain.heightAt(desired.x, desired.z) : 0) + 0.6;
  desired.y = Math.max(desired.y, minY);
  // KEIN Lerp: Das Nachziehen ließ das Bild in Bewegung „schwimmen“
  // (Ronnys Blur-Bug v0.3.0). Kamera sitzt exakt am Sollpunkt.
  void dt;
  camera.position.copy(desired);
  camera.lookAt(camTarget);
  // Sonne/Mond-Licht setzt das WetterSystem (folgt dem Spieler,
  // Schattenkamera bleibt scharf) – siehe frame().
}

let lastPerf = { fps: 0, drawCalls: 0, triangles: 0 };
let fpsEma = 60;
let uiTimer = 0;
let visTimer = 0;

let letzterFrame = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  // FPS-Limit (Einstellungen): Frames überspringen, Zeit läuft weiter.
  if (fpsLimit > 0 && letzterFrame > 0 && now - letzterFrame < 1000 / fpsLimit - 1) return;
  const rohDtMs = letzterFrame > 0 ? now - letzterFrame : 16.7;
  letzterFrame = now;
  const dt = Math.min(0.1, rohDtMs / 1000 || 0.016);
  if (dt > 0) fpsEma = fpsEma * 0.94 + (1 / dt) * 0.06;

  if (started && !paused && !traveling && !hud.gebieteOpen) {
    accumulator += dt;
    const step = 1 / 60;
    let guard = 0;
    while (accumulator >= step && guard < 10) {
      logicStep(step);
      accumulator -= step;
      guard++;
    }
    if (guard >= 10) accumulator = 0;
  } else if (map) {
    // Im Menü: Welt lebt (NPCs patrouillieren), Spieler steht
    logicStepMenu(dt);
  }

  // Portal-Animation
  const t = now / 1000;
  for (const p of portalVisuals) {
    p.ring.rotation.z = t * 0.7;
    const s = 1 + Math.sin(t * 2.4) * 0.045;
    p.ring.scale.setScalar(s);
  }

  visTimer -= dt;
  if (visTimer <= 0) {
    visTimer = 0.3;
    chunks.updateVisibility(player.pos);
    // NPCs/Portale nur in der Nähe rendern (Draw Calls!). Basis 42 m
    // (v0.9.1), skaliert mit der Sichtweite-Einstellung (205 m = 1×).
    const sichtFaktor = sichtweite / 205;
    npcDistanzGating(npcs.map((n) => ({
      group: n.group, pos: n.pos, alive: n.alive, hpSichtbar: n.hp < n.maxHp,
    })), player.pos, {
      sichtWeite: Math.min(80, Math.max(24, 42 * sichtFaktor)),
      schildWeite: Math.min(40, Math.max(16, 24 * sichtFaktor)),
    });
    for (const pv of portalVisuals) {
      pv.group.visible = pv.group.position.distanceTo(player.pos) < 125 * sichtFaktor;
    }
  }
  loader.timeUniform.value = t;

  // Tag/Nacht + Wetter laufen auch im Menü (Vorschau in ESC/Admin),
  // Umgebungssound folgt Wetter und Ort (Keller = kein Regen/Wind).
  wetter.update(dt, player.pos);
  effekte.update(dt, player.pos, !wetter.tag, wetter.wetter);
  const nachtFaktor = map?.id === 'keller' ? 1
    : THREE.MathUtils.clamp((Math.abs(wetter.stunde - 12.5) - 5.2) / 2.2, 0, 1);
  loader.setNightFactor(nachtFaktor);
  leben.update(dt, t, player.pos, nachtFaktor);
  if (visTimer <= 0.01 || nachtFaktor > 0) {
    const nah = lichtQuellen
      .map((q) => ({ q, d: Math.hypot(q.x - player.pos.x, q.z - player.pos.z) }))
      .filter((e) => e.d < 70).sort((a, b) => a.d - b.d).slice(0, nachtLichter.length);
    nachtLichter.forEach((l, i) => {
      const e = nah[i];
      if (e && nachtFaktor > 0.03) {
        l.position.set(e.q.x, e.q.y, e.q.z);
        l.color.setHex(e.q.farbe);
        l.intensity = 42 * nachtFaktor;
      } else l.intensity = 0;
    });
  }
  const musikRegion = regionAusGebiet(aktuelleRegion(), map?.id !== 'keller', wetter.tag);
  effekte.setRegion(musikRegion);
  sound.update(dt, {
    draussen: map?.id !== 'keller',
    regen: wetter.wetter === 'regen',
    tag: wetter.tag,
    region: aktuelleRegion(),
  });

  updateCamera(dt);
  renderer.render(scene, camera);
  lastPerf = {
    fps: Math.round(fpsEma),
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  };
  benchmarkFrame(rohDtMs, lastPerf.drawCalls, lastPerf.triangles);

  uiTimer -= dt;
  if (uiTimer <= 0 && map) {
    uiTimer = 0.15;
    const cs = chunks.stats();
    const rs = loader.stats();
    const perfE = hud.einstellungen;
    if (perfE.perfDetail === 'kompakt') {
      hud.setPerf(`<b>${lastPerf.fps} FPS</b>` +
        (perfE.drawCallsAn ? ` · ${lastPerf.drawCalls} Draw Calls` : ''));
    } else if (perfE.perfDetail === 'voll') {
      hud.setPerf(
        `<b>${lastPerf.fps} FPS</b>` +
        (perfE.drawCallsAn ? ` · ${lastPerf.drawCalls} Draw Calls` : '') + '<br>' +
        `${(lastPerf.triangles / 1000).toFixed(0)}k Dreiecke · Zellen ${cs.activeCells}/${cs.cells}<br>` +
        `Texturen ${rs.textures} (${rs.texturPaket}) · VRAM ≈ ${rs.vramEstimateMB} MB<br>` +
        `Objekte ${cs.objects} → ${cs.mergedMeshes} Meshes`);
    }
    hud.setCoords(player.pos.x, player.pos.y, player.pos.z,
      map.id === 'keller' ? map.name : gebietName(aktuelleRegion()));
    hud.setKompass(THREE.MathUtils.radToDeg(Math.atan2(Math.sin(camYaw), -Math.cos(camYaw))));
    hud.setKartenSpieler(player.pos.x, player.pos.z, camYaw, map.id === 'keller');
    hud.setWetterText(map.id === 'keller'
      ? '🕯 Keller'
      : `${wetter.tag ? '🕐' : '🌙'} ${wetter.uhrzeit()} · ${WETTER_LABEL[wetter.wetter]}`);
    hud.setAdminInfo(adminInfo());
    const dots = [
      ...npcs.filter((n) => n.alive).map((n) => ({
        x: n.pos.x, z: n.pos.z,
        color: n.def.kind === 'gegner' ? '#ff6a5e' : n.def.kind === 'questgeber' ? '#ffd75e'
          : n.def.kind === 'tier' ? '#e8e2d4' : '#7fd67f',
        r: n.def.kind === 'questgeber' ? 3.6 : 2.4,
      })),
      ...map.portals.map((p) => ({ x: p.x, z: p.z, color: '#b48ce0', r: 3.4 })),
    ];
    hud.drawMinimap(map.size, { x: player.pos.x, z: player.pos.z, yaw: player.yaw }, dots,
      [
        ...(map.paths ?? []).map((pa) => ({ points: pa.points, color: 'rgba(216,190,140,0.85)', width: pa.width })),
        ...(map.rivers ?? []).map((ri) => ({ points: ri.points, color: 'rgba(90,170,220,0.95)', width: ri.width })),
      ],
      (map.regions ?? []).map((r) => ({ x: r.x, z: r.z, text: r.name })));

    // Interaktions-Hinweis
    if (started && !paused && !hud.dialogOpen && !hud.gebieteOpen) {
      const npc = nearestNpc(3.4);
      const portal = performance.now() - lastTravelAt > 1200
        ? collision?.portalNear(player.pos, map.portals, 3.4) : null;
      if (npc && npc.def.kind !== 'gegner') hud.setPrompt(`E – Mit ${npc.def.name} sprechen`);
      else if (portal) hud.setPrompt(`E – ${portal.label} betreten`);
      else hud.setPrompt(null);
    } else {
      hud.setPrompt(null);
    }
  }
}
let accumulator = 0;
function logicStepMenu(dt: number): void {
  // Nur NPC-Patrouille + Spieler-Idle, keine Eingabe
  const wasStarted = started;
  started = false;
  logicStep(Math.min(dt, 1 / 30));
  started = wasStarted;
}

// ---------- Fehler sichtbar machen ----------
function showFatal(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  log.error(msg);
  hud.showError(msg);
  hud.hideLoading();
}
window.addEventListener('error', (ev) => showFatal(ev.error ?? ev.message));
window.addEventListener('unhandledrejection', (ev) => showFatal(ev.reason));


// ---------- Benchmark (Hauptmenü, v0.9.1) ----------
// Automatische Kamerafahrt: Teleport zu 8 Messpunkten, je Punkt
// Aufwärmen + Messung mit langsamem Kamera-Schwenk. Greift nicht ins
// Spielgeschehen ein: gestartet=false (keine Gegner-Aggro, keine
// Eingabe), Position/Zeit/Wetter/Kamera werden danach exakt
// wiederhergestellt, Speichern + Cloud-Map-Wechsel sind während des
// Laufs gesperrt (Guards oben). Sound bleibt unverändert (stumm ok,
// keine Einstellung wird angefasst). Abbrechen: Knopf oder ESC,
// Teilergebnis wird trotzdem als Log gezeigt.
const BENCH_AUFWARM_MS = 900;
const BENCH_MESS_MS = 4000;
const BENCH_PUNKTE: BenchmarkPunkt[] = [
  { id: 'spawn', name: 'Stadt-Spawn (Grauwacht)', x: 0, z: 42, yaw: Math.PI, pitch: 0.38, stunde: 10.5,
    beschreibung: 'Startpunkt in der Stadt, Blick zum Marktplatz' },
  { id: 'markt', name: 'Marktplatz', x: 0, z: 14, yaw: Math.PI, pitch: 0.34, stunde: 10.5,
    beschreibung: 'Marktstände, NPCs und Häuser rundum – typische Stadtlast' },
  { id: 'wald', name: 'Eichenwald', x: 0, z: 736, yaw: Math.PI, pitch: 0.36, stunde: 10.5,
    beschreibung: 'Dichter Wald mit viel Flora' },
  { id: 'bruecke', name: 'Fluss / Brücke (Salzach)', x: 18, z: 345, yaw: Math.PI * 0.75, pitch: 0.4, stunde: 10.5,
    beschreibung: 'Auf der Brücke über die Salzach, Blick flussabwärts' },
  { id: 'hafen', name: 'Salzbucht / Hafen', x: -45, z: -536, yaw: Math.PI * 1.5, pitch: 0.36, stunde: 10.5,
    beschreibung: 'Hafen mit Stegen, Booten und Markt' },
  { id: 'ruinen', name: 'Alte Ruinen', x: 300, z: -142, yaw: Math.PI, pitch: 0.38, stunde: 10.5,
    beschreibung: 'Ruinentempel im Osten' },
  { id: 'nacht', name: 'Nacht in Grauwacht', x: 0, z: 14, yaw: Math.PI, pitch: 0.34, stunde: 23,
    beschreibung: 'Marktplatz um 23:00 Uhr, Laternen und Nachtlichter an' },
  { id: 'drinnen', name: 'Drinnen (Haus)', x: 15, z: 29, yaw: Math.PI, pitch: 0.3, stunde: 10.5, drinnen: true,
    kandidaten: [[15, 29], [-24, 17], [-26, 3], [26, 4], [-13, -24], [25, -13]],
    beschreibung: 'Innenraum eines Hauses in Grauwacht (enge Kamera)' },
];

// Sampler: frame() meldet jeden Frame hierher, solange gemessen wird.
let benchSampler: {
  phase: 'aufwaermen' | 'messen';
  frameMs: number[]; drawCalls: number[]; dreiecke: number[];
} | null = null;

function benchmarkFrame(rohDtMs: number, drawCalls: number, dreiecke: number): void {
  if (!benchSampler || benchSampler.phase !== 'messen') return;
  // Rohes Frame-Intervall (nicht gekappt), damit Ruckler ehrlich zählen.
  // Nur absurde Werte verwerfen (Tab lange versteckt): echte Ruckler
  // und langsame Geräte müssen ehrlich in der Messung landen.
  if (rohDtMs <= 0 || rohDtMs > 15000) return;
  benchSampler.frameMs.push(rohDtMs);
  benchSampler.drawCalls.push(drawCalls);
  benchSampler.dreiecke.push(dreiecke);
}

function benchmarkAbbrechen(): void {
  if (benchmarkLaeuft) benchmarkAbbruch = true;
}

const benchWarten = (ms: number): Promise<void> =>
  new Promise((resolve) => window.setTimeout(resolve, ms));

/** Warten mit Fortschrittsanzeige + Kamera-Schwenk + Abbruch-Prüfung. */
async function benchmarkPhase(
  punktIndex: number, punkt: BenchmarkPunkt, phaseText: string,
  dauerMs: number, schwenkVon: number, schwenkBis: number,
): Promise<boolean> {
  const start = performance.now();
  let letzteAnzeige = 0;
  while (performance.now() - start < dauerMs) {
    if (benchmarkAbbruch) return false;
    const anteil = Math.min(1, (performance.now() - start) / dauerMs);
    camYaw = schwenkVon + (schwenkBis - schwenkVon) * anteil;
    player.yaw = camYaw;
    if (performance.now() - letzteAnzeige > 120) {
      letzteAnzeige = performance.now();
      const gesamtAnteil = ((punktIndex - 1) + anteil * (dauerMs / (BENCH_AUFWARM_MS + BENCH_MESS_MS))
        + (phaseText.startsWith('Messen') ? BENCH_AUFWARM_MS / (BENCH_AUFWARM_MS + BENCH_MESS_MS) : 0))
        / BENCH_PUNKTE.length;
      hud.showBenchmarkProgress(punktIndex, BENCH_PUNKTE.length, punkt.name,
        `${phaseText} – Kamera schwenkt automatisch, nichts drücken nötig.`,
        gesamtAnteil, lastPerf.fps);
    }
    await benchWarten(30);
  }
  return !benchmarkAbbruch;
}

async function benchmarkStarten(): Promise<void> {
  if (benchmarkLaeuft || traveling) return;
  if (!ready || !map) {
    hud.toast('📊 Benchmark geht erst, wenn die Welt geladen ist.');
    return;
  }
  benchmarkLaeuft = true;
  benchmarkAbbruch = false;
  // Ausstehendes Speichern verwerfen, damit es nicht mitten im Lauf
  // mit einer Messposition feuert (wird nicht neu ausgelöst).
  if (speichernTimer !== null) { window.clearTimeout(speichernTimer); speichernTimer = null; }

  // Ausgangszustand exakt merken (wird im finally wiederhergestellt).
  const vorher = {
    mapId: map.id,
    pos: player.pos.clone(), yaw: player.yaw, vy: player.vy,
    grounded: player.grounded, fly: player.fly, flyY: player.flyY,
    camYaw, camPitch, camDist, started, paused,
    stunde: wetter.stunde, automatik: wetter.automatik, wetterArt: wetter.wetter,
  };
  const laufStart = performance.now();
  const ergebnisse: ReturnType<typeof benchmarkAuswerten>[] = [];
  let fehler: string | null = null;
  try {
    started = false;
    paused = false;
    keys.clear();
    mausFreigeben();
    hud.showMenu(false);
    hud.showEsc(false);
    hud.showGebiete(false);
    hud.hideDialog();
    log.info(`Benchmark gestartet (${BENCH_PUNKTE.length} Messpunkte, ca. ${
      Math.round(BENCH_PUNKTE.length * (BENCH_AUFWARM_MS + BENCH_MESS_MS) / 1000)} s)`);
    // Messpunkte liegen in der einen Welt; aus dem Keller erst dorthin.
    if (map.id !== WELT_ID) {
      hud.showBenchmarkProgress(0, BENCH_PUNKTE.length, 'Welt wird geladen …',
        'Benchmark startet in der Oberwelt.', 0, lastPerf.fps);
      traveling = true;
      try { await loadMap(WELT_ID); } finally { traveling = false; }
    }
    // Feste Bedingungen für alle Punkte: klares Wetter, Zeit je Punkt.
    wetter.automatik = false;
    wetter.setWeather('klar');
    hud.setWetterState(wetter.automatik, wetter.wetter);

    for (let i = 0; i < BENCH_PUNKTE.length; i++) {
      if (benchmarkAbbruch) break;
      const punkt = BENCH_PUNKTE[i];
      benchmarkPunktName = punkt.name;
      wetter.setTime(punkt.stunde);
      // Drinnen-Punkt: Kandidaten durchprobieren, bis insideAt trifft.
      let gebaeude: string | null = null;
      if (punkt.drinnen && punkt.kandidaten) {
        for (const [kx, kz] of punkt.kandidaten) {
          teleport(kx, kz);
          const drin = collision?.insideAt(player.pos, 0.2);
          if (drin) { gebaeude = drin.name; break; }
        }
        if (!gebaeude) {
          log.warn(`Benchmark: kein Innenraum gefunden, messe an ${punkt.x}, ${punkt.z}`);
          teleport(punkt.x, punkt.z);
        }
      } else {
        teleport(punkt.x, punkt.z);
      }
      player.vy = 0;
      player.fly = false;
      camPitch = punkt.pitch;
      camDist = kameraStandard;
      chunks.updateVisibility(player.pos);
      // Aufwärmen: Chunks einblenden, Texturen/Schatten bereit, Schwenk beginnt.
      benchSampler = { phase: 'aufwaermen', frameMs: [], drawCalls: [], dreiecke: [] };
      const warmOk = await benchmarkPhase(i + 1, punkt, 'Aufwärmen (Welt lädt ein)',
        BENCH_AUFWARM_MS, punkt.yaw - 0.8, punkt.yaw - 0.35);
      if (!warmOk) break;
      // Messen: Sampler scharf stellen, Schwenk weiter über den Punkt.
      benchSampler = { phase: 'messen', frameMs: [], drawCalls: [], dreiecke: [] };
      const messOk = await benchmarkPhase(i + 1, punkt, 'Messen',
        BENCH_MESS_MS, punkt.yaw - 0.35, punkt.yaw + 0.85);
      const roh = benchSampler;
      benchSampler = null;
      if (!messOk) break;
      if (roh.frameMs.length < 1) {
        // Fast keine Frames: Tab war vermutlich im Hintergrund (rAF pausiert).
        log.warn('Benchmark: kaum Frames gemessen – Tab im Hintergrund? Lauf abgebrochen.');
        benchmarkAbbruch = true;
        break;
      }
      // Drinnen-Nachweis nach der Messung (Kollision kann schieben).
      if (punkt.drinnen) {
        gebaeude = collision?.insideAt(player.pos, 0.2)?.name ?? gebaeude;
      }
      const cs = chunks.stats();
      const rs = loader.stats();
      const rohDaten: BenchmarkRohdaten = {
        punkt,
        x: player.pos.x, y: player.pos.y, z: player.pos.z, gebaeude,
        frameMs: roh.frameMs, drawCalls: roh.drawCalls, dreiecke: roh.dreiecke,
        texturen: rs.textures,
        gpuTexturen: renderer.info.memory.textures,
        geometrien: renderer.info.memory.geometries,
        vramMB: rs.vramEstimateMB,
        aktiveZellen: cs.activeCells, zellenGesamt: cs.cells,
        objekte: cs.objects, gemergteMeshes: cs.mergedMeshes,
      };
      const ergebnis = benchmarkAuswerten(rohDaten);
      ergebnisse.push(ergebnis);
      log.info(`Benchmark ${i + 1}/${BENCH_PUNKTE.length} ${punkt.name}: ` +
        `${ergebnis.fpsAvg.toFixed(1)} FPS Ø, 1 % Low ${ergebnis.fpsLow1.toFixed(1)}, ` +
        `${Math.round(ergebnis.drawCallsAvg)} Draw Calls Ø`);
    }
  } catch (err) {
    fehler = err instanceof Error ? err.message : String(err);
    log.error(`Benchmark-Fehler: ${fehler}`);
  } finally {
    benchSampler = null;
    benchmarkPunktName = null;
    // Zustand exakt wiederherstellen, auch bei Abbruch/Fehler.
    try {
      if (map && map.id !== vorher.mapId) {
        traveling = true;
        try { await loadMap(vorher.mapId); } finally { traveling = false; }
      }
      player.pos.copy(vorher.pos);
      player.yaw = vorher.yaw;
      player.vy = vorher.vy;
      player.grounded = vorher.grounded;
      player.fly = vorher.fly;
      player.flyY = vorher.flyY;
      camYaw = vorher.camYaw;
      camPitch = vorher.camPitch;
      camDist = vorher.camDist;
      wetter.setTime(vorher.stunde);
      wetter.automatik = vorher.automatik;
      wetter.setWeather(vorher.wetterArt);
      hud.setWetterState(wetter.automatik, wetter.wetter);
      started = vorher.started;
      paused = vorher.paused;
      keys.clear();
      chunks.updateVisibility(player.pos);
      hud.setGebiete(GEBIETE, aktuelleRegion());
    } catch (err) {
      log.error(`Benchmark: Wiederherstellen fehlgeschlagen: ${String(err)}`);
    }
    benchmarkLaeuft = false;
  }

  // Bericht bauen + Ergebnis-Screen (auch bei Abbruch: Teilergebnis).
  const ohneLog: Omit<BenchmarkBericht, 'log'> = {
    version: SPIEL_VERSION,
    datum: new Date().toLocaleString('de-DE'),
    abgebrochen: benchmarkAbbruch || fehler !== null,
    punkteGesamt: BENCH_PUNKTE.length,
    ladezeitMs,
    dauerS: (performance.now() - laufStart) / 1000,
    system: benchmarkSysteminfo(renderer.getContext(), renderer.domElement,
      renderer.getPixelRatio()),
    einstellungen: (() => {
      const e = hud.einstellungen;
      return `PixelRatio ${renderer.getPixelRatio().toFixed(2)}` +
        `${e.pixelRatio === 0 ? ' (volle Schärfe)' : ' (manuell)'}, ` +
        `Texturpaket ${e.texturPaket}, Shader-Paket ${e.stilPaket}, ` +
        `Schatten ${e.schattenQualitaet}${e.schattenWeich ? ' weich' : ''} ` +
        `(${sun.shadow.mapSize.x}×${sun.shadow.mapSize.y}, Reichweite ${e.schattenReichweite} m), ` +
        `Sichtweite ${e.sichtweite} m, Flora ${Math.round(e.floraDichte * 100)} %, ` +
        `Partikel ${Math.round(e.partikelDichte * 100)} %, Wasser ${e.wasserQualitaet}, ` +
        `Nebel ${Math.round(e.nebelDichte * 100)} %, FOV ${e.fov}°, ` +
        `FPS-Limit ${e.fpsLimit > 0 ? e.fpsLimit : 'aus'}, Kantenglättung an, ` +
        `Ton ${e.stumm ? 'stumm' : 'an'} (Benchmark ohne eigenen Sound)` +
        (fehler ? ` · FEHLER im Lauf: ${fehler}` : '');
    })(),
    ergebnisse,
  };
  const bericht: BenchmarkBericht = { ...ohneLog, log: benchmarkLogErstellen(ohneLog) };
  benchmarkLetzterBericht = bericht;
  hud.showMenu(!vorher.started);
  // Aus ESC/Einstellungen gestartet: Pause-Menü liegt wieder darunter.
  hud.showEsc(vorher.started && vorher.paused);
  hud.showBenchmarkResult(bericht);
  hud.toast(bericht.abgebrochen
    ? '📊 Benchmark abgebrochen – Teilergebnis mit Log ist da.'
    : '📊 Benchmark fertig – Log kopieren oder als .txt laden.');
  log.info(`Benchmark ${bericht.abgebrochen ? 'abgebrochen' : 'fertig'}: ` +
    `${ergebnisse.length}/${BENCH_PUNKTE.length} Punkte, Log bereit`);
}

// ---------- Test-Hooks (Playwright) ----------
interface AuralisHooks {
  ready: boolean;
  perf: () => { fps: number; drawCalls: number; triangles: number; activeCells: number; textures: number; vramEstimateMB: number };
  teleport: (x: number, z: number) => void;
  mapId: () => string | null;
  questState: () => string;
  playerPos: () => { x: number; y: number; z: number };
  setTime: (stunde: number) => void;
  setWeather: (wetter: WetterArt) => void;
  weatherState: () => ReturnType<WetterSystem['zustand']>;
  soundState: () => ReturnType<SoundSystem['zustand']>;
  travelTo: (mapId: string) => Promise<void>;
  mapIds: () => string[];
  region: () => string;
  mausGefangen: () => boolean;
  fauna: () => { voegel: number; schmetterlinge: number; fische: number; tiere: number; flaggen: number };
  npcCount: () => number;
  szene: () => Record<string, number>;
  haendlerPos: () => { x: number; z: number } | null;
  benchmarkState: () => { laeuft: boolean; punkt: string | null; ergebnisse: number };
  benchmarkLog: () => string | null;
  startBenchmark: () => Promise<void>;
  einstellungen: () => Einstellungen;
  einstellungenOffen: () => boolean;
}
const hooks: AuralisHooks = {
  get ready() { return ready; },
  perf: () => {
    const cs = chunks.stats();
    const rs = loader.stats();
    return { ...lastPerf, activeCells: cs.activeCells, textures: rs.textures, vramEstimateMB: rs.vramEstimateMB };
  },
  teleport: (x, z) => teleport(x, z),
  mapId: () => map?.id ?? null,
  questState: () => quest.state,
  playerPos: () => ({ x: player.pos.x, y: player.pos.y, z: player.pos.z }),
  setTime: (stunde) => { wetter.automatik = false; wetter.setTime(stunde); hud.setWetterState(wetter.automatik, wetter.wetter); },
  setWeather: (art) => wetterSetzen(art),
  weatherState: () => wetter.zustand(),
  soundState: () => sound.zustand(),
  travelTo: (mapId) => travelTo(mapId),
  mapIds: () => Object.keys(MAP_TEXTS),
  region: () => aktuelleRegion(),
  mausGefangen: () => mausGefangen,
  fauna: () => leben.stats(),
  npcCount: () => npcs.length,
  szene: () => {
    // Sichtbare Zeichenobjekte nach Namens-Präfix (Draw-Call-Diagnose)
    const zaehler: Record<string, number> = {};
    scene.traverseVisible((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Points) {
        const key = (o.name || o.type).split('-')[0];
        zaehler[key] = (zaehler[key] ?? 0) + 1;
      }
    });
    return zaehler;
  },
  haendlerPos: () => {
    const h = npcs.find((n) => n.def.name.includes('Fahrender Händler'));
    return h ? { x: h.pos.x, z: h.pos.z } : null;
  },
  benchmarkState: () => ({
    laeuft: benchmarkLaeuft,
    punkt: benchmarkPunktName,
    ergebnisse: benchmarkLetzterBericht?.ergebnisse.length ?? 0,
  }),
  benchmarkLog: () => benchmarkLetzterBericht?.log ?? null,
  startBenchmark: () => benchmarkStarten(),
  einstellungen: () => ({ ...hud.einstellungen }),
  einstellungenOffen: () => hud.einstellungenOpen,
};
(window as unknown as { __auralis: AuralisHooks }).__auralis = hooks;

// ---------- Boot ----------
async function boot(): Promise<void> {
  const cat = catalogStats();
  log.info(`Auralis Neu v0.9.1 startet · Katalog: ${cat.types} Typen · Eine Welt (1792 m): ${GEBIETE.map((g) => g.name).join(', ')}`);
  // Editor-Testmap: ?testmap=1 liest den Entwurf aus localStorage (Editor-Knopf „Im Spiel testen“)
  const bootParams = new URLSearchParams(window.location.search);
  let startMap = WELT_ID;
  if (bootParams.get('testmap') === '1') {
    try {
      const raw = localStorage.getItem('auralis-neu-testmap');
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        const check = validateMap(parsed);
        if (check.ok) {
          MAP_TEXTS[check.map.id] = raw;
          startMap = check.map.id;
          log.info(`Testmap aus Editor geladen: ${check.map.name} (${check.map.id})`);
        } else {
          log.error(`Testmap ungültig, lade die Welt: ${check.errors.join('; ')}`);
        }
      }
    } catch (err) {
      log.error(`Testmap konnte nicht gelesen werden, lade die Welt: ${String(err)}`);
    }
  }
  // Cloud-Welt: Cache zuerst, dann neuere veröffentlichte Maps (mit Zeitlimit,
  // damit ein hängendes Netz den Start nicht blockiert). Testmap bleibt lokal.
  if (bootParams.get('testmap') !== '1') {
    weltCacheLaden();
    if (cloud.konfiguriert) {
      hud.showLoading('Cloud-Welt wird geprüft …', 0.02);
      const neuere = await Promise.race([
        cloud.neuereMaps(bekannteWeltVersionen),
        new Promise<Map<string, GeladeneMap>>((resolve) =>
          window.setTimeout(() => resolve(new Map()), 6000)),
      ]);
      let uebernommen = 0;
      for (const [id, geladen] of neuere) {
        if (!MAP_TEXTS[id]) {
          log.warn(`Cloud: alte Einzel-Map „${id}“ (v0.3.0) wird nicht mehr geladen – die eine Welt gilt. Im Editor neu veröffentlichen.`);
          continue;
        }
        MAP_TEXTS[id] = geladen.json;
        weltCacheSpeichern(id, geladen);
        uebernommen++;
      }
      if (uebernommen) log.info(`Cloud: ${uebernommen} neuere Map(s) übernommen`);
    }
  }
  hud.showLoading('Welt wird geladen …', 0.02);
  await loadMap(startMap);
  ready = true;
  ladezeitMs = performance.now() - BOOT_START;
  if (pendingCharakter) {
    const stand = pendingCharakter;
    pendingCharakter = null;
    await charakterAnwenden(stand);
    profilBereit = true;
    hud.toast(`☁ Charakterstand geladen: Stufe ${stand.level}, ${stand.gold} Gold`);
  }
  updateQuestHud();
  updateStatsHud();
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    started = true;
    hud.showMenu(false);
    log.info('Autostart (Testmodus)');
  }
  log.info('Bereit. Hauptmenü sichtbar – „Spielen“ startet.');
}
boot().catch(showFatal);
requestAnimationFrame(frame);
