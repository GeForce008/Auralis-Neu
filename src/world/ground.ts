// Auralis Neu – Dynamisches Boden-Blending (v0.6.0 Terrain-Blend-Pass,
// Grafik-Paket nach v1.7.2: Ronnys „Schachbrett/Kachel, kindisch“).
// Ursachen waren: Detail-Wiederholung alle 3,4 m achsparallel, Normal-/
// Roughness-Maps ungewarpt im selben Raster (Licht-Schachbrett), Gras-/
// Erd-Texturen sind weiche Flecken ohne Korn, Pflaster ist ein regel-
// mäßiges Rechteck-Raster. Gegenmittel im Shader (kein Extra-Draw-Call,
// Texturen bleiben 1024): Domain-Warp auch auf den Detail-Koordinaten
// (Pflasterreihen biegen sich), größere Skalen + Rotation je Layer,
// geschärfte Layer-Übergänge mit rauen Kanten, Makro-/Trocken-/Feucht-
// Flecken in drei Skalen, prozedurales Korn + Mikro-Relief (mit
// fwidth-Distanz-Fade gegen Shimmern), erdige entsättigte Layer-Töne,
// Normal-/Roughness-Samples gewarpt und gedämpft.
// Ronnys Auftrag: Bodentexturen passen zum Umfeld, keine harten Kacheln,
// weiche Kanten an Wegen/Flüssen.
//
// Verfahren: Zwei Splat-Steuerkarten (512², nur Gewichte – die Detail-
// Texturen bleiben 1024 KTX2) werden aus Map-Daten berechnet: Regionen
// (Wald=Moos/Waldboden, Hafen=Sand, Stadt=Pflaster), Wege (Dirt/Pflaster/
// Sand mit weichem Rand), Flussufer (nasser Sand/Schlamm), Hangneigung
// (Fels), Noise-Flecken (Makro-Variation) und Editor-Bodenpinsel.
// Im Shader werden 6 Detail-Sets (grass/moss/dirt/sand/stone/cobble)
// mit Domain-Warp (Noise verzieht die Splat-Kanten organisch) und
// Doppel-Sampling in zwei Skalen/Rotationen gemischt, damit keine
// Textur-Wiederholung als Kachelmuster auffällt. Ein Draw Call wie bisher.

import * as THREE from 'three';
import type { GameMap } from './mapformat';
import { lineBounds, nearestOnLine, smooth01 } from './landscape';
import type { Terrain } from './terrain';

