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
import { textureSetsForTypes, catalogStats, buildGeometry, CATALOG } from './world/catalog';
import { ResourceLoader } from './world/loader';
import { Terrain } from './world/terrain';
import { ChunkManager } from './world/chunks';
import { PbrModelle, PBR_MODELLE } from './world/pbr-modelle';
import { computeSplatVorab } from './world/ground';
import { floraSpotsVorab } from './world/landscape';
import { CollisionWorld } from './world/collision';
import {
  makeFigure, animateFigure, makeRat, makeWolf, makeSheep, makeChicken,
  makeDeer, makeRabbit, makeBird,
  makeBoar, makeSpider, makeSkeleton, makeBandit, makeHorse, makeCart, makeDog,
  makeKultist, makeGeist, makeElementar, makeBestie,
  animateCart, makeFox, makeCat, makeGoat, type Cart,
  animateCreature, makeNameSprite, HpBar, disposeFigure, npcAussehen,
  makeViewWeapon, type Figure, type Creature, type FigureStyle,
  type FigureAction, type CreatureAction,
} from './entities/figures';
import { Hud, SPIEL_VERSION, type GebietInfo, type Einstellungen } from './ui/hud';
// TOUCH (Strang 5): Handy-Steuerung (nur auf Touch-Geräten sichtbar).
import { TouchSteuerung } from './ui/touch';
import {
  benchmarkAuswerten, benchmarkLogErstellen, benchmarkSysteminfo,
  type BenchmarkBericht, type BenchmarkSegment, type BenchmarkRohdaten,
} from './engine/benchmark';
import { log } from './engine/log';
import { WetterSystem, type WetterArt, type ZeitPreset } from './engine/wetter';
import { SoundSystem, regionAusGebiet, type Untergrund } from './engine/sound';
import { npcDistanzGating } from './engine/sichtbarkeit';
import { EffektSystem } from './engine/effekte';
import { LebenSystem, MEER_Y } from './engine/leben';
import { AktionsSpieler, AKTIONS_DAUER } from './game/aktionen';
import { LocalTransport, type Transport } from './net/transport';
import { cloud, type GeladeneMap } from './net/firebase';
import { charakterSlotsLesen, leereCharakterSlots, type CharakterSlot, type CharakterSlotsStand, type CharakterStand } from './net/welt-paket';
import { loginBox } from './ui/login';
import weltText from './maps/welt.json?raw';
import kellerText from './maps/keller.json?raw';
import eichengruftText from './maps/eichengruft.json?raw';
import spinnenhoehleText from './maps/spinnenhoehle.json?raw';
import mineText from './maps/mine.json?raw';
import tempelText from './maps/tempel.json?raw';
import kanalisationText from './maps/kanalisation.json?raw';
import eishoehleText from './maps/eishoehle.json?raw';
import salzgrotteText from './maps/salzgrotte.json?raw';
import aschenreichText from './maps/aschenreich.json?raw';
import aschenkernText from './maps/aschenkern.json?raw';
import { Inventar, startInventar, itemDef, type WaffenArt } from './game/items';
import {
  KampfSystem, WAFFEN_LABELS, WAFFEN_STUFEN_XP, faehigkeitenFuer,
  schwererFaktor, schwereLadung, staggerDauer, xpFuerTreffer,
  AUSWEICHEN_DISTANZ, AUSWEICHEN_DAUER, SCHWER_AUSDAUER,
  SCHWER_COOLDOWN_FAKTOR, KRIT_CHANCE_BASIS, KRIT_FAKTOR,
  type FaehigkeitDef,
} from './game/kampf';
import { LootSystem, lootFuerGegner, dropName } from './game/loot';
import { QuestSystem } from './game/quests';
import { ALLE_QUESTS, ALLE_LORE, CHARAKTERE, npcErinnerung } from './game/story';
import { LagerSystem, stadtOrt, hausOrt, type LagerOrt, type InventarSchnittstelle } from './game/lager';
import { SammelSystem } from './game/sammeln';
import { BauSystem, BAUTEILE } from './game/bauen';
import { GEBIETE as GEBIETE_REGISTRY, WELT_ID, LEGACY_OFFSETS } from './maps/registry';
import { anpassungLesen, STANDARD_ANPASSUNG, VERZAUBERUNGEN, upgradeKosten, waffenBonus, type CharakterAnpassung, type Verzauberung } from './game/charakter';
import { CharakterPanel } from './ui/charakter';
import { WeltEreignisse, EREIGNISSE, type EreignisDef } from './game/welt-ereignisse';
import {
  GasthausBuffs, GildenStand, GASTHAUS_KARTE, GASTHAEUSER, BEISPIELGILDEN,
  GILDEN_GRUENDUNG, RANG_LABELS, buffsKombinieren, type BuffWirkung,
} from './game/gasthaus-gilde';
import {
  WELTBOSSE, weltbossStatus, BossKampf, RAID, RaidLauf, PVP_ZONE,
  herausfordererFuer, PVP_NIEDERLAGE_EHRE, pvpRangliste, pvpRangTitel,
  GILDEN_KRIEG, kriegWelle, kriegVerbuendete, KriegLauf, EndgameStand,
  type WeltbossDef, type RaidBossDef, type EndgameBelohnung,
} from './game/endgame';
import { patrolZiel, heimatKorrigieren, type HindernisKreis } from './game/npc-ziele';
import { NachtlichtPool, type LichtQuelle } from './engine/nachtlicht';
import { GRAFIK_UNIFORMS } from './engine/grafik-material';
import { KiSystem } from './engine/ki';
import { StimmenSystem, darfSprechen, sprechDauerMs } from './engine/stimme';
import { CutsceneSpieler, CutsceneBuehne, cutsceneAusDialog, kapitelCutscene } from './game/cutscene';
import { naechsterDienst, wegText } from './ui/orte';
import type { BerufId, BerufeStand } from './ui/berufe';

// Alle Maps generisch: Cloud-Cache/Versionen und Charakterstand-MapId
// laufen über diese Tabelle, neue Gebiete brauchen nur einen Eintrag hier
// plus einen Eintrag in GEBIETE unten.
const MAP_TEXTS: Record<string, string> = {
  welt: weltText, keller: kellerText, eichengruft: eichengruftText,
  spinnenhoehle: spinnenhoehleText, mine: mineText, tempel: tempelText,
  kanalisation: kanalisationText, eishoehle: eishoehleText,
  salzgrotte: salzgrotteText, aschenreich: aschenreichText, aschenkern: aschenkernText,
};
const BASIS_ID = 'spieler-basis';
const istDungeon = (id?: string | null): boolean => !!id && id !== WELT_ID;

/** Gebiete-Menü (M): Liste/Beschreibungen aus der Registry
 *  (src/maps/registry.ts, geteilt mit dem Editor), hier nur Icons dazu.
 *  Reisepunkte: Ankunft am Portal oder Spawn der Ziel-Map. */
const GEBIET_ICONS: Record<string, string> = {
  grauwacht: '🏰', wald: '🌲', hafen: '⚓', keller: '🍺', handelsstadt: '🪙',
  fischerdorf: '🎣', bergdorf: '⛏️', holzfaellerdorf: '🪓', eichengruft: '⚰️',
  spinnenhoehle: '🕷️', mine: '💎', tempel: '🏛️', kanalisation: '🐀',
  eishoehle: '❄️', salzgrotte: '🧂', aschenreich: '🌋', aschenkern: '👑',
};
// Aschenkern nur durchs Tor im Aschenreich, nicht direkt bereisbar.
const GEBIETE: GebietInfo[] = GEBIETE_REGISTRY.filter((g) => g.id !== 'aschenkern').map((g) => ({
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
  if (!map || istDungeon(map.id)) return map?.id ?? 'keller';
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
renderer.toneMappingExposure = 1.12; // v1.10.0: staerkere Sonne, weniger Auswaschung
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7d9cb8);
scene.fog = new THREE.Fog(0xa8b6ba, 150, 520);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1600);

// v1.2.0: Fülllicht runter, Sonne rauf – Schattenseiten bleiben
// schattig (erwachsener Kontrast), statt alles gleich hell zu fluten.
const hemi = new THREE.HemisphereLight(0xb9c9d4, 0x4a5238, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d2, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.radius = 2; // kleiner Radius = kein Licht-Leck durch Wände/Dächer
sun.shadow.normalBias = 0.035;
sun.shadow.camera.left = -46; sun.shadow.camera.right = 46;
sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
sun.shadow.camera.near = 5; sun.shadow.camera.far = 190;
sun.shadow.bias = -0.0002;
scene.add(sun); scene.add(sun.target);

// Tag/Nacht + Wetter (nur Darstellung) und Sound (nur Spiel, nie Editor).
const wetter = new WetterSystem(scene, sun, hemi);
const sound = new SoundSystem();
const effekte = new EffektSystem(scene);

const loader = new ResourceLoader(renderer);
const chunks = new ChunkManager(loader);
scene.add(chunks.group);
// PBR-Modelle (v1.7.0 CC0 glTF, v1.7.1 echte Map-Objekte): lazy laden,
// Platzierungen kommen aus der aktuellen Map (Editor), Seed-Fallback
// für Maps von vor v1.7.1 in pbr-modelle.ts.
const pbrModelle = new PbrModelle((x, z) => terrain?.heightAt(x, z) ?? 0);
scene.add(pbrModelle.gruppe);
let pbrGestartet = false;
let pbrWartenSeit = 0;
// Leben x4 (v0.9.1): Herden/Vögel/Fische/Falter/Wimpel/Meer/Boote als
// InstancedMesh-Pools (engine/leben.ts), ersetzt die alte Einzel-Fauna.
const leben = new LebenSystem(scene, (key) => loader.material(key));
const loot = new LootSystem(scene, { onAufsammeln: (d) => {
  if (d.art === 'gold') { const betrag = goldMitBuff(d.betrag); player.gold += betrag; hud.toast(`🪙 +${betrag} Gold`); }
  else itemErhalten(d.id, d.anzahl);
  spielerAktion.trigger('loot', AKTIONS_DAUER.loot, 2);
  effekte.heilGlitzer(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xffd75e, 22);
  sound.klick(); updateStatsHud(); charakterSpeichernBald();
}});
const sammeln = new SammelSystem(scene, {});
const bauen = new BauSystem(scene, {});
bauen.setGrundstueck({ id: BASIS_ID, x: 86, z: 86, breite: 28, tiefe: 28, yaw: 0, hoehe: 0 });
function bauKollisionAktualisieren(): void {
  collision?.setzeZusatzBoxen(bauen.kollisionSegmente());
}
function aktuellerLagerOrt(): LagerOrt | null {
  if (!map || istDungeon(map.id)) return null;
  const haus = collision?.insideAt(player.pos, 0.4);
  if (haus) { lager.registriereHaus(haus.id); return hausOrt(haus.id); }
  if (Math.abs(player.pos.x - 86) < 16 && Math.abs(player.pos.z - 86) < 16) return hausOrt(BASIS_ID);
  const r = aktuelleRegion();
  if (r === 'grauwacht') return stadtOrt('grauwacht');
  if (r === 'hafen') return stadtOrt('salzbucht');
  if (r === 'handelsstadt') return stadtOrt('handelsstadt');
  if (['fischerdorf','bergdorf','holzfaellerdorf'].includes(r)) return stadtOrt('doerfer');
  return null;
}
function lagerAktion(entnehmen: boolean): void {
  const ort = aktuellerLagerOrt();
  if (!ort) { hud.toast('📦 Kein Lager hier – Stadtlager nur in der Stadt, Hauslager nur im Haus/Basis.'); return; }
  const inhalt = lager.inhalt(ort, ort);
  if (!entnehmen) {
    let bewegt = 0;
    for (const m of inventar.materialien()) {
      const r = lager.einlagern(ort, ort, invAdapter, m.def.id, m.anzahl);
      if (r.ok) bewegt += m.anzahl;
    }
    hud.toast(bewegt ? `📦 ${bewegt} Materialien eingelagert (${ort.art === 'stadt' ? 'Stadtlager' : 'Hauslager'} ${ort.id})` : '📦 Keine Materialien zum Einlagern.');
  } else {
    let bewegt = 0;
    for (const st of inhalt.stapel ?? []) {
      const r = lager.entnehmen(ort, ort, invAdapter, st.id, st.anzahl);
      if (r.ok) bewegt += st.anzahl;
    }
    hud.toast(bewegt ? `📦 ${bewegt} Gegenstände entnommen` : '📦 Lager ist leer.');
  }
  const neu = lager.inhalt(ort, ort);
  hud.showDialog(`📦 ${ort.art === 'stadt' ? 'Stadtlager' : 'Hauslager'} – ${ort.id}`,
    ((neu.stapel?.length ?? 0) ? (neu.stapel ?? []).map((st) => `${itemDef(st.id)?.icon ?? ''} ${itemDef(st.id)?.name ?? st.id} ×${st.anzahl}`).join('\n') : 'Leer.')
    + '\n\nG = Materialien einlagern · H = alles entnehmen. Dieses Lager ist strikt getrennt und nur hier erreichbar.');
  hud.tutorialEreignis('lager');
  mausFreigeben(); charakterSpeichernBald();
}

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
// v1.0.0 MMORPG-Kern: Inventar/Waffen/Loot/Quests/Lager/Bauen/Sammeln
let inventar: Inventar = startInventar();
const quests = new QuestSystem(ALLE_QUESTS, ALLE_LORE);
const lager = new LagerSystem();
lager.registriereHaus(BASIS_ID);
const invAdapter: InventarSchnittstelle = {
  anzahl: (id) => inventar.anzahlVon(id),
  entnehmen: (id, n) => inventar.entfernen(id, n) === n,
  hinzufuegen: (id, n) => inventar.hinzufuegen(id, n) === 0,
};
function itemErhalten(id: string, n = 1, still = false): void {
  const rest = inventar.hinzufuegen(id, n);
  const def = itemDef(id);
  if (!still) hud.toast(rest > 0 ? '🎒 Inventar voll!' : `${def?.icon ?? '🎒'} ${def?.name ?? id}${n > 1 ? ` ×${n}` : ''} erhalten`);
  for (const e of quests.onSammeln(id, n - rest)) questEreignis(e);
  if (hud.inventoryOpen) hud.inventarAktualisieren(inventar, player.gold, player.level);
}
function questEreignis(e: { art: string; text: string; belohnung?: { gold: number; xp: number; items: { id: string; anzahl: number }[] } }): void {
  hud.toast(e.text);
  if (e.art !== 'abgeschlossen' && e.belohnung && (e.belohnung.gold || e.belohnung.xp)) {
    player.gold += goldMitBuff(e.belohnung.gold);
    if (e.belohnung.xp) gainXp(e.belohnung.xp);
    charakterSpeichernBald();
  }
  if (e.art === 'abgeschlossen' && e.belohnung) {
    player.gold += goldMitBuff(e.belohnung.gold);
    hud.toast(`🎁 Belohnung: +${e.belohnung.gold} Gold · +${e.belohnung.xp} XP${e.belohnung.items.length ? ' · ' + e.belohnung.items.map((i) => itemDef(i.id)?.name ?? i.id).join(', ') : ''}`);
    for (const it of e.belohnung.items) itemErhalten(it.id, it.anzahl, true);
    gainXp(e.belohnung.xp);
    sound.quest();
    charakterSpeichernBald();
  }
  updateQuestHud(); updateStatsHud();
}

let anpassung: CharakterAnpassung = (() => {
  try { return anpassungLesen(JSON.parse(localStorage.getItem('auralis-neu-anpassung') ?? 'null')); }
  catch { return structuredClone(STANDARD_ANPASSUNG); }
})();
function spielerStyle(): FigureStyle {
  const w = inventar.ausgeruesteteDef('waffe');
  const vz = VERZAUBERUNGEN[anpassung.waffe.verzauberung];
  return {
    skin: anpassung.aussehen.haut, shirt: anpassung.aussehen.kleidung,
    pants: anpassung.aussehen.hose, cloak: anpassung.aussehen.umhang,
    hair: anpassung.aussehen.haar, frisur: anpassung.aussehen.frisur,
    bart: anpassung.aussehen.bart, breite: anpassung.aussehen.breite,
    weapon: true, waffenArt: w?.waffenArt ?? 'schwert',
    griffFarbe: anpassung.waffe.griff, klingenFarbe: anpassung.waffe.klinge,
    verzauberungFarbe: anpassung.waffe.verzauberung === 'keine' ? undefined : vz.farbe,
    ruestung: inventar.ausgeruesteteDef('brust') ? 'platte' : 'leder',
    schild: !!inventar.ausgeruesteteDef('schild'),
  };
}
let playerFig: Figure = makeFigure(spielerStyle());
scene.add(playerFig.group);
// v1.4.0: Ansicht (V), Zielen/Bogen, Aktions-Animationen, Schwimmen.
let erstePerson = (() => { try { return localStorage.getItem('auralis-neu-ansicht') === 'ego'; } catch { return false; } })();
let zielen = false;
let bogenLaedt = false;
let bogenLadung = 0;
// Kampf wie New World (Strang 3, game/kampf.ts): Ausdauer/Blocken/
// Ausweichen/Fähigkeiten 1-2-3/Waffen-Fortschritt. Tasten: Alt =
// Ausweichen (wie bisher), F halten = Blocken, 1/2/3 = Fähigkeiten
// (E Interagieren, Q Trank, R Bauen – darum nicht Q/E/R).
const kampf = new KampfSystem();
let dashT = 0;
let dashDauer = AUSWEICHEN_DAUER;
let dashDistanz = AUSWEICHEN_DISTANZ;
const dashRichtung = new THREE.Vector3(0, 0, -1);
let linkeMaustasteSeit = 0; // performance.now() beim Drücken, 0 = los
let ausdauerHinweisT = 0;   // Toast-Drossel „Ausdauer leer“
let bogenKlangT = 0;
let trefferMarkeT = 0;
let schwimmt = false;
let schwimmPhase = 0;
let schwimmKlangT = 0;
let schwimmSprungSperre = false; // Space muss losgelassen werden (kein Endlos-Hüpfen)
let warInLuft = false;
let fallTempo = 0;
const spielerAktion = new AktionsSpieler();
scene.add(camera); // für Viewmodel (Waffe in Ego-Ansicht)
let viewWeapon: THREE.Group | null = null;
function waffenArtJetzt(): string { return inventar.ausgeruesteteDef('waffe')?.waffenArt ?? 'schwert'; }
function waffenArtTyp(): WaffenArt { return waffenArtJetzt() as WaffenArt; }
function istFernkampf(): boolean { const a = waffenArtJetzt(); return a === 'bogen' || a === 'stab' || a === 'armbrust'; }
function viewWeaponNeu(): void {
  if (viewWeapon) { camera.remove(viewWeapon); disposeFigure(viewWeapon); }
  viewWeapon = makeViewWeapon(spielerStyle());
  const bogen = waffenArtJetzt() === 'bogen' || waffenArtJetzt() === 'armbrust';
  viewWeapon.position.set(bogen ? 0.04 : 0.34, bogen ? -0.1 : -0.34, bogen ? -1.02 : -0.62);
  viewWeapon.scale.setScalar(bogen ? 0.72 : 1);
  viewWeapon.visible = erstePerson;
  camera.add(viewWeapon);
}
viewWeaponNeu();
function spielerFigurNeu(): void {
  const pos = playerFig.group.position.clone(), rot = playerFig.group.rotation.y;
  scene.remove(playerFig.group); disposeFigure(playerFig.group);
  playerFig = makeFigure(spielerStyle());
  playerFig.group.position.copy(pos); playerFig.group.rotation.y = rot;
  scene.add(playerFig.group);
  viewWeaponNeu();
  try { localStorage.setItem('auralis-neu-anpassung', JSON.stringify(anpassung)); } catch { /* Cloud bleibt */ }
}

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
  alive: boolean; respawnT: number; stuckT?: number;
  waitT: number; attackCd: number; speedNow: number; aggroT?: number;
  hpBar: HpBar;
  cart?: Cart; horse?: Creature; routeIdx?: number; routeDir?: number; routeWait?: number;
  aktion?: AktionsSpieler; todT?: number; sprechenT?: number;
  /** Taumeln nach schwerem Treffer/Fähigkeit: keine Bewegung/Angriff. */
  staggerT?: number;
  kiId?: string; ereignisId?: string; kiAktion?: string;
  /** Endgame-Tag (Strang 4): 'weltboss:<id>' | 'raid:<id>' | 'pvp' | 'krieg' | 'krieg-ally' | 'add'. */
  endgameId?: string;
}
let npcs: RuntimeNpc[] = [];
let portalVisuals: { def: MapPortal; group: THREE.Group; ring: THREE.Mesh }[] = [];
let mapLights: THREE.PointLight[] = [];
// Nachtlicht-Pool (v1.6.0, engine/nachtlicht.ts): 8 echte Punktlichter
// mit Hysterese + Ein-/Ausfaden statt Teleport-Aufploppen (alter Block).
const nachtlichtPool = new NachtlichtPool(scene, 8);
let lichtQuellen: LichtQuelle[] = [];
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
let benchmarkSegmentName: string | null = null;
// Kamera-Override während des Benchmark-Flugs (null = normale Kamera).
let benchCam: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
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
let sichtweite = 285;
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
    // v1.2.0: „Standard“ ist jetzt selbst der erwachsene Look
    // (Palette/Licht/Shader-Grading), die Pakete variieren nur noch.
    realistisch: { exposure: 1.12, filter: '', glow: 0.85 },
    kino: { exposure: 1.08, filter: 'saturate(0.9) contrast(1.15)', glow: 1.05 },
    fantasy: { exposure: 1.2, filter: 'saturate(1.32) contrast(1.05)', glow: 1.45 },
    duester: { exposure: 0.95, filter: 'saturate(0.58) brightness(0.9) contrast(1.1)', glow: 0.45 },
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
    sun.shadow.radius = e.schattenWeich ? 3 : 2; // 7 leckte als Sonnenfleck durch Wände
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
  onPlay: () => {
    if (benchmarkLaeuft) return;
    started = true; paused = false; hud.showMenu(false);
    log.info('Spiel gestartet');
    if (!erstellungFertig) { erstellungOeffnen(); return; }
    hud.startTutorial();
    kapitelCutscenePruefen();
    mausFangen();
  },
  onHudAktion: (aktion) => {
    if (aktion === 'inventar') {
      hud.toggleInventar(inventar, player.gold, player.level);
      if (hud.inventoryOpen) mausFreigeben(); else mausFangen();
    } else if (aktion === 'charakter') charakterPanelZeigen(false);
    else if (aktion === 'bauen') {
      if (bauen.istModusAn()) { bauen.modusAus(); hud.toast('🏠 Bau-Modus aus'); }
      else { bauen.modusAn(); hud.tutorialEreignis('bauen'); hud.toast('🏠 Bau-Modus: Bauplatz östlich von Grauwacht (86,86) · Tab Teil · R drehen · Klick bauen'); }
    } else if (aktion === 'heiltrank') usePotion();
  },
  onDienstWeg: (ort) => log.info(`Weg zeigen: ${ort.name}`),
  onFaehigkeit: (index) => faehigkeitAusloesen(index),
  onResume: () => { paused = false; hud.showEsc(false); mausFangen(); },
  onMainMenu: () => { charakterSpeichernBald(); charakterSlotsAnzeigen(); paused = true; hud.showEsc(false); hud.showMenu(true); started = false; mausFreigeben(); },
  onDialogClose: () => { hud.hideDialog(); mausFangen(); },
  onTeleport: (label, x, z) => {
    if (benchmarkLaeuft) return;
    // „Keller-Portal“ ist kein Ort in der Oberwelt, sondern der Eingang
    // in die Keller-Instanz: direkt dorthin reisen statt daneben zu
    // teleportieren (der alte Spot 12/22 führte ins Nichts neben der
    // Taverne, das Portal selbst steht bei 11,5/24,5 und löste nicht aus).
    if (label === 'Keller-Portal') {
      log.info('Admin: Keller-Portal -> direkt in den Keller (travelTo)');
      void travelTo('keller');
      return;
    }
    teleport(x, z); hud.toast(`Teleport: ${label}`); log.info(`Admin-Teleport nach ${label} (${x}, ${z})`);
  },
  onToggleFly: () => toggleFly(),
  onTravel: (mapId) => { void travelTo(mapId); },
  onGebieteClose: () => { if (paused && started) hud.showEsc(true); },
  onZeitPreset: (preset) => zeitPresetSetzen(preset),
  onWetter: (art) => wetterSetzen(art),
  onEinstellungen: (e) => einstellungenAnwenden(e),
  onKartenReise: (label, x, z) => { void kartenReise(label, x, z); },
  onBenchmark: () => { void benchmarkStarten(); },
  onBenchmarkCancel: () => benchmarkAbbrechen(),
  onQuestWaehlen: (questId) => questVerfolgen(questId),
  onCharakterSlotWaehlen: (index) => { void charakterSlotWaehlen(index); },
  onCharakterSlotLoeschen: (index) => { void charakterSlotLoeschen(index); },
});
hud.setGebiete(GEBIETE, null);
hud.setInventarCallbacks({
  onAusruesten: (i) => { const r = inventar.ausruesten(i, player.level); if (!r.ok) hud.toast(`⚠ ${r.grund}`); else { hud.toast('⚔ Ausgerüstet – Modell in der Hand aktualisiert'); spielerFigurNeu(); } hud.inventarAktualisieren(inventar, player.gold, player.level); charakterSpeichernBald(); },
  onAblegen: (slot) => { if (!inventar.ablegen(slot)) hud.toast('🎒 Inventar voll!'); hud.inventarAktualisieren(inventar, player.gold, player.level); },
  onBenutzen: (id) => { const def = inventar.benutzen(id); if (def?.heilung) { player.hp = Math.min(effektivesMaxHp(), player.hp + def.heilung); hud.toast(`🧪 +${def.heilung} HP`); } hud.inventarAktualisieren(inventar, player.gold, player.level); updateStatsHud(); },
});
const charakterPanel = new CharakterPanel(
  (a) => { anpassung = a; spielerFigurNeu(); charakterSpeichernBald(); },
  () => waffeVerbessern(),
  (v) => waffeVerzaubern(v),
);
document.getElementById('ui')!.appendChild(charakterPanel.element);
let beimSchmiedPanel = false;
function charakterPanelZeigen(schmied = false): void {
  beimSchmiedPanel = schmied;
  // Waffe ändern NUR beim Schmied (schmied=true), sonst gesperrt mit
  // Weg-Hinweis; Aussehen nur am Spiegeltisch (Panel-Modus 'charakter').
  charakterPanel.show(anpassung, charakterInfo(schmied, 'charakter'));
  mausFreigeben();
}
function waffeVerbessern(): void {
  const k = upgradeKosten(anpassung.waffe.stufe);
  if (!k || !beimSchmiedPanel) return;
  if (player.gold < k.gold || inventar.anzahlVon(k.material) < k.anzahl) {
    hud.toast(`⚒ Nicht genug: ${k.gold} Gold + ${k.anzahl}× ${itemDef(k.material)?.name ?? k.material} nötig.`); return;
  }
  player.gold -= k.gold; inventar.entfernen(k.material, k.anzahl);
  anpassung.waffe.stufe++; spielerFigurNeu(); sound.quest(); updateStatsHud(); charakterSpeichernBald();
  hud.toast(`⚒ Waffe verbessert auf +${anpassung.waffe.stufe} (+9% Schaden)`);
  berufXpGeben('schmieden', 40);
  charakterPanelZeigen(true);
}
function waffeVerzaubern(v: Verzauberung): void {
  const def = VERZAUBERUNGEN[v];
  if (!beimSchmiedPanel || v === 'keine') return;
  if (player.gold < def.kosten || inventar.anzahlVon(def.material) < def.anzahl) {
    hud.toast(`✨ Nicht genug: ${def.kosten} Gold + ${def.anzahl}× ${itemDef(def.material)?.name ?? def.material} nötig.`); return;
  }
  player.gold -= def.kosten; inventar.entfernen(def.material, def.anzahl);
  anpassung.waffe.verzauberung = v; spielerFigurNeu(); sound.quest(); updateStatsHud(); charakterSpeichernBald();
  hud.toast(`✨ Waffe verzaubert: ${def.label}`);
  berufXpGeben('schmieden', 35);
  charakterPanelZeigen(true);
}
hud.setWetterState(wetter.automatik, wetter.wetter);
einstellungenAnwenden(hud.einstellungen);

// ---------- v1.6.0 Stränge A/B/C: Ereignisse, Gasthaus/Gilde, KI,
// Stimmen, Cutscenes, Berufe, Charakter-Erstellung/Spiegel ----------
// Zustand (Name/Berufe/Buffs/Gilde/Spieltag/Kapitel) liegt lokal in
// localStorage UND im Cloud-Charakterstand (Feld v160, welt-paket.ts).
interface StandV160 {
  name: string; erstellungFertig: boolean; berufe: BerufeStand;
  buffs: unknown; gilde: unknown; spielTag: number; kapitelGesehen: number[];
  /** Waffen-Fortschritt (Kampf); fehlt in alten Ständen = Stufe 1 überall. */
  kampf?: unknown;
  /** Endgame (Strang 4), optional: alte Saves ohne Feld laden als frisch. */
  endgame?: unknown;
}
const STAND_V160_KEY = 'auralis-neu-stand-v160';
const hatteAnpassung = (() => {
  try { return localStorage.getItem('auralis-neu-anpassung') !== null; } catch { return false; }
})();
let spielerName = 'Reisender';
let erstellungFertig = false;
let berufeStand: BerufeStand = {};
let gasthausBuffs = new GasthausBuffs();
let gildenStand = new GildenStand();
let endgameStand = new EndgameStand();
let spielTag = 1;
let kapitelGesehen = new Set<number>();
const weltEreignisse = new WeltEreignisse();
let ereignisNachtBoost = 0;
let kameraVorSpieler = false;
/** v1.7.0 Charakter-Bühne: Rückkehr-Ort, solange auf freier Fläche. */
let buehneRueckkehr: { x: number; y: number; z: number; yaw: number } | null = null;
const BUEHNE_X = 100, BUEHNE_Z = 90; // freie Wiese östlich Grauwacht
let eigenesPanelOffen = false;
let cutsceneEntscheidungCb: ((optionId: string) => void) | null = null;

