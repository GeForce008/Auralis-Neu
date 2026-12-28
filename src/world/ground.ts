// Auralis Neu – Dynamisches Boden-Blending (v0.6.0 Terrain-Blend-Pass).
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
        // Makro-Flecken: trockene/erdige Stellen im Gras, Moos-Senken
        const fleck = noiseM(x, z, 46, seed + 31);
        const fleck2 = noiseM(x, z, 13, seed + 57);
        dirt += smooth01((fleck - 0.58) / 0.3) * 0.38 * (0.5 + fleck2 * 0.7);
        moss += smooth01((0.42 - fleck) / 0.3) * 0.3;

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
            cobble += core * (0.72 + fleck2 * 0.28);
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
        const worn = 0.82 + noiseM(x, z, 5, seed + 21) * 0.3;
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
      // Makro-Tönung (große Helligkeits-/Farbvariation gegen Kacheln)
      dataB[i * 4 + 2] = clamp255(0.5 + (noiseM(x, z, 90, seed + 101) - 0.5) * 0.9
        + (noiseM(x, z, 23, seed + 103) - 0.5) * 0.35);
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
}

const placeholder = (): THREE.DataTexture => {
  const tex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
};

/**
 * MeshStandardMaterial (Basis = map, z. B. grass) zum Splat-Blend-Material
 * patchen. Rückgabe: Uniforms-Objekt, damit der Editor Texturen nachladen
 * kann (Spiel lädt vorher alles). Vertex-Farben bleiben als Tint aktiv.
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
      uniform sampler2D uTexCobble;
      uniform float uWorldSize;
      float gWet = 0.0;
      float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(gHash(i), gHash(i + vec2(1, 0)), u.x),
                   mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), u.x), u.y);
      }
      // Detail-Textur doppelt samplen: zwei Skalen + Rotation, per Noise
      // gemischt -> Wiederholung/Kachelmuster bricht auf, Schärfe bleibt.
      vec3 gDetail(sampler2D tex, vec2 wp, float meters, float rot, float mixAmt) {
        float c = cos(rot), s = sin(rot);
        vec2 uv1 = wp / meters;
        vec2 uv2 = mat2(c, -s, s, c) * wp / (meters * 2.63) + vec2(0.37, 0.71);
        return mix(texture2D(tex, uv1).rgb, texture2D(tex, uv2).rgb, mixAmt);
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec2 gWp = vGroundWorld.xz;
          // Domain-Warp: Splat-Kanten organisch verziehen (keine Kacheln)
          vec2 warp = vec2(gNoise(gWp / 17.0), gNoise(gWp / 17.0 + 43.7)) - 0.5;
          vec2 splatUv = (gWp + warp * 9.0) / uWorldSize + 0.5;
          vec4 sA = texture2D(uSplatA, splatUv);
          vec4 sB = texture2D(uSplatB, splatUv);
          // Kanten zusätzlich per Fein-Noise aufrauen
          float rough = (gNoise(gWp / 3.1) - 0.5) * 0.34 + (gNoise(gWp / 0.9) - 0.5) * 0.12;
          vec4 wA = clamp(sA + rough * step(0.02, sA) * step(sA, vec4(0.98)), 0.0, 1.0);
          float wCobble = clamp(sB.r + rough * step(0.02, sB.r) * step(sB.r, 0.98), 0.0, 1.0);
          float sum = wA.r + wA.g + wA.b + wA.a + wCobble;
          float wBase = clamp(1.0 - sum, 0.0, 1.0);
          float norm = max(wBase + sum, 0.0001);
          float antiTile = gNoise(gWp / 21.0 + 9.3);
          vec3 groundCol = gDetail(map, gWp, 3.4, 1.9, antiTile) * (wBase / norm);
          // Nur Layer mit Gewicht samplen (die meisten Pixel: 1-2 Layer)
          if (wA.r > 0.004) groundCol += gDetail(map, gWp, 2.9, 0.7, antiTile) * vec3(0.52, 0.7, 0.4) * (wA.r / norm); // Moos/Waldboden: Gras dunkel getönt (moss-Set ist Mauerstein!)
          if (wA.g > 0.004) groundCol += gDetail(uTexDirt, gWp, 3.1, 2.1, antiTile) * (wA.g / norm);
          if (wA.b > 0.004) groundCol += gDetail(uTexSand, gWp, 3.8, 1.3, antiTile) * (wA.b / norm);
          if (wA.a > 0.004) groundCol += gDetail(uTexDirt, gWp, 4.6, 2.8, antiTile) * vec3(0.85, 0.85, 0.88) * (wA.a / norm); // Fels: Erde grau getönt (stone-Set ist Mauerwerk!)
          if (wCobble > 0.004) groundCol += gDetail(uTexCobble, gWp, 3.6, 0.4, antiTile) * (wCobble / norm);
          // Makro-Tönung + leichte Farbdrift, damit große Flächen leben
          float macro = 0.82 + sB.b * 0.36;
          groundCol *= macro;
          groundCol = mix(groundCol, groundCol * vec3(1.06, 1.0, 0.86),
            gNoise(gWp / 130.0 + 5.1) * 0.55);
          gWet = sB.g;
          groundCol *= 1.0 - gWet * 0.42;
          diffuseColor.rgb *= groundCol;
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.32, gWet * 0.85);
      `);
  };
  // Eigener Shader-Cache-Key, sonst teilt Three das Programm mit
  // ungepatchten Standard-Materialien gleicher Defines.
  material.customProgramCacheKey = () => 'auralis-ground-blend-v1';
  return uniforms;
}

/**
 * Weg-Bänder: Alpha aus der aEdge-Attribut-Spalte (Rand weich ins Gras
 * ausblenden statt harter Kante). Material muss transparent sein.
 */
export function patchPathMaterial(material: THREE.MeshStandardMaterial): void {
  material.transparent = true;
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float aEdge;\nvarying float vEdge;\n'
      + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vEdge = aEdge;');
    shader.fragmentShader = 'varying float vEdge;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       diffuseColor.a *= 1.0 - smoothstep(0.34, 0.62, abs(vEdge));`,
    );
  };
  material.customProgramCacheKey = () => 'auralis-path-alpha-v1';
}
