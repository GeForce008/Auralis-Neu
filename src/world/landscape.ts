// Auralis Neu – Landschafts-Geometrie: Wege, Flüsse, Flora-Streuung.
// Alles aus den Linien-Daten der Map (paths/rivers) bzw. deterministisch
// aus dem Flora-Seed. Keine Einzelobjekte in der JSON, keine Lizenz-Assets.

import * as THREE from 'three';
import type { GameMap, MapLinePoint, MapPath, MapRiver } from './mapformat';
import type { Terrain } from './terrain';

export interface LineHit {
  dist: number;
  /** Interpolierte Wasserhöhe (Fluss) bzw. Punkt-Y, falls vorhanden. */
  y: number;
  /** Nächster Punkt auf der Linie. */
  x: number; z: number;
  /** Laufende Länge bis zum nächsten Punkt (für UVs). */
  along: number;
}

const boundsCache = new WeakMap<MapLinePoint[], { minX: number; maxX: number; minZ: number; maxZ: number }>();
export function lineBounds(points: MapLinePoint[]): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let b = boundsCache.get(points);
  if (!b) {
    b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const q of points) {
      b.minX = Math.min(b.minX, q.x); b.maxX = Math.max(b.maxX, q.x);
      b.minZ = Math.min(b.minZ, q.z); b.maxZ = Math.max(b.maxZ, q.z);
    }
    boundsCache.set(points, b);
  }
  return b;
}

/** Abstand + interpolierte Höhe zum nächsten Punkt einer Polylinie.
 *  Läuft beim Laden millionenfach (Splat/Flora/heightAt): Vergleich über
 *  quadrierte Abstände, Wurzel nur einmal am Ende, keine Zwischen-Objekte.
 *  Ergebnis identisch zur hypot-Variante. */
export function nearestOnLine(points: MapLinePoint[], x: number, z: number): LineHit {
  let bestD2 = Infinity, bestY = 0, bestX = x, bestZ = z, bestAlong = 0;
  let along = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    const len = Math.sqrt(len2) || 0.0001;
    const t = len2 > 0
      ? Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2))
      : 0;
    const px = a.x + abx * t, pz = a.z + abz * t;
    const dx = x - px, dz = z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestY = (a.y ?? 0) + ((b.y ?? a.y ?? 0) - (a.y ?? 0)) * t;
      bestX = px; bestZ = pz; bestAlong = along + len * t;
    }
    along += len;
  }
  return { dist: Math.sqrt(bestD2), y: bestY, x: bestX, z: bestZ, along: bestAlong };
}

export function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Deterministischer Zufall (mulberry32) für Flora/Fauna-Streuung. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface RibbonOpts {
  width: number;
  /** Y je Stützpunkt (Welt), sonst Terrainhöhe + lift. */
  yAt?: (x: number, z: number, along: number) => number;
  lift?: number;
  /** UV-Wiederholung quer/längs in Metern je Kachel. */
  uvMeters?: number;
  color?: number | [number, number, number];
  /** Rand absenken (Wegkante ins Terrain blenden). */
  edgeDrop?: number;
}

/**
 * Band entlang einer Linie, alle ~2 m ein Querschnitt mit 9 Spalten –
 * folgt dem Terrain, keine schwebende Platte. v0.6.0: Breite schwankt
 * organisch (Noise), Spurrillen-Abnutzung über Vertex-Farben, aEdge-
 * Attribut (-0.62..0.62) für weiches Alpha-Ausblenden am Rand.
 */
