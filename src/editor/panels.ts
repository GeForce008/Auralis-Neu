// UI-Panels des Editors (Topbar, Katalog, Objektliste, Eigenschaften,
// Map-Einstellungen, Validierung, Statistik). Reine Darstellung + Eingaben;
// die eigentliche Logik liegt im Editor (EditorHost).

import type { GameMap, GroundPaint, MapNpc, MapObject, MapPath, MapPortal, MapRiver } from '../world/mapformat';
import type { Catalog, GebietInfo, SculptSettings, Selection, SnapMode, ToolMode } from './types';
import {
  drawMinimapBase, drawMinimapOverlay, minimapToWorld, regionStats, topObjectTypes,
  type ValidationIssue,
} from './qol';

export interface PortalTargetInfo {
  mapId: string;
  label: string;
  portals: string[];
}

export interface EditorStats {
  objects: number;
  npcs: number;
  portals: number;
  drawCallsTotal: number;
  drawCallsMaxCell: number;
  drawCallsAvgCell: number;
  cells: number;
}

export interface EditorHost {
  readonly catalog: Catalog;
  readonly catalogSource: 'spiel' | 'fallback';
  textureSetNames(): string[];
  getMap(): GameMap;
  getSelection(): Selection | null;
  /** Alle ausgewählten Einträge (Mehrfachauswahl), primäre Auswahl zuerst. */
  getSelectionSet(): Selection[];
  /** Strg-/Shift+Klick in einer Liste: Auswahl hinzufügen/herausnehmen. */
  selectToggle(sel: Selection): void;
  gebiete(): GebietInfo[];
  placementLabel(): string | null;
  startPlacement(type: string): void;
  startNpcPlacement(): void;
  startPortalPlacement(): void;
  startSpawnPlacement(): void;
  startLineTool(kind: 'path' | 'river'): void;
  startGroundPaint(kind: GroundPaint['kind'], r: number): void;
  /** Terraforming-Pinsel aktivieren / Regler live übernehmen. */
  startSculpt(settings: SculptSettings): void;
  updateSculpt(settings: SculptSettings): void;
  /** „▶ Texturen anpassen (Go)“: Splat/Boden-Blend + Wege/Fluss-Linien neu zeichnen. */
  applyTextures(): number;
  /** Höhe unter der Maus oder null (Zielhöhe übernehmen). */
  mouseHeight(): number | null;
  updatePath(id: string, patch: Partial<MapPath>): void;
  updateRiver(id: string, patch: Partial<MapRiver>): void;
  shiftRiverWater(id: string, delta: number): void;
  updateFlora(density: number): void;
  mapIds(): string[];
  select(sel: Selection | null, fly?: boolean): void;
  updateObject(id: string, patch: Partial<MapObject>): void;
  updateNpc(id: string, patch: Partial<MapNpc>): void;
  updatePortal(id: string, patch: Partial<MapPortal>): void;
  updateSpawn(patch: Partial<GameMap['spawn']>): void;
  updateMapSettings(patch: Partial<Pick<GameMap, 'id' | 'name' | 'size'>>): void;
  updateTerrain(patch: Partial<GameMap['terrain']>): void;
  deleteSelection(): void;
  duplicateSelection(): void;
  /** Werkzeugleiste (v1.1.6): Werkzeug-Modi + Zwischenablage + Skalieren. */
  getToolMode(): ToolMode;
  setToolMode(mode: ToolMode): void;
  copySelection(): number;
  pasteClipboard(): number;
  hasClipboard(): boolean;
  scaleSelection(faktor: number): void;
  groundSelection(): void;
  focusSelection(): void;
  loadBuiltin(id: string): void;
  newMap(): void;
  openFile(file: File): void;
  saveDownload(): void;
  testInGame(): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  setSnap(mode: SnapMode): void;
  getSnap(): SnapMode;
  setToggle(name: 'grid' | 'labels' | 'shadow', on: boolean): void;
  addFlattenZone(): void;
  removeFlattenZone(index: number): void;
  groundAllObjects(): void;
  randomizeSeed(): void;
  discardDraft(): void;
  portalTargets(): PortalTargetInfo[];
  validation(): { errors: string[]; warnings: string[] };
  /** Ausführlicher Prüf-Bericht mit Sprungzielen (Klick in der Liste). */
  validationReport(): ValidationIssue[];
  stats(): EditorStats;
  /** Kamera zu einem Weltpunkt fliegen (Minimap-/Statistik-Klick). */
  flyToPoint(x: number, z: number, radius?: number): void;
  /** Aktuelles Kamera-Ziel + Abstand (Minimap-Marke). */
  cameraView(): { x: number; z: number; radius: number };
  /** Bodenhöhe an einem Punkt (Eigenschaften: absolute Höhe). */
  groundHeightAt(x: number, z: number): number;
  /** Objekte exakt auf den Boden setzen (Y-Offset 0), ein Undo-Schritt. */
  groundObjects(ids: string[]): void;
  /** Tag/Nacht-Vorschau: Uhrzeit 0–24 oder null = Standardlicht. Nur Editor. */
  setDayPreview(hour: number | null): void;
}

const NPC_KINDS: { value: MapNpc['kind']; label: string }[] = [
  { value: 'haendler', label: 'Händler' },
  { value: 'questgeber', label: 'Questgeber' },
  { value: 'wache', label: 'Wache' },
  { value: 'gegner', label: 'Gegner' },
  { value: 'tier', label: 'Tier' },
];

export function npcKindLabel(kind: string): string {
  return NPC_KINDS.find((k) => k.value === kind)?.label ?? kind;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
}
function fmt(n: number, digits = 1): string {
  return n.toFixed(digits).replace('.', ',');
}
function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Element #${id} fehlt in editor.html`);
  return node as T;
}

export class Panels {
  private catalogSearch = '';
  /** Aktiver Kategorie-Filter ('fav'/'recent' = Favoriten/Zuletzt, '' = alle).
   *  Standard Gebäude statt Alle – kein stundenlanges Scrollen (Ronny). */
  private catalogCategory = 'Gebäude';
  private catalogFavs = new Set<string>(JSON.parse(localStorage.getItem('auralis-editor-favs') ?? '[]') as string[]);
  private catalogRecent: string[] = JSON.parse(localStorage.getItem('auralis-editor-recent') ?? '[]') as string[];
  private listSearch = '';
  private listFilter: 'all' | 'object' | 'npc' | 'portal' = 'all';
  private toastTimer: number | undefined;
  /** Minimap: statische Ebene wird zwischengespeichert, Kamera/Auswahl darüber. */
  private minimapBase: HTMLCanvasElement | null = null;
  private minimapCollapsed = false;
  /** Prüf-Bericht-Filter: alle / nur Fehler / nur Warnungen. */
  private validationFilter: 'all' | 'error' | 'warning' = 'all';
  /** Tag/Nacht-Vorschau: null = Standardlicht, sonst Uhrzeit 0–24. */
  private dayHour: number | null = null;

  constructor(private readonly host: EditorHost) {
    this.buildGebiete();
    this.buildMinimap();
    this.buildDayPreview();
    this.buildCatalogTab();
    this.buildLandscapeTab();
    this.buildObjectsTab();
    this.buildActorsTab();
    this.wireTopbar();
    this.wireToolbar();
    this.wireTabsAndCollapse();
  }

