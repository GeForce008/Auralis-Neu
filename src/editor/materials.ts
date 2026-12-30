// Material-Erzeugung des Editors aus materialKey (eigene Implementierung,
// damit der Editor auch ohne Spiel-Code läuft), gleiche Semantik wie
// src/world/loader.ts im Spiel:
//   'stone' / 'grass' / ...  -> KTX2-Textur-Set, Vertex-Farben als Tint
//   'plain'                  -> nur Vertex-Farbe
//   'emissive'               -> leuchtend (Fenster/Feuer), Vertex-Farben
//   'farbe:#rrggbb' / 'emissive:#rrggbb' -> Fallback-Katalog des Editors
// TEXTURE_SETS aus catalog.ts ist eine Liste von Set-Namen; Dateinamen
// folgen der Konvention texturen/<set>_diff|_nor|_rough.ktx2.

import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import type { TextureSets } from './types';
import { computeSplat, patchGroundMaterial, patchPathMaterial, type SplatMaps } from '../world/ground';
import { gradingPatch } from '../engine/grading';
import { veredeleMaterial, presetFuer } from '../engine/grafik-material';
import type { GameMap } from '../world/mapformat';
import type { Terrain } from '../world/terrain';

export const KNOWN_TEXTURE_SETS = [
  'grass', 'dirt', 'cobble', 'stone', 'brick', 'plaster', 'planks', 'roof',
  'sand', 'moss', 'thatch', 'felsboden',
] as const;

/** Platzhalter-Farben, bis die Textur geladen ist (oder falls sie fehlt). */
// v1.2.0: Platzhalter in der neuen, gedeckten Palette.
const SET_COLORS: Record<string, string> = {
  grass: '#4c6234', dirt: '#5e4630', cobble: '#6a6d72', stone: '#7a7d80',
  brick: '#86503e', plaster: '#c4b498', planks: '#755634', roof: '#6a4034',
  sand: '#c2a87e', moss: '#4c663c', thatch: '#a08a56', felsboden: '#7d766c',
};

interface SetUrls { diff?: string; nor?: string; rough?: string }

