// Editor-Kern von „Auralis Neu“ (Stufe 1).
// Vertrag: src/world/mapformat.ts. Katalog/Maps kommen vom Spiel-Strang
// (src/world/catalog.ts, src/maps/*.json) und werden defensiv geladen:
// Fehlen sie, läuft der Editor mit Fallback-Katalog + Platzhalter-Maps.
// Koordinaten: Map-Mitte (0,0), Nord = -Z, Ost = +X, Y = Höhe.

import * as THREE from 'three';
import {
  newId, validateMap,
  type GameMap, type MapNpc, type MapObject, type MapPortal,
} from '../world/mapformat';
import type { Catalog, CatalogEntry, Selection, SnapMode, TextureSets } from './types';
import { FALLBACK_CATALOG, unknownTypeEntry } from './fallback-catalog';
import { MaterialFactory } from './materials';
import { TerrainModel, buildTerrainMesh } from './terrain';
import { Panels, type EditorHost, type EditorStats, type PortalTargetInfo } from './panels';
import { cloud } from '../net/firebase';
import { loginBox } from '../ui/login';

const DRAFT_PREFIX = 'auralis-neu-editor-entwurf:';
const LAST_MAP_KEY = 'auralis-neu-editor-letzte-map';
const TESTMAP_KEY = 'auralis-neu-testmap';
const HISTORY_LIMIT = 100;

type Placement =
  | { kind: 'object'; type: string; ry: number }
  | { kind: 'npc' | 'portal' | 'spawn'; ry: number };

