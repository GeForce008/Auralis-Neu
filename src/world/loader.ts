// Auralis Neu – Textur-/Material-Loader (KTX2/Basis) mit Ressourcenzähler.
// Beim Map-Wechsel wird disposeAll() aufgerufen: Texturen und Materialien
// werden wirklich freigegeben (GPU-Speicher), der Zähler geht auf 0 und die
// neue Map lädt nur die Sets, die sie braucht. Das ist das beweisbare
// Ausladen statt „alles für immer im Speicher“ (Ronnys Regel: RAM über
// echtes Ausladen lösen, Texturen bleiben 1024).

import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { computeSplat, patchGroundMaterial, patchPathMaterial, type SplatMaps } from './ground';
import type { GameMap } from './mapformat';
import type { Terrain } from './terrain';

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
  /** Maximale anisotrope Filterung der GPU (Schärfe in der Tiefe, v0.4.0). */
  readonly maxAnisotropy: number;
  /** Zeit-Uniform für Wind (Flora) und Wasser – von main pro Frame gesetzt. */
  readonly timeUniform = { value: 0 };

  constructor(renderer: THREE.WebGLRenderer) {
    this.base = import.meta.env.BASE_URL || './';
    this.ktx2 = new KTX2Loader();
    this.ktx2.setTranscoderPath(`${this.base}basis/`);
    this.ktx2.detectSupport(renderer);
    this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  }

  private async loadTexture(file: string, srgb: boolean): Promise<THREE.Texture> {
    const cached = this.textures.get(file);
    if (cached) return cached;
    const tex = await this.ktx2.loadAsync(`${this.base}texturen/${file}`);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = this.maxAnisotropy; // volle Schärfe, keine Auto-Qualität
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
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughness: 1, metalness: 0.02, vertexColors: true,
        envMapIntensity: 0.55,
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
    if (!this.materials.has('flora')) {
      // Gras/Schilf/Farn: wie plain, aber Wind-Biegung im Vertex-Shader.
      // Stärke über UV.y (Halmbasis 0, Spitze 1), Phase über Weltposition.
      const flora = new THREE.MeshStandardMaterial({
        roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
      });
      const time = this.timeUniform;
      flora.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = time;
        shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float windPhase = position.x * 0.35 + position.z * 0.28;
           float windAmt = uv.y * uv.y * 0.09;
           transformed.x += sin(uTime * 1.7 + windPhase) * windAmt;
           transformed.z += cos(uTime * 1.3 + windPhase * 1.3) * windAmt * 0.7;`);
      };
      this.materials.set('flora', flora);
    }
    if (!this.materials.has('wasser')) {
      this.materials.set('wasser', this.makeWaterMaterial());
    }
    if (!this.materials.has('emissive')) {
      this.materials.set('emissive', new THREE.MeshStandardMaterial({
        color: 0x332211, emissive: 0xffb84d, emissiveIntensity: 1.7,
        roughness: 0.6, metalness: 0, vertexColors: true,
      }));
    }
    if (!this.materials.has('glas')) {
      // Fensterglas (v0.7.0): tags durchsichtig (rein/raus sehen, Licht
      // fällt durch die Öffnung), nachts warm leuchtend wie früher die
      // emissiven Fenster – setNightFactor() fährt das hoch. Vertex-Farben
      // tönten einzelne Scheiben (Buntglas Kapelle). Kein Schattenwurf
      // (chunks.ts), depthWrite aus gegen Sortier-Artefakte.
      this.materials.set('glas', new THREE.MeshStandardMaterial({
        color: 0xffffff, transparent: true, opacity: 0.24,
        roughness: 0.08, metalness: 0.15, vertexColors: true,
        emissive: 0xffb84d, emissiveIntensity: 0,
        side: THREE.DoubleSide, depthWrite: false,
        envMapIntensity: 0.9,
      }));
    }
  }

  material(key: string): THREE.Material {
    const m = this.materials.get(key);
    if (!m) throw new Error(`Material nicht geladen: ${key} (loadSets vergessen?)`);
    return m;
  }

  private splat: SplatMaps | null = null;

  /**
   * Terrain-Material v0.6.0: Splat-Blend (grass/moss/dirt/sand/stone/
   * cobble dynamisch nach Umfeld), Basis = map.terrain.texture.
   * Splat-Karten werden hier berechnet und bei disposeAll freigegeben.
   */
  terrainMaterial(map: GameMap, terrain: Terrain): THREE.MeshStandardMaterial {
    const set = map.terrain.texture;
    const key = `terrain:${map.id}:${set}`;
    let m = this.materials.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      const diff = this.textures.get(`${set}_diff.ktx2`);
      const nor = this.textures.get(`${set}_nor.ktx2`);
      const rough = this.textures.get(`${set}_rough.ktx2`);
      if (!diff) throw new Error(`Terrain-Textur nicht geladen: ${set}`);
      m = new THREE.MeshStandardMaterial({
        map: diff, normalMap: nor ?? null, roughnessMap: rough ?? null,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 1, metalness: 0, vertexColors: true,
      });
      this.splat?.dispose();
      this.splat = computeSplat(map, terrain);
      const tex = (name: string) => this.textures.get(`${name}_diff.ktx2`) ?? null;
      patchGroundMaterial(m, this.splat, map.size, {
        moss: tex('moss'), dirt: tex('dirt'), sand: tex('sand'),
        stone: tex('stone'), cobble: tex('cobble'),
      });
      this.materials.set(key, m);
    }
    return m;
  }

  /** Weg-Band-Material mit weichem Alpha-Rand (v0.6.0), je Textur-Set. */
  pathMaterial(set: string): THREE.Material {
    const key = `weg:${set}`;
    let m = this.materials.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      const diff = this.textures.get(`${set}_diff.ktx2`);
      const nor = this.textures.get(`${set}_nor.ktx2`);
      const rough = this.textures.get(`${set}_rough.ktx2`);
      if (!diff) throw new Error(`Weg-Textur nicht geladen: ${set}`);
      m = new THREE.MeshStandardMaterial({
        map: diff, normalMap: nor ?? null, roughnessMap: rough ?? null,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 1, metalness: 0, vertexColors: true,
      });
      patchPathMaterial(m);
      this.materials.set(key, m);
    }
    return m;
  }

  /** Animierte Wasserfläche: Wellen im Shader, Fresnel-Glanz, Ufer weich
   *  ausblendend. Mit Szenen-Nebel + Tone-Mapping (v0.7.0: vorher leuchtete
   *  der Fluss durch Nebel/Nacht, weil beides im Shader fehlte). */
  private makeWaterMaterial(): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color(0x1d4e63) },
          uShallow: { value: new THREE.Color(0x3d8aa8) },
          uSky: { value: new THREE.Color(0xbfe0f2) },
          uGlanz: { value: new THREE.Color(0xfff3d0) },
        },
      ]),
      vertexShader: `
        attribute float aEdge;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying float vEdge;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          vEdge = aEdge;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky;
        uniform vec3 uGlanz;
        #include <fog_pars_fragment>
        varying vec2 vUv;
        varying vec3 vWorld;
        varying float vEdge;
        float wave(vec2 p) {
          return sin(p.x * 2.1 + uTime * 1.6) * 0.5
               + sin(p.y * 3.3 - uTime * 2.2 + sin(p.x * 1.4) * 1.2) * 0.35
               + sin((p.x + p.y) * 5.1 + uTime * 3.1) * 0.15;
        }
        void main() {
          vec2 flow = vec2(vUv.x * 2.0, vUv.y * 1.0 - uTime * 0.14);
          float w = wave(flow * 3.0);
          float sparkle = smoothstep(0.86, 0.995, wave(flow * 7.0 + 4.7));
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.0);
          vec3 col = mix(uDeep, uShallow, 0.45 + w * 0.3);
          col = mix(col, uSky, fresnel * 0.42);
          // Sonnen-Glitzern: warm getönt, bei flachem Blickwinkel stärker.
          col += uGlanz * sparkle * (0.10 + fresnel * 0.22);
          float foam = smoothstep(0.86, 1.0, wave(flow * 11.0 + 9.1));
          col += foam * 0.06;
          // Ufer (v0.6.0): aEdge -0.62..0.62 quer zum Fluss. Flachwasser
          // heller/türkiser, bewegte Schaumkante, Alpha weich ausblenden –
          // keine harte Wasserlinie mehr.
          float ae = abs(vEdge);
          float shallow = smoothstep(0.18, 0.55, ae);
          col = mix(col, vec3(0.45, 0.72, 0.72), shallow * 0.45);
          float foamBand = smoothstep(0.34, 0.5, ae) * (1.0 - smoothstep(0.5, 0.62, ae));
          float foamPulse = 0.5 + 0.5 * sin(uTime * 1.9 + vUv.y * 22.0 + wave(flow * 6.0) * 3.0);
          col = mix(col, vec3(0.96), foamBand * foamPulse * 0.55);
          float edge = 1.0 - smoothstep(0.42, 0.62, ae);
          gl_FragColor = vec4(col, 0.86 * edge);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    // UniformsUtils.merge klont – Zeit-Uniform wieder ans Original hängen,
    // damit main.ts per loader.timeUniform weiter animiert.
    mat.uniforms.uTime = this.timeUniform;
    return mat;
  }

  /** Fenster/Feuer leuchten abends/nachts stärker (0 = Tag, 1 = Nacht). */
  setNightFactor(f: number): void {
    const m = this.materials.get('emissive') as THREE.MeshStandardMaterial | undefined;
    if (m) m.emissiveIntensity = 1.15 + THREE.MathUtils.clamp(f, 0, 1) * 2.1;
    const g = this.materials.get('glas') as THREE.MeshStandardMaterial | undefined;
    if (g) {
      const n = THREE.MathUtils.clamp(f, 0, 1);
      // Tags klares Glas, nachts warmes Leuchten (Innenraum bleibt ahnbar)
      g.emissiveIntensity = n * 1.5;
      g.opacity = 0.24 + n * 0.48;
    }
    const w = this.materials.get('wasser') as THREE.ShaderMaterial | undefined;
    if (w) {
      const n = THREE.MathUtils.clamp(f, 0, 1);
      w.uniforms.uSky.value.setHex(0xbfe0f2).lerp(new THREE.Color(0x1c2c4a), n * 0.85);
      w.uniforms.uDeep.value.setHex(0x1d4e63).lerp(new THREE.Color(0x0d2233), n * 0.8);
      // Nachts nur noch Mond-Glitzern statt Sonnen-Glanz.
      w.uniforms.uGlanz.value.setHex(0xfff3d0).lerp(new THREE.Color(0x5a74a8), n * 0.85);
    }
  }

  noteGeometryDisposed(count = 1): void { this.geometriesDisposed += count; }

  /** Alles ausladen: Texturen + Materialien freigeben, Zähler sichtbar senken. */
  disposeAll(): { textures: number; materials: number } {
    const t = this.textures.size, m = this.materials.size;
    for (const tex of this.textures.values()) tex.dispose();
    for (const mat of this.materials.values()) mat.dispose();
    this.splat?.dispose();
    this.splat = null;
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