function normalizeUrl(raw: string): string {
  let p = raw.trim().replace(/^\.?\//, '');
  if (p.startsWith('public/')) p = p.slice('public/'.length);
  const idx = p.indexOf('texturen/');
  if (idx > 0) p = p.slice(idx);
  else if (!p.includes('/') && p.endsWith('.ktx2')) p = `texturen/${p}`;
  return `${import.meta.env.BASE_URL}${p}`;
}

export class MaterialFactory {
  private readonly ktx2: KTX2Loader;
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly waiters = new Map<string, ((tex: THREE.Texture) => void)[]>();
  private readonly failed = new Set<string>();

  constructor(renderer: THREE.WebGLRenderer, private readonly textureSets: TextureSets) {
    this.ktx2 = new KTX2Loader();
    // KTX2-Transcode ist der Ladezeit-Hauptposten: mehr Worker als
    // Standard 4, wenn die CPU Kerne hat (Ronny 12 Kerne -> 8 Worker).
    this.ktx2.setWorkerLimit(Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)));
    this.ktx2.setTranscoderPath(`${import.meta.env.BASE_URL}basis/`);
    this.ktx2.detectSupport(renderer);
  }

  /** Namen aller bekannten Textur-Sets (für Auswahlfelder). */
  setNames(): string[] {
    const names = new Set<string>(KNOWN_TEXTURE_SETS);
    if (Array.isArray(this.textureSets)) {
      for (const name of this.textureSets) if (typeof name === 'string') names.add(name);
    } else if (this.textureSets && typeof this.textureSets === 'object') {
      for (const key of Object.keys(this.textureSets)) names.add(key);
    }
    return [...names].sort();
  }

  /** Material zu einem materialKey (gecacht, geteilt). */
  get(materialKey: string): THREE.MeshStandardMaterial {
    const key = (materialKey || 'farbe:#9a9a9a').trim();
    const cached = this.materials.get(key);
    if (cached) return cached;
    let material: THREE.MeshStandardMaterial;
    if (key === 'plain') {
      material = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, vertexColors: true });
    } else if (key === 'flora') {
      material = new THREE.MeshStandardMaterial({
        roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
      });
    } else if (key === 'glas') {
      material = new THREE.MeshStandardMaterial({
        color: 0xb9c8cc, roughness: 0.14, metalness: 0, transparent: true,
        opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, vertexColors: true,
      });
    } else if (key === 'wasser') {
      material = new THREE.MeshStandardMaterial({
        color: 0x24586e, roughness: 0.25, metalness: 0, transparent: true,
        opacity: 0.88, side: THREE.DoubleSide, depthWrite: false,
      });
    } else if (key === 'emissive') {
      material = new THREE.MeshStandardMaterial({
        color: 0x332211, emissive: 0xffb84d, emissiveIntensity: 1.7,
        roughness: 0.6, metalness: 0, vertexColors: true,
      });
    } else if (key.startsWith('farbe:') || key.startsWith('#')) {
      const color = key.startsWith('#') ? key : key.slice('farbe:'.length);
      material = new THREE.MeshStandardMaterial({
        color: safeColor(color), roughness: 0.9, metalness: 0, vertexColors: true,
      });
    } else if (key.startsWith('emissive:')) {
      const color = safeColor(key.slice('emissive:'.length));
      material = new THREE.MeshStandardMaterial({
        color: color.clone().multiplyScalar(0.35),
        emissive: color, emissiveIntensity: 1.6, roughness: 0.6, metalness: 0, vertexColors: true,
      });
    } else {
      material = this.texturedMaterial(key, 1);
    }
    // v1.2.0: Editor zeigt denselben erwachsenen Look wie das Spiel.
    // Emissive/Glas/Wasser bleiben ungegraded (Licht darf leuchten).
    if (key !== 'emissive' && key !== 'glas' && key !== 'wasser'
      && !key.startsWith('emissive:')) {
      gradingPatch(material);
      veredeleMaterial(material, presetFuer(key)); // v1.11 Editor = Spiel-Look
    }
    this.materials.set(key, material);
    return material;
  }

  private splat: SplatMaps | null = null;
  private groundUniforms: Record<string, { value: unknown }> | null = null;
  private groundBaseSet = '';

  /**
   * Terrain-Material v0.6.0 wie im Spiel: Splat-Blend nach Umfeld.
   * Wird bei jedem Terrain-Rebuild neu berechnet (Weg/Fluss/Pinsel
   * wirken sofort mit weichen Übergängen); Detail-Texturen laden
   * async in die Uniforms nach.
   */
  groundMaterial(map: GameMap, terrain: Terrain): THREE.MeshStandardMaterial {
    const cacheKey = '__ground-blend';
    let material = this.materials.get(cacheKey);
    if (!material) {
      material = this.texturedMaterial(map.terrain.texture, 1);
      material.vertexColors = true;
      gradingPatch(material);
      this.materials.set(cacheKey, material);
      // Blend-Layer-Texturen laden und in die Uniforms stecken
      const layerUniform: Record<string, string> = {
        moss: 'uTexMoss', dirt: 'uTexDirt', sand: 'uTexSand',
        stone: 'uTexStone', cobble: 'uTexCobble', felsboden: 'uTexFels',
      };
      for (const [set, uniform] of Object.entries(layerUniform)) {
        const urls = this.resolveSet(set);
        if (urls.diff) {
          this.loadTexture(urls.diff, true, (tex) => {
            if (this.groundUniforms) this.groundUniforms[uniform].value = tex;
          });
        }
      }
    }
    if (this.groundBaseSet !== map.terrain.texture) {
      this.groundBaseSet = map.terrain.texture;
      const urls = this.resolveSet(map.terrain.texture);
      if (urls.diff) {
        this.loadTexture(urls.diff, true, (tex) => {
          material!.map = tex;
          material!.color.set('#ffffff');
          material!.needsUpdate = true;
        });
      }
    }
    this.splat?.dispose();
    this.splat = computeSplat(map, terrain);
    if (!this.groundUniforms) {
      this.groundUniforms = patchGroundMaterial(material, this.splat, map.size, {
        moss: null, dirt: null, sand: null, stone: null, cobble: null, fels: null,
      });
      material.needsUpdate = true;
    } else {
      this.groundUniforms.uSplatA.value = this.splat.a;
      this.groundUniforms.uSplatB.value = this.splat.b;
      this.groundUniforms.uWorldSize.value = map.size;
    }
    return material;
  }

  /** Weg-Band-Material mit weichem Alpha-Rand wie im Spiel (v0.6.0). */
  pathMaterial(setName: string): THREE.MeshStandardMaterial {
    const cacheKey = `__weg:${setName}`;
    let material = this.materials.get(cacheKey);
    if (!material) {
      material = this.texturedMaterial(setName, 1);
      material.vertexColors = true;
      patchPathMaterial(material);
      gradingPatch(material);
      this.materials.set(cacheKey, material);
    }
    return material;
  }

  private texturedMaterial(setName: string, repeat: number): THREE.MeshStandardMaterial {
    const urls = this.resolveSet(setName);
    const material = new THREE.MeshStandardMaterial({
      color: safeColor(SET_COLORS[setName] ?? '#8f9499'),
      roughness: 0.95, metalness: 0, vertexColors: true,
    });
    if (urls.diff) {
      this.loadTexture(urls.diff, true, (tex) => {
        material.map = this.withRepeat(tex, repeat);
        material.color.set('#ffffff');
        material.needsUpdate = true;
      });
    }
    if (urls.nor) {
      this.loadTexture(urls.nor, false, (tex) => {
        material.normalMap = this.withRepeat(tex, repeat);
        material.needsUpdate = true;
      });
    }
    if (urls.rough) {
      this.loadTexture(urls.rough, false, (tex) => {
        material.roughnessMap = this.withRepeat(tex, repeat);
        material.roughness = 1;
        material.needsUpdate = true;
      });
    }
    return material;
  }

  private withRepeat(tex: THREE.Texture, repeat: number): THREE.Texture {
    if (repeat === 1) return tex;
    const clone = tex.clone();
    clone.wrapS = THREE.RepeatWrapping;
    clone.wrapT = THREE.RepeatWrapping;
    clone.repeat.set(repeat, repeat);
    clone.needsUpdate = true;
    return clone;
  }

  private resolveSet(setName: string): SetUrls {
    const entry: unknown = (this.textureSets && typeof this.textureSets === 'object' && !Array.isArray(this.textureSets))
      ? (this.textureSets as Record<string, unknown>)[setName]
      : undefined;
    const urls: SetUrls = {};
    const pick = (obj: Record<string, unknown>, names: string[]): string | undefined => {
      for (const name of names) {
        const v = obj[name];
        if (typeof v === 'string' && v) return normalizeUrl(v);
      }
      return undefined;
    };
    if (typeof entry === 'string' && entry) {
      urls.diff = normalizeUrl(entry);
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      urls.diff = pick(obj, ['diff', 'diffuse', 'albedo', 'baseColor', 'base', 'color', 'map']);
      urls.nor = pick(obj, ['nor', 'normal', 'normalMap']);
      urls.rough = pick(obj, ['rough', 'roughness', 'roughnessMap']);
      // Falls TEXTURE_SETS nur Dateinamen-Präfixe o. ä. enthält, greift unten die Konvention.
    }
    if (!urls.diff && (KNOWN_TEXTURE_SETS as readonly string[]).includes(setName)) {
      urls.diff = normalizeUrl(`texturen/${setName}_diff.ktx2`);
      urls.nor = normalizeUrl(`texturen/${setName}_nor.ktx2`);
      urls.rough = normalizeUrl(`texturen/${setName}_rough.ktx2`);
    }
    return urls;
  }

  private loadTexture(url: string, srgb: boolean, onLoad: (tex: THREE.Texture) => void): void {
    const cached = this.textures.get(url);
    if (cached) { onLoad(cached); return; }
    if (this.failed.has(url)) return;
    const list = this.waiters.get(url) ?? [];
    list.push(onLoad);
    this.waiters.set(url, list);
    if (list.length > 1) return; // Ladevorgang läuft schon
    // felsboden liegt nur als .b64-Textdatei im Repo (v1.10.0):
    // erst dekodieren, dann per Blob-URL an den KTX2Loader.
    if (url.includes('felsboden_')) {
      fetch(`${url}.b64`).then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const roh = atob((await r.text()).trim());
        const bytes = new Uint8Array(roh.length);
        for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
        return URL.createObjectURL(new Blob([bytes], { type: 'image/ktx2' }));
      }).then((blobUrl) => {
        this.ktx2.load(blobUrl, (tex) => {
          URL.revokeObjectURL(blobUrl);
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.anisotropy = 16;
          tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          this.textures.set(url, tex);
          for (const cb of this.waiters.get(url) ?? []) cb(tex);
          this.waiters.delete(url);
        }, undefined, () => {
          URL.revokeObjectURL(blobUrl);
          this.failed.add(url); this.waiters.delete(url);
        });
      }).catch(() => { this.failed.add(url); this.waiters.delete(url); });
      return;
    }
    this.ktx2.load(
      url,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 16;
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        this.textures.set(url, tex);
        for (const cb of this.waiters.get(url) ?? []) cb(tex);
        this.waiters.delete(url);
      },
      undefined,
      () => {
        // Textur fehlt (z. B. Set noch nicht gebaut): Platzhalter-Farbe bleibt.
        this.failed.add(url);
        this.waiters.delete(url);
        console.warn(`[Editor] Textur nicht ladbar: ${url}`);
      },
    );
  }
}

function safeColor(value: string): THREE.Color {
  try {
    return new THREE.Color(value);
  } catch {
    return new THREE.Color('#9a9a9a');
  }
}