function standV160Snapshot(): StandV160 {
  return {
    name: spielerName, erstellungFertig, berufe: { ...berufeStand },
    buffs: gasthausBuffs.serialisieren(), gilde: gildenStand.serialisieren(),
    spielTag, kapitelGesehen: [...kapitelGesehen],
    endgame: endgameStand.serialisieren(),
    kampf: kampf.serialisieren(),
  };
}
function standV160Anwenden(roh: unknown): void {
  if (!roh || typeof roh !== 'object') return;
  const d = roh as Partial<StandV160>;
  if (typeof d.name === 'string' && d.name.trim()) spielerName = d.name.slice(0, 24);
  erstellungFertig = d.erstellungFertig === true;
  if (d.berufe && typeof d.berufe === 'object') berufeStand = { ...d.berufe };
  gasthausBuffs = GasthausBuffs.laden(d.buffs);
  gildenStand = GildenStand.laden(d.gilde);
  endgameStand = EndgameStand.laden(d.endgame); // alte Saves: Feld fehlt -> frisch
  if (typeof d.spielTag === 'number' && d.spielTag >= 1) spielTag = Math.floor(d.spielTag);
  if (Array.isArray(d.kapitelGesehen)) {
    kapitelGesehen = new Set(d.kapitelGesehen.filter((k) => typeof k === 'number'));
  }
  kampf.laden(d.kampf); // alte Stände ohne Feld: alles Stufe 1, kein Fehler
  hud.setBerufe(berufeStand);
}
function standV160Speichern(): void {
  try { localStorage.setItem(STAND_V160_KEY, JSON.stringify(standV160Snapshot())); }
  catch { /* Cloud bleibt */ }
  charakterSpeichernBald();
}
try {
  const roh = localStorage.getItem(STAND_V160_KEY);
  if (roh) standV160Anwenden(JSON.parse(roh));
} catch { /* frischer Stand */ }
if (hatteAnpassung && !erstellungFertig) erstellungFertig = true; // Altspieler nicht neu erstellen lassen

/** Alle Buff-Quellen kombiniert: Gasthaus + Gilde + Welt-Ereignisse
 *  + Endgame (erobertes Kriegsgebiet = +5 % Gold). */
function buffFaktoren(): BuffWirkung {
  const e = weltEreignisse.faktoren();
  const f = buffsKombinieren(gasthausBuffs.faktoren(), gildenStand.faktoren(), {
    xpFaktor: e.xp, goldFaktor: e.gold, schadenFaktor: e.schaden,
    maxHpBonus: 0, tempoFaktor: 1,
  });
  f.goldFaktor *= endgameStand.goldFaktor(gildenStand.gilde?.name ?? null);
  return f;
}
const effektivesMaxHp = (): number => player.maxHp + buffFaktoren().maxHpBonus;
const goldMitBuff = (betrag: number): number =>
  Math.max(0, Math.round(betrag * buffFaktoren().goldFaktor));

function berufXpGeben(id: BerufId, xp: number): void {
  hud.berufXp(id, xp);
  berufeStand = hud.berufePanel.getStand();
  standV160Speichern();
}

// Stimmen: eigene TTS-Stimme je Figur, F3 schaltet um. v1.7.0
// (Ronny): Nur Questgeber + Hauptstory sprechen, Rest schweigt.
const stimmen = new StimmenSystem();
const QUESTGEBER = new Set(ALLE_QUESTS.map((q) => q.geber));
function stimmeSprechen(name: string, text: string, distanz?: number, sofort = false): number {
  if (!darfSprechen(name, QUESTGEBER)) return sprechDauerMs(text);
  return stimmen.sprechen(name, text, { distanz, sofort, prioritaet: sofort ? 5 : 2 });
}
function stimmenToggle(): void {
  stimmen.setAktiv(!stimmen.aktiv);
  hud.toast(stimmen.aktiv
    ? '🔊 Stimmen AN – Questgeber & Hauptstory sprechen (F3 = aus)'
    : '🔇 Stimmen AUS (F3 = wieder an)');
  log.info(`Stimmen ${stimmen.aktiv ? 'an' : 'aus'} (F3)`);
}

// Cutscenes (Strand C): Kamera + Letterbox + Stimmen + Skip.
const cutsceneBuehne = new CutsceneBuehne(
  () => cutsceneSpieler.weiter(),
  () => cutsceneSpieler.ueberspringen(),
);
const cutsceneSpieler = new CutsceneSpieler({
  sprechen: (sprecher, text, onEnde) =>
    stimmen.sprechen(sprecher, text, { sofort: true, prioritaet: 10, onEnde }),
  onEreignis: (e) => {
    if (e.art === 'start') {
      cutsceneBuehne.zeigen(e.titel);
      mausFreigeben();
      log.info(`Cutscene startet: ${e.titel} (E = weiter, ESC = überspringen)`);
    } else if (e.art === 'zeile') {
      cutsceneBuehne.zeile(e.zeile.sprecher, e.zeile.text);
      const npc = npcs.find((n) => n.def.name === e.zeile.sprecher);
      if (npc) npc.sprechenT = 3;
    } else if (e.art === 'entscheidung') {
      wahlPanelZeigen('⚖ Deine Entscheidung', e.entscheidung.frage,
        e.entscheidung.optionen.map((o) => ({
          label: o.label, detail: o.folge,
          aktion: () => {
            const cb = cutsceneEntscheidungCb; cutsceneEntscheidungCb = null;
            cb?.(o.id);
            cutsceneSpieler.entscheidungGetroffen();
          },
        })), null);
    } else if (e.art === 'ende') {
      cutsceneBuehne.verstecken();
      wahlPanelSchliessen();
      stimmen.stopp();
      log.info(`Cutscene ${e.uebersprungen ? 'übersprungen' : 'fertig'}: ${e.id}`);
      if (started && !paused) mausFangen();
    }
  },
});

// Eigenes Auswahl-Panel (Gasthaus-Karte, Gilde, Entscheidungen):
// große Knöpfe, Maus frei, ESC schließt. Kein HUD-Umbau nötig.
interface WahlOption { label: string; detail?: string; aktion: () => void }
const wahlPanel = document.createElement('div');
wahlPanel.className = 'panel hidden';
wahlPanel.setAttribute('role', 'dialog');
wahlPanel.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);'
  + 'z-index:70;width:min(560px,94vw);max-height:88vh;overflow:auto;padding:18px;'
  + 'background:rgba(24,19,13,.96);border:2px solid #c9a227;border-radius:14px;'
  + 'color:#f2ead6;font-family:Georgia,serif;box-shadow:0 18px 60px rgba(0,0,0,.6)';
document.getElementById('ui')!.appendChild(wahlPanel);
function wahlPanelZeigen(titel: string, text: string, optionen: WahlOption[],
                         schliessenLabel: string | null = 'Schließen'): void {
  eigenesPanelOffen = true;
  wahlPanel.innerHTML = '';
  const h = document.createElement('div');
  h.textContent = titel;
  h.style.cssText = 'font-size:21px;font-weight:700;color:#e8dcc0;margin-bottom:8px';
  const p = document.createElement('p');
  p.textContent = text;
  p.style.cssText = 'line-height:1.5;margin:0 0 14px;white-space:pre-line';
  wahlPanel.append(h, p);
  for (const o of optionen) {
    const b = document.createElement('button');
    b.className = 'btn big';
    b.style.cssText = 'display:block;width:100%;min-height:48px;margin:8px 0;text-align:left';
    b.textContent = o.detail ? `${o.label} — ${o.detail}` : o.label;
    b.onclick = () => o.aktion();
    wahlPanel.appendChild(b);
  }
  if (schliessenLabel) {
    const c = document.createElement('button');
    c.className = 'btn big';
    c.style.cssText = 'display:block;width:100%;min-height:48px;margin-top:14px';
    c.textContent = schliessenLabel;
    c.onclick = () => { wahlPanelSchliessen(); if (started && !paused) mausFangen(); };
    wahlPanel.appendChild(c);
  }
  wahlPanel.classList.remove('hidden');
  mausFreigeben();
}
function wahlPanelSchliessen(): void {
  eigenesPanelOffen = false;
  wahlPanel.classList.add('hidden');
}

// Gasthaus: Karte kaufen (Buff + Heilung), Spiegeltisch, Zimmer = Nacht.
function gasthausOeffnen(wirtName: string): void {
  const ort = GASTHAEUSER.find((g) => g.wirt === wirtName)
    ?? GASTHAEUSER.find((g) => Math.hypot(g.x - player.pos.x, g.z - player.pos.z) < 40)
    ?? GASTHAEUSER[0];
  const aktiv = gasthausBuffs.buffs.map((b) =>
    `${b.label} (noch ${Math.ceil(b.restMin)} Min.)`).join(', ');
  stimmeSprechen(ort.wirt, 'Willkommen! Setz dich, iss was Warmes. Die Karte hängt gleich hier.', 3);
  wahlPanelZeigen(`🍺 ${ort.name} – ${ort.wirt}`,
    `Du hast ${player.gold} Gold · Leben ${Math.ceil(player.hp)}/${effektivesMaxHp()}`
    + (aktiv ? `\nWirkt gerade: ${aktiv}` : '')
    + '\nEssen, Trinken und Zimmer geben Heilung + einen Buff für eine Weile.',
    [
      ...GASTHAUS_KARTE.map((a) => ({
        label: `${a.art === 'zimmer' ? '🛏' : a.art === 'essen' ? '🍲' : '🍺'} ${a.name} · ${a.preis} Gold`,
        detail: a.beschreibung,
        aktion: () => {
          const r = gasthausBuffs.kaufen(a.id, player.gold);
          if (!r.ok || !r.angebot) { hud.toast(`⚠ ${r.grund}`); sound.fehler(); return; }
          player.gold = r.goldDanach ?? player.gold;
          player.hp = r.heilung === 'voll' ? effektivesMaxHp()
            : Math.min(effektivesMaxHp(), player.hp + (r.heilung ?? 0));
          spielerAktion.trigger('trinken', AKTIONS_DAUER.trinken, 3);
          effekte.heilGlitzer(player.pos.clone().add(new THREE.Vector3(0, 0.6, 0)));
          sound.heilung();
          hud.toast(`🍺 ${r.angebot.name}: Buff „${r.angebot.buffLabel}“ für ${r.angebot.dauerMin} Min.`
            + (r.ersetzt ? ` (ersetzt „${r.ersetzt}“)` : ''));
          stimmeSprechen(ort.wirt, r.angebot.art === 'zimmer'
            ? 'Schlaf gut. Morgen früh bist du wieder fit.' : 'Guten Appetit! Lass es dir schmecken.', 3);
          if (r.angebot.art === 'zimmer') {
            if (wetter.stunde > 7) spielTag++;
            wetter.setTime(7);
            hud.toast(`🌅 Du wachst ausgeruht auf – Tag ${spielTag}, 7 Uhr.`);
          }
          updateStatsHud(); standV160Speichern();
          gasthausOeffnen(wirtName);
        },
      })),
      {
        label: '🏆 Gerüchte: Weltbosse, Raid, Arena, Gilden-Krieg',
        detail: 'Endgame-Übersicht mit Terminen und Rangliste',
        aktion: () => endgamePanelOeffnen(),
      },
      {
        label: '🪞 Spiegeltisch – Aussehen ändern',
        detail: 'Frisur, Bart, Kleidung und Farben, Kamera von vorne',
        aktion: () => { wahlPanelSchliessen(); spiegelOeffnen(); },
      },
    ]);
  log.info(`Gasthaus geöffnet: ${ort.name} (${ort.wirt})`);
}

// Gildenhaus: beitreten / gründen / verlassen, Rang + Buff.
const GILDENHAUS_ORTE = [
  { name: 'Gildenhaus Grauwacht', x: 38, z: -28 },
  { name: 'Gildenhaus Salzbucht (Salzkronen)', x: -16, z: -534 },
  { name: 'Gildenhaus Goldmarkt (Händlergilde)', x: 542, z: -86 },
  { name: 'Gildenhaus Fichtenhain (Eichenwächter)', x: -444, z: 571 },
];
function gildeOeffnen(): void {
  gildenStand.rangPruefen(spielerName, spielTag);
  const g = gildenStand.gilde;
  const f = gildenStand.faktoren();
  const status = g
    ? `Du bist ${RANG_LABELS[gildenStand.meinRang ?? 'mitglied']} bei „${g.name}“ (Stufe ${g.stufe}).\n`
      + `Motto: ${g.motto}\nGilden-Buff: +${Math.round((f.xpFaktor - 1) * 100)} % XP, `
      + `+${Math.round((f.goldFaktor - 1) * 100)} % Gold, +${f.maxHpBonus} max. Leben.\n`
      + `Mitglieder: ${g.mitglieder.map((m) => `${m.name} (${RANG_LABELS[m.rang]})`).join(', ')}`
    : `Du bist in keiner Gilde. Beitreten geht ab Stufe 2–5 je nach Gilde, `
      + `selber gründen kostet ${GILDEN_GRUENDUNG.gold} Gold ab Stufe ${GILDEN_GRUENDUNG.minLevel}. `
      + `Eine Gilde gibt dauerhaft mehr XP, Gold und Leben.`;
  const optionen: WahlOption[] = [];
  if (!g) {
    for (const b of BEISPIELGILDEN) {
      optionen.push({
        label: `🛡 „${b.name}“ beitreten (ab Stufe ${b.minLevel})`,
        detail: `${b.motto} · ${b.heimat}`,
        aktion: () => {
          const r = gildenStand.beitreten(b.id, spielerName, player.level, spielTag);
          if (!r.ok) { hud.toast(`⚠ ${r.grund}`); sound.fehler(); return; }
          hud.toast(`🛡 Willkommen bei „${b.name}“! Du bist Anwärter – morgen Mitglied.`);
          sound.quest(); updateStatsHud(); standV160Speichern(); gildeOeffnen();
        },
      });
    }
    optionen.push({
      label: `👑 Eigene Gilde gründen (${GILDEN_GRUENDUNG.gold} Gold, ab Stufe ${GILDEN_GRUENDUNG.minLevel})`,
      detail: 'Name eingeben, du wirst Gildenmeister',
      aktion: () => {
        const name = window.prompt('Wie soll deine Gilde heißen?', '');
        if (!name) return;
        const motto = window.prompt('Euer Motto (optional):', 'Gemeinsam stärker.') ?? '';
        const r = gildenStand.gruenden(name, motto, 0xc9a227, spielerName, player.level, player.gold, spielTag);
        if (!r.ok || !r.gilde) { hud.toast(`⚠ ${r.grund}`); sound.fehler(); return; }
        player.gold = r.goldDanach ?? player.gold;
        hud.toast(`👑 Gilde „${r.gilde.name}“ gegründet – du bist Gildenmeister!`);
        sound.levelUp(); updateStatsHud(); standV160Speichern(); gildeOeffnen();
      },
    });
  } else {
    optionen.push({
      label: `🚪 „${g.name}“ verlassen`,
      detail: 'Gilden-Buff endet sofort',
      aktion: () => {
        gildenStand.verlassen(spielerName);
        hud.toast('🚪 Du hast die Gilde verlassen.');
        updateStatsHud(); standV160Speichern(); gildeOeffnen();
      },
    });
  }
  optionen.push({
    label: '🏆 Endgame: Weltbosse · Raid · PvP-Arena · Gilden-Krieg',
    detail: 'Termine, Sperren, Ehre und Rangliste ansehen / starten',
    aktion: () => endgamePanelOeffnen(),
  });
  wahlPanelZeigen('🛡 Gildenhaus', status, optionen);
  log.info(`Gildenhaus geöffnet (Gilde: ${gildenStand.anzeige() ?? 'keine'})`);
}


// ---------- Endgame (Strang 4): Weltbosse, Raid, PvP-Arena, Gilden-Krieg ----------
// Logik/Daten: game/endgame.ts. Hier nur Spawnen/Anzeige/Beute.
// EHRLICH: Einzelspieler – PvP/Gilden-Krieg laufen gegen NPC-Kämpfer,
// das sagen Panel + Hilfe auch so. Einstieg: Gildenhaus/Gasthaus-Panel.
interface WeltbossRuntime { npc: RuntimeNpc; kampf: BossKampf; instanzTag: number }
const weltbossRuntime = new Map<string, WeltbossRuntime>();
const weltbossGemeldet = new Set<string>();
const raidLauf = new RaidLauf();
let raidBossNpc: RuntimeNpc | null = null;
let raidKampf: BossKampf | null = null;
const pvp = { inZone: false, npc: null as RuntimeNpc | null,
  def: null as ReturnType<typeof herausfordererFuer>['def'] | null,
  siegeInFolge: 0, spawnTimer: 0 };
