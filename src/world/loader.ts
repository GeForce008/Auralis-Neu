// Auralis Neu – Textur-/Material-Loader (KTX2/Basis) mit Ressourcenzähler.
// Beim Map-Wechsel wird disposeAll() aufgerufen: Texturen und Materialien
// werden wirklich freigegeben (GPU-Speicher), der Zähler geht auf 0 und die
// neue Map lädt nur die Sets, die sie braucht. Das ist das beweisbare
// Ausladen statt „alles für immer im Speicher“ (Ronnys Regel: RAM über
// echtes Ausladen lösen, Texturen bleiben 1024).

import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { computeSplat, patchGroundMaterial, patchPathMaterial, type SplatMaps } from './ground';
import { GRADING_GLSL } from '../engine/grading';
import { veredeleMaterial, presetFuer, MATERIAL_WERTE } from '../engine/grafik-material';
import type { GameMap } from './mapformat';
import type { Terrain } from './terrain';

export interface ResourceStats {
  textures: number;
  materials: number;
  geometriesDisposed: number;
  texturesDisposed: number;
  /** Grobe Schätzung: 1024² KTX2 (BC7/ASTC ~1 Byte/Pixel) + Mipmaps. */
  vramEstimateMB: number;
  texturPaket: TexturPaket;
}

/**
 * Texturpakete (Einstellungen, manuell – keine Auto-Qualität):
 * - standard: 1024 KTX2, volle Schärfe (Ronnys Regel)
 * - hoch: 1024 + stärkere Normalen/Detail, Anisotropie max
 * - realismus: wie hoch + prozedural generierte Detail-Noise-Textur
 *   (v1.1.0: Standard-Paket des Loaders; Benchmark 240 FPS auf
 *   Ronnys RTX 3060, Detail-Textur kostet ~1,4 MB VRAM + 2 Samples)
 *   (Laufzeit-Generator unten, keine Lizenz, Download 0) als
 *   Detail/AO-Veredelung im Shader aller texturierten Materialien
 * - leistung: 512 auf der GPU (größte KTX2-Mip-Stufe wird weggelassen,
 *   VRAM ≈ ¼; Download bleibt gleich, keine neuen Dateien)
 */
