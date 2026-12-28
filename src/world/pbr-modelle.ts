// Auralis Neu v1.7.0 – Echte PBR-Modelle (glTF, CC0 Poly Haven).
//
// Ronny wollte PBR-Modelle statt Low-Poly. Eingebaut sind vier
// fotogrammetrische CC0-Modelle von Poly Haven (Lizenz + Autoren in
// LIZENZEN.md): Fass, Holzkiste, Tisch, Felsen – je mit 1024er
// PBR-Texturen (Diffuse/Normal/ARM) als eingebettete glTF-Textdatei
// unter public/modelle/ (kein Binär-Upload nötig, geht per Text-Push
// live). Häuser/Bäume von Poly Haven haben Millionen Dreiecke und
// sind fürs Browser-MMORPG nicht tauglich; die Pipeline hier nimmt
// aber jedes weitere glTF-Modell mit einem Eintrag in MODELLE auf.
//
// Performance: Laden erst NACH Spielstart (lazy, blockiert nichts),
// je Modell EIN InstancedMesh pro Teil (Fass 1, Kiste 2 Draw Calls
// für alle Vorkommen zusammen), Distanz-Gating 170 m, Schatten an.
// Dreiecke gesamt: ~15k für alle Modelle zusammen.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { veredeleMaterial } from '../engine/grafik-material';

export interface PbrPlatzierung { x: number; z: number; ry?: number; s?: number }
export interface PbrModellDef {
  id: string;
  datei: string;
  /** Zielhöhe in Metern (Modell wird darauf normiert). */
  hoehe: number;
  dreiecke: number;
  platzierungen: PbrPlatzierung[];
}

export const PBR_MODELLE: PbrModellDef[] = [
  {
    id: 'fass', datei: 'barrel_03.gltf', hoehe: 0.95, dreiecke: 1473,
    platzierungen: [
      { x: 12.5, z: 4.5 }, { x: 13.3, z: 5.4, ry: 1.2 }, { x: 12.9, z: 3.6, ry: 2.4 },
      { x: 13.2, z: 26.5 }, { x: 14.1, z: 27.3, ry: 0.7 },
      { x: -57.5, z: -584 }, { x: -56.6, z: -585.2, ry: 1.9 }, { x: -58.4, z: -585.6, ry: 0.4 },
      { x: -62, z: -596, ry: 2.8 }, { x: 521, z: -52 }, { x: 522, z: -53.2, ry: 1.1 },
    ],
  },
  {
    id: 'kiste', datei: 'wooden_crate_02.gltf', hoehe: 0.58, dreiecke: 5176,
    platzierungen: [
      { x: 11.2, z: 6.2, ry: 0.3 }, { x: 11.3, z: 6.1, ry: 0.9, s: 0.92 },
      { x: -55.8, z: -583.4, ry: -0.4 }, { x: -55.7, z: -583.3, ry: 0.2, s: 0.9 },
      { x: -60.5, z: -594.5, ry: 1.4 }, { x: 519.5, z: -50.5, ry: 0.6 },
      { x: 18.5, z: 25.2, ry: -0.8 },
    ],
  },
  {
    id: 'tisch', datei: 'painted_wooden_table.gltf', hoehe: 0.82, dreiecke: 600,
    platzierungen: [
      { x: 20.5, z: 26.8, ry: 0.15 }, { x: -59.5, z: -589, ry: 1.57 },
      { x: 14.5, z: -8.5, ry: -0.2 },
    ],
  },
  {
    id: 'felsen', datei: 'moon_rock_02.gltf', hoehe: 1.5, dreiecke: 6194,
    platzierungen: [
      { x: 10, z: 610, ry: 0.8 }, { x: -9, z: 642, ry: 2.2, s: 1.5 },
      { x: 62, z: 38, ry: 1.5, s: 1.2 }, { x: -70, z: -560, ry: 0.3, s: 1.8 },
      { x: 505, z: -38, ry: 2.9, s: 1.1 }, { x: -240, z: 180, ry: 1.0, s: 1.4 },
    ],
  },
];

export class PbrModelle {
  readonly gruppe = new THREE.Group();
  private teile: { mesh: THREE.InstancedMesh; orte: PbrPlatzierung[] }[] = [];
  geladen = 0;
  fehler: string[] = [];

  constructor(private hoeheBei: (x: number, z: number) => number) {
    this.gruppe.name = 'pbr-modelle';
  }

  /** Modelle nacheinander laden (lazy, schont den Haupt-Thread). */
  async laden(basis: string): Promise<void> {
    const loader = new GLTFLoader();
    for (const def of PBR_MODELLE) {
      try {
        const gltf = await loader.loadAsync(`${basis}modelle/${def.datei}`);
        this.einbauen(def, gltf.scene);
        this.geladen++;
      } catch (e) {
        this.fehler.push(`${def.id}: ${e instanceof Error ? e.message : String(e)}`);
      }
      // Zwischen den Modellen Luft holen (Chunk-Streaming/Rendering).
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  private einbauen(def: PbrModellDef, szene: THREE.Group): void {
    szene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(szene);
    const hoehe = Math.max(0.01, box.max.y - box.min.y);
    const norm = def.hoehe / hoehe;
    const meshes: THREE.Mesh[] = [];
    szene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    for (const mesh of meshes) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.isMeshStandardMaterial) {
        // Gleiches Grading/Detail wie der Rest der Welt, kein Fremdkörper.
        veredeleMaterial(mat, { variation: 0.35, kontaktAo: 0.45, skala: 7 });
        if (mat.map) mat.map.anisotropy = 8;
        if (mat.normalMap) mat.normalMap.anisotropy = 8;
      }
      const inst = new THREE.InstancedMesh(
        mesh.geometry, mat, def.platzierungen.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.name = `pbr-${def.id}`;
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      def.platzierungen.forEach((p, i) => {
        const s = norm * (p.s ?? 1);
        e.set(0, p.ry ?? 0, 0);
        q.setFromEuler(e);
        m4.compose(
          new THREE.Vector3(p.x, this.hoeheBei(p.x, p.z) - box.min.y * s, p.z),
          q, new THREE.Vector3(s, s, s));
        m4.multiply(mesh.matrixWorld);
        inst.setMatrixAt(i, m4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.gruppe.add(inst);
      this.teile.push({ mesh: inst, orte: def.platzierungen });
    }
  }

  /** Distanz-Gating: Modell nur zeichnen, wenn ein Vorkommen nah ist. */
  update(pos: THREE.Vector3): void {
    for (const t of this.teile) {
      t.mesh.visible = t.orte.some(
        (p) => Math.hypot(p.x - pos.x, p.z - pos.z) < 170);
    }
  }

  /** Draw Calls der PBR-Modelle (für Log/Benchmark). */
  drawCalls(): number { return this.teile.filter((t) => t.mesh.visible).length; }
}