const kriegLauf = new KriegLauf();
const kriegGegner = new Set<RuntimeNpc>();
const kriegAllies: { npc: RuntimeNpc; cd: number }[] = [];
let flaecheWarnung: { mesh: THREE.Mesh; x: number; z: number; bossName: string } | null = null;
let endgameMarkierungen: THREE.Group | null = null;
/** Arena + Kriegs-Feldlager sichtbar markieren (roter Ring + Schild). */
function endgameMarkierungenSetzen(): void {
  if (endgameMarkierungen || map?.id !== WELT_ID || !terrain) return;
  const gruppe = new THREE.Group();
  for (const z of [
    { x: PVP_ZONE.x, z: PVP_ZONE.z, r: PVP_ZONE.radius, label: '🏟 Arena – Kampfzone (NPC-Herausforderer)' },
    { x: GILDEN_KRIEG.x, z: GILDEN_KRIEG.z, r: GILDEN_KRIEG.radius, label: '⚔ Feldlager – Gilden-Krieg' },
  ]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(z.r - 1.2, z.r, 64),
      new THREE.MeshBasicMaterial({ color: 0xc0392b, transparent: true, opacity: 0.55,
        side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(z.x, terrain.groundAt(z.x, z.z) + 0.22, z.z);
    gruppe.add(ring);
    const schild = makeNameSprite(z.label, '#ff9a8a');
    schild.scale.set(7, 1.75, 1);
    schild.position.set(z.x, terrain.groundAt(z.x, z.z) + 5.2, z.z);
    gruppe.add(schild);
  }
  scene.add(gruppe);
  endgameMarkierungen = gruppe;
}
let endgameZiel: { x: number; z: number; label: string; mapId: string } | null = null;
let endgameStatusTimer = 0;

// Boss-/Status-Banner oben mittig (eigenes DOM wie wahlPanel, kein CSS nötig).
const endgameBanner = document.createElement('div');
endgameBanner.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);'
  + 'z-index:55;width:min(520px,92vw);padding:8px 14px;text-align:center;pointer-events:none;'
  + 'background:rgba(24,16,10,.82);border:1px solid #c0392b;border-radius:10px;'
  + 'color:#f2ead6;font-family:Georgia,serif;display:none';
document.getElementById('ui')!.appendChild(endgameBanner);
function endgameBannerZeigen(titel: string, hpAnteil: number | null, zeile: string): void {
  const balken = hpAnteil === null ? '' :
    `<div style="height:10px;background:#3a2a1c;border-radius:5px;margin:5px 0;overflow:hidden">`
    + `<div style="height:100%;width:${Math.max(0, Math.min(100, hpAnteil * 100)).toFixed(1)}%;`
    + `background:linear-gradient(90deg,#c0392b,#e67e22)"></div></div>`;
  endgameBanner.innerHTML = `<div style="font-weight:700">☠ ${titel}</div>${balken}`
    + `<div style="font-size:13px;opacity:.92">${zeile}</div>`;
  endgameBanner.style.display = 'block';
}

function endgameNpcSpawnen(name: string, level: number, x: number, z: number,
                           tag: string, patrol = 14): RuntimeNpc | null {
  if (!terrain || !map) return null;
  const rt = npcErstellen({ id: `endgame-${tag}-${Math.round(x)}-${Math.round(z)}`,
    name, kind: 'gegner', level, x, z, ry: Math.random() * Math.PI * 2, patrol } as MapNpc,
    terrain, true);
  rt.endgameId = tag;
  rt.aggroT = 12;
  return rt;
}
function endgameNpcEntfernen(n: RuntimeNpc): void {
  scene.remove(n.group); disposeFigure(n.group); n.hpBar.dispose();
  ki.entferne(kiIdVon(n)); kiRegistriert.delete(kiIdVon(n));
  const i = npcs.indexOf(n);
  if (i >= 0) npcs.splice(i, 1);
}
function endgameBelohnung(b: EndgameBelohnung, label: string): void {
  const gold = goldMitBuff(b.gold);
  player.gold += gold;
  for (const it of b.items) itemErhalten(it.id, it.anzahl, true);
  hud.toast(`🎁 ${label}: +${gold} Gold · +${b.xp} XP`
    + (b.items.length ? ` · ${b.items.map((i) => `${itemDef(i.id)?.name ?? i.id} ×${i.anzahl}`).join(', ')}` : ''));
  gainXp(b.xp);
  updateStatsHud();
}
/** Enrage-Schadensfaktor für den NPC-Angriff in logicStep. */
function endgameSchadenFaktor(n: RuntimeNpc): number {
  if (raidBossNpc === n && raidKampf) return raidKampf.schadenFaktor();
  for (const r of weltbossRuntime.values())
    if (r.npc === n) return r.kampf.schadenFaktor();
  return 1;
}
function endgameTrackerText(): string | null {
  const teile: string[] = [];
  if (raidLauf.aktiv) teile.push(raidLauf.trackerText());
  if (kriegLauf.aktiv) teile.push(kriegLauf.trackerText());
  if (pvp.inZone) teile.push(`🏟 Arena: ${endgameStand.daten.pvpEhre} Ehre (${pvpRangTitel(endgameStand.daten.pvpEhre)})`
    + (pvp.npc?.alive ? ` · Gegner: ${pvp.npc.def.name}` : ' · nächster Herausforderer kommt …'));
  for (const [id, r] of weltbossRuntime)
    if (r.npc.alive) teile.push(`☠ Weltboss aktiv: ${WELTBOSSE.find((w) => w.id === id)?.name ?? id}`);
  return teile.length ? teile.join(' · ') : null;
}

// --- Weltbosse: Zeitplan, Ankündigung, Spawn/Abzug ---
function weltbossTick(): void {
  for (const def of WELTBOSSE) {
    const st = weltbossStatus(def, spielTag, wetter.stunde,
      endgameStand.daten.weltbossBesiegt[def.id] ?? null);
    const meldeKey = `${def.id}:${st.instanzTag}:${st.phase}`;
    if (started && (st.phase === 'angekuendigt' || st.phase === 'aktiv')
      && !weltbossGemeldet.has(meldeKey)) {
      weltbossGemeldet.add(meldeKey);
      hud.toast(st.text);
      log.info(`Weltboss ${def.id}: ${st.phase} (Tag ${st.instanzTag})`);
      if (st.phase === 'aktiv') {
        endgameZiel = { x: def.x, z: def.z, label: def.name, mapId: WELT_ID };
        updateQuestHud();
      }
    }
    const lauf = weltbossRuntime.get(def.id);
    if (st.phase === 'aktiv' && !lauf && started && map?.id === WELT_ID) {
      const npc = endgameNpcSpawnen(def.name, def.level, def.x, def.z, `weltboss:${def.id}`, 18);
      if (npc) {
        npc.group.scale.setScalar(1.55); // Weltboss = deutlich größer
        weltbossRuntime.set(def.id, { npc, instanzTag: st.instanzTag,
          kampf: new BossKampf({ name: def.name, addsAnzahl: def.adds.anzahl, flaeche: def.flaeche }) });
        effekte.teleportGlitzer(npc.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xff6a3a);
        log.info(`Weltboss gespawnt: ${def.name} (${npc.hp} HP) bei ${def.x},${def.z}`);
        updateQuestHud();
      }
    } else if (st.phase !== 'aktiv' && lauf) {
      if (lauf.npc.alive) {
        hud.toast(`☠ ${def.name} zieht sich zurück – Zeitfenster vorbei. ${st.text}`);
        endgameNpcEntfernen(lauf.npc);
      }
      weltbossRuntime.delete(def.id);
      updateQuestHud();
    }
  }
}

// --- Boss-Phasen: Adds, Flächenangriff mit Warnkreis, Enrage ---
function bossKampfTick(npc: RuntimeNpc, kampf: BossKampf,
                       def: { name: string; adds: { name: string; level: number; anzahl: number } },
                       dt: number): void {
  if (!npc.alive || !started || paused) return;
  const dist = npc.pos.distanceTo(player.pos);
  for (const ev of kampf.tick(dt, npc.maxHp > 0 ? npc.hp / npc.maxHp : 0, dist < 48)) {
    if (ev.art === 'phase' || ev.art === 'enrage') {
      hud.toast(ev.text); sound.fehler();
      effekte.teleportGlitzer(npc.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xff3a2a);
      log.info(`Boss ${def.name}: ${ev.text}`);
    } else if (ev.art === 'adds') {
      for (let i = 0; i < ev.anzahl; i++) {
        const a = (i / ev.anzahl) * Math.PI * 2;
        endgameNpcSpawnen(def.adds.name, def.adds.level,
          npc.pos.x + Math.sin(a) * 5, npc.pos.z + Math.cos(a) * 5, 'add', 16);
      }
      hud.toast(`☠ ${def.name} ruft ${ev.anzahl}× ${def.adds.name} (Stufe ${def.adds.level})!`);
    } else if (ev.art === 'flaeche-warnung') {
      if (flaecheWarnung) { scene.remove(flaecheWarnung.mesh); }
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(ev.radius, 36),
        new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.4,
          side: THREE.DoubleSide, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      const y = terrain ? terrain.groundAt(player.pos.x, player.pos.z) : player.pos.y;
      mesh.position.set(player.pos.x, y + 0.18, player.pos.z);
      scene.add(mesh);
      flaecheWarnung = { mesh, x: player.pos.x, z: player.pos.z, bossName: def.name };
      hud.toast(`🔴 Flächenangriff von ${def.name} – raus aus dem roten Kreis!`);
    } else if (ev.art === 'flaeche-explosion') {
      const w = flaecheWarnung;
      if (w) { scene.remove(w.mesh); flaecheWarnung = null; }
      const zx = w?.x ?? player.pos.x, zz = w?.z ?? player.pos.z;
      effekte.trefferFunken(new THREE.Vector3(zx, player.pos.y + 0.6, zz), 0xff5a2a, 70);
      sound.schaden();
      if (Math.hypot(player.pos.x - zx, player.pos.z - zz) <= ev.radius)
        hurtPlayer(ev.schaden, `${def.name} (Flächenangriff)`);
      else hud.toast('💨 Flächenangriff ausgewichen!');
    }
  }
}

// --- Raid: 3 Bosse im Aschenkern, wöchentliche Sperre ---
function raidBossSpawnen(def: RaidBossDef): void {
  const npc = endgameNpcSpawnen(def.name, def.level, def.x, def.z, `raid:${def.id}`, 12);
  if (!npc) return;
  npc.group.scale.setScalar(1.35);
  raidBossNpc = npc;
  raidKampf = new BossKampf({ name: def.name, addsAnzahl: def.adds.anzahl, flaeche: def.flaeche });
  endgameZiel = { x: def.x, z: def.z, label: def.name, mapId: RAID.mapId };
  hud.toast(`👑 Raid-Boss ${raidLauf.bossIndex + 1}/${RAID.bosse.length}: ${def.name} (Stufe ${def.level}) wartet im Norden des Aschenkerns.`);
  log.info(`Raid-Boss gespawnt: ${def.name} (${npc.hp} HP)`);
  updateQuestHud();
}
async function raidStarten(): Promise<void> {
  if (player.level < RAID.minLevel) {
    hud.toast(`⚠ Raid erst ab Stufe ${RAID.minLevel} (empfohlen ${RAID.empfohlen}, du: ${player.level}).`);
    sound.fehler(); return;
  }
  if (endgameStand.raidGesperrt(new Date())) {
    hud.toast('🔒 Raid diese Woche schon geschafft – Sperre bis Montag. Der normale Aschenkern bleibt offen.');
    sound.fehler(); return;
  }
  if (raidLauf.aktiv) { hud.toast('👑 Raid läuft schon – Navi zeigt zum Boss.'); return; }
  wahlPanelSchliessen();
  if (map?.id !== RAID.mapId) {
    traveling = true;
    try { await loadMap(RAID.mapId); } catch (err) { showFatal(err); return; }
    finally { traveling = false; }
  }
  // Normaler Map-Malachar würde sonst doppelt neben dem Raidboss stehen.
  for (const n of npcs)
    if (n.def.name.includes('Malachar') && !n.endgameId) {
      n.alive = false; n.group.visible = false; n.respawnT = 1e9;
    }
  raidLauf.starten();
  hud.toast(`👑 ${RAID.name} gestartet (Solo gegen NPC-Bosse, empfohlen Stufe ${RAID.empfohlen}).`);
  raidBossSpawnen(RAID.bosse[0]);
  mausFangen();
}

// --- PvP-Arena: NPC-Herausforderer, Ehre, Rangliste ---
function pvpHerausfordererSpawnen(): void {
  const { def, level } = herausfordererFuer(pvp.siegeInFolge, player.level);
  const a = Math.random() * Math.PI * 2;
  const npc = endgameNpcSpawnen(def.name, level,
    PVP_ZONE.x + Math.sin(a) * 14, PVP_ZONE.z + Math.cos(a) * 14, 'pvp', 30);
  if (!npc) return;
  pvp.npc = npc; pvp.def = def;
  hud.toast(`🏟 ${def.name} (Stufe ${level}, NPC-Kämpfer) fordert dich heraus! Sieg = +${def.ehre} Ehre, +${def.gold} Gold.`);
  log.info(`PvP-Arena: Herausforderer ${def.name} Stufe ${level}`);
  updateQuestHud();
}
function pvpTick(dt: number): void {
  const inZone = map?.id === WELT_ID
    && Math.hypot(player.pos.x - PVP_ZONE.x, player.pos.z - PVP_ZONE.z) < PVP_ZONE.radius;
  if (inZone && !pvp.inZone && started) {
    pvp.inZone = true; pvp.siegeInFolge = 0; pvp.spawnTimer = 1.2;
    hud.toast(`⚠🏟 ${PVP_ZONE.name}: Kampfzone! NPC-Herausforderer greifen an (keine echten Spieler). Rauslaufen beendet es.`);
    log.info('PvP-Arena betreten');
    updateQuestHud();
  } else if (!inZone && pvp.inZone) {
    pvp.inZone = false;
    if (pvp.npc?.alive) endgameNpcEntfernen(pvp.npc);
    pvp.npc = null; pvp.def = null;
    hud.toast(`🏟 Arena verlassen. Ehre: ${endgameStand.daten.pvpEhre} (${pvpRangTitel(endgameStand.daten.pvpEhre)}).`);
    updateQuestHud();
  }
  if (pvp.inZone && started && !paused) {
    if (pvp.npc?.alive) pvp.npc.aggroT = 12; // Herausforderer jagt dich in der Zone
    else if (!pvp.npc) {
      pvp.spawnTimer -= dt;
      if (pvp.spawnTimer <= 0) pvpHerausfordererSpawnen();
    }
  }
}

// --- Gilden-Krieg: Wellen um das Feldlager, Verbündete kämpfen mit ---
function kriegWelleSpawnen(): void {
  for (const g of kriegWelle(kriegLauf.welle, player.level, kriegLauf.gegnerGilde)) {
    const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 14;
    const npc = endgameNpcSpawnen(g.name, g.level,
      GILDEN_KRIEG.x + Math.sin(a) * r, GILDEN_KRIEG.z + Math.cos(a) * r, 'krieg', 26);
    if (npc) kriegGegner.add(npc);
  }
  hud.toast(`⚔ Krieg-Welle ${kriegLauf.welle}/${GILDEN_KRIEG.wellen}: ${kriegLauf.gegnerUebrig} Kämpfer der ${kriegLauf.gegnerGilde}!`);
  updateQuestHud();
}
function kriegStarten(): void {
  const eigene = gildenStand.gilde;
  if (!eigene) {
    hud.toast('⚠ Für den Gilden-Krieg brauchst du eine Gilde (beitreten oder gründen).');
    sound.fehler(); return;
  }
  if (kriegLauf.aktiv) { hud.toast('⚔ Krieg läuft schon – Navi zeigt zum Feldlager.'); return; }
  if (endgameStand.daten.kriegLetzterTag >= spielTag) {
    hud.toast('⚠ Heute war schon ein Gilden-Krieg – morgen wieder (ein Krieg pro Spieltag).');
    sound.fehler(); return;
  }
  const gegner = BEISPIELGILDEN.find((g) => g.id !== eigene.id) ?? BEISPIELGILDEN[0];
  wahlPanelSchliessen();
  kriegLauf.starten(eigene.name, gegner.name);
  endgameStand.daten.kriegLetzterTag = spielTag;
  standV160Speichern();
  endgameZiel = { x: GILDEN_KRIEG.x, z: GILDEN_KRIEG.z,
    label: `Gilden-Krieg: ${GILDEN_KRIEG.gebiet}`, mapId: WELT_ID };
  // Verbündete Gilden-NPCs (wache = greift den Spieler nie an, kämpft per Tick).
  for (const v of kriegVerbuendete(eigene.name, player.level)) {
    if (!terrain) break;
    const rt = npcErstellen({ id: `endgame-ally-${v.name}`, name: v.name, kind: 'wache',
      level: v.level, x: GILDEN_KRIEG.x - 10, z: GILDEN_KRIEG.z + 6,
      ry: 0, patrol: 0 } as MapNpc, terrain, true);
    rt.endgameId = 'krieg-ally';
    rt.maxHp = 420 + v.level * 30; rt.hp = rt.maxHp;
    kriegAllies.push({ npc: rt, cd: 0 });
  }
  kriegWelleSpawnen();
  hud.toast(`⚔ Gilden-Krieg: „${eigene.name}“ gegen „${gegner.name}“ um das ${GILDEN_KRIEG.gebiet}. `
    + `Ziel: ${GILDEN_KRIEG.zielPunkte} Punkte. Folge dem ◆-Marker! (NPC-Kämpfer, kein Multiplayer)`);
  log.info(`Gilden-Krieg gestartet: ${eigene.name} vs ${gegner.name}`);
  mausFangen();
}
function kriegBeenden(ausgang: 'sieg' | 'niederlage'): void {
  const punkte = kriegLauf.punkte;
  endgameStand.daten.kriegPunkteGesamt += punkte;
  if (ausgang === 'sieg') {
    endgameStand.daten.kriegSiege++;
    endgameStand.daten.gebietBesitzer = kriegLauf.eigeneGilde;
    hud.toast(`🏆 Gilden-Krieg GEWONNEN (${punkte} Punkte)! Das Feldlager gehört „${kriegLauf.eigeneGilde}“ (+5 % Gold).`);
    endgameBelohnung({ gold: GILDEN_KRIEG.belohnungSieg.gold, xp: GILDEN_KRIEG.belohnungSieg.xp,
      items: [{ id: 'goldbarren', anzahl: 1 }] }, 'Kriegsbeute');
    sound.levelUp();
  } else {
    endgameStand.daten.kriegNiederlagen++;
    hud.toast(`⚔ Gilden-Krieg verloren (${punkte}/${GILDEN_KRIEG.zielPunkte} Punkte). Das Feldlager bleibt umkämpft – morgen neuer Versuch.`);
    sound.fehler();
  }
  kriegLauf.beenden();
  for (const n of [...kriegGegner]) if (n.alive) endgameNpcEntfernen(n);
  kriegGegner.clear();
  for (const a of kriegAllies) if (a.npc.alive) endgameNpcEntfernen(a.npc);
  kriegAllies.length = 0;
  if (endgameZiel?.label.startsWith('Gilden-Krieg')) endgameZiel = null;
  standV160Speichern();
  updateQuestHud();
}
function kriegTick(dt: number): void {
  if (!kriegLauf.aktiv) return;
  if (map?.id !== WELT_ID) { // Map gewechselt: Krieg verfällt ohne Strafe
    hud.toast('⚔ Gilden-Krieg abgebrochen (Gebiet verlassen).');
    kriegLauf.beenden();
    kriegGegner.clear(); kriegAllies.length = 0;
    updateQuestHud();
    return;
  }
  const nah = Math.hypot(player.pos.x - GILDEN_KRIEG.x, player.pos.z - GILDEN_KRIEG.z)
    < GILDEN_KRIEG.radius + 35;
  if (!started || paused || !nah) return; // Timer/Kampf erst, wenn du da bist
  const ausgang = kriegLauf.tick(dt);
  if (ausgang !== 'laeuft') { kriegBeenden(ausgang); return; }
  // Verbündete: nächsten Feind jagen und zuschlagen.
  for (const ally of kriegAllies) {
    const n = ally.npc;
    if (!n.alive) continue;
    ally.cd -= dt;
    let ziel: RuntimeNpc | null = null, bestD = Infinity;
    for (const g of kriegGegner) {
      if (!g.alive) continue;
      const d = g.pos.distanceTo(n.pos);
      if (d < bestD) { bestD = d; ziel = g; }
    }
    if (!ziel) continue;
    const yaw = Math.atan2(ziel.pos.x - n.pos.x, ziel.pos.z - n.pos.z);
    if (bestD > 1.8) {
      n.speedNow = npcBewegen(n, yaw, 3.6, dt);
      // logicStep kennt die Ally-Bewegung nicht (speedNow=0) -> selbst animieren.
      if (n.fig) animateFigure(n.fig, dt, n.speedNow, -1);
      n.group.position.copy(n.pos); n.group.rotation.y = n.yaw;
    } else {
      n.speedNow = 0; n.yaw = yaw;
      if (ally.cd <= 0) {
        ally.cd = 1.4;
        if (!n.aktion) n.aktion = new AktionsSpieler();
        n.aktion.trigger('sammeln', 0.45, 3);
        const dmg = Math.round(14 + n.def.level * 2.2);
        ziel.hp -= dmg;
        ziel.hpBar.set(Math.max(0, ziel.hp / ziel.maxHp));
        effekte.trefferFunken(ziel.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xffd75e, 14);
        if (ziel.hp <= 0) killNpc(ziel);
      }
    }
  }
}

// --- Kill-/Tod-Hooks (aus killNpc / hurtPlayer) ---
function endgameKill(n: RuntimeNpc): void {
  if (!n.endgameId) return;
  n.respawnT = 1e9; // Endgame-Gegner respawnen nie von selbst
  const tag = n.endgameId;
  if (tag.startsWith('weltboss:')) {
    const def = WELTBOSSE.find((w) => w.id === tag.slice(9));
    const lauf = def ? weltbossRuntime.get(def.id) : undefined;
    if (def && lauf) {
      endgameStand.daten.weltbossBesiegt[def.id] = lauf.instanzTag;
      endgameStand.daten.weltbossSiege++;
      weltbossRuntime.delete(def.id);
      hud.toast(`🏆 WELTBOSS GELEGT: ${def.name}! Siege gesamt: ${endgameStand.daten.weltbossSiege}.`);
      endgameBelohnung(def.belohnung, 'Weltboss-Beute');
      sound.levelUp();
      if (endgameZiel?.label === def.name) endgameZiel = null;
      standV160Speichern(); updateQuestHud();
    }
  } else if (tag.startsWith('raid:') && raidLauf.aktiv) {
    const def = RAID.bosse.find((b) => b.id === tag.slice(5));
    if (def) endgameBelohnung(def.belohnung, `Raid-Beute (${def.name})`);
    raidBossNpc = null; raidKampf = null;
    const r = raidLauf.bossBesiegt();
    if (r.geschafft) {
      endgameStand.raidSieg(new Date());
      hud.toast(`👑 RAID GESCHAFFT! Malachars Thron ist dein. Siege: ${endgameStand.daten.raidSiege}. Sperre bis Montag.`);
      sound.levelUp();
      endgameZiel = null;
    } else if (r.naechster) {
      hud.toast(`👑 Boss gelegt! Weiter zu Boss ${raidLauf.bossIndex + 1}/${RAID.bosse.length}.`);
      raidBossSpawnen(r.naechster);
    }
    standV160Speichern(); updateQuestHud();
  } else if (tag === 'pvp' && pvp.def) {
    endgameStand.daten.pvpEhre += pvp.def.ehre;
    endgameStand.daten.pvpSiege++;
    pvp.siegeInFolge++;
    player.gold += goldMitBuff(pvp.def.gold);
    hud.toast(`🏟 Arena-Sieg! +${pvp.def.ehre} Ehre (gesamt ${endgameStand.daten.pvpEhre}, ${pvpRangTitel(endgameStand.daten.pvpEhre)}) · +${pvp.def.gold} Gold · Serie: ${pvp.siegeInFolge}`);
    sound.quest();
    pvp.npc = null; pvp.def = null; pvp.spawnTimer = 3.5;
    standV160Speichern(); updateStatsHud(); updateQuestHud();
  } else if (tag === 'krieg' && kriegLauf.aktiv) {
    kriegGegner.delete(n);
    const r = kriegLauf.gegnerBesiegt();
    if (r.welleGeschafft && r.ausgang === 'laeuft') {
      hud.toast(`⚔ Welle geschafft (+${GILDEN_KRIEG.punkteWelle} Punkte, gesamt ${r.punkte})!`);
      kriegWelleSpawnen();
    } else {
      hud.toast(`⚔ Krieg: +${GILDEN_KRIEG.punkteGegner} Punkte (gesamt ${r.punkte}/${GILDEN_KRIEG.zielPunkte}, noch ${kriegLauf.gegnerUebrig} Gegner)`);
    }
    if (r.ausgang !== 'laeuft') kriegBeenden(r.ausgang);
    updateQuestHud();
  } else if (tag === 'krieg-ally') {
    hud.toast(`⚔ Dein Verbündeter ${n.def.name} ist gefallen!`);
  }
}
function endgameSpielerGestorben(): void {
  if (pvp.inZone) {
    const verlust = Math.min(PVP_NIEDERLAGE_EHRE, endgameStand.daten.pvpEhre);
    endgameStand.daten.pvpEhre -= verlust;
    endgameStand.daten.pvpNiederlagen++;
    pvp.siegeInFolge = 0;
    if (pvp.npc?.alive) endgameNpcEntfernen(pvp.npc);
    pvp.npc = null; pvp.def = null; pvp.inZone = false;
    hud.toast(`🏟 Arena-Niederlage: −${verlust} Ehre (gesamt ${endgameStand.daten.pvpEhre}).`);
    standV160Speichern();
  }
  if (kriegLauf.aktiv) {
    const ausgang = kriegLauf.spielerGestorben();
    hud.toast(`⚔ Krieg: Du bist gefallen (${GILDEN_KRIEG.punkteTod} Punkte, gesamt ${kriegLauf.punkte}). Zurück zum Feldlager!`);
    if (ausgang !== 'laeuft') kriegBeenden(ausgang);
  }
  if (raidLauf.aktiv)
    hud.toast('👑 Raid: Du wachst am Eingang des Aschenkerns auf – der Boss wartet weiter (Leben bleibt, wie es ist).');
  updateQuestHud();
}

// --- Panel: Übersicht + Start (Gildenhaus/Gasthaus) ---
function endgamePanelOeffnen(): void {
  const d = endgameStand.daten;
  const bossZeilen = WELTBOSSE.map((def) =>
    weltbossStatus(def, spielTag, wetter.stunde, d.weltbossBesiegt[def.id] ?? null).text).join('\n');
  const raidZeile = endgameStand.raidGesperrt(new Date())
    ? `🔒 ${RAID.name}: diese Woche geschafft (Siege: ${d.raidSiege}), wieder ab Montag.`
    : `👑 ${RAID.name}: offen (empfohlen Stufe ${RAID.empfohlen}, Siege: ${d.raidSiege}).`;
  const kriegZeile = `⚔ Gilden-Krieg um das Feldlager: Besitzer ${d.gebietBesitzer ?? '– umkämpft –'}`
    + ` · deine Siege/Niederlagen: ${d.kriegSiege}/${d.kriegNiederlagen}`
    + (gildenStand.gilde ? '' : ' · Du brauchst erst eine Gilde!');
  const status = `${bossZeilen}\n${raidZeile}\n`
    + `🏟 ${PVP_ZONE.name}: ${d.pvpEhre} Ehre (${pvpRangTitel(d.pvpEhre)}), Siege/Niederlagen ${d.pvpSiege}/${d.pvpNiederlagen}.\n`
    + `${kriegZeile}\n`
    + 'Ehrlich gesagt: Auralis ist Einzelspieler – Arena- und Krieg-Gegner sind NPC-Kämpfer, keine echten Spieler.';
  const optionen: WahlOption[] = [
    ...WELTBOSSE.map((def) => ({
      label: `☠ Weg zeigen: ${def.name}`,
      detail: `${def.ort} · empfohlen Stufe ${def.empfohlen}`,
      aktion: () => {
        endgameZiel = { x: def.x, z: def.z, label: def.name, mapId: WELT_ID };
        wahlPanelSchliessen();
        hud.toast(`🧭 Navi zeigt zu: ${def.ort}. ${weltbossStatus(def, spielTag, wetter.stunde, d.weltbossBesiegt[def.id] ?? null).text}`);
        if (started && !paused) mausFangen();
      },
    })),
    { label: `👑 Raid starten: ${RAID.name}`,
      detail: `3 Bosse, empfohlen Stufe ${RAID.empfohlen}, Sperre bis Montag nach Sieg`,
      aktion: () => { void raidStarten(); } },
    { label: `🏟 Weg zeigen: ${PVP_ZONE.name} (PvP-Arena)`,
      detail: 'NPC-Herausforderer, Ehre-Punkte, Rangliste',
      aktion: () => {
        endgameZiel = { x: PVP_ZONE.x, z: PVP_ZONE.z, label: PVP_ZONE.name, mapId: WELT_ID };
        wahlPanelSchliessen();
        hud.toast('🧭 Navi zeigt zur Arena an der Salzstraße. Betreten = Kampfzone!');
        if (started && !paused) mausFangen();
      } },
    { label: '⚔ Gilden-Krieg starten (Feldlager an der Salzstraße)',
      detail: gildenStand.gilde
        ? `„${gildenStand.gilde.name}“ gegen eine Beispielgilde · 3 Wellen · ein Krieg pro Spieltag`
        : 'Erst einer Gilde beitreten oder eine gründen',
      aktion: () => kriegStarten() },
    { label: '🏟 Arena-Rangliste ansehen (lokal, NPC-Kämpfer + du)',
      detail: `Deine Ehre: ${d.pvpEhre} (${pvpRangTitel(d.pvpEhre)})`,
      aktion: () => {
        const liste = pvpRangliste(spielerName, d.pvpEhre)
          .map((r, i) => `${i + 1}. ${r.name}${r.spieler ? ' (du)' : ''} – ${r.ehre} Ehre`).join('\n');
        wahlPanelZeigen('🏟 Arena-Rangliste (lokal)',
          `${liste}\n\nDie anderen sind NPC-Kämpfer dieser Welt – echte Spieler gibt es noch nicht.`,
          [{ label: '← Zurück zur Endgame-Übersicht', aktion: () => endgamePanelOeffnen() }]);
      } },
  ];
  wahlPanelZeigen('🏆 Endgame – Weltbosse · Raid · Arena · Gilden-Krieg', status, optionen);
  log.info('Endgame-Panel geöffnet');
}

// --- Tick (aus weltTick, jeden Frame) + Aufräumen bei Map-Wechsel ---
function endgameTick(dt: number): void {
  if (!map || benchmarkLaeuft) return;
  endgameMarkierungenSetzen();
  endgameStatusTimer -= dt;
  if (endgameStatusTimer <= 0) { endgameStatusTimer = 0.5; weltbossTick(); }
  for (const [id, r] of weltbossRuntime) {
    const def = WELTBOSSE.find((w) => w.id === id);
    if (def) bossKampfTick(r.npc, r.kampf, def, dt);
  }
  if (raidLauf.aktiv) {
    if (map.id !== RAID.mapId) {
      raidLauf.abbrechen(); raidBossNpc = null; raidKampf = null;
      hud.toast('👑 Raid abgebrochen (Aschenkern verlassen) – keine Sperre, neuer Versuch jederzeit.');
      updateQuestHud();
    } else if (raidBossNpc && raidKampf) {
      const def = raidLauf.aktuellerBoss();
      if (def) bossKampfTick(raidBossNpc, raidKampf, def, dt);
    }
  }
  pvpTick(dt);
  kriegTick(dt);
  // Warnkreis pulsieren lassen.
  if (flaecheWarnung) {
    const m = flaecheWarnung.mesh.material as THREE.MeshBasicMaterial;
    m.opacity = 0.3 + Math.abs(Math.sin(performance.now() / 160)) * 0.35;
  }
  // Navi-Ziel erreicht -> wieder Quest-Navi.
  if (endgameZiel && map.id === endgameZiel.mapId
    && Math.hypot(player.pos.x - endgameZiel.x, player.pos.z - endgameZiel.z) < 7
    && !raidLauf.aktiv && !kriegLauf.aktiv) {
    hud.toast(`📍 Ziel erreicht: ${endgameZiel.label}`);
    endgameZiel = null;
  }
  // Banner: Raidboss > Weltboss (nah) > Krieg > Arena.
  if (raidBossNpc?.alive && raidLauf.aktiv) {
    endgameBannerZeigen(raidBossNpc.def.name, raidBossNpc.hp / raidBossNpc.maxHp,
      `${raidLauf.trackerText()} · Phase ${raidKampf?.phase ?? 1}${raidKampf?.enrage ? ' · ENRAGE' : ''}`);
  } else {
    let gezeigt = false;
    for (const r of weltbossRuntime.values()) {
      if (r.npc.alive && r.npc.pos.distanceTo(player.pos) < 95) {
        endgameBannerZeigen(r.npc.def.name, r.npc.hp / r.npc.maxHp,
          `Weltboss · Phase ${r.kampf.phase}${r.kampf.enrage ? ' · ENRAGE' : ''} · roter Kreis = raus!`);
        gezeigt = true; break;
      }
    }
    if (!gezeigt && kriegLauf.aktiv
      && Math.hypot(player.pos.x - GILDEN_KRIEG.x, player.pos.z - GILDEN_KRIEG.z) < GILDEN_KRIEG.radius + 35) {
      endgameBannerZeigen(`Gilden-Krieg: ${kriegLauf.eigeneGilde} vs. ${kriegLauf.gegnerGilde}`,
        null, kriegLauf.trackerText());
    } else if (!gezeigt && pvp.inZone && pvp.npc?.alive) {
      endgameBannerZeigen(pvp.npc.def.name, pvp.npc.hp / pvp.npc.maxHp,
        `Arena (NPC-Kämpfer) · deine Ehre: ${endgameStand.daten.pvpEhre} · Serie: ${pvp.siegeInFolge}`);
    } else if (!gezeigt) {
      endgameBanner.style.display = 'none';
    }
  }
}
function endgameWeltGeraeumt(): void {
  weltbossRuntime.clear();
  pvp.npc = null; pvp.def = null; pvp.inZone = false;
  kriegGegner.clear(); kriegAllies.length = 0;
  raidBossNpc = null; raidKampf = null;
  if (flaecheWarnung) { scene.remove(flaecheWarnung.mesh); flaecheWarnung = null; }
  if (endgameMarkierungen) {
    scene.remove(endgameMarkierungen); disposeFigure(endgameMarkierungen);
    endgameMarkierungen = null;
  }
  endgameBanner.style.display = 'none';
}

// Charakter-Panel-Modi: Erstellung / Spiegel (Kamera vorne) / Übersicht.
function charakterInfo(schmied: boolean, modus: 'erstellung' | 'spiegel' | 'charakter') {
  const schmiede = naechsterDienst(player.pos.x, player.pos.z, 'schmiede');
  return {
    gold: player.gold, beimSchmied: schmied, modus, name: spielerName,
    waffeName: inventar.ausgeruesteteDef('waffe')?.name ?? 'Fäuste',
    material: (id: string) => inventar.anzahlVon(id),
    schmiedeWeg: schmiede ? wegText(player.pos.x, player.pos.z, schmiede.ort) : undefined,
  };
}
function spiegelOeffnen(): void {
  beimSchmiedPanel = false;
  charakterPanel.showSpiegel(anpassung, charakterInfo(false, 'spiegel'));
  mausFreigeben();
  hud.tutorialEreignis('sprechen');
  log.info('Spiegeltisch geöffnet (Kamera vorne)');
}
function erstellungOeffnen(): void {
  beimSchmiedPanel = false;
  charakterPanel.showErstellung(anpassung, charakterInfo(false, 'erstellung'));
  mausFreigeben();
  log.info('Charakter-Erstellung geöffnet (neuer Spielstart)');
}
charakterPanel.setHooks({
  onKamera: (stellung) => {
    kameraVorSpieler = stellung === 'vorne';
    // Bühne: Charakter auf freie Fläche spawnen, danach exakt zurück.
    if (stellung === 'vorne' && !buehneRueckkehr && map?.id === WELT_ID && terrain) {
      buehneRueckkehr = { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw };
      player.pos.set(BUEHNE_X, terrain.heightAt(BUEHNE_X, BUEHNE_Z), BUEHNE_Z);
      player.yaw = Math.PI * 0.85; player.vy = 0; player.speedNow = 0;
      log.info('Charakter-Bühne: freie Fläche, Menü rechts, Charakter links');
    } else if (stellung === 'normal' && buehneRueckkehr) {
      player.pos.set(buehneRueckkehr.x, buehneRueckkehr.y, buehneRueckkehr.z);
      player.yaw = buehneRueckkehr.yaw; player.vy = 0; player.speedNow = 0;
      buehneRueckkehr = null;
      log.info('Charakter-Bühne verlassen: zurück am alten Ort');
    }
  },
  onFertig: (a, name) => {
    anpassung = a;
    if (name.trim()) spielerName = name.trim().slice(0, 24);
    erstellungFertig = true;
    spielerFigurNeu(); standV160Speichern();
    hud.toast(`🧍 Willkommen in Auralis, ${spielerName}! F2 = Hilfe, F3 = Stimmen an/aus.`);
    log.info(`Charakter erstellt: ${spielerName}`);
    hud.startTutorial();
    kapitelCutscenePruefen(true);
  },
  onWegZeigen: (dienstId) => {
    charakterPanel.hide();
    hud.dienstWegZeigenNachId(dienstId);
  },
  onSchliessen: (modus) => {
    kameraVorSpieler = false;
    if (modus === 'erstellung' && !erstellungFertig) {
      // Erstellung nicht überspringbar: Panel bleibt, bis „Los geht's“.
      window.setTimeout(() => { if (started && !erstellungFertig) erstellungOeffnen(); }, 60);
    }
  },
});

/** Kapitel-Intro einmalig, wenn der Leitfaden ein neues Kapitel erreicht. */
function kapitelCutscenePruefen(force = false): void {
  if (!started || cutsceneSpieler.laeuft() || benchmarkLaeuft) return;
  const kapitel = quests.leitfaden().kapitel;
  if (kapitel < 1 || kapitelGesehen.has(kapitel)) return;
  if (!force && !erstellungFertig) return;
  const def = kapitelCutscene(kapitel, { x: player.pos.x, y: player.pos.y, z: player.pos.z });
  if (!def) return;
  kapitelGesehen.add(kapitel);
  standV160Speichern();
  cutsceneSpieler.starten(def);
}
wetter.onWetterWechsel = (art) => {
    hud.toast(`🌦 Wetter wechselt: ${WETTER_LABEL[art]}`);
  log.info(`Auto-Wetterwechsel: ${art}`);
};

const WETTER_LABEL: Record<WetterArt, string> = {
  klar: '☀ Klar', bewoelkt: '☁ Bewölkt', regen: '🌧 Regen', nebel: '🌫 Nebel',
};

function zeitPresetSetzen(preset: ZeitPreset): void {
  wetter.setPreset(preset);
    hud.toast(preset === 'auto'
    ? `🕐 Tageszeit läuft wieder automatisch (${wetter.uhrzeit()} Uhr)`
    : `🕐 Tageszeit: ${wetter.uhrzeit()} Uhr${istDungeon(map?.id) ? ' (draußen – im Keller bleibt es dunkel)' : ''}`);
  log.info(`Tageszeit-Preset: ${preset} (${wetter.uhrzeit()} Uhr, Automatik ${wetter.automatik ? 'an' : 'aus'})`);
}

function wetterSetzen(art: WetterArt): void {
  wetter.setWeather(art);
    hud.toast(`Wetter: ${WETTER_LABEL[art]}${istDungeon(map?.id) ? ' (draußen – im Keller bleibt es dunkel)' : ''}`);
  log.info(`Wetter: ${art}`);
}

// ---------- Cloud: Welt + Charakterstand (Firebase, siehe FIREBASE.md) ----------
// Ohne Config bleibt alles lokal. Mit Config gilt: veröffentlichte Map ist
// die Quelle der Wahrheit, Repo-Maps sind Startwert/Offline-Ersatz.
const WELT_CACHE_PREFIX = 'auralis-neu-welt:';
const bekannteWeltVersionen = new Map<string, number | null>();
// v1.1.1: Alte Cloud-/Cache-Maps (vor Goldmarkt/Dörfern veröffentlicht)
// überschrieben die viel vollere Repo-Welt -> Gebiete wirkten leer.
// Schutz: Cloud-Map nur übernehmen, wenn sie nicht deutlich ärmer ist
// als die mitgelieferte Map (Objekte/Regionen). Editor-Edits bleiben
// möglich, solange nicht ganze Gebiete fehlen.
const REPO_BASIS = new Map<string, { objekte: number; regionen: number }>();
for (const [id, text] of Object.entries(MAP_TEXTS)) {
  try { const m = JSON.parse(text); REPO_BASIS.set(id, { objekte: m.objects?.length ?? 0, regionen: m.regions?.length ?? 0 }); } catch { /* ignore */ }
}
function cloudMapPlausibel(id: string, json: string): boolean {
  const basis = REPO_BASIS.get(id); if (!basis) return true;
  try {
    const m = JSON.parse(json);
    const obj = m.objects?.length ?? 0, reg = m.regions?.length ?? 0;
    if (obj < basis.objekte - 250 || reg < basis.regionen - 2) {
      log.warn(`Cloud-Map „${id}“ verworfen: ${obj} Objekte/${reg} Regionen gegen Repo ${basis.objekte}/${basis.regionen} – alte Veröffentlichung, Repo-Welt bleibt (im Editor neu veröffentlichen).`);
      return false;
    }
  } catch { return false; }
  return true;
}

function weltCacheLaden(): void {
  for (const id of Object.keys(MAP_TEXTS)) {
    try {
      const raw = localStorage.getItem(WELT_CACHE_PREFIX + id);
      if (!raw) { bekannteWeltVersionen.set(id, null); continue; }
      const parsed = JSON.parse(raw) as { version?: unknown; json?: unknown };
      if (typeof parsed.version === 'number' && typeof parsed.json === 'string'
        && validateMap(JSON.parse(parsed.json)).ok && cloudMapPlausibel(id, parsed.json)) {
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
    if (!cloudMapPlausibel(id, geladen.json)) { neuere.delete(id); continue; }
    MAP_TEXTS[id] = geladen.json;
    weltCacheSpeichern(id, geladen);
  }
  const aktuelle = map ? neuere.get(map.id) : undefined;
  if (aktuelle && ready && !traveling && !benchmarkLaeuft) {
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

// Charakter-Slots (v1.6.1): 5 Charaktere pro Konto im Hauptmenü.
// Ohne Konto liegen dieselben 5 Slots lokal im Browser; mit Konto in
// Firestore spieler/<uid>. Altstände (nur ein Charakter) migrieren in
// Slot 1. Speichern nie vor dem Laden, sonst überschreibt ein frischer
// Charakter den gespeicherten.
let profilUid: string | null = null;
let profilBereit = false;
let speichernTimer: number | null = null;
const CHARAKTER_SLOTS_KEY = 'auralis-neu-charakter-slots-v1';
let charakterSlots: CharakterSlotsStand = (() => {
  try {
    const roh = localStorage.getItem(CHARAKTER_SLOTS_KEY);
    return (roh ? charakterSlotsLesen(JSON.parse(roh)) : null) ?? leereCharakterSlots();
  } catch { return leereCharakterSlots(); }
})();
let lokaleSlotsSicherung: CharakterSlotsStand | null = null;
let slotsQuelle: 'lokal' | 'cloud' = 'lokal';
let slotsInitialisiert = false;
let slotWechselLaeuft = false;
let pendingSlots: CharakterSlotsStand | null = null;

function charakterSnapshot(): CharakterStand {
  return {
    level: player.level, xp: player.xp, hp: Math.ceil(player.hp), maxHp: player.maxHp,
    gold: player.gold, mapId: map?.id ?? WELT_ID,
    x: player.pos.x, z: player.pos.z, yaw: player.yaw,
    quest: quests.serialize(),
    items: inventar.serialisieren(),
    lager: lager.serialisieren(),
    basis: bauen.serialisieren(), anpassung, v160: standV160Snapshot(),
  };
}

function frischerCharakterStand(): CharakterStand {
  const frischeQuests = new QuestSystem(ALLE_QUESTS, ALLE_LORE);
  const frischesLager = new LagerSystem();
  frischesLager.registriereHaus(BASIS_ID);
  return {
    level: 1, xp: 0, hp: 100, maxHp: 100, gold: 25,
    mapId: WELT_ID, x: 0, z: 42, yaw: Math.PI,
    quest: frischeQuests.serialize(),
    items: startInventar().serialisieren(),
    lager: frischesLager.serialisieren(),
    basis: {
      version: 1,
      grundstueck: { id: BASIS_ID, x: 86, z: 86, breite: 28, tiefe: 28, yaw: 0, hoehe: 0 },
      teile: [], naechsteId: 1,
    },
    anpassung: structuredClone(STANDARD_ANPASSUNG),
    v160: {
      name: 'Reisender', erstellungFertig: false, berufe: {},
      buffs: null, gilde: null, spielTag: 1, kapitelGesehen: [], endgame: null,
      kampf: new KampfSystem().serialisieren(),
    },
  };
}

function charakterSlotsAnzeigen(): void {
  hud.setCharakterSlots(
    charakterSlots.slots.map((slot) => slot ? {
      name: slot.name, level: slot.stand.level, gold: slot.stand.gold,
    } : { name: null }),
    charakterSlots.aktivIndex,
    slotsQuelle === 'cloud' ? '☁ Konto · online gespeichert' : '💾 Dieses Gerät',
  );
}

/** Laufenden Charakter in den aktiven Slot übernehmen (ohne Persistenz). */
function aktivenSlotSynchronisieren(): void {
  if (!slotsInitialisiert || benchmarkLaeuft) return;
  const i = charakterSlots.aktivIndex;
  const alt = charakterSlots.slots[i];
  // Leerer Slot bleibt leer, bis die Erstellung wirklich abgeschlossen
  // ist – bloßes Anklicken erzeugt noch keinen Charakter.
  if (!alt && !erstellungFertig) return;
  const jetzt = Date.now();
  charakterSlots.slots[i] = {
    id: alt?.id ?? `slot-${i + 1}-${jetzt.toString(36)}`,
    name: spielerName,
    erstelltAmMs: alt?.erstelltAmMs ?? jetzt,
    zuletztGespieltMs: jetzt,
    stand: charakterSnapshot(),
  };
}

function charakterSlotsPersistieren(): void {
  if (slotsQuelle === 'lokal') {
    try { localStorage.setItem(CHARAKTER_SLOTS_KEY, JSON.stringify(charakterSlots)); }
    catch (err) { log.warn(`Charakter-Slots lokal nicht gespeichert: ${String(err)}`); }
    return;
  }
  if (!cloud.user || !profilBereit) return;
  void cloud.charakterSlotsSpeichern(structuredClone(charakterSlots))
    .then(() => log.info('Cloud: Charakter-Slots gespeichert'))
    .catch((err: unknown) => log.warn(`Cloud: Charakter-Slots nicht gespeichert: ${String(err)}`));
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
  player.vy = 0; player.fly = false; player.swingT = -1; player.swingCooldown = 0;
  inventar = Inventar.deserialisieren(stand.items);
  anpassung = stand.anpassung
    ? anpassungLesen(stand.anpassung) : structuredClone(STANDARD_ANPASSUNG);
  if (stand.v160) standV160Anwenden(stand.v160);
  else {
    spielerName = 'Reisender'; erstellungFertig = true;
    kampf.laden(null);
    berufeStand = {}; gasthausBuffs = new GasthausBuffs();
    gildenStand = new GildenStand(); spielTag = 1; kapitelGesehen = new Set();
    endgameStand = new EndgameStand();
    hud.setBerufe(berufeStand);
  }
  spielerFigurNeu();
  for (const w of quests.laden(stand.quest)) log.warn(`Quest-Stand: ${w}`);
  quests.setLevel(player.level);
  // Fehlendes Lager/Basis heißt leer (neuer Charakter), nicht „alt behalten“.
  lager.laden(stand.lager ?? { version: 1, stadt: {}, haus: {} });
  lager.registriereHaus(BASIS_ID);
  bauen.laden(stand.basis ?? frischerCharakterStand().basis);
  bauKollisionAktualisieren();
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
  charakterSlotsAnzeigen();
}

async function slotStandAnwenden(index: number): Promise<void> {
  const slot = charakterSlots.slots[index];
  slotWechselLaeuft = true;
  try {
    await charakterAnwenden(slot ? structuredClone(slot.stand) : frischerCharakterStand());
    if (slot) spielerName = slot.name;
  } finally {
    slotWechselLaeuft = false;
  }
  charakterSlotsAnzeigen();
}

async function charakterSlotWaehlen(index: number): Promise<void> {
  if (!ready || slotWechselLaeuft || index < 0 || index >= 5) return;
  if (index === charakterSlots.aktivIndex && slotsInitialisiert) {
    hud.toast(charakterSlots.slots[index]
      ? `🧍 ${charakterSlots.slots[index]!.name} ist schon gewählt.`
      : '🧍 Leerer Slot gewählt – „Spielen“ erstellt den Charakter.');
    return;
  }
  aktivenSlotSynchronisieren();
  charakterSlots.aktivIndex = index;
  charakterSlotsPersistieren();
  await slotStandAnwenden(index);
  const slot = charakterSlots.slots[index];
  hud.toast(slot
    ? `🧍 Charakter gewählt: ${slot.name} (Stufe ${slot.stand.level})`
    : `🧍 Slot ${index + 1} leer – „Spielen“ erstellt einen neuen Charakter.`);
  log.info(`Charakter-Slot ${index + 1} gewählt (${slot?.name ?? 'leer'})`);
}

async function charakterSlotLoeschen(index: number): Promise<void> {
  const slot = charakterSlots.slots[index];
  if (!slot || slotWechselLaeuft) return;
  if (!window.confirm(
    `Charakter „${slot.name}“ (Stufe ${slot.stand.level}) wirklich endgültig löschen?\n\n`
    + 'Inventar, Quests, Lager und Basis dieses Charakters sind dann weg. '
    + 'Die anderen Slots bleiben erhalten.')) return;
  const warAktiv = index === charakterSlots.aktivIndex;
  charakterSlots.slots[index] = null;
  if (warAktiv) {
    const naechster = charakterSlots.slots.findIndex((s) => s !== null);
    charakterSlots.aktivIndex = naechster >= 0 ? naechster : index;
  }
  charakterSlotsPersistieren();
  if (warAktiv) await slotStandAnwenden(charakterSlots.aktivIndex);
  charakterSlotsAnzeigen();
  hud.toast(`🗑 Charakter „${slot.name}“ gelöscht. Slot ${index + 1} ist wieder frei.`);
  log.info(`Charakter-Slot ${index + 1} gelöscht (${slot.name})`);
}

function charakterSpeichernBald(): void {
  // Benchmark verändert Position/Zeit nur zum Messen: nie speichern.
  if (benchmarkLaeuft || slotWechselLaeuft || !slotsInitialisiert) return;
  if (slotsQuelle === 'cloud' && (!cloud.user || !profilBereit)) return;
  if (speichernTimer !== null) window.clearTimeout(speichernTimer);
  speichernTimer = window.setTimeout(() => {
    speichernTimer = null;
    aktivenSlotSynchronisieren();
    charakterSlotsPersistieren();
    charakterSlotsAnzeigen();
  }, 2500);
}

async function slotsUebernehmen(
  slots: CharakterSlotsStand, quelle: 'lokal' | 'cloud',
): Promise<void> {
  charakterSlots = slots;
  slotsQuelle = quelle;
  slotsInitialisiert = true;
  await slotStandAnwenden(charakterSlots.aktivIndex);
  charakterSlotsPersistieren();
}

const login = loginBox((user) => {
  if (!user) {
    const warCloud = slotsQuelle === 'cloud';
    profilUid = null;
    profilBereit = false;
    pendingSlots = null;
    if (warCloud && lokaleSlotsSicherung) {
      const lokal = lokaleSlotsSicherung;
      lokaleSlotsSicherung = null;
      if (ready) void slotsUebernehmen(lokal, 'lokal');
      else { charakterSlots = lokal; slotsQuelle = 'lokal'; charakterSlotsAnzeigen(); }
    }
    return;
  }
  if (profilUid === user.uid) return;
  profilUid = user.uid;
  profilBereit = false;
  void (async () => {
    const cloudSlots = await cloud.charakterSlotsLaden();
    if (profilUid !== user.uid) return;
    // Lokale Slots sichern, damit Abmelden wieder zu ihnen zurückführt.
    if (slotsQuelle === 'lokal') {
      aktivenSlotSynchronisieren();
      lokaleSlotsSicherung = structuredClone(charakterSlots);
    }
    // Neues Konto: vorhandene lokale Charaktere ins Konto übernehmen,
    // statt sie zu verstecken oder zu überschreiben.
    const slots = cloudSlots ?? structuredClone(charakterSlots);
    if (!ready) {
      pendingSlots = slots;
      charakterSlots = slots;
      slotsQuelle = 'cloud';
      charakterSlotsAnzeigen();
      return;
    }
    await slotsUebernehmen(slots, 'cloud');
    profilBereit = true;
    charakterSlotsPersistieren();
    const aktiv = charakterSlots.slots[charakterSlots.aktivIndex];
    hud.toast(cloudSlots
      ? `☁ Konto-Charaktere geladen${aktiv ? `: ${aktiv.name}, Stufe ${aktiv.stand.level}` : ''}`
      : '☁ Neues Konto: deine Charaktere werden ab jetzt online gespeichert.');
    log.info(`Cloud: Charakter-Slots ${cloudSlots ? 'geladen' : 'neu angelegt'} `
      + `(${charakterSlots.slots.filter(Boolean).length}/5 belegt)`);
  })();
});
hud.menuLoginSlot.appendChild(login.element);
charakterSlotsAnzeigen();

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

function teleport(x: number, z: number, animiert = true): void {
  if (animiert && started) {
    spielerAktion.trigger('teleport', AKTIONS_DAUER.teleport, 6);
    effekte.teleportGlitzer(player.pos.clone().add(new THREE.Vector3(0, 0.4, 0)));
  }
  player.pos.x = x; player.pos.z = z;
  player.pos.y = terrain ? terrain.groundAt(x, z) : 0;
  player.flyY = player.pos.y;
  player.vy = 0;
  chunks.updateVisibility(player.pos);
  if (animiert && started) effekte.teleportGlitzer(player.pos.clone().add(new THREE.Vector3(0, 0.4, 0)));
  if (map?.id === WELT_ID) for (const e of quests.onOrt(aktuelleRegion())) questEreignis(e);
}

function npcStyle(def: MapNpc): FigureStyle { return npcAussehen(def.name, def.kind); }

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
  if (name.toLowerCase().includes('hund')) return makeDog();
  if (name.includes('Schaf')) return makeSheep();
  return makeDog(); // unbekanntes Hoftier nie wieder als Schaf tarnen
}

// Route des fahrenden Händlers: Salzbucht → Grauwacht → Eichenwald und zurück
// (entlang Salzstraße/Hauptstraße/Waldweg, Halt an den Enden und in der Stadt).
const HAENDLER_ROUTE: [number, number][] = [
  [-45, -536], [-34, -480], [-8, -395], [20, -300], [-16, -185], [0, -66],
  [0, 0], [0, 60], [14, 165], [-24, 262], [18, 345], [-6, 470], [10, 600], [0, 700],
];
const HAENDLER_HALTE = new Set([0, 6, 13]);

// Hindernis-Kreise für patrolZiel/heimatKorrigieren (npc-ziele.ts):
// Kreise direkt, Boxen als umschreibender Kreis.
function hindernisKreise(): HindernisKreis[] {
  if (!collision) return [];
  return [
    ...collision.colliders.map((c) => ({ x: c.x, z: c.z, r: c.r })),
    ...collision.boxes.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.hw, b.hd) })),
  ];
}
let hindernisseCache: HindernisKreis[] = [];

