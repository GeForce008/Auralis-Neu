// Editor-Quality-of-Life (Minimap, Validierungs-Bericht, Regions-Statistik,
// Tag/Nacht-Vorschau). Reine Logik + Canvas-Zeichnen, keine Map-Änderungen:
// Die Vorschau verändert nur Licht/Himmel des Editors, nie Map-Daten.

import type { GameMap } from '../world/mapformat';
import type { Catalog, Selection } from './types';
import type { PortalTargetInfo } from './panels';
import { EREIGNISSE } from '../game/welt-ereignisse';

// ---------------------------------------------------------- Validierung

export interface ValidationIssue {
  severity: 'error' | 'warning';
  /** Kurze Kategorie, z. B. „Schwebend“, „Portal“, „Doppelte ID“. */
  category: string;
  message: string;
  /** Eintrag, zu dem ein Klick springt (auswählen + hinfliegen). */
  sel?: Selection;
  /** Zielpunkt für den Kamera-Flug, falls kein Eintrag existiert. */
  x?: number;
  z?: number;
  /** Objekt-ID, die per „auf Boden“ reparierbar ist. */
  fixGroundId?: string;
}

/** Ab diesem Y-Offset gilt ein Objekt als schwebend bzw. eingegraben. */
export const FLOAT_THRESHOLD = 0.6;

