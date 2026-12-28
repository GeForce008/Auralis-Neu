// Auralis Neu – Grafik weg vom Low-Poly-Look (v1.5.0, Strand A).
//
// Warum sah es nach „Kindergame/Low-Poly“ aus? Nicht die Texturen (1024
// KTX2 + Normalen sind da), sondern: (1) große Flächen mit EINER flachen
// Vertex-Farbe ohne Variation -> Plastik; (2) Kachel-Wiederholung alle
// 2,4 m sichtbar; (3) jede Fläche gleich rau -> kein Materialgefühl;
// (4) keine Kontakt-Verdunklung an Sockeln/Kanten -> Objekte „schweben“
// optisch auf dem Boden.
//
// Dieses Modul ist ein kleiner Shader-Block per onBeforeCompile (Skill-
// Regel: PBR/Licht/Schatten bleiben, kein Custom-ShaderMaterial, keine
// neuen Draw Calls, keine Textur-Dateien, Schärfe unverändert):
//   - Weltbasiertes Value-Noise (2 Oktaven, ohne Textur-Sample) bricht
//     Kachelung und flache Farbflächen auf: große, weiche Flecken +
//     feines Korn, Stärke je Material einstellbar.
//   - Kontakt-AO: nach unten zeigende Flächen und bodennahe Bereiche
//     (Welt-Y unter uBodenY+1,2 m) werden sanft verdunkelt.
//   - Rauheits-Variation aus demselben Noise -> Stein/Holz/Dach glänzen
//     nicht mehr überall gleich.
//   - Optionaler Moos-/Verwitterungs-Ton auf nach oben zeigenden Flächen.
// Bestehende Patches (Detail/Grading/Wind/Splat in loader/ground) bleiben:
// veredeleMaterial() hängt sich HINTER den bisherigen onBeforeCompile und
// erweitert den Cache-Key, statt etwas zu ersetzen.
//
// Integration (Koordinator, z. B. in loader.materialVeredeln am Ende):
//   import { veredeleMaterial, GRAFIK_UNIFORMS } from '../engine/grafik-material';
//   veredeleMaterial(mat, presetFuer(key));   // key = Textur-Set/'plain'
//   GRAFIK_UNIFORMS.uGrafikNacht.value = nachtFaktor;  // pro Frame, optional
// Emissive/Glas NICHT veredeln (Laternen/Fenster bleiben warm, wie bisher).

import * as THREE from 'three';

/** Geteilte Uniforms (ein Objekt für alle Materialien, kein Kopieren). */
export const GRAFIK_UNIFORMS = {
  uGrafikZeit: { value: 0 },
  uGrafikNacht: { value: 0 },
  /** Bodenhöhe am Spieler (für Kontakt-AO); Koordinator setzt pro Frame. */
  uBodenY: { value: 0 },
};

export interface GrafikOptionen {
  /** Stärke der Farb-Variation 0..1 (Standard 0,55). */
  variation?: number;
  /** Stärke der Kontakt-Verdunklung 0..1 (Standard 0,5). */
  kontaktAo?: number;
  /** Moos-Ton auf Oberseiten 0..1 (0 = aus, Standard 0). */
  moos?: number;
  /** Welt-Maßstab des groben Noise in Metern (Standard 9 m). */
  skala?: number;
}

/** Sinnvolle Voreinstellungen je Material-Key (loader-Keys). */
export function presetFuer(key: string): GrafikOptionen {
  switch (key) {
    case 'stone': case 'brick': case 'cobble':
      return { variation: 0.6, kontaktAo: 0.65, moos: 0.25, skala: 7 };
    case 'planks': case 'thatch':
      return { variation: 0.5, kontaktAo: 0.45, moos: 0.1, skala: 6 };
    case 'roof':
      return { variation: 0.55, kontaktAo: 0.3, moos: 0.35, skala: 8 };
    case 'plaster':
      return { variation: 0.42, kontaktAo: 0.55, moos: 0.15, skala: 10 };
    case 'grass': case 'moss': case 'dirt': case 'sand':
      return { variation: 0.65, kontaktAo: 0.2, moos: 0, skala: 12 };
    case 'plain': // Figuren/Deko-Vertexfarben: nur sanft, Haut bleibt Haut
      return { variation: 0.28, kontaktAo: 0.35, moos: 0, skala: 5 };
    default:
      return { variation: 0.5, kontaktAo: 0.5, moos: 0, skala: 9 };
  }
}