// KI (Strand C, engine/ki.ts): nur Wesen in Spielernähe registriert
// (Separation bleibt billig), Entscheidungen je Logik-Schritt.
const ki = new KiSystem({
  frei: (x, z) => {
    if (!collision) return true;
    const probe = new THREE.Vector3(x, player.pos.y, z);
    const vorher = probe.clone();
    collision.resolve(probe, 0.4);
    return probe.distanceTo(vorher) < 0.12;
  },
});
const kiRegistriert = new Set<string>();
let kiSyncT = 0;
const kiEntscheidungen = new Map<string, ReturnType<KiSystem['update']>[number]>();
function kiIdVon(n: RuntimeNpc): string {
  if (!n.kiId) n.kiId = `${n.def.name}@${Math.round(n.home.x)},${Math.round(n.home.z)}#${npcs.indexOf(n)}`;
  return n.kiId;
}
function kiSync(dt: number): void {
  kiSyncT -= dt;
  if (kiSyncT > 0) return;
  kiSyncT = 0.5;
  for (const n of npcs) {
    const id = kiIdVon(n);
    const nah = n.alive && !n.cart && (n.def.patrol ?? 0) > 0
      && n.pos.distanceTo(player.pos) < 110;
    if (nah && !kiRegistriert.has(id)) {
      kiRegistriert.add(id);
      ki.registriere({
        id, name: n.def.name,
        art: n.def.kind === 'gegner' ? 'gegner' : n.def.kind === 'tier' ? 'tier' : 'npc',
        home: { x: n.home.x, z: n.home.z },
        radius: Math.max(6, n.def.patrol ?? 10),
        tempo: n.def.kind === 'tier' ? 1.1 : 1.7,
        fluchtTempo: n.def.kind === 'gegner'
          ? (n.def.name.toLowerCase().includes('wolf') ? 4.4 : 3.6) : undefined,
        gruppe: n.def.kind === 'gegner'
          ? `rudel-${Math.round(n.home.x / 60)},${Math.round(n.home.z / 60)}` : undefined,
      }, { x: n.pos.x, z: n.pos.z });
    } else if (!nah && kiRegistriert.has(id)) {
      kiRegistriert.delete(id);
      ki.entferne(id);
    }
  }
}
function kiSchritt(dt: number): void {
  kiSync(dt);
  for (const n of npcs) {
    if (kiRegistriert.has(kiIdVon(n))) {
      ki.melde(kiIdVon(n), { x: n.pos.x, z: n.pos.z }, n.maxHp > 0 ? n.hp / n.maxHp : 1);
    }
  }
  kiEntscheidungen.clear();
  if (kiRegistriert.size === 0) return;
  for (const e of ki.update(dt, {
    spieler: { x: player.pos.x, z: player.pos.z },
    spielerLebt: started && player.hp > 0,
    stunde: wetter.stunde,
  })) {
    kiEntscheidungen.set(e.id, e);
    for (const ev of e.ereignisse) {
      const n = npcs.find((x) => kiIdVon(x) === e.id);
      if (!n) continue;
      if (ev.art === 'heim-teleport') {
        n.pos.copy(n.home); n.target.copy(n.home);
        log.warn(`KI: ${ev.text}`);
      } else if (ev.art === 'gruss' && started) {
        // v1.7.0: Kein Gruß-Geplapper mehr (weder Stimme noch Toast) –
        // NPC nickt nur kurz. Sprechen nur Questgeber/Hauptstory.
        n.sprechenT = 1.2;
      } else if (ev.art === 'rudel-ruf' || ev.art === 'alarm') {
        log.info(`KI: ${ev.text}`);
      }
    }
  }
}

// Welt-Ereignisse (Strand A): Requisiten + Zusatz-NPCs spawnen/entfernen.
const ereignisGruppen = new Map<string, THREE.Group>();
function ereignisSpawnen(def: EreignisDef, startTag: number): void {
  const key = `${def.id}@${startTag}`;
  if (ereignisGruppen.has(key) || !terrain || map?.id !== WELT_ID) return;
  const gruppe = new THREE.Group();
  for (const r of def.requisiten) {
    if (!CATALOG[r.typ]) { log.warn(`Ereignis ${def.id}: Requisit-Typ unbekannt: ${r.typ}`); continue; }
    const x = def.x + r.dx, z = def.z + r.dz;
    const teil = new THREE.Group();
    for (const part of buildGeometry(r.typ)) {
      let mat: THREE.Material;
      try { mat = loader.material(part.materialKey); }
      catch { mat = loader.material('plain'); }
      const mesh = new THREE.Mesh(part.geometry.clone(), mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      teil.add(mesh);
    }
    teil.position.set(x, terrain.groundAt(x, z), z);
    teil.rotation.y = r.ry ?? 0;
    teil.scale.setScalar(r.s ?? 1);
    gruppe.add(teil);
    if (r.typ === 'lagerfeuer') {
      lichtQuellen.push({ x, y: terrain.groundAt(x, z) + 1.4, z, farbe: 0xff8c3a, feuer: true });
      nachtlichtPool.setQuellen(lichtQuellen);
    }
  }
  scene.add(gruppe);
  ereignisGruppen.set(key, gruppe);
  for (const en of def.npcs) {
    const npcDef = {
      name: en.name, kind: en.kind, level: en.level,
      x: def.x + en.dx, z: def.z + en.dz, ry: Math.random() * Math.PI * 2,
      patrol: en.patrol,
    } as MapNpc;
    const rt = npcErstellen(npcDef, terrain, true);
    rt.ereignisId = key;
  }
  log.info(`Ereignis aktiv: ${def.name} (${def.requisiten.length} Requisiten, ${def.npcs.length} NPCs)`);
}
function ereignisEntfernen(def: EreignisDef, startTag: number): void {
  const key = `${def.id}@${startTag}`;
  const gruppe = ereignisGruppen.get(key);
  if (gruppe) { scene.remove(gruppe); disposeFigure(gruppe); ereignisGruppen.delete(key); }
  for (let i = npcs.length - 1; i >= 0; i--) {
    if (npcs[i].ereignisId === key) {
      scene.remove(npcs[i].group); disposeFigure(npcs[i].group); npcs[i].hpBar.dispose();
      ki.entferne(kiIdVon(npcs[i])); kiRegistriert.delete(kiIdVon(npcs[i]));
      npcs.splice(i, 1);
    }
  }
  log.info(`Ereignis vorbei: ${def.name} (Requisiten/NPCs entfernt)`);
}
let weltTickT = 0;
let letzteStunde = -1;
function weltTick(dt: number): void {
  if (!map || benchmarkLaeuft) return;
  // Spieltag zählt bei Mitternachts-Übergang der Spieluhr.
  if (letzteStunde >= 0 && wetter.stunde < letzteStunde - 12) {
    spielTag++;
    const rang = gildenStand.rangPruefen(spielerName, spielTag);
    hud.toast(`🌅 Tag ${spielTag} in Auralis${rang === 'mitglied' ? ' · Du bist jetzt Gilden-Mitglied!' : ''}`);
    log.info(`Neuer Spieltag: ${spielTag}`);
    standV160Speichern();
  }
  letzteStunde = wetter.stunde;
  // Gasthaus-Buffs ticken in Spielminuten (Tageslänge aus Einstellungen).
  if (started && !paused) {
    const spielMinuten = dt * (24 * 60) / (Math.max(5, hud.einstellungen.tageslaenge) * 60);
    for (const label of gasthausBuffs.tick(spielMinuten)) {
      hud.toast(`🍺 Buff „${label}“ ist ausgelaufen.`);
      updateStatsHud(); standV160Speichern();
    }
  }
  endgameTick(dt); // Strang 4: Weltbosse/Raid/Arena/Krieg (jeden Frame)
  weltTickT -= dt;
  if (weltTickT > 0) return;
  weltTickT = 1;
  if (map.id !== WELT_ID) { ereignisNachtBoost = 0; return; }
  for (const w of weltEreignisse.tick(spielTag, wetter.stunde)) {
    if (started) hud.toast(w.def.meldung[w.phase]);
    log.info(`Ereignis ${w.def.name}: Phase ${w.phase} (Tag ${w.startTag})`);
    if (w.phase === 'aktiv' || w.phase === 'abklingend') ereignisSpawnen(w.def, w.startTag);
    if (w.phase === 'vorbei') ereignisEntfernen(w.def, w.startTag);
    if (w.phase === 'aktiv' && w.def.stimmung?.wetter && started
      && (w.def.region === 'welt' || w.def.region === aktuelleRegion())) {
      wetter.setWeather(w.def.stimmung.wetter);
      hud.setWetterState(wetter.automatik, wetter.wetter);
    }
  }
  ereignisNachtBoost = weltEreignisse.sichtbare()
    .reduce((s, e) => s + (e.def.stimmung?.nachtBoost ?? 0), 0);
}
function npcErstellen(def: MapNpc, terr: Terrain, ambientFlag = false): RuntimeNpc {
  const group = new THREE.Group();
  let fig: Figure | null = null;
  let creature: Creature | null = null;
  if (def.kind === 'tier') {
    creature = tierFigur(def.name);
    group.add(creature.group);
  } else if (def.kind === 'gegner' && /skelett|bandit|räuber|kultist|priester|grabwächter|sethos|morvain|malachar|roderik|lene/.test(def.name.toLowerCase())) {
    // ACHTUNG (HF-5): Namen wie „Waldwolf/Strandräuber/Aschenkultist“
    // enthalten das Stichwort KLEIN – includes('Wolf') war immer false,
    // fast alle Gegner fielen auf makeRat() zurück (Ronnys „Mäuse“).
    // Deshalb hier und unten nur noch Kleinschreibung prüfen.
    const nm = def.name.toLowerCase();
    fig = /sethos|morvain/.test(nm) ? makeSkeleton('boss')
      : nm.includes('skelett') && nm.includes('priester') ? makeSkeleton('priester')
      : nm.includes('skelett') || nm.includes('grabwächter') ? makeSkeleton()
      : nm.includes('malachar') ? makeKultist('boss')
      : nm.includes('aschenkultist') ? makeKultist('aschen')
      : nm.includes('kultist') || nm.includes('priester') ? makeKultist()
      : nm.includes('roderik') ? makeBandit(npcStyle(def), 'boss')
      : nm.includes('hauptmann') ? makeBandit(npcStyle(def), 'hauptmann')
      : nm.includes('lene') ? makeBandit(npcStyle(def), 'diebin')
      : nm.includes('strand') ? makeBandit(npcStyle(def), 'strand')
      : nm.includes('räuber') ? makeBandit(npcStyle(def), 'raeuber')
      : makeBandit(npcStyle(def));
    group.add(fig.group);
  } else if (def.kind === 'gegner') {
    const nm = def.name.toLowerCase();
    creature = nm.includes('wolf') ? makeWolf(
        nm.includes('frost') ? 'weiss'
        : nm.includes('schatten') ? 'schwarz'
        : nm.includes('eichen') ? 'braun' : 'grau')
      : nm.includes('keiler') ? makeBoar('keiler')
      : nm.includes('wildschwein') ? makeBoar()
      : nm.includes('arachna') ? makeSpider('boss')
      : nm.includes('grabspinne') ? makeSpider('grab')
      : nm.includes('waldspinne') ? makeSpider('wald')
      : nm.includes('sumpfspinne') ? makeSpider('sumpf')
      : nm.includes('spinne') ? makeSpider()
      : nm.includes('salzmutter') ? makeGeist('boss')
      : nm.includes('salzgeist') ? makeGeist('salz')
      : nm.includes('eisgeist') ? makeGeist('eis')
      : nm.includes('geist') ? makeGeist('glut')
      : nm.includes('pyroth') ? makeElementar('boss')
      : nm.includes('ymir') ? makeElementar('frostriese')
      : nm.includes('elementar') ? makeElementar()
      : nm.includes('bestie') ? makeBestie()
      : nm.includes('groll') ? makeRat('boss')
      : nm.includes('kanal') ? makeRat('kanal')
      : nm.includes('seuchen') ? makeRat('seuche')
      : makeRat();
    // Leitwolf = Rudelführer, deutlich größer als das Rudel (v1.1.3)
    if (nm.includes('leitwolf')) creature.group.scale.setScalar(1.28);
    group.add(creature.group);
  } else {
    fig = makeFigure(npcStyle(def));
    group.add(fig.group);
  }
  const nameColor = def.kind === 'gegner' ? '#ff9a8a'
    : def.kind === 'questgeber' ? '#ffd75e' : def.kind === 'tier' ? '#d8d3c8' : '#ffffff';
  const mark = quests.npcMarkierung(def.name);
  const label = mark === 'verfuegbar' ? `❗ ${def.name}` : mark === 'abgabe' ? `❓ ${def.name}` : def.name;
  const sprite = makeNameSprite(label, nameColor);
  const bbox = new THREE.Box3().setFromObject(group);
  sprite.position.y = Math.max(1.25, (isFinite(bbox.max.y) ? bbox.max.y : 2) + 0.45);
  group.add(sprite);
  const hpBar = new HpBar();
  hpBar.sprite.position.y = sprite.position.y - 0.42;
  group.add(hpBar.sprite);

  if (ambientFlag && hindernisseCache.length) {
    const frei = heimatKorrigieren({ x: def.x, z: def.z }, hindernisseCache);
    def.x = frei.x; def.z = frei.z;
  }
  const y = terr.groundAt(def.x, def.z); // Kai/Deck/Steg zählen als Boden
  const pos = new THREE.Vector3(def.x, y, def.z);
  group.traverse((o) => { o.castShadow = false; });
  group.position.copy(pos);
  group.rotation.y = def.ry;
  scene.add(group);
  const bossFaktor = /Boss|Hauptmann|Leitwolf|Malachar|Morvain|Salzmutter|Pyroth|Ymir|Arachna|Sethos|Groll|Roderik|Lene/.test(def.name) ? 6 : 1;
  const maxHp = def.kind !== 'gegner' ? 999
    : Math.round((34 + (def.level ?? 1) * 14) * bossFaktor);
  const rt: RuntimeNpc = {
    def, group, fig, creature, pos, home: pos.clone(), target: pos.clone(),
    yaw: def.ry, hp: maxHp, maxHp, alive: true, respawnT: 0,
    waitT: Math.random() * 3, attackCd: 0, speedNow: 0, hpBar,
  };
  npcs.push(rt);
  if (def.name.includes('Fahrender Händler')) {
    rt.cart = makeCart();
    rt.horse = makeHorse(0x6b4a2f, false);
    rt.routeIdx = 0; rt.routeDir = 1; rt.routeWait = 0;
    scene.add(rt.cart.group); scene.add(rt.horse.group);
    log.info('Fahrender Händler Korbin fährt seine Route Stadt ↔ Wald ↔ Hafen');
  }
  return rt;
}
function spawnNpcs(m: GameMap, terr: Terrain): void {
  // v1.1.0 Leben Max: Ambient-Bürger/Arbeiter/Tiere in Städten & Dörfern
  // (nur Anzeige/Alltag, keine Quest-/Map-Daten – Editor-Map bleibt rein).
  const ambient: MapNpc[] = [];
  if ((m.regions ?? []).some((r) => r.id === 'hafen')) {
    const orte: [string, number, number, number, number][] = [
      // Rolle, x, z, Anzahl, Patrol-Radius
      ['Bürgerin', 0, 6, 5, 16], ['Bürger', -14, 26, 4, 14], ['Marktfrau', 16, -8, 3, 10],
      ['Arbeiter', 8, 48, 3, 18], ['Bürgerin', -30, -30, 3, 15], ['Wache', 0, 72, 2, 12],
      ['Hafenarbeiter', -58, -545, 4, 22], ['Matrose', -66, -590, 3, 14],
      ['Fischer', -40, -640, 3, 16], ['Bürger', 30, -560, 3, 18],
      ['Händlergehilfe', 520, -38, 5, 20], ['Bürgerin', 492, -12, 3, 16],
      ['Arbeiter', 548, -66, 3, 18], ['Fischer', 164, -625, 3, 16],
      ['Bergmann', 560, 408, 3, 16], ['Holzfäller', -430, 561, 3, 18],
      ['Bürger', 0, 585, 2, 14],
    ];
    const namen = ['Marta','Jonas','Lena','Finn','Greta','Paul','Rosa','Emil','Ida','Otto','Clara','Hugo','Alma','Ben','Frieda','Karl','Luise','Anton','Emma','Wilhelm','Selma','Bruno','Agnes','Fritz','Hedwig','Ernst','Minna','Georg','Bertha','Ludwig','Johanna','August','Elise','Heinrich','Mathilde','Walter','Gertrud','Albert','Olga','Rudolf','Irma','Theodor','Paula','Max','Anna','Leopold','Sophie','Richard','Clara','Oskar','Lotte','Erich','Martha','Kurt','Else','Alfred','Helene','Werner','Dora','Hermann'];
    let ni = 0;
    for (const [rolle, x, z, n, patrol] of orte) {
      for (let i = 0; i < n; i++) {
        const a = (i / Math.max(1, n)) * Math.PI * 2 + x * 0.01;
        ambient.push({
          name: `${rolle} ${namen[ni++ % namen.length]}`,
          kind: rolle === 'Wache' ? 'wache' : 'haendler',
          x: x + Math.sin(a) * (4 + (i % 3) * 3.5),
          z: z + Math.cos(a) * (4 + (i % 3) * 3.5),
          ry: a + Math.PI, patrol,
        } as MapNpc);
      }
    }
    // v1.1.0: Gegner-Dichte massiv hoch – Rudel & Lager in allen Regionen,
    // weg von Stadtzentren, mit Patrol + Level nach Entfernung/Schwierigkeit.
    const zonen: [string, number, number, number, number, number][] = [
      // Name, x, z, Anzahl, Level, Patrol
      ['Eichenwolf', -40, 520, 5, 3, 26], ['Eichenwolf', 90, 610, 5, 4, 28],
      ['Waldwolf', -150, 470, 4, 3, 30], ['Schattenwolf', 170, 700, 4, 6, 26],
      ['Leitwolf', -90, 690, 1, 7, 20], ['Wildschwein', 60, 430, 4, 3, 20],
      ['Keiler', -190, 600, 3, 5, 22], ['Waldspinne', 130, 520, 4, 5, 16],
      ['Bandit', 210, 640, 4, 6, 18], ['Räuber', -240, 380, 4, 4, 20],
      ['Strandräuber', -70, -700, 4, 5, 22], ['Strandräuber', 90, -680, 4, 5, 20],
      ['Skelettkrieger', 300, -190, 4, 7, 18], ['Grabspinne', -180, -280, 4, 6, 16],
      ['Grabräuber', 250, -260, 3, 7, 18], ['Bandit', 380, -80, 4, 6, 22],
      ['Räuber', 440, 60, 4, 7, 20], ['Schattenwolf', 620, 220, 4, 9, 28],
      ['Frostwolf', 640, 470, 4, 10, 26], ['Bandit', 500, 300, 4, 8, 20],
      ['Waldspinne', -520, 480, 4, 8, 18], ['Eichenwolf', -560, 650, 5, 8, 28],
      ['Wildschwein', -380, 700, 4, 6, 22], ['Skelettkrieger', -320, -60, 4, 6, 18],
      ['Aschenkultist', 180, -420, 4, 8, 18], ['Sumpfspinne', 240, -520, 4, 7, 16],
      ['Keiler', 300, 180, 3, 5, 20], ['Waldwolf', -280, 180, 4, 4, 26],
      ['Bandit', 120, 260, 3, 4, 16], ['Eichenwolf', -120, 300, 4, 3, 24],
    ];
    for (const [name, x, z, n, level, patrol] of zonen) {
      for (let i = 0; i < n; i++) {
        const a = (i / Math.max(1, n)) * Math.PI * 2 + z * 0.013;
        ambient.push({
          name, kind: 'gegner', level,
          x: x + Math.sin(a) * (3 + (i % 4) * 2.6),
          z: z + Math.cos(a) * (3 + (i % 4) * 2.6),
          ry: a, patrol,
        } as MapNpc);
      }
    }
    for (const [name, x, z] of [
      ['Huhn', -18, 18], ['Huhn', 22, 30], ['Katze', 6, -18], ['Hund', -8, 42],
      ['Ziege', -36, 8], ['Huhn', -52, -560], ['Katze', 512, -30], ['Hund', 532, -52],
      ['Huhn', 158, -618], ['Katze', 554, 400], ['Hund', -424, 552],
    ] as const) {
      ambient.push({ name, kind: 'tier', x, z, ry: x, patrol: 7 } as MapNpc);
    }
  }
  hindernisseCache = hindernisKreise();
  for (const def of m.npcs) npcErstellen(def, terr, false);
  for (const def of ambient) npcErstellen(def, terr, true);
}

function spawnPortals(m: GameMap, terr: Terrain): void {
  for (const def of m.portals) {
    const group = new THREE.Group();
    const y = terr.heightAt(def.x, def.z);
    group.position.set(def.x, y, def.z);
    group.rotation.y = def.ry;
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x342a4a, emissive: 0x4a3e66, emissiveIntensity: 0.4, roughness: 0.4,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.13, 10, 28), ringMat);
    ring.position.y = 1.7;
    group.add(ring);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.28, 28),
      new THREE.MeshBasicMaterial({ color: 0x554a72, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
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
  endgameWeltGeraeumt(); // Strang 4: Boss-/Arena-/Krieg-Referenzen lösen
  for (const n of npcs) {
    scene.remove(n.group); disposeFigure(n.group); n.hpBar.dispose();
    if (n.cart) { scene.remove(n.cart.group); disposeFigure(n.cart.group); }
    if (n.horse) { scene.remove(n.horse.group); disposeFigure(n.horse.group); }
  }
  lichtQuellen = [];
  nachtlichtPool.setQuellen([]);
  for (const [key, gruppe] of ereignisGruppen) {
    scene.remove(gruppe); disposeFigure(gruppe); void key;
  }
  ereignisGruppen.clear();
  ki.leeren(); kiRegistriert.clear(); kiEntscheidungen.clear();
  npcs = [];
  for (const p of portalVisuals) { scene.remove(p.group); disposeFigure(p.group); }
  portalVisuals = [];
  for (const l of mapLights) scene.remove(l);
  mapLights = [];
  leben.stoppen();
  loot.leeren();
  sammeln.dispose();
  chunks.dispose();
  if (terrain?.mesh) scene.remove(terrain.mesh);
  terrain?.dispose();
  terrain = null;
}

// ---------- Map laden / wechseln ----------
async function loadMap(id: string, arrivalPortalId?: string): Promise<void> {
  const text = MAP_TEXTS[id];
  if (!text) throw new Error(`Map unbekannt: ${id}`);
  // Phasen-Timing ins Log (Ladezeit-Diagnose): Cloud steht beim Boot,
  // hier Texturen/Terrain+Splat/Chunks/NPCs/Leben. Überlappte Phasen
  // sind als solche markiert – die Summe ist deshalb größer als die
  // Wanduhr-Gesamtzeit, genau das ist der Gewinn.
  const tGesamt = performance.now();
  const phasen: string[] = [];
  const sek = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
  let tPhase = performance.now();
  const phase = (name: string) => {
    phasen.push(`${name} ${sek(performance.now() - tPhase)}`);
    tPhase = performance.now();
  };
  hud.weltAufbauFortschritt(`Map „${id}“ wird geladen …`, 0.05);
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
  const terrainFuerKollision = terrain;
  collision = new CollisionWorld(map, (x, z) => terrainFuerKollision.heightAt(x, z));
  const arrival = arrivalPortalId ? map.portals.find((p) => p.id === arrivalPortalId) : undefined;
  phase('Vorbereitung');

  const sets = [...new Set<string>([map.terrain.texture,
    ...textureSetsForTypes(map.objects.map((o) => o.type)),
    ...textureSetsForTypes(EREIGNISSE.flatMap((e) => e.requisiten.map((r) => r.typ))),
    // Wege + Flora-Streuung + Baumkronen (moss) immer mitladen
    'cobble', 'dirt', 'sand', 'moss', 'stone', 'grass', 'felsboden'])];
  // Texturen: alle Sets PARALLEL statt nacheinander (vorher lud loadSets
  // Set für Set, der KTX2-Worker-Pool lag die meiste Zeit brach). Die
  // Spezial-Materialien (plain/flora/…) legt der erste fertige Aufruf
  // synchron an, die anderen sehen sie dann schon – kein Wettlauf.
  const tTex = performance.now();
  let texMs = 0, texFertig = 0;
  const texPromise = Promise.all(sets.map((set) => loader.loadSets([set]).then(() => {
    texFertig++;
    hud.weltAufbauFortschritt(`Texturen (${texFertig}/${sets.length} Sets)`,
      0.1 + 0.55 * (texFertig / sets.length));
  }))).then(() => { texMs = performance.now() - tTex; });
  texPromise.catch(() => { /* Fehler kommt beim await unten hoch */ });

  // CPU-Arbeit, die keine Texturen braucht, läuft WÄHREND die Texturen
  // laden (Netz + Transcode-Worker) statt danach: Splat, Terrain-Mesh
  // (Material wird nach dem Laden getauscht), Flora-Streuung, NPCs.
  // Zwischen den Blöcken kurz Luft holen, damit fertige KTX2-Worker
  // ihre nächsten Aufträge bekommen (Dispatch läuft über den Haupt-Thread).
  const luftHolen = () => new Promise((r) => setTimeout(r, 0));
  computeSplatVorab(map, terrain);
  const platzhalter = new THREE.MeshStandardMaterial();
  const terrMesh = terrain.buildMesh(platzhalter);
  scene.add(terrMesh);
  phase('Terrain+Splat (überlappt)');
  await luftHolen();
  floraSpotsVorab(map, terrain, chunks.floraDichte);
  phase('Flora-Streuung (überlappt)');
  await luftHolen();
  spawnNpcs(map, terrain);
  spawnPortals(map, terrain);
  phase('NPCs (überlappt)');
  await luftHolen();

  await texPromise;
  phasen.push(`Texturen ${sek(texMs)} (parallel, überlappt)`);
  tPhase = performance.now();
  hud.weltAufbauFortschritt('Welt wird gebaut …', 0.88);
  const terrMat = loader.terrainMaterial(map, terrain);
  terrMesh.traverse((o) => { if (o instanceof THREE.Mesh) o.material = terrMat; });
  platzhalter.dispose();
  // Chunks: Zellen um die Ankunft synchron (Sichtweite + Reserve),
  // Rest streamt in Zeitscheiben nach (siehe world/chunks.ts).
  const chunkStart = performance.now();
  chunks.build(map, terrain, {
    x: arrival?.x ?? map.spawn.x,
    z: arrival?.z ?? map.spawn.z,
    streamen: map.size > 500,
    onFertig: () => {
      const cs = chunks.stats();
      log.info(`Chunks komplett: ${cs.cells}/${cs.zellenGesamt} Zellen, ${chunks.floraCount} Flora-Büschel, ` +
        `${cs.mergedMeshes} gemergte Meshes (${sek(performance.now() - chunkStart)} von Baustart bis letzte Zelle)`);
    },
  });
  phase(chunks.ausstehend > 0 ? 'Chunks Priorität' : 'Chunks');
  leben.starten(map, terrain);
  phase('Leben');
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
      .map((o) => ({ x: o.x, y: terrain!.heightAt(o.x, o.z) + 3.2, z: o.z, farbe: 0xffb84d,
        feuer: o.type === 'fackelstaender' })),
    ...map.objects.filter((o) => o.type === 'kai')
      .map((o) => ({ x: o.x + Math.cos(o.ry) * 2.6 * o.s, y: terrain!.heightAt(o.x, o.z) + 4.2 * o.s,
        z: o.z - Math.sin(o.ry) * 2.6 * o.s, farbe: 0xffc98a })),
    ...map.objects.filter((o) => o.type === 'lagerfeuer' || o.type === 'lager-zeltplatz')
      .map((o) => ({ x: o.x, y: terrain!.heightAt(o.x, o.z) + 1.4, z: o.z, farbe: 0xff8c3a, feuer: true })),
    ...map.objects.filter((o) => o.type === 'teleporter')
      .map((o) => ({ x: o.x, y: terrain!.heightAt(o.x, o.z) + 2.4, z: o.z, farbe: 0x9a7bff })),
    ...map.portals.map((pt) => ({ x: pt.x, y: terrain!.heightAt(pt.x, pt.z) + 1.8, z: pt.z, farbe: 0x7a62a8 })),
  ];
  nachtlichtPool.setQuellen(lichtQuellen);
  // Sichtbare Ereignisse nach Map-Wechsel wieder aufbauen (Requisiten).
  if (map.id === WELT_ID) {
    for (const e of weltEreignisse.sichtbare()) ereignisSpawnen(e.def, e.startTag);
  }
  // PBR-Modelle: Platzierungen aus dieser Map (v1.7.1, auch Dungeon).
  // Laden startet erst, wenn das Chunk-Streaming durch ist (visTimer
  // unten) – sonst hungert das glTF-Parsen hinter den Merge-
  // Zeitscheiben (VM-Befund v1.7.0).
  pbrModelle.setzeMap(map);
  pbrModelle.gruppe.visible = pbrModelle.anzahl > 0;

  // Umgebung je Map: Keller = dunkel mit Laternenlicht, Wetter aus.
  // Draußen steuert das WetterSystem Sonne/Himmel/Nebel (Tag/Nacht).
  const dark = istDungeon(map.id);
  sammeln.spawnAusMap(map, { hoeheBei: (x, z) => terrain!.heightAt(x, z) });
  if (map.id === WELT_ID) {
    bauen.setGrundstueck({ id: BASIS_ID, x: 86, z: 86, breite: 28, tiefe: 28, yaw: 0, hoehe: terrain.heightAt(86, 86) });
    bauKollisionAktualisieren();
  }
  for (const e of quests.onOrt(map.id === WELT_ID ? aktuelleRegion() : map.id)) questEreignis(e);
  wetter.setAktiv(!dark);
  effekte.setAktiv(!dark);
  if (dark) {
    const vulkan = map.id === 'aschenreich' || map.id === 'aschenkern';
    scene.background = new THREE.Color(vulkan ? 0x2a120c : 0x241c16);
    scene.fog = new THREE.Fog(vulkan ? 0x2a120c : 0x241c16, 42, 160);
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
  camDist = dark && map.id !== 'aschenreich' ? Math.min(6.5, kameraStandard) : kameraStandard;
  lastTravelAt = performance.now();

  // Spieler platzieren: exakt am Zielportal (2,6 m davor) oder am Spawn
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

  phase('Rest');
  const cs = chunks.stats();
  const rs = loader.stats();
  log.info(`Map „${map.name}“ geladen: ${cs.objects} Objekte, ${chunks.floraCount} Flora-Büschel, ` +
    `${cs.cells}/${cs.zellenGesamt} Zellen${cs.ausstehend ? ` (${cs.ausstehend} streamen noch)` : ''}, ` +
    `${cs.mergedMeshes} gemergte Meshes, ${rs.textures} Texturen (${rs.vramEstimateMB} MB VRAM-Schätzung)`);
  log.info(`Ladezeit Map „${map.id}“: gesamt ${sek(performance.now() - tGesamt)} bis spielbereit · ${phasen.join(' · ')}`);
  hud.weltAufbauFertig();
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
  if (hud.inventoryOpen) hud.hideInventar();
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
  hud.setStats(player.hp, effektivesMaxHp(), player.xp, xpNext(), player.level, player.gold);
}
// ---------- Quest-Navi / Wegweiser (v1.1.3, Ronny: „ein Wegweiser bzw.
// Navi wäre nicht schlecht für die Quests“) ----------
// Standard folgt dem Hauptstory-Leitfaden; Questlog-Klick verfolgt eine
// andere Quest (erneuter Klick = zurück zum Leitfaden). Ziel-Auflösung:
// NPC-Live-Position (Korbin fährt!) → feste Koordinaten → Regionsmitte;
// liegt das Ziel in einer anderen Map (Dungeon), zeigt das Navi ans
// Eingangs-Portal der aktuellen Map.
let verfolgteQuest: string | null = (() => {
  try { return localStorage.getItem('auralis-neu-verfolgte-quest'); } catch { return null; }
})();
function questVerfolgen(questId: string): void {
  verfolgteQuest = verfolgteQuest === questId ? null : questId;
  try {
    if (verfolgteQuest) localStorage.setItem('auralis-neu-verfolgte-quest', verfolgteQuest);
    else localStorage.removeItem('auralis-neu-verfolgte-quest');
  } catch { /* privater Modus */ }
  const def = verfolgteQuest ? quests.def(verfolgteQuest) : null;
  hud.toast(def ? `🧭 Verfolge Quest: ${def.titel}` : '🧭 Navi folgt wieder der Hauptstory');
  log.info(`Quest-Navi: ${def ? `verfolge ${def.titel}` : 'Leitfaden'}`);
  updateQuestHud();
}

/** Aktuell verfolgte Quest (oder Leitfaden) mit Marker + Anweisung. */
function naviQuest(): { questId: string | null; titel: string; anweisung: string;
    marker: import('./game/quests').QuestMarker | null } {
  const lf = quests.leitfaden();
  if (verfolgteQuest) {
    const st = quests.status(verfolgteQuest);
    const def = quests.def(verfolgteQuest);
    if (def && (st === 'aktiv' || st === 'verfuegbar')) {
      const eintrag = quests.questlog().find((q) => q.questId === verfolgteQuest);
      const marker = quests.marker(verfolgteQuest) ?? {
        region: def.region, npc: def.geber,
        x: def.schritte[0].marker.x, z: def.schritte[0].marker.z,
        label: def.geber,
      };
      return { questId: verfolgteQuest, titel: def.titel,
        anweisung: eintrag?.text ?? lf.anweisung, marker };
    }
    verfolgteQuest = null; // erledigt/gesperrt: zurück zum Leitfaden
  }
  return { questId: lf.questId, titel: lf.titel, anweisung: lf.anweisung, marker: lf.marker };
}

const REGION_MAP: Record<string, string> = {
  keller: 'keller', vulkan: 'aschenreich', aschenkern: 'aschenkern',
  salzgrotte: 'salzgrotte', eichengruft: 'eichengruft', eishoehle: 'eishoehle',
  kanalisation: 'kanalisation', mine: 'mine', spinnenhoehle: 'spinnenhoehle',
  tempel: 'tempel',
};

/** Marker → konkrete Position in der AKTUELLEN Map (Portal-Routing). */
function naviZielAufloesen(marker: import('./game/quests').QuestMarker):
    { x: number; z: number; label: string; inWelt: boolean } | null {
  if (!map) return null;
  const zielMap = marker.mapId ?? REGION_MAP[marker.region] ?? WELT_ID;
  if (zielMap !== map.id) {
    // Direktes Portal zum Ziel, sonst Portal zur Oberwelt (Zwischenstopp)
    const portal = map.portals.find((p) => p.toMap === zielMap && !p.toPoint)
      ?? map.portals.find((p) => p.toMap === WELT_ID && !p.toPoint);
    if (portal) {
      return { x: portal.x, z: portal.z, inWelt: map.id === WELT_ID,
        label: portal.toMap === zielMap ? `Eingang: ${marker.label}` : `Ausgang Richtung ${marker.label}` };
    }
  }
  if (marker.npc) {
    const npc = npcs.find((n) => n.alive && n.def.name === marker.npc);
    if (npc) return { x: npc.pos.x, z: npc.pos.z, label: marker.label, inWelt: map.id === WELT_ID };
  }
  if (marker.x !== undefined && marker.z !== undefined && zielMap === map.id) {
    return { x: marker.x, z: marker.z, label: marker.label, inWelt: map.id === WELT_ID };
  }
  const region = (map.regions ?? []).find((r) => r.id === marker.region);
  if (region) return { x: region.x, z: region.z, label: marker.label, inWelt: map.id === WELT_ID };
  if (marker.x !== undefined && marker.z !== undefined) {
    return { x: marker.x, z: marker.z, label: marker.label, inWelt: map.id === WELT_ID };
  }
  return null;
}

// Ziel-Marke in der Welt: goldener Lichtstrahl + schwebende Raute
const naviMarke3d = new THREE.Group();
{
  const strahl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.55, 16, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd75e, transparent: true, opacity: 0.34,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  strahl.position.y = 8;
  const raute = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42),
    new THREE.MeshBasicMaterial({ color: 0xffd75e }));
  raute.position.y = 2.6;
  raute.name = 'navi-raute';
  naviMarke3d.add(strahl, raute);
  naviMarke3d.visible = false;
  scene.add(naviMarke3d);
}
let naviZiel: { x: number; z: number; label: string; dist: number } | null = null;

