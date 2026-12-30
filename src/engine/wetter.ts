// Auralis Neu – Tag/Nacht + Wetter (nur Darstellung, nur Spiel).
// v1.2.0 Grafik-Überarbeitung: entsättigte, erdige Palette statt
// Bonbon-Himmel – stahlblau-grauer Tag, warmes aber gedämpftes
// Dämmerungslicht, dunklere Nacht. Mehr Richtungslicht, weniger
// Hemisphären-Fülllicht = echte Schatten/Kontrast statt Flachlicht.
// Nebel beginnt früher (Atmosphäre, kaschiert Chunk-Pop-in), endet
// aber weiter als die Sichtweite – kein Sichtweiten-Klau.
// Grafik-Paket nach v1.7.2: Palette noch grauer/wärmer (Nebel warmgrau
// statt Blaugrau), Sonne stärker + Hemi schwächer (Schatten bekommen
// Tiefe, Bild wird nicht dunkler), Dämmerung weniger Orange, Nacht
// etwas mehr Mondlicht (lesbar, Laternen tragen die Wärme), feine
// prozedurale Hochwolken in der Kuppel gegen den flachen Verlauf,
// kleinere Sonnenscheibe/Glow (weniger Spielzeug-Sonne).
// v1.1.0: Regen deutlich dichter/breiter (2200 Tropfen à Doppelstrich,
// 1 Draw Call), Wolken mehr/dichter (85 Instanzen, 1 Draw Call),
// Wetter-Stimmung stärker (mehr Grau, Sonne stärker gedämpft, Nebel-
// Wetter enger), aber klare Sichtweite größer (Nebel 215/625 m) und
// Regen-/Nebel-Sicht nicht kaputt (105/400 bzw. 14/92 m).
// Himmelskuppel (1 Draw Call), Sonnenscheibe + Glow (2), Sterne, Mond –
// jeder nur, wenn sichtbar. Kein Post-Processing, keine Textur-Dateien
// (Canvas-Texturen), keine Auto-Qualität. Im Dungeon (Keller) ist das
// System aus: dort bleibt es dunkel mit Laternenlicht, wie main.ts es
// einstellt.

import * as THREE from 'three';

export type WetterArt = 'klar' | 'bewoelkt' | 'regen' | 'nebel';
export type ZeitPreset = 'morgen' | 'mittag' | 'abend' | 'nacht' | 'auto';

export interface WetterZustand {
  stunde: number;
  uhrzeit: string;
  automatik: boolean;
  wetter: WetterArt;
  aktiv: boolean;
  tag: boolean;
}

const PRESET_STUNDEN: Record<Exclude<ZeitPreset, 'auto'>, number> = {
  morgen: 7.2,
  mittag: 12.5,
  abend: 18.7,
  nacht: 23.2,
};

// Ein voller Tag dauert standardmäßig 20 Minuten Echtzeit – langsam
// genug, dass man nicht ständig im Dunkeln steht, schnell genug, dass
// man ihn erlebt. In den Einstellungen änderbar (Tageslänge).

interface TagesPhase {
  stunde: number;
  himmel: number;
  nebel: number;
  sonne: number;
  sonnenStaerke: number;
  hemiStaerke: number;
  hemiHimmel: number;
  hemiBoden: number;
}

// Stützstellen des Tageslaufs; dazwischen wird weich interpoliert.
const PHASEN: TagesPhase[] = [
  { stunde: 0,    himmel: 0x0a1220, nebel: 0x101a2a, sonne: 0x93a9c8, sonnenStaerke: 0.78, hemiStaerke: 0.5,   hemiHimmel: 0x42536e, hemiBoden: 0x252b20 },
  { stunde: 5,    himmel: 0x0e1626, nebel: 0x131d2e, sonne: 0x93a9c8, sonnenStaerke: 0.74, hemiStaerke: 0.5,   hemiHimmel: 0x465874, hemiBoden: 0x272e24 },
  { stunde: 6.5,  himmel: 0xbd8a68, nebel: 0xb59c84, sonne: 0xeaa06a, sonnenStaerke: 1.5,  hemiStaerke: 0.5,   hemiHimmel: 0xcfb090, hemiBoden: 0x3c362a },
  { stunde: 8,    himmel: 0x849eb2, nebel: 0xaeb4ac, sonne: 0xffe2b2, sonnenStaerke: 2.95, hemiStaerke: 0.92,  hemiHimmel: 0xb4c2c6, hemiBoden: 0x4c5136 },
  { stunde: 12.5, himmel: 0x8199ab, nebel: 0xaeb4ac, sonne: 0xffe9c4, sonnenStaerke: 3.15, hemiStaerke: 0.92,  hemiHimmel: 0xb4c2c6, hemiBoden: 0x4c5136 },
  { stunde: 16.5, himmel: 0x7f97a8, nebel: 0xaab0a6, sonne: 0xffe4b2, sonnenStaerke: 2.95, hemiStaerke: 0.92,  hemiHimmel: 0xadbcc2, hemiBoden: 0x4a4e34 },
  { stunde: 18.7, himmel: 0xb87e58, nebel: 0xa98a6e, sonne: 0xe8945c, sonnenStaerke: 1.6,  hemiStaerke: 0.52,  hemiHimmel: 0xd0a67e, hemiBoden: 0x3e3428 },
  { stunde: 19.8, himmel: 0x35334c, nebel: 0x3c3a50, sonne: 0x9a86b2, sonnenStaerke: 0.45, hemiStaerke: 0.4,   hemiHimmel: 0x484870, hemiBoden: 0x22221e },
  { stunde: 21,   himmel: 0x0b1322, nebel: 0x111b2c, sonne: 0x93a9c8, sonnenStaerke: 0.78, hemiStaerke: 0.5,   hemiHimmel: 0x445670, hemiBoden: 0x252b20 },
  { stunde: 24,   himmel: 0x0a1220, nebel: 0x101a2a, sonne: 0x93a9c8, sonnenStaerke: 0.78, hemiStaerke: 0.5,   hemiHimmel: 0x42536e, hemiBoden: 0x252b20 },
];