export function buildValidationReport(
  map: GameMap,
  catalog: Catalog,
  portalTargets: PortalTargetInfo[],
  knownTextures: string[] = [],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const half = map.size / 2;
  const outside = (x: number, z: number): boolean => Math.abs(x) > half || Math.abs(z) > half;
  const fmt = (n: number): string => n.toFixed(1).replace('.', ',');

  if (map.version !== 1) {
    issues.push({ severity: 'error', category: 'Map', message: `Map-Version muss 1 sein, ist ${String(map.version)}.` });
  }
  if (!map.id || !map.name) {
    issues.push({ severity: 'error', category: 'Map', message: 'Map-ID oder Map-Name fehlt.' });
  }
  if (!map.size || map.size < 32 || map.size > 4096) {
    issues.push({ severity: 'error', category: 'Map', message: `Map-Größe ungültig (${map.size} m, erlaubt 32–4096).` });
  }

  // Doppelte IDs über alle Eintrags-Arten hinweg.
  const seen = new Map<string, Selection>();
  const checkId = (id: string, sel: Selection, label: string): void => {
    const first = seen.get(id);
    if (first) {
      issues.push({
        severity: 'error', category: 'Doppelte ID',
        message: `ID „${id}“ ist doppelt vergeben (${label}). Klick springt zum ersten Eintrag.`,
        sel: first,
      });
    } else {
      seen.set(id, sel);
    }
  };
  for (const o of map.objects) checkId(o.id, { kind: 'object', id: o.id }, `Objekt ${o.type}`);
  for (const n of map.npcs) checkId(n.id, { kind: 'npc', id: n.id }, `NPC ${n.name || '(ohne Namen)'}`);
  for (const p of map.portals) checkId(p.id, { kind: 'portal', id: p.id }, `Portal ${p.label || p.id}`);
  for (const pa of map.paths ?? []) checkId(pa.id, { kind: 'path', id: pa.id }, `Weg ${pa.name}`);
  for (const ri of map.rivers ?? []) checkId(ri.id, { kind: 'river', id: ri.id }, `Fluss ${ri.name}`);

  for (const o of map.objects) {
    const sel: Selection = { kind: 'object', id: o.id };
    const name = catalog[o.type]?.name ?? o.type;
    if (!catalog[o.type]) {
      issues.push({ severity: 'warning', category: 'Katalog', message: `„${name}“ (${o.id}): Typ ist nicht im Katalog.`, sel });
    }
    if (o.y > FLOAT_THRESHOLD) {
      issues.push({
        severity: 'warning', category: 'Schwebend',
        message: `„${name}“ schwebt ${fmt(o.y)} m über dem Boden (Y-Offset).`,
        sel, fixGroundId: o.id,
      });
    } else if (o.y < -FLOAT_THRESHOLD) {
      issues.push({
        severity: 'warning', category: 'Eingegraben',
        message: `„${name}“ steckt ${fmt(-o.y)} m im Boden (Y-Offset ${fmt(o.y)}).`,
        sel, fixGroundId: o.id,
      });
    }
    if (outside(o.x, o.z)) {
      issues.push({
        severity: 'warning', category: 'Außerhalb',
        message: `„${name}“ steht außerhalb der Map (${fmt(o.x)}, ${fmt(o.z)}; Grenze ±${fmt(half)}).`,
        sel,
      });
    }
    if (o.s < 0.1 || o.s > 5) {
      issues.push({ severity: 'warning', category: 'Skalierung', message: `„${name}“: ungewöhnliche Skalierung ${fmt(o.s)}.`, sel });
    }
    if (![o.x, o.y, o.z, o.ry, o.s].every(Number.isFinite)) {
      issues.push({ severity: 'error', category: 'Werte', message: `„${name}“ (${o.id}) hat ungültige Zahlenwerte.`, sel });
    }
  }

  for (const n of map.npcs) {
    const sel: Selection = { kind: 'npc', id: n.id };
    if (!n.name.trim()) {
      issues.push({ severity: 'warning', category: 'NPC-Name', message: `NPC ${n.id} hat keinen Namen.`, sel });
    }
    if (outside(n.x, n.z)) {
      issues.push({ severity: 'warning', category: 'Außerhalb', message: `NPC „${n.name || n.id}“ steht außerhalb der Map.`, sel });
    }
  }

  for (const p of map.portals) {
    const sel: Selection = { kind: 'portal', id: p.id };
    const label = p.label || p.id;
    if (p.toPoint) {
      if (outside(p.toPoint.x, p.toPoint.z)) {
        issues.push({ severity: 'warning', category: 'Portal', message: `Schnellreise-Portal „${label}“: Zielpunkt liegt außerhalb der Map.`, sel });
      }
    } else if (!p.toMap || !p.toPortal) {
      issues.push({
        severity: 'error', category: 'Portal ohne Ziel',
        message: `Portal „${label}“ hat kein vollständiges Ziel (Ziel-Map + Ziel-Portal oder Schnellreise-Punkt nötig).`,
        sel,
      });
    } else {
      const target = portalTargets.find((t) => t.mapId === p.toMap);
      if (target && !target.portals.includes(p.toPortal)) {
        issues.push({
          severity: 'error', category: 'Portal ohne Ziel',
          message: `Portal „${label}“: Ziel-Portal „${p.toPortal}“ existiert nicht in Map „${p.toMap}“. Dort muss ein Portal mit genau dieser ID stehen.`,
          sel,
        });
      } else if (!target) {
        issues.push({
          severity: 'warning', category: 'Portal',
          message: `Portal „${label}“: Ziel-Map „${p.toMap}“ ist hier unbekannt – ID prüfen (Datei src/maps/${p.toMap}.json).`,
          sel,
        });
      }
    }
    if (outside(p.x, p.z)) {
      issues.push({ severity: 'warning', category: 'Außerhalb', message: `Portal „${label}“ steht außerhalb der Map.`, sel });
    }
  }

  for (const pa of map.paths ?? []) {
    if (pa.points.some((pt) => outside(pt.x, pt.z))) {
      issues.push({ severity: 'warning', category: 'Außerhalb', message: `Weg „${pa.name}“ hat Punkte außerhalb der Map.`, sel: { kind: 'path', id: pa.id } });
    }
    if (pa.points.length < 2) {
      issues.push({ severity: 'error', category: 'Weg', message: `Weg „${pa.name}“ hat weniger als 2 Punkte.`, sel: { kind: 'path', id: pa.id } });
    }
  }
  for (const ri of map.rivers ?? []) {
    if (ri.points.some((pt) => outside(pt.x, pt.z))) {
      issues.push({ severity: 'warning', category: 'Außerhalb', message: `Fluss „${ri.name}“ hat Punkte außerhalb der Map.`, sel: { kind: 'river', id: ri.id } });
    }
    if (ri.points.some((pt) => pt.y === undefined)) {
      issues.push({ severity: 'warning', category: 'Fluss', message: `Fluss „${ri.name}“: Punkte ohne Wasserhöhe (y) – im Spiel wird die Höhe geraten.`, sel: { kind: 'river', id: ri.id } });
    }
  }

  if (outside(map.spawn.x, map.spawn.z)) {
    issues.push({
      severity: 'warning', category: 'Außerhalb', message: 'Spawn-Punkt liegt außerhalb der Map.',
      sel: { kind: 'spawn', id: 'spawn' },
    });
  }
  if (knownTextures.length > 0 && !knownTextures.includes(map.terrain.texture)) {
    issues.push({ severity: 'warning', category: 'Terrain', message: `Boden-Textur „${map.terrain.texture}“ ist kein bekanntes Textur-Set.` });
  }

  const rank = (i: ValidationIssue): number => (i.severity === 'error' ? 0 : 1);
  return issues.sort((a, b) => rank(a) - rank(b) || a.category.localeCompare(b.category, 'de'));
}