function naviAktualisieren(): void {
  const nq = naviQuest();
  // Strang 4: Endgame-Ziel (Weltboss/Raid/Arena/Krieg) schlägt Quest-Navi,
  // bis erreicht/fertig – dann wieder Leitfaden.
  const ziel = started && !benchmarkLaeuft && endgameZiel
    ? naviZielAufloesen({ region: '', mapId: endgameZiel.mapId,
        x: endgameZiel.x, z: endgameZiel.z, label: endgameZiel.label })
    : started && !benchmarkLaeuft && nq.marker
      ? naviZielAufloesen(nq.marker) : null;
  if (!ziel) {
    naviZiel = null;
    hud.setNavi(null);
    hud.setKartenZiel(null);
    naviMarke3d.visible = false;
    return;
  }
  const dx = ziel.x - player.pos.x, dz = ziel.z - player.pos.z;
  const dist = Math.hypot(dx, dz);
  naviZiel = { x: ziel.x, z: ziel.z, label: ziel.label, dist };
  hud.setNavi({
    bearingGrad: THREE.MathUtils.radToDeg(Math.atan2(dx, -dz)),
    dist, label: ziel.label,
  });
  hud.setKartenZiel(ziel.inWelt ? { x: ziel.x, z: ziel.z, label: ziel.label } : null);
  const y = terrain ? terrain.groundAt(ziel.x, ziel.z) : 0;
  naviMarke3d.position.set(ziel.x, y, ziel.z);
  naviMarke3d.visible = dist < 170 && dist > 2.2;
}

function updateQuestHud(): void {
  const nq = naviQuest();
  const lf = quests.leitfaden();
  const endgameZeile = endgameTrackerText(); // Strang 4: Boss/Raid/Krieg/Arena im Tracker
  hud.setQuest(lf.fertig && !verfolgteQuest && !endgameZeile ? '' : `📜 ${nq.titel}`,
    endgameZeile ? `${nq.anweisung}\n${endgameZeile}` : nq.anweisung);
  hud.setQuestlog(quests.questlog().map((q) => ({
    titel: q.titel, text: q.text, status: q.status, questId: q.questId,
    zielLabel: quests.marker(q.questId)?.label
      ?? quests.def(q.questId)?.schritte[0].marker.label,
    verfolgt: q.questId === nq.questId,
    entscheidungText: q.entscheidungText, wendung: q.wendung,
  })), [
    ...quests.codex(),
    ...CHARAKTERE.filter((c) => quests.ansehenVon(c.name) !== 0
      || quests.abgeschlosseneQuests().some((q) => q.geber === c.name))
      .map((c) => ({ id: c.name, titel: `👤 ${c.name}`, art: 'person',
        text: `${c.motivation} ${c.beziehung} Ansehen: ${quests.ansehenVon(c.name)}` })),
  ], quests.entscheidungenListe());
}

function gainXp(amountRoh: number): void {
  const amount = Math.round(amountRoh * buffFaktoren().xpFaktor);
  player.xp += amount;
  while (player.xp >= xpNext()) {
    player.xp -= xpNext();
    player.level++;
    player.maxHp += 12;
    player.hp = effektivesMaxHp();
    player.gold += 25 + player.level * 5; itemErhalten('trank', 1, true);
    hud.toast(`⭐ Stufe ${player.level}! HP voll · +${25 + player.level * 5} Gold · +1 Heiltrank · neue Ausrüstung möglich (I)`);
    quests.setLevel(player.level);
    spielerAktion.trigger('levelup', AKTIONS_DAUER.levelup, 7);
    effekte.heilGlitzer(player.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xffd75e, 90);
    effekte.teleportGlitzer(player.pos.clone(), 0xffd75e);
    sound.levelUp();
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
  n.sprechenT = 2.4;
  hud.tutorialEreignis('sprechen');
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
  const qr = quests.onSprechen(name);
  for (const e of qr.ereignisse) questEreignis(e);
  if (qr.szene?.length) {
    // Quest-Szene als echte Cutscene (Kamera/Letterbox/Stimmen/Skip).
    updateQuestHud();
    cutsceneEntscheidungCb = (optionId) => {
      if (optionId && qr.questId) {
        for (const e of quests.entscheidungTreffen(qr.questId, optionId)) questEreignis(e);
      }
      updateQuestHud(); updateStatsHud(); charakterSpeichernBald();
      kapitelCutscenePruefen();
    };
    const def = cutsceneAusDialog(
      `quest-${qr.questId ?? name}`, quests.def(qr.questId ?? '')?.titel ?? name,
      qr.szene, { x: player.pos.x, y: player.pos.y, z: player.pos.z },
      (sprecher) => {
        const npc = npcs.find((x) => x.def.name === sprecher);
        return npc ? { x: npc.pos.x, y: npc.pos.y, z: npc.pos.z } : null;
      },
      qr.entscheidung ?? undefined);
    cutsceneSpieler.starten(def);
    if (!qr.entscheidung) {
      // Ohne Entscheidung endet die Szene selbst; danach HUD auffrischen.
      const pruefe = window.setInterval(() => {
        if (!cutsceneSpieler.laeuft()) {
          window.clearInterval(pruefe);
          updateQuestHud(); updateStatsHud(); charakterSpeichernBald();
          kapitelCutscenePruefen();
        }
      }, 400);
    }
    return;
  }
  if (qr.dialog) {
    hud.showDialog(name, qr.dialog); mausFreigeben(); updateQuestHud();
    stimmeSprechen(name, qr.dialog, n.pos.distanceTo(player.pos), true);
    return;
  }
  const erinnerung = npcErinnerung(name,
    (id) => quests.istAbgeschlossen(id),
    (id) => quests.entscheidungVon(id),
    (n) => quests.ansehenVon(n));
  if (erinnerung && !name.includes('Händler') && !name.includes('Schmied')
    && !name.includes('Wirtin') && !name.includes('Gildemeisterin')) {
    hud.showDialog(name, erinnerung); mausFreigeben();
    stimmeSprechen(name, erinnerung, n.pos.distanceTo(player.pos), true);
    return;
  }
  let text = '';
  if (name.includes('Fahrender Händler')) {
    const korbinPreis = quests.entscheidungVon('korbin_schuld') === 'ablehnen' ? 8 : 12;
    if (player.gold >= korbinPreis) {
      player.gold -= korbinPreis;
      itemErhalten('trank', 1, true);
      text = `Korbin hält den Karren an: „Heiltrank für ${korbinPreis} Gold, Reisender – günstiger als in der Stadt! ` +
        'Ich fahre Salzbucht, Grauwacht und Eichenwald ab. Halt mich einfach an, wenn du was brauchst.“';
      hud.toast(`🧪 Heiltrank gekauft (−${korbinPreis} Gold)`);
      sound.klick(); updateStatsHud();
    } else {
      text = 'Korbin lacht: „12 Gold für einen Heiltrank, Freund. Ohne Gold keine Ware – ' +
        'aber die Bürgermeisterin zahlt gut für Hilfe.“';
    }
  } else if (name.includes('Händler')) {
    if (player.gold >= 15) {
      player.gold -= 15;
      itemErhalten('trank', 1, true);
      text = 'Ein Heiltrank für 15 Gold – gute Wahl! Taste Q, wenn es eng wird. Kommt gern wieder.';
      hud.toast('🧪 Heiltrank gekauft (−15 Gold)');
      sound.klick();
      updateStatsHud();
    } else {
      text = 'Heiltränke kosten 15 Gold, Freund. Ihr habt nicht genug dabei – ' +
        'die Bürgermeisterin sucht übrigens Hilfe, das bringt Gold.';
    }
  } else if (name.includes('Wirtin') || name.includes('Wirt ')) {
    gasthausOeffnen(name);
    return;
  } else if (name.includes('Gildemeisterin')) {
    stimmeSprechen(name, 'Die Gilde nimmt Mitglieder auf, die sich beweisen. Sieh dir das Gildenhaus an.', 3, true);
    gildeOeffnen();
    return;
  } else if (name.includes('Schmied')) {
    hud.toast('⚒ Bram: Waffe verbessern (+9% je Stufe) und verzaubern');
    hud.tutorialEreignis('schmiede');
    stimmeSprechen(name, 'Zeig her die Waffe. Ich mache sie schärfer, versprochen.', 3, true);
    charakterPanelZeigen(true);
    return;
  } else if (n.def.kind === 'wache') {
    text = 'Alles ruhig in Grauwacht. Draußen vor den Mauern streifen Wölfe umher – seid wachsam.';
  } else {
    text = 'Ein schöner Tag hier, nicht wahr? Die Straßen sind voller Leben.';
  }
  hud.showDialog(name, text);
  mausFreigeben();
  stimmeSprechen(name, text, n.pos.distanceTo(player.pos), true);
  log.info(`Dialog: ${name}`);
}

function interact(): void {
  if (cutsceneSpieler.laeuft()) { cutsceneSpieler.weiter(); return; }
  if (eigenesPanelOffen) return;
  if (hud.szeneOpen) { hud.szeneWeiterKlick(); return; }
  if (hud.dialogOpen) { hud.hideDialog(); stimmen.stopp(); mausFangen(); return; }
  // Spiegeltisch in Marlas Taverne + Gildenhäuser (E in der Nähe).
  if (map?.id === WELT_ID && Math.hypot(player.pos.x - 16.5, player.pos.z - 30.5) < 4.2
    && !nearestNpc(2.2)) { spiegelOeffnen(); return; }
  if (map?.id === WELT_ID) {
    const gh = GILDENHAUS_ORTE.find((g) =>
      Math.hypot(player.pos.x - g.x, player.pos.z - g.z) < 7);
    if (gh && !nearestNpc(3.4)) { gildeOeffnen(); return; }
  }
  if (loot.aufsammelnNaechstes(player.pos)) return;
  const knoten = sammeln.naechsterKnoten(player.pos, 3.4);
  if (knoten) {
    const waffe = inventar.ausgeruesteteDef('waffe');
    const r = sammeln.abbauen(knoten.id, waffe?.id ?? null);
    hud.toast(r.meldung);
    spielerAktion.trigger('sammeln', AKTIONS_DAUER.sammeln, 3);
    player.yaw = Math.atan2(knoten.x - player.pos.x, knoten.z - player.pos.z);
    if (r.ok && r.ertrag) {
      itemErhalten(r.ertrag.id, r.ertrag.anzahl, true);
      berufXpGeben(knoten.art === 'baum' ? 'holzfaellen'
        : ['salz', 'lehmgrube', 'strohfeld'].includes(knoten.art) ? 'sammeln' : 'bergbau', 12);
      effekte.trefferFunken(new THREE.Vector3(knoten.x, knoten.y + 1, knoten.z), 0xc9a86a, 26);
      sound.hammer(); charakterSpeichernBald();
    } else sound.fehler();
    return;
  }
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
// v1.4.0: Bogen = spannen (Rechtsklick halten) + Pfeil-Projektil mit
// Schwerkraft, Stab = Zauber-Projektil, Nahkampf wie bisher. Fadenkreuz
// zeigt Ziel/Ladung/Treffer (HUD). Alle Treffer laufen über gegnerTreffen.
interface Projektil {
  gruppe: THREE.Group; vel: THREE.Vector3; schaden: number;
  art: 'pfeil' | 'zauber'; leben: number; reichweite: number; geflogen: number;
  /** Kampf: Taumeln + Waffen-XP-Art + Waffengattung beim Abschuss. */
  stagger: number; xpArt: 'leicht' | 'schwer' | 'faehigkeit'; waffenArt: WaffenArt;
}
const projektile: Projektil[] = [];

function blickRichtung(): THREE.Vector3 {
  // camPitch > 0 = Blick nach unten (Maus runter), wie Orbit-Kamera.
  const cp = Math.cos(camPitch);
  return new THREE.Vector3(Math.sin(camYaw) * cp, -Math.sin(camPitch), Math.cos(camYaw) * cp).normalize();
}

function gegnerTreffen(n: RuntimeNpc, dmg: number, kritisch: boolean,
                       richtung?: THREE.Vector3,
                       opts: { stagger?: number;
                         xpArt?: 'leicht' | 'schwer' | 'faehigkeit';
                         waffenArt?: WaffenArt } = {}): void {
  n.hp -= dmg;
  if (opts.stagger && opts.stagger > 0) {
    n.staggerT = Math.max(n.staggerT ?? 0, opts.stagger);
  }
  if (opts.xpArt) {
    const art = opts.waffenArt ?? waffenArtTyp();
    const r = kampf.waffenXpGeben(art, xpFuerTreffer(opts.xpArt, n.def.level ?? 1));
    if (r.aufgestiegen) {
      hud.toast(`⚔ ${WAFFEN_LABELS[art]} Stufe ${r.stufe}! Boni: Schaden/Ausdauer/Krit/Abklingzeit`);
      sound.levelUp();
      effekte.heilGlitzer(player.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xffd75e, 40);
      charakterSpeichernBald();
    }
    kampfHudAktualisieren();
  }
  n.aggroT = 12;
  ki.provoziere(kiIdVon(n)); // Rudel/Herde alarmieren (KI)
  if (!n.aktion) n.aktion = new AktionsSpieler();
  n.aktion.trigger('treffer', AKTIONS_DAUER.treffer, 4);
  trefferMarkeT = 0.22;
  const proj = n.pos.clone().add(new THREE.Vector3(0, 2.1, 0)).project(camera);
  if (proj.z < 1) {
    hud.schadenszahl(kritisch ? `💥 −${dmg}` : `−${dmg}`,
      (proj.x * 0.5 + 0.5) * window.innerWidth,
      (-proj.y * 0.5 + 0.5) * window.innerHeight);
  }
  n.hpBar.set(Math.max(0, n.hp / n.maxHp));
  if (richtung) {
    const l = Math.hypot(richtung.x, richtung.z);
    const schub = 0.55 + (opts.stagger ?? 0) * 0.55; // schwerer Treffer schiebt weiter
    if (l > 0.01) { n.pos.x += (richtung.x / l) * schub; n.pos.z += (richtung.z / l) * schub; }
  }
  effekte.trefferFunken(n.pos.clone().add(new THREE.Vector3(0, 1.3, 0)),
    kritisch ? 0xffd75e : 0xff8a6a, kritisch ? 34 : 20);
  transport.send({ type: 'attack', payload: { target: n.def.id, dmg } });
  log.info(`Treffer: ${n.def.name} −${dmg} HP (${Math.max(0, n.hp)}/${n.maxHp})`);
  sound.treffer();
  if (n.hp <= 0) killNpc(n);
}

function projektilStarten(art: 'pfeil' | 'zauber', kraft: number,
  extra: { faktor?: number; stagger?: number;
    xpArt?: 'leicht' | 'schwer' | 'faehigkeit'; yawVersatz?: number } = {}): void {
  const st = inventar.stats(player.level);
  const dir = blickRichtung();
  if (extra.yawVersatz) dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), extra.yawVersatz);
  player.yaw = camYaw;
  const start = player.pos.clone().add(new THREE.Vector3(0, 1.55, 0)).addScaledVector(dir, 0.7);
  const gruppe = new THREE.Group();
  if (art === 'pfeil') {
    const schaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.78, 6),
      new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.8 }));
    schaft.rotation.x = Math.PI / 2;
    const spitze = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.35, metalness: 0.7 }));
    spitze.rotation.x = Math.PI / 2; spitze.position.z = 0.46;
    const feder = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 }));
    feder.position.z = -0.34;
    gruppe.add(schaft, spitze, feder);
  } else {
    const vz = VERZAUBERUNGEN[anpassung.waffe.verzauberung];
    const farbe = anpassung.waffe.verzauberung === 'keine' ? 0x9a7bff : vz.farbe;
    const kern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10),
      new THREE.MeshBasicMaterial({ color: farbe }));
    const huelle = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10),
      new THREE.MeshBasicMaterial({ color: farbe, transparent: true, opacity: 0.28 }));
    gruppe.add(kern, huelle);
  }
  gruppe.position.copy(start);
  gruppe.lookAt(start.clone().add(dir));
  scene.add(gruppe);
  const tempo = art === 'pfeil' ? 17 + kraft * 30 : 24;
  projektile.push({
    gruppe, vel: dir.multiplyScalar(tempo),
    schaden: st.schaden * waffenBonus(anpassung.waffe) * buffFaktoren().schadenFaktor
      * kampf.boni(waffenArtTyp()).schadenFaktor
      * (art === 'pfeil' ? 0.45 + kraft * 0.95 : 1) * (extra.faktor ?? 1),
    art, leben: 4, reichweite: Math.max(18, st.reichweite * 2.2), geflogen: 0,
    stagger: extra.stagger ?? 0, xpArt: extra.xpArt ?? 'leicht',
    waffenArt: waffenArtTyp(),
  });
}

