// UI-Panels des Editors (Topbar, Katalog, Objektliste, Eigenschaften,
// Map-Einstellungen, Validierung, Statistik). Reine Darstellung + Eingaben;
// die eigentliche Logik liegt im Editor (EditorHost).

import type { GameMap, GroundPaint, MapNpc, MapObject, MapPath, MapPortal, MapRiver } from '../world/mapformat';
import type { Catalog, GebietInfo, Selection, SnapMode } from './types';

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
  stats(): EditorStats;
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
  /** Aktiver Kategorie-Filter im Katalog ('' = alle). */
  private catalogCategory = '';
  private listSearch = '';
  private listFilter: 'all' | 'object' | 'npc' | 'portal' = 'all';
  private toastTimer: number | undefined;

  constructor(private readonly host: EditorHost) {
    this.buildGebiete();
    this.buildCatalogTab();
    this.buildObjectsTab();
    this.buildActorsTab();
    this.wireTopbar();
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
      <div id="gebiete-list" class="gebiete-grid"></div>`;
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
    el<HTMLButtonElement>('btn-undo').disabled = !this.host.canUndo();
    el<HTMLButtonElement>('btn-redo').disabled = !this.host.canRedo();
    const snap = this.host.getSnap();
    for (const btn of el('snap-segmented').querySelectorAll<HTMLButtonElement>('button')) {
      btn.classList.toggle('active', Number(btn.dataset.snap) === snap);
    }
  }

  // ---------------------------------------------------------------- Katalog
  private buildCatalogTab(): void {
    const tab = el('tab-catalog');
    tab.innerHTML = `
      <div id="catalog-source"></div>
      <div class="search-row"><input type="search" id="catalog-search" placeholder="Typ suchen … (z. B. Haus, Baum)" /></div>
      <div class="chips" id="catalog-chips"></div>
      <div class="landscape-tools">
        <h3>Landschaft</h3>
        <div class="btn-row">
          <button class="btn" id="btn-tool-path">🛤 Weg malen</button>
          <button class="btn" id="btn-tool-river">🌊 Fluss setzen</button>
        </div>
        <p class="hint">Punkte in der Welt klicken, <b>Enter</b> = fertig. Wege glätten das Terrain,
        Flüsse graben ein Bett mit Wasser. Übergänge zum Umfeld entstehen automatisch weich.
        Brücken stehen im Katalog (Natur/Deko).</p>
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
      <div id="catalog-list"></div>
      <p class="hint">Typ anklicken = Platzier-Modus. In der Welt klicken setzt das Objekt auf die Bodenhöhe.
      <b>Shift+Klick</b> setzt mehrfach, <b>R</b> dreht die Vorschau, <b>ESC</b> bricht ab.</p>`;
    el('btn-tool-path').addEventListener('click', () => this.host.startLineTool('path'));
    el('btn-tool-river').addEventListener('click', () => this.host.startLineTool('river'));
    el('btn-tool-paint').addEventListener('click', () => {
      const kind = el<HTMLSelectElement>('paint-kind').value as GroundPaint['kind'];
      const r = Number(el<HTMLSelectElement>('paint-radius').value) || 16;
      this.host.startGroundPaint(kind, r);
    });
    el<HTMLInputElement>('catalog-search').addEventListener('input', (e) => {
      this.catalogSearch = (e.target as HTMLInputElement).value.trim().toLowerCase();
      this.refreshCatalog();
    });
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

    // Kategorie-Filter-Chips (wirken zusammen mit der Suche).
    const categories = [...new Set(Object.values(this.host.catalog).map((e) => e.kategorie))].sort();
    if (this.catalogCategory && !categories.includes(this.catalogCategory)) this.catalogCategory = '';
    const chips = el('catalog-chips');
    chips.innerHTML = ['', ...categories].map((cat) => `
      <button class="chip ${this.catalogCategory === cat ? 'active' : ''}" data-category="${esc(cat)}">
        ${cat === '' ? 'Alle' : esc(cat)}
      </button>`).join('');
    for (const btn of chips.querySelectorAll<HTMLButtonElement>('[data-category]')) {
      btn.addEventListener('click', () => {
        this.catalogCategory = btn.dataset.category ?? '';
        this.refreshCatalog();
      });
    }

    const placing = this.host.placementLabel();
    const byCategory = new Map<string, [string, Catalog[string]][]>();
    for (const [type, entry] of Object.entries(this.host.catalog)) {
      if (this.catalogCategory && entry.kategorie !== this.catalogCategory) continue;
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
    container.innerHTML = [...byCategory.entries()].map(([cat, items]) => `
      <div class="catalog-cat">
        <h3>${esc(cat)} <span>${items.length}</span></h3>
        <div class="catalog-grid">
          ${items.map(([type, entry]) => `
            <button class="catalog-item ${placing === type ? 'active' : ''}" data-type="${esc(type)}"
              title="${esc(entry.name)} platzieren">
              <span class="ci-name">${esc(entry.name)}</span>
              <span class="ci-meta">Ø ${fmt(entry.radius * 2)} m · Höhe ${fmt(entry.hoehe)} m</span>
              <span class="ci-type">${esc(type)}</span>
            </button>`).join('')}
        </div>
      </div>`).join('');
    for (const btn of container.querySelectorAll<HTMLButtonElement>('.catalog-item')) {
      btn.addEventListener('click', () => {
        const type = btn.dataset.type;
        if (type) this.host.startPlacement(type);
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
          ${numField('x', 'X (Ost +)', o.x)}${numField('z', 'Z (Süd +)', o.z)}
          ${numField('y', 'Y-Offset über Boden', o.y)}${numField('ryDeg', 'Rotation (°)', rad2deg(o.ry))}
          ${numField('s', 'Skalierung', o.s, '0.05')}
        </div>
        ${actionButtons(true, this.host.getSelectionSet().length)}`;
      this.wireProps(section, (field, value) => {
        if (field === 'type') this.host.updateObject(o.id, { type: value });
        else if (field === 'ryDeg') this.host.updateObject(o.id, { ry: deg2rad(num(value)) });
        else if (field === 's') this.host.updateObject(o.id, { s: Math.max(0.05, num(value)) });
        else this.host.updateObject(o.id, { [field]: num(value) } as Partial<MapObject>);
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
          ${numField('x', 'X (Ost +)', n.x)}${numField('z', 'Z (Süd +)', n.z)}
          ${numField('ryDeg', 'Rotation (°)', rad2deg(n.ry))}${numField('patrol', 'Patrouille (m, 0 = steht)', n.patrol ?? 0, '1')}
          <label class="field wide">ID<span class="readonly">${esc(n.id)}</span></label>
        </div>
        ${actionButtons(false, this.host.getSelectionSet().length)}`;
      this.wireProps(section, (field, value) => {
        if (field === 'name') this.host.updateNpc(n.id, { name: value });
        else if (field === 'kind') this.host.updateNpc(n.id, { kind: value as MapNpc['kind'] });
        else if (field === 'ryDeg') this.host.updateNpc(n.id, { ry: deg2rad(num(value)) });
        else if (field === 'level') this.host.updateNpc(n.id, { level: Math.max(1, Math.round(num(value))) });
        else this.host.updateNpc(n.id, { [field]: num(value) } as Partial<MapNpc>);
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
          ${numField('x', 'X (Ost +)', p.x)}${numField('z', 'Z (Süd +)', p.z)}
          ${numField('ryDeg', 'Rotation (°)', rad2deg(p.ry))}
          <label class="field wide">Eigene ID<span class="readonly">${esc(p.id)}</span></label>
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
          ${numField('x', 'X (Ost +)', map.spawn.x)}${numField('z', 'Z (Süd +)', map.spawn.z)}
          ${numField('yawDeg', 'Blickrichtung (°)', rad2deg(map.spawn.yaw))}
        </div>
        <div class="btn-row"><button class="btn" data-action="focus">Hinsehen (F)</button></div>`;
      this.wireProps(section, (field, value) => {
        if (field === 'yawDeg') this.host.updateSpawn({ yaw: deg2rad(num(value)) });
        else this.host.updateSpawn({ [field]: num(value) } as Partial<GameMap['spawn']>);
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

  private wireProps(section: HTMLElement, onField: (field: string, value: string) => void): void {
    for (const input of section.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-field]')) {
      input.addEventListener('change', () => {
        const field = input.dataset.field;
        if (field) onField(field, input.value);
      });
    }
    for (const btn of section.querySelectorAll<HTMLButtonElement>('[data-action]')) {
      btn.addEventListener('click', () => {
        switch (btn.dataset.action) {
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
    const { errors, warnings } = this.host.validation();
    const v = el('validation-section');
    v.innerHTML = `<h2>Prüfung</h2>` + (errors.length === 0 && warnings.length === 0
      ? '<div class="val-ok">✓ Map ist gültig.</div>'
      : `
        ${errors.length ? `<ul class="val-list errors">${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
        ${warnings.length ? `<ul class="val-list warnings">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}`);
    const s = this.host.stats();
    el('stats-section').innerHTML = `
      <h2>Statistik</h2>
      <div class="stat-grid">
        <div class="stat"><span class="stat-value">${s.objects}</span><span class="stat-label">Objekte</span></div>
        <div class="stat"><span class="stat-value">${s.npcs}</span><span class="stat-label">NPCs</span></div>
        <div class="stat"><span class="stat-value">${s.portals}</span><span class="stat-label">Portale</span></div>
        <div class="stat"><span class="stat-value">${s.drawCallsTotal}</span><span class="stat-label">Draw Calls gesamt (geschätzt)</span></div>
        <div class="stat"><span class="stat-value">${s.drawCallsMaxCell}</span><span class="stat-label">max. pro 32-m-Zelle</span></div>
        <div class="stat"><span class="stat-value">${fmt(s.drawCallsAvgCell)}</span><span class="stat-label">Ø pro belegter Zelle (${s.cells})</span></div>
      </div>
      <p class="hint" style="margin-top:10px">Schätzung: Geometrie-Teile je Objekt, ohne Terrain/Himmel. Zellenraster 32 m, wie ein späteres Streaming-Raster.</p>`;
  }

  refreshDynamic(): void {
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
  draftBanner(text: string | null, onDiscard?: () => void): void {
    const banner = el('draft-banner');
    if (text === null) { banner.hidden = true; banner.innerHTML = ''; return; }
    banner.innerHTML = `<span>${esc(text)}</span><button class="btn" id="draft-discard">Entwurf verwerfen</button>
      <button class="btn" id="draft-keep">Behalten</button>`;
    banner.hidden = false;
    el('draft-keep').addEventListener('click', () => this.draftBanner(null));
    el('draft-discard').addEventListener('click', () => { this.draftBanner(null); onDiscard?.(); });
  }
}

function numField(field: string, label: string, value: number, step = '0.25', attr = 'data-field'): string {
  return `<label class="field">${esc(label)}<input type="number" step="${step}" ${attr}="${field}" value="${round2(value)}" /></label>`;
}
function actionButtons(withGround: boolean, count = 1): string {
  const suffix = count > 1 ? ` (${count})` : '';
  return `<div class="btn-row">
    <button class="btn" data-action="duplicate">Duplizieren${suffix}</button>
    <button class="btn" data-action="focus">Hinsehen</button>
    ${withGround ? '<button class="btn" data-action="ground">Auf Boden</button>' : ''}
    <button class="btn btn-danger" data-action="delete">Löschen${suffix}</button>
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
