// Editor-Kern von „Auralis Neu“ (v0.4.0: eine Welt + Keller, Weg-/Fluss-
// Werkzeuge, Mehrfachauswahl, Kopieren/Einfügen, Snap). Editor bleibt stumm.
// Vertrag: src/world/mapformat.ts. Katalog/Maps kommen vom Spiel-Strang
// (src/world/catalog.ts, src/maps/*.json) und werden defensiv geladen:
// Fehlen sie, läuft der Editor mit Fallback-Katalog + Platzhalter-Maps.
// Koordinaten: Map-Mitte (0,0), Nord = -Z, Ost = +X, Y = Höhe.

import * as THREE from 'three';
import {
  newId, validateMap,
  type GameMap, type MapLinePoint, type MapNpc, type MapObject, type MapPath,
  type MapPortal, type MapRiver, type GroundPaint,
} from '../world/mapformat';
import { pathGeometry, pathMaterialKey, riverWaterGeometry } from '../world/landscape';
import { weltUvLokal } from '../world/catalog';
import { brauchtPbrSeed, pbrSeedObjekte } from '../world/pbr-seed';
import type {
  Catalog, CatalogEntry, GebietInfo, SculptSettings, Selection, SnapMode, TextureSets, ToolMode,
} from './types';
import { FALLBACK_CATALOG, unknownTypeEntry } from './fallback-catalog';
import { MaterialFactory } from './materials';
import { TerrainModel, buildTerrainMesh, type SculptBounds, type SculptMode } from './terrain';
import { Panels, type EditorHost, type EditorStats, type PortalTargetInfo } from './panels';
import { buildValidationReport, dayPreviewAt, regionStats, type ValidationIssue } from './qol';
import { cloud } from '../net/firebase';
import { loginBox } from '../ui/login';
import { GEBIETE as REGISTRY_GEBIETE, MAP_IDS, WELT_ID } from '../maps/registry';
import { SPIEL_VERSION } from '../version';
import {
  dauerhaftenSpeicherAnfragen, entwurfIndexedDbSpeichern, entwurfLocalStorageLaden,
  entwurfLocalStorageSpeichern, entwurfLokalLaden, entwurfLokalLoeschen,
  neuesterEntwurf, type Entwurf,
} from './entwurf-speicher';

/** Salzbucht-Meer wie im Spiel (src/engine/leben.ts): Höhe + Fläche westlich des Kais. */
const MEER_Y = 0.3;
const MEER_MITTE = { x: -260, z: -562 }; // Plane 360×470 -> x -440..-80, z -797..-327
const EDITOR_EINSTELLUNGEN_KEY = 'auralis-neu-editor-einstellungen-v1';

/** Editor-Einstellungen (eigenes Menü, localStorage, sofort wirksam). */
interface EditorEinstellungen {
  pixelRatio: number; // 0 = volle Schärfe (Gerät)
  schatten: boolean;
  schattenQualitaet: number; // Schattenkarten-Größe
  schattenWeich: boolean;
  sichtFaktor: number; // Nebel-/Sichtweite-Faktor
  stil: 'realistisch' | 'kino' | 'fantasy' | 'duester';
  kameraTempo: number;
  mausTempo: number;
}
const EDITOR_STANDARD: EditorEinstellungen = {
  pixelRatio: 0, schatten: true, schattenQualitaet: 2048, schattenWeich: false,
  sichtFaktor: 1, stil: 'realistisch', kameraTempo: 1, mausTempo: 1,
};
function editorEinstellungenLaden(): EditorEinstellungen {
  try {
    const raw = localStorage.getItem(EDITOR_EINSTELLUNGEN_KEY);
    if (!raw) return { ...EDITOR_STANDARD };
    const p = JSON.parse(raw) as Partial<EditorEinstellungen>;
    const zahl = (v: unknown, standard: number, min: number, max: number): number =>
      typeof v === 'number' && Number.isFinite(v)
        ? Math.min(max, Math.max(min, v)) : standard;
    return {
      pixelRatio: zahl(p.pixelRatio, 0, 0, 3),
      schatten: typeof p.schatten === 'boolean' ? p.schatten : true,
      schattenQualitaet: [512, 1024, 2048, 4096].includes(p.schattenQualitaet ?? 0)
        ? p.schattenQualitaet! : 2048,
      schattenWeich: p.schattenWeich === true,
      sichtFaktor: zahl(p.sichtFaktor, 1, 0.4, 2.5),
      stil: ['realistisch', 'kino', 'fantasy', 'duester'].includes(p.stil ?? '')
        ? p.stil! : 'realistisch',
      kameraTempo: zahl(p.kameraTempo, 1, 0.4, 2.5),
      mausTempo: zahl(p.mausTempo, 1, 0.4, 2.5),
    };
  } catch {
    return { ...EDITOR_STANDARD };
  }
}
const LAST_MAP_KEY = 'auralis-neu-editor-letzte-map';
const TESTMAP_KEY = 'auralis-neu-testmap';
const CLIPBOARD_KEY = 'auralis-neu-editor-zwischenablage';
const HISTORY_LIMIT = 100;

// Eine Welt (welt.json) mit Regionen Grauwacht/Eichenwald/Salzbucht plus
// Keller-Dungeon. Klick auf eine Region fliegt in der einen Welt dorthin.
const ART_LABEL: Record<string, string> = { stadt: 'Stadt', gebiet: 'Gebiet', dungeon: 'Dungeon' };
export const GEBIETE: {
  id: string; label: string; art: string; beschreibung: string;
  x?: number; z?: number; yaw?: number;
}[] = REGISTRY_GEBIETE.map((g) => ({
  id: g.id,
  label: g.name,
  art: ART_LABEL[g.art] ?? g.art,
  beschreibung: g.beschreibung,
  x: g.x, z: g.z, yaw: g.yaw,
}));
/** Snap-Stufen in der Reihenfolge, in der G sie durchwechselt. */
const SNAP_STEPS: SnapMode[] = [4, 2, 1, 0.25, 0];

type ClipboardItem =
  | { kind: 'object'; data: MapObject }
  | { kind: 'npc'; data: MapNpc }
  | { kind: 'portal'; data: MapPortal };

type Placement =
  | { kind: 'object'; type: string; ry: number }
  | { kind: 'npc' | 'portal' | 'spawn'; ry: number };

interface Template {
  entry: CatalogEntry;
  parts: { geometry: THREE.BufferGeometry; material: THREE.Material; materialKey: string }[];
}