function projektileUpdate(dt: number): void {
  for (let i = projektile.length - 1; i >= 0; i--) {
    const pr = projektile[i];
    pr.leben -= dt;
    if (pr.art === 'pfeil') pr.vel.y -= 9.5 * dt;
    const schritt = pr.vel.clone().multiplyScalar(dt);
    pr.gruppe.position.add(schritt);
    pr.geflogen += schritt.length();
    pr.gruppe.lookAt(pr.gruppe.position.clone().add(pr.vel));
    if (pr.art === 'zauber') {
      effekte.trefferFunken(pr.gruppe.position.clone(), 0x9a7bff, 2);
    }
    let weg = pr.leben <= 0 || pr.geflogen > pr.reichweite;
    // Gegner-Treffer (Kugel um Brusthöhe, großzügig für große Wesen)
    if (!weg) {
      for (const n of npcs) {
        if (!n.alive || n.def.kind !== 'gegner') continue;
        const ziel = n.pos.clone().add(new THREE.Vector3(0, 1.15, 0));
        if (pr.gruppe.position.distanceTo(ziel) < 0.95) {
          const kritisch = Math.random()
            < KRIT_CHANCE_BASIS + 0.02 + kampf.boni(pr.waffenArt).kritBonus;
          const dmg = Math.max(1, Math.round(pr.schaden * (0.85 + Math.random() * 0.3) * (kritisch ? KRIT_FAKTOR : 1)));
          gegnerTreffen(n, dmg, kritisch, pr.vel, {
            stagger: staggerDauer(1, kritisch, pr.stagger),
            xpArt: pr.xpArt, waffenArt: pr.waffenArt,
          });
          weg = true;
          break;
        }
      }
    }
    // Boden/Wasser-Treffer
    if (!weg && terrain) {
      const g = terrain.groundAt(pr.gruppe.position.x, pr.gruppe.position.z);
      if (pr.gruppe.position.y <= g + 0.05) {
        effekte.trefferFunken(pr.gruppe.position.clone(), pr.art === 'pfeil' ? 0xc9a86a : 0x9a7bff, 16);
        weg = true;
      }
    }
    if (weg) {
      scene.remove(pr.gruppe);
      pr.gruppe.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      projektile.splice(i, 1);
    }
  }
}

/** Ziel im Fadenkreuz? Gegner nahe der Blickachse (für rote Markierung). */
function zielImFadenkreuz(): boolean {
  if (!istFernkampf() && !erstePerson) return false;
  const dir = blickRichtung();
  const auge = player.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
  for (const n of npcs) {
    if (!n.alive || n.def.kind !== 'gegner') continue;
    const zu = n.pos.clone().add(new THREE.Vector3(0, 1.15, 0)).sub(auge);
    const d = zu.length();
    if (d < 2 || d > 55) continue;
    if (zu.normalize().dot(dir) > 0.995) return true;
  }
  return false;
}

/** Nahkampf-Treffer auswerten (leichter/schwerer Angriff + Fähigkeiten).
 *  radius > 0 = Fläche um den Spieler (alle Richtungen), sonst Bogen vor
 *  der Blickrichtung. Rückgabe: Anzahl getroffener Gegner. */
function nahkampfTreffer(faktor: number, reichweite: number,
  xpArt: 'leicht' | 'schwer' | 'faehigkeit', staggerBonus = 0, radius = 0): number {
  const st = inventar.stats(player.level);
  const boni = kampf.boni(waffenArtTyp());
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  let treffer = 0;
  for (const n of npcs) {
    if (!n.alive || n.def.kind !== 'gegner') continue;
    const dx = n.pos.x - player.pos.x, dz = n.pos.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > Math.max(radius, reichweite)) continue;
    if (radius <= 0) {
      const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      if (dot < 0.25 && d > 1.4) continue;
    }
    const kritisch = Math.random() < KRIT_CHANCE_BASIS + boni.kritBonus;
    const dmg = Math.max(1, Math.round(st.schaden * waffenBonus(anpassung.waffe)
      * buffFaktoren().schadenFaktor * boni.schadenFaktor * faktor
      * (0.85 + Math.random() * 0.3) * (kritisch ? KRIT_FAKTOR : 1)));
    gegnerTreffen(n, dmg, kritisch, new THREE.Vector3(dx, 0, dz), {
      stagger: staggerDauer(faktor, kritisch, staggerBonus), xpArt,
    });
    treffer++;
  }
  return treffer;
}

function ausdauerHinweis(text: string): void {
  const jetzt = performance.now();
  if (jetzt - ausdauerHinweisT < 2500) return;
  ausdauerHinweisT = jetzt;
  hud.toast(text);
}

/** Kampf-HUD (Ausdauer + Fähigkeiten/Cooldowns) sofort aktualisieren. */
function kampfHudAktualisieren(): void {
  const art = waffenArtTyp();
  const boni = kampf.boni(art);
  hud.setKampf({
    ausdauer: kampf.ausdauer, maxAusdauer: kampf.maxAusdauer(art),
    blockt: kampf.blockt, gebrochen: kampf.blockGebrochen,
    waffenLabel: WAFFEN_LABELS[art], waffenStufe: boni.stufe,
    waffenXp: kampf.waffenXp[art],
    waffenXpNaechste: boni.stufe < WAFFEN_STUFEN_XP.length
      ? WAFFEN_STUFEN_XP[boni.stufe] : null,
    faehigkeiten: faehigkeitenFuer(art).map((def) => ({
      icon: def.icon, name: def.name,
      cooldownRest: kampf.cooldownRest(def),
      cooldownAnteil: kampf.cooldownAnteil(def, art),
    })),
  });
}

/**
 * Angriff: Klick = leicht (schnell), Linksklick halten = schwer
 * (Faktor 1,3–1,9, Gegner taumelt, kostet Ausdauer, langsamere
 * Erholung). Bogen behält sein Spannen per Rechtsklick, Stab lädt
 * den Zauber schwer auf.
 */
function attack(schwerFaktorWert = 1, ladung = 0): void {
  if (player.swingCooldown > 0 || hud.dialogOpen || eigenesPanelOffen || cutsceneSpieler.laeuft()) return;
  if (kampf.blockt || kampf.blockGebrochen) return;
  const art = waffenArtJetzt();
  const st = inventar.stats(player.level);
  let faktor = schwerFaktorWert;
  if (faktor > 1 && !kampf.ausgeben(Math.round(SCHWER_AUSDAUER * Math.max(0.4, ladung)))) {
    faktor = 1; // erschöpft: nur leichter Schlag statt gar nichts
    ausdauerHinweis('⚡ Ausdauer leer – schwerer Angriff geht gerade nicht (kurz warten).');
  }
  const schwer = faktor > 1;
  if (art === 'bogen' || art === 'armbrust') {
    // Bogen: ohne Spannen schwacher Schnellschuss, gespannt schießt
    // Loslassen. Armbrust: kein Spannen, voller Bolzen, langsameres
    // Nachladen über st.tempo (Fernkampf wie Bogen, Fadenkreuz/Zielen).
    player.swingCooldown = 1 / Math.max(0.2, st.tempo);
    const kraft = art === 'armbrust' ? 1 : Math.max(0.25, bogenLadung);
    spielerAktion.trigger('bogen', 0.45, kraft);
    projektilStarten('pfeil', kraft, {
      xpArt: kraft >= 0.95 ? 'schwer' : 'leicht',
      stagger: kraft >= 0.95 ? 0.5 : 0,
    });
    sound.schuss(kraft);
    bogenLadung = 0; bogenLaedt = false;
    kampfHudAktualisieren();
    return;
  }
  if (art === 'stab') {
    player.swingCooldown = (1 / Math.max(0.2, st.tempo))
      * (schwer ? SCHWER_COOLDOWN_FAKTOR : 1);
    spielerAktion.trigger('zauber', AKTIONS_DAUER.zauber, 3);
    projektilStarten('zauber', 1, {
      faktor, xpArt: schwer ? 'schwer' : 'leicht',
      stagger: schwer ? 0.6 : 0,
    });
    effekte.teleportGlitzer(player.pos.clone().add(new THREE.Vector3(0, 1.4, 0)),
      schwer ? 0xffd75e : 0x9a7bff);
    sound.zauber();
    kampfHudAktualisieren();
    return;
  }
  player.swingCooldown = (1 / Math.max(0.2, st.tempo))
    * (schwer ? SCHWER_COOLDOWN_FAKTOR : 1);
  player.swingT = 0;
  if (zielen || erstePerson || schwer) player.yaw = camYaw;
  sound.schwert();
  nahkampfTreffer(faktor, Math.max(2.6, st.reichweite),
    schwer ? 'schwer' : 'leicht');
  kampfHudAktualisieren();
}

/** Waffen-Fähigkeit 1/2/3 auslösen (Cooldown je Fähigkeit, kampf.ts). */
function faehigkeitAusloesen(index: number): void {
  if (!started || paused || hud.dialogOpen || eigenesPanelOffen
    || cutsceneSpieler.laeuft() || bauen.istModusAn()) return;
  const art = waffenArtTyp();
  const def: FaehigkeitDef | undefined = faehigkeitenFuer(art)[index];
  if (!def) return;
  if (kampf.blockt) { ausdauerHinweis('🛡 Erst Block loslassen (F), dann Fähigkeit.'); return; }
  if (kampf.blockGebrochen) { ausdauerHinweis('⚡ Block gebrochen – kurz wehrlos!'); return; }
  const rest = kampf.cooldownRest(def);
  if (rest > 0) {
    ausdauerHinweis(`${def.icon} ${def.name} noch ${rest.toFixed(1).replace('.', ',')} s Abklingzeit.`);
    return;
  }
  if (!kampf.faehigkeitStarten(def, art)) return;
  const st = inventar.stats(player.level);
  player.yaw = camYaw;
  hud.toast(`${def.icon} ${def.name}`);
  log.info(`Fähigkeit: ${def.name} (${WAFFEN_LABELS[art]}, Cooldown ${def.cooldown} s)`);
  if (def.art === 'schuss') {
    const fern = art === 'bogen' || art === 'armbrust';
    spielerAktion.trigger(fern ? 'bogen' : 'zauber', 0.5, 1);
    for (let i = 0; i < def.projektile; i++) {
      const versatz = def.projektile > 1 ? (i - (def.projektile - 1) / 2) * 0.055 : 0;
      projektilStarten(fern ? 'pfeil' : 'zauber', 1, {
        faktor: def.faktor, stagger: def.stagger,
        xpArt: 'faehigkeit', yawVersatz: versatz,
      });
    }
    if (fern) sound.schuss(1); else sound.zauber();
  } else if (def.art === 'flaeche') {
    player.swingT = 0;
    spielerAktion.trigger(art === 'stab' ? 'zauber' : 'ausweichen', 0.45, 4);
    effekte.trefferFunken(player.pos.clone().add(new THREE.Vector3(0, 0.7, 0)),
      art === 'stab' ? 0x9a7bff : 0xffd75e, 46);
    sound.schwert();
    nahkampfTreffer(def.faktor, def.radius, 'faehigkeit', def.stagger, def.radius);
  } else {
    // schlag + stoss (Dash nach vorn, Treffer deckt die Dash-Strecke ab)
    if (def.art === 'stoss') {
      dashRichtung.set(Math.sin(camYaw), 0, Math.cos(camYaw));
      dashDauer = 0.32; dashDistanz = 3.4; dashT = dashDauer;
      effekte.trefferFunken(player.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xd8d2c4, 16);
    }
    player.swingT = 0;
    player.swingCooldown = Math.max(player.swingCooldown, 0.35);
    sound.schwert();
    nahkampfTreffer(def.faktor,
      Math.max(2.6, st.reichweite) + def.reichweiteBonus
        + (def.art === 'stoss' ? 1.6 : 0),
      'faehigkeit', def.stagger);
  }
  kampfHudAktualisieren();
}

/** Ausweichen (Alt): Rolle in WASD-Richtung (sonst rückwärts), i-Frames. */
function ausweichenStartenSpieler(): void {
  if (!started || paused || hud.dialogOpen || eigenesPanelOffen
    || cutsceneSpieler.laeuft() || bauen.istModusAn() || schwimmt) return;
  if (!kampf.ausweichenStarten()) {
    if (!kampf.blockGebrochen) {
      ausdauerHinweis('⚡ Zu wenig Ausdauer zum Ausweichen (Alt) – kurz warten.');
    }
    kampfHudAktualisieren();
    return;
  }
  const fwd = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const wunsch = new THREE.Vector3();
  if (keys.has('KeyW') || keys.has('ArrowUp')) wunsch.add(fwd);
  if (keys.has('KeyS') || keys.has('ArrowDown')) wunsch.sub(fwd);
  if (keys.has('KeyD') || keys.has('ArrowRight')) wunsch.add(right);
  if (keys.has('KeyA') || keys.has('ArrowLeft')) wunsch.sub(right);
  // TOUCH: Ausweich-Richtung vom Joystick (sonst rückwärts wie bisher).
  if (touch.vektor.staerke > 0) {
    wunsch.addScaledVector(fwd, -touch.vektor.y);
    wunsch.addScaledVector(right, touch.vektor.x);
  }
  if (wunsch.lengthSq() < 0.01) {
    wunsch.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); // rückwärts
  }
  dashRichtung.copy(wunsch.normalize());
  dashDauer = AUSWEICHEN_DAUER; dashDistanz = AUSWEICHEN_DISTANZ; dashT = dashDauer;
  bogenLaedt = false; bogenLadung = 0; linkeMaustasteSeit = 0;
  const seite = dashRichtung.dot(right) < -0.2 ? -1 : 1;
  spielerAktion.trigger('ausweichen', AUSWEICHEN_DAUER, 4, seite);
  effekte.trefferFunken(player.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xd8d2c4, 14);
  kampfHudAktualisieren();
}

let killsOhneAusruestung = 0;
function killNpc(n: RuntimeNpc): void {
  n.alive = false;
  n.todT = 0.0001; // Todes-Animation läuft, dann verstecken (logicStep)
  n.respawnT = (istDungeon(map?.id) ? 600 : 30) + 1.2; // Dungeon: 10 Minuten (Ronny)
  n.hpBar.set(0);
  sound.gegnerTod();
  effekte.trefferFunken(n.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xb48ce0, 30);
  const xp = 28 + (n.def.level ?? 1) * 13;
  gainXp(xp);
  const garantiert = killsOhneAusruestung >= 4;
  const drops = lootFuerGegner(n.def.name, n.def.level ?? 1, { garantiert });
  const hatTeil = drops.some((d) => d.art === 'item' && ['waffe','ruestung'].includes(itemDef(d.id)?.art ?? ''));
  killsOhneAusruestung = hatTeil ? 0 : killsOhneAusruestung + 1;
  loot.spawn(n.pos.clone(), drops);
  hud.toast(`⚔ ${n.def.name} besiegt: +${xp} XP · Beute: ${drops.map(dropName).join(', ')} (E / Minimap-Punkte)`);
  log.info(`${n.def.name} besiegt (+${xp} XP), Loot-Beam gespawnt`);
  for (const e of quests.onKill(n.def.name)) questEreignis(e);
  endgameKill(n); // Strang 4: Weltboss/Raid/Arena/Krieg Fortschritt + Beute
  updateStatsHud(); charakterSpeichernBald();
}

function hurtPlayer(dmgRoh: number, from: string, vonPos?: THREE.Vector3): void {
  // Ausweichen: i-Frames schlucken den Treffer komplett.
  if (kampf.unverwundbar) {
    effekte.trefferFunken(player.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xd8f4ff, 12);
    hud.schadenszahl('💨 Ausgewichen', window.innerWidth / 2, window.innerHeight / 2 + 46);
    log.info(`${from} trifft ins Leere (Ausweichen/i-Frames)`);
    return;
  }
  let roh = dmgRoh;
  let geblockt = false;
  if (kampf.blockt) {
    // Blocken wirkt nur nach vorn – Rücken-Treffer gehen voll durch.
    let frontal = true;
    if (vonPos) {
      const dx = vonPos.x - player.pos.x, dz = vonPos.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01) {
        frontal = (dx * Math.sin(player.yaw) + dz * Math.cos(player.yaw)) / d > -0.15;
      }
    }
    if (frontal) {
      const hatSchild = !!inventar.ausgeruesteteDef('schild');
      const ergebnis = kampf.blockTreffer(dmgRoh, hatSchild);
      sound.blocken();
      effekte.trefferFunken(player.pos.clone().add(new THREE.Vector3(
        Math.sin(player.yaw) * 0.7, 1.3, Math.cos(player.yaw) * 0.7)), 0xffd75e, 22);
      if (ergebnis.gebrochen) {
        hud.toast('⚡ BLOCK GEBROCHEN – Ausdauer leer, kurz wehrlos!');
        log.warn(`Block gebrochen durch ${from} (Ausdauer leer)`);
      } else {
        geblockt = true;
        roh = ergebnis.schaden;
        hud.schadenszahl(`🛡 Geblockt −${Math.round(roh)}`,
          window.innerWidth / 2, window.innerHeight / 2 + 46);
        log.info(`${from} geblockt${hatSchild ? ' (Schild)' : ''}: `
          + `${dmgRoh} → ${Math.round(roh)} Rohschaden, −${ergebnis.ausdauerKosten} Ausdauer`);
      }
      kampfHudAktualisieren();
    } else {
      log.warn(`${from} trifft dich von hinten – Block wirkt nicht`);
    }
  }
  const dmg = geblockt
    ? Math.max(0, Math.round(roh * inventar.stats(player.level).schadensFaktor))
    : Math.max(1, Math.round(roh * inventar.stats(player.level).schadensFaktor));
  player.hp -= dmg;
  if (!geblockt) spielerAktion.trigger('treffer', AKTIONS_DAUER.treffer, 5);
  effekte.trefferFunken(player.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xff6a5e, 16);
  if (!geblockt) sound.schaden();
  updateStatsHud();
  log.warn(`${from} trifft dich: −${dmg} HP (${Math.max(0, Math.ceil(player.hp))}/${player.maxHp})`);
  if (player.hp <= 0) {
    spielerAktion.trigger('tod', AKTIONS_DAUER.tod, 9);
    effekte.teleportGlitzer(player.pos.clone(), 0xff6a5e);
    player.hp = effektivesMaxHp();
    kampf.ausdauer = kampf.maxAusdauer(waffenArtTyp());
    if (map) teleport(map.spawn.x, map.spawn.z);
    hud.toast('💀 Du wurdest besiegt und wachst am Spawn wieder auf.');
    log.warn('Spieler besiegt → Respawn am Spawn');
    endgameSpielerGestorben(); // Strang 4: Ehre-/Krieg-/Raid-Folgen
    updateStatsHud();
    kampfHudAktualisieren();
  }
}