export type TexturPaket = 'standard' | 'hoch' | 'realismus' | 'leistung';
export type WasserQualitaet = 'aus' | 'niedrig' | 'hoch';
/** Stil-/Shader-Pakete: Farb-Tönung der Materialien + Emissive-Boost. */
export type StilPaket = 'realistisch' | 'kino' | 'fantasy' | 'duester';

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
  private texturPaket: TexturPaket = 'realismus'; // v1.1.0 Standard
  private stilPaket: StilPaket = 'realistisch';
  private wasserQualitaet: WasserQualitaet = 'hoch';
  private emissiveBoost = 1;
  private wasserGlanz = 1;
  /** Original-Mip-Stufen je Datei (für Leistung 512 ↔ zurück auf 1024). */
  private originalMips = new Map<string, THREE.CompressedTexture['mipmaps']>();
  /** Prozedurale Detail-Textur des Realismus-Pakets (einmalig erzeugt). */
  private detailTextur: THREE.CanvasTexture | null = null;
  private detailUniform = { value: null as THREE.Texture | null };
  /** Original-Shader-Patches (Wind/Splat/Weg) je Material – nie überschreiben. */
  private basisShader = new WeakMap<THREE.Material,
    (shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) => void>();
  private basisCacheKey = new WeakMap<THREE.Material, string>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.base = import.meta.env.BASE_URL || './';
    this.ktx2 = new KTX2Loader();
    // KTX2-Transcode ist der Ladezeit-Hauptposten: mehr Worker als
    // Standard 4, wenn die CPU Kerne hat (Ronny 12 Kerne -> 8 Worker).
    this.ktx2.setWorkerLimit(Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)));
    this.ktx2.setTranscoderPath(`${this.base}basis/`);
    this.ktx2.detectSupport(renderer);
    this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  }

  private async loadTexture(file: string, srgb: boolean): Promise<THREE.Texture> {
    const cached = this.textures.get(file);
    if (cached) return cached;
    // v1.7.2: Entsättigte Diffuse-Texturen (v1.2.0) liegen als
    // Base64-Textdatei (*_diff.ktx2.b64) im Repo, weil der
    // GitHub-Connector keine Binärdateien pushen kann. Dekodieren
    // und per Blob-URL an den KTX2Loader geben; fehlt die .b64
    // (lokale Entwicklung), direkt die .ktx2 laden.
    let tex: THREE.Texture;
    if (file.endsWith('_diff.ktx2') || file.startsWith('felsboden_')) { // felsboden komplett als .b64 (v1.10.0, Connector nur Text)
      try {
        const antwort = await fetch(`${this.base}texturen/${file}.b64`);
        if (!antwort.ok) throw new Error(String(antwort.status));
        const b64 = (await antwort.text()).trim();
        const roh = atob(b64);
        const bytes = new Uint8Array(roh.length);
        for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([bytes], { type: 'image/ktx2' }));
        try { tex = await this.ktx2.loadAsync(url); }
        finally { URL.revokeObjectURL(url); }
      } catch {
        tex = await this.ktx2.loadAsync(`${this.base}texturen/${file}`);
      }
    } else {
      tex = await this.ktx2.loadAsync(`${this.base}texturen/${file}`);
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.set(file, tex);
    this.texturPaketAufTextur(file, tex);
    return tex;
  }

  get aktuellesTexturPaket(): TexturPaket { return this.texturPaket; }

  private anisotropie(): number {
    // Standard/Hoch/Realismus: volle Schärfe. Leistung: 4 (manuell gewählt).
    return this.texturPaket === 'leistung'
      ? Math.min(4, this.maxAnisotropy) : this.maxAnisotropy;
  }

  private normalSkala(basis: number): number {
    if (this.texturPaket === 'realismus') return basis * 1.85;
    if (this.texturPaket === 'hoch') return basis * 1.55;
    if (this.texturPaket === 'leistung') return basis * 0.8;
    return basis;
  }

  /**
   * Eine Textur ans Paket anpassen. Leistung: größte Mip-Stufe (1024)
   * weglassen, Basis wird 512 – echtes VRAM-Viertel, ohne neue Dateien.
   * Die Original-Stufen bleiben im RAM, damit Zurückschalten ohne
   * Neuladen geht (Download bleibt in jedem Paket gleich).
   */
  private texturPaketAufTextur(file: string, tex: THREE.Texture): void {
    tex.anisotropy = this.anisotropie();
    const compressed = tex as THREE.CompressedTexture;
    if (Array.isArray(compressed.mipmaps) && compressed.mipmaps.length > 1) {
      if (!this.originalMips.has(file)) {
        this.originalMips.set(file, compressed.mipmaps);
      }
      const original = this.originalMips.get(file)!;
      if (this.texturPaket === 'leistung') {
        compressed.mipmaps = original.slice(1);
        const erste = original[1] as { width: number; height: number };
        compressed.image = { width: erste.width, height: erste.height };
      } else {
        compressed.mipmaps = original;
        const erste = original[0] as { width: number; height: number };
        compressed.image = { width: erste.width, height: erste.height };
      }
    }
    tex.dispose();
    tex.needsUpdate = true;
  }

  /**
   * Texturpaket live umschalten (Einstellungen). Wirkt sofort auf alle
   * geladenen Texturen/Materialien; neue Maps laden direkt im Paket.
   * Ehrlich: Mip-Bias gibt WebGL/three nicht her – „Hoch“ wirkt über
   * Normal-Detail + Anisotropie, nicht über einen Bias-Regler.
   */
  setTexturPaket(paket: TexturPaket): void {
    if (paket === this.texturPaket && this.textures.size > 0) return;
    this.texturPaket = paket;
    for (const [file, tex] of this.textures) this.texturPaketAufTextur(file, tex);
    for (const [key, mat] of this.materials) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        const basis = key.startsWith('terrain:') ? 0.65 : key.startsWith('weg:') ? 1.05 : 1.3;
        mat.normalScale.setScalar(this.normalSkala(basis));
        this.materialVeredeln(key, mat);
      }
    }
  }

  /** Stil-Paket: Material-Tönung + Emissive-/Wasser-Glanz (live). */
  setStilPaket(paket: StilPaket): void {
    this.stilPaket = paket;
    this.emissiveBoost = paket === 'fantasy' ? 1.6 : paket === 'kino' ? 1.15 : paket === 'duester' ? 0.8 : 1;
    this.wasserGlanz = paket === 'fantasy' ? 1.7 : paket === 'kino' ? 1.25 : paket === 'duester' ? 0.55 : 1;
    for (const [key, mat] of this.materials) {
      if (mat instanceof THREE.MeshStandardMaterial) this.materialVeredeln(key, mat);
    }
    const w = this.materials.get('wasser') as THREE.ShaderMaterial | undefined;
    if (w) w.uniforms.uGlanzFaktor.value = this.wasserGlanz;
  }

  /** Wasser-Qualität live (Shader-Stufe, kein Neuladen). */
  setWasserQualitaet(qualitaet: WasserQualitaet): void {
    this.wasserQualitaet = qualitaet;
    const w = this.materials.get('wasser') as THREE.ShaderMaterial | undefined;
    if (w) {
      w.uniforms.uStufe.value = qualitaet === 'hoch' ? 2 : qualitaet === 'niedrig' ? 1 : 0;
    }
  }

  /**
   * Prozedurale Detail-Textur (Realismus-Paket, eigene Erzeugung im
   * Code – keine Lizenz, kein Download): kachelbares Value-Noise in
   * mehreren Oktaven + dunkle Fugenlinien als AO-artige Verdunklung.
   * 512² RGBA ≈ 1,4 MB VRAM inkl. Mipmaps, einmalig für alle Materialien.
   */
  private detailTexturErzeugen(): THREE.CanvasTexture {
    if (this.detailTextur) return this.detailTextur;
    const S = 512;
    const canvas = document.createElement('canvas');
    canvas.width = S; canvas.height = S;
    const ctx = canvas.getContext('2d')!;
    const bild = ctx.createImageData(S, S);
    // Deterministisches, kachelbares Gitter-Noise (Perioden teilen 512).
    const gitter = (periode: number, samen: number): Float32Array => {
      const werte = new Float32Array(periode * periode);
      let s = samen >>> 0;
      for (let i = 0; i < werte.length; i++) {
        s = (s * 1664525 + 1013904223) >>> 0;
        werte[i] = s / 4294967296;
      }
      return werte;
    };
    const oktaven = [4, 8, 16, 32, 64, 128].map((p, i) => ({
      periode: p, werte: gitter(p, 1234567 + i * 98765), gewicht: 1 / (i + 1),
    }));
    const noise = (x: number, y: number): number => {
      let summe = 0, gesamt = 0;
      for (const o of oktaven) {
        const gx = (x / S) * o.periode, gy = (y / S) * o.periode;
        const x0 = Math.floor(gx) % o.periode, y0 = Math.floor(gy) % o.periode;
        const x1 = (x0 + 1) % o.periode, y1 = (y0 + 1) % o.periode;
        const fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const v00 = o.werte[y0 * o.periode + x0], v10 = o.werte[y0 * o.periode + x1];
        const v01 = o.werte[y1 * o.periode + x0], v11 = o.werte[y1 * o.periode + x1];
        summe += ((v00 * (1 - sx) + v10 * sx) * (1 - sy)
          + (v01 * (1 - sx) + v11 * sx) * sy) * o.gewicht;
        gesamt += o.gewicht;
      }
      return summe / gesamt;
    };
    // Noise einmal in ein Feld rechnen (v1.1.0): B-Kanal ist nur
    // ein verschobener Blick ins selbe Feld statt zweiter voller
    // Noise-Auswertung – Generator kostet halb so viel Ladezeit,
    // wichtig, seit Realismus das Standard-Paket ist.
    const feld = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) feld[y * S + x] = noise(x, y);
    }
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const n = feld[y * S + x];
        // Fugen: dunkle Linien alle 128 px mit weichem Rand (AO-artig).
        const fugeX = Math.min(x % 128, 128 - (x % 128));
        const fugeY = Math.min(y % 128, 128 - (y % 128));
        const fuge = Math.min(1, Math.min(fugeX, fugeY) / 7);
        const idx = (y * S + x) * 4;
        bild.data[idx] = Math.round(255 * Math.min(1, Math.max(0, n * 1.15)));
        bild.data[idx + 1] = Math.round(255 * fuge);
        bild.data[idx + 2] = Math.round(255 * feld[((y + 128) % S) * S + ((x + 256) % S)]);
        bild.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(bild, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = this.maxAnisotropy;
    tex.colorSpace = THREE.NoColorSpace;
    this.detailTextur = tex;
    this.detailUniform.value = tex;
    return tex;
  }

  /**
   * Material ans Stil-/Texturpaket anpassen: Tönung (Stil) und – nur im
   * Realismus-Paket und nur mit Farb-Textur – Detail-Noise im Shader
   * (feines Korn + Fugen-AO über der Basis-Textur).
   */
  private materialVeredeln(key: string, mat: THREE.MeshStandardMaterial): void {
    if (key === 'emissive' || key === 'glas') {
      mat.color.setRGB(1, 1, 1);
    } else if (this.stilPaket === 'fantasy') {
      mat.color.setRGB(1.13, 1.03, 0.9);
    } else if (this.stilPaket === 'kino') {
      mat.color.setRGB(1.05, 1.0, 0.94);
    } else if (this.stilPaket === 'duester') {
      mat.color.setRGB(0.8, 0.85, 0.96);
    } else {
      mat.color.setRGB(1, 1, 1);
    }
    const detailAn = this.texturPaket === 'realismus' && mat.map !== null;
    if (detailAn) this.detailTexturErzeugen();
    // v1.2.0: Farbgrading (entsättigt/erdig/Kontrast) läuft auf jedem
    // Standard-Material mit – auch plain/flora ohne Textur. Emissive
    // und Glas kommen gar nicht erst hierher (Laternen/Lava/Fenster
    // dürfen warm leuchten). Kein Extra-Draw-Call, keine Unschärfe.
    const gradingAn = key !== 'emissive' && key !== 'glas';
    // Bestehende Patches (Flora-Wind, Terrain-Splat, Weg-Rand) bleiben:
    // Original einmal merken und immer zuerst ausführen.
    if (!this.basisShader.has(mat)) {
      this.basisShader.set(mat, mat.onBeforeCompile.bind(mat));
      this.basisCacheKey.set(mat, mat.customProgramCacheKey());
    }
    const basis = this.basisShader.get(mat)!;
    const basisKey = this.basisCacheKey.get(mat) ?? 'auralis-standard';
    const vorher = mat.customProgramCacheKey();
    mat.onBeforeCompile = (shader, renderer) => {
      basis(shader, renderer);
      if (!detailAn && !gradingAn) return;
      if (detailAn) shader.uniforms.uDetailMap = this.detailUniform;
      // Anker color_fragment statt map_fragment (v1.1.0): Der
      // Terrain-Splat-Patch (ground.ts) ersetzt map_fragment
      // komplett, dort griff das Detail vorher ins Leere und der
      // Boden blieb unveredelt. color_fragment steht in jedem
      // Standard-Material nach der Farb-Textur, vMapUv ist da.
      // Zwei Skalen (grob 7×, fein 29× versetzt) brechen das
      // Kachelmuster; B-Kanal variiert zusätzlich die Rauheit.
      // Detail-Block nur mit Textur (vMapUv gibt es sonst nicht),
      // Grading immer. Reihenfolge: Detail/AO zuerst, dann Grading.
      const detailBlock = detailAn ? `
           vec4 detailTex = texture2D(uDetailMap, vMapUv * 7.0);
           vec4 detailFein = texture2D(uDetailMap, vMapUv * 29.0 + vec2(0.37, 0.71));
           float detailKorn = 0.76 + detailTex.r * 0.34 + detailFein.r * 0.22;
           float detailAo = 0.68 + detailTex.g * 0.32;
           diffuseColor.rgb *= detailKorn * detailAo;` : '';
      const roughBlock = detailAn ? `
           roughnessFactor = clamp(roughnessFactor * (0.82 + detailTex.b * 0.36), 0.05, 1.0);` : '';
      shader.fragmentShader = (detailAn ? 'uniform sampler2D uDetailMap;\n' : '')
        + shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>${detailBlock}${gradingAn ? GRADING_GLSL : ''}`)
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>${roughBlock}`);
    };
    mat.customProgramCacheKey = () => basisKey
      + (detailAn ? '+realismus-detail-v3' : '')
      + (gradingAn ? '+grading-v120' : '');
    if (mat.customProgramCacheKey() !== vorher) mat.needsUpdate = true;
    // v1.6.0 Grafik-Material (engine/grafik-material.ts): Welt-Noise
    // gegen Kachelung, Kontakt-AO, Rauheits-Variation + Materialwerte
    // je Oberfläche. Emissive/Glas bleiben unveredelt (warm leuchten).
    // materialVeredeln ersetzt onBeforeCompile bei Stil-/Texturwechsel,
    // deshalb Flag zurücksetzen und Grafik-Block neu dahinterhängen.
    if (key !== 'emissive' && key !== 'glas') {
      const basisKeyName = key.includes(':') ? key.split(':')[1] : key;
      const werte = MATERIAL_WERTE[basisKeyName];
      if (werte) {
        mat.roughness = werte.roughness;
        mat.metalness = werte.metalness;
        mat.envMapIntensity = werte.envMapIntensity;
      }
      delete mat.userData.grafikVeredelt;
      veredeleMaterial(mat, presetFuer(basisKeyName));
    }
  }

  /**
   * Lädt die angegebenen Textur-Sets (diff/nor/rough) und baut Materialien.
   * Alle Sets parallel statt nacheinander (Boot-Zeit: HTTP + KTX2-Worker
   * arbeiten gleichzeitig; der KTX2Loader begrenzt seine Worker selbst).
   * Progress zählt abgeschlossene Sets (monoton 0..total, jedes Set genau
   * einmal gemeldet, Reihenfolge = Fertigstellung). Doppelte Set-Namen
   * werden dedupliziert, sonst würden zwei parallele loadTexture-Aufrufe
   * dieselbe Datei doppelt laden (Cache greift erst nach dem Laden).
   * Fehler: allSettled statt Promise.all – erst wenn alle Sets fertig
   * oder gescheitert sind, fliegt der erste Fehler. So trägt kein
   * Nachzügler mehr Materialien ein, nachdem der Aufrufer schon
   * abgebrochen/ausgeladen hat.
   */
  async loadSets(sets: string[], onProgress?: (done: number, total: number, label: string) => void): Promise<void> {
    const todo = [...new Set(sets)].filter((s) => !this.materials.has(s));
    let done = 0;
    if (todo.length > 0) onProgress?.(0, todo.length, `Textur-Set „${todo[0]}“`);
    const ergebnisse = await Promise.allSettled(todo.map(async (set) => {
      const [diff, nor, rough] = await Promise.all([
        this.loadTexture(`${set}_diff.ktx2`, true),
        this.loadTexture(`${set}_nor.ktx2`, false),
        this.loadTexture(`${set}_rough.ktx2`, false),
      ]);
      const mat = new THREE.MeshStandardMaterial({
        map: diff, normalMap: nor, roughnessMap: rough,
        normalScale: new THREE.Vector2(this.normalSkala(1.3), this.normalSkala(1.3)),
        roughness: 1, metalness: 0, vertexColors: true,
        envMapIntensity: 0.42,
      });
      this.materialVeredeln(set, mat);
      this.materials.set(set, mat);
      done++;
      onProgress?.(done, todo.length, `Textur-Set „${set}“`);
    }));
    const fehler = ergebnisse.find(
      (e): e is PromiseRejectedResult => e.status === 'rejected');
    if (fehler) throw fehler.reason;
    // Spezial-Materialien (ohne Textur, Vertex-Farben)
    if (!this.materials.has('plain')) {
      const plain = new THREE.MeshStandardMaterial({
        roughness: 0.96, metalness: 0, vertexColors: true,
        envMapIntensity: 0.35,
      });
      this.materialVeredeln('plain', plain);
      this.materials.set('plain', plain);
    }
    if (!this.materials.has('flora')) {
      // Gras/Schilf/Farn: wie plain, aber Wind-Biegung im Vertex-Shader.
      // Stärke über UV.y (Halmbasis 0, Spitze 1), Phase über Weltposition.
      const flora = new THREE.MeshStandardMaterial({
        roughness: 0.96, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
        envMapIntensity: 0.22,
      });
      const time = this.timeUniform;
      flora.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = time;
        // v1.1.0: Wind sichtbar stärker (0,09 -> 0,15 m an der
        // Spitze) plus wandernde Böenfront (niedrige Frequenz über
        // die Weltposition) und feines Flattern – Gras wellt in
        // Wellen über die Wiese statt gleichmäßig zu zittern.
        shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float windPhase = position.x * 0.35 + position.z * 0.28;
           float boee = 0.7 + 0.6 * sin(uTime * 0.45 + position.x * 0.018 + position.z * 0.013);
           float windAmt = uv.y * uv.y * 0.15 * boee;
           float flattern = sin(uTime * 3.7 + windPhase * 2.7) * 0.02 * uv.y;
           transformed.x += sin(uTime * 1.7 + windPhase) * windAmt + flattern;
           transformed.z += cos(uTime * 1.3 + windPhase * 1.3) * windAmt * 0.7;
           transformed.y -= windAmt * windAmt * 0.8;`);
      };
      this.materialVeredeln('flora', flora);
      this.materials.set('flora', flora);
    }
    if (!this.materials.has('wasser')) {
      this.materials.set('wasser', this.makeWaterMaterial());
    }
    if (!this.materials.has('emissive')) {
      const emissive = new THREE.MeshStandardMaterial({
        color: 0x332211, emissive: 0xffb84d, emissiveIntensity: 1.7,
        roughness: 0.6, metalness: 0, vertexColors: true,
      });
      this.lavaShaderPatch(emissive);   // v1.1.1: Lava statt Flach-Orange
      this.materials.set('emissive', emissive);
    }
    if (!this.materials.has('glas')) {
      // Fensterglas (v0.7.0): tags durchsichtig (rein/raus sehen, Licht
      // fällt durch die Öffnung), nachts warm leuchtend wie früher die
      // emissiven Fenster – setNightFactor() fährt das hoch. Vertex-Farben
      // tönten einzelne Scheiben (Buntglas Kapelle). Kein Schattenwurf
      // (chunks.ts), depthWrite aus gegen Sortier-Artefakte.
      const glas = new THREE.MeshStandardMaterial({
        color: 0xdfe8ea, transparent: true, opacity: 0.3,
        roughness: 0.14, metalness: 0.05, vertexColors: true,
        emissive: 0xffb84d, emissiveIntensity: 0,
        side: THREE.DoubleSide, depthWrite: false,
        envMapIntensity: 0.7,
      });
      this.netzShaderPatch(glas);       // v1.1.1: Netzfäden ≠ Fensterglas
      this.materials.set('glas', glas);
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
        normalScale: new THREE.Vector2(this.normalSkala(0.65), this.normalSkala(0.65)),
        roughness: 1, metalness: 0, vertexColors: true,
      });
      this.splat?.dispose();
      this.splat = computeSplat(map, terrain);
      const tex = (name: string) => this.textures.get(`${name}_diff.ktx2`) ?? null;
      patchGroundMaterial(m, this.splat, map.size, {
        moss: tex('moss'), dirt: tex('dirt'), sand: tex('sand'),
        stone: tex('stone'), cobble: tex('cobble'), fels: tex('felsboden'),
      });
      this.materialVeredeln(key, m);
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
        normalScale: new THREE.Vector2(this.normalSkala(1.05), this.normalSkala(1.05)),
        roughness: 1, metalness: 0, vertexColors: true,
      });
      patchPathMaterial(m);
      this.materialVeredeln(key, m);
      this.materials.set(key, m);
    }
    return m;
  }

  /**
   * Lava-Shader (v1.1.1, Optik v1.1.3 nachgeschärft) als Patch auf
   * 'emissive': Nur Vertices mit dem Tint-Marker LAVA_TINT (0xff2a00,
   * catalog.ts – tiefrot, Flammen/Glut sind deutlich gelber) werden
   * prozedurale Lava. Wie echte Lava: Die dunkle, fast schwarze Kruste
   * dominiert die Fläche (~72 % im CPU-Nachbau der Formel), dazwischen
   * nur dünne glühende Risse/Adern (zwei Ridged-Noise-Skalen, hart
   * beschnitten), Farbverlauf tiefrot → rot-orange, helles Orange nur
   * selten im Ader-Kern (kein Gelb-Weiß mehr, das wirkte käsig),
   * Blasenflecken selten. Fließen und Pulsieren langsam über uLavaZeit
   * (= timeUniform, von main pro Frame gesetzt); Muster weltbasiert =
   * nahtlos über Segmentgrenzen. Alle anderen emissiven Objekte
   * (Laternen, Feuer, Kristalle) laufen unverändert durch.
   * Kein Extra-Material/Draw Call, kein Schatten (emissive in chunks.ts
   * ausgeschlossen), keine Texturdatei. Nacht/Stil wirken über die
   * Emissive-Intensität gedämpft mit (Lava glüht auch tags).
   */
  private lavaShaderPatch(mat: THREE.MeshStandardMaterial): void {
    const time = this.timeUniform;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uLavaZeit = time;
      shader.vertexShader = 'varying vec3 vLavaWelt;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vLavaWelt = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = `
        uniform float uLavaZeit;
        varying vec3 vLavaWelt;
        vec3 lavaFarbe = vec3(0.0);
        float lavaMaske = 0.0;
        float lavaHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float lavaNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(lavaHash(i), lavaHash(i + vec2(1.0, 0.0)), u.x),
                     mix(lavaHash(i + vec2(0.0, 1.0)),
                         lavaHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float lavaFbm(vec2 p) {
          float summe = 0.0, amp = 0.5;
          for (int i = 0; i < 4; i++) {
            summe += amp * lavaNoise(p);
            p = p * 2.03 + vec2(17.3, 9.1);
            amp *= 0.5;
          }
          return summe;
        }
      ` + shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           // Marker LAVA_TINT in linearer Vertex-Farbe: r=1, g≈0,02, b=0.
           if (vColor.r > 0.85 && vColor.g < 0.08 && vColor.b < 0.03) {
             lavaMaske = 1.0;
             vec2 lp = vLavaWelt.xz;
             float zeit = uLavaZeit;
             // Langsames Fließen (v1.1.3: ~1/3 der alten Geschwindigkeit,
             // Lava ist zäh, kein Bach).
             vec2 fluss = vec2(zeit * 0.012, zeit * 0.005);
             float warp = lavaFbm(lp * 0.34 - fluss * 0.6);
             vec2 q = lp * 0.42 + fluss + (warp - 0.5) * 1.1;
             float n = lavaFbm(q);
             float n2 = lavaFbm(lp * 1.15 - fluss * 1.4 + warp * 0.7);
             // Kruste dominiert: Schwelle so tief, dass ~72 % der Fläche
             // dunkle Platte ist (CPU-Simulation der Formel, v1.1.3).
             float kruste = smoothstep(0.255, 0.385, n + (n2 - 0.5) * 0.18);
             // Dünne Risse (grob) + feine Adern: Ridged-Noise hart
             // beschnitten, damit nur schmale glühende Linien bleiben
             // statt breiter orangefarbener Flächen.
             float rissRoh = 1.0 - abs(2.0 * lavaFbm(
               lp * 0.62 + fluss * 0.7 + warp * 0.55) - 1.0);
             float riss = pow(smoothstep(0.885, 0.99, rissRoh), 2.6);
             float aderRoh = 1.0 - abs(2.0 * lavaFbm(
               lp * 1.45 - fluss * 1.1 + warp * 0.9 + vec2(31.7, 11.3)) - 1.0);
             float ader = pow(smoothstep(0.92, 0.995, aderRoh), 3.0);
             // Blasenflecken selten (hohe Schwelle) und nur schwach.
             float blase = smoothstep(0.935, 0.995,
               lavaNoise(lp * 2.2 + vec2(0.0, -zeit * 0.06)));
             float blasenDome = step(0.03, vColor.g); // Tint 0xff3800
             // Hitze kommt fast nur aus Rissen/Adern; offene Stellen
             // ohne Riss glimmen nur tiefrot, Dome etwas stärker.
             float hitze = clamp((1.0 - kruste) * 0.26
               + riss * 0.66 + ader * 0.50 + blase * 0.16
               + blasenDome * 0.22, 0.0, 1.1);
             // Tiefrot → rot-orange; helles Orange nur im seltenen
             // Ader-Kern, kein Gelb/Gelb-Weiß (wirkte käsig).
             vec3 farbe = mix(vec3(0.045, 0.003, 0.001), vec3(0.22, 0.014, 0.002),
               smoothstep(0.0, 0.30, hitze));
             farbe = mix(farbe, vec3(0.52, 0.055, 0.004), smoothstep(0.30, 0.58, hitze));
             farbe = mix(farbe, vec3(0.88, 0.17, 0.012), smoothstep(0.58, 0.85, hitze));
             farbe = mix(farbe, vec3(1.0, 0.36, 0.04), smoothstep(0.85, 1.1, hitze));
             // Kruste fast schwarz-braun, fein variiert; an Rissrändern
             // ein dunkelroter Glutsaum statt harter Kante.
             vec3 krustenFarbe = mix(vec3(0.012, 0.010, 0.009),
               vec3(0.042, 0.026, 0.018), n2);
             krustenFarbe += vec3(0.10, 0.008, 0.0) * max(riss, ader * 0.7);
             float krustenAnteil = kruste * (1.0 - max(riss, ader * 0.8))
               * (1.0 - blasenDome * 0.55);
             farbe = mix(farbe, krustenFarbe, krustenAnteil);
             float puls = 0.94 + 0.09 * sin(zeit * 0.55 + n * 14.0 + lp.x * 0.35);
             lavaFarbe = farbe * puls;
             diffuseColor.rgb = lavaFarbe * 0.18;
           }`)
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           if (lavaMaske > 0.5) {
             // Nacht-/Stil-Boost gedämpft übernehmen (Länge trägt die
             // aktuelle Emissive-Intensität), Lava bleibt auch tags hell.
             float boost = 0.9 + 0.12 * clamp(length(totalEmissiveRadiance), 0.0, 3.5);
             totalEmissiveRadiance = lavaFarbe * 1.05 * boost;
           }`);
    };
    mat.customProgramCacheKey = () => 'auralis-emissive-lava-v2';
  }

  /**
   * Netz-Shader (v1.1.1) als Patch auf 'glas': Nur Fäden mit dem
   * Tint-Marker NETZ_TINT (0xf2ead8, catalog.ts – warmes Weiß, Fenster
   * sind bläulich) werden seidig-hell und fast deckend, mit nur einem
   * Hauch Eigenlicht (in der Höhle lesbar, aber keine Leuchttafel und
   * kein Nacht-Glühen wie Fensterglas). Fenster/Buntglas unverändert.
   */
  private netzShaderPatch(mat: THREE.MeshStandardMaterial): void {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = 'float netzMaske = 0.0;\n' + shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           // Marker NETZ_TINT linear: r≈0,89 g≈0,82 b≈0,69 (warm).
           if (vColor.r > 0.80 && vColor.g > 0.65 && vColor.r > vColor.b + 0.10) {
             netzMaske = 1.0;
             diffuseColor = vec4(vec3(0.90, 0.88, 0.81), 0.92);
           }`)
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           if (netzMaske > 0.5) {
             totalEmissiveRadiance = vec3(0.085, 0.082, 0.072);
           }`);
    };
    mat.customProgramCacheKey = () => 'auralis-glas-netz-v1';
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
          uDeep: { value: new THREE.Color(0x163c4c) },
          uShallow: { value: new THREE.Color(0x2e6a80) },
          uSky: { value: new THREE.Color(0x9fb8c4) },
          uGlanz: { value: new THREE.Color(0xfff3d0) },
          // Wasser-Qualität: 0 = stehend, 1 = ruhige Wellen, 2 = voll
          uStufe: { value: this.wasserQualitaet === 'hoch' ? 2 : this.wasserQualitaet === 'niedrig' ? 1 : 0 },
          uGlanzFaktor: { value: this.wasserGlanz },
        },
      ]),
      vertexShader: `
        attribute float aEdge;
        uniform float uTime;
        uniform float uStufe;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying float vEdge;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          vEdge = aEdge;
          vec3 pos = position;
          // v1.1.0: sanftes Heben/Senken der Fläche (Mitte ±2,5 cm,
          // zum Ufer hin auslaufend, damit die Wasserlinie ruhig
          // bleibt). Stufe 0 = stehend, Stufe 1 = halbe Amplitude.
          float bobZeit = uStufe < 0.5 ? 0.0 : uTime;
          float bobAmt = (uStufe < 1.5 ? 0.012 : 0.025)
            * max(0.0, 1.0 - abs(aEdge) / 0.62);
          pos.y += sin(bobZeit * 1.9 + pos.x * 0.55 + pos.z * 0.42) * bobAmt
                 + sin(bobZeit * 2.7 - pos.z * 0.8) * bobAmt * 0.6;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform float uStufe;
        uniform float uGlanzFaktor;
        uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky;
        uniform vec3 uGlanz;
        #include <fog_pars_fragment>
        varying vec2 vUv;
        varying vec3 vWorld;
        varying float vEdge;
        float wave(vec2 p, float zeit) {
          return sin(p.x * 2.1 + zeit * 1.6) * 0.5
               + sin(p.y * 3.3 - zeit * 2.2 + sin(p.x * 1.4) * 1.2) * 0.35
               + sin((p.x + p.y) * 5.1 + zeit * 3.1) * 0.15;
        }
        void main() {
          // Stufe 0 = stehendes Wasser (Zeit eingefroren), 1 = ruhig, 2 = voll.
          float zeit = uStufe < 0.5 ? 0.0 : uTime * (uStufe < 1.5 ? 0.55 : 1.0);
          float voll = step(1.5, uStufe);
          vec2 flow = vec2(vUv.x * 2.0, vUv.y * 1.0 - zeit * 0.14);
          float w = wave(flow * 3.0, zeit);
          // v1.1.0: zweites, feineres Glitzer-Band + Kaustik-Licht
          // (helle Wellenkämme) – mehr Leben auf der Fläche, nur
          // in Stufe 2, Kosten: 2 zusätzliche wave()-Auswertungen
          // auf Wasser-Pixeln.
          float sparkle = smoothstep(0.82, 0.995, wave(flow * 7.0 + 4.7, zeit)) * voll;
          float sparkleFein = smoothstep(0.88, 0.998, wave(flow * 13.0 + 1.3, zeit * 1.35)) * voll;
          float kaustik = pow(max(wave(flow * 9.0 + 7.7, zeit * 0.8), 0.0), 3.0) * voll;
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fresnel = pow(1.0 - max(viewDir.y, 0.0), 2.4);
          vec3 col = mix(uDeep, uShallow, 0.42 + w * 0.38);
          col = mix(col, uSky, fresnel * 0.44);
          // Sonnen-Glitzern: warm getönt, bei flachem Blickwinkel stärker.
          col += uGlanz * (sparkle * (0.14 + fresnel * 0.34)
                         + sparkleFein * (0.08 + fresnel * 0.2)) * uGlanzFaktor;
          col += vec3(0.28, 0.42, 0.44) * kaustik * 0.12 * uGlanzFaktor;
          float foam = smoothstep(0.84, 1.0, wave(flow * 11.0 + 9.1, zeit)) * voll;
          col += foam * 0.1;
          // Ufer (v0.6.0): aEdge -0.62..0.62 quer zum Fluss. Flachwasser
          // heller/türkiser, bewegte Schaumkante, Alpha weich ausblenden –
          // keine harte Wasserlinie mehr.
          float ae = abs(vEdge);
          float shallow = smoothstep(0.18, 0.55, ae);
          col = mix(col, vec3(0.3, 0.48, 0.48), shallow * 0.42);
          float foamBand = smoothstep(0.34, 0.5, ae) * (1.0 - smoothstep(0.5, 0.62, ae));
          float foamPulse = 0.5 + 0.5 * sin(zeit * 1.9 + vUv.y * 22.0 + wave(flow * 6.0, zeit) * 3.0);
          col = mix(col, vec3(0.8, 0.84, 0.82), foamBand * foamPulse * 0.55 * step(0.5, uStufe));
          float edge = 1.0 - smoothstep(0.42, 0.62, ae);
          gl_FragColor = vec4(col, 0.9 * edge);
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
    // Emissive-Boost der Shader-Pakete (Fantasy) statt echtem Bloom.
    if (m) m.emissiveIntensity = (0.55 + THREE.MathUtils.clamp(f, 0, 1) * 2.7) * this.emissiveBoost;
    const g = this.materials.get('glas') as THREE.MeshStandardMaterial | undefined;
    if (g) {
      const n = THREE.MathUtils.clamp(f, 0, 1);
      // Tags klares Glas, nachts warmes Leuchten (Innenraum bleibt ahnbar)
      g.emissiveIntensity = n * 1.5 * this.emissiveBoost;
      g.opacity = 0.3 + n * 0.44;
    }
    const w = this.materials.get('wasser') as THREE.ShaderMaterial | undefined;
    if (w) {
      const n = THREE.MathUtils.clamp(f, 0, 1);
      w.uniforms.uSky.value.setHex(0x9fb8c4).lerp(new THREE.Color(0x16243c), n * 0.85);
      w.uniforms.uDeep.value.setHex(0x163c4c).lerp(new THREE.Color(0x0a1c28), n * 0.8);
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
    this.originalMips.clear();
    return { textures: t, materials: m };
  }

  stats(): ResourceStats {
    // Leistung (512) = ein Viertel VRAM je Textur; Realismus + Detail-Textur.
    const faktor = this.texturPaket === 'leistung' ? 0.25 : 1;
    const detailMB = this.texturPaket === 'realismus' ? 1.4 : 0;
    return {
      textures: this.textures.size,
      materials: this.materials.size,
      geometriesDisposed: this.geometriesDisposed,
      texturesDisposed: this.texturesDisposed,
      vramEstimateMB: Math.round(
        ((this.textures.size * BYTES_PER_KTX2_1024 * faktor) / (1024 * 1024) + detailMB) * 10) / 10,
      texturPaket: this.texturPaket,
    };
  }
}
