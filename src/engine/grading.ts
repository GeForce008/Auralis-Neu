// Auralis Neu – Farbgrading im Material-Shader (v1.2.0, Grafik-Paket
// nach v1.7.2 verschärft).
// Weg vom Kindergame-Look: Die Basis-Palette aller Standard-Materialien
// wird im Shader entsättigt, erdiger und kontrastreicher gemacht –
// ohne Post-Processing, ohne CSS-Filter, ohne Extra-Draw-Calls und
// ohne Schärfeverlust (kein Blur, keine Auto-Qualität). Kosten: ein
// paar ALU-Operationen pro Pixel, auf Ronnys RTX 3060 nicht messbar.
//
// Wirkung (in linearem Raum, nach Textur × Vertex-Farbe):
// - Sättigung adaptiv: knallige Farben (hohe Chroma, z. B. Bonbon-Grün
//   der Büsche) werden auf ~55 % gedrückt, schon gedämpfte Farben und
//   Hauttöne behalten ~80 % – stärker erdig, aber nicht grau/ausgewaschen.
// - Grün Richtung Olive/Ocker, Blau Richtung Stahlgrau, Rot Richtung
//   Ziegel/Erde gezogen (New-World-Richtung, eigene Werte).
// - S-Kurve mit Schatten-Lift: Kontrast steigt, Schwarz säuft aber
//   nicht ab (Bild wird nicht dunkler, nur tiefer).
// - Split-Tone: Schatten kühl-blaugrau, Lichter warm.
// Emissive (Laternen/Lava) und Glas bleiben ungegraded, damit Licht
// und Fenster weiter warm leuchten dürfen.

import * as THREE from 'three';

/** GLSL-Zeilen, die diffuseColor.rgb graden (nach color_fragment). */
export const GRADING_GLSL = /* glsl */ `
  {
    vec3 gc = diffuseColor.rgb;
    float glum = dot(gc, vec3(0.2126, 0.7152, 0.0722));
    float gchroma = max(gc.r, max(gc.g, gc.b)) - min(gc.r, min(gc.g, gc.b));
    // Adaptive Entsättigung: je knalliger, desto stärker gedrückt.
    float gsat = 0.82 - 0.3 * smoothstep(0.03, 0.32, gchroma);
    // Haut-/Warmtöne (R>G>B, mittlere Chroma) schonen, sonst werden
    // Figuren grau, während das Gras endlich erdig wird.
    float ghaut = clamp((gc.r - gc.g) * 4.0, 0.0, 1.0)
                * clamp((gc.g - gc.b) * 4.0, 0.0, 1.0);
    gsat += ghaut * 0.14;
    gc = mix(vec3(glum), gc, gsat);
    // Farbton-Zug je Dominanz: Grün->Olive, Blau->Stahl, Rot->Ziegel.
    float ggruen = clamp((gc.g - max(gc.r, gc.b)) * 2.6, 0.0, 0.65);
    gc = mix(gc, gc * vec3(1.09, 0.96, 0.78), ggruen);
    float gblau = clamp((gc.b - max(gc.r, gc.g)) * 2.6, 0.0, 0.6);
    gc = mix(gc, gc * vec3(0.94, 0.99, 1.04), gblau);
    float grot = clamp((gc.r - max(gc.g, gc.b)) * 2.2, 0.0, 0.55) * (1.0 - ghaut);
    gc = mix(gc, gc * vec3(1.0, 0.9, 0.8), grot);
    // S-Kurve (Schatten tiefer, Lichter +7 %) plus kühler Schatten-Lift
    // gegen Absaufen: Kontrast rauf, Helligkeit bleibt.
    gc = gc * (1.07 - 0.15 * exp(-gc * 2.6));
    float gschatten = 1.0 - smoothstep(0.0, 0.4, glum);
    gc += vec3(0.004, 0.006, 0.011) * gschatten;
    gc += vec3(0.012, 0.005, -0.007) * smoothstep(0.32, 0.9, glum);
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
  mat.customProgramCacheKey = () => `${basisKey}+grading-erdig-v2`;
}