function usePotion(): void {
  if (inventar.anzahlVon('trank') <= 0) { hud.toast('🧪 Keine Heiltränke mehr! Händler verkaufen welche.'); return; }
  if (player.hp >= effektivesMaxHp()) { hud.toast('HP ist schon voll.'); return; }
  const def = inventar.benutzen('trank');
  const heilung = def?.heilung ?? 45;
  player.hp = Math.min(effektivesMaxHp(), player.hp + heilung);
  hud.toast(`🧪 Heiltrank benutzt (+${heilung} HP, noch ${inventar.anzahlVon('trank')})`);
  spielerAktion.trigger('trinken', AKTIONS_DAUER.trinken, 3);
  effekte.heilGlitzer(player.pos.clone().add(new THREE.Vector3(0, 0.6, 0)));
  sound.heilung(); charakterSpeichernBald(); updateStatsHud();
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

// TOUCH (Strang 5): Handy-Steuerung, nur auf Touch-Geräten sichtbar
// (src/ui/touch.ts). Knöpfe bilden die Desktop-Eingaben nach:
// Angriff tippen = leichter Schlag, halten = schwerer Angriff bzw.
// Bogen spannen (loslassen schießt), Blocken = F halten, Springen =
// Space halten – so laufen Kampf/Ausdauer/Schwimmen unverändert.
const touch = new TouchSteuerung(document.getElementById('ui')!, {
  kamera: (dx, dy) => {
    if (!started || paused) return;
    hud.tutorialEreignis('kamera');
    const yRichtung = mausYInvertiert ? -1 : 1;
    camYaw -= dx * 0.0052 * mausFaktorX;
    camPitch = THREE.MathUtils.clamp(
      camPitch + dy * 0.0042 * mausFaktorY * yRichtung,
      erstePerson ? -1.25 : -0.08, erstePerson ? 1.25 : 1.3);
  },
  zoom: (delta) => {
    if (!started || paused || erstePerson) return;
    camDist = THREE.MathUtils.clamp(camDist - delta * 0.03, 4, kameraMax);
  },
  aktion: (name, gedrueckt) => {
    if (name === 'springen') {
      if (gedrueckt) keys.add('Space'); else keys.delete('Space');
      return;
    }
    if (name === 'blocken') {
      // Wie F halten: logicStep liest keys (Kampf-Strang), Blick = Kamera.
      if (gedrueckt) { keys.add('KeyF'); player.yaw = camYaw; }
      else keys.delete('KeyF');
      return;
    }
    if (!gedrueckt && name !== 'angriff') return;
    if (name === 'angriff' && !gedrueckt && touch.abbruchLaeuft) {
      // Panel/Pause/App-Wechsel: Angriff abbrechen, nicht auslösen.
      zielen = false; bogenLaedt = false; bogenLadung = 0;
      linkeMaustasteSeit = 0;
      return;
    }
    if (name === 'angriff') {
      if (gedrueckt) {
        if (!started || paused || bauen.istModusAn()) return;
        if (waffenArtJetzt() === 'bogen') {
          zielen = true; bogenLaedt = true; bogenLadung = 0;
          player.yaw = camYaw;
        } else {
          linkeMaustasteSeit = performance.now();
        }
      } else if (bogenLaedt) {
        const schuss = bogenLadung > 0.3 && started && !paused;
        zielen = false;
        if (schuss) attack();
        else { bogenLaedt = false; bogenLadung = 0; }
      } else if (linkeMaustasteSeit) {
        const halteSek = (performance.now() - linkeMaustasteSeit) / 1000;
        linkeMaustasteSeit = 0;
        if (started && !paused && !bauen.istModusAn()) {
          attack(schwererFaktor(halteSek), schwereLadung(halteSek));
        }
      }
      return;
    }
    if (!started || paused) return;
    if (name === 'ausweichen') ausweichenStartenSpieler();
    else if (name === 'interagieren') interact();
    else if (name === 'heiltrank') usePotion();
    else if (name === 'inventar') hud.toggleInventar(inventar, player.gold, player.level);
    else if (name === 'charakter') charakterPanelZeigen(false);
    else if (name === 'quest') hud.toggleQuestlog();
    else if (name === 'karte') {
      hud.setGebiete(GEBIETE, aktuelleRegion());
      hud.showGebiete(true);
    } else if (name === 'ansicht') ansichtWechseln();
    else if (name === 'pause') {
      paused = true; hud.showEsc(true); keys.clear();
      linkeMaustasteSeit = 0;
    }
  },
  presetWahl: (ja) => {
    // TOUCH: Einmal-Frage beantwortet – nur bei Ja anwenden (manuell).
    if (ja) hud.handyPresetAnwenden();
    log.info(`Handy-Preset-Frage: ${ja ? 'Ja, angewendet' : 'Nein, Einstellungen unverändert'}`);
  },
});
if (touch.aktiv) log.info('Touch-Steuerung aktiv (Joystick links, Kamera rechts wischen)');

function mausFangen(): void {
  if (touch.aktiv) return; // TOUCH: kein Pointer Lock auf dem Handy
  if (!started || paused || hud.dialogOpen || hud.inventoryOpen || hud.gebieteOpen || charakterPanel?.open
    || hud.questlogOpen || hud.einstellungenOpen || hud.hilfeOpen || hud.berufeOpen
    || eigenesPanelOffen || cutsceneSpieler.laeuft()) return;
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

function ansichtWechseln(): void {
  erstePerson = !erstePerson;
  try { localStorage.setItem('auralis-neu-ansicht', erstePerson ? 'ego' : 'dritte'); } catch { /* egal */ }
  if (viewWeapon) viewWeapon.visible = erstePerson;
  if (!erstePerson) camPitch = THREE.MathUtils.clamp(camPitch, -0.08, 1.3);
  hud.toast(erstePerson ? '👁 Ego-Ansicht (V wechselt zurück) · Rechtsklick zielen' : '👁 Third-Person-Ansicht (V wechselt)');
  log.info(`Ansicht: ${erstePerson ? 'First Person' : 'Third Person'}`);
}
window.addEventListener('contextmenu', (ev) => { if (started) ev.preventDefault(); });
window.addEventListener('keydown', (ev) => {
  if (hud.einstellungenOpen && ev.code === 'Escape') {
    ev.preventDefault();
    hud.hideEinstellungen();
    return;
  }
  if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select')) return;
  if (benchmarkLaeuft) {
    if (ev.code === 'Escape') benchmarkAbbrechen();
    return; // keine Eingabe ins Spielgeschehen während der Messung
  }
  sound.unlock();
  if (ev.code === 'F2') {
    ev.preventDefault();
    hud.toggleHilfe();
    if (hud.hilfeOpen) mausFreigeben(); else if (started && !paused) mausFangen();
    return;
  }
  if (ev.code === 'F3') { ev.preventDefault(); stimmenToggle(); return; }
  if (cutsceneSpieler.laeuft()) {
    // Offene Entscheidung wird nicht weggeskippt (Wahl bleibt Pflicht).
    if (eigenesPanelOffen) return;
    if (ev.code === 'Escape') { ev.preventDefault(); cutsceneSpieler.ueberspringen(); }
    else if (ev.code === 'KeyE' || ev.code === 'Space') { ev.preventDefault(); cutsceneSpieler.weiter(); }
    return;
  }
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
  if (ev.code === 'Escape' && hud.changelogOpen) { hud.hideChangelog(); return; }
  if (!started) return;
  if (ev.code === 'Escape') {
    if (eigenesPanelOffen) { wahlPanelSchliessen(); mausFangen(); }
    else if (hud.hilfeOpen) { hud.hideHilfe(); mausFangen(); }
    else if (hud.berufeOpen) { hud.hideBerufe(); mausFangen(); }
    else if (hud.gebieteOpen) {
      hud.showGebiete(false);
      if (paused) hud.showEsc(true); else mausFangen();
    }
    else if (hud.dialogOpen) { hud.hideDialog(); stimmen.stopp(); mausFangen(); }
    else if (hud.questlogOpen) { hud.showQuestlog(false); if (paused) hud.showEsc(true); else mausFangen(); }
    else if (charakterPanel.open) { charakterPanel.hide(); mausFangen(); }
    else if (hud.inventoryOpen) { hud.hideInventar(); mausFangen(); }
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
  if (ev.code === 'KeyV') { ansichtWechseln(); return; }
  if (ev.code === 'AltLeft' || ev.code === 'AltRight') {
    ev.preventDefault();
    ausweichenStartenSpieler();
    return;
  }
  if (ev.code === 'KeyE') interact();
  else if (ev.code === 'KeyC') {
    if (charakterPanel.open) { charakterPanel.hide(); mausFangen(); }
    else charakterPanelZeigen(false);
  }
  else if (ev.code === 'KeyQ') usePotion();
  else if (ev.code === 'Digit1') faehigkeitAusloesen(0);
  else if (ev.code === 'Digit2') faehigkeitAusloesen(1);
  else if (ev.code === 'Digit3') faehigkeitAusloesen(2);
  else if (ev.code === 'KeyI') {
    hud.toggleInventar(inventar, player.gold, player.level);
    if (hud.inventoryOpen) mausFreigeben(); else mausFangen();
  }
  else if (ev.code === 'KeyB') {
    if (bauen.istModusAn()) { bauen.modusAus(); hud.toast('🏠 Bau-Modus aus'); }
    else { bauen.modusAn(); hud.tutorialEreignis('bauen'); hud.toast('🏠 Bau-Modus: Grundstück östlich von Grauwacht (86,86) · Tab Teil · R drehen · Klick bauen · X entfernen · Material: Inventar vor Hauslager'); }
  }
  else if (ev.code === 'Tab' && bauen.istModusAn()) { ev.preventDefault(); const a = bauen.naechstesTeil(); hud.toast(`🧱 ${BAUTEILE[a].name}`); }
  else if (ev.code === 'KeyR' && bauen.istModusAn()) bauen.drehen(1);
  else if (ev.code === 'KeyX' && bauen.istModusAn()) { const r = bauen.entfernen(); hud.toast(r.meldung); spielerAktion.trigger('bauen', AKTIONS_DAUER.bauen, 3); sound.hammer(); bauKollisionAktualisieren(); charakterSpeichernBald(); }
  else if (ev.code === 'KeyG') lagerAktion(false);
  else if (ev.code === 'KeyH') lagerAktion(true);
  else if (ev.code === 'KeyL') hud.toggleLog();
  else if (ev.code === 'KeyN') {
    wetter.vorspulen(2);
    hud.toast(`🕐 Zeit vorgespult: ${wetter.uhrzeit()} Uhr${istDungeon(map?.id) ? ' (draußen)' : ''}`);
    log.info(`Zeit vorgespult auf ${wetter.uhrzeit()} Uhr`);
  }
  else if (ev.code === 'KeyF') {
    // F halten = Blocken (logicStep liest keys); nur mit offenem
    // Admin-Panel bleibt F das Fliegen-Umschalten wie bisher.
    if (hud.adminOpen) toggleFly();
  }
});
window.addEventListener('keyup', (ev) => keys.delete(ev.code));
window.addEventListener('blur', () => {
  keys.clear(); linkeMaustasteSeit = 0; kampf.blockt = false;
});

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
  if (ev.pointerType === 'touch') return; // TOUCH: eigene Steuerung (touch.ts)
  if (ev.button === 0 && started && !paused && !bauen.istModusAn()
    && !hud.dialogOpen && !eigenesPanelOffen) {
    linkeMaustasteSeit = performance.now();
  }
  if (ev.button === 2 && started && !paused && !bauen.istModusAn()) {
    zielen = true;
    if (waffenArtJetzt() === 'bogen') { bogenLaedt = true; bogenLadung = 0; }
    player.yaw = camYaw;
  }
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
      hud.tutorialEreignis('kamera');
      camYaw -= ev.movementX * 0.0026 * mausFaktorX;
      camPitch = THREE.MathUtils.clamp(
        camPitch + ev.movementY * 0.0022 * mausFaktorY * yRichtung, erstePerson ? -1.25 : -0.08, erstePerson ? 1.25 : 1.3);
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
      camPitch + dy * 0.0042 * mausFaktorY * yRichtung, erstePerson ? -1.25 : -0.08, erstePerson ? 1.25 : 1.3);
  }
});
window.addEventListener('pointerup', (ev) => {
  if (ev.pointerType === 'touch') return; // TOUCH: kein Maus-Angriff per Tap
  const wasDrag = dragMoved > 7 || performance.now() - downTime > 400;
  dragging = false;
  if (ev.button === 2) {
    const warZielen = zielen;
    zielen = false;
    // Gespannten Bogen loslassen = schießen (Linksklick geht auch).
    if (warZielen && bogenLaedt && bogenLadung > 0.3 && started && !paused) attack();
    else { bogenLaedt = false; bogenLadung = 0; }
    return;
  }
  const halteSek = linkeMaustasteSeit
    ? (performance.now() - linkeMaustasteSeit) / 1000 : 0;
  linkeMaustasteSeit = 0;
  const schwerMoeglich = !istFernkampf() || waffenArtJetzt() === 'stab';
  if (ev.button === 0 && started && !paused && !bauen.istModusAn()
    && schwerMoeglich && schwererFaktor(halteSek) > 1 && dragMoved <= 60
    && (ev.target === renderer.domElement || mausGefangen)) {
    attack(schwererFaktor(halteSek), schwereLadung(halteSek));
    return;
  }
  const kampfKlick = zielen || erstePerson || istFernkampf();
  if ((!wasDrag || kampfKlick) && ev.button === 0 && started && !paused
    && (ev.target === renderer.domElement || mausGefangen)) {
    if (bauen.istModusAn()) {
      bauen.setMaterialQuellen(invAdapter, lager.hauslagerAlsInventar(BASIS_ID, aktuellerLagerOrt()));
      const r = bauen.platzieren();
      hud.toast(r.meldung);
      spielerAktion.trigger('bauen', AKTIONS_DAUER.bauen, 3);
      if (r.ok) {
        sound.hammer();
        effekte.trefferFunken(player.pos.clone().add(new THREE.Vector3(Math.sin(player.yaw) * 3, 1, Math.cos(player.yaw) * 3)), 0xc9a86a, 24);
        bauKollisionAktualisieren(); charakterSpeichernBald();
        hud.tutorialEreignis('bauen');
        berufXpGeben('bauen', 15);
      } else sound.fehler();
    } else attack();
  }
});
window.addEventListener('wheel', (ev) => {
  if (!started || hud.einstellungenOpen || erstePerson) return;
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
    `Fliegen: ${player.fly ? 'AN' : 'aus'} · Quest: ${quests.leitfaden().titel}\n` +
    `Zeit: ${wetter.uhrzeit()} Uhr${wetter.automatik ? ' (Automatik)' : ''} · Wetter: ${wetter.wetter}${wetter.aktiv ? '' : ' (im Keller aus)'}\n` +
    `Texturen: ${rs.textures} · Geometrien entsorgt: ${rs.geometriesDisposed}\n` +
    `Tag ${spielTag} · ${spielerName} · Gilde: ${gildenStand.anzeige() ?? 'keine'} · ` +
    `Buffs: ${gasthausBuffs.buffs.map((b) => b.label).join(', ') || 'keine'} · ` +
    `Ereignisse: ${weltEreignisse.sichtbare().map((e) => e.def.name).join(', ') || 'keine'} · ` +
    `Stimmen: ${stimmen.aktiv ? 'an' : 'aus'} (F3)`;
}

function untergrundHier(): Untergrund {
  if (!map || istDungeon(map.id)) return 'stein';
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
  spielerAktion.update(dt);
  // Kampf: Blocken = F halten (nicht im Bau-Modus/Admin/Dialog),
  // Ausdauer/Cooldowns/i-Frames ticken in kampf.ts.
  kampf.blockt = started && !paused && !benchmarkLaeuft && !hud.dialogOpen
    && !hud.adminOpen && !eigenesPanelOffen && !charakterPanel.open
    && !bauen.istModusAn() && !kampf.blockGebrochen && !schwimmt
    && keys.has('KeyF');
  kampf.update(dt, waffenArtTyp());
  trefferMarkeT = Math.max(0, trefferMarkeT - dt);
  if (started && !benchmarkLaeuft) projektileUpdate(dt);
  if (bogenLaedt && zielen && started) {
    bogenLadung = Math.min(1, bogenLadung + dt / 1.15);
    player.yaw = camYaw;
    bogenKlangT -= dt;
    if (bogenKlangT <= 0) { bogenKlangT = 0.34; sound.bogenSpannen(bogenLadung); }
  } else if (zielen && started) player.yaw = camYaw;
  if (player.swingT >= 0) {
    player.swingT += dt / 0.38;
    if (player.swingT >= 1) player.swingT = -1;
  }

  // Bewegung kamera-relativ
  const fwd = _move.set(Math.sin(camYaw), 0, Math.cos(camYaw));
  // rechts = vorwärts × oben (Kontrolle: Blick -Z → fwd=(0,0,-1), right=+X)
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const wish = new THREE.Vector3();
  if (started && !benchmarkLaeuft && !cutsceneSpieler.laeuft() && !eigenesPanelOffen
    && !charakterPanel.open) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) wish.add(fwd);
    if (keys.has('KeyS') || keys.has('ArrowDown')) wish.sub(fwd);
    if (keys.has('KeyD') || keys.has('ArrowRight')) wish.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) wish.sub(right);
    // TOUCH: Joystick kamera-relativ (y unten+ = rückwärts), analog.
    if (touch.vektor.staerke > 0) {
      wish.addScaledVector(fwd, -touch.vektor.y);
      wish.addScaledVector(right, touch.vektor.x);
    }
  }

  // TOUCH: Joystick ganz durchdrücken = Sprint (wie Shift).
  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight')
    || touch.vektor.sprint;
  const schwereLad = linkeMaustasteSeit
    ? schwereLadung((performance.now() - linkeMaustasteSeit) / 1000) : 0;
  const laedtSchwer = schwereLad > 0 && (!istFernkampf() || waffenArtJetzt() === 'stab');
  if (kampf.blockt || laedtSchwer) player.yaw = camYaw;
  const kampfTempo = kampf.blockGebrochen ? 0.3
    : kampf.blockt ? 0.4 : laedtSchwer ? 0.45 : 1;
  const speed = (player.fly ? 15 : schwimmt ? (sprint ? 4.4 : 3.1) : sprint ? 8.6 * sprintFaktor : 5.2 * laufFaktor) * buffFaktoren().tempoFaktor * kampfTempo;
  // Dash (Ausweichen/Stoss-Fähigkeit): gleichmäßig über die Dauer,
  // Kollision löst danach wie bei normaler Bewegung auf.
  if (dashT > 0 && started && !benchmarkLaeuft) {
    const schritt = Math.min(dashT, dt);
    player.pos.addScaledVector(dashRichtung, (dashDistanz / dashDauer) * schritt);
    dashT -= dt;
    player.speedNow = Math.max(player.speedNow, dashDistanz / dashDauer);
  }
  if (wish.lengthSq() > 0) {
    hud.tutorialEreignis('laufen');
    // TOUCH: analoge Stärke (Tastatur liefert Länge >= 1, Joystick
    // 0..1) – leichtes Drücken = langsam gehen statt Vollgas.
    const analog = Math.min(1, wish.length());
    wish.normalize();
    player.pos.addScaledVector(wish, speed * analog * dt);
    const targetYaw = Math.atan2(wish.x, wish.z);
    let diff = targetYaw - player.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.yaw += diff * Math.min(1, dt * 14);
    player.speedNow = speed * analog;
  } else {
    player.speedNow = 0;
  }
  if (!player.fly && !benchmarkLaeuft) collision.resolve(player.pos, 0.45);

  const groundY = Math.max(terrain.groundAt(player.pos.x, player.pos.z), map.id === WELT_ID ? bauen.begehbareHoeheBei(player.pos.x, player.pos.z) : -Infinity);
  if (benchmarkLaeuft) {
    // Benchmark-Flug setzt die Position selbst (Fokuspunkt), keine Schwerkraft.
    player.pos.y = groundY;
    player.vy = 0;
    player.speedNow = 0;
  } else if (player.fly) {
    if (keys.has('Space')) player.flyY += 9 * dt;
    if (keys.has('KeyC')) player.flyY -= 9 * dt;
    player.flyY = Math.max(groundY, player.flyY);
    player.pos.y = player.flyY;
    player.grounded = false;
  } else {
    // Schwimmen (v1.4.0): Fluss (waterAt) + Salzbucht-Meer. Tief genug =
    // Körper im Wasser, Kopf über der Fläche; Space = aus dem Wasser hüpfen.
    let wasserY: number | null = null;
    if (map.id === WELT_ID && !player.fly) {
      const fluss = terrain.waterAt(player.pos.x, player.pos.z);
      if (fluss.dist < fluss.width / 2 && groundY < fluss.y - 0.55) wasserY = fluss.y;
      else if (player.pos.x < -84 && player.pos.z > -800 && player.pos.z < -325
        && groundY < MEER_Y - 0.55) wasserY = MEER_Y;
    }
    const warSchwimmen = schwimmt;
    if (!keys.has('Space')) schwimmSprungSperre = false;
    // Nur nahe der Oberfläche wieder ins Schwimmen fallen: Wer aus dem
    // Wasser springt, wird nicht am Scheitelpunkt zurück ins Wasser
    // gesnappt und kann sich so nicht endlos hochschaukeln.
    schwimmt = wasserY !== null && player.vy <= 0.5
      && player.pos.y <= wasserY - 0.35;
    if (schwimmt && wasserY !== null) {
      if (!warSchwimmen && started) {
        effekte.spritzer(new THREE.Vector3(player.pos.x, wasserY + 0.1, player.pos.z), 42);
        sound.platschen(0.8);
        hud.toast('🏊 Schwimmen – WASD bewegt, Space hüpft raus');
      }
      schwimmPhase = (schwimmPhase + dt * (player.speedNow > 0.2 ? 0.55 : 0.22)) % 1;
      const zielY = wasserY - 1.08;
      player.pos.y += (zielY - player.pos.y) * Math.min(1, dt * 5);
      player.vy = 0;
      player.grounded = false;
      warInLuft = false;
      if (keys.has('Space') && started && !schwimmSprungSperre) {
        player.vy = 6.4; schwimmt = false; schwimmSprungSperre = true;
        spielerAktion.trigger('sprung', 0.42, 2);
      }
      schwimmKlangT -= dt;
      if (player.speedNow > 0.2 && schwimmKlangT <= 0) {
        schwimmKlangT = 0.85; sound.platschen(0.35);
        effekte.spritzer(new THREE.Vector3(player.pos.x, wasserY + 0.08, player.pos.z), 12);
      }
    } else {
      if (keys.has('Space') && player.grounded && started) {
        player.vy = 7.6; player.grounded = false;
        spielerAktion.trigger('sprung', 0.42, 2);
      }
      const vyVorher = player.vy;
      player.vy -= 21 * dt;
      player.pos.y += player.vy * dt;
      if (player.pos.y <= groundY) {
        if (warInLuft && vyVorher < -4 && started) {
          spielerAktion.trigger('landen', AKTIONS_DAUER.landen, 2);
          effekte.trefferFunken(player.pos.clone().add(new THREE.Vector3(0, 0.15, 0)), 0xd8d2c4, 12);
        }
        player.pos.y = groundY;
        player.vy = 0;
        player.grounded = true;
        warInLuft = false;
      } else {
        player.grounded = false;
        warInLuft = true;
        fallTempo = player.vy;
      }
    }
  }
  // Schritte: alle ~2,2 m (Sprint ~3 m) ein Geräusch, nur am Boden
  if (started && player.grounded && !player.fly && !schwimmt && player.speedNow > 0) {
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
  let spielerAnim: FigureAction | undefined = spielerAktion.current();
  if (bogenLaedt && zielen) spielerAnim = { art: 'bogen', t: bogenLadung, staerke: bogenLadung };
  else if (schwimmt) spielerAnim = { art: 'schwimmen', t: schwimmPhase, staerke: player.speedNow > 0.2 ? 1 : 0.45 };
  else if (kampf.blockt && !spielerAnim) spielerAnim = { art: 'bauen', t: 0.58 };
  else if (laedtSchwer && !spielerAnim) spielerAnim = { art: 'bauen', t: 0.25 };
  else if (!spielerAnim && !player.grounded && !player.fly && !benchmarkLaeuft) {
    spielerAnim = { art: fallTempo < -2.5 ? 'fall' : 'sprung', t: 0.5, staerke: 1 };
  }
  animateFigure(playerFig, dt, player.grounded || player.fly || schwimmt ? player.speedNow : 0,
    player.swingT, spielerAnim);

  // NPCs (KI-Entscheidungen einmal je Schritt, Strand C)
  kiSchritt(dt);
  for (const n of npcs) {
    if (!n.alive) {
      n.respawnT -= dt;
      if ((n.todT ?? 0) > 0) {
        n.todT = (n.todT ?? 0) + dt;
        const t = Math.min(1, (n.todT ?? 0) / 1.15);
        n.group.visible = true;
        n.group.position.copy(n.pos);
        n.group.rotation.y = n.yaw;
        if (n.fig) animateFigure(n.fig, dt, 0, -1, { art: 'tod', t });
        if (n.creature) animateCreature(n.creature, dt, 0, { art: 'tod', t });
        if (t >= 1) { n.todT = 0; n.group.visible = false; }
      }
      if (n.respawnT <= 0) {
        n.alive = true;
        n.todT = 0;
        n.hp = n.maxHp;
        n.pos.copy(n.home);
        n.hpBar.set(1);
        n.group.visible = true;
        effekte.heilGlitzer(n.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xb48ce0, 18);
        log.info(`${n.def.name} ist wieder da (Respawn)`);
      }
      continue;
    }
    n.aktion?.update(dt);
    n.sprechenT = Math.max(0, (n.sprechenT ?? 0) - dt);
    n.attackCd = Math.max(0, n.attackCd - dt);
    n.staggerT = Math.max(0, (n.staggerT ?? 0) - dt);
    const distToPlayer = n.pos.distanceTo(player.pos);
    let moveSpeed = 0;
    n.aggroT = Math.max(0, (n.aggroT ?? 0) - dt);
    if (n.def.kind === 'gegner' && started
      && (distToPlayer < (n.def.name.toLowerCase().includes('wolf') ? 15 : 13) || (n.aggroT ?? 0) > 0)) {
      // Aggro: verfolgen und angreifen. Wölfe jagen im Rudel (v1.1.3):
      // Wer einen Wolf reizt, hat das ganze Rudel (28 m) am Hals.
      if (n.def.name.toLowerCase().includes('wolf') && (n.aggroT ?? 0) <= 0) {
        for (const m of npcs) {
          if (m.alive && m.def.name.toLowerCase().includes('wolf')
            && m.pos.distanceTo(n.pos) < 28) m.aggroT = 12;
        }
      } else if (n.def.name.toLowerCase().includes('wolf')) {
        n.aggroT = Math.max(n.aggroT ?? 0, distToPlayer < 20 ? 12 : 0);
      }
      n.yaw = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
      if ((n.staggerT ?? 0) > 0) {
        moveSpeed = 0; // taumelt nach schwerem Treffer/Fähigkeit
      } else if (distToPlayer > 1.55) {
        moveSpeed = npcBewegen(n, n.yaw, n.def.name.toLowerCase().includes('wolf') ? 4.4 : n.def.name.toLowerCase().includes('spinne') ? 4.0 : n.def.name.includes('Wildschwein') ? 4.2 : 3.4, dt);
      } else if (n.attackCd <= 0) {
        n.attackCd = 1.3;
        // Biss-Sprung / Waffen-Schlag (figures.ts)
        if (n.creature) n.creature.body.userData.lungeT = 0.38;
        if (n.fig) { if (!n.aktion) n.aktion = new AktionsSpieler(); n.aktion.trigger('sammeln', 0.45, 3); }
        hurtPlayer(Math.round(((n.def.name.includes('Leitwolf') ? 16 : n.def.name.toLowerCase().includes('wolf') ? 11
          : /skelett|bandit|räuber/.test(n.def.name.toLowerCase()) ? 13
          : n.def.name.toLowerCase().includes('spinne') ? 9 : 6) + (n.def.level ?? 1) * 0.9)
          * endgameSchadenFaktor(n)), n.def.name, n.pos); // Strang 4: Boss-Enrage
      }
    } else if (n.def.kind === 'tier' && distToPlayer < 1.7 && started) {
      // Persönlicher Abstand: Tiere stehen dem Spieler nicht im Gesicht.
      // Ruhig wegdrehen und ausweichen statt durch die Kamera zu laufen.
      n.yaw = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z);
      moveSpeed = npcBewegen(n, n.yaw, 2.4, dt);
      n.waitT = Math.max(n.waitT, 0.8);
    } else if (n.def.kind === 'tier' && distToPlayer < 9 && started
      && (n.def.name.includes('Reh') || n.def.name.includes('Hase')
        || n.def.name.includes('Hirsch') || n.def.name.includes('Fuchs')
        || n.def.name.includes('Wildschwein'))) {
      // Scheue Tiere fliehen vom Spieler weg
      n.yaw = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z);
      moveSpeed = npcBewegen(n, n.yaw, n.def.name.includes('Hase') ? 4.6 : 5.4, dt);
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
    } else if (kiEntscheidungen.has(kiIdVon(n)) && (n.def.patrol ?? 0) > 0
      && !/Hafenarbeiter|Träger|Salzarbeiter|Matrose/.test(n.def.name)
      && !(n.def.kind === 'gegner' && distToPlayer < 17)) {
      // KI (Strand C): Tagesablauf/Patrol/Herde/Stuck-Eskalation.
      // Gegner in Aggro-Reichweite laufen weiter über den Zweig oben.
      const e = kiEntscheidungen.get(kiIdVon(n))!;
      n.kiAktion = e.aktion;
      n.yaw = e.yaw;
      if (e.tempo > 0.05) moveSpeed = npcBewegen(n, e.yaw, e.tempo, dt);
      if (e.aktion === 'sprechen' || e.aktion === 'gruss') n.sprechenT = Math.max(n.sprechenT ?? 0, 0.4);
      if (e.aktion === 'grasen' || e.aktion === 'sichern') n.waitT = Math.max(n.waitT, 1);
    } else if ((n.def.patrol ?? 0) > 0) {
      // Patrouille um den Heimatpunkt (Fallback ohne KI, z. B. Kai-Arbeiter)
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
            // patrolZiel (npc-ziele.ts): Ziel nie in Hindernissen –
            // Bürgerin Finn klebt nicht mehr am Marktbrunnen.
            const ziel = patrolZiel({ x: n.home.x, z: n.home.z }, pr, hindernisseCache);
            n.target.set(ziel.x, 0, ziel.z);
          }
          n.waitT = 1.5 + Math.random() * 3.5;
        }
      } else {
        const wunsch = Math.atan2(n.target.x - n.pos.x, n.target.z - n.pos.z);
        n.stuckT = (n.stuckT ?? 0) + dt;
        if (n.stuckT > 14) { // Stuck-Erkennung: Ziel aufgeben, neues würfeln
          n.stuckT = 0; n.target.copy(n.home); n.waitT = 0;
        }
        moveSpeed = npcBewegen(n, wunsch, n.def.kind === 'tier' ? 1.1 : 1.7, dt);
      }
    }
    n.speedNow = moveSpeed;
    n.pos.y = terrain.groundAt(n.pos.x, n.pos.z);
    n.group.position.copy(n.pos);
    n.group.rotation.y = n.yaw;
    if (n.fig) {
      const arbeitet = moveSpeed === 0 && (n.kiAktion === 'arbeiten' || n.def.name.includes('Fischer')
        || n.def.name.includes('Salzarbeiter') || n.def.name.includes('Schmied')
        || n.def.name.includes('Hafenarbeiter') || n.def.name.includes('Matrose')
        || n.def.name.includes('Arbeiter') || n.def.name.includes('Holzfäller')
        || n.def.name.includes('Bergmann'));
      let npcAnim: FigureAction | undefined = n.aktion?.current();
      if (!npcAnim && (n.sprechenT ?? 0) > 0) {
        npcAnim = { art: 'sprechen', t: (performance.now() / 1600 + n.fig.phase) % 1 };
      } else if (!npcAnim && arbeitet) {
        npcAnim = { art: 'arbeiten', t: (performance.now() / 1500 + n.fig.phase) % 1 };
      }
      animateFigure(n.fig, dt, moveSpeed, -1, npcAnim);
    }
    if (n.creature) {
      let tierAnim: CreatureAction | undefined;
      const cur = n.aktion?.current();
      if (cur?.art === 'treffer') tierAnim = { art: 'treffer', t: cur.t };
      else if (n.def.kind === 'gegner' && (n.aggroT ?? 0) > 0 && moveSpeed === 0) {
        tierAnim = { art: 'alarm', t: (performance.now() / 900 + n.creature.phase) % 1 };
      } else if (n.def.kind === 'tier' && moveSpeed === 0 && n.waitT > 0.6) {
        tierAnim = { art: 'fressen', t: (performance.now() / 2100 + n.creature.phase) % 1 };
      }
      animateCreature(n.creature, dt, moveSpeed, tierAnim);
    }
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


/** NPC-Bewegung mit Ausweichen: Wunschrichtung, sonst ±35°/±70° sondieren. */
function npcBewegen(n: (typeof npcs)[number], wunschYaw: number, speed: number, dt: number): number {
  const schritt = speed * dt;
  for (const versatz of [0, 0.6, -0.6, 1.2, -1.2]) {
    const yaw = wunschYaw + versatz;
    const probe = n.pos.clone();
    probe.x += Math.sin(yaw) * Math.max(schritt, 0.35);
    probe.z += Math.cos(yaw) * Math.max(schritt, 0.35);
    const vorher = probe.clone();
    collision?.resolve(probe, 0.4);
    const frei = probe.distanceTo(vorher) < 0.12;
    if (frei || versatz === -1.2) {
      n.yaw = yaw;
      n.pos.x += Math.sin(yaw) * schritt;
      n.pos.z += Math.cos(yaw) * schritt;
      collision?.resolve(n.pos, 0.4);
      return speed;
    }
  }
  return 0;
}

// ---------- Ambient-Leben (v0.9.1, engine/leben.ts) ----------
// Herden, Vogelschwärme/Möwen, Fische, Falter/Libellen, Wimpel im Wind,
// Salzbucht-Meer, schaukelnde Boote, Leuchtturm-Strahl: InstancedMesh-
// Pools mit Distanz-Gating statt Einzelwesen (Draw-Call-Budget).