interface Template {
  entry: CatalogEntry;
  parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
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

/** Platzhalter-Maps, solange src/maps/*.json vom Spiel-Strang fehlt. */
function starterMaps(): Record<string, GameMap> {
  const grauwacht: GameMap = {
    version: 1, id: 'grauwacht', name: 'Grauwacht (Platzhalter)', size: 256,
    spawn: { x: 0, z: 34, yaw: Math.PI },
    terrain: { seed: 1337, heightScale: 6, texture: 'grass', flatten: [{ x: 0, z: 0, r: 42 }] },
    objects: [], npcs: [], portals: [],
  };
  const add = (map: GameMap, type: string, x: number, z: number, ry = 0, s = 1): void => {
    map.objects.push({ id: newId(type), type, x, y: 0, z, ry, s });
  };
  add(grauwacht, 'kirche', 0, -30);
  add(grauwacht, 'brunnen', 0, 0);
  add(grauwacht, 'haus', -20, -18, Math.PI / 2);
  add(grauwacht, 'haus2', 21, -16, -Math.PI / 2);
  add(grauwacht, 'haus', -22, 8, Math.PI / 2);
  add(grauwacht, 'schmiede', 22, 10, -Math.PI / 2);
  add(grauwacht, 'haus', -14, 26, 0);
  add(grauwacht, 'haus2', 15, 27, Math.PI);
  add(grauwacht, 'marktstand', -9, -8, 0.4);
  add(grauwacht, 'marktstand', 9, -9, -0.4);
  add(grauwacht, 'lampe', -6, 6); add(grauwacht, 'lampe', 6, 6);
  add(grauwacht, 'lampe', -6, -14); add(grauwacht, 'lampe', 6, -14);
  add(grauwacht, 'tor', 0, 44);
  add(grauwacht, 'mauer', -9, 44); add(grauwacht, 'mauer', 9, 44);
  add(grauwacht, 'mauer', -15, 44); add(grauwacht, 'mauer', 15, 44);
  add(grauwacht, 'turm', -20, 44); add(grauwacht, 'turm', 20, 44);
  add(grauwacht, 'baum', -34, -6); add(grauwacht, 'baum', 36, 2);
  add(grauwacht, 'kiefer', -40, 24); add(grauwacht, 'kiefer', 42, -28);
  add(grauwacht, 'fels', 30, 34, 0, 1.4); add(grauwacht, 'fels', -38, -30, 1, 1.8);
  add(grauwacht, 'kiste', 18, 16); add(grauwacht, 'fass', 19.4, 16.4); add(grauwacht, 'fass', 18.6, 15);
  add(grauwacht, 'zaun', -16, 18, Math.PI / 2); add(grauwacht, 'zaun', -16, 22, Math.PI / 2);
  grauwacht.npcs.push(
    { id: newId('npc'), kind: 'haendler', name: 'Marta die Händlerin', x: -8, z: -5, ry: 0.4, level: 5, patrol: 0 },
    { id: newId('npc'), kind: 'questgeber', name: 'Priester Anselm', x: 3, z: -20, ry: Math.PI, level: 10, patrol: 0 },
    { id: newId('npc'), kind: 'wache', name: 'Torwache Berin', x: 3.5, z: 41, ry: Math.PI, level: 8, patrol: 6 },
  );
  grauwacht.portals.push({
    id: 'grauwacht-keller', x: 13, z: -24, ry: -Math.PI / 2,
    label: 'Keller der Kirche', toMap: 'keller', toPortal: 'keller-eingang',
  });

  const keller: GameMap = {
    version: 1, id: 'keller', name: 'Keller (Platzhalter)', size: 96,
    spawn: { x: 0, z: 30, yaw: Math.PI },
    terrain: { seed: 7, heightScale: 0, texture: 'stone', flatten: [] },
    objects: [], npcs: [], portals: [],
  };
  add(keller, 'mauer', -12, 10, Math.PI / 2); add(keller, 'mauer', 12, 10, Math.PI / 2);
  add(keller, 'mauer', -12, -6, Math.PI / 2); add(keller, 'mauer', 12, -6, Math.PI / 2);
  add(keller, 'kiste', -8, 22); add(keller, 'kiste', -8, 20.8); add(keller, 'fass', 8, 24);
  add(keller, 'lampe', -10, 16); add(keller, 'lampe', 10, 16); add(keller, 'lampe', 0, -14);
  add(keller, 'fels', -6, -18, 0.5, 1.6); add(keller, 'fels', 7, -20, 2, 2);
  add(keller, 'schmiede', 0, -28, 0, 0.9);
  keller.npcs.push(
    { id: newId('npc'), kind: 'gegner', name: 'Kellerratte', x: -4, z: -8, ry: 0, level: 2, patrol: 8 },
    { id: newId('npc'), kind: 'gegner', name: 'Kellerratte', x: 5, z: -16, ry: 2, level: 3, patrol: 8 },
  );
  keller.portals.push({
    id: 'keller-eingang', x: 0, z: 36, ry: 0,
    label: 'Nach Grauwacht', toMap: 'grauwacht', toPortal: 'grauwacht-keller',
  });

  // Objekt-y ist ein Offset über dem Boden (0 = steht auf dem Terrain).
  return { grauwacht, keller };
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

  private map: GameMap = starterMaps().grauwacht;
  private builtinMaps: Record<string, GameMap> = {};
  private builtinAvailable: Record<string, boolean> = { grauwacht: false, keller: false };
  private textureSets: TextureSets = {};
  private selection: Selection | null = null;
  private placement: Placement | null = null;
  private snap: SnapMode = 1;
  private undoStack: string[] = [];
  private redoStack: string[] = [];

  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera!: THREE.PerspectiveCamera;
  private panels!: Panels;
  private materials!: MaterialFactory;
  private terrainModel = new TerrainModel(this.map.size, this.map.terrain);
  private terrainMesh: THREE.Mesh | null = null;
  private grid: THREE.GridHelper | null = null;
  private border: THREE.LineLoop | null = null;
  private northMarker: THREE.Group | null = null;
  private sun!: THREE.DirectionalLight;
  private entityGroup = new THREE.Group();
  private nodes = new Map<string, THREE.Group>();
  private templates = new Map<string, Template>();
  private labelSprites: THREE.Sprite[] = [];
  private labelsVisible = true;
  private portalDiscs: THREE.Mesh[] = [];

  private selectionBox: THREE.LineSegments;
  private selectionRing: THREE.Mesh;
  private ghost: THREE.Group | null = null;
  private ghostRing: THREE.Mesh;

  // Kamera (Orbit): Ziel + Kugelkoordinaten.
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camRadius = 90;
  private camTheta = 0;
  private camPhi = 0.95;
  private flyAnim: { t: number; fromT: THREE.Vector3; toT: THREE.Vector3; fromR: number; toR: number } | null = null;
  private keys = new Set<string>();
  private lastPointerNdc: THREE.Vector2 | null = null;
  private mouseGround: THREE.Vector3 | null = null;
  private fps = 0;

  constructor() {
    const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.selectionBox = new THREE.LineSegments(boxGeo, new THREE.LineBasicMaterial({
      color: 0xe0a83c, depthTest: false, transparent: true, opacity: 0.95,
    }));
    this.selectionBox.renderOrder = 999;
    this.selectionBox.visible = false;
    const ringGeo = new THREE.RingGeometry(0.92, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.selectionRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: 0xe0a83c, depthTest: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
    }));
    this.selectionRing.renderOrder = 998;
    this.selectionRing.visible = false;
    this.ghostRing = new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({
      color: 0x3ec6b8, depthTest: false, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
    }));
    this.ghostRing.renderOrder = 998;
    this.ghostRing.visible = false;
  }

  async init(): Promise<void> {
    this.setupRenderer();
    await this.loadCatalogAndMaps();
    this.materials = new MaterialFactory(this.renderer, this.textureSets);
    this.measureCatalog();
    this.panels = new Panels(this);
    this.bindInput();
    this.scene.add(this.entityGroup, this.selectionBox, this.selectionRing, this.ghostRing);

    // Start-Map: Entwurf wiederherstellen (Regel gegen Datenverlust),
    // sonst Grauwacht (echte Map oder Platzhalter).
    const restored = this.restoreDraft();
    if (restored) {
      this.loadMap(restored.map, { frameCamera: true, silent: true });
      this.panels.draftBanner(
        `Entwurf von „${restored.map.name}“ wiederhergestellt (gespeichert ${restored.savedAt}).`,
        () => this.discardDraft(),
      );
    } else {
      this.loadMap(this.builtinOrStarter('grauwacht'), { frameCamera: true, silent: true });
      if (!this.builtinAvailable.grauwacht) {
        this.panels.toast('Platzhalter-Map geladen – src/maps/grauwacht.json vom Spiel-Strang fehlt noch.');
      }
    }
    this.setupCloud(!!restored);
    this.installHooks();
    this.animate();
  }

  /** Konto + „Online veröffentlichen“ (Firebase, siehe FIREBASE.md). */
  private setupCloud(entwurfWiederhergestellt: boolean): void {
    const btnPublish = document.getElementById('btn-publish') as HTMLButtonElement | null;
    const btnLogin = document.getElementById('btn-login') as HTMLButtonElement | null;
    const login = loginBox((user) => {
      if (btnLogin) btnLogin.textContent = user ? `☁ ${user.email}` : 'Konto';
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
    // Veröffentlichter Stand ist die Ausgangsbasis, aber ein lokaler Entwurf
    // wird nie überschrieben (Datenverlust-Regel).
    void cloud.neuereMaps(new Map([['grauwacht', null], ['keller', null]]))
      .then((neuere) => {
        for (const [id, geladen] of neuere) {
          this.builtinMaps[id] = geladen.map;
          this.builtinAvailable[id] = true;
        }
        const aktuelle = neuere.get(this.map.id);
        if (!aktuelle) return;
        if (entwurfWiederhergestellt) {
          this.panels.toast(`☁ Online gibt es „${aktuelle.map.name}“ Version ${aktuelle.eintrag.version} – dein lokaler Entwurf bleibt geladen und wird nicht überschrieben.`);
        } else {
          this.loadMap(aktuelle.map, { frameCamera: true, silent: true });
          this.panels.toast(`☁ Online-Stand geladen: „${aktuelle.map.name}“ Version ${aktuelle.eintrag.version}.`);
        }
      })
      .catch((err: unknown) => console.warn('[Editor] Cloud-Maps nicht ladbar, lokale Maps gelten:', err));
  }

  private setupRenderer(): void {
    const container = document.getElementById('viewport');
    if (!container) throw new Error('#viewport fehlt');
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 3000);
    this.scene.fog = new THREE.Fog(0xc3d2e4, 260, 900);

    // Himmel als Farbverlauf.
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1400, 24, 14),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: {
          top: { value: new THREE.Color(0x4a76b8) },
          horizon: { value: new THREE.Color(0xc3d2e4) },
          bottom: { value: new THREE.Color(0x8a94a2) },
        },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom;
          void main(){ float h = normalize(vP).y;
            vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.55)) : mix(horizon, bottom, min(1.0, -h * 3.0));
            gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    this.scene.add(sky);

    const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x5c6650, 0.85);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 10; sc.far = 420;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.6;
    this.scene.add(this.sun, this.sun.target);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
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
    for (const id of ['grauwacht', 'keller']) {
      try {
        const mod = id === 'grauwacht'
          ? await import('../maps/grauwacht.json')
          : await import('../maps/keller.json');
        const result = validateMap(mod.default);
        if (result.ok) {
          this.builtinMaps[id] = result.map;
          this.builtinAvailable[id] = true;
        } else {
          console.warn(`[Editor] Map ${id}.json ungültig:`, result.errors);
        }
      } catch {
        console.info(`[Editor] src/maps/${id}.json noch nicht da – Platzhalter aktiv.`);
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
    return cloneMap(this.builtinMaps[id] ?? starterMaps()[id] ?? starterMaps().grauwacht);
  }

  // ---------------------------------------------------------- Map laden / speichern
  private loadMap(map: GameMap, opts: { frameCamera?: boolean; silent?: boolean } = {}): void {
    this.map = cloneMap(map);
    this.selection = null;
    this.cancelPlacement();
    this.undoStack = [];
    this.redoStack = [];
    this.rebuildTerrain();
    this.rebuildAllEntities();
    if (opts.frameCamera) this.frameMap();
    this.autosave();
    this.panels.setMapSelect(this.map.id, this.map.name, this.builtinAvailable);
    this.panels.refreshDynamic();
    this.updateSelectionVisuals();
    this.updateModeStatus();
    if (!opts.silent) this.panels.toast(`Map „${this.map.name}“ geladen.`);
  }

  private frameMap(): void {
    const half = this.map.size / 2;
    this.camTarget.set(clamp(this.map.spawn.x, -half, half), 0, clamp(this.map.spawn.z * 0.4, -half, half));
    this.camTarget.y = this.terrainModel.heightAt(this.camTarget.x, this.camTarget.z);
    this.camRadius = clamp(this.map.size * 0.42, 35, 220);
    this.camTheta = 0;
    this.camPhi = 0.95;
    this.flyAnim = null;
  }

  private autosave(): void {
    try {
      const payload = JSON.stringify({ savedAt: new Date().toISOString(), map: this.map });
      localStorage.setItem(DRAFT_PREFIX + this.map.id, payload);
      localStorage.setItem(LAST_MAP_KEY, this.map.id);
      const time = new Date().toLocaleTimeString('de-DE');
      this.panels?.setAutosave(`Entwurf gespeichert ${time}`);
    } catch (err) {
      console.warn('[Editor] Autosave fehlgeschlagen:', err);
      this.panels?.setAutosave('Autosave fehlgeschlagen!');
    }
  }

  private restoreDraft(): { map: GameMap; savedAt: string } | null {
    try {
      const lastId = localStorage.getItem(LAST_MAP_KEY);
      if (!lastId) return null;
      const raw = localStorage.getItem(DRAFT_PREFIX + lastId);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { savedAt?: string; map?: unknown };
      const result = validateMap(parsed.map);
      if (!result.ok) return null;
      const when = parsed.savedAt
        ? new Date(parsed.savedAt).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        : 'unbekannt';
      return { map: result.map, savedAt: when };
    } catch {
      return null;
    }
  }

  private draftFor(id: string): GameMap | null {
    try {
      const raw = localStorage.getItem(DRAFT_PREFIX + id);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { map?: unknown };
      const result = validateMap(parsed.map);
      return result.ok ? result.map : null;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------- Terrain & Szene aufbauen
  private rebuildTerrain(): void {
    this.terrainModel = new TerrainModel(this.map.size, this.map.terrain);
    if (this.terrainMesh) {
      this.scene.remove(this.terrainMesh);
      this.terrainMesh.geometry.dispose();
    }
    const repeat = Math.max(4, Math.round(this.map.size / 3.6));
    const material = this.materials.groundMaterial(this.map.terrain.texture, repeat);
    this.terrainMesh = buildTerrainMesh(this.terrainModel, this.map.size, material);
    this.scene.add(this.terrainMesh);

    if (this.grid) { this.scene.remove(this.grid); this.grid.dispose(); }
    const divisions = clamp(Math.round(this.map.size / 4), 16, 128);
    this.grid = new THREE.GridHelper(this.map.size, divisions, 0xe0a83c, 0x5a6a80);
    const gridMat = this.grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.22;
    this.grid.position.y = 0.04;
    this.scene.add(this.grid);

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
    fog.near = this.map.size * 1.1;
    fog.far = this.map.size * 3.4;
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
            parts.push({ geometry: part.geometry, material: this.materials.get(part.materialKey) });
          }
        }
      }
    } catch (err) {
      console.warn(`[Editor] buildGeometry für Typ „${type}“ fehlgeschlagen, Fallback-Form:`, err);
    }
    if (parts.length === 0) {
      const fallback = (FALLBACK_CATALOG[type] ?? unknownTypeEntry(type)).buildGeometry();
      parts = fallback.map((p) => ({ geometry: p.geometry, material: this.materials.get(p.materialKey) }));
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

  private rebuildAllEntities(): void {
    for (const node of this.nodes.values()) this.disposeNode(node);
    this.nodes.clear();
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
    for (const part of template.parts) {
      const mesh = new THREE.Mesh(part.geometry, part.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    group.position.set(o.x, this.terrainModel.heightAt(o.x, o.z) + o.y, o.z);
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
    const old = this.nodes.get(key);
    if (old) {
      this.entityGroup.remove(old);
      this.disposeNode(old);
      this.nodes.delete(key);
      this.labelSprites = this.labelSprites.filter((s) => s.parent !== old);
      this.portalDiscs = this.portalDiscs.filter((d) => d.parent !== old);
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
    const node = this.nodes.get(`${sel.kind}:${sel.id}`);
    return node ? node.position.clone() : null;
  }

  private entityRadius(sel: Selection): number {
    if (sel.kind === 'object') {
      const o = this.map.objects.find((x) => x.id === sel.id);
      if (o) return Math.max(0.8, (this.catalog[o.type]?.radius ?? 1.5) * o.s);
    }
    if (sel.kind === 'portal') return 1.6;
    if (sel.kind === 'spawn') return 1.2;
    return 0.9;
  }

  private updateSelectionVisuals(): void {
    const sel = this.selection;
    const node = sel ? this.nodes.get(`${sel.kind}:${sel.id}`) : undefined;
    if (!sel || !node) {
      this.selectionBox.visible = false;
      this.selectionRing.visible = false;
      return;
    }
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    node.updateWorldMatrix(true, true);
    node.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry) {
        if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
        tmp.copy(child.geometry.boundingBox as THREE.Box3).applyMatrix4(child.matrixWorld);
        box.union(tmp);
      }
    });
    if (!box.isEmpty()) {
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      this.selectionBox.scale.set(Math.max(size.x, 0.2), Math.max(size.y, 0.2), Math.max(size.z, 0.2));
      this.selectionBox.position.copy(center);
      this.selectionBox.visible = true;
    }
    const r = this.entityRadius(sel) + 0.35;
    this.selectionRing.scale.set(r, 1, r);
    this.selectionRing.position.set(
      node.position.x,
      this.terrainModel.heightAt(node.position.x, node.position.z) + 0.09,
      node.position.z,
    );
    this.selectionRing.visible = true;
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
    if (this.selection && !this.nodes.has(`${this.selection.kind}:${this.selection.id}`)) {
      // Auswahl kann nach dem Sprung weg sein – unten nach Neuaufbau prüfen.
    }
    this.rebuildTerrain();
    this.rebuildAllEntities();
    if (this.selection && !this.nodes.has(`${this.selection.kind}:${this.selection.id}`)) {
      this.selection = null;
    }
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
  textureSetNames(): string[] { return this.materials.setNames(); }
  getSnap(): SnapMode { return this.snap; }
  setSnap(mode: SnapMode): void {
    this.snap = mode;
    this.panels.refreshTopbarState();
    this.panels.toast(mode === 0 ? 'Snap aus.' : `Snap: ${String(mode).replace('.', ',')} m.`);
  }
  setToggle(name: 'grid' | 'labels' | 'shadow', on: boolean): void {
    if (name === 'grid' && this.grid) this.grid.visible = on;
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
    this.selection = sel;
    this.updateSelectionVisuals();
    this.panels.refreshList();
    this.panels.refreshActors();
    this.panels.refreshProps();
    this.updateModeStatus();
    if (sel && fly) this.focusSelection();
  }

  focusSelection(): void {
    if (!this.selection) return;
    const pos = this.entityPosition(this.selection);
    if (!pos) return;
    const r = clamp(this.entityRadius(this.selection) * 7, 16, 90);
    this.flyTo(pos, r);
  }

  private flyTo(target: THREE.Vector3, radius: number): void {
    this.flyAnim = {
      t: 0,
      fromT: this.camTarget.clone(), toT: target.clone(),
      fromR: this.camRadius, toR: radius,
    };
  }

  private updateModeStatus(): void {
    if (this.placement) {
      this.panels.setMode(`Platzieren: ${this.placementDisplayName()}`);
    } else if (this.selection) {
      this.panels.setMode(`Ausgewählt: ${this.selectionDisplayName()}`);
    } else {
      this.panels.setMode(`Bereit · ${this.map.name}`);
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
    return 'Spawn-Punkt';
  }

  // ---------------------------------------------------------- Platzieren
  placementLabel(): string | null {
    return this.placement?.kind === 'object' ? this.placement.type : null;
  }

  startPlacement(type: string): void {
    this.placement = { kind: 'object', type, ry: this.placement?.ry ?? 0 };
    this.buildGhost();
    this.panels.refreshCatalog();
    this.showPlacementHint();
    this.updateModeStatus();
  }

  startNpcPlacement(): void {
    this.placement = { kind: 'npc', ry: 0 };
    this.buildGhost();
    this.panels.refreshCatalog();
    this.showPlacementHint();
    this.updateModeStatus();
  }

  startPortalPlacement(): void {
    this.placement = { kind: 'portal', ry: 0 };
    this.buildGhost();
    this.panels.refreshCatalog();
    this.showPlacementHint();
    this.updateModeStatus();
  }

  startSpawnPlacement(): void {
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
    const x = round2(this.snapValue(clamp(point.x, -this.map.size / 2, this.map.size / 2)));
    const z = round2(this.snapValue(clamp(point.z, -this.map.size / 2, this.map.size / 2)));
    let placed: Selection | null = null;
    this.commit(() => {
      if (placement.kind === 'object') {
        const obj: MapObject = {
          id: newId(placement.type), type: placement.type,
          x, y: 0, z, ry: placement.ry, s: 1,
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
        const toMap = this.map.id === 'keller' ? 'grauwacht' : 'keller';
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
      this.selection = sel;
      this.panels.refreshDynamic();
      this.updateSelectionVisuals();
    }
    if (!keepPlacing || placement.kind === 'spawn') this.cancelPlacement();
    this.updateModeStatus();
  }

  private snapValue(v: number): number {
    if (this.snap === 0) return v;
    return Math.round(v / this.snap) * this.snap;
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
    this.commit(() => { Object.assign(this.map, clean); }, { terrain: sizeChanged });
    if (sizeChanged) this.rebuildAllEntities();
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
    const sel = this.selection;
    if (!sel || sel.kind !== 'object') return;
    const o = this.map.objects.find((x) => x.id === sel.id);
    if (o) this.updateObject(o.id, { y: 0 });
  }

  deleteSelection(): void {
    const sel = this.selection;
    if (!sel || sel.kind === 'spawn') return;
    this.commit(() => {
      if (sel.kind === 'object') this.map.objects = this.map.objects.filter((x) => x.id !== sel.id);
      if (sel.kind === 'npc') this.map.npcs = this.map.npcs.filter((x) => x.id !== sel.id);
      if (sel.kind === 'portal') this.map.portals = this.map.portals.filter((x) => x.id !== sel.id);
    });
    this.refreshNode(sel.kind, sel.id);
    this.selection = null;
    this.panels.refreshDynamic();
    this.updateSelectionVisuals();
    this.updateModeStatus();
  }

  duplicateSelection(): void {
    const sel = this.selection;
    if (!sel || sel.kind === 'spawn') return;
    let copy: Selection | null = null;
    this.commit(() => {
      if (sel.kind === 'object') {
        const o = this.map.objects.find((x) => x.id === sel.id);
        if (!o) return;
        const dup: MapObject = { ...structuredClone(o), id: newId(o.type), x: round2(o.x + 3), z: round2(o.z + 3) };
        this.map.objects.push(dup);
        copy = { kind: 'object', id: dup.id };
      } else if (sel.kind === 'npc') {
        const n = this.map.npcs.find((x) => x.id === sel.id);
        if (!n) return;
        const dup: MapNpc = { ...structuredClone(n), id: newId('npc'), x: round2(n.x + 3), z: round2(n.z + 3) };
        this.map.npcs.push(dup);
        copy = { kind: 'npc', id: dup.id };
      } else {
        const p = this.map.portals.find((x) => x.id === sel.id);
        if (!p) return;
        const dup: MapPortal = { ...structuredClone(p), id: newId('portal'), x: round2(p.x + 4), z: round2(p.z + 4) };
        this.map.portals.push(dup);
        copy = { kind: 'portal', id: dup.id };
      }
    });
    if (copy) {
      const c = copy as Selection;
      this.refreshNode(c.kind, c.id);
      this.selection = c;
      this.panels.refreshDynamic();
      this.updateSelectionVisuals();
      this.updateModeStatus();
    }
  }

  private rotateSelection(degrees: number): void {
    const rad = (degrees * Math.PI) / 180;
    if (this.placement) {
      this.placement.ry += rad;
      if (this.ghost) this.ghost.rotation.y = this.placement.ry;
      return;
    }
    const sel = this.selection;
    if (!sel) return;
    if (sel.kind === 'object') {
      const o = this.map.objects.find((x) => x.id === sel.id);
      if (o) this.updateObject(o.id, { ry: o.ry + rad }, `rotate:${sel.kind}:${sel.id}`);
    } else if (sel.kind === 'npc') {
      const n = this.map.npcs.find((x) => x.id === sel.id);
      if (n) this.updateNpc(n.id, { ry: n.ry + rad }, `rotate:${sel.kind}:${sel.id}`);
    } else if (sel.kind === 'portal') {
      const p = this.map.portals.find((x) => x.id === sel.id);
      if (p) this.updatePortal(p.id, { ry: p.ry + rad }, `rotate:${sel.kind}:${sel.id}`);
    } else {
      this.updateSpawn({ yaw: this.map.spawn.yaw + rad }, 'rotate:spawn');
    }
  }

  private nudgeSelection(dx: number, dz: number): void {
    const sel = this.selection;
    if (!sel) return;
    const half = this.map.size / 2;
    if (sel.kind === 'object') {
      const o = this.map.objects.find((x) => x.id === sel.id);
      if (!o) return;
      const x = clamp(round2(o.x + dx), -half, half);
      const z = clamp(round2(o.z + dz), -half, half);
      this.updateObject(o.id, { x, z }, `nudge:${sel.id}`);
    } else if (sel.kind === 'npc') {
      const n = this.map.npcs.find((x) => x.id === sel.id);
      if (n) this.updateNpc(n.id, { x: clamp(round2(n.x + dx), -half, half), z: clamp(round2(n.z + dz), -half, half) }, `nudge:${sel.id}`);
    } else if (sel.kind === 'portal') {
      const p = this.map.portals.find((x) => x.id === sel.id);
      if (p) this.updatePortal(p.id, { x: clamp(round2(p.x + dx), -half, half), z: clamp(round2(p.z + dz), -half, half) }, `nudge:${sel.id}`);
    } else {
      this.updateSpawn({
        x: clamp(round2(this.map.spawn.x + dx), -half, half),
        z: clamp(round2(this.map.spawn.z + dz), -half, half),
      }, 'nudge:spawn');
    }
  }

  // ---------------------------------------------------------- Map-Verwaltung
  loadBuiltin(id: string): void {
    const draft = this.draftFor(id);
    if (draft && JSON.stringify(draft) !== JSON.stringify(this.builtinOrStarter(id))) {
      this.loadMap(draft, { frameCamera: true, silent: true });
      this.panels.toast(`Entwurf von „${draft.name}“ geladen (nicht die Original-Map).`);
    } else {
      this.loadMap(this.builtinOrStarter(id), { frameCamera: true });
    }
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
      objects: [], npcs: [], portals: [],
    };
    this.loadMap(map, { frameCamera: true, silent: true });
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
      this.loadMap(result.map, { frameCamera: true });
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
    try {
      localStorage.removeItem(DRAFT_PREFIX + this.map.id);
    } catch { /* ignorieren */ }
    const base = this.builtinMaps[this.map.id] || starterMaps()[this.map.id]
      ? this.builtinOrStarter(this.map.id)
      : this.builtinOrStarter('grauwacht');
    this.loadMap(base, { frameCamera: true, silent: true });
    this.panels.toast('Entwurf verworfen, Original-Map geladen.');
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
    for (const id of ['grauwacht', 'keller']) {
      const draft = this.draftFor(id);
      push(draft ?? this.builtinOrStarter(id), id === 'grauwacht' ? 'Grauwacht' : 'Keller (Dungeon)');
    }
    return targets;
  }

  // ---------------------------------------------------------- Prüfung & Statistik
  validation(): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];
    const result = validateMap(structuredClone(this.map));
    if (!result.ok) errors.push(...result.errors);
    const half = this.map.size / 2;
    const targets = this.portalTargets();
    for (const o of this.map.objects) {
      if (!this.catalog[o.type]) warnings.push(`Objekt ${o.id}: Typ „${o.type}“ ist nicht im Katalog.`);
      if (Math.abs(o.x) > half || Math.abs(o.z) > half) {
        warnings.push(`Objekt ${o.id} (${o.type}) steht außerhalb der Map (${o.x}, ${o.z}).`);
      }
      if (o.s < 0.1 || o.s > 5) warnings.push(`Objekt ${o.id}: ungewöhnliche Skalierung ${o.s}.`);
    }
    for (const n of this.map.npcs) {
      if (!n.name.trim()) warnings.push(`NPC ${n.id} hat keinen Namen.`);
      if (Math.abs(n.x) > half || Math.abs(n.z) > half) warnings.push(`NPC „${n.name}“ steht außerhalb der Map.`);
    }
    for (const p of this.map.portals) {
      const target = targets.find((t) => t.mapId === p.toMap);
      if (!p.toMap || !p.toPortal) {
        errors.push(`Portal ${p.id} hat kein vollständiges Ziel (Ziel-Map + Ziel-Portal nötig).`);
      } else if (target && !target.portals.includes(p.toPortal)) {
        errors.push(`Portal ${p.id}: Ziel-Portal „${p.toPortal}“ existiert nicht in Map „${p.toMap}“. Dort muss ein Portal mit genau dieser ID stehen.`);
      } else if (!target) {
        warnings.push(`Portal ${p.id}: Ziel-Map „${p.toMap}“ ist hier unbekannt – ID prüfen (Datei src/maps/${p.toMap}.json).`);
      }
      if (Math.abs(p.x) > half || Math.abs(p.z) > half) warnings.push(`Portal ${p.id} steht außerhalb der Map.`);
    }
    if (Math.abs(this.map.spawn.x) > half || Math.abs(this.map.spawn.z) > half) {
      warnings.push('Spawn-Punkt liegt außerhalb der Map.');
    }
    if (!this.materials.setNames().includes(this.map.terrain.texture)) {
      warnings.push(`Boden-Textur „${this.map.terrain.texture}“ ist kein bekanntes Textur-Set.`);
    }
    return { errors, warnings };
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
  private pointerMode: 'none' | 'rotate' | 'pan' | 'drag-entity' | 'maybe-place' | 'maybe-deselect' = 'none';
  private pointerStart = { x: 0, y: 0 };
  private pointerLast = { x: 0, y: 0 };
  private pointerMoved = false;
  private dragSelection: Selection | null = null;
  private dragOffset = new THREE.Vector3();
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
    const hits = this.raycaster.intersectObject(this.entityGroup, true);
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
    if (this.placement) {
      this.pointerMode = 'maybe-place';
      return;
    }
    const hit = this.pickEntity(e);
    if (hit) {
      this.select(hit);
      this.pointerMode = 'drag-entity';
      this.dragSelection = hit;
      this.dragBeforeSnapshot = JSON.stringify(this.map);
      const ground = this.groundPoint(e);
      const pos = this.entityPosition(hit);
      this.dragOffset = ground && pos ? pos.clone().sub(ground) : new THREE.Vector3();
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
      this.camTheta -= dx * 0.0055;
      this.camPhi = clamp(this.camPhi - dy * 0.0055, 0.1, 1.5);
    } else if (this.pointerMode === 'pan') {
      const scale = this.camRadius / 620;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
      // „Welt greifen“: Ziehen bewegt den Boden mit dem Zeiger.
      this.camTarget.addScaledVector(right, -dx * scale);
      this.camTarget.addScaledVector(forward, -dy * scale);
      this.clampTarget();
    } else if (this.pointerMode === 'drag-entity' && this.pointerMoved && this.dragSelection) {
      const ground = this.groundPoint(e);
      if (ground) this.dragEntityTo(ground.clone().add(this.dragOffset));
    }
  }

  private dragEntityTo(target: THREE.Vector3): void {
    const sel = this.dragSelection;
    if (!sel) return;
    const half = this.map.size / 2;
    const x = round2(clamp(this.snapValue(target.x), -half, half));
    const z = round2(clamp(this.snapValue(target.z), -half, half));
    const groundY = round2(this.terrainModel.heightAt(x, z));
    if (sel.kind === 'object') {
      const o = this.map.objects.find((v) => v.id === sel.id);
      if (o) { o.x = x; o.z = z; } // y-Offset bleibt erhalten
    } else if (sel.kind === 'npc') {
      const n = this.map.npcs.find((v) => v.id === sel.id);
      if (n) { n.x = x; n.z = z; }
    } else if (sel.kind === 'portal') {
      const p = this.map.portals.find((v) => v.id === sel.id);
      if (p) { p.x = x; p.z = z; }
    } else {
      this.map.spawn.x = x;
      this.map.spawn.z = z;
    }
    const node = this.nodes.get(`${sel.kind}:${sel.id}`);
    if (node) {
      const yOffset = sel.kind === 'object'
        ? (this.map.objects.find((v) => v.id === sel.id)?.y ?? 0)
        : 0;
      node.position.set(x, groundY + yOffset, z);
    }
    this.updateSelectionVisuals();
    this.panels.syncPropInputs({ x, z });
  }

  private finalizeDrag(): void {
    if (this.pointerMode === 'drag-entity' && this.pointerMoved
      && this.dragBeforeSnapshot && this.dragBeforeSnapshot !== JSON.stringify(this.map)) {
      this.undoStack.push(this.dragBeforeSnapshot);
      if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
      this.redoStack = [];
      this.autosave();
      this.panels.refreshDynamic();
      this.updateSelectionVisuals();
    }
    this.dragSelection = null;
    this.dragBeforeSnapshot = '';
  }

  private onPointerUp(e: PointerEvent): void {
    this.activePointers.delete(e.pointerId);
    if (e.button !== 0 && this.pointerMode !== 'pan') return;
    if (this.pointerMode === 'maybe-place' && !this.pointerMoved && e.button === 0) {
      const ground = this.groundPoint(e);
      if (ground) this.placeAt(ground, e.shiftKey);
    } else if (this.pointerMode === 'maybe-deselect' && !this.pointerMoved && e.button === 0) {
      this.select(null);
    } else if (this.pointerMode === 'drag-entity') {
      this.finalizeDrag();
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
      case 'Escape': {
        const help = document.getElementById('help-overlay');
        if (help && !help.hidden) { help.hidden = true; break; }
        if (this.placement) this.cancelPlacement();
        else this.select(null);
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
      case 'G':
        this.setSnap(this.snap === 1 ? 0.25 : this.snap === 0.25 ? 0 : 1);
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
      const speed = this.camRadius * 0.85 * dt * (this.keys.has('shift') ? 3 : 1);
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
    this.sun.position.copy(this.camTarget).add(new THREE.Vector3(90, 140, 55));
    this.sun.target.position.copy(this.camTarget);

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

    const pulse = 0.32 + Math.sin(now * 0.004) * 0.12;
    for (const disc of this.portalDiscs) {
      (disc.material as THREE.MeshBasicMaterial).opacity = pulse;
    }
    if (this.selection) this.updateSelectionVisuals();

    this.statusTimer += dt;
    if (this.statusTimer > 0.12) {
      this.statusTimer = 0;
      const dir = this.camTarget.clone().sub(this.camera.position);
      const heading = (Math.atan2(dir.x, -dir.z) * 180) / Math.PI;
      this.panels.setCompass(-heading);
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
        this.selection = { kind: 'object', id: obj.id };
        this.panels.refreshDynamic();
        this.updateSelectionVisuals();
        return obj.id;
      },
      select: (id: string): boolean => {
        if (id === 'spawn') { this.select({ kind: 'spawn', id }); return true; }
        if (this.map.objects.some((o) => o.id === id)) { this.select({ kind: 'object', id }); return true; }
        if (this.map.npcs.some((n) => n.id === id)) { this.select({ kind: 'npc', id }); return true; }
        if (this.map.portals.some((p) => p.id === id)) { this.select({ kind: 'portal', id }); return true; }
        return false;
      },
      undo: () => this.undo(),
      saveJson: () => this.saveJson(),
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
