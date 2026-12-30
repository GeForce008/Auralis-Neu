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
//   - Weltbasiertes Value-Noise (3 Oktaven + Mikro-Korn mit fwidth-
//     Fade, ohne Textur-Sample) bricht Kachelung und flache Farbflächen
//     auf: große Flecken mit Farbdrift (warm/kühl), mittlere Struktur,
//     feines Korn, Stärke je Material einstellbar. (Grafik-Paket nach
//     v1.7.2: vorher nur Helligkeit in 2 Oktaven – Büsche blieben ein
//     gleichmäßig grüner Klumpen, Wände glatt.)
//   - Kontakt-AO: nach unten zeigende Flächen, bodennahe Bereiche mit
//     Sockel-Gradient und Wand-Streifen (Regen/Verwitterung) werden
//     verdunkelt. Das Boden-Fenster endet 2,5 m unter dem Spieler,
//     damit Häuser im Tal nicht komplett abgedunkelt werden.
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
    case 'stone': case 'brick': case 'cobble': case 'felsboden':
      return { variation: 0.72, kontaktAo: 0.75, moos: 0.3, skala: 7 };
    case 'planks': case 'thatch':
      return { variation: 0.6, kontaktAo: 0.55, moos: 0.12, skala: 6 };
    case 'roof':
      return { variation: 0.65, kontaktAo: 0.35, moos: 0.4, skala: 8 };
    case 'plaster':
      return { variation: 0.55, kontaktAo: 0.65, moos: 0.18, skala: 10 };
    case 'grass': case 'moss': case 'dirt': case 'sand':
      return { variation: 0.7, kontaktAo: 0.2, moos: 0, skala: 12 };
    case 'flora': // Gras/Büsche: kleine Skala + starke Variation gegen
      // den gleichmäßig grünen Klumpen (trockene/olive Flecken im Busch)
      return { variation: 0.85, kontaktAo: 0.3, moos: 0, skala: 1.7 };
    case 'plain': // Figuren/Deko-Vertexfarben: sanft, Haut bleibt Haut,
      // aber kleinere Skala, damit Deko nicht flächig eine Farbe trägt
      return { variation: 0.62, kontaktAo: 0.5, moos: 0, skala: 1.4 }; // v1.11: Deko/Figuren sichtbares Korn statt Plastik
    default:
      return { variation: 0.6, kontaktAo: 0.55, moos: 0, skala: 9 };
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
  vec2 q = fract(p * vec2(123.34, 456.21));
  q += dot(q, q + 45.32);
  return fract(q.x * q.y);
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
  float mittel = grafikNoise(gp * 3.1 + 5.0);
  float fein = grafikNoise(gp * 11.0 + 17.0);
  grafikFleck = grob * 0.5 + mittel * 0.3 + fein * 0.2;
  float varFaktor = 1.0 + (grafikFleck - 0.5) * 0.52 * uGrafikOpt.x;
  diffuseColor.rgb *= varFaktor;
  // Farbdrift statt nur Helligkeit: Flecken kippen warm/trocken oder
  // kühl/feucht – das bricht den Klumpen-Look von Büschen und Wänden.
  diffuseColor.rgb = mix(diffuseColor.rgb,
    diffuseColor.rgb * vec3(1.1, 1.02, 0.82),
    smoothstep(0.55, 0.9, grob) * 0.4 * uGrafikOpt.x);
  diffuseColor.rgb = mix(diffuseColor.rgb,
    diffuseColor.rgb * vec3(0.9, 0.98, 1.02),
    smoothstep(0.55, 0.9, 1.0 - mittel) * 0.3 * uGrafikOpt.x);
  // Mikro-Korn (ca. 12 cm), distanzgefadet gegen Shimmern.
  float gFoot = length(fwidth(vGrafikWelt.xz));
  float korn = grafikNoise(vGrafikWelt.xz / 0.12 + vGrafikWelt.y * 1.7);
  diffuseColor.rgb *= 1.0 + (korn - 0.5) * 0.13 * uGrafikOpt.x
    * clamp(1.0 - gFoot * 3.0, 0.0, 1.0);
  // v1.11 Fotorealismus Bestand: triplanares Mikro-Detail aus Welt-
  // koordinaten (Stoffwebung/Hautkorn/Holz-/Steinporen), wirkt auch auf
  // 'plain' ohne Textur (384 Deko-/Figurenflächen) und bricht jede
  // flache Farbfläche auf. Distanz-Fade gegen Shimmern.
  {
    vec3 tw = pow(abs(normalize(vGrafikNormale)), vec3(4.0));
    tw /= max(tw.x + tw.y + tw.z, 0.001);
    float d1 = grafikNoise(vGrafikWelt.zy / 0.045) * tw.x
             + grafikNoise(vGrafikWelt.xz / 0.045) * tw.y
             + grafikNoise(vGrafikWelt.xy / 0.045) * tw.z;
    float d2 = grafikNoise(vGrafikWelt.zy / 0.16 + 9.0) * tw.x
             + grafikNoise(vGrafikWelt.xz / 0.16 + 9.0) * tw.y
             + grafikNoise(vGrafikWelt.xy / 0.16 + 9.0) * tw.z;
    float fade = clamp(1.0 - length(fwidth(vGrafikWelt.xz)) * 2.2, 0.0, 1.0);
    diffuseColor.rgb *= 1.0 + ((d1 - 0.5) * 0.16 + (d2 - 0.5) * 0.14)
      * uGrafikOpt.x * fade;
    grafikFleck = clamp(grafikFleck * 0.7 + d2 * 0.3, 0.0, 1.0);
  }
  // Kontakt-AO: Unterseiten, Sockel-Gradient am Boden, Wand-Streifen.
  // Boden-Fenster: volle Wirkung 0..2,2 m über Spielerboden, darunter
  // ausfaden (Tal-Häuser nicht komplett abdunkeln – alter Fehler).
  float unten = clamp(-vGrafikNormale.y, 0.0, 1.0);
  float hoehe = vGrafikWelt.y - uBodenY;
  float bodenNah = (1.0 - clamp(hoehe / 2.2, 0.0, 1.0))
                 * smoothstep(-4.5, -1.2, hoehe);
  float sockel = (1.0 - clamp(hoehe / 0.45, 0.0, 1.0))
               * smoothstep(-4.5, -1.2, hoehe);
  float wand = 1.0 - abs(vGrafikNormale.y);
  float streifen = wand * smoothstep(0.55, 0.9,
    grafikNoise(vec2((vGrafikWelt.x + vGrafikWelt.z) / max(uGrafikOpt.w, 0.5) * 2.6,
                     vGrafikWelt.y * 0.12)));
  float ao = 1.0 - uGrafikOpt.y * (unten * 0.42 + bodenNah * bodenNah * 0.3
                                  + sockel * 0.22 + streifen * 0.16);
  diffuseColor.rgb *= max(ao, 0.35);
  // Moos/Verwitterung nur auf Oberseiten und nur in Noise-Flecken,
  // entsättigtes Olive statt Giftgrün.
  float oben = clamp(vGrafikNormale.y, 0.0, 1.0);
  float moosAmt = uGrafikOpt.z * oben * smoothstep(0.52, 0.85, grob) * 0.55;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.7, 0.46), moosAmt);
  // Nachts entsättigen + leicht kühl statt nur dunkler (Laternen bleiben
  // warm, weil Emissive/Glas diesen Block gar nicht bekommen)
  float grau = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grau) * vec3(0.92, 0.98, 1.1),
                         uGrafikNacht * 0.2);
}
`;
export const GRAFIK_ROUGH_BLOCK = `
roughnessFactor = clamp(roughnessFactor * (0.76 + grafikFleck * 0.48), 0.05, 1.0);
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
  mat.customProgramCacheKey = () => basisKey + '+grafik-v3-foto';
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
  // envMapIntensity bewusst niedrig: Umgebungs-Glanz ließ alles wie
  // Plastik wirken; Licht kommt von Sonne/Himmel, nicht aus der Env-Map.
  stone:   { roughness: 0.95, metalness: 0.0, envMapIntensity: 0.22, normalSkala: 1.6 },
  brick:   { roughness: 0.93, metalness: 0.0, envMapIntensity: 0.2,  normalSkala: 1.55 },
  cobble:  { roughness: 0.91, metalness: 0.0, envMapIntensity: 0.24, normalSkala: 1.65 },
  plaster: { roughness: 0.97, metalness: 0.0, envMapIntensity: 0.18, normalSkala: 1.15 },
  planks:  { roughness: 0.89, metalness: 0.0, envMapIntensity: 0.22, normalSkala: 1.45 },
  roof:    { roughness: 0.86, metalness: 0.02, envMapIntensity: 0.3,  normalSkala: 1.6 },
  thatch:  { roughness: 0.99, metalness: 0.0, envMapIntensity: 0.14, normalSkala: 1.7 },
  grass:   { roughness: 1.0,  metalness: 0.0, envMapIntensity: 0.12, normalSkala: 1.2 },
  dirt:    { roughness: 1.0,  metalness: 0.0, envMapIntensity: 0.1,  normalSkala: 1.3 },
  sand:    { roughness: 0.97, metalness: 0.0, envMapIntensity: 0.2,  normalSkala: 1.15 },
  moss:    { roughness: 1.0,  metalness: 0.0, envMapIntensity: 0.1,  normalSkala: 1.4 },
  felsboden: { roughness: 0.96, metalness: 0.0, envMapIntensity: 0.18, normalSkala: 1.6 },
  plain:   { roughness: 0.93, metalness: 0.0, envMapIntensity: 0.22, normalSkala: 1.0 },
  flora:   { roughness: 0.98, metalness: 0.0, envMapIntensity: 0.1,  normalSkala: 1.0 },
};