// ---------------------------------------------------------- Regions-Statistik

export interface RegionStat {
  id: string;
  name: string;
  art: string;
  x: number;
  z: number;
  objects: number;
  npcs: number;
  portals: number;
  /** Objekte pro Hektar (Kreisfläche der Region), null ohne Region. */
  densityPerHa: number | null;
  /** Anteil an allen Objekten der Map in Prozent. */
  sharePct: number;
}

/**
 * Objekte/NPCs/Portale der nächstgelegenen Region zuordnen, deren Radius
 * den Punkt enthält; Rest landet in „Außerhalb der Regionen“.
 * Ohne Regionen (Dungeon) gibt es eine Zeile für die ganze Map.
 */
export function regionStats(map: GameMap): RegionStat[] {
  const regions = map.regions ?? [];
  const total = Math.max(1, map.objects.length);
  const rows: RegionStat[] = regions.map((r) => ({
    id: r.id, name: r.name, art: r.art, x: r.x, z: r.z,
    objects: 0, npcs: 0, portals: 0,
    densityPerHa: 0, sharePct: 0,
  }));
  const outsideRow: RegionStat = {
    id: '__outside', name: regions.length ? 'Außerhalb der Regionen' : 'Ganze Map',
    art: '', x: map.spawn.x, z: map.spawn.z,
    objects: 0, npcs: 0, portals: 0, densityPerHa: null, sharePct: 0,
  };
  const assign = (x: number, z: number): RegionStat => {
    let best: RegionStat | null = null;
    let bestDist = Infinity;
    regions.forEach((r, i) => {
      const d = Math.hypot(x - r.x, z - r.z);
      if (d <= r.r && d < bestDist) { best = rows[i]; bestDist = d; }
    });
    return best ?? outsideRow;
  };
  for (const o of map.objects) assign(o.x, o.z).objects++;
  for (const n of map.npcs) assign(n.x, n.z).npcs++;
  for (const p of map.portals) assign(p.x, p.z).portals++;
  for (const row of [...rows, outsideRow]) {
    row.sharePct = (row.objects / total) * 100;
  }
  regions.forEach((r, i) => {
    const areaHa = (Math.PI * r.r * r.r) / 10000;
    rows[i].densityPerHa = areaHa > 0 ? rows[i].objects / areaHa : 0;
  });
  const result = rows.sort((a, b) => b.objects - a.objects);
  if (outsideRow.objects + outsideRow.npcs + outsideRow.portals > 0 || regions.length === 0) {
    result.push(outsideRow);
  }
  return result;
}

/** Häufigste Objekt-Typen der Map (für die Statistik). */
export function topObjectTypes(
  map: GameMap,
  catalog: Catalog,
  limit = 6,
): { type: string; name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const o of map.objects) counts.set(o.type, (counts.get(o.type) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([type, count]) => ({ type, name: catalog[type]?.name ?? type, count }));
}

// ---------------------------------------------------------- Tag/Nacht-Vorschau

export interface DayPreview {
  /** Uhrzeit 0–24. */
  hour: number;
  label: string;
  sunIntensity: number;
  sunColor: number;
  /** Sonnen-Versatz relativ zum Kamera-Ziel (wird im Editor angewendet). */
  sunOffset: { x: number; y: number; z: number };
  hemiIntensity: number;
  hemiSky: number;
  hemiGround: number;
  fogColor: number;
  skyTop: number;
  skyHorizon: number;
  skyBottom: number;
  exposure: number;
}

interface DayKey {
  hour: number;
  sun: number;
  sunColor: [number, number, number];
  hemi: number;
  skyTop: [number, number, number];
  horizon: [number, number, number];
  exposure: number;
}