function hash2(ix: number, iz: number, seed: number): number {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Noise in [0,1] mit Meter-Skala, 2 Oktaven. */
function noiseM(x: number, z: number, scale: number, seed: number): number {
  return valueNoise(x / scale, z / scale, seed) * 0.68
    + valueNoise(x / (scale * 0.37), z / (scale * 0.37), seed + 7) * 0.32;
}

export interface SplatMaps {
  /** R=Moos/Waldboden, G=Dirt, B=Sand, A=Fels */
  a: THREE.DataTexture;
  /** R=Pflaster, G=nass (dunkler+glatter), B=Makro-Tönung, A=frei */
  b: THREE.DataTexture;
  resolution: number;
  dispose(): void;
}

/**
 * Vorab berechnete Splat-Karten (Ladezeit): main.ts rechnet sie, während
 * die Texturen noch laden; loader.terrainMaterial holt das Ergebnis über
 * computeSplat einmalig ab (Verbrauchs-Cache, Eintrag wird gelöscht).
 * Der Editor ruft nie vorab auf und bekommt wie bisher immer eine frische
 * Berechnung – wichtig, weil er die alte Splat-Textur vorher disposed.
 */
const splatVorab = new WeakMap<Terrain, { map: GameMap; splat: SplatMaps }>();
export function computeSplatVorab(map: GameMap, terrain: Terrain): void {
  splatVorab.set(terrain, { map, splat: computeSplatRechnen(map, terrain) });
}

/**
 * Splat-Gewichte aus der Map berechnen. Läuft beim Map-Laden/Editor-
 * Terrain-Rebuild; 512² bei großer Welt (~3,5 m/Texel, Shader-Warp
 * bricht die Kanten organisch auf), sonst 256².
 */
export function computeSplat(map: GameMap, terrain: Terrain): SplatMaps {
  const vorab = splatVorab.get(terrain);
  if (vorab && vorab.map === map) {
    splatVorab.delete(terrain);
    return vorab.splat;
  }
  return computeSplatRechnen(map, terrain);
}

function clamp255(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
}

function computeSplatRechnen(map: GameMap, terrain: Terrain): SplatMaps {
  const res = map.size > 900 ? 512 : 256;
  const half = map.size / 2;
  const step = map.size / res;
  const dataA = new Uint8Array(res * res * 4);
  const dataB = new Uint8Array(res * res * 4);
  const seed = map.terrain.seed;
  const outdoor = map.terrain.heightScale > 0;

  // Höhenraster zuerst (Hangneigung aus Nachbarn statt Extra-Samples)
  const heights = new Float32Array(res * res);
  for (let iz = 0; iz < res; iz++) {
    const z = -half + (iz + 0.5) * step;
    for (let ix = 0; ix < res; ix++) {
      heights[iz * res + ix] = terrain.heightAt(-half + (ix + 0.5) * step, z);
    }
  }

  // Abgeleitete Werte einmal statt je Texel (512² = 262k Durchläufe).
  const paths = (map.paths ?? []).map((p) => ({
    p, b: lineBounds(p.points), reach: p.width * 0.5 + 4.5,
    // Kern ist 0 ab d >= width*0,64+1,6; Wobble senkt d um max. 1,3 –
    // darüber kann man sich die Noise-Rechnung sparen (exakt, kein Trick).
    kernNullAb: p.width * 0.64 + 1.6 + 1.3,
  }));
  const rivers = (map.rivers ?? []).map((r) => {
    const halfW = r.width / 2;
    return {
      r, b: lineBounds(r.points), halfW, reach: halfW + 9,
      // Ufer+Nass sind 0 ab d >= halfW*1,3+3,4; Wobble senkt um max. 1,6.
      nullAb: halfW * 1.3 + 3.4 + 1.6,
    };
  });
  // Übersprung-Radius je Region: Grauwacht-Pflasterkern reicht bis
  // d=98, auch wenn r kleiner wäre – deshalb das Maximum nehmen.
  const regions = (map.regions ?? []).map((r) => ({
    ...r, skip2: (Math.max(r.r, r.id === 'grauwacht' ? 98 : 0) + 35) ** 2,
  }));
  const paint = (map.groundPaint ?? []).map((g) => ({ ...g, reichweite: g.r * 1.175 }));

  for (let iz = 0; iz < res; iz++) {
    const z = -half + (iz + 0.5) * step;
    for (let ix = 0; ix < res; ix++) {
      const x = -half + (ix + 0.5) * step;
      const i = iz * res + ix;
      let moss = 0, dirt = 0, sand = 0, stone = 0, cobble = 0, wet = 0;

      if (outdoor) {
        // Makro-Flecken: trockene/erdige Stellen im Gras, Moos-Senken.
        // Drei Skalen (46/13/29 m), damit keine gleichmäßige Wiese
        // entsteht: große Trockenzonen, mittlere Erdinseln, Moos nur
        // in den feuchten Senken dazwischen.
        const fleck = noiseM(x, z, 46, seed + 31);
        const fleck2 = noiseM(x, z, 13, seed + 57);
        const trocken = noiseM(x, z, 29, seed + 63);
        dirt += smooth01((fleck - 0.5) / 0.3) * 0.55 * (0.45 + fleck2 * 0.75);
        dirt += smooth01((trocken - 0.58) / 0.26) * 0.34 * (0.4 + fleck2 * 0.6);
        moss += smooth01((0.42 - fleck) / 0.3) * 0.44 * (0.55 + fleck2 * 0.6);

        // Regionen: Umfeld bestimmt den Boden. Der Rand-Noise ist für
        // alle Regionen derselbe Wert – einmal rechnen statt 7× je Texel
        // (das war der größte Einzelposten in computeSplat).
        const regionNoise = (noiseM(x, z, 60, seed + 91) - 0.5) * 70;
        for (const r of regions) {
          const dx = x - r.x, dz = z - r.z;
          // Noise verschiebt d um höchstens ±35: weiter weg ist t sicher 0
          // (auch der Grauwacht-Kern), Region komplett überspringen.
          if (dx * dx + dz * dz > r.skip2) continue;
          const d = Math.sqrt(dx * dx + dz * dz) + regionNoise;
          const t = smooth01(1 - d / r.r);
          if (r.id === 'wald') {
            moss += t * (0.55 + fleck2 * 0.4);
            dirt += t * 0.34 * fleck2;
          } else if (r.id === 'hafen') {
            sand += t * (0.34 + fleck2 * 0.34);
            dirt += t * 0.18;
          } else if (r.id === 'grauwacht') {
            // Stadt: Pflaster-Kern, erdiger Ring, Gras außen
            const core = smooth01(1 - Math.max(0, d - 52) / 46);
            // Kern nicht flächig satt: Erde/Gras bricht ins Pflaster,
            // sonst liest sich die Stadt als eine Schachbrett-Platte.
            cobble += core * (0.58 + fleck2 * 0.42);
            dirt += t * 0.3 * (1 - core) * (0.4 + fleck2 * 0.6);
          }
        }

        // Hangneigung -> Fels (Klippen, Randberge, Flussböschung)
        const hx = heights[iz * res + Math.min(res - 1, ix + 1)] - heights[iz * res + Math.max(0, ix - 1)];
        const hz = heights[Math.min(res - 1, iz + 1) * res + ix] - heights[Math.max(0, iz - 1) * res + ix];
        const slope = Math.hypot(hx, hz) / (2 * step);
        stone += smooth01((slope - 0.32) / 0.45) * (0.65 + fleck2 * 0.35);
        const edge = Math.max(Math.abs(x), Math.abs(z)) / half;
        if (edge > 0.86) stone += smooth01((edge - 0.86) / 0.12) * 0.55;
      }

      // Wege: Kern satt, Rand weich + Noise-verzerrt ins Gras auslaufen
      for (const { p, b, reach, kernNullAb } of paths) {
        if (x < b.minX - reach || x > b.maxX + reach || z < b.minZ - reach || z > b.maxZ + reach) continue;
        const hit = nearestOnLine(p.points, x, z);
        if (hit.dist >= kernNullAb) continue; // Kern sicher 0, Noise sparen
        const wobble = (noiseM(x, z, 7, seed + 13) - 0.5) * 2.6;
        const d = hit.dist + wobble;
        const core = smooth01(1 - Math.max(0, d - p.width * 0.34) / (p.width * 0.3 + 1.6));
        if (core <= 0) continue;
        const worn = 0.7 + noiseM(x, z, 5, seed + 21) * 0.42;
        if (p.kind === 'pflaster') cobble = Math.max(cobble, core * worn);
        else if (p.kind === 'sandweg') sand = Math.max(sand, core * worn);
        else dirt = Math.max(dirt, core * worn);
        // Abgetretener Saum neben dem Weg
        dirt = Math.max(dirt, core * 0.45);
      }

      // Fluss: Bett = nasser Schlamm/Sand, Uferstreifen weich, Kies außen
      for (const { r, b, halfW, reach, nullAb } of rivers) {
        if (x < b.minX - reach || x > b.maxX + reach || z < b.minZ - reach || z > b.maxZ + reach) continue;
        const hit = nearestOnLine(r.points, x, z);
        if (hit.dist >= nullAb) continue; // Ufer+Nass sicher 0, Noise sparen
        const wobble = (noiseM(x, z, 9, seed + 41) - 0.5) * 3.2;
        const d = hit.dist + wobble;
        const bank = smooth01(1 - Math.max(0, d - halfW * 0.55) / (halfW * 0.75 + 3.4));
        if (bank > 0) {
          sand = Math.max(sand, bank * (0.58 + noiseM(x, z, 6, seed + 43) * 0.3));
          dirt = Math.max(dirt, bank * 0.55);
          moss = Math.max(moss, bank * 0.35 * noiseM(x, z, 11, seed + 47));
        }
        // Nass: unter/knapp über Wasserhöhe -> dunkler, glatter (Shader)
        const h = heights[i];
        wet = Math.max(wet, smooth01(1 - Math.max(0, d - halfW * 0.7) / (halfW * 0.6 + 2.2))
          * smooth01(1 - Math.max(0, h - hit.y) / 1.1));
      }

      // Editor-Bodenpinsel: weiche Kreise, über allem anderen.
      // Noise senkt d um höchstens 0,175·r: weiter weg sicher draußen.
      for (const g of paint) {
        const gdx = x - g.x, gdz = z - g.z;
        if (gdx > g.reichweite || gdx < -g.reichweite
          || gdz > g.reichweite || gdz < -g.reichweite) continue;
        const d = Math.sqrt(gdx * gdx + gdz * gdz) + (noiseM(x, z, 8, seed + 71) - 0.5) * g.r * 0.35;
        if (d > g.r) continue;
        const t = smooth01(1 - Math.max(0, d - g.r * 0.45) / (g.r * 0.55)) * 0.95;
        if (t <= 0) continue;
        if (g.kind === 'moos') moss = Math.max(moss, t);
        else if (g.kind === 'dirt') dirt = Math.max(dirt, t);
        else if (g.kind === 'sand') sand = Math.max(sand, t);
        else if (g.kind === 'fels') stone = Math.max(stone, t);
        else if (g.kind === 'pflaster') cobble = Math.max(cobble, t);
        else { // gras: alles andere zurückdrängen
          moss *= 1 - t; dirt *= 1 - t; sand *= 1 - t; stone *= 1 - t; cobble *= 1 - t;
        }
      }

      dataA[i * 4] = clamp255(moss);
      dataA[i * 4 + 1] = clamp255(dirt);
      dataA[i * 4 + 2] = clamp255(sand);
      dataA[i * 4 + 3] = clamp255(stone);
      dataB[i * 4] = clamp255(cobble);
      dataB[i * 4 + 1] = clamp255(wet);
      // Makro-Tönung (große Helligkeits-/Farbvariation gegen Kacheln):
      // mehr Kontrast + dritte Skala, der Shader nutzt sie stärker.
      dataB[i * 4 + 2] = clamp255(0.5 + (noiseM(x, z, 90, seed + 101) - 0.5) * 1.05
        + (noiseM(x, z, 23, seed + 103) - 0.5) * 0.45
        + (noiseM(x, z, 7, seed + 107) - 0.5) * 0.22);
      dataB[i * 4 + 3] = 255;
    }
  }

  const make = (data: Uint8Array): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  };
  const a = make(dataA), b = make(dataB);
  return {
    a, b, resolution: res,
    dispose(): void { a.dispose(); b.dispose(); },
  };
}