  // ---------------------------------------------------------------- Topbar
  private wireTopbar(): void {
    el<HTMLSelectElement>('map-select').addEventListener('change', (e) => {
      const value = (e.target as HTMLSelectElement).value;
      if (value && value !== '__current') this.host.loadBuiltin(value);
    });
    el('btn-new').addEventListener('click', () => this.host.newMap());
    el('btn-open').addEventListener('click', () => el<HTMLInputElement>('file-input').click());
    el<HTMLInputElement>('file-input').addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      const file = input.files?.[0];
      if (file) this.host.openFile(file);
      input.value = '';
    });
    el('btn-save').addEventListener('click', () => this.host.saveDownload());
    el('btn-test').addEventListener('click', () => this.host.testInGame());
    el('btn-undo').addEventListener('click', () => this.host.undo());
    el('btn-redo').addEventListener('click', () => this.host.redo());
    el('snap-segmented').addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-snap]');
      if (btn) this.host.setSnap(Number(btn.dataset.snap) as SnapMode);
    });
    el<HTMLInputElement>('toggle-grid').addEventListener('change', (e) =>
      this.host.setToggle('grid', (e.target as HTMLInputElement).checked));
    el<HTMLInputElement>('toggle-labels').addEventListener('change', (e) =>
      this.host.setToggle('labels', (e.target as HTMLInputElement).checked));
    el<HTMLInputElement>('toggle-shadow').addEventListener('change', (e) =>
      this.host.setToggle('shadow', (e.target as HTMLInputElement).checked));
    el('btn-help').addEventListener('click', () => { el('help-overlay').hidden = false; });
    el('help-close').addEventListener('click', () => { el('help-overlay').hidden = true; });
    el('help-overlay').addEventListener('click', (e) => {
      if (e.target === el('help-overlay')) el('help-overlay').hidden = true;
    });
  }

  /** Zusätzliche Werkzeugleiste (v1.1.6, editor.html #toolbar). */
  private wireToolbar(): void {
    // v1.2.1: Falls editor.html aus dem Cache älter ist als das JS
    // (fehlende #toolbar ließ den Editor-Start scheitern), Leiste
    // selbst erzeugen statt abzustürzen.
    if (!document.getElementById('toolbar')) {
      const tpl = document.createElement('template');
      tpl.innerHTML = `<nav id="toolbar" aria-label="Werkzeugleiste">
      <div class="toolbar-group" role="group" aria-label="Werkzeug">
        <button class="tool-btn active" data-tool="auswahl" title="Auswahl (Taste 1): Klick wählt aus, Ziehen verschiebt, Ziehen ins Leere dreht die Kamera"><span class="tool-icon">⌖</span><span class="tool-label">Auswahl</span></button>
        <button class="tool-btn" data-tool="verschieben" title="Verschieben (Taste 2): Ziehen – auch ins Leere – verschiebt die Auswahl, Snap gilt"><span class="tool-icon">✥</span><span class="tool-label">Verschieben</span></button>
        <button class="tool-btn" data-tool="drehen" title="Drehen (Taste 3): links/rechts ziehen dreht die Auswahl, Snap = 15°-Schritte, Shift = fein"><span class="tool-icon">⟳</span><span class="tool-label">Drehen</span></button>
        <button class="tool-btn" data-tool="skalieren" title="Skalieren (Taste 4): hoch/runter ziehen skaliert Objekte 0,1–3×, Snap = 0,05-Schritte"><span class="tool-icon">⤢</span><span class="tool-label">Skalieren</span></button>
      </div>
      <div class="toolbar-sep"></div>
      <div class="toolbar-group" role="group" aria-label="Bearbeiten">
        <button class="tool-btn" data-action="copy" title="Kopieren (Strg+C) – geht auch auf einer anderen Map"><span class="tool-icon">⧉</span><span class="tool-label">Kopieren</span></button>
        <button class="tool-btn" data-action="paste" title="Einfügen (Strg+V) – neue IDs, Versatz wächst bei jedem Einfügen"><span class="tool-icon">⎗</span><span class="tool-label">Einfügen</span></button>
        <button class="tool-btn" data-action="duplicate" title="Duplizieren (Strg+D) – Kopie mit 3 m Versatz, wird ausgewählt"><span class="tool-icon">❐</span><span class="tool-label">Duplizieren</span></button>
        <button class="tool-btn tool-danger" data-action="delete" title="Löschen (Entf) – Strg+Z holt es zurück"><span class="tool-icon">🗑</span><span class="tool-label">Löschen</span></button>
        <button class="tool-btn" data-action="undo" title="Rückgängig (Strg+Z)"><span class="tool-icon">↶</span><span class="tool-label">Rückgängig</span></button>
        <button class="tool-btn" data-action="redo" title="Wiederholen (Strg+Y)"><span class="tool-icon">↷</span><span class="tool-label">Wiederholen</span></button>
      </div>
      <div class="toolbar-sep"></div>
      <div class="toolbar-group" role="group" aria-label="Auswahl-Aktionen">
        <button class="tool-btn" data-action="ground" title="Auf Boden (Taste H): Y-Offset der ausgewählten Objekte auf 0 setzen"><span class="tool-icon">⤓</span><span class="tool-label">Auf Boden</span></button>
        <button class="tool-btn" data-action="focus" title="Zur Auswahl fliegen (Taste F)"><span class="tool-icon">◎</span><span class="tool-label">Fokus</span></button>
        <button class="tool-btn" data-action="scale-down" title="Größe −10 % (ausgewählte Objekte, 0,1–3×)"><span class="tool-icon">−</span><span class="tool-label">Größe</span></button>
        <button class="tool-btn" data-action="scale-up" title="Größe +10 % (ausgewählte Objekte, 0,1–3×)"><span class="tool-icon">+</span><span class="tool-label">Größe</span></button>
      </div>
      <div class="toolbar-sep"></div>
      <div class="toolbar-group" role="group" aria-label="Map">
        <button class="tool-btn" data-action="snap" title="Snap wechseln (Taste G): 4 m / 2 m / 1 m / 0,25 m / aus"><span class="tool-icon">⊞</span><span class="tool-label" id="toolbar-snap-label">Snap 1 m</span></button>
        <button class="tool-btn" data-action="minimap" title="Minimap ein-/ausklappen (Taste M)"><span class="tool-icon">🗺</span><span class="tool-label">Karte</span></button>
        <button class="tool-btn" data-action="validation" title="Prüfung: Bericht rechts öffnen und neu erstellen (schwebende Objekte, doppelte IDs, Portale ohne Ziel …)"><span class="tool-icon">✓</span><span class="tool-label">Prüfung</span></button>
        <button class="tool-btn" data-action="test" title="Entwurf speichern und im Spiel testen"><span class="tool-icon">▶</span><span class="tool-label">Testen</span></button>
        <button class="tool-btn" data-action="publish" title="Aktuelle Map online veröffentlichen (Anmeldung + Freigabe nötig)"><span class="tool-icon">☁</span><span class="tool-label">Online</span></button>
      </div>
    </nav>`;
      document.getElementById('app')?.appendChild(tpl.content);
    }
    const bar = el('toolbar');
    bar.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.tool-btn');
      if (!btn || btn.disabled) return;
      if (btn.dataset.tool) {
        this.host.setToolMode(btn.dataset.tool as ToolMode);
        return;
      }
      switch (btn.dataset.action) {
        case 'copy': this.host.copySelection(); break;
        case 'paste': this.host.pasteClipboard(); break;
        case 'duplicate': this.host.duplicateSelection(); break;
        case 'delete': this.host.deleteSelection(); break;
        case 'undo': this.host.undo(); break;
        case 'redo': this.host.redo(); break;
        case 'ground': this.host.groundSelection(); break;
        case 'focus': this.host.focusSelection(); break;
        case 'scale-down': this.host.scaleSelection(0.9); break;
        case 'scale-up': this.host.scaleSelection(1.1); break;
        case 'snap': {
          const steps: SnapMode[] = [4, 2, 1, 0.25, 0];
          const index = steps.indexOf(this.host.getSnap());
          this.host.setSnap(steps[(index + 1) % steps.length]);
          break;
        }
        case 'minimap': this.toggleMinimap(); break;
        case 'validation': {
          // Rechtes Panel öffnen, Bericht neu erstellen, dorthin scrollen.
          const panel = el('panel-right');
          if (panel.classList.contains('collapsed')) el('collapse-right').click();
          this.refreshValidationStats();
          const section = el('validation-section');
          section.scrollIntoView({ behavior: 'smooth', block: 'start' });
          const v = this.host.validation();
          this.toast(v.errors.length + v.warnings.length === 0
            ? '✓ Prüfung: keine Fehler, keine Warnungen.'
            : `Prüfung: ${v.errors.length} Fehler, ${v.warnings.length} Warnungen – Bericht rechts, Klick springt dorthin.`);
          break;
        }
        case 'test': this.host.testInGame(); break;
        case 'publish': el<HTMLButtonElement>('btn-publish').click(); break;
        default: break;
      }
      this.refreshToolbar();
    });
    this.refreshToolbar();
  }

  /** Aktive/deaktivierte Zustände der Werkzeugleiste (Auswahl, Verlauf …). */
  refreshToolbar(): void {
    const bar = document.getElementById('toolbar');
    if (!bar) return;
    const tool = this.host.getToolMode();
    const selection = this.host.getSelectionSet();
    const hasSelection = selection.length > 0;
    const hasObject = selection.some((s) => s.kind === 'object');
    const copyable = selection.some((s) => s.kind !== 'spawn' && s.kind !== 'path' && s.kind !== 'river');
    const deletable = selection.some((s) => s.kind !== 'spawn');
    for (const btn of bar.querySelectorAll<HTMLButtonElement>('.tool-btn')) {
      if (btn.dataset.tool) {
        btn.classList.toggle('active', btn.dataset.tool === tool);
        continue;
      }
      switch (btn.dataset.action) {
        case 'copy': case 'duplicate': btn.disabled = !copyable; break;
        case 'paste': btn.disabled = !this.host.hasClipboard(); break;
        case 'delete': btn.disabled = !deletable; break;
        case 'undo': btn.disabled = !this.host.canUndo(); break;
        case 'redo': btn.disabled = !this.host.canRedo(); break;
        case 'ground': case 'scale-down': case 'scale-up': btn.disabled = !hasObject; break;
        case 'focus': btn.disabled = !hasSelection; break;
        case 'minimap': btn.classList.toggle('active', !this.minimapCollapsed); break;
        case 'snap': btn.classList.toggle('active', this.host.getSnap() > 0); break;
        default: break;
      }
    }
    const snapLabel = document.getElementById('toolbar-snap-label');
    if (snapLabel) {
      const snap = this.host.getSnap();
      snapLabel.textContent = snap === 0 ? 'Snap aus' : `Snap ${String(snap).replace('.', ',')} m`;
    }
  }

  private wireTabsAndCollapse(): void {
    el('left-tabs').addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-tab]');
      if (!btn) return;
      for (const b of el('left-tabs').querySelectorAll('button')) b.classList.toggle('active', b === btn);
      for (const page of document.querySelectorAll('.tab-page')) {
        page.classList.toggle('active', page.id === `tab-${btn.dataset.tab}`);
      }
    });
    el('collapse-left').addEventListener('click', () => {
      const panel = el('panel-left');
      panel.classList.toggle('collapsed');
      document.body.classList.toggle('left-collapsed', panel.classList.contains('collapsed'));
      el('collapse-left').textContent = panel.classList.contains('collapsed') ? '›' : '‹';
    });
    el('collapse-right').addEventListener('click', () => {
      const panel = el('panel-right');
      panel.classList.toggle('collapsed');
      document.body.classList.toggle('right-collapsed', panel.classList.contains('collapsed'));
      el('collapse-right').textContent = panel.classList.contains('collapsed') ? '‹' : '›';
    });
  }

  setMapSelect(currentId: string, currentName: string, builtinAvailable: Record<string, boolean>): void {
    const select = el<HTMLSelectElement>('map-select');
    const options: { value: string; label: string }[] = this.host.mapIds().map((id) => ({
      value: id,
      label: builtinAvailable[id]
        ? (id === 'welt' ? 'Eine Welt (Grauwacht · Eichenwald · Salzbucht)' : 'Keller der Taverne (Dungeon)')
        : `${id} (Platzhalter)`,
    }));
    if (!options.some((o) => o.value === currentId)) {
      options.unshift({ value: '__current', label: `${currentName} (${currentId})` });
    }
    select.innerHTML = options
      .map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`)
      .join('');
    select.value = options.some((o) => o.value === currentId) ? currentId : '__current';
    this.refreshGebiete();
  }

  // ---------------------------------------------------------------- Gebiete
  private buildGebiete(): void {
    const section = el('gebiete-section');
    section.innerHTML = `
      <h2>Eine Welt + Dungeon</h2>
      <p class="hint">Eigenes Menü: Region anklicken fliegt in der einen Welt dorthin,
      Dungeon anklicken lädt seine eigene Map. Objekte/Landschaft/Liste/NPC sind
      die anderen Reiter oben.</p>
      <div id="gebiete-list" class="gebiete-grid"></div>
      <div id="map-stand">Map-Stand wird geprüft …</div>`;
  }

  /** Sichtbare Gebiete-/Dungeon-Liste links oben; Klick lädt die Map. */
  refreshGebiete(): void {
    const container = document.getElementById('gebiete-list');
    if (!container) return;
    container.innerHTML = this.host.gebiete().map((g) => `
      <button class="gebiet-card ${g.active ? 'active' : ''}" data-gebiet="${esc(g.id)}"
        title="${esc(g.label)} (${esc(g.art)}) – Klick fliegt dorthin${g.beschreibung ? ` – ${esc(g.beschreibung)}` : ''}${g.hasDraft ? ' · lokaler Entwurf vorhanden' : ''}${g.available ? '' : ' · Map-Datei fehlt noch, Platzhalter'}">
        <span class="gebiet-name">${esc(g.label)}</span>
        <span class="gebiet-meta">${esc(g.art)}${g.objectCount !== null ? ` · ${g.objectCount} Objekte` : ''}${g.hasDraft ? ' · Entwurf' : ''}${g.available ? '' : ' · Platzhalter'}</span>
      </button>`).join('');
    for (const btn of container.querySelectorAll<HTMLButtonElement>('[data-gebiet]')) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.gebiet;
        if (id) this.host.loadBuiltin(id);
      });
    }
  }

  refreshTopbarState(): void {
    this.refreshToolbar();
    el<HTMLButtonElement>('btn-undo').disabled = !this.host.canUndo();
    el<HTMLButtonElement>('btn-redo').disabled = !this.host.canRedo();
    const snap = this.host.getSnap();
    for (const btn of el('snap-segmented').querySelectorAll<HTMLButtonElement>('button')) {
      btn.classList.toggle('active', Number(btn.dataset.snap) === snap);
    }
  }

  // ---------------------------------------------------------------- Minimap
  private buildMinimap(): void {
    const section = el('minimap-section');
    section.innerHTML = `
      <div class="section-head">
        <h2>Karte</h2>
        <button class="btn btn-small" id="minimap-toggle" title="Karte ein-/ausklappen (M)">Einklappen</button>
      </div>
      <div id="minimap-body">
        <canvas id="minimap-canvas" width="288" height="288"
          title="Klick: Kamera fliegt dorthin. Klick nahe einem Eintrag wählt ihn aus."></canvas>
        <div class="minimap-readout" id="minimap-readout">Klick auf die Karte fliegt die Kamera dorthin.</div>
        <div class="minimap-legend">
          <span><i class="legend-dot" style="background:#e8b34b"></i>Objekte</span>
          <span><i class="legend-dot" style="background:#3ec6b8"></i>NPCs</span>
          <span><i class="legend-dot" style="background:#ffd75e"></i>Questgeber</span>
          <span><i class="legend-dot" style="background:#ff8c3a"></i>Ereignis-Orte</span>
          <span><i class="legend-dot" style="background:#b07fe8"></i>Portale</span>
          <span><i class="legend-dot" style="background:#57c785"></i>Spawn</span>
          <span><i class="legend-dot" style="background:#fff"></i>Kamera</span>
        </div>
        <div class="btn-row">
          <button class="btn" id="minimap-whole">Ganze Map</button>
          <button class="btn" id="minimap-spawn">Zum Spawn</button>
          <button class="btn" id="minimap-selection">Zur Auswahl</button>
        </div>
      </div>`;
    el('minimap-toggle').addEventListener('click', () => this.toggleMinimap());
    el('minimap-whole').addEventListener('click', () => {
      const map = this.host.getMap();
      this.host.flyToPoint(0, 0, Math.max(60, map.size * 0.62));
    });
    el('minimap-spawn').addEventListener('click', () => {
      const map = this.host.getMap();
      this.host.select({ kind: 'spawn', id: 'spawn' }, true);
      this.host.flyToPoint(map.spawn.x, map.spawn.z, 55);
    });
    el('minimap-selection').addEventListener('click', () => this.host.focusSelection());
    const canvas = el<HTMLCanvasElement>('minimap-canvas');
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const map = this.host.getMap();
      const world = minimapToWorld(map, canvas.width, canvas.height, px, py);
      const near = this.nearestOnMinimap(world.x, world.z);
      if (near) {
        this.host.select(near, true);
      } else {
        this.host.flyToPoint(world.x, world.z);
      }
      this.refreshMinimap();
    });
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const map = this.host.getMap();
      const world = minimapToWorld(map, canvas.width, canvas.height, px, py);
      const readout = document.getElementById('minimap-readout');
      if (readout) {
        readout.textContent = `x ${fmt(world.x, 0)} · z ${fmt(world.z, 0)} · Höhe ${fmt(this.host.groundHeightAt(world.x, world.z))} m – Klick fliegt hin`;
      }
    });
  }

  /** Nächster Eintrag zum Karten-Klick (Portale/NPCs/Spawn vor Objekten). */
  private nearestOnMinimap(x: number, z: number): Selection | null {
    const map = this.host.getMap();
    const threshold = Math.max(14, map.size * 0.018);
    let best: Selection | null = null;
    let bestDist = threshold;
    const consider = (sel: Selection, ex: number, ez: number, bonus: number): void => {
      const d = Math.hypot(ex - x, ez - z) - bonus;
      if (d < bestDist) { bestDist = d; best = sel; }
    };
    consider({ kind: 'spawn', id: 'spawn' }, map.spawn.x, map.spawn.z, threshold * 0.4);
    for (const portal of map.portals) consider({ kind: 'portal', id: portal.id }, portal.x, portal.z, threshold * 0.35);
    for (const npc of map.npcs) consider({ kind: 'npc', id: npc.id }, npc.x, npc.z, threshold * 0.2);
    for (const o of map.objects) consider({ kind: 'object', id: o.id }, o.x, o.z, 0);
    return best;
  }

  toggleMinimap(): void {
    this.minimapCollapsed = !this.minimapCollapsed;
    const body = document.getElementById('minimap-body');
    if (body) body.hidden = this.minimapCollapsed;
    const btn = document.getElementById('minimap-toggle');
    if (btn) btn.textContent = this.minimapCollapsed ? 'Ausklappen' : 'Einklappen';
    if (!this.minimapCollapsed) this.refreshMinimap();
    this.refreshToolbar();
  }

  /** Statische Karten-Ebene neu zeichnen (nach Map-Änderungen). */
  refreshMinimap(): void {
    const canvas = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (!canvas || this.minimapCollapsed) return;
    if (!this.minimapBase) this.minimapBase = document.createElement('canvas');
    this.minimapBase.width = canvas.width;
    this.minimapBase.height = canvas.height;
    const baseCtx = this.minimapBase.getContext('2d');
    if (!baseCtx) return;
    drawMinimapBase(
      baseCtx, this.host.getMap(), this.host.catalog,
      canvas.width, canvas.height,
      (x, z) => this.host.groundHeightAt(x, z),
    );
    this.paintMinimap();
  }

  /** Nur Kamera-Marke + Auswahl-Ring nachführen (billig, im Sekundentakt). */
  updateMinimapCamera(): void {
    if (this.minimapCollapsed || !this.minimapBase) return;
    this.paintMinimap();
  }

  private paintMinimap(): void {
    const canvas = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (!canvas || !this.minimapBase) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.minimapBase, 0, 0);
    const map = this.host.getMap();
    const view = this.host.cameraView();
    const sel = this.host.getSelection();
    let selectionPos: { x: number; z: number } | null = null;
    if (sel) {
      if (sel.kind === 'spawn') selectionPos = { x: map.spawn.x, z: map.spawn.z };
      else if (sel.kind === 'object') {
        const o = map.objects.find((v) => v.id === sel.id);
        if (o) selectionPos = { x: o.x, z: o.z };
      } else if (sel.kind === 'npc') {
        const n = map.npcs.find((v) => v.id === sel.id);
        if (n) selectionPos = { x: n.x, z: n.z };
      } else if (sel.kind === 'portal') {
        const portal = map.portals.find((v) => v.id === sel.id);
        if (portal) selectionPos = { x: portal.x, z: portal.z };
      }
    }
    drawMinimapOverlay(ctx, map, canvas.width, canvas.height, {
      camX: view.x, camZ: view.z, camRadius: view.radius, selection: sel,
    }, selectionPos);
  }

  // ---------------------------------------------------------------- Tag/Nacht-Vorschau
  private buildDayPreview(): void {
    const section = el('day-section');
    section.innerHTML = `
      <h2>Tag / Nacht – Vorschau</h2>
      <div class="day-readout" id="day-readout">Standardlicht (wie bisher)</div>
      <input type="range" id="day-slider" min="0" max="24" step="0.25" value="12"
        title="Uhrzeit der Vorschau (nur Editor, wird nicht gespeichert)" />
      <div class="day-scale"><span>0 Uhr</span><span>6</span><span>12</span><span>18</span><span>24 Uhr</span></div>
      <div class="btn-row day-buttons">
        <button class="btn" data-day="0">🌙 Nacht</button>
        <button class="btn" data-day="7">🌅 Morgen</button>
        <button class="btn" data-day="12.5">☀ Mittag</button>
        <button class="btn" data-day="19.5">🌇 Abend</button>
        <button class="btn" data-day="standard">Standard</button>
      </div>
      <p class="hint">Nur Vorschau im Editor: Licht und Himmel ändern sich,
      die Map bleibt unverändert, kein Sound. „Standard“ stellt das
      normale Editor-Licht wieder her.</p>`;
    const slider = el<HTMLInputElement>('day-slider');
    slider.addEventListener('input', () => this.applyDayPreview(Number(slider.value)));
    for (const btn of section.querySelectorAll<HTMLButtonElement>('[data-day]')) {
      btn.addEventListener('click', () => {
        if (btn.dataset.day === 'standard') {
          this.dayHour = null;
          this.host.setDayPreview(null);
          this.refreshDayReadout();
          this.markDayButtons();
        } else {
          const hour = Number(btn.dataset.day);
          slider.value = String(hour);
          this.applyDayPreview(hour);
        }
      });
    }
  }

  private applyDayPreview(hour: number): void {
    this.dayHour = hour;
    this.host.setDayPreview(hour);
    this.refreshDayReadout();
    this.markDayButtons();
  }

  private refreshDayReadout(): void {
    const readout = document.getElementById('day-readout');
    if (!readout) return;
    if (this.dayHour === null) {
      readout.textContent = 'Standardlicht (wie bisher)';
      return;
    }
    const h = Math.floor(this.dayHour);
    const m = Math.round((this.dayHour - h) * 60);
    const phase = this.dayHour < 5 || this.dayHour >= 22 ? 'Nacht'
      : this.dayHour < 8 ? 'Morgen'
        : this.dayHour < 11 ? 'Vormittag'
          : this.dayHour < 15 ? 'Mittag'
            : this.dayHour < 18 ? 'Nachmittag'
              : this.dayHour < 20.5 ? 'Abend' : 'Dämmerung';
    readout.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} Uhr · ${phase} (Vorschau)`;
  }

  private markDayButtons(): void {
    const section = document.getElementById('day-section');
    if (!section) return;
    for (const btn of section.querySelectorAll<HTMLButtonElement>('[data-day]')) {
      const active = btn.dataset.day === 'standard'
        ? this.dayHour === null
        : this.dayHour !== null && Number(btn.dataset.day) === this.dayHour;
      btn.classList.toggle('active', active);
    }
  }

  // ---------------------------------------------------------------- Katalog
  private buildCatalogTab(): void {
    const tab = el('tab-catalog');
    tab.innerHTML = `
      <div id="catalog-source"></div>
      <div class="search-row"><input type="search" id="catalog-search" placeholder="Typ suchen … (z. B. Haus, Baum)" /></div>
      <div class="chips" id="catalog-chips"></div>
      <div id="catalog-list"></div>
      <p class="hint">Typ anklicken = Platzier-Modus. In der Welt klicken setzt das Objekt auf die Bodenhöhe.
      <b>Shift+Klick</b> setzt mehrfach, <b>R</b> dreht die Vorschau, <b>ESC</b> bricht ab.</p>`;
    el<HTMLInputElement>('catalog-search').addEventListener('input', (e) => {
      this.catalogSearch = (e.target as HTMLInputElement).value.trim().toLowerCase();
      this.refreshCatalog();
    });
  }

  // ---------------------------------------------------------------- Landschaft (eigener Tab)
  private buildLandscapeTab(): void {
    const tab = el('tab-landscape');
    tab.innerHTML = `
      <div class="landscape-tools">
        <h3>⛰ Terraforming</h3>
        <div class="btn-row" id="sculpt-modes">
          <button class="btn" data-sculpt="heben">⬆ Heben</button>
          <button class="btn" data-sculpt="senken">⬇ Senken</button>
          <button class="btn" data-sculpt="glaetten">〰 Glätten</button>
        </div>
        <div class="btn-row">
          <button class="btn" data-sculpt="einebnen">▬ Einebnen</button>
          <button class="btn" data-sculpt="berg">🏔 Berg</button>
          <button class="btn" data-sculpt="tal">🕳 Tal</button>
        </div>
        <p class="hint">Pinsel wählen, dann in der Welt <b>ziehen = malen</b> (Halten verstärkt,
        <b>Shift</b> kehrt Heben/Senken um, <b>ESC</b> = fertig). Erst in Ruhe formen –
        Boden-Texturen sowie Wege/Fluss-Linien werden erst mit
        <b>▶ Texturen anpassen (Go)</b> unten neu gezeichnet (kein Hänger beim Malen).</p>
        <div class="btn-row">
          <label style="flex:1">Radius <span id="sculpt-radius-wert">28 m</span>
            <input type="range" id="sculpt-radius" min="6" max="90" step="2" value="28" /></label>
        </div>
        <div class="btn-row">
          <label style="flex:1">Stärke <span id="sculpt-strength-wert">45 %</span>
            <input type="range" id="sculpt-strength" min="5" max="100" step="5" value="45" /></label>
        </div>
        <div class="btn-row">
          <label style="flex:1">Zielhöhe Einebnen (m)
            <input type="number" id="sculpt-target" step="0.5" placeholder="Startpunkt" /></label>
          <button class="btn" id="btn-sculpt-target-mouse" title="Höhe unter der Maus als Zielhöhe übernehmen">📍 Maus-Höhe</button>
        </div>
        <p class="hint">Zielhöhe leer = Höhe am Startpunkt des Strichs wird die Ebene.</p>
        <label class="hint" style="display:block">
          <input type="checkbox" id="sculpt-ground" />
          Betroffene Objekte auf den Boden setzen (Höhen-Offset zurücksetzen)
        </label>
      </div>
      <div class="landscape-tools">
        <h3>🎨 Boden-Texturen</h3>
        <button class="btn btn-block" id="btn-apply-textures" disabled
          title="Boden-Blend (Splat) sowie Wege/Fluss-Linien an die neue Landschaft anpassen">▶ Texturen anpassen (Go)</button>
        <p class="hint" id="textures-hint">Terraformen und Boden malen läuft ohne Hänger:
        erst formen/malen, dann hier <b>Go</b> drücken – erst dann werden Boden-Blend
        sowie Wege/Fluss-Linien neu gezeichnet.</p>
      </div>
      <div class="landscape-tools">
        <h3>Wege &amp; Flüsse</h3>
        <div class="btn-row">
          <button class="btn" id="btn-tool-path">🛤 Weg malen</button>
          <button class="btn" id="btn-tool-river">🌊 Fluss setzen</button>
        </div>
        <p class="hint">Punkte in der Welt klicken, <b>Enter</b> = fertig. Wege glätten das Terrain,
        Flüsse graben ein Bett mit Wasser. Übergänge zum Umfeld entstehen automatisch weich.
        Brücken stehen im Katalog unter Deko: Holzbrücke/Steinbrücke (begehbar) längs über den Fluss setzen, Mitte über dem Wasser – Deck, Geländer und Rampen sind im Spiel begehbar.</p>
        <div class="btn-row">
          <select id="paint-kind" title="Boden-Art">
            <option value="gras">Gras</option><option value="moos">Moos/Waldboden</option>
            <option value="dirt">Erde</option><option value="sand">Sand</option>
            <option value="fels">Fels</option><option value="pflaster">Pflaster</option>
          </select>
          <select id="paint-radius" title="Pinsel-Radius">
            <option value="8">8 m</option><option value="16" selected>16 m</option>
            <option value="32">32 m</option><option value="56">56 m</option>
          </select>
          <button class="btn" id="btn-tool-paint">🖌 Boden malen</button>
        </div>
        <div id="line-list" class="list"></div>
      </div>
      <div class="landscape-tools">
        <h3>Flora</h3>
        <p class="hint">Automatische Flora (Gras, Büsche, Blumen) auf der ganzen Map.
        Einzelne Bäume/Büsche setzt du im Objekte-Tab unter „Natur“.</p>
        <div class="btn-row">
          <label>Dichte <input type="range" id="flora-range" min="0" max="2" step="0.1" value="1" /></label>
          <span id="flora-wert">1,0</span>
        </div>
      </div>
      <p class="hint">Terrain-Höhe/Seed stellst du rechts unter „Map-Einstellungen“ ein.</p>`;
    el('btn-apply-textures').addEventListener('click', () => this.host.applyTextures());
    el('btn-tool-path').addEventListener('click', () => this.host.startLineTool('path'));
    el('btn-tool-river').addEventListener('click', () => this.host.startLineTool('river'));
    el('btn-tool-paint').addEventListener('click', () => {
      const kind = el<HTMLSelectElement>('paint-kind').value as GroundPaint['kind'];
      const r = Number(el<HTMLSelectElement>('paint-radius').value) || 16;
      this.host.startGroundPaint(kind, r);
    });
    el<HTMLInputElement>('flora-range').addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      el('flora-wert').textContent = fmt(v);
      this.host.updateFlora(Math.max(0, Math.min(2, v)));
    });
    // Terraforming: Modus-Buttons aktivieren, Regler wirken live.
    const sculptSettings = (mode: SculptSettings['mode']): SculptSettings => {
      const targetRaw = el<HTMLInputElement>('sculpt-target').value.trim();
      const target = targetRaw === '' ? null : Number(targetRaw.replace(',', '.'));
      return {
        mode,
        radius: Number(el<HTMLInputElement>('sculpt-radius').value) || 28,
        strength: (Number(el<HTMLInputElement>('sculpt-strength').value) || 45) / 100,
        targetHeight: target !== null && Number.isFinite(target) ? target : null,
        groundAffected: el<HTMLInputElement>('sculpt-ground').checked,
      };
    };
    for (const btn of tab.querySelectorAll<HTMLButtonElement>('button[data-sculpt]')) {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.sculpt as SculptSettings['mode'];
        this.sculptMode = mode;
        this.host.startSculpt(sculptSettings(mode));
      });
    }
    const sculptRegler = (): void => {
      el('sculpt-radius-wert').textContent = `${el<HTMLInputElement>('sculpt-radius').value} m`;
      el('sculpt-strength-wert').textContent = `${el<HTMLInputElement>('sculpt-strength').value} %`;
      if (this.sculptMode) this.host.updateSculpt(sculptSettings(this.sculptMode));
    };
    for (const id of ['sculpt-radius', 'sculpt-strength', 'sculpt-target', 'sculpt-ground']) {
      el(id).addEventListener('input', sculptRegler);
      el(id).addEventListener('change', sculptRegler);
    }
    el('btn-sculpt-target-mouse').addEventListener('click', () => {
      const h = this.host.mouseHeight();
      if (h === null) {
        this.toast('Erst mit der Maus über die Welt fahren, dann übernehmen.');
        return;
      }
      el<HTMLInputElement>('sculpt-target').value = String(h);
      sculptRegler();
      this.toast(`Zielhöhe ${fmt(h)} m übernommen.`);
    });
  }

  /** Aktiver Terraforming-Modus (null = Pinsel aus), für Button-Markierung. */
  private sculptMode: SculptSettings['mode'] | null = null;

  /** Editor meldet Pinsel-Start/-Ende (ESC, Werkzeugwechsel) ans Panel. */
  syncSculptTool(mode: SculptSettings['mode'] | null): void {
    this.sculptMode = mode;
    const tab = document.getElementById('tab-landscape');
    if (!tab) return;
    for (const btn of tab.querySelectorAll<HTMLButtonElement>('button[data-sculpt]')) {
      btn.classList.toggle('active', btn.dataset.sculpt === mode);
    }
  }

  /** Puls-Animation des Go-Buttons, solange Texturen ausstehen. */
  private texturesPulse: Animation | null = null;

  /**
   * Dirty-Zustand der Boden-Texturen anzeigen: Go-Button wird aktiv und
   * pulsiert, Hinweis erklärt den ausstehenden Schritt. Nach Go (oder
   * Map-Wechsel/Undo mit Voll-Rebuild) wieder ruhig + deaktiviert.
   */
  syncTexturesDirty(dirty: boolean): void {
    const btn = document.getElementById('btn-apply-textures') as HTMLButtonElement | null;
    const hint = document.getElementById('textures-hint');
    if (!btn) return;
    btn.disabled = !dirty;
    btn.classList.toggle('btn-primary', dirty);
    btn.classList.toggle('active', dirty);
    if (hint) {
      hint.innerHTML = dirty
        ? '⚠ <b>Texturen noch nicht angepasst.</b> Landschaft/Boden ist geändert – '
          + 'jetzt <b>▶ Texturen anpassen (Go)</b> drücken, dann werden Boden-Blend '
          + 'sowie Wege/Fluss-Linien neu gezeichnet.'
        : 'Terraformen und Boden malen läuft ohne Hänger: erst formen/malen, '
          + 'dann hier <b>Go</b> drücken – erst dann werden Boden-Blend sowie '
          + 'Wege/Fluss-Linien neu gezeichnet.';
    }
    this.texturesPulse?.cancel();
    this.texturesPulse = null;
    if (dirty && typeof btn.animate === 'function') {
      // Nur Schatten pulsiert (kein transform: Button bleibt klickstabil).
      this.texturesPulse = btn.animate([
        { boxShadow: '0 0 0 0 rgba(224,168,60,0)' },
        { boxShadow: '0 0 0 7px rgba(224,168,60,0.35)' },
        { boxShadow: '0 0 0 0 rgba(224,168,60,0)' },
      ], { duration: 1100, iterations: Infinity, easing: 'ease-in-out' });
    }
  }


  refreshCatalog(): void {
    const scrollTop = el('tab-catalog').scrollTop;
    const lineList = document.getElementById('line-list');
    if (lineList) {
      const map = this.host.getMap();
      const rows = [
        ...(map.paths ?? []).map((pa) => ({
          kind: 'path' as const, id: pa.id, name: `🛤 ${pa.name}`,
          sub: `${pa.kind} · ${fmt(pa.width)} m breit · ${pa.points.length} Punkte`,
        })),
        ...(map.rivers ?? []).map((ri) => ({
          kind: 'river' as const, id: ri.id, name: `🌊 ${ri.name}`,
          sub: `${fmt(ri.width)} m breit · ${fmt(ri.depth)} m tief · ${ri.points.length} Punkte`,
        })),
      ];
      lineList.innerHTML = rows.length === 0
        ? '<div class="empty">Noch keine Wege/Flüsse auf dieser Map.</div>'
        : rows.map((r) => `
          <button class="list-row ${this.rowClass(r.kind, r.id)}" data-line-kind="${r.kind}" data-line-id="${esc(r.id)}">
            <span class="lr-main"><span class="lr-name">${esc(r.name)}</span>
            <span class="lr-sub">${esc(r.sub)}</span></span>
          </button>`).join('');
      for (const btn of lineList.querySelectorAll<HTMLButtonElement>('[data-line-id]')) {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.lineKind as 'path' | 'river';
          const id = btn.dataset.lineId;
          if (id) this.host.select({ kind, id }, true);
        });
      }
    }
    const source = el('catalog-source');
    const count = Object.keys(this.host.catalog).length;
    source.innerHTML = this.host.catalogSource === 'spiel'
      ? `<div class="notice ok">Spiel-Katalog geladen (${count} Typen).</div>`
      : `<div class="notice">Fallback-Katalog aktiv (${count} Typen) – <code>src/world/catalog.ts</code> vom Spiel-Strang fehlt noch. Platzieren geht trotzdem, die Map bleibt gültig.</div>`;

    // Kategorie-Chips mit Icon + Anzahl, Favoriten/Zuletzt vorn (Ronny:
    // Übersicht statt stundenlang scrollen). Suche wirkt zusätzlich.
    const ICONS: Record<string, string> = {
      fav: '★ Favoriten', recent: '↺ Zuletzt', '': 'Alle',
      'Gebäude': '🏠 Gebäude', Natur: '🌲 Natur', Hafen: '⚓ Hafen',
      Ruinen: '🏛 Ruinen', Deko: '🪑 Deko', Befestigung: '🧱 Befestigung',
      'PBR-Modelle': '📷 PBR-Modelle',
    };
    const counts = new Map<string, number>();
    for (const e of Object.values(this.host.catalog)) counts.set(e.kategorie, (counts.get(e.kategorie) ?? 0) + 1);
    const categories = [...counts.keys()].sort();
    if (this.catalogCategory && !['fav', 'recent'].includes(this.catalogCategory)
      && !categories.includes(this.catalogCategory)) this.catalogCategory = 'Gebäude';
    const chips = el('catalog-chips');
    chips.innerHTML = ['fav', 'recent', ...categories, ''].map((cat) => {
      const n = cat === 'fav' ? this.catalogFavs.size
        : cat === 'recent' ? this.catalogRecent.length
        : cat === '' ? count : (counts.get(cat) ?? 0);
      return `<button class="chip ${this.catalogCategory === cat ? 'active' : ''}" data-category="${esc(cat)}">
        ${ICONS[cat] ?? esc(cat)} <span class="chip-n">${n}</span>
      </button>`;
    }).join('');
    for (const btn of chips.querySelectorAll<HTMLButtonElement>('[data-category]')) {
      btn.addEventListener('click', () => {
        this.catalogCategory = btn.dataset.category ?? '';
        this.refreshCatalog();
      });
    }

    const placing = this.host.placementLabel();
    const byCategory = new Map<string, [string, Catalog[string]][]>();
    for (const [type, entry] of Object.entries(this.host.catalog)) {
      if (this.catalogCategory === 'fav' && !this.catalogFavs.has(type)) continue;
      if (this.catalogCategory === 'recent' && !this.catalogRecent.includes(type)) continue;
      if (this.catalogCategory && !['fav', 'recent'].includes(this.catalogCategory)
        && entry.kategorie !== this.catalogCategory) continue;
      if (this.catalogSearch) {
        const hay = `${type} ${entry.name} ${entry.kategorie}`.toLowerCase();
        if (!hay.includes(this.catalogSearch)) continue;
      }
      const list = byCategory.get(entry.kategorie) ?? [];
      list.push([type, entry]);
      byCategory.set(entry.kategorie, list);
    }
    const container = el('catalog-list');
    if (byCategory.size === 0) {
      container.innerHTML = '<div class="empty">Kein Typ gefunden.</div>';
      return;
    }
    if (this.catalogCategory === 'recent') {
      for (const items of byCategory.values()) {
        items.sort((a, b) => this.catalogRecent.indexOf(a[0]) - this.catalogRecent.indexOf(b[0]));
      }
    }
    container.innerHTML = [...byCategory.entries()].map(([cat, items]) => `
      <div class="catalog-cat">
        <h3>${esc(cat)} <span>${items.length}</span></h3>
        <div class="catalog-grid">
          ${items.map(([type, entry]) => `
            <button class="catalog-item ${placing === type ? 'active' : ''}" data-type="${esc(type)}"
              title="${esc(entry.name)} platzieren · Ø ${fmt(entry.radius * 2)} m · Höhe ${fmt(entry.hoehe)} m">
              <span class="ci-icon">${({ 'Gebäude': '🏠', Natur: '🌲', Hafen: '⚓', Ruinen: '🏛', Deko: '🪑', Befestigung: '🧱', 'PBR-Modelle': '📷' } as Record<string, string>)[cat] ?? '📦'}</span>
              <span class="ci-main"><span class="ci-name">${esc(entry.name)}</span>
              <span class="ci-meta">Ø ${fmt(entry.radius * 2)} m · ${fmt(entry.hoehe)} m</span></span>
              <span class="ci-fav ${this.catalogFavs.has(type) ? 'on' : ''}" data-fav="${esc(type)}" title="Favorit an/aus">${this.catalogFavs.has(type) ? '★' : '☆'}</span>
            </button>`).join('')}
        </div>
      </div>`).join('');
    for (const btn of container.querySelectorAll<HTMLButtonElement>('.catalog-item')) {
      btn.addEventListener('click', (e) => {
        const fav = (e.target as HTMLElement).closest<HTMLElement>('[data-fav]');
        if (fav?.dataset.fav) {
          const t = fav.dataset.fav;
          if (this.catalogFavs.has(t)) this.catalogFavs.delete(t); else this.catalogFavs.add(t);
          localStorage.setItem('auralis-editor-favs', JSON.stringify([...this.catalogFavs]));
          this.refreshCatalog();
          return;
        }
        const type = btn.dataset.type;
        if (type) {
          this.catalogRecent = [type, ...this.catalogRecent.filter((t) => t !== type)].slice(0, 12);
          localStorage.setItem('auralis-editor-recent', JSON.stringify(this.catalogRecent));
          this.host.startPlacement(type);
        }
      });
    }
    el('tab-catalog').scrollTop = scrollTop;
  }

  // ---------------------------------------------------------------- Objektliste
  private buildObjectsTab(): void {
    const tab = el('tab-objects');
    tab.innerHTML = `
      <div class="search-row"><input type="search" id="list-search" placeholder="Objekte, NPCs, Portale suchen …" /></div>
      <div class="chips" id="list-chips">
        <button class="chip active" data-filter="all">Alle</button>
        <button class="chip" data-filter="object">Objekte</button>
        <button class="chip" data-filter="npc">NPCs</button>
        <button class="chip" data-filter="portal">Portale</button>
      </div>
      <div id="entity-list" class="list"></div>
      <p class="hint" style="margin-top:10px">Klick = auswählen und hinfliegen.
      <b>Strg+Klick</b> oder <b>Shift+Klick</b> = zur Mehrfachauswahl hinzufügen/herausnehmen.
      <b>Strg+A</b> wählt alles, <b>ESC</b> hebt die Auswahl auf.</p>`;
    el<HTMLInputElement>('list-search').addEventListener('input', (e) => {
      this.listSearch = (e.target as HTMLInputElement).value.trim().toLowerCase();
      this.refreshList();
    });
    el('list-chips').addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-filter]');
      if (!btn) return;
      this.listFilter = btn.dataset.filter as typeof this.listFilter;
      for (const b of el('list-chips').querySelectorAll('.chip')) b.classList.toggle('active', b === btn);
      this.refreshList();
    });
  }

  /** CSS-Klassen einer Listen-Zeile: ausgewählt (Menge) + primär (gold). */
  private rowClass(kind: Selection['kind'], id: string): string {
    const primary = this.host.getSelection();
    const inSet = this.host.getSelectionSet().some((s) => s.kind === kind && s.id === id);
    if (!inSet) return '';
    return primary && primary.kind === kind && primary.id === id ? 'selected primary' : 'selected';
  }

  refreshList(): void {
    const scrollTop = el('tab-objects').scrollTop;
    const map = this.host.getMap();
    type Row = { kind: 'object' | 'npc' | 'portal' | 'path' | 'river'; id: string; name: string; sub: string; x: number; z: number };
    const rows: Row[] = [];
    if (this.listFilter === 'all' || this.listFilter === 'object') {
      for (const o of map.objects) {
        rows.push({
          kind: 'object', id: o.id,
          name: this.host.catalog[o.type]?.name ?? o.type,
          sub: `${o.type} · ${o.id}`, x: o.x, z: o.z,
        });
      }
    }
    if (this.listFilter === 'all' || this.listFilter === 'npc') {
      for (const n of map.npcs) {
        rows.push({ kind: 'npc', id: n.id, name: n.name, sub: `${npcKindLabel(n.kind)} · Stufe ${n.level}`, x: n.x, z: n.z });
      }
    }
    if (this.listFilter === 'all' || this.listFilter === 'portal') {
      for (const p of map.portals) {
        rows.push({
          kind: 'portal', id: p.id, name: p.label || 'Portal',
          sub: p.toPoint ? `Schnellreise → ${fmt(p.toPoint.x, 0)}, ${fmt(p.toPoint.z, 0)}` : `→ ${p.toMap} / ${p.toPortal ?? ''}`,
          x: p.x, z: p.z,
        });
      }
    }
    if (this.listFilter === 'all') {
      for (const pa of map.paths ?? []) {
        rows.push({ kind: 'path', id: pa.id, name: `🛤 ${pa.name}`, sub: `${pa.kind} · ${fmt(pa.width)} m`, x: pa.points[0]?.x ?? 0, z: pa.points[0]?.z ?? 0 });
      }
      for (const ri of map.rivers ?? []) {
        rows.push({ kind: 'river', id: ri.id, name: `🌊 ${ri.name}`, sub: `${fmt(ri.width)} m breit · ${fmt(ri.depth)} m tief`, x: ri.points[0]?.x ?? 0, z: ri.points[0]?.z ?? 0 });
      }
    }
    const filtered = this.listSearch
      ? rows.filter((r) => `${r.name} ${r.sub} ${r.id}`.toLowerCase().includes(this.listSearch))
      : rows;
    const container = el('entity-list');
    if (filtered.length === 0) {
      container.innerHTML = '<div class="empty">Nichts gefunden.</div>';
      return;
    }
    container.innerHTML = filtered.map((r) => `
      <button class="list-row ${this.rowClass(r.kind, r.id)}"
        data-kind="${r.kind}" data-id="${esc(r.id)}">
        <span class="kind-dot kind-${r.kind}"></span>
        <span class="lr-main"><span class="lr-name">${esc(r.name)}</span><span class="lr-sub">${esc(r.sub)}</span></span>
        <span class="lr-coord">${fmt(r.x, 0)}, ${fmt(r.z, 0)}</span>
      </button>`).join('');
    for (const btn of container.querySelectorAll<HTMLButtonElement>('.list-row')) {
      btn.addEventListener('click', (e) => {
        const kind = btn.dataset.kind as Row['kind'];
        const id = btn.dataset.id;
        if (!id) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) this.host.selectToggle({ kind, id });
        else this.host.select({ kind, id }, true);
      });
    }
    el('tab-objects').scrollTop = scrollTop;
  }

  // ---------------------------------------------------------------- NPC & Portale
  private buildActorsTab(): void {
    const tab = el('tab-actors');
    tab.innerHTML = `
      <h3>NPCs</h3>
      <button class="btn btn-block" id="btn-place-npc">NPC platzieren</button>
      <div id="npc-list" class="list" style="margin:10px 0 18px"></div>
      <h3>Portale &amp; Dungeons</h3>
      <div class="notice">Ein Dungeon ist eine <b>eigene Map</b>. Ein Portal zeigt immer <b>exakt auf ein Portal in der Ziel-Map</b> – dort kommt man heraus, und durch dasselbe Portal geht es zurück ans Einstiegsportal. In der Ziel-Map also ein Rück-Portal anlegen, dessen Ziel wieder dieses Portal hier ist.</div>
      <button class="btn btn-block" id="btn-place-portal">Portal platzieren</button>
      <div id="portal-list" class="list" style="margin:10px 0 18px"></div>
      <h3>Spawn-Punkt</h3>
      <button class="btn btn-block" id="btn-place-spawn">Spawn-Punkt setzen</button>
      <div id="spawn-info" style="margin-top:10px"></div>`;
    el('btn-place-npc').addEventListener('click', () => this.host.startNpcPlacement());
    el('btn-place-portal').addEventListener('click', () => this.host.startPortalPlacement());
    el('btn-place-spawn').addEventListener('click', () => this.host.startSpawnPlacement());
  }

  refreshActors(): void {
    const map = this.host.getMap();
    const npcList = el('npc-list');
    npcList.innerHTML = map.npcs.length === 0
      ? '<div class="empty">Noch keine NPCs.</div>'
      : map.npcs.map((n) => `
        <button class="list-row ${this.rowClass('npc', n.id)}" data-npc="${esc(n.id)}">
          <span class="kind-dot kind-npc"></span>
          <span class="lr-main"><span class="lr-name">${esc(n.name)}</span>
          <span class="lr-sub">${esc(npcKindLabel(n.kind))} · Stufe ${n.level}</span></span>
          <span class="lr-coord">${fmt(n.x, 0)}, ${fmt(n.z, 0)}</span>
        </button>`).join('');
    for (const btn of npcList.querySelectorAll<HTMLButtonElement>('[data-npc]')) {
      btn.addEventListener('click', (e) => {
        if (!btn.dataset.npc) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) this.host.selectToggle({ kind: 'npc', id: btn.dataset.npc });
        else this.host.select({ kind: 'npc', id: btn.dataset.npc }, true);
      });
    }
    const portalList = el('portal-list');
    portalList.innerHTML = map.portals.length === 0
      ? '<div class="empty">Noch keine Portale.</div>'
      : map.portals.map((p) => `
        <button class="list-row ${this.rowClass('portal', p.id)}" data-portal="${esc(p.id)}">
          <span class="kind-dot kind-portal"></span>
          <span class="lr-main"><span class="lr-name">${esc(p.label || 'Portal')}</span>
          <span class="lr-sub">${esc(p.id)} → ${p.toPoint ? `Schnellreise ${fmt(p.toPoint.x, 0)}, ${fmt(p.toPoint.z, 0)}` : `${esc(p.toMap)} / ${esc(p.toPortal ?? '')}`}</span></span>
          <span class="lr-coord">${fmt(p.x, 0)}, ${fmt(p.z, 0)}</span>
        </button>`).join('');
    for (const btn of portalList.querySelectorAll<HTMLButtonElement>('[data-portal]')) {
      btn.addEventListener('click', (e) => {
        if (!btn.dataset.portal) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) this.host.selectToggle({ kind: 'portal', id: btn.dataset.portal });
        else this.host.select({ kind: 'portal', id: btn.dataset.portal }, true);
      });
    }
    el('spawn-info').innerHTML = `
      <button class="list-row ${this.rowClass('spawn', 'spawn')}" id="spawn-row">
        <span class="kind-dot kind-spawn"></span>
        <span class="lr-main"><span class="lr-name">Spawn</span>
        <span class="lr-sub">Blickrichtung ${fmt(((map.spawn.yaw * 180) / Math.PI % 360 + 360) % 360, 0)}°</span></span>
        <span class="lr-coord">${fmt(map.spawn.x, 0)}, ${fmt(map.spawn.z, 0)}</span>
      </button>`;
    el('spawn-row').addEventListener('click', () => this.host.select({ kind: 'spawn', id: 'spawn' }, true));
  }

  // ---------------------------------------------------------------- Eigenschaften
  refreshProps(): void {
    const section = el('props-section');
    const map = this.host.getMap();
    const sel = this.host.getSelection();
    if (!sel) {
      section.innerHTML = `
        <h2>Eigenschaften</h2>
        <p class="hint">Nichts ausgewählt. Objekt, NPC oder Portal in der Welt anklicken –
        oder links im Katalog etwas Neues platzieren.</p>
        <p class="hint"><b>Ziehen</b> dreht die Kamera, <b>Ziehen auf einem Objekt</b> verschiebt es,
        <b>R</b> dreht, <b>Entf</b> löscht, <b>Strg+D</b> dupliziert, <b>F</b> fliegt hin.</p>
        <p class="hint"><b>Strg+Klick</b> wählt mehrere aus, <b>Strg+A</b> alles,
        <b>Strg+C</b>/<b>Strg+V</b> kopiert und fügt ein, auch über Maps hinweg.
        Alle Tasten stehen hinter dem <b>?</b> oben rechts.</p>`;
      return;
    }
    if (sel.kind === 'object') {
      const o = map.objects.find((x) => x.id === sel.id);
      if (!o) { section.innerHTML = '<h2>Eigenschaften</h2><p class="hint">Objekt nicht gefunden.</p>'; return; }
      const entry = this.host.catalog[o.type];
      const typeOptions = Object.entries(this.host.catalog)
        .map(([t, e]) => `<option value="${esc(t)}" ${t === o.type ? 'selected' : ''}>${esc(e.name)} (${esc(t)})</option>`)
        .join('');
      section.innerHTML = `
        ${this.multiBanner()}
        <div class="props-head"><span class="kind-dot kind-object"></span>
          <div><div class="ph-title">${esc(entry?.name ?? o.type)}</div>
          <div class="ph-sub">${entry ? `Ø ${fmt(entry.radius * 2)} m · Höhe ${fmt(entry.hoehe)} m · ${esc(entry.kategorie)}` : 'Typ nicht im Katalog!'}</div></div></div>
        <div class="form-grid">
          <label class="field wide">Typ<select data-field="type">${typeOptions}</select></label>
          <label class="field wide">ID<span class="readonly">${esc(o.id)}</span></label>
          ${numField('x', 'Position X (Ost +)', o.x)}${numField('z', 'Position Z (Süd +)', o.z)}
          ${numField('y', 'Y-Offset über Boden (0 = auf Boden)', o.y)}${numField('ryDeg', 'Drehung (°)', rad2deg(o.ry), '1')}
          ${numField('s', 'Skalierung (1 = Standard)', o.s, '0.05')}
          <label class="field">Höhe gesamt<span class="readonly">Boden ${fmt(this.host.groundHeightAt(o.x, o.z))} m + Offset ${fmt(o.y)} m = ${fmt(this.host.groundHeightAt(o.x, o.z) + o.y)} m</span></label>
          <label class="field wide">Drehung-Regler<input type="range" data-slider="ryDeg" min="0" max="360" step="1" value="${round2(rad2deg(o.ry))}" /></label>
          <label class="field wide">Skalierung-Regler<input type="range" data-slider="s" min="0.1" max="3" step="0.05" value="${round2(o.s)}" /></label>
        </div>
        <p class="hint">Werte eintippen oder Regler ziehen, dann <b>Werte anwenden</b> oder <b>Enter</b>.
        <b>Auf Boden (Y = 0)</b> setzt das Objekt exakt auf die Bodenhöhe.</p>
        ${actionButtons(true, this.host.getSelectionSet().length)}`;
      this.wireProps(section, (field, value) => {
        if (field === 'type') this.host.updateObject(o.id, { type: value });
        else if (field === 'ryDeg') this.host.updateObject(o.id, { ry: deg2rad(num(value)) });
        else if (field === 's') this.host.updateObject(o.id, { s: Math.max(0.05, num(value)) });
        else this.host.updateObject(o.id, { [field]: num(value) } as Partial<MapObject>);
      }, (values) => {
        this.host.updateObject(o.id, {
          type: values.type ?? o.type,
          x: num(values.x ?? String(o.x)),
          z: num(values.z ?? String(o.z)),
          y: num(values.y ?? String(o.y)),
          ry: deg2rad(num(values.ryDeg ?? String(rad2deg(o.ry)))),
          s: Math.max(0.05, num(values.s ?? String(o.s))),
        });
      });
    } else if (sel.kind === 'npc') {
      const n = map.npcs.find((x) => x.id === sel.id);
      if (!n) { section.innerHTML = '<h2>Eigenschaften</h2><p class="hint">NPC nicht gefunden.</p>'; return; }
      section.innerHTML = `
        ${this.multiBanner()}
        <div class="props-head"><span class="kind-dot kind-npc"></span>
          <div><div class="ph-title">${esc(n.name)}</div><div class="ph-sub">${esc(npcKindLabel(n.kind))} · Stufe ${n.level}</div></div></div>
        <div class="form-grid">
          <label class="field wide">Name<input type="text" data-field="name" value="${esc(n.name)}" /></label>
          <label class="field">Art<select data-field="kind">
            ${NPC_KINDS.map((k) => `<option value="${k.value}" ${k.value === n.kind ? 'selected' : ''}>${k.label}</option>`).join('')}
          </select></label>
          ${numField('level', 'Stufe', n.level, '1')}
          ${numField('x', 'Position X (Ost +)', n.x)}${numField('z', 'Position Z (Süd +)', n.z)}
          ${numField('ryDeg', 'Drehung (°)', rad2deg(n.ry), '1')}${numField('patrol', 'Patrouille (m, 0 = steht)', n.patrol ?? 0, '1')}
          <label class="field">Bodenhöhe<span class="readonly">${fmt(this.host.groundHeightAt(n.x, n.z))} m (NPC steht immer auf dem Boden)</span></label>
          <label class="field wide">ID<span class="readonly">${esc(n.id)}</span></label>
          <label class="field wide">Drehung-Regler<input type="range" data-slider="ryDeg" min="0" max="360" step="1" value="${round2(rad2deg(n.ry))}" /></label>
        </div>
        ${actionButtons(false, this.host.getSelectionSet().length)}`;
      this.wireProps(section, (field, value) => {
        if (field === 'name') this.host.updateNpc(n.id, { name: value });
        else if (field === 'kind') this.host.updateNpc(n.id, { kind: value as MapNpc['kind'] });
        else if (field === 'ryDeg') this.host.updateNpc(n.id, { ry: deg2rad(num(value)) });
        else if (field === 'level') this.host.updateNpc(n.id, { level: Math.max(1, Math.round(num(value))) });
        else this.host.updateNpc(n.id, { [field]: num(value) } as Partial<MapNpc>);
      }, (values) => {
        this.host.updateNpc(n.id, {
          name: values.name ?? n.name,
          kind: (values.kind ?? n.kind) as MapNpc['kind'],
          level: Math.max(1, Math.round(num(values.level ?? String(n.level)))),
          x: num(values.x ?? String(n.x)),
          z: num(values.z ?? String(n.z)),
          ry: deg2rad(num(values.ryDeg ?? String(rad2deg(n.ry)))),
          patrol: Math.max(0, num(values.patrol ?? String(n.patrol ?? 0))),
        });
      });
    } else if (sel.kind === 'portal') {
      const p = map.portals.find((x) => x.id === sel.id);
      if (!p) { section.innerHTML = '<h2>Eigenschaften</h2><p class="hint">Portal nicht gefunden.</p>'; return; }
      const targets = this.host.portalTargets();
      section.innerHTML = `
        ${this.multiBanner()}
        <div class="props-head"><span class="kind-dot kind-portal"></span>
          <div><div class="ph-title">${esc(p.label || 'Portal')}</div>
          <div class="ph-sub">${esc(p.id)} → ${p.toPoint ? `Schnellreise ${fmt(p.toPoint.x, 0)}, ${fmt(p.toPoint.z, 0)}` : `${esc(p.toMap)} / ${esc(p.toPortal ?? '')}`}</div></div></div>
        <div class="notice">Das Ziel-Portal muss in der Ziel-Map wirklich existieren – man kommt <b>exakt dort</b> heraus. Für den Rückweg braucht das Ziel-Portal als Ziel wieder <b>${esc(map.id)} / ${esc(p.id)}</b>.</div>
        <div class="form-grid">
          <label class="field wide">Beschriftung<input type="text" data-field="label" value="${esc(p.label)}" /></label>
          <label class="field wide">Ziel-Map (ID)<input type="text" data-field="toMap" list="portal-map-list" value="${esc(p.toMap)}" /></label>
          <label class="field wide">Ziel-Portal (ID in der Ziel-Map)<input type="text" data-field="toPortal" list="portal-id-list" value="${esc(p.toPortal ?? '')}" /></label>
          ${numField('x', 'Position X (Ost +)', p.x)}${numField('z', 'Position Z (Süd +)', p.z)}
          ${numField('ryDeg', 'Drehung (°)', rad2deg(p.ry), '1')}
          <label class="field">Bodenhöhe<span class="readonly">${fmt(this.host.groundHeightAt(p.x, p.z))} m</span></label>
          <label class="field wide">Eigene ID<span class="readonly">${esc(p.id)}</span></label>
          <label class="field wide">Drehung-Regler<input type="range" data-slider="ryDeg" min="0" max="360" step="1" value="${round2(rad2deg(p.ry))}" /></label>
        </div>
        <datalist id="portal-map-list">${targets.map((t) => `<option value="${esc(t.mapId)}">${esc(t.label)}</option>`).join('')}</datalist>
        <datalist id="portal-id-list"></datalist>
        ${actionButtons(false, this.host.getSelectionSet().length)}`;
      const fillPortalIds = () => {
        const toMap = section.querySelector<HTMLInputElement>('[data-field="toMap"]')?.value ?? '';
        const info = targets.find((t) => t.mapId === toMap);
        const list = section.querySelector('#portal-id-list');
        if (list) list.innerHTML = (info?.portals ?? []).map((id) => `<option value="${esc(id)}"></option>`).join('');
      };
      fillPortalIds();
      section.querySelector('[data-field="toMap"]')?.addEventListener('input', fillPortalIds);
      this.wireProps(section, (field, value) => {
        if (field === 'ryDeg') this.host.updatePortal(p.id, { ry: deg2rad(num(value)) });
        else if (field === 'label' || field === 'toMap' || field === 'toPortal') {
          this.host.updatePortal(p.id, { [field]: value.trim() } as Partial<MapPortal>);
        } else this.host.updatePortal(p.id, { [field]: num(value) } as Partial<MapPortal>);
      }, (values) => {
        this.host.updatePortal(p.id, {
          label: (values.label ?? p.label).trim(),
          toMap: (values.toMap ?? p.toMap).trim(),
          toPortal: (values.toPortal ?? p.toPortal ?? '').trim(),
          x: num(values.x ?? String(p.x)),
          z: num(values.z ?? String(p.z)),
          ry: deg2rad(num(values.ryDeg ?? String(rad2deg(p.ry)))),
        });
      });
    } else if (sel.kind === 'path') {
      const pa = (map.paths ?? []).find((x) => x.id === sel.id);
      if (!pa) { section.innerHTML = '<h2>Eigenschaften</h2><p class="hint">Weg nicht gefunden.</p>'; return; }
      section.innerHTML = `
        <div class="props-head"><span class="kind-dot kind-portal"></span>
          <div><div class="ph-title">🛤 ${esc(pa.name)}</div>
          <div class="ph-sub">${pa.points.length} Punkte · glättet das Terrain</div></div></div>
        <div class="form-grid">
          <label class="field wide">Name<input type="text" data-field="name" value="${esc(pa.name)}" /></label>
          <label class="field">Art<select data-field="kind">
            <option value="pflaster" ${pa.kind === 'pflaster' ? 'selected' : ''}>Pflasterstraße</option>
            <option value="weg" ${pa.kind === 'weg' ? 'selected' : ''}>Dirt-Weg</option>
            <option value="sandweg" ${pa.kind === 'sandweg' ? 'selected' : ''}>Sandweg</option>
          </select></label>
          ${numField('width', 'Breite (m)', pa.width, '0.2')}
          <label class="field wide">ID<span class="readonly">${esc(pa.id)}</span></label>
        </div>
        <p class="hint">Neuen Verlauf: Weg löschen und mit „Weg malen“ neu setzen.</p>
        ${actionButtons(false, 1)}`;
      this.wireProps(section, (field, value) => {
        if (field === 'name') this.host.updatePath(pa.id, { name: value });
        else if (field === 'kind') this.host.updatePath(pa.id, { kind: value as MapPath['kind'] });
        else if (field === 'width') this.host.updatePath(pa.id, { width: Math.max(0.8, Math.min(24, num(value))) });
      });
    } else if (sel.kind === 'river') {
      const ri = (map.rivers ?? []).find((x) => x.id === sel.id);
      if (!ri) { section.innerHTML = '<h2>Eigenschaften</h2><p class="hint">Fluss nicht gefunden.</p>'; return; }
      section.innerHTML = `
        <div class="props-head"><span class="kind-dot kind-npc"></span>
          <div><div class="ph-title">🌊 ${esc(ri.name)}</div>
          <div class="ph-sub">${ri.points.length} Punkte · gräbt ein Bett ins Terrain</div></div></div>
        <div class="form-grid">
          <label class="field wide">Name<input type="text" data-field="name" value="${esc(ri.name)}" /></label>
          ${numField('width', 'Breite (m)', ri.width, '0.5')}
          ${numField('depth', 'Tiefe (m)', ri.depth, '0.1')}
          <label class="field wide">ID<span class="readonly">${esc(ri.id)}</span></label>
        </div>
        <div class="btn-row">
          <button class="btn" data-water="-0.3">Wasser −0,3 m</button>
          <button class="btn" data-water="0.3">Wasser +0,3 m</button>
        </div>
        <p class="hint">Brücke aus dem Katalog über den Fluss setzen – das Deck ist begehbar.
        Neuen Verlauf: Fluss löschen und mit „Fluss setzen“ neu legen.</p>
        ${actionButtons(false, 1)}`;
      this.wireProps(section, (field, value) => {
        if (field === 'name') this.host.updateRiver(ri.id, { name: value });
        else if (field === 'width') this.host.updateRiver(ri.id, { width: Math.max(1.5, Math.min(36, num(value))) });
        else if (field === 'depth') this.host.updateRiver(ri.id, { depth: Math.max(0.3, Math.min(6, num(value))) });
      });
      for (const btn of section.querySelectorAll<HTMLButtonElement>('[data-water]')) {
        btn.addEventListener('click', () => this.host.shiftRiverWater(ri.id, Number(btn.dataset.water)));
      }
    } else {
      section.innerHTML = `
        <div class="props-head"><span class="kind-dot kind-spawn"></span>
          <div><div class="ph-title">Spawn-Punkt</div><div class="ph-sub">Hier startet der Spieler auf dieser Map.</div></div></div>
        <div class="form-grid">
          ${numField('x', 'Position X (Ost +)', map.spawn.x)}${numField('z', 'Position Z (Süd +)', map.spawn.z)}
          ${numField('yawDeg', 'Blickrichtung (°)', rad2deg(map.spawn.yaw), '1')}
          <label class="field">Bodenhöhe<span class="readonly">${fmt(this.host.groundHeightAt(map.spawn.x, map.spawn.z))} m</span></label>
          <label class="field wide">Blickrichtung-Regler<input type="range" data-slider="yawDeg" min="0" max="360" step="1" value="${round2(rad2deg(map.spawn.yaw))}" /></label>
        </div>
        ${actionButtons(false, 1, false)}`;
      this.wireProps(section, (field, value) => {
        if (field === 'yawDeg') this.host.updateSpawn({ yaw: deg2rad(num(value)) });
        else this.host.updateSpawn({ [field]: num(value) } as Partial<GameMap['spawn']>);
      }, (values) => {
        this.host.updateSpawn({
          x: num(values.x ?? String(map.spawn.x)),
          z: num(values.z ?? String(map.spawn.z)),
          yaw: deg2rad(num(values.yawDeg ?? String(rad2deg(map.spawn.yaw)))),
        });
      });
    }
  }

  /** Hinweis über den Eigenschaften, wenn mehrere Einträge ausgewählt sind. */
  private multiBanner(): string {
    const count = this.host.getSelectionSet().length;
    if (count <= 1) return '';
    return `<div class="notice multi-notice"><b>${count} Einträge ausgewählt.</b>
      Die Werte unten zeigen die primäre Auswahl (gold markiert).
      Ziehen, <b>R</b>, Pfeiltasten, <b>Entf</b>, <b>Strg+C/V/D</b> wirken auf alle.</div>`;
  }

  private wireProps(
    section: HTMLElement,
    onField: (field: string, value: string) => void,
    onApply?: (values: Record<string, string>) => void,
  ): void {
    const collect = (): Record<string, string> => {
      const values: Record<string, string> = {};
      for (const input of section.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-field]')) {
        if (input.dataset.field) values[input.dataset.field] = input.value;
      }
      return values;
    };
    const applyAll = (): void => {
      if (onApply) onApply(collect());
      else for (const [field, value] of Object.entries(collect())) onField(field, value);
    };
    for (const input of section.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-field]')) {
      input.addEventListener('change', () => {
        const field = input.dataset.field;
        if (field) onField(field, input.value);
      });
      input.addEventListener('keydown', (e: Event) => {
        if ((e as KeyboardEvent).key === 'Enter') {
          e.preventDefault();
          applyAll();
        }
      });
    }
    // Regler (Drehung/Skalierung): Zahlenfeld live mitführen, beim Loslassen anwenden.
    for (const slider of section.querySelectorAll<HTMLInputElement>('[data-slider]')) {
      const field = slider.dataset.slider;
      if (!field) continue;
      slider.addEventListener('input', () => {
        const input = section.querySelector<HTMLInputElement>(`[data-field="${field}"]`);
        if (input) input.value = slider.value;
      });
      slider.addEventListener('change', () => onField(field, slider.value));
    }
    for (const btn of section.querySelectorAll<HTMLButtonElement>('[data-action]')) {
      // „Anwenden“ darf den Fokus nicht erst aus dem Feld ziehen (sonst
      // feuert change vorher und baut das Panel neu auf).
      if (btn.dataset.action === 'apply') {
        btn.addEventListener('mousedown', (e) => e.preventDefault());
      }
      btn.addEventListener('click', () => {
        switch (btn.dataset.action) {
          case 'apply': applyAll(); break;
          case 'delete': this.host.deleteSelection(); break;
          case 'duplicate': this.host.duplicateSelection(); break;
          case 'ground': this.host.groundSelection(); break;
          case 'focus': this.host.focusSelection(); break;
        }
      });
    }
  }

  /** Während des Ziehens nur die Zahlenfelder nachführen (Fokus nicht klauen). */
  syncPropInputs(values: Record<string, number>): void {
    const section = el('props-section');
    for (const [field, value] of Object.entries(values)) {
      const input = section.querySelector<HTMLInputElement>(`[data-field="${field}"]`);
      if (input && document.activeElement !== input) input.value = String(round2(value));
    }
  }

  // ---------------------------------------------------------------- Map-Einstellungen
  refreshMapSettings(): void {
    const section = el('map-section');
    if (section.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement) return;
    const map = this.host.getMap();
    const textures = this.host.textureSetNames();
    const flatten = map.terrain.flatten ?? [];
    section.innerHTML = `
      <h2>Map-Einstellungen</h2>
      <div class="form-grid">
        <label class="field wide">Name<input type="text" data-map="name" value="${esc(map.name)}" /></label>
        <label class="field wide">ID (Dateiname)<input type="text" data-map="id" value="${esc(map.id)}" /></label>
        ${numField('size', 'Größe (m, Kante)', map.size, '16', 'data-map')}
        ${numField('seed', 'Terrain-Seed', map.terrain.seed, '1', 'data-terrain')}
        ${numField('heightScale', 'Hügelhöhe (m, 0 = flach)', map.terrain.heightScale, '0.5', 'data-terrain')}
        <label class="field">Boden-Textur<select data-terrain="texture">
          ${textures.map((t) => `<option value="${esc(t)}" ${t === map.terrain.texture ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        </select></label>
      </div>
      <div class="btn-row">
        <button class="btn" id="btn-seed">Seed würfeln</button>
        <button class="btn" id="btn-ground-all">Alle auf Boden setzen</button>
      </div>
      <h3 style="margin-top:16px">Abflachungs-Zonen</h3>
      <p class="hint">Stadtplätze: Terrain wird dort gegen 0 gezogen.</p>
      <div id="flatten-list">
        ${flatten.length === 0 ? '<div class="empty">Keine Zonen.</div>' : flatten.map((z, i) => `
          <div class="flatten-row"><span>x ${fmt(z.x, 0)} · z ${fmt(z.z, 0)} · r ${fmt(z.r, 0)} m</span>
          <button data-flatten="${i}" title="Zone löschen">✕</button></div>`).join('')}
      </div>
      <div class="btn-row"><button class="btn" id="btn-flatten-add">Zone in Bildmitte (r = 30 m)</button></div>
      <h3 style="margin-top:16px">Flora (Gras, Büsche, Blumen)</h3>
      <p class="hint">Automatische Streuung im Spiel: dichter im Wald, Schilf am Fluss, nichts auf Wegen.
      Einzelne Büsche/Bäume/Blumen setzt du über den Katalog.</p>
      <div class="form-grid">
        ${numField('floraDensity', 'Dichte (0 = aus, 1 = normal, 2 = üppig)', map.flora?.density ?? 1, '0.1', 'data-flora')}
      </div>
      <div class="btn-row"><button class="btn btn-danger" id="btn-discard-draft">Entwurf dieser Map verwerfen</button></div>`;
    for (const input of section.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-map]')) {
      input.addEventListener('change', () => {
        const field = input.dataset.map;
        if (field === 'name') this.host.updateMapSettings({ name: input.value });
        else if (field === 'id') this.host.updateMapSettings({ id: input.value });
        else if (field === 'size') this.host.updateMapSettings({ size: num(input.value) });
      });
    }
    for (const input of section.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-terrain]')) {
      input.addEventListener('change', () => {
        const field = input.dataset.terrain;
        if (field === 'texture') this.host.updateTerrain({ texture: input.value });
        else if (field === 'seed') this.host.updateTerrain({ seed: Math.round(num(input.value)) });
        else if (field === 'heightScale') this.host.updateTerrain({ heightScale: Math.max(0, num(input.value)) });
      });
    }
    section.querySelector('[data-flora="floraDensity"]')?.addEventListener('change', (e) => {
      const v = num((e.target as HTMLInputElement).value);
      this.host.updateFlora(Math.max(0, Math.min(2, v)));
    });
    el('btn-seed').addEventListener('click', () => this.host.randomizeSeed());
    el('btn-ground-all').addEventListener('click', () => this.host.groundAllObjects());
    el('btn-flatten-add').addEventListener('click', () => this.host.addFlattenZone());
    el('btn-discard-draft').addEventListener('click', () => this.host.discardDraft());
    for (const btn of section.querySelectorAll<HTMLButtonElement>('[data-flatten]')) {
      btn.addEventListener('click', () => this.host.removeFlattenZone(Number(btn.dataset.flatten)));
    }
  }

  // ---------------------------------------------------------------- Validierung & Statistik
  refreshValidationStats(): void {
    const report = this.host.validationReport();
    const errors = report.filter((i) => i.severity === 'error');
    const warnings = report.filter((i) => i.severity === 'warning');
    const floatingIds = report
      .map((i) => i.fixGroundId)
      .filter((id): id is string => !!id);
    const shown = this.validationFilter === 'all'
      ? report
      : report.filter((i) => i.severity === this.validationFilter);
    const v = el('validation-section');
    v.innerHTML = `
      <div class="section-head"><h2>Prüfung</h2>
        <button class="btn btn-small" id="validation-recheck" title="Bericht neu erstellen">Erneut prüfen</button>
      </div>
      ${report.length === 0
        ? '<div class="val-ok">✓ Map ist gültig – keine Fehler, keine Warnungen.</div>'
        : `<div class="val-summary">
             <span class="val-badge error">${errors.length} ${errors.length === 1 ? 'Fehler' : 'Fehler'}</span>
             <span class="val-badge warning">${warnings.length} ${warnings.length === 1 ? 'Warnung' : 'Warnungen'}</span>
           </div>
           <div class="chips">
             <button class="chip ${this.validationFilter === 'all' ? 'active' : ''}" data-val-filter="all">Alle</button>
             <button class="chip ${this.validationFilter === 'error' ? 'active' : ''}" data-val-filter="error">Fehler</button>
             <button class="chip ${this.validationFilter === 'warning' ? 'active' : ''}" data-val-filter="warning">Warnungen</button>
           </div>
           <p class="hint">Klick auf einen Eintrag springt dorthin und wählt ihn aus.</p>
           <div class="val-report">
             ${shown.length === 0 ? '<div class="empty">Keine Einträge in dieser Ansicht.</div>' : shown.map((issue, i) => `
               <button class="val-item ${issue.severity}" data-val-index="${report.indexOf(issue)}"
                 title="Hinspringen: ${esc(issue.message)}">
                 <span class="val-cat">${issue.severity === 'error' ? '✕' : '⚠'} ${esc(issue.category)}</span>
                 <span class="val-msg">${esc(issue.message)}</span>
               </button>`).join('')}
           </div>
           ${floatingIds.length > 0 ? `
             <div class="btn-row">
               <button class="btn" id="validation-ground-all">
                 ${floatingIds.length === 1 ? '1 schwebendes/eingegrabenes Objekt' : `${floatingIds.length} schwebende/eingegrabene Objekte`} auf Boden setzen
               </button>
             </div>` : ''}`}`;
    document.getElementById('validation-recheck')?.addEventListener('click', () => {
      this.refreshValidationStats();
      this.toast('Prüfung aktualisiert.');
    });
    for (const btn of v.querySelectorAll<HTMLButtonElement>('[data-val-filter]')) {
      btn.addEventListener('click', () => {
        this.validationFilter = btn.dataset.valFilter as typeof this.validationFilter;
        this.refreshValidationStats();
      });
    }
    for (const btn of v.querySelectorAll<HTMLButtonElement>('[data-val-index]')) {
      btn.addEventListener('click', () => {
        const issue = report[Number(btn.dataset.valIndex)];
        if (!issue) return;
        if (issue.sel) this.host.select(issue.sel, true);
        else if (issue.x !== undefined && issue.z !== undefined) this.host.flyToPoint(issue.x, issue.z);
        this.refreshMinimap();
      });
    }
    document.getElementById('validation-ground-all')?.addEventListener('click', () => {
      this.host.groundObjects(floatingIds);
      this.toast(`${floatingIds.length} Objekte auf Bodenhöhe gesetzt (Strg+Z macht es rückgängig).`);
    });

    const s = this.host.stats();
    const map = this.host.getMap();
    const regions = regionStats(map);
    const topTypes = topObjectTypes(map, this.host.catalog);
    const maxRegionObjects = Math.max(1, ...regions.map((r) => r.objects));
    el('stats-section').innerHTML = `
      <h2>Statistik</h2>
      <div class="stat-grid">
        <div class="stat"><span class="stat-value">${s.objects}</span><span class="stat-label">Objekte</span></div>
        <div class="stat"><span class="stat-value">${s.npcs}</span><span class="stat-label">NPCs</span></div>
        <div class="stat"><span class="stat-value">${s.portals}</span><span class="stat-label">Portale</span></div>
        <div class="stat"><span class="stat-value">${(map.paths ?? []).length + (map.rivers ?? []).length}</span><span class="stat-label">Wege + Flüsse</span></div>
        <div class="stat"><span class="stat-value">${s.drawCallsTotal}</span><span class="stat-label">Draw Calls gesamt (geschätzt)</span></div>
        <div class="stat"><span class="stat-value">${s.drawCallsMaxCell}</span><span class="stat-label">max. pro 32-m-Zelle</span></div>
        <div class="stat"><span class="stat-value">${fmt(s.drawCallsAvgCell)}</span><span class="stat-label">Ø pro belegter Zelle (${s.cells})</span></div>
        <div class="stat"><span class="stat-value">${map.size} m</span><span class="stat-label">Map-Kantenlänge</span></div>
      </div>
      <h3 style="margin-top:16px">Objekte je Region</h3>
      <div class="region-stats">
        ${regions.map((r) => `
          <button class="region-row" data-region-x="${r.x}" data-region-z="${r.z}"
            title="Kamera zu „${esc(r.name)}“ fliegen">
            <span class="region-head">
              <span class="region-name">${esc(r.name)}${r.art ? ` <small>(${esc(r.art)})</small>` : ''}</span>
              <span class="region-count">${r.objects} Objekte · ${fmt(r.sharePct, 0)} %</span>
            </span>
            <span class="region-bar"><span style="width:${Math.round((r.objects / maxRegionObjects) * 100)}%"></span></span>
            <span class="region-sub">${r.npcs} NPCs · ${r.portals} Portale${r.densityPerHa !== null ? ` · ${fmt(r.densityPerHa)} Objekte/Hektar` : ''}</span>
          </button>`).join('')}
      </div>
      <p class="hint">Zuordnung: nächstgelegene Region, deren Radius den Eintrag enthält.
      Klick auf eine Region fliegt die Kamera dorthin.</p>
      <h3 style="margin-top:14px">Häufigste Objekt-Typen</h3>
      ${topTypes.length === 0 ? '<div class="empty">Noch keine Objekte.</div>' : `
        <div class="type-stats">
          ${topTypes.map((t) => `
            <div class="type-row"><span>${esc(t.name)} <small>${esc(t.type)}</small></span><b>${t.count}×</b></div>`).join('')}
        </div>`}
      <p class="hint" style="margin-top:10px">Draw-Call-Schätzung: Geometrie-Teile je Objekt, ohne Terrain/Himmel. Zellenraster 32 m.</p>`;
    for (const btn of el('stats-section').querySelectorAll<HTMLButtonElement>('[data-region-x]')) {
      btn.addEventListener('click', () => {
        this.host.flyToPoint(Number(btn.dataset.regionX), Number(btn.dataset.regionZ), 150);
      });
    }
  }

  refreshDynamic(): void {
    this.refreshMinimap();
    this.refreshGebiete();
    this.refreshTopbarState();
    this.refreshCatalog();
    this.refreshList();
    this.refreshActors();
    this.refreshProps();
    this.refreshMapSettings();
    this.refreshValidationStats();
  }

  // ---------------------------------------------------------------- Status / Overlays
  setCoords(text: string): void { el('status-coords').textContent = text; }
  setMode(text: string): void { el('status-mode').textContent = text; }
  setAutosave(text: string): void { el('status-save').textContent = text; }
  /** Sichtbarer Map-Stand (Quelle/Version/Zeit) in Welt-Menü + Statuszeile. */
  setMapStand(html: string, kurz: string): void {
    const stand = document.getElementById('map-stand');
    if (stand) stand.innerHTML = html;
    const status = document.getElementById('status-stand');
    if (status) status.textContent = kurz;
  }
  setCompass(headingDeg: number): void {
    const needle = el('compass-needle');
    needle.style.transform = `rotate(${headingDeg}deg)`;
  }
  placementHint(html: string | null): void {
    const hint = el('placement-hint');
    if (html === null) { hint.hidden = true; return; }
    hint.innerHTML = html;
    hint.hidden = false;
  }
  toast(message: string): void {
    const toast = el('toast');
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { toast.hidden = true; }, 4200);
  }
  draftBanner(text: string | null, onLoadDraft?: () => void, onDiscard?: () => void): void {
    const banner = el('draft-banner');
    if (text === null) { banner.hidden = true; banner.innerHTML = ''; return; }
    banner.innerHTML = `<span>${esc(text)}</span>
      <button class="btn btn-primary" id="draft-load">Entwurf laden</button>
      <button class="btn" id="draft-discard">Entwurf verwerfen</button>
      <button class="btn" id="draft-keep">Live-Map behalten</button>`;
    banner.hidden = false;
    el('draft-keep').addEventListener('click', () => this.draftBanner(null));
    el('draft-load').addEventListener('click', () => { this.draftBanner(null); onLoadDraft?.(); });
    el('draft-discard').addEventListener('click', () => { this.draftBanner(null); onDiscard?.(); });
  }
}

function numField(field: string, label: string, value: number, step = '0.25', attr = 'data-field'): string {
  return `<label class="field">${esc(label)}<input type="number" step="${step}" ${attr}="${field}" value="${round2(value)}" /></label>`;
}
function actionButtons(withGround: boolean, count = 1, withDelete = true): string {
  const suffix = count > 1 ? ` (${count})` : '';
  return `<div class="btn-row">
    <button class="btn btn-primary" data-action="apply" title="Alle eingetragenen Werte übernehmen (ein Rückgängig-Schritt)">Werte anwenden</button>
    ${withGround ? '<button class="btn" data-action="ground" title="Y-Offset auf 0 setzen: exakt auf Bodenhöhe">Auf Boden (Y = 0)</button>' : ''}
  </div>
  <div class="btn-row">
    ${withDelete ? `<button class="btn" data-action="duplicate">Duplizieren${suffix}</button>` : ''}
    <button class="btn" data-action="focus">Hinsehen (F)</button>
    ${withDelete ? `<button class="btn btn-danger" data-action="delete">Löschen${suffix}</button>` : ''}
  </div>`;
}
function num(value: string): number {
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function rad2deg(rad: number): number {
  return ((rad * 180) / Math.PI % 360 + 360) % 360;
}
function deg2rad(deg: number): number {
  return (deg * Math.PI) / 180;
}