// GLSL-Bausteine (exportiert, damit Tests Anker/Uniforms prüfen können).
export const GRAFIK_VERTEX_PARS = `
varying vec3 vGrafikWelt;
varying vec3 vGrafikNormale;
`;
// Achtung Anker-Reihenfolge: beginnormal_vertex läuft VOR begin_vertex,
// `transformed` existiert dort noch nicht -> rohe `position` nehmen
// (Chunk-Geometrie liegt ohnehin schon in Welt-/Zellkoordinaten).
export const GRAFIK_VERTEX_MAIN = `
vGrafikWelt = (modelMatrix * vec4(position, 1.0)).xyz;
vGrafikNormale = normalize(mat3(modelMatrix) * objectNormal);
`;
export const GRAFIK_FRAGMENT_PARS = `
varying vec3 vGrafikWelt;
varying vec3 vGrafikNormale;
uniform float uGrafikZeit;
uniform float uGrafikNacht;
uniform float uBodenY;
uniform vec4 uGrafikOpt; // x Variation, y Kontakt-AO, z Moos, w Skala
float grafikHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float grafikNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(grafikHash(i), grafikHash(i + vec2(1.0, 0.0)), u.x),
             mix(grafikHash(i + vec2(0.0, 1.0)), grafikHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float grafikFleck; // von color-Block gesetzt, von roughness-Block gelesen
`;
export const GRAFIK_COLOR_BLOCK = `
{
  vec2 gp = vGrafikWelt.xz / max(uGrafikOpt.w, 0.5)
          + vec2(vGrafikWelt.y * 0.37, vGrafikWelt.y * 0.23);
  float grob = grafikNoise(gp);
  float fein = grafikNoise(gp * 6.3 + 17.0);
  grafikFleck = grob * 0.65 + fein * 0.35;
  float varFaktor = 1.0 + (grafikFleck - 0.5) * 0.38 * uGrafikOpt.x;
  diffuseColor.rgb *= varFaktor;
  // Kontakt-AO: Unterseiten + bodennah dunkler (Objekt sitzt auf dem Boden)
  float unten = clamp(-vGrafikNormale.y, 0.0, 1.0);
  float bodenNah = 1.0 - clamp((vGrafikWelt.y - uBodenY) / 1.4, 0.0, 1.0);
  float ao = 1.0 - uGrafikOpt.y * (unten * 0.35 + bodenNah * bodenNah * 0.28);
  diffuseColor.rgb *= ao;
  // Moos/Verwitterung nur auf Oberseiten und nur in Noise-Flecken
  float oben = clamp(vGrafikNormale.y, 0.0, 1.0);
  float moosAmt = uGrafikOpt.z * oben * smoothstep(0.55, 0.85, grob) * 0.5;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.78, 0.5), moosAmt);
  // Nachts minimal entsättigen statt nur dunkler (Laternen bleiben warm,
  // weil Emissive/Glas diesen Block gar nicht bekommen)
  float grau = dot(diffuseColor.rgb, vec3(0.333));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grau), uGrafikNacht * 0.12);
}
`;
export const GRAFIK_ROUGH_BLOCK = `
roughnessFactor = clamp(roughnessFactor * (0.85 + grafikFleck * 0.3), 0.05, 1.0);
`;

/**
 * Material veredeln (idempotent je Material). Gibt false zurück, wenn die
 * Shader-Anker fehlen (three-Version gewechselt) – dann bleibt das
 * Material unverändert statt kaputt zu kompilieren (Skill-Fallback).
 */
