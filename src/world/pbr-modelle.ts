// Auralis Neu – Echte PBR-Modelle (glTF, CC0 Poly Haven).
//
// v1.7.0: vier fotogrammetrische CC0-Modelle (Fass, Holzkiste, Tisch,
// Felsen) mit 1024er PBR-Texturen als eingebettete glTF-Textdateien
// unter public/modelle/ (Lizenz + Autoren in LIZENZEN.md).
// v1.7.1 (Editor-Anpassung, Ronnys Auftrag): Die Platzierungen sind
// echte Map-Objekte (Katalog-Typen pbr-fass/-kiste/-tisch/-felsen,
// Kategorie „PBR-Modelle“) – im Editor sichtbar, platzierbar,
// verschiebbar, löschbar, in jeder Map (auch Dungeon). Die alten
// hartcodierten Orte bleiben als Seed: Eine Map von vor v1.7.1 (keine
// PBR-Objekte, kein pbrSeedMigriert) zeigt im Spiel weiter die Seed-
// Orte, und der Editor übernimmt sie einmalig als Objekte, statt dass
// beim Update etwas verschwindet. Ist pbrSeedMigriert gesetzt, gilt
// die Map exakt so, wie der Mapper sie veröffentlicht hat.
//
// Performance: Laden erst NACH Spielstart (lazy, blockiert nichts),
// je Modell EIN InstancedMesh pro Teil für alle Vorkommen zusammen,
// Distanz-Gating 170 m (Häuser 320 m, Bäume 220 m), Schatten an. Map-Wechsel baut nur die
// Instanzen neu, die glTF-Modelle bleiben geladen.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { veredeleMaterial } from '../engine/grafik-material';
import {
  PBR_MODELLE, pbrPlatzierungenAusMap,
  type PbrPlatzierung,
} from './pbr-seed';
import type { GameMap } from './mapformat';

export { PBR_MODELLE };
export { brauchtPbrSeed, pbrPlatzierungenAusMap, pbrSeedObjekte } from './pbr-seed';
export type { PbrModellDef, PbrPlatzierung } from './pbr-seed';

interface GeladenesModell { szene: THREE.Group; box: THREE.Box3 }

export class PbrModelle {
  readonly gruppe = new THREE.Group();
  private teile: { mesh: THREE.InstancedMesh; orte: PbrPlatzierung[]; sichtweite: number }[] = [];
  private cache = new Map<string, GeladenesModell>();
  private aktuelle = new Map<string, PbrPlatzierung[]>();
  private ladenLaeuft = false;
  geladen = 0;
  fehler: string[] = [];

  constructor(private hoeheBei: (x: number, z: number) => number) {
    this.gruppe.name = 'pbr-modelle';
  }

  /** Anzahl aktuell gesetzter PBR-Vorkommen (für Log/Tests). */
  get anzahl(): number {
    let n = 0;
    for (const liste of this.aktuelle.values()) n += liste.length;
    return n;
  }

  /** Platzierungen der aktuellen Map setzen (vor oder nach dem Laden). */
  setzeMap(map: GameMap): void {
    this.aktuelle = pbrPlatzierungenAusMap(map);
    this.neuAufbauen();
  }

  /** Modelle nacheinander laden (lazy, schont den Haupt-Thread). */
  async laden(basis: string): Promise<void> {
    if (this.ladenLaeuft || this.geladen > 0) return;
    this.ladenLaeuft = true;
    const loader = new GLTFLoader();
    // Blender-Haus (v1.10.0) ist meshoptimizer-komprimiert.
    loader.setMeshoptDecoder(MeshoptDecoder);
    for (const def of PBR_MODELLE) {
      try {
        const gltf = await loader.loadAsync(`${basis}modelle/${def.datei}`);
        gltf.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        gltf.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat.isMeshStandardMaterial) {
            // Gleiches Grading/Detail wie der Rest der Welt, kein Fremdkörper.
            // Haus: stärkere Kontakt-AO am Sockel (steht auf dem Boden,
            // schwebt nicht), kleine Modelle wie bisher.
            const istHaus = def.typ.startsWith('pbr-haus');
            veredeleMaterial(mat, {
              variation: istHaus ? 0.42 : 0.35,
              kontaktAo: istHaus ? 0.72 : 0.45, skala: 7,
            });
            if (mat.map) mat.map.anisotropy = 8;
            if (mat.normalMap) mat.normalMap.anisotropy = 8;
          }
        });
        this.cache.set(def.id, { szene: gltf.scene, box });
        this.geladen++;
        this.neuAufbauen();
      } catch (e) {
        this.fehler.push(`${def.id}: ${e instanceof Error ? e.message : String(e)}`);
      }
      // Zwischen den Modellen Luft holen (Chunk-Streaming/Rendering).
      await new Promise((r) => setTimeout(r, 120));
    }
    this.ladenLaeuft = false;
  }

  /** Instanzen aus Cache + aktuellen Platzierungen neu bauen. */
  private neuAufbauen(): void {
    for (const t of this.teile) {
      this.gruppe.remove(t.mesh);
      t.mesh.dispose(); // nur Instanz-Puffer, Geometrie bleibt im Cache
    }
    this.teile = [];
    for (const def of PBR_MODELLE) {
      const modell = this.cache.get(def.id);
      const orte = this.aktuelle.get(def.id) ?? [];
      if (!modell || orte.length === 0) continue;
      const { szene, box } = modell;
      const hoehe = Math.max(0.01, box.max.y - box.min.y);
      const norm = def.hoehe / hoehe;
      const meshes: THREE.Mesh[] = [];
      szene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      for (const mesh of meshes) {
        const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, orte.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.name = `pbr-${def.id}`;
        const m4 = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        orte.forEach((p, i) => {
          const s = norm * (p.s ?? 1);
          e.set(0, p.ry ?? 0, 0);
          q.setFromEuler(e);
          m4.compose(
            new THREE.Vector3(
              p.x, this.hoeheBei(p.x, p.z) + (p.y ?? 0) - box.min.y * s, p.z),
            q, new THREE.Vector3(s, s, s));
          m4.multiply(mesh.matrixWorld);
          inst.setMatrixAt(i, m4);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        this.gruppe.add(inst);
        this.teile.push({ mesh: inst, orte, sichtweite: def.sichtweite ?? 170 });
      }
    }
  }

  /** Distanz-Gating: Modell nur zeichnen, wenn ein Vorkommen nah ist. */
  update(pos: THREE.Vector3): void {
    for (const t of this.teile) {
      t.mesh.visible = t.orte.some(
        (p) => Math.hypot(p.x - pos.x, p.z - pos.z) < t.sichtweite);
    }
  }

  /** Draw Calls der PBR-Modelle (für Log/Benchmark). */
  drawCalls(): number { return this.teile.filter((t) => t.mesh.visible).length; }
}