// Stützstellen über den Tag; dazwischen wird weich überblendet.
const DAY_KEYS: DayKey[] = [
  { hour: 0, sun: 0.55, sunColor: [0.56, 0.66, 0.8], hemi: 0.34, skyTop: [0.04, 0.06, 0.12], horizon: [0.08, 0.11, 0.18], exposure: 0.86 },
  { hour: 5, sun: 0.55, sunColor: [0.60, 0.68, 0.95], hemi: 0.38, skyTop: [0.06, 0.10, 0.22], horizon: [0.18, 0.20, 0.34], exposure: 0.9 },
  { hour: 7, sun: 1.15, sunColor: [1.0, 0.62, 0.38], hemi: 0.42, skyTop: [0.20, 0.34, 0.58], horizon: [0.98, 0.62, 0.40], exposure: 0.95 },
  { hour: 10, sun: 2.55, sunColor: [1.0, 0.94, 0.82], hemi: 0.82, skyTop: [0.24, 0.35, 0.46], horizon: [0.66, 0.71, 0.73], exposure: 1.06 },
  { hour: 13, sun: 2.6, sunColor: [1.0, 0.94, 0.82], hemi: 0.85, skyTop: [0.24, 0.35, 0.46], horizon: [0.66, 0.71, 0.73], exposure: 1.06 },
  { hour: 17, sun: 2.3, sunColor: [1.0, 0.85, 0.62], hemi: 0.72, skyTop: [0.25, 0.36, 0.46], horizon: [0.72, 0.66, 0.58], exposure: 0.99 },
  { hour: 19.5, sun: 0.95, sunColor: [1.0, 0.52, 0.30], hemi: 0.38, skyTop: [0.16, 0.24, 0.48], horizon: [0.96, 0.50, 0.32], exposure: 0.94 },
  { hour: 21.5, sun: 0.55, sunColor: [0.58, 0.66, 0.95], hemi: 0.38, skyTop: [0.05, 0.08, 0.19], horizon: [0.15, 0.18, 0.31], exposure: 0.9 },
  { hour: 24, sun: 0.55, sunColor: [0.56, 0.66, 0.8], hemi: 0.34, skyTop: [0.04, 0.06, 0.12], horizon: [0.08, 0.11, 0.18], exposure: 0.86 },
];

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): number {
  const c = a.map((v, i) => Math.round(255 * Math.max(0, Math.min(1, v + (b[i] - v) * t))));
  return (c[0] << 16) | (c[1] << 8) | c[2];
}
function darken(rgb: number, factor: number): number {
  const r = Math.round(((rgb >> 16) & 255) * factor);
  const g = Math.round(((rgb >> 8) & 255) * factor);
  const b = Math.round((rgb & 255) * factor);
  return (r << 16) | (g << 8) | b;
}

export function dayPhaseLabel(hour: number): string {
  if (hour < 5 || hour >= 22) return 'Nacht';
  if (hour < 8) return 'Morgen';
  if (hour < 11) return 'Vormittag';
  if (hour < 15) return 'Mittag';
  if (hour < 18) return 'Nachmittag';
  if (hour < 20.5) return 'Abend';
  return 'Dämmerung';
}

/** Lichtwerte für eine Uhrzeit (nur Editor-Vorschau, wird nie gespeichert). */
export function dayPreviewAt(hourRaw: number): DayPreview {
  const hour = ((hourRaw % 24) + 24) % 24;
  let a = DAY_KEYS[0];
  let b = DAY_KEYS[DAY_KEYS.length - 1];
  for (let i = 0; i < DAY_KEYS.length - 1; i++) {
    if (hour >= DAY_KEYS[i].hour && hour <= DAY_KEYS[i + 1].hour) {
      a = DAY_KEYS[i];
      b = DAY_KEYS[i + 1];
      break;
    }
  }
  const t = b.hour > a.hour ? (hour - a.hour) / (b.hour - a.hour) : 0;
  const lerp = (u: number, v: number): number => u + (v - u) * t;
  // Sonnenbahn: morgens im Osten (+X), mittags hoch im Süden, abends Westen.
  const sunAngle = ((hour - 6) / 12) * Math.PI; // 6 Uhr = 0, 18 Uhr = π
  const elevation = Math.sin(sunAngle);
  const isDay = elevation > -0.08;
  const sunOffset = isDay
    ? {
        x: Math.cos(sunAngle) * 150,
        y: 28 + Math.max(0, elevation) * 150,
        z: 55,
      }
    : { x: -70, y: 130, z: -40 }; // Mondlicht aus Nordwesten
  const horizon = mixRgb(a.horizon, b.horizon, t);
  return {
    hour,
    label: dayPhaseLabel(hour),
    sunIntensity: lerp(a.sun, b.sun),
    sunColor: mixRgb(a.sunColor, b.sunColor, t),
    sunOffset,
    hemiIntensity: lerp(a.hemi, b.hemi),
    hemiSky: mixRgb(a.skyTop, b.skyTop, t),
    hemiGround: darken(horizon, 0.45),
    fogColor: horizon,
    skyTop: mixRgb(a.skyTop, b.skyTop, t),
    skyHorizon: horizon,
    skyBottom: darken(horizon, 0.62),
    exposure: lerp(a.exposure, b.exposure),
  };
}