export function ribbonGeometry(
  points: MapLinePoint[], terrain: Terrain, opts: RibbonOpts,
): THREE.BufferGeometry {
  // Linie verdichten (Catmull-Rom-artig über Spline-Kurve)
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p.x, p.y ?? 0, p.z)), false, 'catmullrom', 0.35,
  );
  const length = curve.getLength();
  const steps = Math.max(2, Math.ceil(length / 2));
  const cols = [-0.62, -0.5, -0.38, -0.24, -0.1, 0, 0.1, 0.24, 0.38, 0.5, 0.62];
  const pos: number[] = [], uv: number[] = [], col: number[] = [], edge: number[] = [], idx: number[] = [];
  const c = Array.isArray(opts.color) ? new THREE.Color(...opts.color) : new THREE.Color(opts.color ?? 0xffffff);
  const uvM = opts.uvMeters ?? 3.6;
  const seed = Math.round((points[0]?.x ?? 0) * 13 + (points[0]?.z ?? 0) * 7);
  const p = new THREE.Vector3(), tan = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPoint(t, p);
    curve.getTangent(t, tan);
    const nx = -tan.z, nz = tan.x;
    const along = length * t;
    // Unregelmäßige Breite + leichtes seitliches Wandern der Mitte
    const widthNow = opts.width * (0.88
      + hash2(Math.floor(along / 11), seed, 5) * 0.1
      + Math.sin(along * 0.11 + seed) * 0.07);
    const sway = Math.sin(along * 0.07 + seed * 2.3) * opts.width * 0.05;
    for (let j = 0; j < cols.length; j++) {
      const f = cols[j];
      const x = p.x + nx * (f * widthNow + sway);
      const z = p.z + nz * (f * widthNow + sway);
      let y = opts.yAt ? opts.yAt(x, z, along) : terrain.heightAt(x, z) + (opts.lift ?? 0.06);
      if (opts.edgeDrop && Math.abs(f) > 0.5) y -= opts.edgeDrop;
      pos.push(x, y, z);
      uv.push((f * widthNow) / uvM, along / uvM);
      edge.push(f);
      // Abnutzung: Spurrillen dunkler, Mitte heller abgetreten, Rand erdig
      const rut = Math.exp(-(((Math.abs(f) - 0.24) / 0.09) ** 2));
      const wear = 1 - rut * 0.22 + (1 - Math.abs(f) / 0.62) * 0.06
        + (hash2(Math.floor(along / 3), j * 31 + seed, 9) - 0.5) * 0.09;
      const shade = (Math.abs(f) > 0.5 ? 0.8 : 1) * wear;
      col.push(c.r * shade, c.g * shade, c.b * shade);
    }
    if (i < steps) {
      const a = i * cols.length;
      for (let j = 0; j < cols.length - 1; j++) {
        idx.push(a + j, a + j + 1, a + j + cols.length);
        idx.push(a + j + 1, a + j + 1 + cols.length, a + j + cols.length);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function pathGeometry(path: MapPath, terrain: Terrain): THREE.BufferGeometry {
  return ribbonGeometry(path.points, terrain, {
    width: path.width, lift: 0.07, edgeDrop: 0.16, uvMeters: 2.4,
    color: path.kind === 'pflaster' ? [1.15, 1.12, 1.05] : path.kind === 'sandweg' ? [1.3, 1.18, 0.92] : [1.65, 1.42, 1.12],
  });
}

export function riverWaterGeometry(river: MapRiver, terrain: Terrain): THREE.BufferGeometry {
  return ribbonGeometry(river.points, terrain, {
    width: river.width,
    yAt: (x, z) => {
      const hit = nearestOnLine(river.points, x, z);
      // Wasser folgt der Punkt-Höhe, fällt aber nie unter das Bett + 0,25 m
      return Math.max(hit.y, terrain.heightAt(hit.x, hit.z) + 0.22);
    },
    uvMeters: 5,
    color: 0xffffff,
  });
}

/** Weg-Material-Key je Art (Textur-Sets aus dem Katalog). */
export function pathMaterialKey(path: MapPath): string {
  return path.kind === 'pflaster' ? 'cobble' : path.kind === 'sandweg' ? 'sand' : 'dirt';
}

// ---------- Flora-Streuung ----------

function hash2(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export interface FloraSpot {
  x: number; z: number; y: number;
  kind: 'gras' | 'busch' | 'blumen' | 'farn' | 'schilf' | 'pilze';
  scale: number; ry: number; tint: number;
}

/**
 * Flora deterministisch über die Welt streuen: dichter im Wald, spärlich
 * in der Stadt, Schilf am Flussufer, nichts auf Wegen/im Wasser/in
 * Gebäuden (Objekt-Fußabdrücke werden ausgespart).
 */
/**
 * @param dichteFaktor Anzeige-Dichte aus den Einstellungen (1 = wie in
 * der Map vorgesehen). Ändert nur die Streuung, nie die Map-Daten.
 */
/**
 * Vorab berechnete Flora-Streuung (Ladezeit): main.ts rechnet die Spots,
 * während die Texturen noch laden (Netz/Worker), chunks.build verbraucht
 * das Ergebnis dann einmalig statt es seriell nach den Texturen zu
 * rechnen. Verbrauchs-Cache: Eintrag wird beim Abholen gelöscht, jede
 * spätere Streuung (z. B. Flora-Dichte ändern) rechnet frisch.
 */
const floraVorab = new WeakMap<Terrain, { map: GameMap; dichte: number; spots: FloraSpot[] }>();
export function floraSpotsVorab(map: GameMap, terrain: Terrain, dichteFaktor = 1): void {
  floraVorab.set(terrain, { map, dichte: dichteFaktor, spots: floraSpotsRechnen(map, terrain, dichteFaktor) });
}

export function floraSpots(map: GameMap, terrain: Terrain, dichteFaktor = 1): FloraSpot[] {
  const vorab = floraVorab.get(terrain);
  if (vorab && vorab.map === map && vorab.dichte === dichteFaktor) {
    floraVorab.delete(terrain);
    return vorab.spots;
  }
  return floraSpotsRechnen(map, terrain, dichteFaktor);
}

function floraSpotsRechnen(map: GameMap, terrain: Terrain, dichteFaktor = 1): FloraSpot[] {
  const flora = map.flora;
  if (!flora || flora.density <= 0 || dichteFaktor <= 0) return [];
  const rand = rng(flora.seed);
  const spots: FloraSpot[] = [];
  const half = map.size / 2 - 14;
  // Objekt-Raster (16 m) statt 800 Objekte je Streu-Zelle zu prüfen.
  // Zahlen-Key statt String-Key (32k Zellen × 9 Lookups beim Laden).
  const gridKey = (gx: number, gz: number) => (gx + 512) * 1024 + (gz + 512);
  const grid = new Map<number, { x: number; z: number }[]>();
  for (const o of map.objects) {
    const key = gridKey(Math.floor(o.x / 16), Math.floor(o.z / 16));
    const arr = grid.get(key) ?? [];
    arr.push(o);
    grid.set(key, arr);
  }
  const nearObject = (x: number, z: number, r: number): boolean => {
    const gx = Math.floor(x / 16), gz = Math.floor(z / 16);
    const r2 = r * r;
    for (let i = gx - 1; i <= gx + 1; i++) {
      for (let j = gz - 1; j <= gz + 1; j++) {
        for (const o of grid.get(gridKey(i, j)) ?? []) {
          const dx = o.x - x, dz = o.z - z;
          if (dx * dx + dz * dz < r2) return true;
        }
      }
    }
    return false;
  };
  const regionen = (map.regions ?? []).map((r) => ({ ...r, r2: r.r * r.r }));
  const regionAt = (x: number, z: number) => {
    let best: { id: string; d: number } | null = null;
    let bestQ = Infinity;
    for (const r of regionen) {
      const dx = x - r.x, dz = z - r.z;
      const q = (dx * dx + dz * dz) / r.r2; // (d/r)², Wurzel nur für den Sieger
      if (q < bestQ) { bestQ = q; best = { id: r.id, d: Math.sqrt(q) }; }
    }
    return best;
  };
  // Raster mit Jitter: gleichmäßige, aber natürliche Verteilung.
  // v1.1.0: 14 -> 10 m (1,96× Zellen) + höhere Chancen unten =
  // deutlich dichtere Flora. Ladezeit-Schutz: harte Obergrenze am
  // Ende (gleichmäßiges Ausdünnen), damit Editor-Dichte 2 ×
  // Anzeige-Dichte 1,5 die Merge-Zeit nicht explodieren lässt.
  const cell = 10;
  for (let gx = -half; gx < half; gx += cell) {
    for (let gz = -half; gz < half; gz += cell) {
      const x = gx + rand() * cell, z = gz + rand() * cell;
      const region = regionAt(x, z);
      const inCity = region?.id === 'grauwacht' && region.d < 0.55;
      const inForest = region?.id === 'wald';
      const inHarbor = region?.id === 'hafen';
      // Weg-/Flussabstand zuerst: Ränder bekommen gezielt Flora (v0.6.0)
      let pathEdge = Infinity; // Abstand zur Wegkante (negativ = auf dem Weg)
      for (const p of map.paths ?? []) {
        const b = lineBounds(p.points);
        if (x < b.minX - 8 || x > b.maxX + 8 || z < b.minZ - 8 || z > b.maxZ + 8) continue;
        pathEdge = Math.min(pathEdge, nearestOnLine(p.points, x, z).dist - p.width * 0.5);
      }
      if (pathEdge < -0.9) continue; // Wegkern frei, Rand darf zuwachsen
      let riverDist = Infinity;
      for (const r of map.rivers ?? []) {
        const b = lineBounds(r.points);
        if (x < b.minX - 12 || x > b.maxX + 12 || z < b.minZ - 12 || z > b.maxZ + 12) continue;
        riverDist = Math.min(riverDist, nearestOnLine(r.points, x, z).dist - r.width / 2);
      }
      if (riverDist < -0.4) continue; // im Wasser
      // v1.1.0: Dichte je Fläche deutlich hoch. Achtung Sättigung:
      // chance wird mit flora.density (Welt 1,35) multipliziert und
      // bei 1 gekappt – Wald/Offenland waren schon nahe dran. Das
      // feinere Raster (1,96× Zellen) trägt dort den Zuwachs, die
      // Chancen steigen v. a., wo es kahl war (Stadt 0,10->0,17 =
      // ~3,3× je Fläche, Hafen 0,42->0,44). Wald 0,90->0,66 und
      // sonst 0,62->0,44 sehen nach weniger aus, sind je m² aber
      // ~1,8-2× (Zellenfläche 196 -> 100 m²). Gemessen Welt:
      // 11.470 -> 21.391 Spots (1,86×, Faktor 1) statt 27.000 bei naiv hohen Chancen
      // (die hätten Merge-Zeit/Vertex-RAM mehr als verdoppelt).
      let chance = inCity ? 0.17 : inForest ? 0.66 : inHarbor ? 0.44 : 0.44;
      chance *= flora.density * dichteFaktor;
      // Feuchte Senken / Waldnähe dichter (Noise-Fleckigkeit);
      // Boden angehoben (0,45->0,55): weniger kahle Flecken.
      chance *= 0.55 + hash2(Math.floor(x / 55), Math.floor(z / 55), flora.seed) * 1.05;
      // Ufer + Wegrand: deutlich dichter bewachsen, kaschiert Kanten
      if (riverDist < 6) chance *= 2.2;
      if (pathEdge < 2.6) chance *= 2.0;
      if (rand() > chance) continue;
      if (nearObject(x, z, inCity ? 3.8 : 2.3)) continue;
      const y = terrain.heightAt(x, z);
      const roll = rand();
      let kind: FloraSpot['kind'];
      // v1.1.0: mehr Büsche (8->11 %) und Blumen (13->16 %),
      // Wegrand blüht mit statt nur Gras. Bewusst nicht mehr:
      // Busch/Blumen/Pilze kosten 1.580/2.458/2.308 Dreiecke je
      // Spot (Gras nur 110) – Pilze deshalb 7->3 %, sonst
      // explodieren Merge-Ladezeit und Vertex-RAM statt nur
      // die Spot-Zahl (gemessen: Mix oben = 19,8 Mio. Flora-
      // Dreiecke = 2,56×, dieser Mix 15,2 Mio. = 1,97×).
      if (pathEdge < 1.6) kind = roll < 0.58 ? 'gras' : roll < 0.86 ? 'blumen' : 'busch';
      else if (riverDist < 4.6 && roll < 0.82) kind = 'schilf';
      else if (roll < 0.52) kind = 'gras';
      else if (roll < 0.63) kind = 'busch';
      else if (roll < 0.79) kind = 'blumen';
      else if (roll < 0.97) kind = inForest ? 'farn' : 'gras';
      else kind = 'pilze';
      spots.push({
        x, z, y, kind,
        // v1.1.0: etwas größer (Ø-Skala 1,26 -> 1,44)
        scale: (kind === 'pilze' ? 0.62 : kind === 'busch' ? 0.85 : 1.08) + rand() * 0.8,
        ry: rand() * Math.PI * 2,
        tint: 0.78 + rand() * 0.3,
      });
    }
  }
  // Ladezeit-Obergrenze (v1.1.0): max. ~0,82 Spots je 10-m-Zelle der
  // Map-Fläche (Welt 1792 m ≈ 26.300). Greift nur bei extremer
  // Dichte-Kombination (Editor 2 × Anzeige 1,5); ausgedünnt wird
  // gleichmäßig per Schrittweite, nicht einseitig abgeschnitten –
  // Verteilung bleibt erhalten, Merge-Zeit in chunks.ts gedeckelt.
  const maxSpots = Math.round(((map.size / cell) ** 2) * 0.82);
  if (spots.length > maxSpots) {
    const schritt = spots.length / maxSpots;
    const duenn: FloraSpot[] = [];
    for (let i = 0; i < maxSpots; i++) duenn.push(spots[Math.floor(i * schritt)]);
    return duenn;
  }
  return spots;
}