export interface GroundTextures {
  moss: THREE.Texture | null;
  dirt: THREE.Texture | null;
  sand: THREE.Texture | null;
  stone: THREE.Texture | null;
  cobble: THREE.Texture | null;
  /** CC0-Foto-Boden (Poly Haven aerial_ground_rock, v1.10.0). */
  fels?: THREE.Texture | null;
}

const placeholder = (): THREE.DataTexture => {
  const tex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
};

/**
 * MeshStandardMaterial (Basis = map, z. B. grass) zum Splat-Blend-Material
 * patchen. Rückgabe: Uniforms-Objekt, damit der Editor Texturen nachladen
 * kann (Spiel lädt vorher alles). Terrain-Vertexfarben (23-m-Block-
 * Hash) werden im Shader zu 70 % herausgerechnet, siehe dort.
 */
export function patchGroundMaterial(
  material: THREE.MeshStandardMaterial,
  splat: SplatMaps,
  worldSize: number,
  textures: GroundTextures,
): Record<string, { value: unknown }> {
  const uniforms: Record<string, { value: unknown }> = {
    uSplatA: { value: splat.a },
    uSplatB: { value: splat.b },
    uTexMoss: { value: textures.moss ?? placeholder() },
    uTexDirt: { value: textures.dirt ?? placeholder() },
    uTexSand: { value: textures.sand ?? placeholder() },
    uTexStone: { value: textures.stone ?? placeholder() },
    uTexCobble: { value: textures.cobble ?? placeholder() },
    uTexFels: { value: textures.fels ?? placeholder() },
    uWorldSize: { value: worldSize },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vGroundWorld;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
       vGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
    );
    shader.fragmentShader = `
      varying vec3 vGroundWorld;
      uniform sampler2D uSplatA; uniform sampler2D uSplatB;
      uniform sampler2D uTexMoss; uniform sampler2D uTexDirt;
      uniform sampler2D uTexSand; uniform sampler2D uTexStone;
      uniform sampler2D uTexCobble; uniform sampler2D uTexFels;
      uniform float uWorldSize;
      float gWet = 0.0;
      vec2 gWarpUv = vec2(0.0);   // Warp in UV-Einheiten (1 = 3,4 m)
      float gGrain = 0.5;         // Korn-Wert für die Rauheits-Variation
      vec2 gRelief = vec2(0.0);   // Mikro-Relief-Gradient (Welt-XZ)
      float gReliefFade = 0.0;
      // Hash ohne sin(): stabil bei großen Weltkoordinaten, billiger.
      float gHash(vec2 p) {
        vec2 q = fract(p * vec2(123.34, 456.21));
        q += dot(q, q + 45.32);
        return fract(q.x * q.y);
      }
      float gNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(gHash(i), gHash(i + vec2(1, 0)), u.x),
                   mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), u.x), u.y);
      }
      // Detail doppelt samplen: BEIDE Samples rotiert (keins achsparallel,
      // sonst bleibt das Raster), Skalenverhältnis 2,71, Mischung per
      // Noise-Maske mit geschärfter Kante statt 50/50-Geisterbild.
      vec3 gDetail(sampler2D tex, vec2 wp, float meters, float rot, float mixAmt) {
        float c1 = cos(rot), s1 = sin(rot);
        float rot2 = rot + 2.39;
        float c2 = cos(rot2), s2 = sin(rot2);
        vec2 uv1 = mat2(c1, -s1, s1, c1) * wp / meters;
        vec2 uv2 = mat2(c2, -s2, s2, c2) * wp / (meters * 2.71) + vec2(0.37, 0.71);
        return mix(texture2D(tex, uv1).rgb, texture2D(tex, uv2).rgb, mixAmt);
      }
      // Erdige Palette je Layer: entsättigen + warmer/olivefarbener Ton.
      vec3 gErdig(vec3 col, float saettigung, vec3 ton) {
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        return mix(vec3(lum), col, saettigung) * ton;
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec2 gWp = vGroundWorld.xz;
          // Domain-Warp in zwei Skalen: grob (23 m) biegt Pflasterreihen
          // und Flecken, fein (5,7 m) bricht gerade Kanten. Wirkt auf
          // Splat UND Detail-Koordinaten, nicht nur auf die Maske.
          vec2 warp = (vec2(gNoise(gWp / 23.0), gNoise(gWp / 23.0 + 43.7)) - 0.5) * 11.0
                    + (vec2(gNoise(gWp / 5.7 + 9.1), gNoise(gWp / 5.7 + 31.4)) - 0.5) * 1.9;
          vec2 dWp = gWp + warp;
          gWarpUv = warp / 3.4;
          vec2 splatUv = (gWp + warp * 0.8) / uWorldSize + 0.5;
          vec4 sA = texture2D(uSplatA, splatUv);
          vec4 sB = texture2D(uSplatB, splatUv);
          // Layer-Kanten rauh aufbrechen (1-3 m), dann Gewichte schärfen:
          // definierte Flecken statt gleichmäßigem Matsch-Übergang.
          float rough = (gNoise(gWp / 2.6 + 4.2) - 0.5) * 0.44
                      + (gNoise(gWp / 0.8 + 8.8) - 0.5) * 0.16;
          vec4 wA = clamp(sA + rough * step(0.02, sA) * step(sA, vec4(0.98)), 0.0, 1.0);
          float wCobble = clamp(sB.r + rough * step(0.02, sB.r) * step(sB.r, 0.98), 0.0, 1.0);
          wA = pow(wA, vec4(1.3));
          wCobble = pow(wCobble, 1.3);
          // Pflaster fleckig ausdünnen: Gras/Erde wächst in Zonen durch,
          // statt einer durchgehenden Schachbrett-Platte.
          wCobble *= 0.6 + 0.4 * smoothstep(0.25, 0.75, gNoise(gWp / 9.5 + 17.3));
          float sum = wA.r + wA.g + wA.b + wA.a + wCobble;
          float wBase = clamp(1.0 - sum, 0.0, 1.0);
          float norm = max(wBase + sum, 0.0001);
          float antiTile = smoothstep(0.32, 0.68, gNoise(gWp / 19.0 + 9.3));
          // Größere Skalen als früher (5,4 statt 3,4 m): Wiederholung
          // rückt aus dem Blickfeld, Korn kommt prozedural dazu (unten).
          vec3 groundCol = gErdig(gDetail(map, dWp, 3.9, 0.63, antiTile * 0.55),
                                  0.8, vec3(1.05, 1.0, 0.87)) * (wBase / norm);
          // Nur Layer mit Gewicht samplen (die meisten Pixel: 1-2 Layer)
          if (wA.r > 0.004) groundCol += gErdig(gDetail(map, dWp, 4.6, 2.2, antiTile),
            0.78, vec3(0.4, 0.52, 0.32)) * (wA.r / norm); // Moos/Waldboden: Gras dunkel getönt (moss-Set ist Mauerstein!)
          if (wA.g > 0.004) {
            // Erde + echtes Foto-Korn (CC0-Felsboden, feine Skala):
            // Wege/Erde bekommen Steinchen/Relief statt weicher Flecken.
            vec3 dirtCol = gErdig(gDetail(uTexDirt, dWp, 4.8, 1.7, antiTile),
              0.84, vec3(1.0, 0.93, 0.84));
            vec3 felsKorn = gErdig(gDetail(uTexFels, dWp, 2.3, 0.4, antiTile),
              0.8, vec3(1.12, 0.98, 0.8));
            groundCol += mix(dirtCol, felsKorn, 0.42) * (wA.g / norm);
          }
          if (wA.b > 0.004) groundCol += gErdig(gDetail(uTexSand, dWp, 5.6, 0.9, antiTile),
            0.76, vec3(0.88, 0.84, 0.78)) * (wA.b / norm); // Sand: weniger Gelb, nicht so hell
          if (wA.a > 0.004) groundCol += gErdig(gDetail(uTexFels, dWp, 7.5, 2.9, antiTile),
            0.88, vec3(1.02, 0.99, 0.95)) * (wA.a / norm); // Fels: CC0-Foto-Boden (v1.10.0), kein Tint-Trick mehr
          if (wCobble > 0.004) {
            // Pflaster kleiner (3,1 m), Stein-Kontrast abgeflacht (das
            // Hell/Dunkel-Wechseln der Rechtecke ist der Schachbrett-
            // Effekt), dazu Erd- und Moosflecken über den Steinen.
            vec3 cobbleCol = gErdig(gDetail(uTexCobble, dWp, 2.6, 0.83, 0.22),
              0.58, vec3(0.94, 0.9, 0.85));
            float cobbleLum = dot(cobbleCol, vec3(0.2126, 0.7152, 0.0722));
            cobbleCol = mix(cobbleCol, vec3(cobbleLum) * vec3(0.98, 0.95, 0.9), 0.38);
            cobbleCol = mix(cobbleCol, vec3(0.14, 0.105, 0.07),
              smoothstep(0.58, 0.86, gNoise(dWp / 2.1 + 3.0)) * 0.42);
            cobbleCol = mix(cobbleCol, vec3(0.07, 0.1, 0.05),
              smoothstep(0.62, 0.88, gNoise(dWp / 3.4 + 21.0)) * 0.35);
            groundCol += cobbleCol * (wCobble / norm);
          }
          // Makro-Variation in drei Skalen + Splat-Tönung: große Flächen
          // bekommen helle/dunkle Zonen, Trocken- und Feuchtflecken.
          float macroN = gNoise(gWp / 61.0 + 3.7) * 0.55
                       + gNoise(gWp / 19.0 + 8.2) * 0.3
                       + gNoise(gWp / 6.5 + 1.3) * 0.15;
          groundCol *= (0.84 + sB.b * 0.42) * (0.96 + macroN * 0.22);
          float trocken = smoothstep(0.55, 0.85, gNoise(gWp / 37.0 + 11.0));
          groundCol = mix(groundCol, groundCol * vec3(1.13, 1.03, 0.74), trocken * 0.3);
          float feucht = smoothstep(0.6, 0.9, gNoise(gWp / 43.0 + 23.0));
          groundCol *= 1.0 - feucht * 0.08;
          groundCol = mix(groundCol, groundCol * vec3(0.92, 1.0, 0.94), feucht * 0.35);
          // Prozedurales Korn (die Texturen selbst sind fleckig-weich):
          // 0,6 m + 0,17 m + 5-cm-Sprenkel, feine Stufen faden mit der
          // Pixel-Fußspur aus (fwidth), sonst shimmert es in der Ferne.
          float foot = length(fwidth(gWp));
          float grainFade = clamp(1.0 - foot * 2.4, 0.0, 1.0);
          float g1 = gNoise(dWp / 0.6);
          float g2 = gNoise(dWp / 0.17 + 7.0);
          float g3 = gHash(floor(dWp / 0.05));
          groundCol *= 1.0 + (g1 - 0.5) * 0.17
                     + (g2 - 0.5) * 0.14 * grainFade
                     + (g3 - 0.5) * 0.1 * clamp(1.0 - foot * 7.0, 0.0, 1.0);
          gGrain = g1 * 0.6 + g2 * 0.4;
          // Mikro-Relief-Gradient aus demselben Korn (Normal-Block unten
          // kippt die Normale damit: Boden fängt Sonnenlicht ungleichmäßig
          // statt als glatte Platte).
          gRelief = vec2(gNoise((dWp + vec2(0.3, 0.0)) / 0.6) - g1,
                         gNoise((dWp + vec2(0.0, 0.3)) / 0.6) - g1);
          gReliefFade = clamp(1.0 - foot * 1.6, 0.0, 1.0);
          gWet = sB.g;
          groundCol *= 1.0 - gWet * 0.48;
          diffuseColor.rgb *= groundCol;
          #ifdef USE_COLOR
            // Terrain-Vertexfarben sind nur ein 23-m-Block-Hash (±5 %,
            // terrain.ts) und wirken als Patchwork-Quadrate. Zu 70 %
            // herausrechnen; die glatte Makro-Variation oben ersetzt sie.
            // (Falls je echtes Vertex-AO ans Terrain kommt: hier anpassen.)
            diffuseColor.rgb /= mix(1.0, max(vColor.r, 0.6), 0.7);
          #endif
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          // Gewarpt samplen: sonst wiederholt sich das Rauheits-Raster
          // achsparallel alle 3,4 m und glänzt als Schachbrett.
          roughnessFactor *= texture2D(roughnessMap, vRoughnessMapUv + gWarpUv).g;
        #endif
        roughnessFactor = clamp(roughnessFactor * (0.82 + gGrain * 0.36), 0.05, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.26, gWet * 0.85);
      `)
      .replace('#include <normal_fragment_maps>', `
        #ifdef USE_NORMALMAP_OBJECTSPACE
          normal = texture2D(normalMap, vNormalMapUv + gWarpUv).xyz * 2.0 - 1.0;
          #ifdef FLIP_SIDED
            normal = -normal;
          #endif
          #ifdef DOUBLE_SIDED
            normal = normal * faceDirection;
          #endif
          normal = normalize(normalMatrix * normal);
        #elif defined(USE_NORMALMAP_TANGENTSPACE)
          // Gewarpt + gedämpft: Die Normal-Map gehört zur Basis-Textur
          // im 3,4-m-Raster, die Diffuse-Layer laufen rotiert/gewarpt –
          // volles normalScale würde ein fremdes Raster ins Licht prägen.
          vec3 mapN = texture2D(normalMap, vNormalMapUv + gWarpUv).xyz * 2.0 - 1.0;
          #if defined(USE_PACKED_NORMALMAP)
            mapN = vec3(mapN.xy, sqrt(saturate(1.0 - dot(mapN.xy, mapN.xy))));
          #endif
          mapN.xy *= normalScale * 0.6;
          normal = normalize(tbn * mapN);
        #elif defined(USE_BUMPMAP)
          normal = perturbNormalArb(-vViewPosition, normal, dHdxy_fwd(), faceDirection);
        #endif
        // Mikro-Relief: Normale in Welt-XZ kippen (viewMatrix dreht in
        // den View-Space), Stärke distanzgefadet. Nur auf eher flachem
        // Boden voll, an Steilhängen schwächer.
        normal = normalize(normal + mat3(viewMatrix)
          * vec3(-gRelief.x, 0.0, -gRelief.y) * (0.55 * gReliefFade));
      `);
  };
  // Eigener Shader-Cache-Key, sonst teilt Three das Programm mit
  // ungepatchten Standard-Materialien gleicher Defines.
  material.customProgramCacheKey = () => 'auralis-ground-blend-v3';
  return uniforms;
}