export function veredeleMaterial(mat: THREE.MeshStandardMaterial,
                                 optionen: GrafikOptionen = {}): boolean {
  if (mat.userData.grafikVeredelt) return true;
  const opt = new THREE.Vector4(
    optionen.variation ?? 0.55, optionen.kontaktAo ?? 0.5,
    optionen.moos ?? 0, optionen.skala ?? 9);
  const basis = mat.onBeforeCompile.bind(mat);
  const basisKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    basis(shader, renderer);
    shader.uniforms.uGrafikZeit = GRAFIK_UNIFORMS.uGrafikZeit;
    shader.uniforms.uGrafikNacht = GRAFIK_UNIFORMS.uGrafikNacht;
    shader.uniforms.uBodenY = GRAFIK_UNIFORMS.uBodenY;
    shader.uniforms.uGrafikOpt = { value: opt };
    const vAnker = shader.vertexShader.includes('#include <begin_vertex>')
      && shader.vertexShader.includes('#include <beginnormal_vertex>');
    const fAnker = shader.fragmentShader.includes('#include <color_fragment>')
      && shader.fragmentShader.includes('#include <roughnessmap_fragment>');
    if (!vAnker || !fAnker) return; // Fallback: unverändert weiter
    shader.vertexShader = GRAFIK_VERTEX_PARS + shader.vertexShader
      .replace('#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>\n${GRAFIK_VERTEX_MAIN}`);
    shader.fragmentShader = GRAFIK_FRAGMENT_PARS + shader.fragmentShader
      .replace('#include <color_fragment>',
        `#include <color_fragment>\n${GRAFIK_COLOR_BLOCK}`)
      .replace('#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n${GRAFIK_ROUGH_BLOCK}`);
  };
  mat.customProgramCacheKey = () => basisKey + '+grafik-v150';
  mat.userData.grafikVeredelt = true;
  mat.needsUpdate = true;
  return true;
}

/**
 * Material-Grundwerte je Oberfläche (Rauheit/Umgebungslicht/Normalen):
 * weg vom Einheits-Plastik, ohne Texturen anzufassen (1024 bleibt).
 * Koordinator kann das in loader.loadSets() statt der festen Werte nutzen.
 */
export const MATERIAL_WERTE: Record<string, {
  roughness: number; metalness: number; envMapIntensity: number; normalSkala: number;
}> = {
  stone:   { roughness: 0.94, metalness: 0.0, envMapIntensity: 0.32, normalSkala: 1.5 },
  brick:   { roughness: 0.92, metalness: 0.0, envMapIntensity: 0.3,  normalSkala: 1.45 },
  cobble:  { roughness: 0.9,  metalness: 0.0, envMapIntensity: 0.36, normalSkala: 1.55 },
  plaster: { roughness: 0.96, metalness: 0.0, envMapIntensity: 0.28, normalSkala: 1.1 },
  planks:  { roughness: 0.88, metalness: 0.0, envMapIntensity: 0.34, normalSkala: 1.35 },
  roof:    { roughness: 0.85, metalness: 0.02, envMapIntensity: 0.42, normalSkala: 1.5 },
  thatch:  { roughness: 0.98, metalness: 0.0, envMapIntensity: 0.22, normalSkala: 1.6 },
  grass:   { roughness: 1.0,  metalness: 0.0, envMapIntensity: 0.2,  normalSkala: 1.2 },
  dirt:    { roughness: 1.0,  metalness: 0.0, envMapIntensity: 0.18, normalSkala: 1.3 },
  sand:    { roughness: 0.97, metalness: 0.0, envMapIntensity: 0.3,  normalSkala: 1.15 },
  moss:    { roughness: 1.0,  metalness: 0.0, envMapIntensity: 0.18, normalSkala: 1.4 },
  plain:   { roughness: 0.92, metalness: 0.0, envMapIntensity: 0.35, normalSkala: 1.0 },
};
