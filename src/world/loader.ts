// Auralis Neu – Textur-/Material-Loader (KTX2/Basis) mit Ressourcenzähler.
// Beim Map-Wechsel wird disposeAll() aufgerufen: Texturen und Materialien
// werden wirklich freigegeben (GPU-Speicher), der Zähler geht auf 0 und die
// neue Map lädt nur die Sets, die sie braucht. Das ist das beweisbare
// Ausladen statt „alles für immer im Speicher“ (Ronnys Regel: RAM über
// echtes Ausladen lösen, Texturen bleiben 1024).

import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

export interface ResourceStats {
  textures: number;
  materials: number;
  geometriesDisposed: number;
  texturesDisposed: number;
  /** Grobe Schätzung: 1024² KTX2 (BC7/ASTC ~1 Byte/Pixel) + Mipmaps. */
  vramEstimateMB: number;
}

const BYTES_PER_KTX2_1024 = 1024 * 1024 * 1.33;

export class ResourceLoader {
  private ktx2: KTX2Loader;
  private textures = new Map<string, THREE.Texture>();
  private materials = new Map<string, THREE.Material>();
  private geometriesDisposed = 0;
  private texturesDisposed = 0;
  private base: string;

  constructor(renderer: THREE.WebGLRenderer) {
    this.base = import.meta.env.BASE_URL || './';
    this.ktx2 = new KTX2Loader();
    this.ktx2.setTranscoderPath(`${this.base}basis/`);
    this.ktx2.detectSupport(renderer);
  }

  private async loadTexture(file: string, srgb: boolean): Promise<THREE.Texture> {
    const cached = this.textures.get(file);
    if (cached) return cached;
    const tex = await this.ktx2.loadAsync(`${this.base}texturen/${file}`);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.set(file, tex);
    return tex;
  }

  /** Lädt die angegebenen Textur-Sets (diff/nor/rough) und baut Materialien. */
  async loadSets(sets: string[], onProgress?: (done: number, total: number, label: string) => void): Promise<void> {
    const todo = sets.filter((s) => !this.materials.has(s));
    let done = 0;
    for (const set of todo) {
      onProgress?.(done, todo.length, `Textur-Set „${set}“`);
      const [diff, nor, rough] = await Promise.all([
        this.loadTexture(`${set}_diff.ktx2`, true),
        this.loadTexture(`${set}_nor.ktx2`, false),
        this.loadTexture(`${set}_rough.ktx2`, false),
      ]);
      this.materials.set(set, new THREE.MeshStandardMaterial({
        map: diff, normalMap: nor, roughnessMap: rough,
        roughness: 1, metalness: 0, vertexColors: true,
      }));
      done++;
      onProgress?.(done, todo.length, `Textur-Set „${set}“`);
    }
    // Spezial-Materialien (ohne Textur, Vertex-Farben)
    if (!this.materials.has('plain')) {
      this.materials.set('plain', new THREE.MeshStandardMaterial({
        roughness: 0.92, metalness: 0, vertexColors: true,
      }));
    }
    if (!this.materials.has('emissive')) {
      this.materials.set('emissive', new THREE.MeshStandardMaterial({
        color: 0x332211, emissive: 0xffb84d, emissiveIntensity: 1.7,
        roughness: 0.6, metalness: 0, vertexColors: true,
      }));
    }
  }

  material(key: string): THREE.Material {
    const m = this.materials.get(key);
    if (!m) throw new Error(`Material nicht geladen: ${key} (loadSets vergessen?)`);
    return m;
  }

  /** Für Terrain: eigenes Material mit demselben Set, aber ohne Vertex-Colors. */
  terrainMaterial(set: string): THREE.MeshStandardMaterial {
    const key = `terrain:${set}`;
    let m = this.materials.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      const diff = this.textures.get(`${set}_diff.ktx2`);
      const nor = this.textures.get(`${set}_nor.ktx2`);
      const rough = this.textures.get(`${set}_rough.ktx2`);
      if (!diff) throw new Error(`Terrain-Textur nicht geladen: ${set}`);
      m = new THREE.MeshStandardMaterial({
        map: diff, normalMap: nor ?? null, roughnessMap: rough ?? null,
        roughness: 1, metalness: 0,
      });
      this.materials.set(key, m);
    }
    return m;
  }

  noteGeometryDisposed(count = 1): void { this.geometriesDisposed += count; }

  /** Alles ausladen: Texturen + Materialien freigeben, Zähler sichtbar senken. */
  disposeAll(): { textures: number; materials: number } {
    const t = this.textures.size, m = this.materials.size;
    for (const tex of this.textures.values()) tex.dispose();
    for (const mat of this.materials.values()) mat.dispose();
    this.texturesDisposed += t;
    this.textures.clear();
    this.materials.clear();
    return { textures: t, materials: m };
  }

  stats(): ResourceStats {
    return {
      textures: this.textures.size,
      materials: this.materials.size,
      geometriesDisposed: this.geometriesDisposed,
      texturesDisposed: this.texturesDisposed,
      vramEstimateMB: Math.round((this.textures.size * BYTES_PER_KTX2_1024) / (1024 * 1024) * 10) / 10,
    };
  }
}