/**
 * Weg-Bänder: Alpha aus der aEdge-Attribut-Spalte (Rand weich ins Gras
 * ausblenden statt harter Kante). Material muss transparent sein.
 * Grafik-Paket: Rand per Welt-Noise zerfranst statt glatter Linie,
 * dazu Flecken/Korn und erdige Entsättigung – das Band las sich sonst
 * als gleichmäßiger Teppichstreifen über dem Boden.
 */
export function patchPathMaterial(material: THREE.MeshStandardMaterial): void {
  material.transparent = true;
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float aEdge;\nvarying float vEdge;\nvarying vec3 vPathWorld;\n'
      + shader.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         vEdge = aEdge;
         vPathWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = `
      varying float vEdge;
      varying vec3 vPathWorld;
      float pHash(vec2 p) {
        vec2 q = fract(p * vec2(123.34, 456.21));
        q += dot(q, q + 45.32);
        return fract(q.x * q.y);
      }
      float pNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(pHash(i), pHash(i + vec2(1, 0)), u.x),
                   mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), u.x), u.y);
      }
    ` + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       vec2 pWp = vPathWorld.xz;
       float pFleck = pNoise(pWp / 3.7 + 2.9) * 0.65 + pNoise(pWp / 0.55 + 6.1) * 0.35;
       diffuseColor.rgb *= 0.84 + pFleck * 0.3;
       float pLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
       diffuseColor.rgb = mix(vec3(pLum), diffuseColor.rgb, 0.82)
         * vec3(1.03, 0.98, 0.9);
       float pRand = abs(vEdge) + (pNoise(pWp / 1.4 + 12.7) - 0.5) * 0.22;
       diffuseColor.a *= 1.0 - smoothstep(0.3, 0.62, pRand);`,
    );
  };
  material.customProgramCacheKey = () => 'auralis-path-alpha-v2';
}