const REGEN_TROPFEN = 2200; // je Tropfen 2 parallele Striche (breiter)
const REGEN_BREITE = 64; // Meter um den Spieler
const REGEN_HOEHE = 36;
const STERNE = 1400;

// Himmelskuppel/Sonne/Wolken (v0.5.0). Kuppel-Radius < Kamera-Far (1600),
// Sonne knapp davor, Wolken deutlich darunter über dem Spieler.
const KUPPEL_RADIUS = 880;
const SONNE_ABSTAND = 800;
const WOLKEN = 85;
const WOLKEN_FELD = 1150; // Wolken wiederholen sich alle 1150 m um den Spieler

// Deterministischer Zufall, damit Wolken/Sterne bei jedem Start gleich
// liegen (kein Flackern zwischen Sessions, reproduzierbar im Test).
function samenZufall(samen: number): () => number {
  let s = samen >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Weiche Wolken-Textur: viele überlagerte Radial-Verläufe, flacher Boden. */
function wolkenTextur(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  const rnd = samenZufall(4711);
  // Ballen: unten flach (Wolkenbasis), oben kuppelig.
  for (let i = 0; i < 72; i++) {
    const x = 28 + rnd() * 200;
    const basis = 92 - Math.sin((x / 256) * Math.PI) * 26; // Mitte höher
    const y = basis - rnd() * 34;
    const r = 16 + rnd() * 34;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.24)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.13)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // Unterseite abschatten, damit die Wolke Volumen bekommt (grauer
  // und stärker als früher: keine weißen Wattebäusche mehr).
  const schatten = g.createLinearGradient(0, 52, 0, 118);
  schatten.addColorStop(0, 'rgba(110,118,128,0)');
  schatten.addColorStop(1, 'rgba(92,100,112,0.42)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = schatten;
  g.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Radialer Glow für die Sonne (heißer Kern, weiches Auslaufen). */
function glowTextur(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.16, 'rgba(255,244,214,0.85)');
  grad.addColorStop(0.38, 'rgba(255,214,150,0.32)');
  grad.addColorStop(0.7, 'rgba(255,180,110,0.10)');
  grad.addColorStop(1, 'rgba(255,170,100,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface Wolke {
  x: number; z: number; hoehe: number;
  breite: number; tiefe: number; tempo: number; helligkeit: number;
}

export class WetterSystem {
  private scene: THREE.Scene;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;

  stunde = 10.5; // Standard: heller Vormittag
  automatik = true;
  wetter: WetterArt = 'klar';
  aktiv = true;
  /** Tageslänge in Echtzeit-Minuten (Einstellungen, Standard 20). */
  private tageslaengeMinuten = 20;
  /** Nebel-Dichte-Faktor (1 = Standard, höher = dichter/enger). */
  private nebelDichte = 1;
  /** Auto-Wetterwechsel: mittlerer Abstand in Minuten, 0 = aus. */
  private wetterAutoMinuten = 0;
  private wetterAutoTimer = 0;
  /** Sonnenglut-Faktor der Shader-Pakete (1 = Standard). */
  private himmelGlow = 1;
  /** Meldung an main.ts, wenn das Wetter automatisch wechselt. */
  onWetterWechsel: ((wetter: WetterArt) => void) | null = null;

  private regen: THREE.LineSegments;
  private regenPos: Float32Array;
  private mondGlow: THREE.Sprite;
  private mondGlowMat: THREE.SpriteMaterial;
  private sterne: THREE.Points;
  private sterneMat: THREE.PointsMaterial;
  private mond: THREE.Mesh;
  private mondMat: THREE.MeshBasicMaterial;

  // v0.5.0: Kuppel, Sonne, Wolken
  private kuppel: THREE.Mesh;
  private kuppelUniforms: {
    oben: { value: THREE.Color };
    mitte: { value: THREE.Color };
    horizont: { value: THREE.Color };
    boden: { value: THREE.Color };
    sonnenRichtung: { value: THREE.Vector3 };
    sonnenFarbe: { value: THREE.Color };
    sonnenGlow: { value: number };
    wolkenZeit: { value: number };
    wolkenStaerke: { value: number };
  };
  private sonnenScheibe: THREE.Mesh;
  private sonnenScheibeMat: THREE.MeshBasicMaterial;
  private sonnenGlow: THREE.Sprite;
  private sonnenGlowMat: THREE.SpriteMaterial;
  private wolkenMesh: THREE.InstancedMesh;
  private wolkenMat: THREE.MeshBasicMaterial;
  private wolken: Wolke[] = [];
  private wolkenZeit = 0;

  private cA = new THREE.Color();
  private cB = new THREE.Color();
  private cGrau = new THREE.Color(0x828a86); // warmgrau, nicht Blaugrau
  private cTmp = new THREE.Color();
  private cTiefblau = new THREE.Color(0x33506e);
  private cNachtblau = new THREE.Color(0x050a1c);
  private cWolkenNacht = new THREE.Color(0x1c2742);
  private vSonnenDir = new THREE.Vector3();
  private vLichtDir = new THREE.Vector3();
  private mTmp = new THREE.Matrix4();
  private mBlick = new THREE.Matrix4();
  private qTmp = new THREE.Quaternion();
  private vPos = new THREE.Vector3();
  private vSkala = new THREE.Vector3();
  private vOben = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;

    // --- Himmelskuppel: Farbverlauf Horizont -> Zenit + Sonnenglut ---
    // fog:false, depthWrite aus, ganz hinten (renderOrder -20). Die
    // Horizontfarbe ist exakt die Nebelfarbe -> kein sichtbarer Übergang
    // zwischen Weltende und Himmel.
    this.kuppelUniforms = {
      oben: { value: new THREE.Color(0x3d5a76) },
      mitte: { value: new THREE.Color(0x7d9cb8) },
      horizont: { value: new THREE.Color(0xa8b6ba) },
      boden: { value: new THREE.Color(0x5c6a66) },
      sonnenRichtung: { value: new THREE.Vector3(0, 1, 0) },
      sonnenFarbe: { value: new THREE.Color(0xffedb8) },
      sonnenGlow: { value: 0.5 },
      wolkenZeit: { value: 0 },
      wolkenStaerke: { value: 0.16 },
    };
    const kuppelMat = new THREE.ShaderMaterial({
      uniforms: this.kuppelUniforms,
      side: THREE.BackSide,
      depthWrite: false, depthTest: true,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vRichtung;
        void main() {
          vRichtung = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 oben;
        uniform vec3 mitte;
        uniform vec3 horizont;
        uniform vec3 boden;
        uniform vec3 sonnenRichtung;
        uniform vec3 sonnenFarbe;
        uniform float sonnenGlow;
        uniform float wolkenZeit;
        uniform float wolkenStaerke;
        varying vec3 vRichtung;
        float himmelHash(vec2 p) {
          vec2 q = fract(p * vec2(123.34, 456.21));
          q += dot(q, q + 45.32);
          return fract(q.x * q.y);
        }
        float himmelNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(himmelHash(i), himmelHash(i + vec2(1, 0)), u.x),
                     mix(himmelHash(i + vec2(0, 1)), himmelHash(i + vec2(1, 1)), u.x), u.y);
        }
        void main() {
          vec3 dir = normalize(vRichtung);
          float h = dir.y;
          vec3 farbe = mix(horizont, mitte, smoothstep(-0.02, 0.18, h));
          farbe = mix(farbe, oben, smoothstep(0.06, 0.55, h));
          farbe = mix(farbe, boden, smoothstep(0.0, -0.28, h));
          // Feine Hochwolken (Cirrus-Schleier): 3 Oktaven Noise auf der
          // Himmelsprojektion, langsam driftend, am Horizont ausgefadet.
          // Bricht den flachen Farbverlauf, ohne eigene Objekte.
          vec2 wp = dir.xz / max(h + 0.22, 0.12);
          float cirrus = himmelNoise(wp * 1.6 + wolkenZeit * vec2(0.008, 0.003)) * 0.55
                       + himmelNoise(wp * 3.7 - wolkenZeit * vec2(0.005, 0.002)) * 0.3
                       + himmelNoise(wp * 8.5 + 4.7) * 0.15;
          float schleier = smoothstep(0.52, 0.85, cirrus)
                         * smoothstep(0.015, 0.16, h) * wolkenStaerke;
          farbe = mix(farbe, mix(mitte, horizont, 0.45) * 1.06, schleier);
          // Dunstband am Horizont: leicht aufgehellte Schicht über dem
          // Nebel, damit Fernes weich in den Himmel übergeht.
          float dunst = exp(-abs(h - 0.012) * 17.0);
          farbe += horizont * dunst * 0.16;
          // Vorwärts-Streuung: Glut um die Sonne, am stärksten am Horizont.
          float zurSonne = max(dot(dir, sonnenRichtung), 0.0);
          float glut = pow(zurSonne, 6.0) * 0.12 + pow(zurSonne, 10.0) * 0.24
                     + pow(zurSonne, 90.0) * 0.42;
          farbe += sonnenFarbe * glut * sonnenGlow;
          // Dithering gegen Farb-Banding im Verlauf (1/255-Rauschen).
          float rauschen = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          farbe += (rauschen - 0.5) / 255.0;
          gl_FragColor = vec4(farbe, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.kuppel = new THREE.Mesh(new THREE.SphereGeometry(KUPPEL_RADIUS, 32, 18), kuppelMat);
    this.kuppel.frustumCulled = false;
    this.kuppel.renderOrder = -20;
    scene.add(this.kuppel);

    // --- Sonnenscheibe + Glow-Sprite ---
    this.sonnenScheibeMat = new THREE.MeshBasicMaterial({
      color: 0xfff6dd, transparent: true, opacity: 1, fog: false, depthWrite: false, depthTest: true,
    });
    this.sonnenScheibe = new THREE.Mesh(new THREE.CircleGeometry(19, 32), this.sonnenScheibeMat);
    this.sonnenScheibe.frustumCulled = false;
    this.sonnenScheibe.renderOrder = -18;
    scene.add(this.sonnenScheibe);

    this.sonnenGlowMat = new THREE.SpriteMaterial({
      map: glowTextur(), color: 0xf2ddae, transparent: true, opacity: 0.8,
      fog: false, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    });
    this.sonnenGlow = new THREE.Sprite(this.sonnenGlowMat);
    this.sonnenGlow.scale.set(300, 300, 1);
    this.sonnenGlow.frustumCulled = false;
    this.sonnenGlow.renderOrder = -17;
    scene.add(this.sonnenGlow);

    // --- Wolken: EIN InstancedMesh (1 Draw Call für alle 85) ---
    const rnd = samenZufall(20261227);
    for (let i = 0; i < WOLKEN; i++) {
      this.wolken.push({
        x: (rnd() - 0.5) * WOLKEN_FELD,
        z: (rnd() - 0.5) * WOLKEN_FELD,
        hoehe: 125 + rnd() * 85,
        breite: 170 + rnd() * 230,
        tiefe: 70 + rnd() * 70,
        tempo: 1.4 + rnd() * 2.2, // m/s Drift
        helligkeit: 0.78 + rnd() * 0.22,
      });
    }
    this.wolkenMat = new THREE.MeshBasicMaterial({
      map: wolkenTextur(), transparent: true, opacity: 0.5,
      depthWrite: false, depthTest: true, fog: false, // FrontSide: DoubleSide kostet 2 Draw Calls
    });
    this.wolkenMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.wolkenMat, WOLKEN);
    this.wolkenMesh.frustumCulled = false;
    this.wolkenMesh.renderOrder = -16;
    // Pro-Wolke-Helligkeit als Instanzfarbe (einmalig).
    for (let i = 0; i < WOLKEN; i++) {
      const h = this.wolken[i].helligkeit;
      this.wolkenMesh.setColorAt(i, this.cTmp.setRGB(h, h, h));
    }
    if (this.wolkenMesh.instanceColor) this.wolkenMesh.instanceColor.needsUpdate = true;
    scene.add(this.wolkenMesh);

    // Regen: EIN LineSegments-Objekt um den Spieler (1 Draw Call).
    // Jeder Tropfen sind zwei parallele, leicht schräge Striche (Linien-
    // breite ignoriert WebGL, Doppelstrich liest sich breiter/kräftiger)
    // statt eines Punktes – fallender Regen, kein Schnee.
    this.regenPos = new Float32Array(REGEN_TROPFEN * 12);
    for (let i = 0; i < REGEN_TROPFEN; i++) {
      const x = (Math.random() - 0.5) * REGEN_BREITE;
      const y = Math.random() * REGEN_HOEHE;
      const z = (Math.random() - 0.5) * REGEN_BREITE;
      this.regenPos.set([
        x, y, z, x + 0.14, y + 0.85, z,
        x + 0.035, y, z, x + 0.175, y + 0.85, z,
      ], i * 12);
    }
    const regenGeo = new THREE.BufferGeometry();
    regenGeo.setAttribute('position',
      new THREE.BufferAttribute(this.regenPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.regen = new THREE.LineSegments(regenGeo, new THREE.LineBasicMaterial({
      color: 0xaebfcc, transparent: true, opacity: 0.42,
      depthWrite: false,
    }));
    this.regen.frustumCulled = false;
    this.regen.visible = false;
    scene.add(this.regen);

    // Sterne: EIN Points-Objekt auf einer Kuppel um den Spieler.
    const sternPos = new Float32Array(STERNE * 3);
    for (let i = 0; i < STERNE; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.asin(Math.random() * 0.96 + 0.04); // nur obere Halbkugel
      const r = 430;
      sternPos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      sternPos[i * 3 + 1] = Math.sin(e) * r;
      sternPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const sternGeo = new THREE.BufferGeometry();
    sternGeo.setAttribute('position', new THREE.BufferAttribute(sternPos, 3));
    this.sterneMat = new THREE.PointsMaterial({
      color: 0xe8eeff, size: 1.7, sizeAttenuation: false, transparent: true,
      opacity: 0, depthWrite: false, fog: false,
    });
    this.sterne = new THREE.Points(sternGeo, this.sterneMat);
    this.sterne.frustumCulled = false;
    this.sterne.visible = false;
    this.sterne.renderOrder = -19;
    scene.add(this.sterne);

    // Mond: eine einfache helle Scheibe, immer zum Spieler gedreht.
    this.mondMat = new THREE.MeshBasicMaterial({
      color: 0xe9edda, transparent: true, opacity: 0, fog: false, depthWrite: false,
    });
    this.mond = new THREE.Mesh(new THREE.CircleGeometry(13, 24), this.mondMat);
    this.mond.frustumCulled = false;
    this.mond.visible = false;
    this.mond.renderOrder = -18;
    scene.add(this.mond);

    // Mond-Hof: weiches Glow-Sprite hinter der Scheibe (nur nachts,
    // 1 Draw Call, wie der Sonnen-Glow).
    this.mondGlowMat = new THREE.SpriteMaterial({
      map: glowTextur(), color: 0xaec6e8, transparent: true, opacity: 0,
      fog: false, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    });
    this.mondGlow = new THREE.Sprite(this.mondGlowMat);
    this.mondGlow.scale.set(120, 120, 1);
    this.mondGlow.frustumCulled = false;
    this.mondGlow.visible = false;
    this.mondGlow.renderOrder = -19;
    scene.add(this.mondGlow);
  }

  /** Dungeon an/aus: aus = keine Wetter-Objekte, main.ts setzt Dunkelheit. */
  setAktiv(aktiv: boolean): void {
    this.aktiv = aktiv;
    if (!aktiv) {
      this.regen.visible = false;
      this.sterne.visible = false;
      this.mond.visible = false;
      this.mondGlow.visible = false;
      this.kuppel.visible = false;
      this.sonnenScheibe.visible = false;
      this.sonnenGlow.visible = false;
      this.wolkenMesh.visible = false;
    }
  }

  setTime(stunde: number): void {
    this.stunde = ((stunde % 24) + 24) % 24;
  }

  setPreset(preset: ZeitPreset): void {
    if (preset === 'auto') {
      this.automatik = true;
      return;
    }
    this.automatik = false;
    this.setTime(PRESET_STUNDEN[preset]);
  }

  /** Taste N: Zeit vorspulen, Automatik bleibt wie sie ist. */
  vorspulen(stunden: number): void {
    this.setTime(this.stunde + stunden);
  }

  setWeather(wetter: WetterArt): void {
    this.wetter = wetter;
    this.wetterAutoTimerNeu();
  }

  /** Tageslänge (Echtzeit-Minuten je vollem Tag), live wirksam. */
  setTageslaenge(minuten: number): void {
    this.tageslaengeMinuten = Math.min(120, Math.max(2,
      Number.isFinite(minuten) ? minuten : 20));
  }

  /** Nebel-Dichte: 0,4 = klarer/weiter, 1 = Standard, 1,8 = dichter. */
  setNebelDichte(faktor: number): void {
    this.nebelDichte = Math.min(2.5, Math.max(0.25,
      Number.isFinite(faktor) ? faktor : 1));
  }

  /**
   * Auto-Wetterwechsel alle ~X Minuten (0 = aus). Läuft nur bei
   * Tageszeit-Automatik – Benchmark/manuelle Zeit bleibt ungestört.
   */
  setWetterAuto(minuten: number): void {
    this.wetterAutoMinuten = Math.min(60, Math.max(0,
      Number.isFinite(minuten) ? minuten : 0));
    this.wetterAutoTimerNeu();
  }

  private wetterAutoTimerNeu(): void {
    this.wetterAutoTimer = this.wetterAutoMinuten > 0
      ? this.wetterAutoMinuten * 60 * (0.7 + Math.random() * 0.6)
      : 0;
  }

  /** Sonnenglut am Himmel (Shader-Pakete Fantasy/Kino). */
  setHimmelGlow(faktor: number): void {
    this.himmelGlow = Math.min(2.5, Math.max(0,
      Number.isFinite(faktor) ? faktor : 1));
  }

  get tag(): boolean {
    return this.stunde >= 6.2 && this.stunde <= 19.6;
  }

  uhrzeit(): string {
    const h = Math.floor(this.stunde);
    const m = Math.floor((this.stunde - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  zustand(): WetterZustand {
    return {
      stunde: this.stunde,
      uhrzeit: this.uhrzeit(),
      automatik: this.automatik,
      wetter: this.wetter,
      aktiv: this.aktiv,
      tag: this.tag,
    };
  }

  private phase(): { a: TagesPhase; b: TagesPhase; t: number } {
    const h = this.stunde;
    for (let i = 0; i < PHASEN.length - 1; i++) {
      const a = PHASEN[i], b = PHASEN[i + 1];
      if (h >= a.stunde && h <= b.stunde) {
        return { a, b, t: (h - a.stunde) / Math.max(0.0001, b.stunde - a.stunde) };
      }
    }
    return { a: PHASEN[0], b: PHASEN[1], t: 0 };
  }

  private misch(a: number, b: number, t: number, ziel: THREE.Color): THREE.Color {
    this.cA.setHex(a);
    this.cB.setHex(b);
    return ziel.copy(this.cA).lerp(this.cB, t);
  }

  /**
   * Pro Frame aufrufen. Setzt Sonne/Himmel/Nebel und bewegt Kuppel,
   * Sonne, Wolken, Regen, Sterne und Mond mit dem Spieler. Im Dungeon
   * (!aktiv) wird nur die Sonne am Spieler gehalten (Schattenkamera),
   * sonst nichts angefasst.
   */
  update(dt: number, spieler: THREE.Vector3): void {
    if (!this.aktiv) {
      this.sun.position.set(spieler.x + 55, spieler.y + 80, spieler.z + 30);
      this.sun.target.position.copy(spieler);
      return;
    }
    if (this.automatik) {
      this.setTime(this.stunde + dt * (24 / (this.tageslaengeMinuten * 60)));
      if (this.wetterAutoMinuten > 0) {
        this.wetterAutoTimer -= dt;
        if (this.wetterAutoTimer <= 0) {
          const arten: WetterArt[] = ['klar', 'klar', 'klar', 'bewoelkt', 'bewoelkt', 'regen', 'nebel'];
          let neu = arten[Math.floor(Math.random() * arten.length)];
          if (neu === this.wetter) neu = neu === 'klar' ? 'bewoelkt' : 'klar';
          this.wetter = neu;
          this.wetterAutoTimerNeu();
          this.onWetterWechsel?.(neu);
        }
      }
    }

    const { a, b, t } = this.phase();
    const lerp = THREE.MathUtils.lerp;
    const clamp = THREE.MathUtils.clamp;

    // Wetter-Einfluss: Grauanteil, Sonnen-Dämpfung, Nebelweite.
    // Klar: Nebel setzt früher ein (110 m, Luftperspektive/Tiefe),
    // endet aber weiter (560 m) – Fernsicht bleibt, Horizont schmilzt.
    let grau = 0, sonnenFaktor = 1, nebelNah = 95, nebelFern = 600; // v1.10.0 Luftperspektive
    if (this.wetter === 'bewoelkt') { grau = 0.62; sonnenFaktor = 0.4; nebelNah = 95; nebelFern = 430; }
    else if (this.wetter === 'regen') { grau = 0.74; sonnenFaktor = 0.26; nebelNah = 70; nebelFern = 330; }
    else if (this.wetter === 'nebel') { grau = 0.55; sonnenFaktor = 0.3; nebelNah = 14; nebelFern = 92; }

    // Himmel + Nebel (vorhandene Objekte mutieren, nichts neu anlegen)
    if (!(this.scene.background instanceof THREE.Color)) {
      this.scene.background = new THREE.Color(0x7d9cb8);
    }
    const himmel = this.scene.background as THREE.Color;
    this.misch(a.himmel, b.himmel, t, himmel).lerp(this.cGrau, grau * (this.tag ? 1 : 0.35));
    if (!(this.scene.fog instanceof THREE.Fog)) {
      this.scene.fog = new THREE.Fog(0xa8b6ba, nebelNah, nebelFern);
    }
    const fog = this.scene.fog as THREE.Fog;
    this.misch(a.nebel, b.nebel, t, fog.color).lerp(this.cGrau, grau * (this.tag ? 1 : 0.35));
    // Nebel-Dichte aus den Einstellungen: dichter = Nebel beginnt/früher endet.
    fog.near = nebelNah / this.nebelDichte;
    fog.far = nebelFern / this.nebelDichte;

    // Sonne/Mond-Licht: Winkel aus der Tageszeit (6h Ost, 12h oben, 18h West).
    const winkel = ((this.stunde - 6) / 12) * Math.PI;
    const hoehe = Math.sin(winkel); // -1..1, nachts negativ
    const nacht = clamp(-hoehe * 2.2, 0, 1);
    const sonnenDir = this.vSonnenDir.set(Math.cos(winkel) * 0.85, Math.max(hoehe, -0.9), 0.38).normalize();
    // Nachts kommt das (schwache, blaue) Licht vom Mond, gegenüber der Sonne.
    const lichtDir = nacht > 0.5
      ? this.vLichtDir.set(-sonnenDir.x, Math.max(0.35, -hoehe), -0.3).normalize()
      : this.vLichtDir.copy(sonnenDir);
    this.sun.position.copy(spieler).addScaledVector(lichtDir, 110);
    this.sun.target.position.copy(spieler);
    this.misch(a.sonne, b.sonne, t, this.sun.color);
    this.sun.intensity = lerp(a.sonnenStaerke, b.sonnenStaerke, t) * sonnenFaktor;
    this.misch(a.hemiHimmel, b.hemiHimmel, t, this.hemi.color);
    this.misch(a.hemiBoden, b.hemiBoden, t, this.hemi.groundColor);
    this.hemi.intensity = lerp(a.hemiStaerke, b.hemiStaerke, t) * (1 - grau * 0.3);

    // --- Himmelskuppel füttern (1 Draw Call) ---
    const u = this.kuppelUniforms;
    const tagFaktor = clamp(hoehe * 1.25 + 0.58, 0, 1); // Dämmerung zählt mit
    u.horizont.value.copy(fog.color); // exakt Nebelfarbe = nahtlos
    u.mitte.value.copy(himmel);
    // Zenit: dunkler + satter als der Horizont, bei Dämmerung ins
    // Blau-Violett statt dunkles Orange, nachts fast schwarzblau.
    u.oben.value.copy(himmel).multiplyScalar(0.52)
      .lerp(this.cTiefblau, 0.55 * tagFaktor)
      .lerp(this.cNachtblau, nacht * 0.75)
      .lerp(this.cGrau, grau * 0.65);
    u.boden.value.copy(fog.color).multiplyScalar(0.72);
    u.sonnenRichtung.value.copy(sonnenDir);
    u.sonnenFarbe.value.copy(this.sun.color);
    // Glut: bei tief stehender Sonne am stärksten, Wolken/Nebel schlucken sie.
    const sonnenSicht = this.wetter === 'klar' ? 1 : this.wetter === 'bewoelkt' ? 0.35
      : this.wetter === 'regen' ? 0.12 : 0.04;
    u.sonnenGlow.value = clamp(hoehe * 2.4 + 0.55, 0, 1) * sonnenSicht
      * (1.25 - clamp(hoehe, 0, 1) * 0.55) * this.himmelGlow;
    // Hochwolken-Schleier: tags sichtbar, bei Regen/Nebel/Nacht fast weg.
    u.wolkenZeit.value += dt;
    u.wolkenStaerke.value = 0.2 * tagFaktor * (1 - nacht * 0.85)
      * (this.wetter === 'klar' ? 1 : this.wetter === 'bewoelkt' ? 0.55 : 0.15);
    this.kuppel.visible = true;
    this.kuppel.position.copy(spieler);

    // --- Sonnenscheibe + Glow (2 Draw Calls, nur wenn über Horizont) ---
    const sonnenAlpha = clamp(hoehe * 6 + 0.35, 0, 1) * sonnenSicht;
    this.sonnenScheibe.visible = sonnenAlpha > 0.02;
    this.sonnenGlow.visible = sonnenAlpha > 0.02;
    if (this.sonnenScheibe.visible) {
      this.sonnenScheibe.position.copy(spieler).addScaledVector(sonnenDir, SONNE_ABSTAND);
      this.sonnenScheibe.lookAt(spieler.x, spieler.y + 2, spieler.z);
      // Scheibe fast weiß, Glow trägt die warme Sonnenfarbe.
      this.sonnenScheibeMat.color.copy(this.sun.color).lerp(this.cTmp.setHex(0xffffff), 0.72);
      this.sonnenScheibeMat.opacity = sonnenAlpha;
      this.sonnenGlow.position.copy(this.sonnenScheibe.position);
      this.sonnenGlowMat.color.copy(this.sun.color);
      // Tiefe Sonne = größerer, weicherer Hof (insgesamt kleiner als
      // früher, keine Spielzeug-Sonne mehr).
      const hof = lerp(400, 270, clamp(hoehe, 0, 1));
      this.sonnenGlow.scale.set(hof, hof, 1);
      this.sonnenGlowMat.opacity = sonnenAlpha * lerp(0.72, 0.42, clamp(hoehe, 0, 1));
    }

    // --- Wolken (1 Draw Call): driften, färben sich mit Tageszeit ---
    this.wolkenZeit += dt;
    const wolkenAnzahl = this.wetter === 'klar' ? 48 : this.wetter === 'nebel' ? 30 : WOLKEN;
    const wolkenAlphaBasis = this.wetter === 'klar' ? 0.42 : this.wetter === 'bewoelkt' ? 0.82
      : this.wetter === 'regen' ? 0.92 : 0.34;
    // Nachts fast aus (dunkle Silhouetten), Sterne bleiben sichtbar.
    const wolkenAlpha = wolkenAlphaBasis * (1 - nacht * 0.82);
    this.wolkenMesh.visible = wolkenAlpha > 0.02;
    if (this.wolkenMesh.visible) {
      this.wolkenMesh.count = wolkenAnzahl;
      // Farbe: tags weiß, Dämmerung warm (Sonnenfarbe), Regen grau,
      // Nacht dunkles Blaugrau.
      this.cTmp.setHex(0xdfe3e0)
        .lerp(this.sun.color, clamp(1 - Math.abs(hoehe) * 1.6, 0, 1) * 0.55)
        .lerp(this.cGrau, grau * 0.9)
        .multiplyScalar(1 - grau * 0.55)
        .lerp(this.cWolkenNacht, nacht * 0.92);
      this.wolkenMat.color.copy(this.cTmp);
      this.wolkenMat.opacity = wolkenAlpha;
      const halb = WOLKEN_FELD / 2;
      for (let i = 0; i < wolkenAnzahl; i++) {
        const w = this.wolken[i];
        // Drift mit Wind (+x, leicht +z), relativ zum Spieler gewickelt,
        // damit Wolken nie ausgehen und nie springen.
        let dx = w.x + this.wolkenZeit * w.tempo - spieler.x;
        let dz = w.z + this.wolkenZeit * w.tempo * 0.22 - spieler.z;
        dx = ((dx + halb) % WOLKEN_FELD + WOLKEN_FELD) % WOLKEN_FELD - halb;
        dz = ((dz + halb) % WOLKEN_FELD + WOLKEN_FELD) % WOLKEN_FELD - halb;
        this.vPos.set(spieler.x + dx, spieler.y + w.hoehe, spieler.z + dz);
        // Billboard zum Spieler (≈ Kamera): Wolke steht immer aufrecht,
        // Frontseite (+z) zeigt zum Spieler -> FrontSide reicht.
        this.mBlick.lookAt(spieler, this.vPos, this.vOben);
        this.qTmp.setFromRotationMatrix(this.mBlick);
        this.vSkala.set(w.breite, w.tiefe, 1);
        this.mTmp.compose(this.vPos, this.qTmp, this.vSkala);
        this.wolkenMesh.setMatrixAt(i, this.mTmp);
      }
      this.wolkenMesh.instanceMatrix.needsUpdate = true;
    }

    // Sterne + Mond: nur nachts und nur bei klarem Himmel richtig sichtbar.
    const klarFaktor = this.wetter === 'klar' ? 1 : this.wetter === 'bewoelkt' ? 0.25 : 0;
    const sternAlpha = nacht * klarFaktor;
    this.sterne.visible = sternAlpha > 0.03;
    this.sterneMat.opacity = sternAlpha * 0.95;
    this.sterne.position.set(spieler.x, spieler.y, spieler.z);

    const mondAlpha = nacht * (this.wetter === 'klar' ? 1 : this.wetter === 'bewoelkt' ? 0.4 : 0.08);
    this.mond.visible = mondAlpha > 0.03;
    this.mondGlow.visible = this.mond.visible;
    this.mondMat.opacity = mondAlpha;
    this.mondGlowMat.opacity = mondAlpha * 0.5;
    this.mond.position.copy(spieler).addScaledVector(lichtDir, 410);
    this.mond.lookAt(spieler.x, spieler.y + 2, spieler.z);
    this.mondGlow.position.copy(this.mond.position);

    // Regen um den Spieler (Striche fallen, springen oben wieder rein)
    const regnet = this.wetter === 'regen';
    this.regen.visible = regnet;
    if (regnet) {
      const pos = this.regenPos;
      const fall = 27 * dt;
      const drift = 3.2 * dt; // Wind treibt den Regen schräg (+x)
      const halb = REGEN_BREITE / 2;
      for (let i = 0; i < REGEN_TROPFEN; i++) {
        const b = i * 12;
        let y = pos[b + 1] - fall;
        if (y < 0) y += REGEN_HOEHE;
        let x = pos[b] + drift;
        if (x > halb) x -= REGEN_BREITE;
        pos[b] = x; pos[b + 1] = y;
        pos[b + 3] = x + 0.14; pos[b + 4] = y + 0.85;
        pos[b + 6] = x + 0.035; pos[b + 7] = y;
        pos[b + 9] = x + 0.175; pos[b + 10] = y + 0.85;
      }
      (this.regen.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      this.regen.position.set(spieler.x, spieler.y, spieler.z);
    }
  }
}