const NPC_COLORS: Record<MapNpc['kind'], string> = {
  haendler: '#e0a83c', questgeber: '#3ec6b8', wache: '#5b8dd9', gegner: '#e5604f', tier: '#8fae4c',
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function cloneMap(map: GameMap): GameMap {
  return structuredClone(map);
}

/** Platzhalter-Maps, falls welt.json/keller.json fehlen. */
function starterMaps(): Record<string, GameMap> {
  const welt: GameMap = {
    version: 1, id: 'welt', name: 'Eine Welt (Platzhalter)', size: 512,
    spawn: { x: 0, z: 34, yaw: Math.PI },
    terrain: { seed: 1337, heightScale: 8, texture: 'grass', flatten: [{ x: 0, z: 0, r: 60 }] },
    regions: [
      { id: 'grauwacht', name: 'Grauwacht', art: 'stadt', beschreibung: '', x: 0, z: 0, yaw: Math.PI, r: 160 },
      { id: 'wald', name: 'Eichenwald', art: 'gebiet', beschreibung: '', x: 0, z: 180, yaw: Math.PI, r: 140 },
      { id: 'hafen', name: 'Salzbucht', art: 'gebiet', beschreibung: '', x: 0, z: -180, yaw: Math.PI, r: 140 },
    ],
    paths: [{
      id: 'weg-platzhalter', name: 'Hauptweg', kind: 'weg', width: 4,
      points: [{ x: 0, z: 200 }, { x: 0, z: 0 }, { x: 0, z: -200 }],
    }],
    rivers: [{
      id: 'fluss-platzhalter', name: 'Fluss', width: 9, depth: 1.6,
      points: [{ x: 150, z: 220, y: 1 }, { x: 90, z: 60, y: 0 }, { x: 130, z: -120, y: -1 }, { x: 180, z: -230, y: -1.5 }],
    }],
    flora: { seed: 42, density: 1 },
    objects: [], npcs: [], portals: [],
  };
  const add = (map: GameMap, type: string, x: number, z: number, ry = 0, s = 1): void => {
    map.objects.push({ id: newId(type), type, x, y: 0, z, ry, s });
  };
  add(welt, 'kirche', 0, -30);
  add(welt, 'brunnen', 0, 0);
  add(welt, 'haus', -20, -18, Math.PI / 2);
  add(welt, 'haus2', 21, -16, -Math.PI / 2);
  add(welt, 'schmiede', 22, 10, -Math.PI / 2);
  add(welt, 'marktstand', -9, -8, 0.4);
  add(welt, 'tor', 0, 44);
  add(welt, 'baum', -34, -6); add(welt, 'eiche-alt', 36, 120);
  add(welt, 'tanne', -40, 160); add(welt, 'birke', 42, -150);
  add(welt, 'bruecke', 90, 60, 0.8, 1.4);
  welt.npcs.push(
    { id: newId('npc'), kind: 'questgeber', name: 'Bürgermeisterin Elna', x: 3, z: -8, ry: Math.PI, level: 10, patrol: 0 },
    { id: newId('npc'), kind: 'tier', name: 'Reh', x: -30, z: 150, ry: 1, level: 1, patrol: 12 },
  );
  welt.portals.push({
    id: 'keller-portal', x: 13, z: 18, ry: -Math.PI / 2,
    label: 'Keller der Taverne', toMap: 'keller', toPortal: 'eingang',
  });

  const keller: GameMap = {
    version: 1, id: 'keller', name: 'Keller (Platzhalter)', size: 96,
    spawn: { x: 0, z: 30, yaw: Math.PI },
    terrain: { seed: 7, heightScale: 0, texture: 'stone', flatten: [] },
    objects: [], npcs: [], portals: [],
  };
  add(keller, 'mauer', -12, 10, Math.PI / 2); add(keller, 'mauer', 12, 10, Math.PI / 2);
  add(keller, 'kiste', -8, 22); add(keller, 'fass', 8, 24);
  add(keller, 'lampe', -10, 16); add(keller, 'lampe', 10, 16);
  keller.npcs.push(
    { id: newId('npc'), kind: 'gegner', name: 'Kellerratte', x: -4, z: -8, ry: 0, level: 2, patrol: 8 },
  );
  keller.portals.push({
    id: 'eingang', x: 0, z: 36, ry: 0,
    label: 'Hinauf in die Taverne', toMap: 'welt', toPortal: 'keller-portal',
  });
  return { welt, keller };
}

function makeLabel(text: string, accent = '#e0a83c'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(10,14,20,0.78)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    const r = 26;
    ctx.beginPath();
    ctx.roundRect(6, 18, canvas.width - 12, 60, r);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2f5fa';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 34;
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    while (ctx.measureText(text).width > canvas.width - 44 && size > 16) {
      size -= 2;
      ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    }
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(5.2, 1.3, 1);
  sprite.name = 'label';
  return sprite;
}

export class Editor implements EditorHost {
  catalog: Catalog = { ...FALLBACK_CATALOG };
  catalogSource: 'spiel' | 'fallback' = 'fallback';

  private map: GameMap = starterMaps().welt;
  private lineGroup = new THREE.Group();
  private lineTool: { kind: 'path' | 'river'; points: MapLinePoint[] } | null = null;
  private groundPaintTool: { kind: GroundPaint['kind']; r: number } | null = null;
  /** Terraforming-Pinsel (Landschafts-Tab), null = aus. */
  private sculptTool: SculptSettings | null = null;
  /** Laufender Pinsel-Strich: Snapshot für EINEN Undo-Schritt + betroffene Region. */
  private sculptStroke: {
    before: string; bounds: SculptBounds; lastX: number; lastZ: number;
    lastStampAt: number; targetHeight: number | null;
  } | null = null;
  /**
   * true = Landschaft/Boden geändert (Terraforming oder Bodenpinsel), aber
   * Splat/Boden-Blend + Wege/Fluss-Linien noch NICHT neu gezeichnet.
   * Erst der Go-Button im Landschafts-Tab rechnet das (Ronny: erst
   * terraformen, dann Texturen anpassen – kein 2–5-s-Hänger pro Strich).
   */
  private texturesDirty = false;
  /** Salzbucht-Meer (nur Welt-Map mit hafen-Region), einmal gebaut, nie auswählbar. */
  private seaMesh: THREE.Mesh | null = null;
  private seaMat: THREE.ShaderMaterial | null = null;
  /** Vorschau-Ring des Pinsels, folgt der Geländehöhe. */
  private sculptRing: THREE.LineLoop;
  private draftLine: THREE.Line | null = null;
  private builtinMaps: Record<string, GameMap> = {};
  /** Repo-Basis je Map (vor Cloud-Übernahme) für den Alt-Cloud-Schutz. */
  private repoBasis = new Map<string, { objekte: number; regionen: number }>();
  /** Cloud-Stand je Map (Version/Zeit), sobald geprüft. */
  private cloudStand = new Map<string, { version: number; updatedAtMs: number; verworfen?: boolean }>();
  /** Quelle der aktuell geladenen Map für die Stand-Anzeige. */
  private mapQuelle = 'Repo (mitgeliefert)';
  /** true = aktuelle Map weicht von der Live-Map ab (unveröffentlicht). */
  private mapDirty = false;
  /** JSON der Live-Map (Baseline für „unveröffentlicht“), null = keine Live-Map (neu/Datei). */
  private liveBaselineJson: string | null = null;
  /** Bekannte Entwürfe je Map (lokal/Cloud), für Gebiete-Liste + Banner. */
  private bekannteEntwuerfe = new Map<string, Entwurf>();
  /** Schon angebotene Entwürfe (mapId|quelle|savedAtMs) – kein Banner-Dauerfeuer. */
  private angeboteneEntwuerfe = new Set<string>();
  private autosaveSeq = 0;
  private cloudEntwurfTimer: number | null = null;
  private cloudEntwurfStatus: 'aus' | 'wartet' | 'laeuft' | 'ok' | 'fehler' = 'aus';
  private cloudEntwurfFehlerGemeldet = false;
  private letzterAutosaveText = '';
  private builtinAvailable: Record<string, boolean> = Object.fromEntries(MAP_IDS.map((id) => [id, false]));
  private textureSets: TextureSets = {};
  /** Primäre Auswahl (Eigenschaften-Panel); die volle Menge steht in selectionSet. */
  private selection: Selection | null = null;
  /** Mehrfachauswahl als Menge von „kind:id“-Schlüsseln, primäre Auswahl inklusive. */
  private selectionSet = new Set<string>();
  private clipboard: ClipboardItem[] = [];
  /** Wie oft dieselbe Zwischenablage schon eingefügt wurde (Versatz wächst). */
  private pasteStreak = 0;
  private placement: Placement | null = null;
  /** Aktives Werkzeug der Werkzeugleiste (v1.1.6), Standard Auswahl. */
  private toolMode: ToolMode = 'auswahl';
  private snap: SnapMode = 1;
  private undoStack: string[] = [];
  private redoStack: string[] = [];

  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera!: THREE.PerspectiveCamera;
  private panels!: Panels;
  private materials!: MaterialFactory;
  private terrainModel = new TerrainModel(this.map);
  private terrainMesh: THREE.Group | null = null;
  /** Haupt-Raster (immer 4-m-Linien) + feines Raster in Snap-Weite. */
  private grid: THREE.GridHelper | null = null;
  private gridFine: THREE.GridHelper | null = null;
  private gridVisible = true;
  private border: THREE.LineLoop | null = null;
  private northMarker: THREE.Group | null = null;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private skyUniforms: Record<string, { value: THREE.Color }> | null = null;
  /** Sonnen-Versatz zum Kamera-Ziel; Tag/Nacht-Vorschau ändert nur diesen + Lichtwerte. */
  private sunOffset = new THREE.Vector3(90, 140, 55);
  /** Aktive Tag/Nacht-Vorschau (Uhrzeit) oder null = Standardlicht. */
  private dayPreviewHour: number | null = null;
  private entityGroup = new THREE.Group();
  private nodes = new Map<string, THREE.Group>();
  private templates = new Map<string, Template>();
  private labelSprites: THREE.Sprite[] = [];
  private labelsVisible = true;
  private portalDiscs: THREE.Mesh[] = [];

  /** Markierungen (Box + Ring) je ausgewähltem Eintrag, als wiederverwendeter Pool. */
  private selectionVisuals: { box: THREE.LineSegments; ring: THREE.Mesh }[] = [];
  private selectionVisualGroup = new THREE.Group();
  /** Lokale Bounding-Box je Knoten (für Markierungen, ohne Neu-Traversieren). */
  private boxCache = new Map<string, THREE.Box3>();
  private ghost: THREE.Group | null = null;
  private ghostRing: THREE.Mesh;

  // Kamera (Orbit): Ziel + Kugelkoordinaten.
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camRadius = 90;
  private camTheta = 0;
  private camPhi = 0.95;
  private flyAnim: { t: number; fromT: THREE.Vector3; toT: THREE.Vector3; fromR: number; toR: number } | null = null;
  private keys = new Set<string>();
  private einstellungen = editorEinstellungenLaden();
  private lastPointerNdc: THREE.Vector2 | null = null;
  private mouseGround: THREE.Vector3 | null = null;
  private fps = 0;

  constructor() {
    const ringGeo = new THREE.RingGeometry(0.92, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.ghostRing = new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({
      color: 0x3ec6b8, depthTest: false, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
    }));
    this.ghostRing.renderOrder = 998;
    this.ghostRing.visible = false;
    const sculptGeo = new THREE.BufferGeometry();
    sculptGeo.setAttribute('position',
      new THREE.BufferAttribute(new Float32Array(65 * 3), 3));
    this.sculptRing = new THREE.LineLoop(sculptGeo, new THREE.LineBasicMaterial({
      color: 0xe0a83c, depthTest: false, transparent: true, opacity: 0.95,
    }));
    this.sculptRing.renderOrder = 998;
    this.sculptRing.visible = false;
    this.sculptRing.frustumCulled = false;
  }

  async init(): Promise<void> {
    this.setupRenderer();
    await this.loadCatalogAndMaps();
    this.materials = new MaterialFactory(this.renderer, this.textureSets);
    this.measureCatalog();
    this.panels = new Panels(this);
    this.bindInput();
    this.setupEinstellungen();
    this.scene.add(this.entityGroup, this.lineGroup, this.selectionVisualGroup, this.ghostRing, this.sculptRing);

    // Editor-Version = Spielversion (eine Quelle: src/version.ts).
    const brand = document.getElementById('brand-version');
    if (brand) brand.textContent = `Editor · v${SPIEL_VERSION} – Eine Welt`;
    document.title = `Auralis Neu – Editor v${SPIEL_VERSION}`;
    // Start-Map ist IMMER die neueste Live-Map (Repo, danach Cloud-Check
    // in setupCloud). Ein alter lokaler Entwurf blockiert sie nicht mehr,
    // geht aber auch nicht verloren: Er wird per Banner angeboten und
    // erst auf Klick geladen (Ronny: „lädt nie die neueste Map“).
    this.mapQuelle = this.builtinAvailable[WELT_ID] ? 'Live-Map aus dem Spiel (Repo)' : 'Platzhalter';
    this.loadMap(this.builtinOrStarter(WELT_ID), { frameCamera: true, silent: true, autosave: false });
    if (!this.builtinAvailable[WELT_ID]) {
      this.panels.toast('Platzhalter-Welt geladen – src/maps/welt.json fehlt noch.');
    }
    this.setupSicherung();
    this.entwurfAnbieten(WELT_ID);
    this.setupCloud();
    this.installHooks();
    this.animate();
  }

  /** Konto + „Online veröffentlichen“ (Firebase, siehe FIREBASE.md). */
  private setupCloud(): void {
    const btnPublish = document.getElementById('btn-publish') as HTMLButtonElement | null;
    const btnLogin = document.getElementById('btn-login') as HTMLButtonElement | null;
    const login = loginBox((user) => {
      if (btnLogin) btnLogin.textContent = user ? `☁ ${user.email}` : 'Konto';
      if (user) {
        // Angemeldet: Cloud-Entwurf der aktuellen Map anbieten (falls
        // neuer als lokal) und unveröffentlichte Arbeit hoch sichern.
        this.entwurfAnbieten(this.map.id);
        if (this.mapDirty) this.cloudEntwurfPlanen();
      }
      if (btnPublish) {
        btnPublish.disabled = !cloud.konfiguriert;
        btnPublish.title = !cloud.konfiguriert
          ? 'Firebase ist noch nicht eingerichtet (Config fehlt, siehe FIREBASE.md)'
          : user
            ? 'Aktuelle Map online veröffentlichen (nur freigegebene Konten, siehe FIREBASE.md)'
            : 'Erst über „Konto“ anmelden, dann veröffentlichen';
      }
    });
    login.element.style.display = 'none';
    document.body.appendChild(login.element);
    btnLogin?.addEventListener('click', () => {
      login.element.style.display = login.element.style.display === 'none' ? '' : 'none';
    });
    btnPublish?.addEventListener('click', () => {
      if (!cloud.user) {
        login.element.style.display = '';
        this.panels.toast('Bitte erst anmelden, dann veröffentlichen.');
        return;
      }
      btnPublish.disabled = true;
      btnPublish.textContent = '☁ Veröffentlichen läuft …';
      this.autosave();
      void cloud.mapVeroeffentlichen(structuredClone(this.map))
        .then((eintrag) => {
          this.cloudStand.set(this.map.id, { version: eintrag.version, updatedAtMs: eintrag.updatedAtMs });
          this.builtinMaps[this.map.id] = structuredClone(this.map);
          this.mapQuelle = `Live-Map aus der Cloud (Version ${eintrag.version})`;
          this.liveBaselineJson = JSON.stringify(this.map);
          this.mapDirty = false;
          this.dirtyAnzeigen();
          // Veröffentlicht = Entwurf erledigt: lokal + Cloud aufräumen,
          // damit kein alter Entwurf später wieder angeboten wird.
          void this.entwurfVerwerfen(this.map.id, false);
          this.panels.setAutosave(`☁ Veröffentlicht ${new Date().toLocaleTimeString('de-DE')} · ${this.map.objects.length} Objekte · keine unveröffentlichten Änderungen`);
          this.standAnzeigen();
          this.panels.toast(`☁ „${this.map.name}“ online veröffentlicht (Version ${eintrag.version}). Spieler bekommen sie beim nächsten Start.`);
        })
        .catch((err: unknown) => {
          const text = err instanceof Error ? err.message : String(err);
          this.panels.toast(`Veröffentlichen fehlgeschlagen: ${text}`);
          console.warn('[Editor] Veröffentlichen fehlgeschlagen:', err);
        })
        .finally(() => {
          btnPublish.disabled = !cloud.konfiguriert;
          btnPublish.textContent = '☁ Online veröffentlichen';
        });
    });

    if (!cloud.konfiguriert) {
      console.info('[Editor] Firebase ohne Config – Editor läuft lokal, Veröffentlichen ist aus. Anleitung: FIREBASE.md');
      return;
    }
    // Neueste Live-Map = Cloud, wenn sie nicht deutlich ärmer ist als die
    // Repo-Map (Alt-Cloud-Schutz wie im Spiel v1.1.1). Eigene ungespeicherte
    // Änderungen seit dem Start werden nie still überschrieben.
    void cloud.neuereMaps(new Map(MAP_IDS.map((id) => [id, null] as [string, null])))
      .then((neuere) => {
        let verworfen = 0;
        for (const [id, geladen] of [...neuere]) {
          const basis = this.repoBasis.get(id);
          const objekte = geladen.map.objects.length;
          const regionen = geladen.map.regions?.length ?? 0;
          if (basis && (objekte < basis.objekte - 250 || regionen < basis.regionen - 2)) {
            this.cloudStand.set(id, { version: geladen.eintrag.version, updatedAtMs: geladen.eintrag.updatedAtMs, verworfen: true });
            neuere.delete(id);
            verworfen++;
            console.warn(`[Editor] Alte Cloud-Map „${id}“ v${geladen.eintrag.version} verworfen (${objekte} Objekte/${regionen} Regionen gegen Repo ${basis.objekte}/${basis.regionen}).`);
            continue;
          }
          this.cloudStand.set(id, { version: geladen.eintrag.version, updatedAtMs: geladen.eintrag.updatedAtMs });
          this.builtinMaps[id] = geladen.map;
          this.builtinAvailable[id] = true;
        }
        this.panels.setMapSelect(this.map.id, this.map.name, this.builtinAvailable);
        this.panels.refreshGebiete();
        this.standAnzeigen();
        const aktuelle = neuere.get(this.map.id);
        if (!aktuelle) {
          this.entwurfAnbieten(this.map.id);
          if (verworfen > 0) {
            this.panels.toast('☁ Online liegt eine alte Map-Version – verworfen, die aktuelle Live-Map aus dem Spiel bleibt geladen. Einmal „Online veröffentlichen“ bringt die Cloud auf Stand.');
          }
          return;
        }
        if (this.mapDirty) {
          this.panels.toast(`☁ Online gibt es „${aktuelle.map.name}“ Version ${aktuelle.eintrag.version} – deine Änderungen bleiben geladen und werden nicht überschrieben.`);
        } else {
          this.mapQuelle = `Live-Map aus der Cloud (Version ${aktuelle.eintrag.version})`;
          this.loadMap(aktuelle.map, { frameCamera: true, silent: true, autosave: false });
          this.panels.toast(`☁ Neueste Live-Map geladen: „${aktuelle.map.name}“ Version ${aktuelle.eintrag.version}.`);
          this.entwurfAnbieten(this.map.id);
        }
      })
      .catch((err: unknown) => console.warn('[Editor] Cloud-Maps nicht ladbar, lokale Maps gelten:', err));
  }

  private setupRenderer(): void {
    const container = document.getElementById('viewport');
    if (!container) throw new Error('#viewport fehlt');
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    // Standard: volle Schärfe; Absenkung nur per Editor-Einstellung.
    this.renderer.setPixelRatio(this.einstellungen.pixelRatio > 0
      ? this.einstellungen.pixelRatio : window.devicePixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = this.einstellungen.schatten;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12; // v1.10.0 wie im Spiel
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 3000);
    this.scene.fog = new THREE.Fog(0xa8b6ba, 260, 900);

    // Himmel als Farbverlauf.
    this.skyUniforms = {
      top: { value: new THREE.Color(0x3d5a76) },
      horizon: { value: new THREE.Color(0xa8b6ba) },
      bottom: { value: new THREE.Color(0x5c6a66) },
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1400, 24, 14),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: this.skyUniforms,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom;
          void main(){ float h = normalize(vP).y;
            vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.55)) : mix(horizon, bottom, min(1.0, -h * 3.0));
            gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    this.scene.add(sky);

    this.hemi = new THREE.HemisphereLight(0xb9c9d4, 0x4a5238, 0.92); // v1.10.0 wie Spiel
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d2, 3.05); // v1.10.0 wie Spiel
    this.sun.castShadow = this.einstellungen.schatten;
    this.sun.shadow.mapSize.set(
      this.einstellungen.schattenQualitaet, this.einstellungen.schattenQualitaet);
    this.sun.shadow.radius = this.einstellungen.schattenWeich ? 3 : 2; // v1.10.0 wie Spiel (7 leckte)
    const sc = this.sun.shadow.camera;
    sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 10; sc.far = 420;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05; // v1.10.0: 0.6 liess Schatten vom Objekt abheben
    this.scene.add(this.sun, this.sun.target);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(this.einstellungen.pixelRatio > 0
        ? this.einstellungen.pixelRatio : window.devicePixelRatio);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
    this.stilAnwenden();
  }

  /** Stil-Paket im Editor: Exposure + Farbgrading-Filter wie im Spiel. */
  private stilAnwenden(): void {
    const werte = {
      realistisch: { exposure: 1.12, filter: '' },
      kino: { exposure: 1.02, filter: 'saturate(0.9) contrast(1.15)' },
      fantasy: { exposure: 1.14, filter: 'saturate(1.32) contrast(1.05)' },
      duester: { exposure: 0.9, filter: 'saturate(0.58) brightness(0.9) contrast(1.1)' },
    }[this.einstellungen.stil];
    this.renderer.toneMappingExposure = werte.exposure;
    this.renderer.domElement.style.filter = werte.filter;
  }

  /** Editor-Einstellungen speichern + sofort anwenden. */
  private einstellungenAnwenden(): void {
    const e = this.einstellungen;
    try {
      localStorage.setItem(EDITOR_EINSTELLUNGEN_KEY, JSON.stringify(e));
    } catch { /* Speicher blockiert: gilt nur für diese Sitzung */ }
    this.renderer.setPixelRatio(e.pixelRatio > 0 ? e.pixelRatio : window.devicePixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    const schattenGeaendert = this.renderer.shadowMap.enabled !== e.schatten
      || this.sun.shadow.mapSize.x !== e.schattenQualitaet;
    this.renderer.shadowMap.enabled = e.schatten;
    this.sun.castShadow = e.schatten;
    if (this.sun.shadow.mapSize.x !== e.schattenQualitaet) {
      this.sun.shadow.mapSize.set(e.schattenQualitaet, e.schattenQualitaet);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this.sun.shadow.radius = e.schattenWeich ? 3 : 2;
    if (schattenGeaendert) {
      this.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => { m.needsUpdate = true; });
        else if (mat) mat.needsUpdate = true;
      });
    }
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = this.map.size * 1.1 * e.sichtFaktor;
      fog.far = this.map.size * 3.4 * e.sichtFaktor;
    }
    this.stilAnwenden();
    const toggle = document.getElementById('toggle-shadow') as HTMLInputElement | null;
    if (toggle) toggle.checked = e.schatten;
  }

  /**
   * Einstellungsmenü des Editors (Knopf oben rechts, Tabs Grafik /
   * Audio / Steuerung / Anzeige). Audio ist nur Anzeige: Der Editor
   * bleibt stumm, Sound-Einstellungen gelten im Spiel.
   */
  private setupEinstellungen(): void {
    const topbar = document.getElementById('topbar');
    const hilfe = document.getElementById('btn-help');
    if (!topbar || !hilfe) return;
    const knopf = document.createElement('button');
    knopf.id = 'btn-settings';
    knopf.className = 'btn btn-icon';
    knopf.textContent = '⚙';
    knopf.title = 'Einstellungen (Grafik, Steuerung, Anzeige)';
    topbar.insertBefore(knopf, hilfe);

    const overlay = document.createElement('div');
    overlay.id = 'settings-overlay';
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="settings-card">
        <button class="btn btn-icon settings-close" title="Schließen">✕</button>
        <h2>⚙ Editor-Einstellungen</h2>
        <nav class="tabs settings-tabs">
          <button data-tab="grafik" class="active">🖥 Grafik</button>
          <button data-tab="audio">🔊 Audio</button>
          <button data-tab="steuerung">🖱 Steuerung</button>
          <button data-tab="anzeige">🧭 Anzeige</button>
        </nav>
        <div class="settings-page" data-page="grafik">
          <label class="settings-row"><span>Auflösung / PixelRatio</span>
            <select id="set-pixel">
              <option value="0">Volle Schärfe (Gerät)</option>
              <option value="2">2,0</option><option value="1.5">1,5</option>
              <option value="1.25">1,25</option><option value="1">1,0</option>
              <option value="0.75">0,75</option><option value="0.5">0,5</option>
            </select></label>
          <label class="settings-row"><span>Schatten</span>
            <input type="checkbox" id="set-shadow" /></label>
          <label class="settings-row"><span>Schattenqualität</span>
            <select id="set-shadow-quality">
              <option value="512">Niedrig 512</option>
              <option value="1024">Mittel 1024</option>
              <option value="2048">Hoch 2048</option>
              <option value="4096">Ultra 4096</option>
            </select></label>
          <label class="settings-row"><span>Weiche Schattenkanten</span>
            <input type="checkbox" id="set-shadow-soft" /></label>
          <label class="settings-row"><span>Sichtweite / Nebel <b id="set-sicht-wert"></b></span>
            <input type="range" id="set-sicht" min="0.4" max="2.5" step="0.05" /></label>
          <label class="settings-row"><span>Shader-Paket / Stil</span>
            <select id="set-stil">
              <option value="realistisch">Standard</option>
              <option value="kino">🎬 Kino</option>
              <option value="fantasy">✨ Fantasy</option>
              <option value="duester">🌑 Düster</option>
            </select></label>
          <p class="hint">Texturpakete (Standard/Hoch/Realismus/Leistung) stellt das Spiel in
          seinen Einstellungen ein; der Editor zeigt immer die 1024-Texturen in voller Schärfe,
          solange du die PixelRatio hier nicht selbst senkst. Keine Auto-Qualität.</p>
        </div>
        <div class="settings-page" data-page="audio" hidden>
          <p class="hint">Der Editor ist bewusst <b>stumm</b> – Musik, Effekte, Ambiente und
          UI-Lautstärke stellst du im Spiel unter <b>⚙ Einstellungen → Audio</b> ein.
          Dort gibt es getrennte Regler für Master, Musik, Effekte, Ambiente und UI.</p>
        </div>
        <div class="settings-page" data-page="steuerung" hidden>
          <label class="settings-row"><span>Kamera-Flugtempo <b id="set-kamera-wert"></b></span>
            <input type="range" id="set-kamera" min="0.4" max="2.5" step="0.05" /></label>
          <label class="settings-row"><span>Maus-Empfindlichkeit <b id="set-maus-wert"></b></span>
            <input type="range" id="set-maus" min="0.4" max="2.5" step="0.05" /></label>
          <p class="hint"><b>Ziehen</b> drehen · <b>Mausrad</b> zoomen · <b>rechte/mittlere Taste</b>
          schwenken · <b>W A S D</b> fliegen, <b>Q/E</b> runter/rauf, <b>Shift</b> schneller ·
          <b>F</b> zur Auswahl · <b>G</b> Snap · <b>?</b> alle Shortcuts.</p>
        </div>
        <div class="settings-page" data-page="anzeige" hidden>
          <label class="settings-row"><span>Raster anzeigen</span>
            <input type="checkbox" id="set-grid" /></label>
          <label class="settings-row"><span>Labels anzeigen</span>
            <input type="checkbox" id="set-labels" /></label>
          <p class="hint" id="set-perf">FPS / Draw Calls: –</p>
          <p class="hint">FPS stehen auch laufend in der Statusleiste unten.
          Alle Einstellungen werden auf diesem Gerät gespeichert und wirken sofort.</p>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const $ = <T extends HTMLElement>(id: string): T =>
      overlay.querySelector(`#${id}`) as T;
    const pixel = $<HTMLSelectElement>('set-pixel');
    const schatten = $<HTMLInputElement>('set-shadow');
    const qualitaet = $<HTMLSelectElement>('set-shadow-quality');
    const weich = $<HTMLInputElement>('set-shadow-soft');
    const sicht = $<HTMLInputElement>('set-sicht');
    const stil = $<HTMLSelectElement>('set-stil');
    const kamera = $<HTMLInputElement>('set-kamera');
    const maus = $<HTMLInputElement>('set-maus');
    const raster = $<HTMLInputElement>('set-grid');
    const labels = $<HTMLInputElement>('set-labels');
    const prozent = (v: number) => `${Math.round(v * 100)} %`;

    const anzeige = (): void => {
      const e = this.einstellungen;
      pixel.value = String(e.pixelRatio);
      schatten.checked = this.renderer.shadowMap.enabled;
      qualitaet.value = String(e.schattenQualitaet);
      weich.checked = e.schattenWeich;
      sicht.value = String(e.sichtFaktor);
      $('set-sicht-wert').textContent = prozent(e.sichtFaktor);
      stil.value = e.stil;
      kamera.value = String(e.kameraTempo);
      $('set-kamera-wert').textContent = prozent(e.kameraTempo);
      maus.value = String(e.mausTempo);
      $('set-maus-wert').textContent = prozent(e.mausTempo);
      raster.checked = this.gridVisible;
      labels.checked = this.labelsVisible;
      $('set-perf').textContent =
        `FPS / Draw Calls: ${this.fps} FPS · ${this.renderer.info.render.calls} Draw Calls · ` +
        `PixelRatio ${this.renderer.getPixelRatio().toFixed(2)}`;
    };
    const aendern = (): void => {
      const e = this.einstellungen;
      e.pixelRatio = Number(pixel.value);
      e.schatten = schatten.checked;
      e.schattenQualitaet = Number(qualitaet.value);
      e.schattenWeich = weich.checked;
      e.sichtFaktor = Number(sicht.value);
      e.stil = stil.value as EditorEinstellungen['stil'];
      e.kameraTempo = Number(kamera.value);
      e.mausTempo = Number(maus.value);
      this.einstellungenAnwenden();
      anzeige();
    };
    for (const feld of [pixel, schatten, qualitaet, weich, sicht, stil, kamera, maus]) {
      feld.addEventListener('input', aendern);
      feld.addEventListener('change', aendern);
    }
    raster.addEventListener('change', () => {
      this.gridVisible = raster.checked;
      if (this.grid) this.grid.visible = raster.checked;
      if (this.gridFine) this.gridFine.visible = raster.checked;
      const toggle = document.getElementById('toggle-grid') as HTMLInputElement | null;
      if (toggle) toggle.checked = raster.checked;
    });
    labels.addEventListener('change', () => {
      this.labelsVisible = labels.checked;
      for (const sprite of this.labelSprites) sprite.visible = labels.checked;
      const toggle = document.getElementById('toggle-labels') as HTMLInputElement | null;
      if (toggle) toggle.checked = labels.checked;
    });
    overlay.querySelectorAll<HTMLButtonElement>('.settings-tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        overlay.querySelectorAll('.settings-tabs button')
          .forEach((b) => b.classList.toggle('active', b === btn));
        overlay.querySelectorAll<HTMLElement>('.settings-page').forEach((seite) => {
          seite.hidden = seite.dataset.page !== btn.dataset.tab;
        });
        anzeige();
      });
    });
    knopf.addEventListener('click', () => {
      overlay.hidden = !overlay.hidden;
      if (!overlay.hidden) anzeige();
    });
    overlay.querySelector('.settings-close')?.addEventListener('click', () => {
      overlay.hidden = true;
    });
    overlay.addEventListener('click', (ev) => {
      if (ev.target === overlay) overlay.hidden = true;
    });
  }

  /** Katalog + Maps des Spiel-Strangs defensiv laden (dürfen fehlen). */
  private async loadCatalogAndMaps(): Promise<void> {
    try {
      const { CATALOG, TEXTURE_SETS } = await import('../world/catalog');
      const rawCatalog = CATALOG as unknown;
      this.textureSets = TEXTURE_SETS as unknown;
      if (rawCatalog && typeof rawCatalog === 'object') {
        const merged: Catalog = { ...FALLBACK_CATALOG };
        let accepted = 0;
        for (const [type, entry] of Object.entries(rawCatalog as Record<string, unknown>)) {
          // Echte Signatur des Spiel-Strangs: category/footprint/height/build.
          // Vertrags-Signatur (kategorie/radius/hoehe/buildGeometry) geht auch.
          const e = entry as Record<string, unknown> | null;
          const build = e?.buildGeometry ?? e?.build;
          if (e && typeof build === 'function' && typeof e.name === 'string') {
            const radius = typeof e.radius === 'number' ? e.radius
              : typeof e.footprint === 'number' ? e.footprint : 0;
            const hoehe = typeof e.hoehe === 'number' ? e.hoehe
              : typeof e.height === 'number' ? e.height : 0;
            merged[type] = {
              name: e.name,
              kategorie: typeof e.kategorie === 'string' ? e.kategorie
                : typeof e.category === 'string' ? e.category : 'Sonstige',
              radius: radius > 0 ? radius : 1.5,
              hoehe: hoehe > 0 ? hoehe : 3,
              verbindbar: typeof e.verbindbar === 'number' ? e.verbindbar : undefined,
              buildGeometry: build as CatalogEntry['buildGeometry'],
            };
            accepted++;
          }
        }
        if (accepted > 0) {
          this.catalog = merged;
          this.catalogSource = 'spiel';
        }
      }
    } catch {
      console.info('[Editor] src/world/catalog.ts noch nicht da – Fallback-Katalog aktiv.');
    }
    // Dynamische Imports aller Map-JSONs: wald.json/hafen.json werden
    // automatisch gefunden, sobald der Map-Strang sie ablegt.
    const mapLoaders = import.meta.glob('../maps/*.json');
    for (const id of MAP_IDS) {
      const loader = mapLoaders[`../maps/${id}.json`];
      if (!loader) {
        console.info(`[Editor] src/maps/${id}.json noch nicht da – Platzhalter aktiv.`);
        continue;
      }
      try {
        const mod = (await loader()) as { default?: unknown };
        const result = validateMap(mod.default);
        if (result.ok) {
          this.builtinMaps[id] = result.map;
          this.builtinAvailable[id] = true;
          this.repoBasis.set(id, {
            objekte: result.map.objects.length,
            regionen: result.map.regions?.length ?? 0,
          });
        } else {
          console.warn(`[Editor] Map ${id}.json ungültig:`, result.errors);
        }
      } catch (err) {
        console.warn(`[Editor] Map ${id}.json nicht ladbar – Platzhalter aktiv:`, err);
      }
    }
  }

  /** Radius/Höhe je Typ aus der Geometrie messen (für Panel, Ring, Geist). */
  private measureCatalog(): void {
    for (const [type, entry] of Object.entries(this.catalog)) {
      try {
        const template = this.templateFor(type);
        const box = new THREE.Box3();
        for (const part of template.parts) {
          if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
          if (part.geometry.boundingBox) box.union(part.geometry.boundingBox);
        }
        if (!box.isEmpty()) {
          entry.radius = Math.max(0.3, box.max.x, -box.min.x, box.max.z, -box.min.z);
          entry.hoehe = Math.max(0.3, box.max.y);
        }
      } catch (err) {
        console.warn(`[Editor] Typ „${type}“ nicht messbar:`, err);
      }
    }
  }

  private builtinOrStarter(id: string): GameMap {
    return cloneMap(this.builtinMaps[id] ?? starterMaps()[id] ?? starterMaps().welt);
  }

  // ---------------------------------------------------------- Map laden / speichern
  private loadMap(
    map: GameMap,
    opts: {
      frameCamera?: boolean; silent?: boolean; autosave?: boolean;
      /** Live-Baseline für „unveröffentlicht“: Map, null (neu/Datei) oder weglassen = geladene Map ist live. */
      baseline?: GameMap | null;
    } = {},
  ): void {
    this.map = cloneMap(map);
    this.liveBaselineJson = opts.baseline === undefined
      ? JSON.stringify(this.map)
      : opts.baseline === null ? null : JSON.stringify(opts.baseline);
    // PBR-Migration (v1.7.1): Map von vor v1.7.1 hat die Foto-Modelle
    // noch nicht als Objekte – Seed-Orte einmalig als echte, editierbare
    // Objekte übernehmen (Baseline bleibt die alte Live-Map, also zeigt
    // das Badge ehrlich „unveröffentlicht“, bis einmal veröffentlicht
    // wird). Nichts geht verloren, nichts wird doppelt gesetzt.
    let pbrMigriert = 0;
    if (brauchtPbrSeed(this.map)) {
      const seed = pbrSeedObjekte()
        .filter((o) => !this.map.objects.some((v) => v.id === o.id));
      this.map.objects.push(...seed);
      this.map.pbrSeedMigriert = true;
      pbrMigriert = seed.length;
    }
    this.mapDirty = this.istUnveroeffentlicht();
    this.selection = null;
    this.selectionSet.clear();
    this.cancelPlacement();
    this.lineTool = null;
    this.stopSculptTool();
    this.undoStack = [];
    this.redoStack = [];
    this.rebuildTerrain();
    this.rebuildAllEntities();
    if (opts.frameCamera) this.frameMap();
    // Live-Maps nicht als „Entwurf“ autosaven – sonst überschreibt der
    // Start den echten Entwurf und der nächste Start lädt Altes.
    if (opts.autosave !== false) this.autosave();
    this.dirtyAnzeigen();
    this.standAnzeigen();
    this.panels.setMapSelect(this.map.id, this.map.name, this.builtinAvailable);
    this.panels.refreshDynamic();
    this.updateSelectionVisuals();
    this.updateModeStatus();
    if (pbrMigriert > 0) {
      this.panels.toast(
        `📷 ${pbrMigriert} PBR-Modelle (Fass/Kiste/Tisch/Felsen) als echte Objekte übernommen – ` +
        'jetzt im Katalog unter „PBR-Modelle“ platzierbar. Einmal „☁ Online veröffentlichen“, dann sind sie fest in der Live-Map.');
    } else if (!opts.silent) this.panels.toast(`Map „${this.map.name}“ geladen.`);
  }

  private frameMap(): void {
    const half = this.map.size / 2;
    this.camTarget.set(clamp(this.map.spawn.x, -half, half), 0, clamp(this.map.spawn.z * 0.4, -half, half));
    this.camTarget.y = this.terrainModel.heightAt(this.camTarget.x, this.camTarget.z);
    this.camRadius = clamp(this.map.size * 0.42, 35, 430);
    this.camTheta = 0;
    this.camPhi = 0.95;
    this.flyAnim = null;
  }

  /** true = aktuelle Map weicht von der Live-Map ab (oder ist neu/Datei). */
  private istUnveroeffentlicht(): boolean {
    if (this.liveBaselineJson === null) return true;
    return JSON.stringify(this.map) !== this.liveBaselineJson;
  }

  /** Badge + Titel + Publish-Knopf ehrlich auf „unveröffentlicht“ stellen. */
  private dirtyAnzeigen(): void {
    this.mapDirty = this.istUnveroeffentlicht();
    const badge = document.getElementById('dirty-badge');
    if (badge) {
      badge.hidden = !this.mapDirty;
      badge.textContent = this.mapDirty
        ? '● Unveröffentlichte Änderungen' : '';
      badge.title = this.mapDirty
        ? 'Diese Änderungen sind als Entwurf gesichert, aber noch NICHT online veröffentlicht. Spieler sehen sie erst nach „☁ Online veröffentlichen“.'
        : '';
    }
    document.title = `${this.mapDirty ? '● ' : ''}Auralis Neu – Editor v${SPIEL_VERSION}`;
    const btnPublish = document.getElementById('btn-publish');
    btnPublish?.classList.toggle('btn-dirty', this.mapDirty);
  }

  /**
   * Entwurf-Sicherung einrichten (v1.1.5): Schließ-/Reload-Warnung nur
   * bei unveröffentlichten Änderungen, Flush beim Wegschalten, Browser
   * um dauerhaften Speicher bitten.
   */
  private setupSicherung(): void {
    dauerhaftenSpeicherAnfragen();
    for (const id of MAP_IDS) {
      void entwurfLokalLaden(id).then((e) => {
        if (e && !this.bekannteEntwuerfe.has(id)) {
          this.bekannteEntwuerfe.set(id, e);
          this.panels?.refreshGebiete();
        }
      });
    }
    window.addEventListener('beforeunload', (e) => {
      if (!this.istUnveroeffentlicht()) return;
      // Entwurf ist autosaved, aber eben nicht veröffentlicht – warnen,
      // statt Ronny im Glauben zu lassen, Spieler hätten den Stand schon.
      e.preventDefault();
      e.returnValue = 'Unveröffentlichte Änderungen! Der Entwurf ist gesichert, aber noch nicht online veröffentlicht.';
    });
    const flush = (): void => {
      if (!this.istUnveroeffentlicht()) return;
      entwurfLocalStorageSpeichern(this.map, Date.now());
      void entwurfIndexedDbSpeichern(this.map, Date.now());
      if (cloud.user) void this.cloudEntwurfJetzt();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
    window.addEventListener('pagehide', flush);
  }

  /**
   * Autosave (v1.1.5): localStorage-Spiegel sofort/synchron, IndexedDB
   * asynchron, Cloud-Entwurf entprellt (nur angemeldet). Statuszeile
   * zeigt Zeit + Objektzahl + ehrlich, welche Stufen geklappt haben.
   */
  private autosave(): void {
    const seq = ++this.autosaveSeq;
    const map = structuredClone(this.map);
    const savedAtMs = Date.now();
    const lsOk = entwurfLocalStorageSpeichern(map, savedAtMs);
    try { localStorage.setItem(LAST_MAP_KEY, map.id); } catch { /* egal */ }
    this.bekannteEntwuerfe.set(map.id, {
      map, savedAt: new Date(savedAtMs).toISOString(), savedAtMs, quelle: 'lokal',
    });
    this.dirtyAnzeigen();
    this.standAnzeigen();
    const zeit = new Date(savedAtMs).toLocaleTimeString('de-DE');
    const cloudText = !cloud.konfiguriert || !cloud.user
      ? '☁ Cloud-Entwurf: nur mit Konto'
      : this.cloudEntwurfStatus === 'ok' ? '☁ Cloud-Entwurf ✓'
        : this.cloudEntwurfStatus === 'fehler' ? '☁ Cloud-Entwurf ✗ (siehe Hinweis)'
          : '☁ Cloud-Entwurf …';
    this.letzterAutosaveText =
      `💾 Entwurf ${zeit} · ${map.objects.length} Objekte · lokal ${lsOk ? '✓' : '✗'} (localStorage+IndexedDB) · ${cloudText}`
      + (this.mapDirty ? ' · ● unveröffentlicht' : '');
    this.panels?.setAutosave(this.letzterAutosaveText);
    void entwurfIndexedDbSpeichern(map, savedAtMs).then((idbOk) => {
      if (seq !== this.autosaveSeq) return;
      if (!idbOk && !lsOk) {
        this.panels?.setAutosave('⚠ Autosave fehlgeschlagen! Entwurf nur im Arbeitsspeicher – bitte Map als JSON speichern.');
        this.panels?.toast('⚠ Entwurf konnte lokal nicht gesichert werden (Speicher blockiert/voll). Bitte „Speichern“ (JSON) nutzen.');
      } else if (!idbOk) {
        this.letzterAutosaveText =
          `💾 Entwurf ${zeit} · ${map.objects.length} Objekte · lokal ✓ (nur localStorage, IndexedDB ✗) · ${cloudText}`
          + (this.mapDirty ? ' · ● unveröffentlicht' : '');
        this.panels?.setAutosave(this.letzterAutosaveText);
      }
    });
    if (this.mapDirty) this.cloudEntwurfPlanen();
  }

  /** Cloud-Entwurf entprellt sichern (nicht bei jedem Klick hochladen). */
  private cloudEntwurfPlanen(): void {
    if (!cloud.konfiguriert || !cloud.user) return;
    this.cloudEntwurfStatus = 'wartet';
    if (this.cloudEntwurfTimer !== null) window.clearTimeout(this.cloudEntwurfTimer);
    this.cloudEntwurfTimer = window.setTimeout(() => {
      this.cloudEntwurfTimer = null;
      void this.cloudEntwurfJetzt();
    }, 4000);
  }

  private async cloudEntwurfJetzt(): Promise<void> {
    if (!cloud.konfiguriert || !cloud.user || !this.istUnveroeffentlicht()) return;
    if (this.cloudEntwurfTimer !== null) {
      window.clearTimeout(this.cloudEntwurfTimer);
      this.cloudEntwurfTimer = null;
    }
    this.cloudEntwurfStatus = 'laeuft';
    const map = structuredClone(this.map);
    try {
      const eintrag = await cloud.editorEntwurfSpeichern(map);
      this.cloudEntwurfStatus = 'ok';
      this.bekannteEntwuerfe.set(map.id, {
        map, savedAt: new Date(eintrag.updatedAtMs).toISOString(),
        savedAtMs: eintrag.updatedAtMs, quelle: 'cloud',
      });
      if (this.map.id === map.id) {
        const zeit = new Date(eintrag.updatedAtMs).toLocaleTimeString('de-DE');
        this.letzterAutosaveText =
          `💾 Entwurf ${zeit} · ${map.objects.length} Objekte · lokal ✓ · ☁ Cloud-Entwurf ✓`
          + (this.mapDirty ? ' · ● unveröffentlicht' : '');
        this.panels?.setAutosave(this.letzterAutosaveText);
      }
    } catch (err) {
      this.cloudEntwurfStatus = 'fehler';
      const text = err instanceof Error ? err.message : String(err);
      console.warn('[Editor] Cloud-Entwurf fehlgeschlagen (lokaler Entwurf gilt weiter):', err);
      if (this.map.id === map.id && this.letzterAutosaveText) {
        this.panels?.setAutosave(this.letzterAutosaveText.replace('☁ Cloud-Entwurf …', '☁ Cloud-Entwurf ✗'));
      }
      if (!this.cloudEntwurfFehlerGemeldet) {
        this.cloudEntwurfFehlerGemeldet = true;
        this.panels?.toast(
          `☁ Cloud-Entwurf konnte nicht gesichert werden: ${text} `
          + 'Lokaler Entwurf (IndexedDB+localStorage) ist gesichert. '
          + 'Falls Firestore-Regeln: neue Regeln aus firestore.rules in der Firebase-Console veröffentlichen (FIREBASE.md).');
      }
    }
  }

  /**
   * Entwurf nur anbieten (Banner), nie automatisch statt Live-Map laden.
   * Quellen: IndexedDB/localStorage (lokal) + Cloud-Entwurf (angemeldet);
   * der neueste gewinnt. So kommt die Arbeit auch nach Cache-Teillöschung
   * oder – mit Konto – nach komplettem Browserdaten-Löschen zurück.
   */
  private entwurfAnbieten(mapId: string): void {
    void (async () => {
      const lokal = await entwurfLokalLaden(mapId);
      let cloudEntwurf: Entwurf | null = null;
      if (cloud.konfiguriert && cloud.user) {
        try {
          const geladen = await cloud.editorEntwurfLaden(mapId);
          if (geladen) {
            cloudEntwurf = {
              map: geladen.map,
              savedAt: new Date(geladen.eintrag.updatedAtMs).toISOString(),
              savedAtMs: geladen.eintrag.updatedAtMs,
              quelle: 'cloud',
            };
          }
        } catch (err) {
          console.warn('[Editor] Cloud-Entwurf nicht ladbar, lokaler Entwurf gilt:', err);
        }
      }
      const entwurf = neuesterEntwurf(lokal, cloudEntwurf);
      if (!entwurf) return;
      this.bekannteEntwuerfe.set(mapId, entwurf);
      this.panels?.refreshGebiete();
      // Nur anbieten, wenn er wirklich von Live-Map und aktuellem Stand abweicht.
      if (JSON.stringify(entwurf.map) === JSON.stringify(this.builtinOrStarter(mapId))) return;
      if (this.map.id === mapId && JSON.stringify(entwurf.map) === JSON.stringify(this.map)) return;
      if (this.map.id !== mapId) return; // Banner nur für die geladene Map
      // Schon am Editieren? Dann kein Banner – Laden würde frische
      // Änderungen überschreiben. Der Entwurf bleibt gespeichert.
      if (this.istUnveroeffentlicht()) return;
      const key = `${mapId}|${entwurf.quelle}|${entwurf.savedAtMs}`;
      if (this.angeboteneEntwuerfe.has(key)) return;
      this.angeboteneEntwuerfe.add(key);
      const zeit = new Date(entwurf.savedAtMs).toLocaleString('de-DE', {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
      });
      const herkunft = entwurf.quelle === 'cloud'
        ? '☁ Cloud-Entwurf (dein Konto)' : 'lokalen Entwurf (dieser Browser)';
      this.panels.draftBanner(
        `Neueste Live-Map ist geladen. Es gibt noch einen ${herkunft} von „${entwurf.map.name}“ vom ${zeit} (${entwurf.map.objects.length} Objekte, unveröffentlicht).`,
        () => {
          this.mapQuelle = entwurf.quelle === 'cloud'
            ? 'Cloud-Entwurf (per Knopf geladen)' : 'Lokaler Entwurf (per Knopf geladen)';
          this.loadMap(entwurf.map, {
            frameCamera: true, silent: true, autosave: false,
            baseline: this.builtinOrStarter(mapId),
          });
          this.autosave();
          this.panels.toast(`Entwurf von „${entwurf.map.name}“ geladen – ● unveröffentlicht, bis du online veröffentlichst.`);
        },
        () => { void this.entwurfVerwerfen(mapId, true); },
      );
    })();
  }

  /** Entwurf überall löschen: IndexedDB + localStorage + Cloud (angemeldet). */
  private async entwurfVerwerfen(mapId: string, melden: boolean): Promise<void> {
    this.bekannteEntwuerfe.delete(mapId);
    await entwurfLokalLoeschen(mapId);
    if (cloud.konfiguriert && cloud.user) {
      try {
        await cloud.editorEntwurfLoeschen(mapId);
      } catch (err) {
        console.warn('[Editor] Cloud-Entwurf löschen fehlgeschlagen:', err);
        if (melden) {
          this.panels.toast('Lokaler Entwurf verworfen, Cloud-Entwurf konnte nicht gelöscht werden (Firestore-Regeln? FIREBASE.md). Er wird evtl. erneut angeboten.');
          this.panels.refreshGebiete();
          return;
        }
      }
    }
    this.panels?.refreshGebiete();
    if (melden) this.panels.toast('Entwurf verworfen (lokal + Cloud), Live-Map bleibt geladen.');
  }

  /** Map-Stand sichtbar machen: Quelle, Cloud-Version/Zeit, Zähler. */
  private standAnzeigen(): void {
    if (!this.panels) return;
    const cloudInfo = this.cloudStand.get(this.map.id);
    const zeit = cloudInfo?.updatedAtMs
      ? new Date(cloudInfo.updatedAtMs).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : null;
    const cloudZeile = cloudInfo
      ? cloudInfo.verworfen
        ? `<br>☁ Cloud: alte Version ${cloudInfo.version}${zeit ? ` (${zeit})` : ''} – <b>verworfen</b>, Repo-Live-Map ist neuer. Einmal veröffentlichen bringt die Cloud auf Stand.`
        : `<br>☁ Cloud: Version ${cloudInfo.version}${zeit ? ` · veröffentlicht ${zeit}` : ''}`
      : '<br>☁ Cloud: wird geprüft …';
    const dirtyZeile = this.istUnveroeffentlicht()
      ? '<br><b>● Unveröffentlichte Änderungen</b> – als Entwurf gesichert (lokal'
        + (cloud.user ? ' + Cloud-Entwurf' : ', Cloud-Entwurf nur mit Konto')
        + '), Spieler sehen sie erst nach „☁ Online veröffentlichen“.'
      : '<br>✓ Keine unveröffentlichten Änderungen.';
    this.panels.setMapStand(
      `<b>Map-Stand:</b> „${this.map.name}“<br>Quelle: <b>${this.mapQuelle}</b>${cloudZeile}${dirtyZeile}` +
      `<br>${this.map.objects.length} Objekte · ${this.map.npcs.length} NPCs · Editor v${SPIEL_VERSION} = Spiel v${SPIEL_VERSION}`,
      `Map: ${this.mapQuelle} · ${this.map.objects.length} Objekte${this.istUnveroeffentlicht() ? ' · ● unveröffentlicht' : ''}`,
    );
  }

  /** Bekannter Entwurf (Speicher/localStorage); IndexedDB/Cloud füllen den Speicher asynchron. */
  private draftFor(id: string): GameMap | null {
    const bekannt = this.bekannteEntwuerfe.get(id);
    if (bekannt) return bekannt.map;
    const lokal = entwurfLocalStorageLaden(id);
    if (lokal) {
      this.bekannteEntwuerfe.set(id, lokal);
      return lokal.map;
    }
    return null;
  }


  // ---------------------------------------------------------- Terrain & Szene aufbauen
  private rebuildTerrain(): void {
    this.terrainModel = new TerrainModel(this.map);
    if (this.terrainMesh) {
      this.scene.remove(this.terrainMesh);
      this.terrainMesh.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    const material = this.materials.groundMaterial(this.map, this.terrainModel.terrain);
    this.terrainMesh = buildTerrainMesh(this.terrainModel, material);
    this.scene.add(this.terrainMesh);
    this.rebuildLines();
    this.syncSea();
    // Voll-Rebuild rechnet Splat + Linien frisch -> nichts steht mehr aus.
    this.setTexturesDirty(false);

    this.rebuildGrid();

    if (this.border) { this.scene.remove(this.border); this.border.geometry.dispose(); }
    const half = this.map.size / 2;
    const points: THREE.Vector3[] = [];
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const t = -half + (i / steps) * this.map.size;
      points.push(new THREE.Vector3(t, this.terrainModel.heightAt(t, -half) + 0.25, -half));
    }
    for (let i = 0; i < steps; i++) {
      const t = -half + (i / steps) * this.map.size;
      points.push(new THREE.Vector3(half, this.terrainModel.heightAt(half, t) + 0.25, t));
    }
    for (let i = 0; i < steps; i++) {
      const t = half - (i / steps) * this.map.size;
      points.push(new THREE.Vector3(t, this.terrainModel.heightAt(t, half) + 0.25, half));
    }
    for (let i = 0; i < steps; i++) {
      const t = half - (i / steps) * this.map.size;
      points.push(new THREE.Vector3(-half, this.terrainModel.heightAt(-half, t) + 0.25, t));
    }
    this.border = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0xe0a83c, transparent: true, opacity: 0.75 }),
    );
    this.scene.add(this.border);

    if (this.northMarker) this.scene.remove(this.northMarker);
    this.northMarker = new THREE.Group();
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 3.4, 4),
      new THREE.MeshStandardMaterial({ color: 0xe0a83c, roughness: 0.5 }),
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.y = 1.2;
    const label = makeLabel('NORDEN', '#e0a83c');
    label.position.y = 4.2;
    this.northMarker.add(cone, label);
    const nz = -half + 4;
    this.northMarker.position.set(0, this.terrainModel.heightAt(0, nz), nz);
    this.scene.add(this.northMarker);

    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.map.size * 1.1 * this.einstellungen.sichtFaktor;
    fog.far = this.map.size * 3.4 * this.einstellungen.sichtFaktor;
  }

  /** Nacht-Faktor 0..1 fürs Meer aus der Tag/Nacht-Vorschau (null = Tag). */
  private seaNightFactor(): number {
    if (this.dayPreviewHour === null) return 0;
    return clamp(1 - dayPreviewAt(this.dayPreviewHour).sunIntensity / 2.2, 0, 1);
  }

  /**
   * Salzbucht-Meer wie im Spiel sichtbar machen (MEER_Y, Plane x -440..-80,
   * z um -562), aber nur auf der Welt-Map mit hafen-Region. Das Mesh wird
   * genau einmal gebaut und danach nur ein-/ausgeblendet – es überlebt
   * rebuildTerrain/rebuildLines ohne Duplikate, liegt weder in entityGroup
   * noch lineGroup und hat kein userData kind/id: nicht auswählbar.
   */
  private syncSea(): void {
    const show = (this.map.regions ?? []).some((r) => r.id === 'hafen');
    if (!show) {
      if (this.seaMesh) this.seaMesh.visible = false;
      return;
    }
    if (!this.seaMesh) {
      // Shader wie src/engine/leben.ts meerBauen(): Wellen + Schaumkante
      // am Kai (Ost-Rand) + weiches Ausblenden an Nord/Süd/West.
      this.seaMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: true,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          {
            uTime: { value: 0 },
            uDeep: { value: new THREE.Color(0x123c52) },
            uShallow: { value: new THREE.Color(0x256d8c) },
            uSky: { value: new THREE.Color(0xbfe0f2) },
            uNacht: { value: this.seaNightFactor() },
          },
        ]),
        vertexShader: `
          varying vec3 vWorld;
          #include <fog_pars_vertex>
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            vec4 mvPosition = viewMatrix * wp;
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `
          uniform float uTime; uniform float uNacht;
          uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky;
          varying vec3 vWorld;
          #include <fog_pars_fragment>
          float wave(vec2 p) {
            return sin(p.x * 0.55 + uTime * 1.15) * 0.5
                 + sin(p.y * 0.85 - uTime * 1.5 + sin(p.x * 0.3) * 1.4) * 0.35
                 + sin((p.x + p.y) * 1.7 + uTime * 2.3) * 0.15;
          }
          void main() {
            vec2 p = vWorld.xz;
            float w = wave(p);
            float sparkle = smoothstep(0.82, 0.99, wave(p * 2.6 + 4.7));
            vec3 viewDir = normalize(cameraPosition - vWorld);
            float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.0);
            vec3 col = mix(uDeep, uShallow, 0.42 + w * 0.32);
            col = mix(col, uSky, fresnel * 0.28);
            col += vec3(1.0, 0.95, 0.82) * sparkle * (0.04 + fresnel * 0.12) * (1.0 - uNacht * 0.8);
            float kaiSchaum = smoothstep(-92.0, -81.0, p.x)
              * (0.5 + 0.5 * sin(uTime * 1.7 + p.y * 0.55 + w * 4.0));
            float brecher = (1.0 - smoothstep(2.0, 7.0, abs(p.x + 126.0)))
              * (0.5 + 0.5 * sin(uTime * 1.3 - p.y * 0.4 + w * 5.0));
            col = mix(col, vec3(0.92), clamp(kaiSchaum * 0.38 + brecher * 0.28, 0.0, 0.55));
            col *= 1.0 - uNacht * 0.82;
            float alpha = 0.9;
            alpha *= smoothstep(-797.0, -755.0, p.y) * (1.0 - smoothstep(-385.0, -335.0, p.y));
            alpha *= 1.0 - smoothstep(-81.5, -79.5, p.x);
            gl_FragColor = vec4(col, alpha);
            #include <fog_fragment>
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const geo = new THREE.PlaneGeometry(360, 470);
      geo.rotateX(-Math.PI / 2);
      this.seaMesh = new THREE.Mesh(geo, this.seaMat);
      this.seaMesh.position.set(MEER_MITTE.x, MEER_Y, MEER_MITTE.z);
      this.seaMesh.renderOrder = 2;
      this.seaMesh.name = 'salzbucht-meer';
      this.seaMesh.raycast = () => undefined; // nie anklickbar/auswählbar
      this.scene.add(this.seaMesh);
    }
    this.seaMesh.visible = true;
  }

  /**
   * Raster an Snap koppeln: 4-m-Hauptlinien immer sichtbar, dazu ein feines
   * Raster in Snap-Weite (2 m / 1 m / 0,25 m). Bei sehr großen Maps wird das
   * feine Raster auf höchstens 512 Teilungen begrenzt (sonst Linienbrei).
   */
  private rebuildGrid(): void {
    if (this.grid) { this.scene.remove(this.grid); this.grid.dispose(); this.grid = null; }
    if (this.gridFine) { this.scene.remove(this.gridFine); this.gridFine.dispose(); this.gridFine = null; }
    const size = this.map.size;
    const mainDivisions = Math.max(4, Math.round(size / 4));
    this.grid = new THREE.GridHelper(size, mainDivisions, 0xe0a83c, 0x7d8ca3);
    const mainMat = this.grid.material as THREE.Material;
    mainMat.transparent = true;
    mainMat.opacity = 0.3;
    this.grid.position.y = 0.05;
    this.grid.visible = this.gridVisible;
    this.scene.add(this.grid);
    if (this.snap > 0 && this.snap < 4) {
      const fineDivisions = Math.min(512, Math.round(size / this.snap));
      if (fineDivisions > mainDivisions) {
        this.gridFine = new THREE.GridHelper(size, fineDivisions, 0x5a6a80, 0x46536a);
        const fineMat = this.gridFine.material as THREE.Material;
        fineMat.transparent = true;
        fineMat.opacity = 0.16;
        this.gridFine.position.y = 0.04;
        this.gridFine.visible = this.gridVisible;
        this.scene.add(this.gridFine);
      }
    }
  }

  private templateFor(type: string): Template {
    const cached = this.templates.get(type);
    if (cached) return cached;
    const entry = this.catalog[type] ?? unknownTypeEntry(type);
    let parts: Template['parts'] = [];
    try {
      const raw = entry.buildGeometry();
      if (Array.isArray(raw)) {
        for (const part of raw) {
          if (part && part.geometry instanceof THREE.BufferGeometry && typeof part.materialKey === 'string') {
            parts.push({ geometry: part.geometry, material: this.materials.get(part.materialKey), materialKey: part.materialKey });
          }
        }
      }
    } catch (err) {
      console.warn(`[Editor] buildGeometry für Typ „${type}“ fehlgeschlagen, Fallback-Form:`, err);
    }
    if (parts.length === 0) {
      const fallback = (FALLBACK_CATALOG[type] ?? unknownTypeEntry(type)).buildGeometry();
      parts = fallback.map((p) => ({ geometry: p.geometry, material: this.materials.get(p.materialKey), materialKey: p.materialKey }));
    }
    for (const part of parts) {
      if (!part.geometry.attributes.color) {
        const count = part.geometry.attributes.position.count;
        part.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
      }
    }
    const template: Template = { entry, parts };
    this.templates.set(type, template);
    return template;
  }

  /** Wege + Flüsse als Bänder/Wasserfläche + Punkt-Griffe der Auswahl. */
  private rebuildLines(): void {
    for (const child of [...this.lineGroup.children]) {
      this.lineGroup.remove(child);
      child.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line) o.geometry.dispose();
      });
    }
    const terr = this.terrainModel.terrain;
    for (const path of this.map.paths ?? []) {
      const mesh = new THREE.Mesh(pathGeometry(path, terr), this.materials.pathMaterial(pathMaterialKey(path)));
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      mesh.userData.kind = 'path';
      mesh.userData.id = path.id;
      this.lineGroup.add(mesh);
    }
    for (const river of this.map.rivers ?? []) {
      const mesh = new THREE.Mesh(riverWaterGeometry(river, terr), this.materials.get('wasser'));
      mesh.renderOrder = 2;
      mesh.userData.kind = 'river';
      mesh.userData.id = river.id;
      this.lineGroup.add(mesh);
    }
    // Punkt-Griffe für ausgewählte Linie
    const sel = this.selection;
    const line = sel?.kind === 'path'
      ? (this.map.paths ?? []).find((x) => x.id === sel.id)
      : sel?.kind === 'river'
        ? (this.map.rivers ?? []).find((x) => x.id === sel.id)
        : undefined;
    if (line) {
      for (const pt of line.points) {
        const y = sel?.kind === 'river' ? (pt.y ?? 0) + 0.4 : this.terrainModel.heightAt(pt.x, pt.z) + 0.5;
        const grip = new THREE.Mesh(
          new THREE.SphereGeometry(0.85, 12, 9),
          new THREE.MeshBasicMaterial({ color: 0xe0a83c, depthTest: false, transparent: true, opacity: 0.95 }),
        );
        grip.position.set(pt.x, y, pt.z);
        grip.renderOrder = 997;
        this.lineGroup.add(grip);
      }
    }
    this.updateDraftLine();
  }

  private updateDraftLine(): void {
    if (this.draftLine) {
      this.lineGroup.remove(this.draftLine);
      this.draftLine.geometry.dispose();
      this.draftLine = null;
    }
    if (!this.lineTool || this.lineTool.points.length === 0) return;
    const pts = this.lineTool.points.map((pt) => new THREE.Vector3(
      pt.x,
      (this.lineTool?.kind === 'river' ? (pt.y ?? 0) : this.terrainModel.heightAt(pt.x, pt.z)) + 0.7,
      pt.z,
    ));
    if (this.mouseGround) pts.push(this.mouseGround.clone().add(new THREE.Vector3(0, 0.7, 0)));
    this.draftLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: this.lineTool.kind === 'river' ? 0x4db8e8 : 0xe0a83c, depthTest: false }),
    );
    this.draftLine.renderOrder = 996;
    this.lineGroup.add(this.draftLine);
    for (const pt of this.lineTool.points) {
      const grip = new THREE.Mesh(
        new THREE.SphereGeometry(0.8, 12, 9),
        new THREE.MeshBasicMaterial({ color: 0x3ec6b8, depthTest: false }),
      );
      grip.position.set(pt.x,
        (this.lineTool.kind === 'river' ? (pt.y ?? 0) : this.terrainModel.heightAt(pt.x, pt.z)) + 0.7, pt.z);
      grip.renderOrder = 997;
      this.lineGroup.add(grip);
    }
  }

  /** Weg-/Fluss-Werkzeug starten: Punkte klicken, Enter/Doppelklick fertig. */
  startLineTool(kind: 'path' | 'river'): void {
    this.cancelPlacement();
    this.groundPaintTool = null;
    this.stopSculptTool();
    this.lineTool = { kind, points: [] };
    this.panels.placementHint(kind === 'path'
      ? '<b>Weg malen</b> – Punkte in der Welt klicken (mind. 2), <b>Enter</b> oder Doppelklick = fertig, <b>ESC</b> = abbrechen'
      : '<b>Fluss setzen</b> – Punkte klicken (Wasserhöhe folgt dem Gelände), <b>Enter</b> oder Doppelklick = fertig, <b>ESC</b> = abbrechen');
    this.panels.setMode(kind === 'path' ? 'Werkzeug: Weg malen' : 'Werkzeug: Fluss setzen');
    this.updateDraftLine();
  }

  /** Bodenpinsel (v0.6.0): Klick malt weichen Boden-Kreis, ESC beendet. */
  startGroundPaint(kind: GroundPaint['kind'], r: number): void {
    this.cancelPlacement();
    this.lineTool = null;
    this.stopSculptTool();
    this.groundPaintTool = { kind, r };
    this.panels.placementHint('<b>Bodenpinsel</b> – in der Welt klicken malt weichen Boden, <b>ESC</b> = fertig. Danach <b>▶ Texturen anpassen (Go)</b> im Landschafts-Tab, dann entstehen die Übergänge.');
    this.panels.setMode('Werkzeug: Bodenpinsel');
    this.rebuildLines();
  }

  private paintGroundAt(point: THREE.Vector3): void {
    if (!this.groundPaintTool) return;
    const half = this.map.size / 2;
    const entry: GroundPaint = {
      x: round2(clamp(point.x, -half, half)),
      z: round2(clamp(point.z, -half, half)),
      r: this.groundPaintTool.r,
      kind: this.groundPaintTool.kind,
    };
    // Kein Terrain-Rebuild pro Klick (computeSplat hängt): Eintrag + Undo +
    // Autosave sofort, Splat/Boden-Blend erst per Go-Button. Höhen ändern
    // sich durch Bodenfarbe nicht, also bricht nichts.
    this.commit(() => {
      this.map.groundPaint = [...(this.map.groundPaint ?? []), entry];
    });
    this.setTexturesDirty(true);
  }

  /** Dirty-Zustand setzen + Go-Button/Hinweis im Landschafts-Tab nachführen. */
  private setTexturesDirty(dirty: boolean): void {
    this.texturesDirty = dirty;
    this.panels?.syncTexturesDirty(dirty);
  }

  /**
   * „▶ Texturen anpassen (Go)“ (Landschafts-Tab): erst hier Splat/
   * Boden-Blend neu rechnen und Wege/Fluss-Linien neu zeichnen.
   * Rückgabe: Dauer in ms (Toast + Test-Hook).
   */
  applyTextures(): number {
    const started = performance.now();
    this.materials.groundMaterial(this.map, this.terrainModel.terrain);
    this.rebuildLines();
    const ms = performance.now() - started;
    this.setTexturesDirty(false);
    this.panels.toast(
      `▶ Texturen angepasst in ${(ms / 1000).toFixed(2).replace('.', ',')} s `
      + '– Boden-Blend + Wege/Fluss neu gezeichnet.');
    return ms;
  }

  // ---------------------------------------------------------- Terraforming-Pinsel
  private static readonly SCULPT_LABEL: Record<SculptMode, string> = {
    heben: 'Heben', senken: 'Senken', glaetten: 'Glätten',
    einebnen: 'Einebnen', berg: 'Berg', tal: 'Tal',
  };

  /** Pinsel aktivieren (Landschafts-Tab). Ziehen malt, ESC beendet. */
  startSculpt(settings: SculptSettings): void {
    this.cancelPlacement();
    this.lineTool = null;
    this.groundPaintTool = null;
    this.sculptTool = { ...settings };
    this.rebuildLines();
    this.panels.placementHint(
      `<b>Terraforming: ${Editor.SCULPT_LABEL[settings.mode]}</b> – Maus ziehen malt, `
      + 'Halten verstärkt, <b>Shift</b> kehrt Heben/Senken um, <b>ESC</b> = fertig, '
      + '<b>Strg+Z</b> macht den letzten Strich rückgängig. Danach '
      + '<b>▶ Texturen anpassen (Go)</b> im Landschafts-Tab.');
    this.panels.setMode(`Werkzeug: Terraforming ${Editor.SCULPT_LABEL[settings.mode]}`);
    this.panels.syncSculptTool(settings.mode);
  }

  /** Regler im Landschafts-Tab geändert, während der Pinsel aktiv ist. */
  updateSculpt(settings: SculptSettings): void {
    if (!this.sculptTool) return;
    this.sculptTool = { ...settings };
    this.panels.setMode(`Werkzeug: Terraforming ${Editor.SCULPT_LABEL[settings.mode]}`);
  }

  stopSculptTool(): void {
    if (!this.sculptTool && !this.sculptStroke) return;
    this.finalizeSculptStroke();
    this.sculptTool = null;
    this.sculptRing.visible = false;
    this.panels?.placementHint(null);
    this.panels?.syncSculptTool(null);
    this.updateModeStatus();
  }

  /** Höhe unter der Maus (für „Zielhöhe übernehmen“ im Panel). */
  mouseHeight(): number | null {
    return this.mouseGround ? round2(this.mouseGround.y) : null;
  }

  private sculptModeFor(invert: boolean): SculptMode {
    const mode = this.sculptTool?.mode ?? 'heben';
    if (!invert) return mode;
    return mode === 'heben' ? 'senken' : mode === 'senken' ? 'heben'
      : mode === 'berg' ? 'tal' : mode === 'tal' ? 'berg' : mode;
  }

  /** Strich beginnen: Snapshot = ein Undo-Schritt für den ganzen Strich. */
  private beginSculptStroke(point: THREE.Vector3, invert: boolean): void {
    if (!this.sculptTool) return;
    const half = this.map.size / 2;
    const x = clamp(point.x, -half, half), z = clamp(point.z, -half, half);
    this.sculptStroke = {
      before: JSON.stringify(this.map),
      bounds: { minX: x, maxX: x, minZ: z, maxZ: z },
      lastX: x, lastZ: z,
      lastStampAt: 0,
      targetHeight: this.sculptTool.targetHeight
        ?? this.terrainModel.heightAt(x, z),
    };
    this.sculptStamp(x, z, invert);
  }

  /** Ein Stempel: Deltas schreiben, betroffene Kacheln + Knoten-Höhen live nachführen. */
  private sculptStamp(x: number, z: number, invert: boolean): void {
    const tool = this.sculptTool, stroke = this.sculptStroke;
    if (!tool || !stroke) return;
    const bounds = this.terrainModel.applySculpt({
      mode: this.sculptModeFor(invert), x, z,
      radius: tool.radius, strength: tool.strength,
      targetHeight: stroke.targetHeight ?? undefined,
    });
    stroke.bounds.minX = Math.min(stroke.bounds.minX, bounds.minX);
    stroke.bounds.maxX = Math.max(stroke.bounds.maxX, bounds.maxX);
    stroke.bounds.minZ = Math.min(stroke.bounds.minZ, bounds.minZ);
    stroke.bounds.maxZ = Math.max(stroke.bounds.maxZ, bounds.maxZ);
    stroke.lastX = x; stroke.lastZ = z;
    stroke.lastStampAt = performance.now();
    this.terrainModel.updateMeshRegion(bounds);
    this.liftEntitiesInBounds(bounds);
    // Bewusst KEIN rebuildLines/computeSplat während oder am Ende des
    // Strichs (hing 2–5 s): Wege/Fluss-Linien + Boden-Blend erst per
    // „▶ Texturen anpassen (Go)“ im Landschafts-Tab (Ronnys Lösung).
    this.updateSculptRing();
  }

  /** Knoten in der Region auf die neue Geländehöhe setzen (y-Offset bleibt). */
  private liftEntitiesInBounds(bounds: SculptBounds): void {
    const inside = (x: number, z: number): boolean =>
      x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
    for (const o of this.map.objects) {
      if (!inside(o.x, o.z)) continue;
      const node = this.nodes.get(`object:${o.id}`);
      if (node) node.position.y = this.terrainModel.heightAt(o.x, o.z) + o.y;
    }
    for (const n of this.map.npcs) {
      if (!inside(n.x, n.z)) continue;
      const node = this.nodes.get(`npc:${n.id}`);
      if (node) node.position.y = this.terrainModel.heightAt(n.x, n.z);
    }
    for (const p of this.map.portals) {
      if (!inside(p.x, p.z)) continue;
      const node = this.nodes.get(`portal:${p.id}`);
      if (node) node.position.y = this.terrainModel.heightAt(p.x, p.z);
    }
    if (inside(this.map.spawn.x, this.map.spawn.z)) {
      const node = this.nodes.get('spawn:spawn');
      if (node) node.position.y = this.terrainModel.heightAt(this.map.spawn.x, this.map.spawn.z);
    }
  }

  /**
   * Strich-Ende: ein Undo-Schritt, betroffene Objekte ggf. auf den Boden
   * setzen + Segment-UVs frisch. Wege/Fluss/Boden-Blend NICHT hier neu
   * berechnen (hing 2–5 s) – nur dirty markieren, Go-Button rechnet.
   */
  private finalizeSculptStroke(): void {
    const stroke = this.sculptStroke;
    if (!stroke) return;
    this.sculptStroke = null;
    if (JSON.stringify(this.map) === stroke.before) return;
    if (this.sculptTool?.groundAffected) {
      const b = stroke.bounds;
      for (const o of this.map.objects) {
        if (o.x >= b.minX && o.x <= b.maxX && o.z >= b.minZ && o.z <= b.maxZ) o.y = 0;
      }
    }
    this.undoStack.push(stroke.before);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    const b = stroke.bounds;
    for (const o of this.map.objects) {
      // Nur Segment-Typen neu bauen (Welt-UVs hängen an der Höhe);
      // alle anderen Knoten führt liftEntitiesInBounds unten nach.
      if (o.x >= b.minX && o.x <= b.maxX && o.z >= b.minZ && o.z <= b.maxZ
        && this.catalog[o.type]?.verbindbar !== undefined) {
        this.refreshNode('object', o.id);
      }
    }
    this.liftEntitiesInBounds(b);
    this.autosave();
    this.panels.refreshDynamic();
    this.updateSelectionVisuals();
    // Texturen/Linien stehen jetzt aus: Go-Button aktiv + pulsierend.
    this.setTexturesDirty(true);
  }

  /** Vorschau-Ring auf Geländehöhe um den Mauspunkt legen. */
  private updateSculptRing(): void {
    if (!this.sculptTool || !this.mouseGround) {
      this.sculptRing.visible = false;
      return;
    }
    const { x, z } = this.mouseGround;
    const r = this.sculptTool.radius;
    const pos = this.sculptRing.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const a = (i / (pos.count - 1)) * Math.PI * 2;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      pos.setXYZ(i, px, this.terrainModel.heightAt(px, pz) + 0.3, pz);
    }
    pos.needsUpdate = true;
    const color = { heben: 0x57c785, berg: 0x57c785, senken: 0xe5604f, tal: 0xe5604f,
      glaetten: 0x4db8e8, einebnen: 0xe0a83c }[this.sculptTool.mode];
    (this.sculptRing.material as THREE.LineBasicMaterial).color.setHex(color);
    this.sculptRing.visible = true;
  }

  private cancelLineTool(): void {
    this.lineTool = null;
    this.panels?.placementHint(null);
    this.rebuildLines();
    this.updateModeStatus();
  }

  private finishLineTool(): void {
    if (!this.lineTool) return;
    const { kind, points } = this.lineTool;
    if (points.length < 2) {
      this.panels.toast('Mindestens 2 Punkte setzen, dann Enter.');
      return;
    }
    this.lineTool = null;
    this.panels.placementHint(null);
    if (kind === 'path') {
      const id = this.addPathInternal(points, 'weg', 4.4);
      this.select({ kind: 'path', id });
      this.panels.toast('Weg angelegt – Art/Breite rechts in den Eigenschaften ändern.');
    } else {
      const id = this.addRiverInternal(points, 10);
      this.select({ kind: 'river', id });
      this.panels.toast('Fluss angelegt – Breite/Tiefe/Wasserhöhe rechts ändern, Brücke aus dem Katalog darüber setzen.');
    }
  }

  private addPathInternal(points: MapLinePoint[], kind: MapPath['kind'], width: number): string {
    const path: MapPath = {
      id: newId('weg'), name: `Weg ${(this.map.paths ?? []).length + 1}`,
      kind, width, points: points.map((pt) => ({ x: round2(pt.x), z: round2(pt.z) })),
    };
    this.commit(() => { this.map.paths = [...(this.map.paths ?? []), path]; }, { terrain: true });
    return path.id;
  }

  private addRiverInternal(points: MapLinePoint[], width: number): string {
    const river: MapRiver = {
      id: newId('fluss'), name: `Fluss ${(this.map.rivers ?? []).length + 1}`,
      width, depth: 1.7,
      points: points.map((pt) => ({
        x: round2(pt.x), z: round2(pt.z),
        y: round2(pt.y ?? this.terrainModel.terrain.baseHeightAt(pt.x, pt.z) - 0.9),
      })),
    };
    this.commit(() => { this.map.rivers = [...(this.map.rivers ?? []), river]; }, { terrain: true });
    return river.id;
  }

  updatePath(id: string, patch: Partial<MapPath>): void {
    this.commit(() => {
      const path = (this.map.paths ?? []).find((x) => x.id === id);
      if (path) Object.assign(path, patch);
    }, { terrain: true });
    this.panels.refreshDynamic();
  }

  updateRiver(id: string, patch: Partial<MapRiver>): void {
    this.commit(() => {
      const river = (this.map.rivers ?? []).find((x) => x.id === id);
      if (river) Object.assign(river, patch);
    }, { terrain: true });
    this.panels.refreshDynamic();
  }

  /** Wasserhöhe eines Flusses um delta verschieben (alle Punkte). */
  shiftRiverWater(id: string, delta: number): void {
    this.commit(() => {
      const river = (this.map.rivers ?? []).find((x) => x.id === id);
      if (river) for (const pt of river.points) pt.y = round2((pt.y ?? 0) + delta);
    }, { terrain: true });
    this.panels.refreshDynamic();
  }

  updateFlora(density: number): void {
    this.commit(() => {
      this.map.flora = { seed: this.map.flora?.seed ?? 42, density };
    });
    this.panels.refreshDynamic();
  }

  private rebuildAllEntities(): void {
    for (const node of this.nodes.values()) this.disposeNode(node);
    this.nodes.clear();
    this.boxCache.clear();
    this.labelSprites = [];
    this.portalDiscs = [];
    this.entityGroup.clear();
    for (const o of this.map.objects) this.entityGroup.add(this.makeObjectNode(o));
    for (const n of this.map.npcs) this.entityGroup.add(this.makeNpcNode(n));
    for (const p of this.map.portals) this.entityGroup.add(this.makePortalNode(p));
    this.entityGroup.add(this.makeSpawnNode());
    this.applyLabelVisibility();
  }

  private disposeNode(node: THREE.Group): void {
    node.traverse((child) => {
      if (child instanceof THREE.Sprite) {
        const mat = child.material as THREE.SpriteMaterial;
        mat.map?.dispose();
        mat.dispose();
      }
    });
  }

  private registerNode(node: THREE.Group, kind: Selection['kind'], id: string): THREE.Group {
    node.userData.kind = kind;
    node.userData.id = id;
    node.traverse((child) => { child.userData.kind = kind; child.userData.id = id; });
    this.nodes.set(`${kind}:${id}`, node);
    return node;
  }

  private makeObjectNode(o: MapObject): THREE.Group {
    const group = new THREE.Group();
    const template = this.templateFor(o.type);
    const weltY = this.terrainModel.heightAt(o.x, o.z) + o.y;
    for (const part of template.parts) {
      // Segment-Typen: Geometrie klonen + weltbasierte UVs, damit die
      // Reihe auch im Editor wie ein Stück aussieht (wie im Spiel).
      let geo = part.geometry;
      if (template.entry.verbindbar !== undefined
        && part.materialKey !== 'plain' && part.materialKey !== 'emissive'
        && part.materialKey !== 'glas') {
        geo = part.geometry.clone();
        weltUvLokal(geo, o.x, o.z, weltY, o.ry, o.s);
      }
      const mesh = new THREE.Mesh(geo, part.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    group.position.set(o.x, weltY, o.z);
    group.rotation.y = o.ry;
    group.scale.setScalar(o.s);
    return this.registerNode(group, 'object', o.id);
  }

  private makeNpcNode(n: MapNpc): THREE.Group {
    const group = new THREE.Group();
    const color = NPC_COLORS[n.kind] ?? '#cccccc';
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.42, 0.95, 4, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.7 }),
    );
    body.position.y = 1.05;
    body.castShadow = true;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#e8c39a', roughness: 0.8 }),
    );
    head.position.y = 2.05;
    head.castShadow = true;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: '#2c2f36', roughness: 0.6 }),
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.55, 0.55);
    const ringGeo = new THREE.RingGeometry(0.62, 0.78, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
    }));
    ring.position.y = 0.06;
    const label = makeLabel(`${n.name} · ${n.level}`, color);
    label.position.y = 3.1;
    this.labelSprites.push(label);
    group.add(body, head, nose, ring, label);
    group.position.set(n.x, this.terrainModel.heightAt(n.x, n.z), n.z);
    group.rotation.y = n.ry;
    return this.registerNode(group, 'npc', n.id);
  }

  private makePortalNode(p: MapPortal): THREE.Group {
    const group = new THREE.Group();
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.13, 12, 36),
      new THREE.MeshStandardMaterial({ color: '#6b4a9e', emissive: '#8b5cf6', emissiveIntensity: 0.9, roughness: 0.4 }),
    );
    torus.position.y = 1.7;
    torus.castShadow = true;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.28, 32),
      new THREE.MeshBasicMaterial({
        color: '#a78bfa', transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    disc.position.y = 1.7;
    this.portalDiscs.push(disc);
    const baseGeo = new THREE.RingGeometry(1.15, 1.45, 36);
    baseGeo.rotateX(-Math.PI / 2);
    const base = new THREE.Mesh(baseGeo, new THREE.MeshBasicMaterial({
      color: '#b07fe8', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
    }));
    base.position.y = 0.06;
    const label = makeLabel(p.label || 'Portal', '#b07fe8');
    label.position.y = 3.9;
    this.labelSprites.push(label);
    group.add(torus, disc, base, label);
    group.position.set(p.x, this.terrainModel.heightAt(p.x, p.z), p.z);
    group.rotation.y = p.ry;
    return this.registerNode(group, 'portal', p.id);
  }

  private makeSpawnNode(): THREE.Group {
    const group = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: '#5a4632', roughness: 0.85 }),
    );
    pole.position.y = 1.8;
    pole.castShadow = true;
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.85, 0.06),
      new THREE.MeshStandardMaterial({ color: '#57c785', emissive: '#2e7d4f', emissiveIntensity: 0.5, roughness: 0.7 }),
    );
    flag.position.set(0.78, 3.15, 0);
    const ringGeo = new THREE.RingGeometry(0.85, 1.05, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: '#57c785', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false,
    }));
    ring.position.y = 0.06;
    const label = makeLabel('SPAWN', '#57c785');
    label.position.y = 4.4;
    this.labelSprites.push(label);
    group.add(pole, flag, ring, label);
    const { x, z, yaw } = this.map.spawn;
    group.position.set(x, this.terrainModel.heightAt(x, z), z);
    group.rotation.y = yaw;
    return this.registerNode(group, 'spawn', 'spawn');
  }

  private applyLabelVisibility(): void {
    for (const sprite of this.labelSprites) sprite.visible = this.labelsVisible;
    if (this.northMarker) {
      this.northMarker.traverse((c) => { if (c instanceof THREE.Sprite) c.visible = this.labelsVisible; });
    }
  }

  /** Einzelnen Knoten nach Änderung neu bauen (Typ/Name/Label) oder entfernen. */
  private refreshNode(kind: Selection['kind'], id: string): void {
    const key = `${kind}:${id}`;
    this.boxCache.delete(key);
    const old = this.nodes.get(key);
    if (old) {
      this.entityGroup.remove(old);
      this.disposeNode(old);
      this.nodes.delete(key);
      this.labelSprites = this.labelSprites.filter((s) => s.parent !== old);
      this.portalDiscs = this.portalDiscs.filter((d) => d.parent !== old);
    }
    if (kind === 'path' || kind === 'river') {
      this.rebuildLines();
      this.updateSelectionVisuals();
      return;
    }
    let node: THREE.Group | null = null;
    if (kind === 'object') {
      const o = this.map.objects.find((x) => x.id === id);
      if (o) node = this.makeObjectNode(o);
    } else if (kind === 'npc') {
      const n = this.map.npcs.find((x) => x.id === id);
      if (n) node = this.makeNpcNode(n);
    } else if (kind === 'portal') {
      const p = this.map.portals.find((x) => x.id === id);
      if (p) node = this.makePortalNode(p);
    } else {
      node = this.makeSpawnNode();
    }
    if (node) this.entityGroup.add(node);
    this.applyLabelVisibility();
    this.updateSelectionVisuals();
  }

  private entityPosition(sel: Selection): THREE.Vector3 | null {
    if (sel.kind === 'path' || sel.kind === 'river') {
      const line = sel.kind === 'path'
        ? (this.map.paths ?? []).find((x) => x.id === sel.id)
        : (this.map.rivers ?? []).find((x) => x.id === sel.id);
      if (!line || line.points.length === 0) return null;
      const cx = line.points.reduce((a, pt) => a + pt.x, 0) / line.points.length;
      const cz = line.points.reduce((a, pt) => a + pt.z, 0) / line.points.length;
      return new THREE.Vector3(cx, this.terrainModel.heightAt(cx, cz), cz);
    }
    const node = this.nodes.get(`${sel.kind}:${sel.id}`);
    return node ? node.position.clone() : null;
  }

  private entityRadius(sel: Selection): number {
    if (sel.kind === 'object') {
      const o = this.map.objects.find((x) => x.id === sel.id);
      if (o) return Math.max(0.8, (this.catalog[o.type]?.radius ?? 1.5) * o.s);
    }
    if (sel.kind === 'portal') return 1.6;
    if (sel.kind === 'path') return 6;
    if (sel.kind === 'river') return 9;
    if (sel.kind === 'spawn') return 1.2;
    return 0.9;
  }

  // ---------------------------------------------------------- Mehrfachauswahl
  private static selKey(sel: Selection): string {
    return `${sel.kind}:${sel.id}`;
  }

  private entityExists(sel: Selection): boolean {
    if (sel.kind === 'spawn') return true;
    if (sel.kind === 'object') return this.map.objects.some((o) => o.id === sel.id);
    if (sel.kind === 'npc') return this.map.npcs.some((n) => n.id === sel.id);
    if (sel.kind === 'path') return (this.map.paths ?? []).some((p) => p.id === sel.id);
    if (sel.kind === 'river') return (this.map.rivers ?? []).some((r) => r.id === sel.id);
    return this.map.portals.some((p) => p.id === sel.id);
  }

  /** Alle ausgewählten Einträge, die es auf der Map noch gibt (primäre zuerst). */
  selectionList(): Selection[] {
    const list: Selection[] = [];
    const seen = new Set<string>();
    const push = (sel: Selection): void => {
      const key = Editor.selKey(sel);
      if (seen.has(key) || !this.entityExists(sel)) return;
      seen.add(key);
      list.push(sel);
    };
    if (this.selection) push(this.selection);
    for (const key of this.selectionSet) {
      const sep = key.indexOf(':');
      push({ kind: key.slice(0, sep) as Selection['kind'], id: key.slice(sep + 1) });
    }
    return list;
  }

  selectionCount(): number {
    return this.selectionList().length;
  }

  isSelected(sel: Selection): boolean {
    return this.selectionSet.has(Editor.selKey(sel));
  }

  /** Auswahlmenge + primäre Auswahl setzen (ohne Panel-Refresh). */
  private applySelection(list: Selection[], primary?: Selection | null): void {
    const valid = list.filter((sel) => this.entityExists(sel));
    this.selectionSet = new Set(valid.map((sel) => Editor.selKey(sel)));
    this.selection = primary && valid.some((s) => Editor.selKey(s) === Editor.selKey(primary))
      ? primary
      : valid[valid.length - 1] ?? null;
    this.rebuildLines();
    this.updateSelectionVisuals();
    this.updateModeStatus();
    this.panels?.refreshToolbar();
  }

  /** Auswahl nach Änderungen bereinigen (gelöschte Einträge raus). */
  private pruneSelection(): void {
    this.applySelection(this.selectionList(), this.selection);
  }

  /** Strg-/Shift+Klick: Eintrag zur Auswahl hinzufügen oder herausnehmen. */
  selectToggle(sel: Selection): void {
    if (sel.kind === 'spawn') { this.select(sel); return; }
    const key = Editor.selKey(sel);
    const list = this.selectionList().filter((s) => s.kind !== 'spawn');
    if (this.selectionSet.has(key)) {
      const rest = list.filter((s) => Editor.selKey(s) !== key);
      this.applySelection(rest, this.selection && Editor.selKey(this.selection) !== key ? this.selection : null);
    } else {
      this.applySelection([...list, sel], sel);
    }
    this.panels.refreshList();
    this.panels.refreshActors();
    this.panels.refreshProps();
  }

  /** Strg+A: alle Objekte, NPCs und Portale der Map (Spawn bleibt außen vor). */
  selectAll(): void {
    const list: Selection[] = [
      ...this.map.objects.map((o) => ({ kind: 'object' as const, id: o.id })),
      ...this.map.npcs.map((n) => ({ kind: 'npc' as const, id: n.id })),
      ...this.map.portals.map((p) => ({ kind: 'portal' as const, id: p.id })),
    ];
    this.applySelection(list, this.selection && this.selection.kind !== 'spawn' ? this.selection : list[0] ?? null);
    this.panels.refreshList();
    this.panels.refreshActors();
    this.panels.refreshProps();
    if (list.length > 0) this.panels.toast(`${list.length} Einträge ausgewählt (ohne Spawn).`);
  }

  private makeSelectionVisual(): { box: THREE.LineSegments; ring: THREE.Mesh } {
    const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const box = new THREE.LineSegments(boxGeo, new THREE.LineBasicMaterial({
      color: 0xe0a83c, depthTest: false, transparent: true, opacity: 0.95,
    }));
    box.renderOrder = 999;
    const ringGeo = new THREE.RingGeometry(0.92, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: 0xe0a83c, depthTest: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
    }));
    ring.renderOrder = 998;
    this.selectionVisualGroup.add(box, ring);
    return { box, ring };
  }

  /** Box + Ring für jeden ausgewählten Eintrag; primäre Auswahl gold, Rest türkis. */
  private updateSelectionVisuals(): void {
    const list = this.selectionList();
    while (this.selectionVisuals.length < list.length) {
      this.selectionVisuals.push(this.makeSelectionVisual());
    }
    this.selectionVisuals.forEach((visual, i) => {
      const sel = list[i];
      const node = sel ? this.nodes.get(Editor.selKey(sel)) : undefined;
      if (!sel || !node) {
        visual.box.visible = false;
        visual.ring.visible = false;
        return;
      }
      const primary = !!this.selection && Editor.selKey(sel) === Editor.selKey(this.selection);
      const color = primary ? 0xe0a83c : 0x3ec6b8;
      (visual.box.material as THREE.LineBasicMaterial).color.setHex(color);
      (visual.ring.material as THREE.MeshBasicMaterial).color.setHex(color);
      const key = Editor.selKey(sel);
      let localBox = this.boxCache.get(key);
      if (!localBox) {
        localBox = new THREE.Box3();
        const tmp = new THREE.Box3();
        node.updateWorldMatrix(true, true);
        const inverse = new THREE.Matrix4().copy(node.matrixWorld).invert();
        node.traverse((child) => {
          if (child instanceof THREE.Mesh && child.geometry && child.name !== 'label') {
            if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
            tmp.copy(child.geometry.boundingBox as THREE.Box3)
              .applyMatrix4(child.matrixWorld)
              .applyMatrix4(inverse);
            localBox?.union(tmp);
          }
        });
        this.boxCache.set(key, localBox);
      }
      node.updateWorldMatrix(true, false);
      const worldBox = localBox.clone().applyMatrix4(node.matrixWorld);
      if (!worldBox.isEmpty()) {
        const size = worldBox.getSize(new THREE.Vector3());
        const center = worldBox.getCenter(new THREE.Vector3());
        visual.box.scale.set(Math.max(size.x, 0.2), Math.max(size.y, 0.2), Math.max(size.z, 0.2));
        visual.box.position.copy(center);
        visual.box.visible = true;
      } else {
        visual.box.visible = false;
      }
      const r = this.entityRadius(sel) + 0.35;
      visual.ring.scale.set(r, 1, r);
      visual.ring.position.set(
        node.position.x,
        this.terrainModel.heightAt(node.position.x, node.position.z) + 0.09,
        node.position.z,
      );
      visual.ring.visible = true;
    });
  }

  // ---------------------------------------------------------- Änderungen + Verlauf
  private coalesceKey = '';
  private coalesceTime = 0;

  private commit(mutator: () => void, opts: { terrain?: boolean; coalesceKey?: string } = {}): void {
    const before = JSON.stringify(this.map);
    mutator();
    if (JSON.stringify(this.map) === before) return;
    const now = performance.now();
    const coalesce = !!opts.coalesceKey && opts.coalesceKey === this.coalesceKey && now - this.coalesceTime < 900;
    if (!coalesce) {
      this.undoStack.push(before);
      if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    }
    this.mapDirty = true;
    this.coalesceKey = opts.coalesceKey ?? '';
    this.coalesceTime = now;
    this.redoStack = [];
    this.afterChange(opts);
  }

  private afterChange(opts: { terrain?: boolean } = {}): void {
    if (opts.terrain) {
      this.rebuildTerrain();
      // Alle Knoten sitzen auf dem Boden (+ y-Offset) -> Höhen nachführen.
      for (const o of this.map.objects) this.refreshNode('object', o.id);
      for (const n of this.map.npcs) this.refreshNode('npc', n.id);
      for (const p of this.map.portals) this.refreshNode('portal', p.id);
      this.refreshNode('spawn', 'spawn');
    }
    this.autosave();
    this.panels.setMapSelect(this.map.id, this.map.name, this.builtinAvailable);
    this.panels.refreshDynamic();
    this.updateSelectionVisuals();
    this.updateModeStatus();
  }

  undo(): boolean {
    const previous = this.undoStack.pop();
    if (!previous) return false;
    this.redoStack.push(JSON.stringify(this.map));
    this.map = JSON.parse(previous) as GameMap;
    this.afterHistoryJump();
    return true;
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(JSON.stringify(this.map));
    this.map = JSON.parse(next) as GameMap;
    this.afterHistoryJump();
  }

  private afterHistoryJump(): void {
    this.rebuildTerrain();
    this.rebuildAllEntities();
    // Auswahl kann nach dem Sprung (teilweise) weg sein – bereinigen.
    this.pruneSelection();
    this.autosave();
    this.panels.setMapSelect(this.map.id, this.map.name, this.builtinAvailable);
    this.panels.refreshDynamic();
    this.updateSelectionVisuals();
    this.updateModeStatus();
  }

  canUndo(): boolean { return this.undoStack.length > 0; }
  canRedo(): boolean { return this.redoStack.length > 0; }
  getMap(): GameMap { return this.map; }
  getSelection(): Selection | null { return this.selection; }
  getSelectionSet(): Selection[] { return this.selectionList(); }
  textureSetNames(): string[] { return this.materials.setNames(); }
  getSnap(): SnapMode { return this.snap; }
  setSnap(mode: SnapMode): void {
    this.snap = mode;
    this.rebuildGrid();
    this.panels.refreshTopbarState();
    this.panels.toast(mode === 0 ? 'Snap aus (Raster zeigt weiter 4-m-Hauptlinien).' : `Snap: ${String(mode).replace('.', ',')} m.`);
  }
  getToolMode(): ToolMode { return this.toolMode; }

  /** Werkzeug wechseln (Werkzeugleiste / Tasten 1-4). Platzieren,
   *  Terraforming und Weg/Fluss bleiben eigene Zustände darüber. */
  setToolMode(mode: ToolMode): void {
    this.toolMode = mode;
    const label = { auswahl: 'Auswahl', verschieben: 'Verschieben', drehen: 'Drehen', skalieren: 'Skalieren' }[mode];
    const hilfe = {
      auswahl: 'Klick wählt aus, Ziehen verschiebt, Ziehen ins Leere dreht die Kamera.',
      verschieben: 'Ziehen (auch ins Leere) verschiebt die Auswahl, Snap gilt.',
      drehen: 'Links/rechts ziehen dreht die Auswahl (Snap = 15°-Schritte, Shift = fein).',
      skalieren: 'Hoch/runter ziehen skaliert Objekte (0,1-3x, Snap = 0,05-Schritte).',
    }[mode];
    this.panels.toast(`Werkzeug: ${label} – ${hilfe}`);
    this.panels.refreshToolbar();
    this.updateModeStatus();
  }

  /** Zwischenablage gefüllt? (Werkzeugleiste: Einfügen aktiv/inaktiv) */
  hasClipboard(): boolean { return this.readClipboard().length > 0; }

  /** Auswahl um Faktor skalieren (Werkzeugleiste Größe +/-), ein Undo-Schritt. */
  scaleSelection(faktor: number): void {
    const ids = new Set(this.selectionList().filter((s) => s.kind === 'object').map((s) => s.id));
    if (ids.size === 0) {
      this.panels.toast('Skalieren geht nur bei Objekten – erst ein Objekt auswählen.');
      return;
    }
    this.commit(() => {
      for (const o of this.map.objects)
        if (ids.has(o.id)) o.s = round2(clamp(o.s * faktor, 0.1, 3));
    }, { coalesceKey: `scale:${[...ids].join(',')}` });
    for (const id of ids) this.refreshNode('object', id);
    this.panels.refreshDynamic();
  }

  setToggle(name: 'grid' | 'labels' | 'shadow', on: boolean): void {
    if (name === 'grid') {
      this.gridVisible = on;
      if (this.grid) this.grid.visible = on;
      if (this.gridFine) this.gridFine.visible = on;
    }
    if (name === 'labels') { this.labelsVisible = on; this.applyLabelVisibility(); }
    if (name === 'shadow') {
      this.renderer.shadowMap.enabled = on;
      this.sun.castShadow = on;
      this.scene.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          for (const m of mats) m.needsUpdate = true;
        }
      });
    }
  }

  select(sel: Selection | null, fly = false): void {
    this.applySelection(sel ? [sel] : [], sel);
    this.panels.refreshList();
    this.panels.refreshActors();
    this.panels.refreshProps();
    this.panels.updateMinimapCamera();
    if (sel && fly) this.focusSelection();
  }

  /** Kamera zu einem Weltpunkt fliegen (Minimap-/Statistik-/Bericht-Klick). */
  flyToPoint(x: number, z: number, radius?: number): void {
    const half = this.map.size / 2 + 30;
    const target = new THREE.Vector3(clamp(x, -half, half), 0, clamp(z, -half, half));
    target.y = this.terrainModel.heightAt(
      clamp(x, -this.map.size / 2, this.map.size / 2),
      clamp(z, -this.map.size / 2, this.map.size / 2),
    );
    this.flyTo(target, radius ?? clamp(this.camRadius, 45, 170));
  }

  cameraView(): { x: number; z: number; radius: number } {
    return { x: this.camTarget.x, z: this.camTarget.z, radius: this.camRadius };
  }

  groundHeightAt(x: number, z: number): number {
    return this.terrainModel.heightAt(x, z);
  }

  /** Mehrere Objekte exakt auf den Boden setzen (Y-Offset 0), ein Undo-Schritt. */
  groundObjects(ids: string[]): void {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    this.commit(() => {
      for (const o of this.map.objects) if (idSet.has(o.id)) o.y = 0;
    });
    for (const id of ids) this.refreshNode('object', id);
    this.panels.refreshDynamic();
  }

  /**
   * Tag/Nacht-Vorschau (nur Editor): Sonnenstand/-farbe, Himmelslicht,
   * Nebel und Himmel für eine Uhrzeit setzen. Ändert keine Map-Daten,
   * spielt keinen Sound. null stellt das Standardlicht exakt wieder her.
   */
  setDayPreview(hour: number | null): void {
    this.dayPreviewHour = hour;
    if (this.seaMat) this.seaMat.uniforms.uNacht.value = this.seaNightFactor();
    const fog = this.scene.fog as THREE.Fog;
    if (hour === null) {
      this.sunOffset.set(90, 140, 55);
      this.sun.intensity = 2.4;
      this.sun.color.setHex(0xfff1d6);
      this.hemi.intensity = 0.85;
      this.hemi.color.setHex(0xcfe4ff);
      this.hemi.groundColor.setHex(0x5c6650);
      fog.color.setHex(0xc3d2e4);
      this.skyUniforms?.top.value.setHex(0x4a76b8);
      this.skyUniforms?.horizon.value.setHex(0xc3d2e4);
      this.skyUniforms?.bottom.value.setHex(0x8a94a2);
      this.renderer.toneMappingExposure = 1.12; // v1.10.0 wie im Spiel
      return;
    }
    const preview = dayPreviewAt(hour);
    this.sunOffset.set(preview.sunOffset.x, preview.sunOffset.y, preview.sunOffset.z);
    this.sun.intensity = preview.sunIntensity;
    this.sun.color.setHex(preview.sunColor);
    this.hemi.intensity = preview.hemiIntensity;
    this.hemi.color.setHex(preview.hemiSky);
    this.hemi.groundColor.setHex(preview.hemiGround);
    fog.color.setHex(preview.fogColor);
    this.skyUniforms?.top.value.setHex(preview.skyTop);
    this.skyUniforms?.horizon.value.setHex(preview.skyHorizon);
    this.skyUniforms?.bottom.value.setHex(preview.skyBottom);
    this.renderer.toneMappingExposure = preview.exposure;
  }

  focusSelection(): void {
    const list = this.selectionList();
    if (list.length === 0) return;
    if (list.length === 1) {
      const pos = this.entityPosition(list[0]);
      if (!pos) return;
      const r = clamp(this.entityRadius(list[0]) * 7, 16, 90);
      this.flyTo(pos, r);
      return;
    }
    // Mehrfachauswahl: Schwerpunkt aller Einträge, Abstand nach Ausdehnung.
    const center = new THREE.Vector3();
    const positions: THREE.Vector3[] = [];
    for (const sel of list) {
      const pos = this.entityPosition(sel);
      if (pos) { positions.push(pos); center.add(pos); }
    }
    if (positions.length === 0) return;
    center.divideScalar(positions.length);
    const spread = Math.max(...positions.map((p) => p.distanceTo(center)), 4);
    this.flyTo(center, clamp(spread * 2.4, 20, 200));
  }

  private flyTo(target: THREE.Vector3, radius: number): void {
    this.flyAnim = {
      t: 0,
      fromT: this.camTarget.clone(), toT: target.clone(),
      fromR: this.camRadius, toR: radius,
    };
  }

  private updateModeStatus(): void {
    if (this.sculptTool) {
      this.panels.setMode(`Werkzeug: Terraforming ${Editor.SCULPT_LABEL[this.sculptTool.mode]}`);
    } else if (this.placement) {
      this.panels.setMode(`Platzieren: ${this.placementDisplayName()}`);
    } else if (this.selection) {
      const count = this.selectionCount();
      const werkzeug = this.toolMode === 'auswahl' ? '' : `Werkzeug ${this.toolMode} · `;
      this.panels.setMode(count > 1
        ? `${werkzeug}Ausgewählt: ${count} Einträge · primär: ${this.selectionDisplayName()}`
        : `${werkzeug}Ausgewählt: ${this.selectionDisplayName()}`);
    } else {
      this.panels.setMode(this.toolMode === 'auswahl'
        ? `Bereit · ${this.map.name}`
        : `Werkzeug: ${this.toolMode} – erst etwas anklicken/auswählen`);
    }
  }

  private placementDisplayName(): string {
    if (!this.placement) return '';
    if (this.placement.kind === 'object') return this.catalog[this.placement.type]?.name ?? this.placement.type;
    return { npc: 'NPC', portal: 'Portal', spawn: 'Spawn-Punkt' }[this.placement.kind];
  }

  private selectionDisplayName(): string {
    const sel = this.selection;
    if (!sel) return '';
    if (sel.kind === 'object') {
      const o = this.map.objects.find((x) => x.id === sel.id);
      return o ? `${this.catalog[o.type]?.name ?? o.type} (${o.id})` : sel.id;
    }
    if (sel.kind === 'npc') return this.map.npcs.find((x) => x.id === sel.id)?.name ?? sel.id;
    if (sel.kind === 'portal') return this.map.portals.find((x) => x.id === sel.id)?.label ?? sel.id;
    if (sel.kind === 'path') return (this.map.paths ?? []).find((x) => x.id === sel.id)?.name ?? sel.id;
    if (sel.kind === 'river') return (this.map.rivers ?? []).find((x) => x.id === sel.id)?.name ?? sel.id;
    return 'Spawn-Punkt';
  }

  // ---------------------------------------------------------- Platzieren
  placementLabel(): string | null {
    return this.placement?.kind === 'object' ? this.placement.type : null;
  }

  startPlacement(type: string): void {
    this.stopSculptTool();
    this.placement = { kind: 'object', type, ry: this.placement?.ry ?? 0 };
    this.buildGhost();
    this.panels.refreshCatalog();
    this.showPlacementHint();
    this.updateModeStatus();
  }

  startNpcPlacement(): void {
    this.stopSculptTool();
    this.placement = { kind: 'npc', ry: 0 };
    this.buildGhost();
    this.panels.refreshCatalog();
    this.showPlacementHint();
    this.updateModeStatus();
  }

  startPortalPlacement(): void {
    this.stopSculptTool();
    this.placement = { kind: 'portal', ry: 0 };
    this.buildGhost();
    this.panels.refreshCatalog();
    this.showPlacementHint();
    this.updateModeStatus();
  }

  startSpawnPlacement(): void {
    this.stopSculptTool();
    this.placement = { kind: 'spawn', ry: this.map.spawn.yaw };
    this.buildGhost();
    this.panels.refreshCatalog();
    this.showPlacementHint();
    this.updateModeStatus();
  }

  private showPlacementHint(): void {
    if (!this.placement) { this.panels.placementHint(null); return; }
    const entry = this.placement.kind === 'object' ? this.catalog[this.placement.type] : undefined;
    const size = entry
      ? ` · Ø ${(entry.radius * 2).toFixed(1).replace('.', ',')} m, Höhe ${entry.hoehe.toFixed(1).replace('.', ',')} m`
      : '';
    this.panels.placementHint(
      `<b>${this.placementDisplayName()}</b>${size} – klicken zum Setzen · <b>Shift+Klick</b> mehrfach · <b>R</b> drehen · <b>ESC</b> abbrechen`,
    );
  }

  private buildGhost(): void {
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.disposeNode(this.ghost);
      this.ghost = null;
    }
    if (!this.placement) { this.ghostRing.visible = false; return; }
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x3ec6b8, transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.6,
    });
    let group: THREE.Group;
    if (this.placement.kind === 'object') {
      group = new THREE.Group();
      for (const part of this.templateFor(this.placement.type).parts) {
        group.add(new THREE.Mesh(part.geometry, ghostMat));
      }
    } else if (this.placement.kind === 'npc') {
      group = this.makeNpcNode({ id: '__ghost', kind: 'haendler', name: 'NPC', x: 0, z: 0, ry: 0, level: 1 });
      this.nodes.delete('npc:__ghost');
    } else if (this.placement.kind === 'portal') {
      group = this.makePortalNode({ id: '__ghost', x: 0, z: 0, ry: 0, label: 'Portal', toMap: '', toPortal: '' });
      this.nodes.delete('portal:__ghost');
      this.portalDiscs = this.portalDiscs.filter((d) => d.parent !== group);
    } else {
      const realSpawn = this.nodes.get('spawn:spawn');
      group = this.makeSpawnNode();
      if (realSpawn) this.nodes.set('spawn:spawn', realSpawn);
      else this.nodes.delete('spawn:spawn');
    }
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.material = ghostMat;
        child.castShadow = false;
        child.receiveShadow = false;
      }
      if (child instanceof THREE.Sprite) child.visible = false;
    });
    group.rotation.y = this.placement.ry;
    group.visible = false;
    this.ghost = group;
    this.scene.add(group);
    const r = (this.placement.kind === 'object'
      ? (this.catalog[this.placement.type]?.radius ?? 1.5)
      : this.placement.kind === 'portal' ? 1.6 : 1) + 0.3;
    this.ghostRing.scale.set(r, 1, r);
  }

  private cancelPlacement(): void {
    if (!this.placement && !this.ghost) return;
    this.placement = null;
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.disposeNode(this.ghost);
      this.ghost = null;
    }
    this.ghostRing.visible = false;
    this.panels?.placementHint(null);
    this.panels?.refreshCatalog();
    this.updateModeStatus();
  }

  private placeAt(point: THREE.Vector3, keepPlacing: boolean): void {
    if (!this.placement) return;
    const placement = this.placement;
    let x = round2(this.snapValue(clamp(point.x, -this.map.size / 2, this.map.size / 2)));
    let z = round2(this.snapValue(clamp(point.z, -this.map.size / 2, this.map.size / 2)));
    let ry = placement.ry;
    // Segment an gleichartiges Ende einrasten (Mauer/Zaun/… nahtlos)
    if (placement.kind === 'object') {
      const anschluss = this.segmentSnap(placement.type, point.x, point.z);
      if (anschluss) { x = anschluss.x; z = anschluss.z; ry = anschluss.ry; }
    }
    let placed: Selection | null = null;
    this.commit(() => {
      if (placement.kind === 'object') {
        const obj: MapObject = {
          id: newId(placement.type), type: placement.type,
          x, y: 0, z, ry, s: 1,
        };
        this.map.objects.push(obj);
        placed = { kind: 'object', id: obj.id };
      } else if (placement.kind === 'npc') {
        const npc: MapNpc = {
          id: newId('npc'), kind: 'haendler',
          name: `NPC ${this.map.npcs.length + 1}`,
          x, z, ry: placement.ry, level: 1, patrol: 0,
        };
        this.map.npcs.push(npc);
        placed = { kind: 'npc', id: npc.id };
      } else if (placement.kind === 'portal') {
        // Vorgabe-Ziel: aus der Welt in den Keller, sonst zurück in die Welt.
        const toMap = this.map.id === WELT_ID ? 'keller' : WELT_ID;
        const target = this.portalTargets().find((t) => t.mapId === toMap);
        const portal: MapPortal = {
          id: newId('portal'), x, z, ry: placement.ry,
          label: 'Portal', toMap, toPortal: target?.portals[0] ?? '',
        };
        this.map.portals.push(portal);
        placed = { kind: 'portal', id: portal.id };
      } else {
        this.map.spawn = { x, z, yaw: placement.ry };
        placed = { kind: 'spawn', id: 'spawn' };
      }
    });
    if (placed) {
      const sel = placed as Selection;
      this.refreshNode(sel.kind, sel.id);
      this.applySelection([sel], sel);
      this.panels.refreshDynamic();
    }
    if (!keepPlacing || placement.kind === 'spawn') this.cancelPlacement();
    this.updateModeStatus();
  }

  private snapValue(v: number): number {
    if (this.snap === 0) return v;
    return Math.round(v / this.snap) * this.snap;
  }

  /**
   * Segment-Rastung: Zielposition nahe am Ende eines gleichartigen
   * Segments (Mauer/Zaun/…) rastet exakt an dessen Ende ein, Drehung
   * wird übernommen – die Reihe wird gerade und nahtlos, ohne dass
   * Ronny Pixel schieben muss. Rückgabe null = kein Anschluss in Nähe.
   * excludeId: das gerade gezogene Objekt selbst nicht als Ziel nehmen.
   */
  private segmentSnap(type: string, x: number, z: number, excludeId?: string):
    { x: number; z: number; ry: number } | null {
    const laenge = this.catalog[type]?.verbindbar;
    if (!laenge) return null;
    const radius = Math.max(1.6, laenge * 0.32);
    let best: { x: number; z: number; ry: number; d: number } | null = null;
    for (const o of this.map.objects) {
      if (o.type !== type || o.id === excludeId) continue;
      const ax = Math.cos(o.ry), az = -Math.sin(o.ry);
      for (const seite of [1, -1]) {
        const cx = o.x + ax * laenge * o.s * seite;
        const cz = o.z + az * laenge * o.s * seite;
        const d = Math.hypot(x - cx, z - cz);
        if (d <= radius && (!best || d < best.d)) {
          best = { x: round2(cx), z: round2(cz), ry: o.ry, d };
        }
      }
    }
    return best ? { x: best.x, z: best.z, ry: best.ry } : null;
  }

  // ---------------------------------------------------------- Eigenschaften ändern
  updateObject(id: string, patch: Partial<MapObject>, coalesceKey?: string): void {
    this.commit(() => {
      const o = this.map.objects.find((x) => x.id === id);
      if (o) Object.assign(o, patch);
    }, { coalesceKey });
    this.refreshNode('object', id);
    this.panels.refreshDynamic();
  }

  updateNpc(id: string, patch: Partial<MapNpc>, coalesceKey?: string): void {
    this.commit(() => {
      const n = this.map.npcs.find((x) => x.id === id);
      if (n) Object.assign(n, patch);
    }, { coalesceKey });
    this.refreshNode('npc', id);
    this.panels.refreshDynamic();
  }

  updatePortal(id: string, patch: Partial<MapPortal>, coalesceKey?: string): void {
    this.commit(() => {
      const p = this.map.portals.find((x) => x.id === id);
      if (p) Object.assign(p, patch);
    }, { coalesceKey });
    this.refreshNode('portal', id);
    this.panels.refreshDynamic();
  }

  updateSpawn(patch: Partial<GameMap['spawn']>, coalesceKey?: string): void {
    this.commit(() => { Object.assign(this.map.spawn, patch); }, { coalesceKey });
    this.refreshNode('spawn', 'spawn');
    this.panels.refreshDynamic();
  }

  updateMapSettings(patch: Partial<Pick<GameMap, 'id' | 'name' | 'size'>>): void {
    const clean: typeof patch = { ...patch };
    if (clean.id !== undefined) {
      clean.id = clean.id.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/^-+|-+$/g, '') || this.map.id;
    }
    if (clean.size !== undefined) clean.size = clamp(Math.round(clean.size), 32, 2048);
    const sizeChanged = clean.size !== undefined && clean.size !== this.map.size;
    const hadDeltas = !!this.map.terrain.deltas;
    this.commit(() => {
      Object.assign(this.map, clean);
      // Delta-Grid hängt am Map-Ursprung (-size/2): bei neuer Größe lägen
      // die Hügel falsch, also verwerfen (Strg+Z holt sie zurück).
      if (sizeChanged) delete this.map.terrain.deltas;
    }, { terrain: sizeChanged });
    if (sizeChanged) this.rebuildAllEntities();
    if (sizeChanged && hadDeltas) {
      this.panels.toast('Map-Größe geändert: Terraforming-Hügel verworfen (Strg+Z macht es rückgängig).');
    }
    this.panels.refreshDynamic();
  }

  updateTerrain(patch: Partial<GameMap['terrain']>): void {
    this.commit(() => { Object.assign(this.map.terrain, patch); }, { terrain: true });
  }

  randomizeSeed(): void {
    this.updateTerrain({ seed: Math.floor(Math.random() * 100000) });
  }

  addFlattenZone(): void {
    const zone = { x: round2(this.camTarget.x), z: round2(this.camTarget.z), r: 30 };
    this.commit(() => {
      this.map.terrain.flatten = [...(this.map.terrain.flatten ?? []), zone];
    }, { terrain: true });
    this.panels.toast('Abflachungs-Zone in der Bildmitte angelegt (r = 30 m).');
  }

  removeFlattenZone(index: number): void {
    this.commit(() => {
      this.map.terrain.flatten = (this.map.terrain.flatten ?? []).filter((_, i) => i !== index);
    }, { terrain: true });
  }

  groundAllObjects(): void {
    this.commit(() => {
      for (const o of this.map.objects) o.y = 0;
    });
    this.rebuildAllEntities();
    this.panels.refreshDynamic();
    this.panels.toast('Alle Objekte auf Bodenhöhe gesetzt.');
  }

  groundSelection(): void {
    const ids = this.selectionList().filter((s) => s.kind === 'object').map((s) => s.id);
    if (ids.length === 0) return;
    this.commit(() => {
      for (const o of this.map.objects) if (ids.includes(o.id)) o.y = 0;
    });
    for (const id of ids) this.refreshNode('object', id);
    this.panels.refreshDynamic();
  }

  /** Entf: alle ausgewählten Einträge löschen (Spawn nie), ein Undo-Schritt. */
  deleteSelection(): void {
    const list = this.selectionList().filter((sel) => sel.kind !== 'spawn');
    if (list.length === 0) return;
    const ids = (kind: Selection['kind']): Set<string> =>
      new Set(list.filter((sel) => sel.kind === kind).map((sel) => sel.id));
    const objectIds = ids('object');
    const npcIds = ids('npc');
    const portalIds = ids('portal');
    const pathIds = ids('path');
    const riverIds = ids('river');
    this.commit(() => {
      this.map.objects = this.map.objects.filter((x) => !objectIds.has(x.id));
      this.map.npcs = this.map.npcs.filter((x) => !npcIds.has(x.id));
      this.map.portals = this.map.portals.filter((x) => !portalIds.has(x.id));
      this.map.paths = (this.map.paths ?? []).filter((x) => !pathIds.has(x.id));
      this.map.rivers = (this.map.rivers ?? []).filter((x) => !riverIds.has(x.id));
    }, { terrain: pathIds.size + riverIds.size > 0 });
    for (const sel of list) this.refreshNode(sel.kind, sel.id);
    this.applySelection([], null);
    this.panels.refreshDynamic();
    if (list.length > 1) this.panels.toast(`${list.length} Einträge gelöscht (Strg+Z holt sie zurück).`);
  }

  /** Kopien der Auswahl einsammeln (Objekte/NPCs/Portale, kein Spawn). */
  private collectClipboard(): ClipboardItem[] {
    const items: ClipboardItem[] = [];
    for (const sel of this.selectionList()) {
      if (sel.kind === 'object') {
        const o = this.map.objects.find((x) => x.id === sel.id);
        if (o) items.push({ kind: 'object', data: structuredClone(o) });
      } else if (sel.kind === 'npc') {
        const n = this.map.npcs.find((x) => x.id === sel.id);
        if (n) items.push({ kind: 'npc', data: structuredClone(n) });
      } else if (sel.kind === 'portal') {
        const portal = this.map.portals.find((x) => x.id === sel.id);
        if (portal) items.push({ kind: 'portal', data: structuredClone(portal) });
      }
    }
    return items;
  }

  /**
   * Zwischenablage einfügen: neue IDs, gleicher Versatz für alle (relative
   * Anordnung bleibt), Eingefügtes wird ausgewählt, ein Undo-Schritt.
   */
  private insertClipboard(items: ClipboardItem[], offset: number): Selection[] {
    if (items.length === 0) return [];
    const half = this.map.size / 2;
    const inserted: Selection[] = [];
    let primary: Selection | null = null;
    const oldPrimaryKey = this.selection ? Editor.selKey(this.selection) : '';
    this.commit(() => {
      for (const item of items) {
        const x = round2(clamp(item.data.x + offset, -half, half));
        const z = round2(clamp(item.data.z + offset, -half, half));
        let sel: Selection;
        if (item.kind === 'object') {
          const dup: MapObject = { ...structuredClone(item.data), id: newId(item.data.type), x, z };
          this.map.objects.push(dup);
          sel = { kind: 'object', id: dup.id };
        } else if (item.kind === 'npc') {
          const dup: MapNpc = { ...structuredClone(item.data), id: newId('npc'), x, z };
          this.map.npcs.push(dup);
          sel = { kind: 'npc', id: dup.id };
        } else {
          const dup: MapPortal = { ...structuredClone(item.data), id: newId('portal'), x, z };
          this.map.portals.push(dup);
          sel = { kind: 'portal', id: dup.id };
        }
        inserted.push(sel);
        if (`${item.kind}:${item.data.id}` === oldPrimaryKey) primary = sel;
      }
    });
    for (const sel of inserted) this.refreshNode(sel.kind, sel.id);
    this.applySelection(inserted, primary ?? inserted[inserted.length - 1]);
    this.panels.refreshDynamic();
    return inserted;
  }

  /** Strg+D: Auswahl duplizieren (auch mehrere), Versatz +3 m. */
  duplicateSelection(): void {
    const items = this.collectClipboard();
    if (items.length === 0) return;
    this.insertClipboard(items, 3);
    if (items.length > 1) this.panels.toast(`${items.length} Einträge dupliziert.`);
  }

  /**
   * Strg+C: Auswahl in die Zwischenablage (intern + localStorage, damit sie
   * auch nach Map-Wechsel und Neuladen noch da ist). Rückgabe: Anzahl.
   */
  copySelection(): number {
    const items = this.collectClipboard();
    if (items.length === 0) {
      this.panels.toast('Nichts kopiert – erst etwas auswählen (Spawn geht nicht).');
      return 0;
    }
    this.clipboard = items;
    this.pasteStreak = 0;
    try {
      localStorage.setItem(CLIPBOARD_KEY, JSON.stringify({ version: 1, items }));
    } catch (err) {
      console.warn('[Editor] Zwischenablage nicht im localStorage sicherbar:', err);
    }
    this.panels.toast(items.length === 1
      ? '1 Eintrag kopiert (Strg+V fügt ein, auch auf anderer Map).'
      : `${items.length} Einträge kopiert (Strg+V fügt ein, auch auf anderer Map).`);
    return items.length;
  }

  private readClipboard(): ClipboardItem[] {
    if (this.clipboard.length > 0) return this.clipboard;
    try {
      const raw = localStorage.getItem(CLIPBOARD_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as { items?: unknown };
      if (!Array.isArray(parsed.items)) return [];
      const items: ClipboardItem[] = [];
      for (const rawItem of parsed.items) {
        const item = rawItem as { kind?: unknown; data?: Record<string, unknown> };
        const data = item.data;
        if (!data || typeof data.id !== 'string'
          || typeof data.x !== 'number' || typeof data.z !== 'number') continue;
        if (item.kind === 'object' && typeof data.type === 'string') {
          items.push({ kind: 'object', data: data as unknown as MapObject });
        } else if (item.kind === 'npc' && typeof data.name === 'string') {
          items.push({ kind: 'npc', data: data as unknown as MapNpc });
        } else if (item.kind === 'portal') {
          items.push({ kind: 'portal', data: data as unknown as MapPortal });
        }
      }
      this.clipboard = items;
      return items;
    } catch (err) {
      console.warn('[Editor] Zwischenablage nicht lesbar:', err);
      return [];
    }
  }

  /**
   * Strg+V: Zwischenablage einfügen. Jedes weitere Einfügen derselben
   * Ablage versetzt um weitere +3 m, damit nichts exakt übereinander liegt.
   * Rückgabe: eingefügte Anzahl.
   */
  pasteClipboard(): number {
    const items = this.readClipboard();
    if (items.length === 0) {
      this.panels.toast('Zwischenablage ist leer – erst mit Strg+C kopieren.');
      return 0;
    }
    this.pasteStreak += 1;
    const inserted = this.insertClipboard(items, 3 * this.pasteStreak);
    this.panels.toast(inserted.length === 1
      ? '1 Eintrag eingefügt.'
      : `${inserted.length} Einträge eingefügt.`);
    return inserted.length;
  }

  /**
   * R: alle Ausgewählten drehen – jeder um seinen eigenen Mittelpunkt
   * (nicht um den Gruppen-Mittelpunkt). Winkel-Snap: 15°, Shift+R: 45°.
   */
  private rotateSelection(degrees: number): void {
    const rad = (degrees * Math.PI) / 180;
    if (this.placement) {
      this.placement.ry += rad;
      if (this.ghost) this.ghost.rotation.y = this.placement.ry;
      return;
    }
    const list = this.selectionList();
    if (list.length === 0) return;
    const objectIds = new Set(list.filter((s) => s.kind === 'object').map((s) => s.id));
    const npcIds = new Set(list.filter((s) => s.kind === 'npc').map((s) => s.id));
    const portalIds = new Set(list.filter((s) => s.kind === 'portal').map((s) => s.id));
    const rotateSpawn = list.some((s) => s.kind === 'spawn');
    this.commit(() => {
      for (const o of this.map.objects) if (objectIds.has(o.id)) o.ry += rad;
      for (const n of this.map.npcs) if (npcIds.has(n.id)) n.ry += rad;
      for (const p of this.map.portals) if (portalIds.has(p.id)) p.ry += rad;
      if (rotateSpawn) this.map.spawn.yaw += rad;
    }, { coalesceKey: `rotate:${list.map((s) => Editor.selKey(s)).join(',')}` });
    for (const sel of list) this.refreshNode(sel.kind, sel.id);
    this.panels.refreshDynamic();
  }

  /** Pfeiltasten: alle Ausgewählten gemeinsam verschieben. */
  private nudgeSelection(dx: number, dz: number): void {
    const list = this.selectionList();
    if (list.length === 0) return;
    const half = this.map.size / 2;
    const objectIds = new Set(list.filter((s) => s.kind === 'object').map((s) => s.id));
    const npcIds = new Set(list.filter((s) => s.kind === 'npc').map((s) => s.id));
    const portalIds = new Set(list.filter((s) => s.kind === 'portal').map((s) => s.id));
    const moveSpawn = list.some((s) => s.kind === 'spawn');
    const move = (e: { x: number; z: number }): void => {
      e.x = clamp(round2(e.x + dx), -half, half);
      e.z = clamp(round2(e.z + dz), -half, half);
    };
    this.commit(() => {
      for (const o of this.map.objects) if (objectIds.has(o.id)) move(o);
      for (const n of this.map.npcs) if (npcIds.has(n.id)) move(n);
      for (const p of this.map.portals) if (portalIds.has(p.id)) move(p);
      if (moveSpawn) move(this.map.spawn);
    }, { coalesceKey: `nudge:${list.map((s) => Editor.selKey(s)).join(',')}` });
    for (const sel of list) this.refreshNode(sel.kind, sel.id);
    this.panels.refreshDynamic();
  }

  // ---------------------------------------------------------- Map-Verwaltung
  loadBuiltin(id: string): void {
    const region = GEBIETE.find((g) => g.id === id);
    // Region in der einen Welt: hinfliegen statt Map wechseln
    if (region && region.art !== 'Dungeon' && region.x !== undefined) {
      if (this.map.id !== WELT_ID) {
        if (this.mapDirty) this.autosave();
        this.mapQuelle = this.cloudStand.has(WELT_ID) && !this.cloudStand.get(WELT_ID)?.verworfen
          ? `Live-Map aus der Cloud (Version ${this.cloudStand.get(WELT_ID)!.version})`
          : 'Live-Map aus dem Spiel (Repo)';
        this.loadMap(this.builtinOrStarter(WELT_ID), { frameCamera: false, silent: true, autosave: false });
        this.entwurfAnbieten(WELT_ID);
      }
      const target = new THREE.Vector3(region.x, 0, region.z ?? 0);
      target.y = this.terrainModel.heightAt(target.x, target.z);
      this.flyTo(target, 150);
      this.panels.toast(`${region.label} – Region in der einen Welt (kein Map-Wechsel).`);
      this.panels.refreshGebiete();
      return;
    }
    if (this.mapDirty) this.autosave();
    this.mapQuelle = this.cloudStand.has(id) && !this.cloudStand.get(id)?.verworfen
      ? `Live-Map aus der Cloud (Version ${this.cloudStand.get(id)!.version})`
      : 'Live-Map aus dem Spiel (Repo)';
    this.loadMap(this.builtinOrStarter(id), { frameCamera: true, autosave: false });
    if (!this.builtinAvailable[id]) {
      this.panels.toast(`Platzhalter geladen – src/maps/${id}.json fehlt noch.`);
    }
    this.entwurfAnbieten(id);
  }

  loadMapById(id: string): boolean {
    if (!MAP_IDS.includes(id) && !GEBIETE.some((g) => g.id === id) && !this.draftFor(id)) return false;
    this.loadBuiltin(id);
    return true;
  }

  mapIds(): string[] {
    return [...MAP_IDS];
  }

  /** Regionen der einen Welt + Keller für die Liste links oben. */
  gebiete(): GebietInfo[] {
    return GEBIETE.map((gebiet) => {
      const isRegion = gebiet.art !== 'Dungeon';
      const mapId = isRegion ? WELT_ID : gebiet.id;
      const active = this.map.id === mapId;
      const draft = active ? null : this.draftFor(mapId);
      const original = this.builtinMaps[mapId];
      const hasDraft = !!draft && JSON.stringify(draft) !== JSON.stringify(this.builtinOrStarter(mapId));
      const objectCount = active
        ? this.map.objects.length
        : hasDraft && draft
          ? draft.objects.length
          : original
            ? original.objects.length
            : null;
      return {
        id: gebiet.id,
        label: gebiet.label,
        art: isRegion ? `${gebiet.art} · eine Welt` : gebiet.art,
        beschreibung: gebiet.beschreibung,
        active,
        available: !!this.builtinAvailable[mapId],
        hasDraft,
        objectCount,
      };
    });
  }

  newMap(): void {
    const map: GameMap = {
      version: 1,
      id: `map-${Date.now().toString(36)}`,
      name: 'Neue Map',
      size: 256,
      spawn: { x: 0, z: 30, yaw: Math.PI },
      terrain: {
        seed: Math.floor(Math.random() * 100000), heightScale: 6, texture: 'grass',
        flatten: [{ x: 0, z: 0, r: 36 }],
      },
      objects: [], npcs: [], portals: [], regions: [], paths: [], rivers: [],
      flora: { seed: 42, density: 1 },
    };
    this.mapQuelle = 'Neue Map (noch nicht veröffentlicht)';
    this.loadMap(map, { frameCamera: true, silent: true, baseline: null });
    this.panels.toast('Neue Map angelegt – Name und ID rechts in den Map-Einstellungen ändern.');
  }

  openFile(file: File): void {
    void file.text().then((text) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        this.panels.toast('Datei ist kein gültiges JSON.');
        return;
      }
      const result = validateMap(parsed);
      if (!result.ok) {
        this.panels.toast(`Map ungültig: ${result.errors.slice(0, 3).join(' · ')}`);
        console.warn('[Editor] Geöffnete Map ungültig:', result.errors);
        return;
      }
      this.mapQuelle = `Datei ${file.name}`;
      this.loadMap(result.map, { frameCamera: true, baseline: null });
    }).catch(() => this.panels.toast('Datei konnte nicht gelesen werden.'));
  }

  saveJson(): string {
    return JSON.stringify(this.map, null, 2);
  }

  saveDownload(): void {
    const blob = new Blob([this.saveJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.map.id}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    this.panels.toast(`${this.map.id}.json heruntergeladen.`);
  }

  testInGame(): void {
    this.autosave();
    try {
      localStorage.setItem(TESTMAP_KEY, this.saveJson());
    } catch (err) {
      console.warn('[Editor] Test-Map konnte nicht abgelegt werden:', err);
      this.panels.toast('Test-Map konnte nicht gespeichert werden (localStorage voll?).');
      return;
    }
    window.open('index.html?testmap=1', '_blank');
    this.panels.toast('Entwurf als Test-Map abgelegt, Spiel wird geöffnet.');
  }

  discardDraft(): void {
    void this.entwurfVerwerfen(this.map.id, false);
    const base = this.builtinMaps[this.map.id] || starterMaps()[this.map.id]
      ? this.builtinOrStarter(this.map.id)
      : this.builtinOrStarter(WELT_ID);
    this.mapQuelle = 'Live-Map aus dem Spiel (Repo)';
    this.loadMap(base, { frameCamera: true, silent: true, autosave: false });
    this.panels.toast('Entwurf verworfen, Live-Map geladen.');
  }

  portalTargets(): PortalTargetInfo[] {
    const targets: PortalTargetInfo[] = [];
    const seen = new Set<string>();
    const push = (map: GameMap, label: string): void => {
      if (seen.has(map.id)) return;
      seen.add(map.id);
      targets.push({ mapId: map.id, label, portals: map.portals.map((p) => p.id) });
    };
    push(this.map, `${this.map.name} (aktuelle Map)`);
    for (const id of MAP_IDS) {
      const draft = this.draftFor(id);
      const map = draft ?? this.builtinOrStarter(id);
      push(map, id === WELT_ID ? 'Eine Welt (Grauwacht/Eichenwald/Salzbucht)' : map.name);
    }
    return targets;
  }

  // ---------------------------------------------------------- Prüfung & Statistik
  /** Ausführlicher Prüf-Bericht (schwebend, doppelte IDs, Portale, …). */
  validationReport(): ValidationIssue[] {
    return buildValidationReport(
      this.map,
      this.catalog,
      this.portalTargets(),
      this.materials.setNames(),
    );
  }

  validation(): { errors: string[]; warnings: string[] } {
    const report = this.validationReport();
    return {
      errors: report.filter((i) => i.severity === 'error').map((i) => i.message),
      warnings: report.filter((i) => i.severity === 'warning').map((i) => i.message),
    };
  }

  stats(): EditorStats {
    const cell = 32;
    const perCell = new Map<string, number>();
    let total = 0;
    for (const o of this.map.objects) {
      const parts = this.templateFor(o.type).parts.length;
      total += parts;
      const key = `${Math.floor(o.x / cell)},${Math.floor(o.z / cell)}`;
      perCell.set(key, (perCell.get(key) ?? 0) + parts);
    }
    const cellValues = [...perCell.values()];
    return {
      objects: this.map.objects.length,
      npcs: this.map.npcs.length,
      portals: this.map.portals.length,
      drawCallsTotal: total,
      drawCallsMaxCell: cellValues.length ? Math.max(...cellValues) : 0,
      drawCallsAvgCell: cellValues.length ? total / cellValues.length : 0,
      cells: cellValues.length,
    };
  }

  // ---------------------------------------------------------- Eingaben
  private pointerMode: 'none' | 'rotate' | 'pan' | 'drag-entity' | 'tool-drag' | 'maybe-place' | 'maybe-deselect' | 'sculpt' = 'none';
  private pointerStart = { x: 0, y: 0 };
  private pointerLast = { x: 0, y: 0 };
  private pointerMoved = false;
  private dragSelection: Selection | null = null;
  private dragOffset = new THREE.Vector3();
  /** Startpositionen aller Mitgezogenen (Mehrfachauswahl behält ihre Abstände). */
  private dragStartPositions = new Map<string, { sel: Selection; x: number; z: number }>();
  private dragPrimaryStart = { x: 0, z: 0 };
  /** Start-Drehung/-Skalierung je Eintrag fürs Drehen/Skalieren-Ziehen. */
  private toolDragStart = new Map<string, { sel: Selection; ry: number; s: number }>();
  private dragBeforeSnapshot = '';
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchDistance = 0;
  private raycaster = new THREE.Raycaster();

  private bindInput(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    canvas.addEventListener('pointercancel', (e) => this.onPointerUp(e));
    canvas.addEventListener('pointerleave', () => { this.lastPointerNdc = null; this.mouseGround = null; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.flyAnim = null;
      this.camRadius = clamp(this.camRadius * Math.exp(e.deltaY * 0.0011), 4, Math.max(160, this.map.size * 1.4));
    }, { passive: false });
    canvas.addEventListener('dblclick', (e) => {
      if (this.lineTool) { this.finishLineTool(); return; }
      const hit = this.pickEntity(e);
      if (hit) { this.select(hit, true); return; }
      const ground = this.groundPoint(e);
      if (ground) this.flyTo(ground, clamp(this.camRadius * 0.65, 14, 160));
    });
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private ndcFromEvent(e: PointerEvent | MouseEvent): THREE.Vector2 {
    return new THREE.Vector2(
      (e.clientX / window.innerWidth) * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1,
    );
  }

  /** Bodenpunkt unter der Maus (Terrain-Höhe iterativ angenähert). */
  private groundPoint(e: PointerEvent | MouseEvent): THREE.Vector3 | null {
    return this.groundPointFromNdc(this.ndcFromEvent(e));
  }

  private groundPointFromNdc(ndc: THREE.Vector2): THREE.Vector3 | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const ray = this.raycaster.ray;
    if (Math.abs(ray.direction.y) < 0.0001) return null;
    let height = 0;
    let point: THREE.Vector3 | null = null;
    for (let i = 0; i < 3; i++) {
      const t = (height - ray.origin.y) / ray.direction.y;
      if (t < 0) return null;
      point = ray.origin.clone().addScaledVector(ray.direction, t);
      height = this.terrainModel.heightAt(point.x, point.z);
    }
    if (point) point.y = height;
    return point;
  }

  private pickEntity(e: PointerEvent | MouseEvent): Selection | null {
    this.raycaster.setFromCamera(this.ndcFromEvent(e), this.camera);
    const hits = this.raycaster.intersectObjects([this.entityGroup, this.lineGroup], true);
    for (const hit of hits) {
      if (!(hit.object instanceof THREE.Mesh)) continue;
      const kind = hit.object.userData.kind as Selection['kind'] | undefined;
      const id = hit.object.userData.id as string | undefined;
      if (kind && id) return { kind, id };
    }
    return null;
  }

  private onPointerDown(e: PointerEvent): void {
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.flyAnim = null;
    if (this.activePointers.size === 2) {
      const [a, b] = [...this.activePointers.values()];
      this.pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
      this.finalizeDrag();
      this.finalizeSculptStroke();
      this.pointerMode = 'none';
      return;
    }
    this.pointerStart = { x: e.clientX, y: e.clientY };
    this.pointerLast = { x: e.clientX, y: e.clientY };
    this.pointerMoved = false;
    if (e.button === 1 || e.button === 2) {
      this.pointerMode = 'pan';
      return;
    }
    if (e.button !== 0) return;
    if (this.sculptTool) {
      const ground = this.groundPoint(e);
      if (ground) {
        this.pointerMode = 'sculpt';
        this.beginSculptStroke(ground, e.shiftKey);
      }
      return;
    }
    if (this.lineTool || this.groundPaintTool) {
      this.pointerMode = 'maybe-place';
      return;
    }
    if (this.placement) {
      this.pointerMode = 'maybe-place';
      return;
    }
    const hit = this.pickEntity(e);
    if (this.toolMode !== 'auswahl') {
      // Werkzeugleiste (v1.1.6): Klick wählt aus, Ziehen wirkt auf die
      // Auswahl – auch wenn der Zug im Leeren beginnt (Verschieben).
      if ((e.ctrlKey || e.metaKey || e.shiftKey) && hit && hit.kind !== 'spawn') {
        this.selectToggle(hit);
        this.pointerMode = 'none';
        return;
      }
      if (hit && !this.isSelected(hit)) this.select(hit);
      else if (hit && this.selectionCount() > 1) {
        this.applySelection(this.selectionList(), hit);
        this.panels.refreshProps();
      }
      if (this.selectionCount() === 0) {
        this.pointerMode = 'maybe-deselect';
        return;
      }
      const primary = hit ?? this.selection;
      if (!primary) { this.pointerMode = 'maybe-deselect'; return; }
      this.pointerMode = 'tool-drag';
      this.dragSelection = primary;
      this.dragBeforeSnapshot = JSON.stringify(this.map);
      const ground = this.groundPoint(e);
      const pos = this.entityPosition(primary);
      this.dragOffset = ground && pos ? pos.clone().sub(ground) : new THREE.Vector3();
      this.dragPrimaryStart = pos ? { x: pos.x, z: pos.z } : { x: 0, z: 0 };
      this.dragStartPositions.clear();
      this.toolDragStart.clear();
      for (const sel of this.selectionList()) {
        const p = this.entityPosition(sel);
        if (p) this.dragStartPositions.set(Editor.selKey(sel), { sel, x: p.x, z: p.z });
        let ry = 0, s = 1;
        if (sel.kind === 'object') {
          const o = this.map.objects.find((x) => x.id === sel.id);
          if (o) { ry = o.ry; s = o.s; }
        } else if (sel.kind === 'npc') ry = this.map.npcs.find((x) => x.id === sel.id)?.ry ?? 0;
        else if (sel.kind === 'portal') ry = this.map.portals.find((x) => x.id === sel.id)?.ry ?? 0;
        else if (sel.kind === 'spawn') ry = this.map.spawn.yaw;
        this.toolDragStart.set(Editor.selKey(sel), { sel, ry, s });
      }
      return;
    }
    if (hit) {
      // Strg-/Shift+Klick: zur Mehrfachauswahl hinzufügen/herausnehmen, kein Ziehen.
      if ((e.ctrlKey || e.metaKey || e.shiftKey) && hit.kind !== 'spawn') {
        this.selectToggle(hit);
        this.pointerMode = 'none';
        return;
      }
      // Klick auf ein Mitglied der Mehrfachauswahl: Menge bleibt, es wird primär.
      if (this.isSelected(hit) && this.selectionCount() > 1) {
        this.applySelection(this.selectionList(), hit);
        this.panels.refreshList();
        this.panels.refreshActors();
        this.panels.refreshProps();
      } else {
        this.select(hit);
      }
      this.pointerMode = 'drag-entity';
      this.dragSelection = hit;
      this.dragBeforeSnapshot = JSON.stringify(this.map);
      const ground = this.groundPoint(e);
      const pos = this.entityPosition(hit);
      this.dragOffset = ground && pos ? pos.clone().sub(ground) : new THREE.Vector3();
      this.dragPrimaryStart = pos ? { x: pos.x, z: pos.z } : { x: 0, z: 0 };
      this.dragStartPositions.clear();
      for (const sel of this.selectionList()) {
        const p = this.entityPosition(sel);
        if (p) this.dragStartPositions.set(Editor.selKey(sel), { sel, x: p.x, z: p.z });
      }
    } else {
      this.pointerMode = 'maybe-deselect';
    }
  }

  private onPointerMove(e: PointerEvent): void {
    this.lastPointerNdc = this.ndcFromEvent(e);
    this.mouseGround = this.groundPoint(e);
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (this.activePointers.size === 2) {
      const [a, b] = [...this.activePointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinchDistance > 0 && dist > 0) {
        this.camRadius = clamp(this.camRadius * (this.pinchDistance / dist), 4, Math.max(160, this.map.size * 1.4));
      }
      this.pinchDistance = dist;
      return;
    }
    if (this.pointerMode === 'none') return;
    const dx = e.clientX - this.pointerLast.x;
    const dy = e.clientY - this.pointerLast.y;
    this.pointerLast = { x: e.clientX, y: e.clientY };
    if (Math.hypot(e.clientX - this.pointerStart.x, e.clientY - this.pointerStart.y) > 4) {
      this.pointerMoved = true;
      if (this.pointerMode === 'maybe-place' || this.pointerMode === 'maybe-deselect') {
        this.pointerMode = 'rotate';
      }
    }
    if (this.pointerMode === 'rotate') {
      this.camTheta -= dx * 0.0055 * this.einstellungen.mausTempo;
      this.camPhi = clamp(this.camPhi - dy * 0.0055 * this.einstellungen.mausTempo, 0.1, 1.5);
    } else if (this.pointerMode === 'pan') {
      const scale = (this.camRadius / 620) * this.einstellungen.mausTempo;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
      // „Welt greifen“: Ziehen bewegt den Boden mit dem Zeiger.
      this.camTarget.addScaledVector(right, -dx * scale);
      this.camTarget.addScaledVector(forward, -dy * scale);
      this.clampTarget();
    } else if (this.pointerMode === 'tool-drag' && this.pointerMoved) {
      this.toolDragTo(e);
    } else if (this.pointerMode === 'drag-entity' && this.pointerMoved && this.dragSelection) {
      const ground = this.groundPoint(e);
      if (ground) this.dragEntityTo(ground.clone().add(this.dragOffset));
    } else if (this.pointerMode === 'sculpt' && this.sculptStroke && this.sculptTool) {
      const ground = this.groundPoint(e);
      if (ground) {
        // Stempel entlang der Strecke setzen (Abstand ~ Radius/4),
        // damit schnelles Ziehen keine Lücken reißt.
        const half = this.map.size / 2;
        const tx = clamp(ground.x, -half, half), tz = clamp(ground.z, -half, half);
        const spacing = Math.max(1.5, this.sculptTool.radius * 0.22);
        const fromX = this.sculptStroke.lastX, fromZ = this.sculptStroke.lastZ;
        const dist = Math.hypot(tx - fromX, tz - fromZ);
        const steps = Math.floor(dist / spacing);
        for (let i = 1; i <= steps; i++) {
          const t = (i * spacing) / dist;
          this.sculptStamp(fromX + (tx - fromX) * t, fromZ + (tz - fromZ) * t, e.shiftKey);
        }
      }
    }
  }

  /**
   * Ziehen: Snap wirkt auf das primäre Ziel, alle anderen Ausgewählten
   * wandern mit demselben Delta mit (Abstände/Offsets bleiben erhalten).
   */
  private dragEntityTo(target: THREE.Vector3): void {
    const sel = this.dragSelection;
    if (!sel) return;
    const half = this.map.size / 2;
    let primaryX = round2(clamp(this.snapValue(target.x), -half, half));
    let primaryZ = round2(clamp(this.snapValue(target.z), -half, half));
    // Segment-Rastung beim Ziehen (nur Einzelobjekt): ans Ende eines
    // gleichartigen Segments einrasten, Drehung angleichen.
    if (sel.kind === 'object' && this.dragStartPositions.size <= 1) {
      const o = this.map.objects.find((v) => v.id === sel.id);
      if (o) {
        const anschluss = this.segmentSnap(o.type, target.x, target.z, o.id);
        if (anschluss) {
          primaryX = anschluss.x; primaryZ = anschluss.z;
          o.ry = anschluss.ry;
          const node = this.nodes.get(Editor.selKey(sel));
          if (node) node.rotation.y = anschluss.ry;
        }
      }
    }
    const dx = primaryX - this.dragPrimaryStart.x;
    const dz = primaryZ - this.dragPrimaryStart.z;
    const starts = this.dragStartPositions.size > 0
      ? [...this.dragStartPositions.values()]
      : [{ sel, x: this.dragPrimaryStart.x, z: this.dragPrimaryStart.z }];
    for (const start of starts) {
      const x = round2(clamp(start.x + dx, -half, half));
      const z = round2(clamp(start.z + dz, -half, half));
      const entry = start.sel;
      let yOffset = 0;
      if (entry.kind === 'object') {
        const o = this.map.objects.find((v) => v.id === entry.id);
        if (o) { o.x = x; o.z = z; yOffset = o.y; } // y-Offset bleibt erhalten
      } else if (entry.kind === 'npc') {
        const n = this.map.npcs.find((v) => v.id === entry.id);
        if (n) { n.x = x; n.z = z; }
      } else if (entry.kind === 'portal') {
        const portal = this.map.portals.find((v) => v.id === entry.id);
        if (portal) { portal.x = x; portal.z = z; }
      } else {
        this.map.spawn.x = x;
        this.map.spawn.z = z;
      }
      const node = this.nodes.get(Editor.selKey(entry));
      if (node) node.position.set(x, round2(this.terrainModel.heightAt(x, z)) + yOffset, z);
    }
    this.updateSelectionVisuals();
    this.panels.syncPropInputs({ x: primaryX, z: primaryZ });
  }

  /** Ziehen mit Werkzeug Drehen/Skalieren/Verschieben (v1.1.6). */
  private toolDragTo(e: PointerEvent): void {
    if (this.toolMode === 'verschieben') {
      const ground = this.groundPoint(e);
      if (ground) this.dragEntityTo(ground.clone().add(this.dragOffset));
      return;
    }
    const totalDx = e.clientX - this.pointerStart.x;
    const totalDy = e.clientY - this.pointerStart.y;
    if (this.toolMode === 'drehen') {
      let winkel = totalDx * 0.01;
      if (this.snap > 0 && !e.shiftKey) {
        const schritt = Math.PI / 12; // 15°
        winkel = Math.round(winkel / schritt) * schritt;
      }
      for (const start of this.toolDragStart.values()) {
        const ry = start.ry + winkel;
        const sel = start.sel;
        if (sel.kind === 'object') {
          const o = this.map.objects.find((x) => x.id === sel.id);
          if (o) o.ry = ry;
        } else if (sel.kind === 'npc') {
          const n = this.map.npcs.find((x) => x.id === sel.id);
          if (n) n.ry = ry;
        } else if (sel.kind === 'portal') {
          const portal = this.map.portals.find((x) => x.id === sel.id);
          if (portal) portal.ry = ry;
        } else if (sel.kind === 'spawn') this.map.spawn.yaw = ry;
        const node = this.nodes.get(Editor.selKey(sel));
        if (node) node.rotation.y = ry;
      }
      const primary = this.selection ? this.toolDragStart.get(Editor.selKey(this.selection)) : null;
      if (primary) {
        const grad = ((primary.ry + winkel) * 180) / Math.PI;
        this.panels.syncPropInputs({ ryDeg: ((grad % 360) + 360) % 360 });
      }
    } else if (this.toolMode === 'skalieren') {
      let faktor = Math.exp(-totalDy * 0.005);
      for (const start of this.toolDragStart.values()) {
        if (start.sel.kind !== 'object') continue;
        let s = clamp(start.s * faktor, 0.1, 3);
        if (this.snap > 0 && !e.shiftKey) s = clamp(Math.round(s / 0.05) * 0.05, 0.1, 3);
        const o = this.map.objects.find((x) => x.id === start.sel.id);
        if (o) o.s = round2(s);
        const node = this.nodes.get(Editor.selKey(start.sel));
        if (node) node.scale.setScalar(round2(s));
      }
      const primary = this.selection?.kind === 'object'
        ? this.map.objects.find((x) => x.id === this.selection?.id) : null;
      if (primary) this.panels.syncPropInputs({ s: primary.s });
    }
    this.updateSelectionVisuals();
  }

  private finalizeDrag(): void {
    if ((this.pointerMode === 'drag-entity' || this.pointerMode === 'tool-drag') && this.pointerMoved
      && this.dragBeforeSnapshot && this.dragBeforeSnapshot !== JSON.stringify(this.map)) {
      this.undoStack.push(this.dragBeforeSnapshot);
      if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
      this.redoStack = [];
      this.autosave();
      // Welt-UVs der Segmente an neuer Position neu berechnen
      for (const start of this.dragStartPositions.values()) {
        if (start.sel.kind === 'object') this.refreshNode('object', start.sel.id);
      }
      if (this.dragSelection?.kind === 'object' && this.dragStartPositions.size === 0) {
        this.refreshNode('object', this.dragSelection.id);
      }
      this.panels.refreshDynamic();
      this.updateSelectionVisuals();
    }
    this.dragSelection = null;
    this.dragBeforeSnapshot = '';
    this.dragStartPositions.clear();
    this.toolDragStart.clear();
  }

  private onPointerUp(e: PointerEvent): void {
    this.activePointers.delete(e.pointerId);
    if (e.button !== 0 && this.pointerMode !== 'pan') return;
    if (this.pointerMode === 'maybe-place' && !this.pointerMoved && e.button === 0) {
      const ground = this.groundPoint(e);
      if (ground && this.groundPaintTool) {
        this.paintGroundAt(ground);
      } else if (ground && this.lineTool) {
        const half = this.map.size / 2;
        const pt: MapLinePoint = {
          x: round2(clamp(this.snapValue(ground.x), -half, half)),
          z: round2(clamp(this.snapValue(ground.z), -half, half)),
        };
        if (this.lineTool.kind === 'river') {
          pt.y = round2(this.terrainModel.terrain.baseHeightAt(pt.x, pt.z) - 0.9);
        }
        this.lineTool.points.push(pt);
        this.rebuildLines();
        this.panels.setMode(`${this.lineTool.kind === 'path' ? 'Weg' : 'Fluss'}: ${this.lineTool.points.length} Punkte – Enter = fertig`);
      } else if (ground) this.placeAt(ground, e.shiftKey);
    } else if (this.pointerMode === 'maybe-deselect' && !this.pointerMoved && e.button === 0
      && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      // Strg-/Shift+Klick ins Leere lässt die Mehrfachauswahl stehen.
      this.select(null);
    } else if (this.pointerMode === 'drag-entity' || this.pointerMode === 'tool-drag') {
      this.finalizeDrag();
    } else if (this.pointerMode === 'sculpt') {
      this.finalizeSculptStroke();
    }
    this.pointerMode = 'none';
    this.pointerMoved = false;
  }

  private clampTarget(): void {
    const half = this.map.size / 2 + 30;
    this.camTarget.x = clamp(this.camTarget.x, -half, half);
    this.camTarget.z = clamp(this.camTarget.z, -half, half);
    this.camTarget.y = clamp(this.camTarget.y, -10, 120);
  }

  private onKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const typing = !!target?.closest('input, textarea, select, [contenteditable="true"]');
    if (typing) {
      if (e.key === 'Escape') (target as HTMLElement).blur();
      return;
    }
    const key = e.key.toLowerCase();
    if (key === 'shift') { this.keys.add('shift'); return; }
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); this.undo(); }
      else if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); this.redo(); }
      else if (key === 'd') { e.preventDefault(); this.duplicateSelection(); }
      else if (key === 'a') { e.preventDefault(); this.selectAll(); }
      else if (key === 'c') { e.preventDefault(); this.copySelection(); }
      else if (key === 'v') { e.preventDefault(); this.pasteClipboard(); }
      else if (key === 's') { e.preventDefault(); this.saveDownload(); }
      else if (key === 'o') {
        e.preventDefault();
        document.getElementById('file-input')?.click();
      }
      return;
    }
    if (['w', 'a', 's', 'd', 'q', 'e'].includes(key)) {
      this.keys.add(key);
      this.flyAnim = null;
      return;
    }
    switch (e.key) {
      case '1': this.setToolMode('auswahl'); break;
      case '2': this.setToolMode('verschieben'); break;
      case '3': this.setToolMode('drehen'); break;
      case '4': this.setToolMode('skalieren'); break;
      case 'h':
      case 'H': this.groundSelection(); break;
      case 'Escape': {
        const help = document.getElementById('help-overlay');
        if (help && !help.hidden) { help.hidden = true; break; }
        if (this.lineTool) this.cancelLineTool();
        else if (this.sculptTool) this.stopSculptTool();
        else if (this.groundPaintTool) { this.groundPaintTool = null; this.panels.placementHint(null); this.updateModeStatus(); }
        else if (this.placement) this.cancelPlacement();
        else this.select(null);
        break;
      }
      case 'Enter': {
        if (this.lineTool) this.finishLineTool();
        break;
      }
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        this.deleteSelection();
        break;
      case 'r':
      case 'R':
        this.rotateSelection(e.shiftKey ? 45 : 15);
        break;
      case 'f':
      case 'F':
        this.focusSelection();
        break;
      case 'g':
      case 'G': {
        const index = SNAP_STEPS.indexOf(this.snap);
        this.setSnap(SNAP_STEPS[(index + 1) % SNAP_STEPS.length]);
        break;
      }
      case '?': {
        const help = document.getElementById('help-overlay');
        if (help) help.hidden = !help.hidden;
        break;
      }
      case 'm':
      case 'M':
        this.panels.toggleMinimap();
        break;
      case 'ArrowUp': e.preventDefault(); this.nudgeSelection(0, e.shiftKey ? -1 : -0.25); break;
      case 'ArrowDown': e.preventDefault(); this.nudgeSelection(0, e.shiftKey ? 1 : 0.25); break;
      case 'ArrowLeft': e.preventDefault(); this.nudgeSelection(e.shiftKey ? -1 : -0.25, 0); break;
      case 'ArrowRight': e.preventDefault(); this.nudgeSelection(e.shiftKey ? 1 : 0.25, 0); break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------- Hauptschleife
  private lastFrame = performance.now();
  private statusTimer = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = clamp((now - this.lastFrame) / 1000, 0, 0.05);
    this.lastFrame = now;
    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    if (this.flyAnim) {
      const anim = this.flyAnim;
      anim.t += dt / 0.65;
      const t = clamp(anim.t, 0, 1);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.camTarget.lerpVectors(anim.fromT, anim.toT, ease);
      this.camRadius = anim.fromR + (anim.toR - anim.fromR) * ease;
      if (anim.t >= 1) this.flyAnim = null;
    }

    if (this.keys.size > 0) {
      const speed = this.camRadius * 0.85 * dt
        * (this.keys.has('shift') ? 3 : 1) * this.einstellungen.kameraTempo;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
      if (this.keys.has('w')) this.camTarget.addScaledVector(forward, speed);
      if (this.keys.has('s')) this.camTarget.addScaledVector(forward, -speed);
      if (this.keys.has('a')) this.camTarget.addScaledVector(right, -speed);
      if (this.keys.has('d')) this.camTarget.addScaledVector(right, speed);
      if (this.keys.has('q')) this.camTarget.y -= speed;
      if (this.keys.has('e')) this.camTarget.y += speed;
      this.clampTarget();
    }

    const sinPhi = Math.sin(this.camPhi);
    this.camera.position.set(
      this.camTarget.x + this.camRadius * sinPhi * Math.sin(this.camTheta),
      this.camTarget.y + this.camRadius * Math.cos(this.camPhi),
      this.camTarget.z + this.camRadius * sinPhi * Math.cos(this.camTheta),
    );
    this.camera.lookAt(this.camTarget);
    this.sun.position.copy(this.camTarget).add(this.sunOffset);
    this.sun.target.position.copy(this.camTarget);

    if (this.lineTool && this.lastPointerNdc) {
      this.mouseGround = this.groundPointFromNdc(this.lastPointerNdc);
      this.updateDraftLine();
    }
    if (this.sculptTool && this.lastPointerNdc) {
      this.mouseGround = this.groundPointFromNdc(this.lastPointerNdc);
      // Maus gedrückt halten = weiter stempeln (Berg wächst, Tal sinkt).
      if (this.pointerMode === 'sculpt' && this.sculptStroke
        && now - this.sculptStroke.lastStampAt > 110) {
        this.sculptStamp(this.sculptStroke.lastX, this.sculptStroke.lastZ,
          this.keys.has('shift'));
      }
      this.updateSculptRing();
    }
    // Geist-Vorschau folgt dem Zeiger (auch bei Kamerafahrt).
    if (this.placement && this.ghost && this.lastPointerNdc) {
      const ground = this.groundPointFromNdc(this.lastPointerNdc);
      if (ground) {
        const half = this.map.size / 2;
        const x = clamp(this.snapValue(ground.x), -half, half);
        const z = clamp(this.snapValue(ground.z), -half, half);
        this.ghost.position.set(x, this.terrainModel.heightAt(x, z), z);
        this.ghost.visible = true;
        this.ghostRing.position.set(x, this.terrainModel.heightAt(x, z) + 0.09, z);
        this.ghostRing.visible = true;
        this.mouseGround = new THREE.Vector3(x, this.terrainModel.heightAt(x, z), z);
      }
    }

    if (this.seaMesh?.visible && this.seaMat) {
      this.seaMat.uniforms.uTime.value = now / 1000;
    }
    const pulse = 0.32 + Math.sin(now * 0.004) * 0.12;
    for (const disc of this.portalDiscs) {
      (disc.material as THREE.MeshBasicMaterial).opacity = pulse;
    }
    // Auswahl-Markierungen stehen in Weltkoordinaten und werden bei jeder
    // Änderung/Ziehen neu gesetzt – kein Neuaufbau pro Frame nötig.

    this.statusTimer += dt;
    if (this.statusTimer > 0.12) {
      this.statusTimer = 0;
      const dir = this.camTarget.clone().sub(this.camera.position);
      const heading = (Math.atan2(dir.x, -dir.z) * 180) / Math.PI;
      this.panels.setCompass(-heading);
      this.panels.updateMinimapCamera();
      const m = this.mouseGround;
      const mouseText = m
        ? `Maus x ${m.x.toFixed(1).replace('.', ',')} · z ${m.z.toFixed(1).replace('.', ',')} · Höhe ${m.y.toFixed(1).replace('.', ',')} m`
        : 'Maus: –';
      const c = this.camera.position;
      this.panels.setCoords(
        `${mouseText}   |   Kamera x ${c.x.toFixed(0)} · y ${c.y.toFixed(0)} · z ${c.z.toFixed(0)}   |   ${this.fps} FPS`,
      );
    }

    this.renderer.render(this.scene, this.camera);
  };

  // ---------------------------------------------------------- Test-Hooks
  private installHooks(): void {
    window.__editor = {
      ready: true,
      mapId: () => this.map.id,
      objectCount: () => this.map.objects.length,
      addObject: (type: string, x: number, z: number): string => {
        const obj: MapObject = {
          id: newId(type), type, x, y: 0, z, ry: 0, s: 1,
        };
        this.commit(() => { this.map.objects.push(obj); });
        this.refreshNode('object', obj.id);
        this.applySelection([{ kind: 'object', id: obj.id }], { kind: 'object', id: obj.id });
        this.panels.refreshDynamic();
        return obj.id;
      },
      select: (id: string): boolean => {
        if (id === 'spawn') { this.select({ kind: 'spawn', id }); return true; }
        if (this.map.objects.some((o) => o.id === id)) { this.select({ kind: 'object', id }); return true; }
        if (this.map.npcs.some((n) => n.id === id)) { this.select({ kind: 'npc', id }); return true; }
        if (this.map.portals.some((p) => p.id === id)) { this.select({ kind: 'portal', id }); return true; }
        if ((this.map.paths ?? []).some((p) => p.id === id)) { this.select({ kind: 'path', id }); return true; }
        if ((this.map.rivers ?? []).some((r) => r.id === id)) { this.select({ kind: 'river', id }); return true; }
        return false;
      },
      undo: () => this.undo(),
      saveJson: () => this.saveJson(),
      selectionCount: () => this.selectionCount(),
      copySelection: () => this.copySelection(),
      pasteClipboard: () => this.pasteClipboard(),
      loadMapById: (id: string) => this.loadMapById(id),
      mapIds: () => this.mapIds(),
      addPath: (points, kind, width) => this.addPathInternal(
        points, (kind as MapPath['kind']) ?? 'weg', width ?? 4.4),
      addRiver: (points, width) => this.addRiverInternal(
        points.map((pt) => ({
          ...pt,
          y: this.terrainModel.terrain.baseHeightAt(pt.x, pt.z) - 0.9,
        })), width ?? 10),
      lineCount: () => ({
        paths: (this.map.paths ?? []).length,
        rivers: (this.map.rivers ?? []).length,
      }),
      validationReport: () => this.validationReport().map((i) => ({
        severity: i.severity, category: i.category, message: i.message,
      })),
      flyToPoint: (x: number, z: number, radius?: number) => this.flyToPoint(x, z, radius),
      cameraView: () => this.cameraView(),
      setDayPreview: (hour: number | null) => this.setDayPreview(hour),
      dayPreviewHour: () => this.dayPreviewHour,
      regionStats: () => regionStats(this.map).map((r) => ({
        name: r.name, objects: r.objects, npcs: r.npcs, portals: r.portals,
      })),
      heightAt: (x: number, z: number) => this.terrainModel.heightAt(x, z),
      sculptAt: (mode, x, z, radius = 28, strength = 0.6, targetHeight) => {
        const previous = this.sculptTool;
        this.sculptTool = {
          mode, radius, strength,
          targetHeight: targetHeight ?? null, groundAffected: false,
        };
        this.beginSculptStroke(new THREE.Vector3(x, 0, z), false);
        this.finalizeSculptStroke();
        this.sculptTool = previous;
      },
      texturesDirty: () => this.texturesDirty,
      applyTextures: () => this.applyTextures(),
      seaVisible: () => this.seaMesh?.visible === true,
      unveroeffentlicht: () => this.istUnveroeffentlicht(),
      toolMode: () => this.toolMode,
      setToolMode: (mode: ToolMode) => this.setToolMode(mode),
      objectState: (id: string) => {
        const o = this.map.objects.find((x) => x.id === id);
        return o ? { x: o.x, y: o.y, z: o.z, ry: o.ry, s: o.s, type: o.type } : null;
      },
      autosaveStatus: () => this.letzterAutosaveText,
    };
  }
}