// ---------------------------------------------------------- Minimap

export interface MinimapView {
  camX: number;
  camZ: number;
  /** Kamera-Abstand in Metern (für den Sicht-Rahmen). */
  camRadius: number;
  selection: Selection | null;
}

/** Welt -> Minimap-Pixel (Norden = oben, Osten = rechts). */
export function minimapPoint(
  map: GameMap, width: number, height: number, x: number, z: number,
): { px: number; py: number } {
  const half = map.size / 2;
  return {
    px: ((x + half) / map.size) * width,
    py: ((z + half) / map.size) * height,
  };
}

/** Minimap-Pixel -> Weltkoordinaten. */
export function minimapToWorld(
  map: GameMap, width: number, height: number, px: number, py: number,
): { x: number; z: number } {
  const half = map.size / 2;
  return {
    x: (px / width) * map.size - half,
    z: (py / height) * map.size - half,
  };
}

const CATEGORY_COLORS: Record<string, string> = {
  'Gebäude': '#e8b34b',
  'Befestigung': '#c9c2b4',
  'Natur': '#6fae4c',
  'Deko': '#d98cb3',
  'Hafen': '#7fb3d9',
  'Ruinen': '#a08bb0',
  'PBR-Modelle': '#ff8c3a',
};

/**
 * Statische Minimap-Ebene zeichnen (Gelände-Schattierung, Regionen,
 * Wege/Flüsse, Objekte, NPCs, Portale, Spawn). Kamera + Auswahl kommen
 * als Overlay in drawMinimapOverlay, damit sie billig nachführbar sind.
 */