// ---------- Kamera / Frame ----------
const camTarget = new THREE.Vector3();
function updateCamera(dt: number): void {
  // FOV: Zielen zoomt sanft (kein Blur, keine Auto-Qualität).
  const basisFov = hud.einstellungen.fov;
  const zielFov = zielen && started && !benchmarkLaeuft
    ? basisFov * (waffenArtJetzt() === 'bogen' || waffenArtJetzt() === 'armbrust' ? 0.72 : 0.85) : basisFov;
  if (Math.abs(camera.fov - zielFov) > 0.05) {
    camera.fov += (zielFov - camera.fov) * Math.min(1, dt * 10);
    camera.updateProjectionMatrix();
  }
  if (benchCam) {
    camera.position.copy(benchCam.pos);
    camera.lookAt(benchCam.look);
    playerFig.group.visible = true;
    if (viewWeapon) viewWeapon.visible = false;
    return;
  }
  if (cutsceneSpieler.laeuft() && cutsceneSpieler.kamera) {
    const k = cutsceneSpieler.kamera;
    camera.position.set(k.pos.x, k.pos.y, k.pos.z);
    camera.lookAt(k.blick.x, k.blick.y, k.blick.z);
    playerFig.group.visible = true;
    if (viewWeapon) viewWeapon.visible = false;
    return;
  }
  if (kameraVorSpieler) {
    // Bühne (v1.7.0): Kamera VOR dem Spieler, Charakter LINKS groß
    // im Bild (Blickpunkt nach rechts versetzt, Menü ist rechts).
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    const rx = fz, rz = -fx; // rechts aus Kamerasicht
    camera.position.set(
      player.pos.x + fx * 3.6 + rx * 1.15,
      player.pos.y + 1.55,
      player.pos.z + fz * 3.6 + rz * 1.15);
    camera.lookAt(player.pos.x + rx * 1.15, player.pos.y + 1.05, player.pos.z + rz * 1.15);
    playerFig.group.visible = true;
    if (viewWeapon) viewWeapon.visible = false;
    return;
  }
  if (erstePerson && started) {
    // Ego-Ansicht: Kamera auf Augenhöhe, Körper aus (kein Clipping),
    // Waffe als Viewmodel an der Kamera (Bob + Bogen-Spannung).
    playerFig.group.visible = false;
    const auge = player.pos.clone().add(new THREE.Vector3(0, schwimmt ? 1.42 : 1.62, 0));
    camera.position.copy(auge);
    camera.lookAt(auge.clone().add(blickRichtung()));
    if (viewWeapon) {
      viewWeapon.visible = true;
      const bob = player.speedNow > 0.2 && !schwimmt
        ? Math.sin(performance.now() / 130) * 0.012 : 0;
      const bogen = waffenArtJetzt() === 'bogen' || waffenArtJetzt() === 'armbrust';
      viewWeapon.position.set(
        (bogen ? 0.04 : 0.34) - (zielen ? 0.03 : 0),
        (bogen ? -0.1 : -0.34) + bob + (zielen ? 0.04 : 0),
        (bogen ? -1.02 : -0.62) + (bogenLaedt ? bogenLadung * 0.08 : 0));
      viewWeapon.rotation.z = bogenLaedt ? -bogenLadung * 0.06 : 0;
    }
    return;
  }
  playerFig.group.visible = true;
  if (viewWeapon) viewWeapon.visible = false;
  const drinnen = collision?.insideAt(player.pos, 0.4);
  const effDist = drinnen ? Math.min(camDist, 2.6) : zielen ? Math.min(camDist, 4.2) : camDist;
  camTarget.copy(player.pos).add(new THREE.Vector3(0, 1.7, 0));
  // Schulter-Versatz beim Zielen: Figur steht links vom Fadenkreuz.
  if (zielen) {
    camTarget.x += Math.cos(camYaw) * 0.85;
    camTarget.z += -Math.sin(camYaw) * 0.85;
  }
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
    if (pbrModelle.gruppe.visible) {
      pbrModelle.update(player.pos);
      if (!pbrWartenSeit) pbrWartenSeit = performance.now();
      if (!pbrGestartet && (chunks.ausstehend === 0
        || performance.now() - pbrWartenSeit > 20000)) {
        pbrGestartet = true;
        void pbrModelle.laden(import.meta.env.BASE_URL || './').then(() => {
          log.info(`PBR-Modelle geladen: ${pbrModelle.geladen}/${PBR_MODELLE.length} (glTF, ${pbrModelle.anzahl} Vorkommen aus der Map, instanziert)` +
            (pbrModelle.fehler.length ? ` · Fehler: ${pbrModelle.fehler.join('; ')}` : ''));
          pbrModelle.update(player.pos);
        });
      }
    }
    // NPCs/Portale nur in der Nähe rendern (Draw Calls!). Basis 42 m
    // (v0.9.1), skaliert mit der Sichtweite-Einstellung (205 m = 1×).
    const sichtFaktor = sichtweite / 285;
    npcDistanzGating(npcs.map((n) => ({
      group: n.group, pos: n.pos, alive: n.alive || (n.todT ?? 0) > 0, hpSichtbar: n.alive && n.hp < n.maxHp,
    })), player.pos, {
      sichtWeite: Math.min(72, Math.max(28, 48 * sichtFaktor)),
      schildWeite: Math.min(40, Math.max(18, 28 * sichtFaktor)),
    });
    for (const pv of portalVisuals) {
      pv.group.visible = pv.group.position.distanceTo(player.pos) < 175 * sichtFaktor;
    }
  }
  loader.timeUniform.value = t;

  // Tag/Nacht + Wetter laufen auch im Menü (Vorschau in ESC/Admin),
  // Umgebungssound folgt Wetter und Ort (Keller = kein Regen/Wind).
  wetter.update(dt, player.pos);
  effekte.update(dt, player.pos, !wetter.tag, wetter.wetter);
  const nachtFaktor = istDungeon(map?.id) ? 1
    : THREE.MathUtils.clamp((Math.abs(wetter.stunde - 12.5) - 5.2) / 2.2, 0, 1);
  const nachtMitEreignis = Math.min(1, nachtFaktor + ereignisNachtBoost);
  loader.setNightFactor(nachtMitEreignis);
  leben.update(dt, t, player.pos, nachtMitEreignis);
  nachtlichtPool.update(dt, player.pos, nachtMitEreignis);
  GRAFIK_UNIFORMS.uGrafikZeit.value = t;
  GRAFIK_UNIFORMS.uGrafikNacht.value = nachtMitEreignis;
  GRAFIK_UNIFORMS.uBodenY.value = player.pos.y;
  cutsceneSpieler.update(dt);
  weltTick(dt);
  const musikRegion = regionAusGebiet(aktuelleRegion(), !istDungeon(map?.id), wetter.tag);
  effekte.setRegion(musikRegion);
  sound.update(dt, {
    draussen: !istDungeon(map?.id),
    regen: wetter.wetter === 'regen',
    tag: wetter.tag,
    region: aktuelleRegion(),
  });

  const lootNah = started && !paused ? loot.update(dt, player.pos) : null;
  sammeln.update(dt);
  if (bauen.istModusAn() && started && !paused) {
    bauen.setMaterialQuellen(invAdapter, lager.hauslagerAlsInventar(BASIS_ID, aktuellerLagerOrt()));
    const ziel = player.pos.clone().add(new THREE.Vector3(Math.sin(player.yaw) * 3.2, 0, Math.cos(player.yaw) * 3.2));
    ziel.y = terrain ? terrain.heightAt(ziel.x, ziel.z) : 0;
    const v = bauen.vorschau(ziel, player.yaw);
    hud.setPrompt(`🏠 ${BAUTEILE[bauen.gewaehltesTeil()].name} · ${v.gueltig ? 'Klick: bauen' : (v.gruende[0] ?? 'ungültig')} · Tab/R/X/B`);
  }
  updateCamera(dt);
  // Navi: Raute drehen/wippen + Bildschirm-Marke aufs Ziel projizieren
  if (naviMarke3d.visible) {
    const raute = naviMarke3d.getObjectByName('navi-raute');
    if (raute) {
      raute.rotation.y += dt * 2.4;
      raute.position.y = 2.6 + Math.sin(performance.now() / 420) * 0.28;
    }
  }
  if (naviZiel && started && !paused) {
    const v = new THREE.Vector3(naviZiel.x,
      (terrain ? terrain.groundAt(naviZiel.x, naviZiel.z) : 0) + 3.4, naviZiel.z)
      .project(camera);
    const aufBild = v.z < 1 && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.88;
    hud.setNaviMarke((v.x * 0.5 + 0.5) * window.innerWidth,
      (-v.y * 0.5 + 0.5) * window.innerHeight,
      naviZiel.dist, naviZiel.label, aufBild && naviZiel.dist > 2.2 && naviZiel.dist < 220);
  } else {
    hud.setNaviMarke(0, 0, 0, '', false);
  }
  const schwereLadAnzeige = linkeMaustasteSeit
    ? schwereLadung((performance.now() - linkeMaustasteSeit) / 1000) : 0;
  hud.setFadenkreuz(
    started && !paused && !benchmarkLaeuft && !hud.dialogOpen && !hud.inventoryOpen
      && !hud.gebieteOpen && !bauen.istModusAn()
      && (erstePerson || zielen || istFernkampf() || schwereLadAnzeige > 0),
    zielImFadenkreuz(), bogenLaedt ? bogenLadung : schwereLadAnzeige, trefferMarkeT > 0);
  // TOUCH: Overlay nur im freien Spiel (kein Menü/Panel/Dialog offen).
  touch.setSichtbar(started && !paused && !benchmarkLaeuft && !hud.dialogOpen
    && !hud.inventoryOpen && !hud.gebieteOpen && !hud.questlogOpen
    && !hud.einstellungenOpen && !hud.hilfeOpen && !hud.berufeOpen
    && !charakterPanel.open && !eigenesPanelOffen && !cutsceneSpieler.laeuft());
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
    kampfHudAktualisieren();
    hud.setCoords(player.pos.x, player.pos.y, player.pos.z,
      istDungeon(map.id) ? map.name : gebietName(aktuelleRegion()));
    naviAktualisieren();
    hud.setKompass(THREE.MathUtils.radToDeg(Math.atan2(Math.sin(camYaw), -Math.cos(camYaw))));
    hud.setKartenSpieler(player.pos.x, player.pos.z, camYaw, istDungeon(map.id));
    hud.setWetterText(istDungeon(map.id)
      ? `🕯 ${map.name}`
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
      ...loot.positionen().map((d) => ({ x: d.x, z: d.z, color: d.gold ? '#ffd75e' : d.seltenheit === 'legendaer' ? '#ff8c1a' : d.seltenheit === 'episch' ? '#b45cff' : d.seltenheit === 'selten' ? '#3d9bff' : '#7ee06a', r: 4, clamp: true, diamond: true })),
      ...(naviZiel ? [{ x: naviZiel.x, z: naviZiel.z, color: '#ffd75e', r: 5.5, clamp: true, diamond: true }] : []),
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
      const knotenNah = sammeln.naechsterKnoten(player.pos, 3.4);
      if (bauen.istModusAn()) { /* Bau-Prompt oben */ }
      else if (lootNah) hud.setPrompt(`E – ${dropName(lootNah)} aufheben`);
      else if (knotenNah) hud.setPrompt(`E – ${sammeln.hinweis(knotenNah)}`);
      else if (npc && npc.def.kind !== 'gegner') hud.setPrompt(`E – Mit ${npc.def.name} sprechen`);
      else if (map.id === WELT_ID && Math.hypot(player.pos.x - 16.5, player.pos.z - 30.5) < 4.2)
        hud.setPrompt('E – 🪞 Spiegeltisch (Aussehen ändern)');
      else if (map.id === WELT_ID && GILDENHAUS_ORTE.some((g) =>
        Math.hypot(player.pos.x - g.x, player.pos.z - g.z) < 7))
        hud.setPrompt('E – 🛡 Gildenhaus');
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


// ---------- Benchmark (Hauptmenü, v0.9.2: Kamera-Flug) ----------
// Durchgehender Flug auf sanften Splines über die ganze Welt (kein
// Teleport): Spawn → Markt → Straße → Waldweg → Fluss/Brücke →
// Eichenwald → Salzbucht/Hafen/Schiffe → Ruinen → Friedhof → Nacht
// in Grauwacht → drinnen in der Taverne. Segmente werden getrennt
// gemessen, dazu Effekt-Stresstests (Kampf-Partikel an Mobs, Regen,
// Nebel, viele NPCs/Tiere, Wasser/Hafen, Innenraum-Licht).
// Greift nicht ins Spielgeschehen ein: gestartet=false (keine
// Gegner-Aggro, kein Schaden), Spielerfigur versteckt, Position/
// Zeit/Wetter/Kamera werden danach exakt wiederhergestellt,
// Speichern + Cloud-Map-Wechsel sind während des Laufs gesperrt
// (Guards oben). Abbrechen: Knopf oder ESC, Teilergebnis als Log.
const BENCH_SEGMENTE: BenchmarkSegment[] = [
  { id: 'spawn-markt', name: 'Spawn → Marktplatz', dauerS: 7, stunde: 10.5,
    wetter: 'klar', effekt: 'npcs',
    beschreibung: 'Anflug vom Stadt-Spawn über die Hauptstraße zum Markt, viele NPCs',
    route: [[0, 58, 7], [6, 40, 6], [-7, 24, 5], [0, 13, 6]],
    blick: [[0, 30, 2], [0, 14, 2], [0, 4, 2], [0, -4, 2]] },
  { id: 'markt-strasse', name: 'Markt → Straße → Südtor', dauerS: 6, stunde: 10.5,
    wetter: 'klar', effekt: 'npcs',
    beschreibung: 'Über Marktstände und Taverne die Straße hinunter zum Südtor',
    route: [[0, 13, 6], [8, 26, 5], [4, 44, 6], [0, 62, 8]],
    blick: [[8, 20, 2], [14, 29, 2], [0, 62, 3], [4, 110, 3]] },
  { id: 'waldweg-regen', name: 'Waldweg (Regen)', dauerS: 9, stunde: 11,
    wetter: 'regen', effekt: 'regen',
    beschreibung: 'Tiefflug über den Waldweg im Regen, Flora und Partikel unter Last',
    route: [[0, 62, 8], [14, 150, 10], [-10, 240, 12], [16, 320, 10]],
    blick: [[10, 140, 3], [-6, 235, 3], [14, 330, 3], [18, 345, 2]] },
  { id: 'fluss-bruecke', name: 'Fluss / Brücke (Salzach)', dauerS: 7, stunde: 11.5,
    wetter: 'bewoelkt', effekt: 'wasser',
    beschreibung: 'Über die Brücke und entlang der Salzach, Wasser-Shader und Ufer',
    route: [[16, 320, 9], [24, 342, 7], [6, 362, 8], [-6, 420, 11]],
    blick: [[18, 345, 1], [40, 380, 1], [-20, 430, 2], [-40, 520, 3]] },
  { id: 'eichenwald-kampf', name: 'Eichenwald (Kampf-Effekte)', dauerS: 10, stunde: 12,
    wetter: 'klar', effekt: 'kampf',
    beschreibung: 'Durch den Eichenwald zum Banditenlager, Kampf-Partikel an Wölfen und Banditen',
    route: [[-6, 420, 11], [40, 540, 12], [105, 630, 10], [140, 686, 8]],
    blick: [[65, 450, 2], [80, 580, 2], [120, 660, 2], [150, 700, 2]] },
  { id: 'salzbucht-hafen', name: 'Salzbucht / Hafen / Schiffe', dauerS: 16, stunde: 13,
    wetter: 'klar', effekt: 'wasser',
    beschreibung: 'Großer Überflug zur Salzbucht, Anflug auf Kai und Galeonen, Wasser und Möwen',
    route: [[140, 686, 16], [60, 380, 28], [30, 40, 32], [-20, -300, 28], [-52, -470, 16], [-76, -545, 10]],
    blick: [[0, 560, 4], [0, 120, 4], [-10, -160, 4], [-45, -500, 4], [-95, -560, 6], [-100, -600, 8]] },
  { id: 'ruinen', name: 'Alte Ruinen', dauerS: 10, stunde: 15,
    wetter: 'klar', effekt: 'tiere',
    beschreibung: 'Vom Hafen ostwärts zu den Ruinen, Skelette und Tiere im Blick',
    route: [[-76, -545, 10], [-30, -430, 18], [120, -300, 20], [285, -185, 10]],
    blick: [[-95, -580, 6], [60, -380, 4], [240, -240, 4], [310, -180, 4]] },
  { id: 'goldmarkt', name: 'Goldmarkt / Handelsstadt (Leben Max)', dauerS: 10, stunde: 14,
    wetter: 'klar', effekt: 'npcs',
    beschreibung: 'Über die Oststraße in die Handelsstadt: Markt, Bürger, Arbeiter, Tiere, Auktionshaus',
    route: [[285, -185, 12], [400, -120, 18], [492, -62, 12], [520, -38, 8]],
    blick: [[380, -110, 4], [500, -50, 4], [520, -38, 3], [545, -20, 3]] },
  { id: 'friedhof-nebel', name: 'Friedhof (Nebel)', dauerS: 10, stunde: 17.5,
    wetter: 'nebel', effekt: 'nebel',
    beschreibung: 'Im Abendnebel über den Friedhof, Kapelle und Grabsteine',
    route: [[520, -38, 14], [300, -150, 20], [40, -220, 16], [-168, -252, 7]],
    blick: [[200, -220, 3], [0, -240, 3], [-150, -250, 3], [-180, -262, 3]] },
  { id: 'nacht-stadt', name: 'Nacht in Grauwacht', dauerS: 10, stunde: 23,
    wetter: 'klar', effekt: 'nacht',
    beschreibung: 'Nachts zurück in die Stadt, Laternen, Fensterlicht und Nachtlichter',
    route: [[-168, -252, 9], [-70, -130, 16], [-12, -52, 10], [6, 6, 6], [10, 18, 4]],
    blick: [[-40, -160, 4], [0, -60, 4], [0, -6, 3], [4, 14, 2], [14, 28, 2]] },
  { id: 'taverne-innen', name: 'Drinnen: Taverne', dauerS: 7, stunde: 23,
    wetter: 'klar', effekt: 'innen',
    beschreibung: 'Durch die Tür in die Taverne zu Wirtin Marla, Innenraum-Licht und Möbel',
    route: [[10, 18, 3.2], [12.5, 24, 2.2], [14.5, 28, 2.0], [17.5, 32.5, 1.9]],
    blick: [[14, 28, 1.8], [16.5, 30.5, 1.6], [16.5, 30.5, 1.6], [14, 27, 1.6]] },
];
const BENCH_GESAMT_S = BENCH_SEGMENTE.reduce((a, s) => a + s.dauerS, 0);

// Sampler: frame() meldet jeden Frame hierher, solange gemessen wird.
let benchSampler: {
  frameMs: number[]; drawCalls: number[]; dreiecke: number[];
} | null = null;

function benchmarkFrame(rohDtMs: number, drawCalls: number, dreiecke: number): void {
  if (!benchSampler) return;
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

const benchNaechsterFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Spline-Punkt: xz aus der Kurve, Höhe = Boden + Wegpunkt-Höhe. */
function benchSplinePunkt(
  kurve: THREE.CatmullRomCurve3, t: number, ziel: THREE.Vector3,
): THREE.Vector3 {
  kurve.getPoint(t, ziel);
  const boden = terrain ? terrain.heightAt(ziel.x, ziel.z) : 0;
  ziel.y = boden + ziel.y;
  return ziel;
}

let benchEffektNaechster = 0;
let benchEffektZaehler = 0;
/** Effekt-Stresstest je Segment: Kampf-Partikel an Mobs, Zauber-Glitzer,
 *  Wasser-Funken, Innenraum-Licht – rein visuell, kein Schaden/Spielstand. */
function benchEffektTick(segment: BenchmarkSegment, blick: THREE.Vector3): void {
  const jetzt = performance.now();
  if (jetzt < benchEffektNaechster) return;
  benchEffektNaechster = jetzt + 340;
  benchEffektZaehler++;
  const n = benchEffektZaehler;
  if (segment.effekt === 'kampf') {
    // Nächsten Gegner am Blickziel mit Treffer-/Zauber-Partikeln eindecken.
    let best: RuntimeNpc | null = null, bestD = 90;
    for (const npc of npcs) {
      if (!npc.alive || npc.def.kind !== 'gegner') continue;
      const d = npc.pos.distanceTo(blick);
      if (d < bestD) { bestD = d; best = npc; }
    }
    const ziel = best
      ? best.pos.clone().add(new THREE.Vector3(0, 1.2, 0))
      : blick.clone().add(new THREE.Vector3(0, 1.2, 0));
    if (n % 3 === 0) effekte.heilGlitzer(ziel, 0x8ab8ff, 46); // Zauber
    else if (n % 3 === 1) effekte.trefferFunken(ziel, 0xffb84d, 44); // Treffer
    else effekte.trefferFunken(ziel, 0xff6a3a, 60); // Explosion
    const proj = ziel.clone().project(camera);
    if (proj.z < 1) {
      hud.schadenszahl(`−${18 + (n * 7) % 26}`,
        (proj.x * 0.5 + 0.5) * window.innerWidth,
        (-proj.y * 0.5 + 0.5) * window.innerHeight);
    }
  } else if (segment.effekt === 'wasser') {
    effekte.heilGlitzer(blick.clone().add(new THREE.Vector3(
      Math.sin(n * 2.1) * 6, 0.6, Math.cos(n * 1.7) * 6)), 0x9ad8ff, 30);
  } else if (segment.effekt === 'innen') {
    effekte.heilGlitzer(blick.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xffc98a, 22);
  } else if (segment.effekt === 'nacht') {
    effekte.heilGlitzer(blick.clone().add(new THREE.Vector3(
      Math.sin(n * 1.3) * 8, 2.6, Math.cos(n * 1.1) * 8)), 0xffd75e, 18);
  }
  // regen/nebel/npcs/tiere: Wetter + Weltleben sind selbst der Stresstest.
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
  // mit einer Flugposition feuert (wird nicht neu ausgelöst).
  if (speichernTimer !== null) { window.clearTimeout(speichernTimer); speichernTimer = null; }

  // Ausgangszustand exakt merken (wird im finally wiederhergestellt).
  const vorher = {
    mapId: map.id,
    pos: player.pos.clone(), yaw: player.yaw, vy: player.vy,
    grounded: player.grounded, fly: player.fly, flyY: player.flyY,
    camYaw, camPitch, camDist, started, paused,
    stunde: wetter.stunde, automatik: wetter.automatik, wetterArt: wetter.wetter,
    figurSichtbar: playerFig.group.visible,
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
    playerFig.group.visible = false;
    log.info(`Benchmark-Flug gestartet (${BENCH_SEGMENTE.length} Segmente, ca. ${BENCH_GESAMT_S} s, ` +
      'Kampf/Wetter/NPC/Wasser/Innenraum-Stresstests)');
    // Route liegt in der einen Welt; aus dem Keller erst dorthin.
    if (map.id !== WELT_ID) {
      hud.showBenchmarkProgress(0, BENCH_SEGMENTE.length, 'Welt wird geladen …',
        'Benchmark-Flug startet in der Oberwelt.', 0, lastPerf.fps);
      traveling = true;
      try { await loadMap(WELT_ID); } finally { traveling = false; }
      playerFig.group.visible = false;
    }
    // Gestreamte Zellen erst komplett abwarten, sonst misst der Flug
    // eine halb gebaute Welt (und das Streaming selbst frisst Frames).
    if (chunks.ausstehend > 0) {
      hud.showBenchmarkProgress(0, BENCH_SEGMENTE.length, 'Welt streamt noch …',
        `${chunks.ausstehend} Zellen werden noch gebaut, Benchmark startet danach.`, 0, lastPerf.fps);
      log.info(`Benchmark wartet auf ${chunks.ausstehend} gestreamte Zellen`);
      await chunks.wennFertig();
    }
    wetter.automatik = false;
    
    const camPos = new THREE.Vector3();
    const lookPos = new THREE.Vector3();
    let vergangenS = 0;
    let stundeVon = BENCH_SEGMENTE[0].stunde;
    for (let i = 0; i < BENCH_SEGMENTE.length; i++) {
      if (benchmarkAbbruch) break;
      const segment = BENCH_SEGMENTE[i];
      benchmarkSegmentName = segment.name;
      wetter.setWeather(segment.wetter);
            const routeKurve = new THREE.CatmullRomCurve3(
        segment.route.map(([x, z, h]) => new THREE.Vector3(x, h, z)), false, 'centripetal');
      const blickKurve = new THREE.CatmullRomCurve3(
        segment.blick.map(([x, z, h]) => new THREE.Vector3(x, h, z)), false, 'centripetal');
      // Aufwärmen nur ganz am Anfang (Chunks/Texturen), danach fließt
      // der Flug ohne Schnitt durch alle Segmente.
      if (i === 0) {
        benchSplinePunkt(routeKurve, 0, camPos);
        benchSplinePunkt(blickKurve, 0, lookPos);
        benchCam = { pos: camPos.clone(), look: lookPos.clone() };
        player.pos.set(camPos.x, terrain ? terrain.groundAt(camPos.x, camPos.z) : 0, camPos.z);
        chunks.updateVisibility(player.pos);
        const warmStart = performance.now();
        while (performance.now() - warmStart < 1200 && !benchmarkAbbruch) {
          hud.showBenchmarkProgress(1, BENCH_SEGMENTE.length, segment.name,
            'Aufwärmen – Welt lädt ein, gleich geht der Flug los. ESC bricht ab.',
            0, lastPerf.fps);
          await benchNaechsterFrame();
        }
        if (benchmarkAbbruch) break;
      }
      benchSampler = { frameMs: [], drawCalls: [], dreiecke: [] };
      benchEffektNaechster = 0;
      const segStart = performance.now();
      let letzteAnzeige = 0;
      while (!benchmarkAbbruch) {
        const anteilRoh = (performance.now() - segStart) / (segment.dauerS * 1000);
        if (anteilRoh >= 1) break;
        // Smootherstep: sanftes An-/Ausgleiten an Segmentgrenzen.
        const t = anteilRoh * anteilRoh * anteilRoh
          * (anteilRoh * (anteilRoh * 6 - 15) + 10);
        benchSplinePunkt(routeKurve, t, camPos);
        benchSplinePunkt(blickKurve, t, lookPos);
        benchCam = { pos: camPos.clone(), look: lookPos.clone() };
        // Fokuspunkt für Chunk-Sichtbarkeit/NPC-Gating/Effekte = Kamera.
        player.pos.set(camPos.x, terrain ? terrain.groundAt(camPos.x, camPos.z) : 0, camPos.z);
        camYaw = Math.atan2(lookPos.x - camPos.x, lookPos.z - camPos.z);
        player.yaw = camYaw;
        // Tageszeit sanft ins Segment überblenden (kürzester Weg über 24 h).
        let stundenDiff = segment.stunde - stundeVon;
        if (stundenDiff > 12) stundenDiff -= 24;
        if (stundenDiff < -12) stundenDiff += 24;
        wetter.setTime(stundeVon + stundenDiff * t);
        benchEffektTick(segment, lookPos);
        if (performance.now() - letzteAnzeige > 120) {
          letzteAnzeige = performance.now();
          hud.showBenchmarkProgress(i + 1, BENCH_SEGMENTE.length, segment.name,
            `${segment.beschreibung} · Wetter ${segment.wetter} · Effekt-Test ${segment.effekt} · ESC bricht ab.`,
            (vergangenS + anteilRoh * segment.dauerS) / BENCH_GESAMT_S, lastPerf.fps);
        }
        await benchNaechsterFrame();
      }
      const roh = benchSampler;
      benchSampler = null;
      if (benchmarkAbbruch) break;
      if (roh.frameMs.length < 1) {
        log.warn('Benchmark: kaum Frames gemessen – Tab im Hintergrund? Lauf abgebrochen.');
        benchmarkAbbruch = true;
        break;
      }
      vergangenS += segment.dauerS;
      stundeVon = segment.stunde;
      const cs = chunks.stats();
      const rs = loader.stats();
      const rohDaten: BenchmarkRohdaten = {
        segment,
        x: camPos.x, y: camPos.y, z: camPos.z,
        gebaeude: segment.effekt === 'innen'
          ? collision?.insideAt(player.pos, 0.2)?.name ?? 'Taverne' : null,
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
      log.info(`Benchmark-Segment ${i + 1}/${BENCH_SEGMENTE.length} ${segment.name}: ` +
        `${ergebnis.fpsAvg.toFixed(1)} FPS Ø, 1 % Low ${ergebnis.fpsLow1.toFixed(1)}, ` +
        `${Math.round(ergebnis.drawCallsAvg)} Draw Calls Ø`);
    }
  } catch (err) {
    fehler = err instanceof Error ? err.message : String(err);
    log.error(`Benchmark-Fehler: ${fehler}`);
  } finally {
    benchSampler = null;
    benchCam = null;
    benchmarkSegmentName = null;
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
      playerFig.group.visible = vorher.figurSichtbar;
      playerFig.group.position.copy(player.pos);
      camYaw = vorher.camYaw;
      camPitch = vorher.camPitch;
      camDist = vorher.camDist;
      wetter.setTime(vorher.stunde);
      wetter.automatik = vorher.automatik;
      wetter.setWeather(vorher.wetterArt);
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
    segmenteGesamt: BENCH_SEGMENTE.length,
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
    ? '📊 Benchmark-Flug abgebrochen – Teilergebnis mit Log ist da.'
    : '📊 Benchmark-Flug fertig – Log kopieren oder als .txt laden.');
  log.info(`Benchmark-Flug ${bericht.abgebrochen ? 'abgebrochen' : 'fertig'}: ` +
    `${ergebnisse.length}/${BENCH_SEGMENTE.length} Segmente, Log bereit`);
}

// ---------- Test-Hooks (Playwright) ----------
interface AuralisHooks {
  ready: boolean;
  perf: () => { fps: number; drawCalls: number; triangles: number; activeCells: number; textures: number; vramEstimateMB: number };
  teleport: (x: number, z: number) => void;
  mapId: () => string | null;
  questState: () => string;
  naviState: () => { x: number; z: number; label: string; dist: number } | null;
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
  benchmarkState: () => { laeuft: boolean; segment: string | null; ergebnisse: number };
  benchmarkLog: () => string | null;
  startBenchmark: () => Promise<void>;
  einstellungen: () => Einstellungen;
  einstellungenOffen: () => boolean;
  ansicht: () => string;
  setAnsicht: (ego: boolean) => void;
  zielenTest: () => void;
  aktionTest: (art: string) => void;
  schwimmt: () => boolean;
  waffeTest: (id: string) => void;
  storyTest: () => string | null;
  storyState: () => { codex: number; entscheidungen: number; szeneOffen: boolean };
  v160: () => Record<string, unknown>;
  /** Kampf-Zustand (Strang 3) für Tests/Diagnose. */
  kampfState: () => Record<string, unknown>;
  /** TOUCH: Handy-Steuerung-Zustand für Tests/Diagnose. */
  touchState: () => Record<string, unknown>;
  /** Endgame-Zustand (Strang 4) für Tests/Diagnose. */
  endgameState: () => Record<string, unknown>;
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
  questState: () => quests.leitfaden().questId ?? 'fertig',
  naviState: () => naviZiel ? { ...naviZiel } : null,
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
    segment: benchmarkSegmentName,
    ergebnisse: benchmarkLetzterBericht?.ergebnisse.length ?? 0,
  }),
  benchmarkLog: () => benchmarkLetzterBericht?.log ?? null,
  startBenchmark: () => benchmarkStarten(),
  einstellungen: () => ({ ...hud.einstellungen }),
  einstellungenOffen: () => hud.einstellungenOpen,
  ansicht: () => (erstePerson ? 'ego' : 'dritte'),
  setAnsicht: (ego) => { if (ego !== erstePerson) ansichtWechseln(); },
  zielenTest: () => { zielen = true; bogenLaedt = waffenArtJetzt() === 'bogen'; bogenLadung = 0.8; },
  aktionTest: (art) => spielerAktion.trigger(art as never, 1.4, 8),
  schwimmt: () => schwimmt,
  waffeTest: (id) => { inventar.hinzufuegen(id, 1); const i = inventar.slots.findIndex((x) => x?.id === id); if (i >= 0) inventar.ausruesten(i, 99); spielerFigurNeu(); },
  storyTest: () => { const n = nearestNpc(12); if (n) talkTo(n); return n?.def.name ?? null; },
  storyState: () => ({ codex: quests.codex().length,
    entscheidungen: quests.entscheidungenListe().length, szeneOffen: hud.szeneOpen }),
  v160: () => ({
    name: spielerName, erstellungFertig, spielTag,
    gilde: gildenStand.anzeige(), buffs: gasthausBuffs.buffs.map((b) => b.label),
    faktoren: buffFaktoren(), berufe: berufeStand,
    ereignisse: weltEreignisse.sichtbare().map((e) => e.def.id),
    stimmenAn: stimmen.aktiv, cutscene: cutsceneSpieler.laeuft(),
    kiRegistriert: kiRegistriert.size, kameraVorSpieler,
    pbrGeladen: pbrModelle.geladen, pbrDrawCalls: pbrModelle.drawCalls(),
    pbrAnzahl: pbrModelle.anzahl,
    pbrFehler: pbrModelle.fehler, buehne: buehneRueckkehr !== null,
  }),
  kampfState: () => ({
    ausdauer: Math.round(kampf.ausdauer),
    maxAusdauer: kampf.maxAusdauer(waffenArtTyp()),
    blockt: kampf.blockt, gebrochen: kampf.blockGebrochen,
    unverwundbar: kampf.unverwundbar, weichtAus: kampf.weichtAus,
    waffenArt: waffenArtTyp(),
    waffenStufe: kampf.boni(waffenArtTyp()).stufe,
    waffenXp: { ...kampf.waffenXp },
    cooldowns: faehigkeitenFuer(waffenArtTyp()).map((d) => ({
      id: d.id, rest: Math.round(kampf.cooldownRest(d) * 10) / 10,
    })),
    staggerGegner: npcs.filter((n) => (n.staggerT ?? 0) > 0).length,
  }),
  endgameState: () => ({
    stand: endgameStand.serialisieren(),
    weltbosseAktiv: [...weltbossRuntime.keys()],
    weltbossStatus: WELTBOSSE.map((def) => weltbossStatus(def, spielTag, wetter.stunde,
      endgameStand.daten.weltbossBesiegt[def.id] ?? null).phase),
    raidAktiv: raidLauf.aktiv, raidBoss: raidBossNpc?.def.name ?? null,
    pvpInZone: pvp.inZone, pvpGegner: pvp.npc?.def.name ?? null,
    kriegAktiv: kriegLauf.aktiv, kriegPunkte: kriegLauf.punkte,
    ziel: endgameZiel?.label ?? null, tracker: endgameTrackerText(),
    markierungen: endgameMarkierungen !== null,
  }),
  // TOUCH
  touchState: () => ({
    aktiv: touch.aktiv, vektor: { ...touch.vektor },
    angriffGehalten: touch.angriffGehalten,
    blockenGehalten: touch.blockenGehalten, blockt: kampf.blockt,
    camYaw, camPitch, camDist,
  }),
};
(window as unknown as { __auralis: AuralisHooks }).__auralis = hooks;

// ---------- Boot ----------
async function boot(): Promise<void> {
  const cat = catalogStats();
  log.info(`Auralis Neu v${SPIEL_VERSION} startet · Katalog: ${cat.types} Typen · Eine Welt (1792 m): ${GEBIETE.map((g) => g.name).join(', ')}`);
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
  // Cloud-Welt: Cache/Repo ZUERST laden und sofort spielbereit sein.
  // Der Cloud-Check blockierte früher den Start (bis 6 s Zeitlimit,
  // bei langsamem Netz volle 6 s vor der ersten Welt). Jetzt läuft er
  // nach dem Boot im Hintergrund und wendet neuere Maps über
  // cloudWeltPruefen/cloudMapsAnwenden an (laufende Map wird ohne
  // Charakterverlust aktualisiert, Position bleibt). Testmap bleibt lokal.
  const istTestmap = bootParams.get('testmap') === '1';
  if (!istTestmap) {
    const tCache = performance.now();
    weltCacheLaden();
    log.info(`Cloud-Cache geprüft: ${((performance.now() - tCache) / 1000).toFixed(2).replace('.', ',')} s (lokal, kein Netz)`);
  }
  hud.weltAufbauFortschritt('Welt wird geladen …', 0.02);
  await loadMap(startMap);
  ready = true;
  ladezeitMs = performance.now() - BOOT_START;
  log.info(`Ladezeit Boot: ${(ladezeitMs / 1000).toFixed(2).replace('.', ',')} s bis spielbereit (Cloud-Check läuft danach im Hintergrund)`);
  if (!istTestmap && cloud.konfiguriert) {
    const tCloud = performance.now();
    void cloudWeltPruefen()
      .then(() => log.info(`Cloud-Check (Hintergrund, nicht blockierend): ${((performance.now() - tCloud) / 1000).toFixed(2).replace('.', ',')} s`))
      .catch((err: unknown) => log.warn(`Cloud-Check fehlgeschlagen, lokale Welt gilt: ${String(err)}`));
  }
  if (pendingSlots) {
    const slots = pendingSlots;
    pendingSlots = null;
    await slotsUebernehmen(slots, 'cloud');
    profilBereit = true;
    charakterSlotsPersistieren();
    const aktiv = charakterSlots.slots[charakterSlots.aktivIndex];
    hud.toast(`☁ Konto-Charaktere geladen${aktiv ? `: ${aktiv.name}, Stufe ${aktiv.stand.level}` : ''}`);
  } else if (charakterSlots.slots.some((slot) => slot !== null)) {
    await slotsUebernehmen(charakterSlots, 'lokal');
  } else {
    // Erster Start / Altspieler ohne Slot-Datei: laufender Stand wird
    // Slot 1, sobald ein Charakter existiert oder erstellt wurde.
    slotsInitialisiert = true;
    aktivenSlotSynchronisieren();
    charakterSlotsPersistieren();
    charakterSlotsAnzeigen();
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
