// Auralis Neu – Farbgrading im Material-Shader (v1.2.0).
// Weg vom Kindergame-Look: Die Basis-Palette aller Standard-Materialien
// wird im Shader entsättigt, erdiger und kontrastreicher gemacht –
// ohne Post-Processing, ohne CSS-Filter, ohne Extra-Draw-Calls und
// ohne Schärfeverlust (kein Blur, keine Auto-Qualität). Kosten: ein
// paar ALU-Operationen pro Pixel, auf Ronnys RTX 3060 nicht messbar.
//
// Wirkung (in linearem Raum, nach Textur × Vertex-Farbe):
// - Sättigung auf ~78 % (knalliges Grün/Rot/Blau wird zu Naturfarbe),
//   Grün wird zusätzlich Richtung Olive/Ocker gezogen.
// - Leichte S-Kurve: Schatten tiefer, Lichter bleiben – mehr Kontrast.
// - Split-Tone: Schatten kühl-blaugrau, Lichter warm – wie Tageslicht
//   in erwachsenen MMOs (New World/WoW-Stilrichtung, eigene Werte).
// Emissive (Laternen/Lava) und Glas bleiben ungegraded, damit Licht
// und Fenster weiter warm leuchten dürfen.

import * as THREE from 'three';

/** GLSL-Zeilen, die diffuseColor.rgb graden (nach color_fragment). */
export const GRADING_GLSL = /* glsl */ `
  {
    vec3 gc = diffuseColor.rgb;
    float glum = dot(gc, vec3(0.2126, 0.7152, 0.0722));
    // Entsättigen, Grün extra Richtung Olive ziehen
    gc = mix(vec3(glum), gc, 0.78);
    gc = mix(gc, gc * vec3(1.04, 0.97, 0.86),
             clamp((gc.g - max(gc.r, gc.b)) * 2.2, 0.0, 0.55));
    // S-Kurve für Kontrast (Schatten tiefer, Mitte stabil)
    gc = gc * (1.05 - 0.09 * exp(-gc * 3.0));
    // Split-Tone: kühle Schatten, warme Lichter
    float gschatten = 1.0 - smoothstep(0.0, 0.45, glum);
    gc += vec3(-0.004, 0.001, 0.012) * gschatten;
    gc += vec3(0.010, 0.004, -0.006) * smoothstep(0.35, 0.9, glum);
    diffuseColor.rgb = max(gc, vec3(0.0));
  }`;

/**
 * Ein MeshStandardMaterial mit dem Grading patchen. Ein vorhandener
 * onBeforeCompile (Wind/Splat/Weg) bleibt erhalten und läuft zuerst.
 * Mehrfachaufruf ist sicher (Marker am Material).
 */
export function gradingPatch(mat: THREE.MeshStandardMaterial): void {
  const markiert = mat as THREE.MeshStandardMaterial & { userData: { auralisGrading?: boolean } };
  if (markiert.userData.auralisGrading) return;
  markiert.userData.auralisGrading = true;
  const basis = mat.onBeforeCompile.bind(mat);
  const basisKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    basis(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>\n${GRADING_GLSL}`,
    );
  };
  mat.customProgramCacheKey = () => `${basisKey}+grading-v120`;
}