export async function startEditor(): Promise<void> {
  window.__editor = {
    ready: false,
    mapId: () => '',
    objectCount: () => 0,
    addObject: () => '',
    select: () => false,
    undo: () => false,
    saveJson: () => '{}',
    selectionCount: () => 0,
    copySelection: () => 0,
    pasteClipboard: () => 0,
    loadMapById: () => false,
    mapIds: () => [],
    addPath: () => '',
    addRiver: () => '',
    lineCount: () => ({ paths: 0, rivers: 0 }),
    validationReport: () => [],
    flyToPoint: () => undefined,
    cameraView: () => ({ x: 0, z: 0, radius: 0 }),
    setDayPreview: () => undefined,
    dayPreviewHour: () => null,
    regionStats: () => [],
    heightAt: () => 0,
    sculptAt: () => undefined,
    texturesDirty: () => false,
    applyTextures: () => 0,
    seaVisible: () => false,
    unveroeffentlicht: () => false,
    toolMode: () => 'auswahl' as ToolMode,
    setToolMode: () => undefined,
    objectState: () => null,
    autosaveStatus: () => '',
  };
  try {
    const editor = new Editor();
    await editor.init();
  } catch (err) {
    console.error('[Editor] Start fehlgeschlagen:', err);
    const mode = document.getElementById('status-mode');
    if (mode) mode.textContent = `Editor-Start fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`;
    throw err;
  }
}