export function drawMinimapBase(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  catalog: Catalog,
  width: number,
  height: number,
  groundHeightAt: (x: number, z: number) => number,
): void {
  const pt = (x: number, z: number): { px: number; py: number } => minimapPoint(map, width, height, x, z);
  ctx.clearRect(0, 0, width, height);

  // Gelände: grobe Höhen-Schattierung (tief = dunkelblau-grün, hoch = hell).
  const cells = 36;
  const cellW = width / cells;
  const cellH = height / cells;
  const half = map.size / 2;
  let minH = Infinity;
  let maxH = -Infinity;
  const heights: number[] = [];
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const x = -half + ((i + 0.5) / cells) * map.size;
      const z = -half + ((j + 0.5) / cells) * map.size;
      const h = groundHeightAt(x, z);
      heights.push(h);
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
  }
  const range = Math.max(1, maxH - minH);
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const t = (heights[j * cells + i] - minH) / range;
      const r = Math.round(24 + t * 52);
      const g = Math.round(42 + t * 58);
      const b = Math.round(34 + t * 30);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(i * cellW - 0.5, j * cellH - 0.5, cellW + 1, cellH + 1);
    }
  }

  // Bodenpinsel-Kreise andeuten.
  for (const paint of map.groundPaint ?? []) {
    const { px, py } = pt(paint.x, paint.z);
    const r = (paint.r / map.size) * width;
    ctx.fillStyle = 'rgba(224,168,60,0.10)';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.5, r), 0, Math.PI * 2);
    ctx.fill();
  }

  // Regionen: Kreis + Name.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const region of map.regions ?? []) {
    const { px, py } = pt(region.x, region.z);
    const r = (region.r / map.size) * width;
    ctx.strokeStyle = 'rgba(224,168,60,0.55)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    const labelW = ctx.measureText(region.name).width + 14;
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    const w = Math.max(labelW, ctx.measureText(region.name).width + 14);
    ctx.fillRect(px - w / 2, py - r - 9, w, 16);
    ctx.fillStyle = '#f2c66d';
    ctx.fillText(region.name, px, py - r - 1);
  }

  // Wege + Flüsse als Linien.
  const drawLine = (points: { x: number; z: number }[], color: string, lineWidth: number): void => {
    if (points.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, i) => {
      const { px, py } = pt(p.x, p.z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  };
  for (const river of map.rivers ?? []) drawLine(river.points, 'rgba(80,150,220,0.85)', Math.max(2, (river.width / map.size) * width));
  for (const path of map.paths ?? []) drawLine(path.points, 'rgba(214,192,150,0.8)', Math.max(1.4, (path.width / map.size) * width));

  // Objekte als Punkte, Farbe nach Kategorie.
  for (const o of map.objects) {
    const { px, py } = pt(o.x, o.z);
    if (px < -3 || py < -3 || px > width + 3 || py > height + 3) continue;
    const cat = catalog[o.type]?.kategorie ?? '';
    ctx.fillStyle = CATEGORY_COLORS[cat] ?? '#d7dde8';
    const size = Math.max(1.6, Math.min(4.5, ((catalog[o.type]?.radius ?? 1.5) * o.s / map.size) * width * 2));
    ctx.fillRect(px - size / 2, py - size / 2, size, size);
  }

  // Dynamische Ereignis-Orte (v1.7.1, nur Oberwelt): orange Raute am
  // Zentrum, damit der Mapper sieht, wo Markttag/Karawane/Banditen
  // spawnen und dort nichts zubaut. Reine Anzeige, keine Map-Daten.
  if (map.id === 'welt') {
    for (const ev of EREIGNISSE) {
      const { px, py } = pt(ev.x, ev.z);
      ctx.fillStyle = '#ff8c3a';
      ctx.beginPath();
      ctx.moveTo(px, py - 6);
      ctx.lineTo(px + 5, py);
      ctx.lineTo(px, py + 6);
      ctx.lineTo(px - 5, py);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,14,20,0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // NPCs (türkis, Questgeber gold mit Ring), Portale, Spawn.
  for (const n of map.npcs) {
    const { px, py } = pt(n.x, n.z);
    const questgeber = n.kind === 'questgeber';
    ctx.fillStyle = questgeber ? '#ffd75e' : '#3ec6b8';
    ctx.beginPath();
    ctx.arc(px, py, questgeber ? 3.2 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = questgeber ? '#8a6a14' : 'rgba(10,14,20,0.8)';
    ctx.lineWidth = questgeber ? 1.6 : 1;
    ctx.stroke();
  }
  for (const p of map.portals) {
    const { px, py } = pt(p.x, p.z);
    ctx.fillStyle = '#b07fe8';
    ctx.beginPath();
    ctx.moveTo(px, py - 5);
    ctx.lineTo(px + 4, py);
    ctx.lineTo(px, py + 5);
    ctx.lineTo(px - 4, py);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e9dcff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const spawn = pt(map.spawn.x, map.spawn.z);
  ctx.strokeStyle = '#57c785';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(spawn.px, spawn.py, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#57c785';
  ctx.beginPath();
  ctx.arc(spawn.px, spawn.py, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Rahmen + Norden.
  ctx.strokeStyle = 'rgba(224,168,60,0.7)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, width - 1.5, height - 1.5);
  ctx.fillStyle = '#f2c66d';
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('N', width / 2, 11);
}

/** Kamera-Marke + Auswahl-Ring über die statische Ebene legen. */
export function drawMinimapOverlay(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  width: number,
  height: number,
  view: MinimapView,
  selectionPos: { x: number; z: number } | null,
): void {
  const cam = minimapPoint(map, width, height, view.camX, view.camZ);
  const viewR = Math.max(5, (view.camRadius / map.size) * width);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cam.px, cam.py, viewR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cam.px, cam.py, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,14,20,0.9)';
  ctx.stroke();
  if (selectionPos) {
    const sel = minimapPoint(map, width, height, selectionPos.x, selectionPos.z);
    ctx.strokeStyle = '#e0a83c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sel.px, sel.py, 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}
