// Auralis Neu – Umgebungs-Effekte (v1.1.0, nur Spiel). Partikel-Zahlen
// deutlich erhöht (Pollen 1800, Blätter 750, Rauch 55/Quelle,
// Glühwürmchen 420, Funken-Pool 700) – weiterhin je System 1 Draw Call.
//
// Fünf Partikel-Systeme, jedes EIN Points-Objekt = 1 Draw Call, und nur
// sichtbar, wenn es gerade etwas beiträgt:
//   1. Pollen/Staub   – tagsüber bei klarem/bewölktem Himmel um den Spieler
//   2. Fallende Blätter – tagsüber, taumelnd um den Spieler (Wald-Gefühl)
//   3. Rauch-Säulen   – an Quellen aus setRauchQuellen(), steigt + verweht
//   4. Glühwürmchen   – nachts, blinkend um den Spieler
//   5. Teleporter-Glitzer – aufsteigende Spiralen an setTeleporter()-Punkten
// Gesamt also höchstens 5 Draw Calls, typisch 2–3. Keine Textur-Dateien
// (Canvas-Sprites), keine Auto-Qualität, keine Allokationen pro Frame.
//
// Einbindung (main.ts):
//   const effekte = new EffektSystem(scene);
//   effekte.setRauchQuellen([...]);   // z. B. Schornsteine/Lagerfeuer
//   effekte.setTeleporter([...]);     // Portal-/Teleporter-Positionen
//   pro Frame: effekte.update(dt, player.pos, !wetter.tag, wetter.wetter);
//   im Dungeon: effekte.setAktiv(false) (wie wetter.setAktiv).

import * as THREE from 'three';
import type { WetterArt } from './wetter';
import type { MusikRegion } from './sound';

const POLLEN = 1800;
const BLAETTER = 750;
const RAUCH_QUELLEN_MAX = 26; // mehr Lagerfeuer/Schmieden/Häuser
const RAUCH_PRO_QUELLE = 55;
const GLUEHWUERMCHEN = 420;
const TELEPORTER_MAX = 8;
const TELEPORTER_PRO_PUNKT = 110;
const FUNKEN = 700; // Treffer-/Heil-Funken, nur kurz sichtbar (1 Draw Call)

// ---------------------------------------------------------------------------
// Canvas-Sprites (keine Dateien)
// ---------------------------------------------------------------------------

function canvasTextur(breite: number, hoehe: number, malen: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  if (typeof document === 'undefined') {
    return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  }
  const c = document.createElement('canvas');
  c.width = breite; c.height = hoehe;
  malen(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Weicher runder Punkt (Pollen, Glühwürmchen, Glitzer). */
function punktTextur(): THREE.Texture {
  return canvasTextur(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}

/** Rauch-Ballen: mehrere weiche Klumpen, unregelmäßiger Rand. */
function rauchTextur(): THREE.Texture {
  return canvasTextur(128, 128, (g) => {
    let s = 987654321;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * 30;
      const x = 64 + Math.cos(a) * d;
      const y = 64 + Math.sin(a) * d;
      const r = 14 + rnd() * 26;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.16)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
}

/** Blatt: spitzes Oval mit Mittelrippe. */
function blattTextur(): THREE.Texture {
  return canvasTextur(64, 64, (g) => {
    g.translate(32, 32);
    g.rotate(0.6);
    const grad = g.createLinearGradient(0, -26, 0, 26);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(210,210,210,1)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, -27);
    g.quadraticCurveTo(17, -8, 12, 12);
    g.quadraticCurveTo(7, 24, 0, 27);
    g.quadraticCurveTo(-7, 24, -12, 12);
    g.quadraticCurveTo(-17, -8, 0, -27);
    g.fill();
    g.strokeStyle = 'rgba(90,90,90,0.55)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -25); g.lineTo(0, 26); g.stroke();
  });
}

// ---------------------------------------------------------------------------
// Gemeinsames Points-Material: Farbe/Größe/Alpha pro Partikel.
// (PointsMaterial kann kein Alpha pro Partikel – deshalb eigener Shader,
// immer noch 1 Draw Call pro System.)
// ---------------------------------------------------------------------------

interface PartikelSystem {
  punkte: THREE.Points;
  pos: Float32Array;
  farbe: Float32Array;
  groesse: Float32Array;
  alpha: Float32Array;
  geo: THREE.BufferGeometry;
  uniforms: {
    uAlpha: { value: number };
    uToenung: { value: THREE.Color };
    uNebelFarbe: { value: THREE.Color };
    uNebelNah: { value: number };
    uNebelFern: { value: number };
  };
  /** Sichtbarkeit wird weich ein-/ausgeblendet statt zu springen. */
  zielAlpha: number;
  istAlpha: number;
}

function partikelSystem(
  anzahl: number,
  textur: THREE.Texture,
  blending: THREE.Blending,
  renderOrder: number,
  maxGroessePx: number,
): PartikelSystem {
  const pos = new Float32Array(anzahl * 3);
  const farbe = new Float32Array(anzahl * 3);
  const groesse = new Float32Array(anzahl);
  const alpha = new Float32Array(anzahl);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aFarbe', new THREE.BufferAttribute(farbe, 3));
  geo.setAttribute('aGroesse', new THREE.BufferAttribute(groesse, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const uniforms = {
    uMap: { value: textur },
    uAlpha: { value: 0 },
    uToenung: { value: new THREE.Color(1, 1, 1) },
    // Punktgröße: Weltgröße -> Pixel. 760 ≈ Viewport-Höhe/(2·tan(FOV/2))
    // bei FOV 58 und ~840 px Höhe; exakt muss es nicht sein, nur stabil.
    uSkala: { value: 760 },
    uMaxGroesse: { value: maxGroessePx },
    uAdditiv: { value: blending === THREE.AdditiveBlending ? 1 : 0 },
    uNebelFarbe: { value: new THREE.Color(0x9dbfd9) },
    uNebelNah: { value: 215 },
    uNebelFern: { value: 625 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending,
    vertexShader: /* glsl */ `
      attribute vec3 aFarbe;
      attribute float aGroesse;
      attribute float aAlpha;
      uniform float uSkala;
      uniform float uMaxGroesse;
      varying vec3 vFarbe;
      varying float vAlpha;
      varying float vTiefe;
      void main() {
        vFarbe = aFarbe;
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vTiefe = -mv.z;
        gl_PointSize = clamp(aGroesse * uSkala / max(0.1, -mv.z), 1.0, uMaxGroesse);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAlpha;
      uniform vec3 uToenung;
      uniform float uAdditiv;
      uniform vec3 uNebelFarbe;
      uniform float uNebelNah;
      uniform float uNebelFern;
      varying vec3 vFarbe;
      varying float vAlpha;
      varying float vTiefe;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        // Nebel wie in der Szene: normal geblendet zur Nebelfarbe,
        // additiv einfach ausblenden (sonst leuchtet es durch den Nebel).
        float nebel = smoothstep(uNebelNah, uNebelFern, vTiefe);
        float a = tex.a * vAlpha * uAlpha * (1.0 - nebel * uAdditiv);
        if (a < 0.003) discard;
        vec3 farbe = mix(vFarbe * uToenung * tex.rgb, uNebelFarbe, nebel * (1.0 - uAdditiv));
        gl_FragColor = vec4(farbe, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const punkte = new THREE.Points(geo, mat);
  punkte.frustumCulled = false;
  punkte.visible = false;
  punkte.renderOrder = renderOrder;
  return { punkte, pos, farbe, groesse, alpha, geo, uniforms, zielAlpha: 0, istAlpha: 0 };
}

function systemAktualisieren(sys: PartikelSystem, dt: number, alphaFaktor = 1): void {
  // Weich ein-/ausblenden (~0,7 s), dann erst Draw Call sparen.
  const schritt = dt * 1.6;
  sys.istAlpha += THREE.MathUtils.clamp(sys.zielAlpha - sys.istAlpha, -schritt, schritt);
  sys.uniforms.uAlpha.value = sys.istAlpha * alphaFaktor;
  sys.punkte.visible = sys.istAlpha > 0.01;
  if (sys.punkte.visible) {
    (sys.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (sys.geo.getAttribute('aGroesse') as THREE.BufferAttribute).needsUpdate = true;
    (sys.geo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** Abstand relativ zum Spieler in eine Box der Kantenlänge `feld` wickeln. */
function wickeln(wert: number, mitte: number, feld: number): number {
  const halb = feld / 2;
  return mitte + (((wert - mitte + halb) % feld) + feld) % feld - halb;
}

// ---------------------------------------------------------------------------
// EffektSystem
// ---------------------------------------------------------------------------

export class EffektSystem {
  private scene: THREE.Scene;
  private aktiv = true;
  private zeit = 0;
  /** Partikel-Dichte aus den Einstellungen (0 = aus, 1 = Standard). */
  private dichte = 1;
  /** Region für Partikel-Mischung (setRegion, Standard Stadt). */
  private region: MusikRegion = 'stadt';

  private pollen: PartikelSystem;
  private pollenPhase: Float32Array;
  private blaetter: PartikelSystem;
  private blattPhase: Float32Array;
  private blattFall: Float32Array;
  private rauch: PartikelSystem;
  private rauchQuellen: THREE.Vector3[] = [];
  private rauchPhase: Float32Array; // Lebenszyklus-Offset je Partikel
  private glueh: PartikelSystem;
  private gluehPhase: Float32Array;
  private teleporter: PartikelSystem;
  private teleporterPunkte: THREE.Vector3[] = [];
  private teleporterPhase: Float32Array;
  private funken: PartikelSystem;
  private funkenVel: Float32Array;
  private funkenLeben: Float32Array; // Restlebenszeit je Partikel
  private funkenNaechster = 0;

  private cTmp = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const punkt = punktTextur();

    // --- Pollen/Staub: 1800, warmes Sonnenlicht-Gelb, additiv ---
    this.pollen = partikelSystem(POLLEN, punkt, THREE.AdditiveBlending, 6, 9);
    this.pollenPhase = new Float32Array(POLLEN);
    for (let i = 0; i < POLLEN; i++) {
      this.pollen.pos[i * 3] = (Math.random() - 0.5) * 84;
      this.pollen.pos[i * 3 + 1] = Math.random() * 9;
      this.pollen.pos[i * 3 + 2] = (Math.random() - 0.5) * 84;
      this.cTmp.setHSL(0.11 + Math.random() * 0.04, 0.75, 0.72 + Math.random() * 0.2);
      this.pollen.farbe.set([this.cTmp.r, this.cTmp.g, this.cTmp.b], i * 3);
      this.pollen.groesse[i] = 0.03 + Math.random() * 0.05;
      this.pollen.alpha[i] = 0.35 + Math.random() * 0.55;
      this.pollenPhase[i] = Math.random() * Math.PI * 2;
    }
    scene.add(this.pollen.punkte);

    // --- Blätter: 750, Grün/Gelb/Orange, normal geblendet ---
    this.blaetter = partikelSystem(BLAETTER, blattTextur(), THREE.NormalBlending, 5, 26);
    this.blattPhase = new Float32Array(BLAETTER);
    this.blattFall = new Float32Array(BLAETTER);
    for (let i = 0; i < BLAETTER; i++) {
      this.blaetter.pos[i * 3] = (Math.random() - 0.5) * 96;
      this.blaetter.pos[i * 3 + 1] = Math.random() * 14;
      this.blaetter.pos[i * 3 + 2] = (Math.random() - 0.5) * 96;
      // Herbst-Mix: 55 % Grün, 30 % Gelb, 15 % Orange.
      const r = Math.random();
      const ton = r < 0.55 ? 0.26 + Math.random() * 0.06
        : r < 0.85 ? 0.13 + Math.random() * 0.03
        : 0.06 + Math.random() * 0.025;
      this.cTmp.setHSL(ton, 0.62, 0.3 + Math.random() * 0.16);
      this.blaetter.farbe.set([this.cTmp.r, this.cTmp.g, this.cTmp.b], i * 3);
      this.blaetter.groesse[i] = 0.14 + Math.random() * 0.12;
      this.blaetter.alpha[i] = 0.95;
      this.blattPhase[i] = Math.random() * Math.PI * 2;
      this.blattFall[i] = 0.45 + Math.random() * 0.65;
    }
    scene.add(this.blaetter.punkte);

    // --- Rauch: bis 26 Quellen × 55 Partikel, EIN System ---
    const rauchGesamt = RAUCH_QUELLEN_MAX * RAUCH_PRO_QUELLE;
    this.rauch = partikelSystem(rauchGesamt, rauchTextur(), THREE.NormalBlending, 4, 240);
    this.rauchPhase = new Float32Array(rauchGesamt);
    for (let i = 0; i < rauchGesamt; i++) {
      const grau = 0.30 + Math.random() * 0.18;
      this.rauch.farbe.set([grau, grau * 0.99, grau * 0.97], i * 3);
      this.rauchPhase[i] = Math.random();
    }
    this.rauch.geo.setDrawRange(0, 0);
    scene.add(this.rauch.punkte);

    // --- Glühwürmchen: 420, gelbgrün, additiv, blinkend ---
    this.glueh = partikelSystem(GLUEHWUERMCHEN, punkt, THREE.AdditiveBlending, 7, 14);
    this.gluehPhase = new Float32Array(GLUEHWUERMCHEN);
    for (let i = 0; i < GLUEHWUERMCHEN; i++) {
      this.glueh.pos[i * 3] = (Math.random() - 0.5) * 84;
      this.glueh.pos[i * 3 + 1] = 0.4 + Math.random() * 3.2;
      this.glueh.pos[i * 3 + 2] = (Math.random() - 0.5) * 84;
      this.cTmp.setHSL(0.19 + Math.random() * 0.05, 0.95, 0.62);
      this.glueh.farbe.set([this.cTmp.r, this.cTmp.g, this.cTmp.b], i * 3);
      this.glueh.groesse[i] = 0.07 + Math.random() * 0.07;
      this.gluehPhase[i] = Math.random() * Math.PI * 2;
    }
    scene.add(this.glueh.punkte);

    // --- Teleporter-Glitzer: bis 8 Punkte × 110, Cyan/Violett, additiv ---
    const teleGesamt = TELEPORTER_MAX * TELEPORTER_PRO_PUNKT;
    this.teleporter = partikelSystem(teleGesamt, punkt, THREE.AdditiveBlending, 7, 16);
    this.teleporterPhase = new Float32Array(teleGesamt);
    for (let i = 0; i < teleGesamt; i++) {
      this.cTmp.setHSL(0.52 + Math.random() * 0.24, 0.9, 0.68); // Cyan -> Violett
      this.teleporter.farbe.set([this.cTmp.r, this.cTmp.g, this.cTmp.b], i * 3);
      this.teleporter.groesse[i] = 0.055 + Math.random() * 0.07;
      this.teleporterPhase[i] = Math.random();
    }
    this.teleporter.geo.setDrawRange(0, 0);
    scene.add(this.teleporter.punkte);

    // --- Treffer-Funken: Pool, wird per trefferFunken()/heilGlitzer()
    // gefüllt und ist sonst unsichtbar (0 Draw Calls im Leerlauf). ---
    this.funken = partikelSystem(FUNKEN, punkt, THREE.AdditiveBlending, 8, 18);
    this.funkenVel = new Float32Array(FUNKEN * 3);
    this.funkenLeben = new Float32Array(FUNKEN);
    for (let i = 0; i < FUNKEN; i++) {
      this.funken.pos[i * 3 + 1] = -100; // unter der Welt parken
      this.funken.groesse[i] = 0.055 + Math.random() * 0.075;
      this.funken.alpha[i] = 0;
    }
    scene.add(this.funken.punkte);
  }

  /**
   * Region für die Partikel-Mischung setzen (main.ts: gleiche Region
   * wie beim Sound, z. B. aus regionAusGebiet()). Wald = mehr Blätter/
   * Pollen, Hafen = kaum Blätter, dafür Gischt-Pollen, Stadt = dezent,
   * Nacht/Keller = Blätter aus. Ohne Aufruf gilt 'stadt'.
   */
  setRegion(region: MusikRegion): void {
    this.region = region;
  }

  /**
   * Partikel-Dichte live setzen (Einstellungen, 0..1,5; 1 = Standard).
   * Wirkt über DrawRange je System – kein Neuaufbau, sofort sichtbar.
   * Rauch/Teleporter behalten ihre Quellen-Zahl als Basis.
   */
  setDichte(dichte: number): void {
    this.dichte = Math.min(1.5, Math.max(0, Number.isFinite(dichte) ? dichte : 1));
    const anteil = Math.min(1, this.dichte);
    this.pollen.geo.setDrawRange(0, Math.floor(POLLEN * anteil));
    this.blaetter.geo.setDrawRange(0, Math.floor(BLAETTER * anteil));
    this.glueh.geo.setDrawRange(0, Math.floor(GLUEHWUERMCHEN * anteil));
    this.rauch.geo.setDrawRange(0,
      Math.floor(this.rauchQuellen.length * RAUCH_PRO_QUELLE * anteil));
    this.teleporter.geo.setDrawRange(0,
      Math.floor(this.teleporterPunkte.length * TELEPORTER_PRO_PUNKT * anteil));
    if (this.dichte <= 0) {
      for (const sys of [this.pollen, this.blaetter, this.rauch, this.glueh, this.teleporter]) {
        sys.zielAlpha = 0;
      }
    }
  }

  get partikelDichte(): number { return this.dichte; }

  /**
   * Funken-Ausbruch an einer Position (Kampf-Treffer, Blocken).
   * farbe als Hex (Standard warmes Orange), anzahl 10–30 sinnvoll.
   */
  trefferFunken(pos: THREE.Vector3, farbe = 0xffb84d, anzahl = 30): void {
    this.funkenAusbruch(pos, farbe, anzahl, 3.2, 0.55);
  }

  /** Aufsteigendes Glitzer (Heilung, Level-Up, Quest-Abgabe). */
  heilGlitzer(pos: THREE.Vector3, farbe = 0x8fe8a8, anzahl = 44): void {
    this.funkenAusbruch(pos, farbe, anzahl, 0.7, 1.15);
  }

  /** Teleport-/Zauber-Säule: dichter, höherer Glitzer-Ausbruch. */
  teleportGlitzer(pos: THREE.Vector3, farbe = 0x9a7bff): void {
    this.funkenAusbruch(pos, farbe, 90, 1.15, 1.35);
    this.funkenAusbruch(pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xd8c8ff, 55, 0.75, 1.2);
  }

  /** Wasserspritzer beim Eintauchen/Schwimmen. */
  spritzer(pos: THREE.Vector3, anzahl = 34): void {
    this.funkenAusbruch(pos, 0x9ad8ff, anzahl, 1.7, 0.65);
  }

  private funkenAusbruch(pos: THREE.Vector3, farbe: number, anzahl: number,
    tempo: number, lebensdauer: number): void {
    if (this.dichte <= 0) return;
    this.cTmp.setHex(farbe);
    const gesamt = Math.max(1, Math.round(anzahl * this.dichte));
    for (let n = 0; n < gesamt; n++) {
      const i = this.funkenNaechster;
      this.funkenNaechster = (this.funkenNaechster + 1) % FUNKEN;
      const a = Math.random() * Math.PI * 2;
      const hoch = Math.random() * 0.9 + 0.15;
      const kraft = tempo * (0.45 + Math.random() * 0.75);
      this.funken.pos[i * 3] = pos.x;
      this.funken.pos[i * 3 + 1] = pos.y;
      this.funken.pos[i * 3 + 2] = pos.z;
      this.funkenVel[i * 3] = Math.cos(a) * kraft * (1 - hoch * 0.5);
      this.funkenVel[i * 3 + 1] = hoch * kraft + (tempo < 1 ? 1.1 : 0);
      this.funkenVel[i * 3 + 2] = Math.sin(a) * kraft * (1 - hoch * 0.5);
      const hell = 0.75 + Math.random() * 0.45;
      this.funken.farbe.set(
        [this.cTmp.r * hell, this.cTmp.g * hell, this.cTmp.b * hell], i * 3);
      this.funkenLeben[i] = lebensdauer * (0.6 + Math.random() * 0.7);
      this.funken.alpha[i] = 1;
    }
    (this.funken.geo.getAttribute('aFarbe') as THREE.BufferAttribute).needsUpdate = true;
    this.funken.zielAlpha = 1;
    this.funken.istAlpha = 1;
  }

  /** Dungeon an/aus – wie WetterSystem.setAktiv. Aus = 0 Draw Calls. */
  setAktiv(aktiv: boolean): void {
    this.aktiv = aktiv;
    if (!aktiv) {
      for (const sys of [this.pollen, this.blaetter, this.rauch, this.glueh, this.teleporter, this.funken]) {
        sys.zielAlpha = 0;
        sys.istAlpha = 0;
        sys.uniforms.uAlpha.value = 0;
        sys.punkte.visible = false;
      }
    }
  }

  /**
   * Rauch-Quellen setzen (Schornsteine, Lagerfeuer, Schmiede).
   * Positionen werden kopiert; mehr als 26 werden abgeschnitten.
   * Leeres Array = Rauch aus.
   */
  setRauchQuellen(positions: THREE.Vector3[]): void {
    this.rauchQuellen = positions.slice(0, RAUCH_QUELLEN_MAX).map((p) => p.clone());
    this.rauch.geo.setDrawRange(0, Math.floor(
      this.rauchQuellen.length * RAUCH_PRO_QUELLE * Math.min(1, this.dichte)));
  }

  /**
   * Teleporter-/Portal-Positionen für aufsteigendes Glitzer.
   * Positionen werden kopiert; mehr als 8 werden abgeschnitten.
   * Leeres Array = Glitzer aus.
   */
  setTeleporter(positions: THREE.Vector3[]): void {
    this.teleporterPunkte = positions.slice(0, TELEPORTER_MAX).map((p) => p.clone());
    this.teleporter.geo.setDrawRange(0, Math.floor(
      this.teleporterPunkte.length * TELEPORTER_PRO_PUNKT * Math.min(1, this.dichte)));
  }

  /**
   * Pro Frame aufrufen.
   * @param dt Sekunden seit letztem Frame
   * @param spielerPos Spielerposition (Welt)
   * @param istNacht true = Nacht (z. B. !wetter.tag)
   * @param wetter aktuelle WetterArt (wetter.wetter)
   */
  update(dt: number, spielerPos: THREE.Vector3, istNacht: boolean, wetter: WetterArt): void {
    const schritt = Math.min(dt, 0.1); // Tab-Wechsel-Sprünge abfangen
    if (!this.aktiv) {
      // Dungeon: Ambiente aus, aber Kampf-Funken laufen weiter.
      this.funkenUpdate(schritt);
      return;
    }
    this.zeit += schritt;
    const t = this.zeit;
    const px = spielerPos.x, py = spielerPos.y, pz = spielerPos.z;

    // Szenen-Nebel (vom WetterSystem gesetzt) an alle Systeme geben.
    if (this.scene.fog instanceof THREE.Fog) {
      for (const sys of [this.pollen, this.blaetter, this.rauch, this.glueh, this.teleporter]) {
        sys.uniforms.uNebelFarbe.value.copy(this.scene.fog.color);
        sys.uniforms.uNebelNah.value = this.scene.fog.near;
        sys.uniforms.uNebelFern.value = this.scene.fog.far;
      }
    }

    // --- Pollen: nur tagsüber, klar am stärksten, Regen/Nebel aus.
    // Region: Wald am dichtesten, Hafen = salzige Gischt, Stadt dezent.
    const pollenRegion = this.region === 'wald' ? 1
      : this.region === 'hafen' ? 0.9 : this.region === 'stadt' ? 0.7 : 0;
    const dichteAn = this.dichte > 0 ? 1 : 0;
    // Über 100 % ist der Partikel-Pool voll – dann etwas kräftiger zeigen.
    const alphaBoost = this.dichte > 1 ? 1.25 : 1;
    this.pollen.zielAlpha = (istNacht ? 0
      : wetter === 'klar' ? 0.85 : wetter === 'bewoelkt' ? 0.35 : 0) * pollenRegion * dichteAn;
    if (this.pollen.zielAlpha > 0 || this.pollen.istAlpha > 0.01) {
      const pos = this.pollen.pos;
      for (let i = 0; i < POLLEN; i++) {
        const ph = this.pollenPhase[i];
        // Langsames Treiben + Windhauch, in 84-m-Box um den Spieler.
        pos[i * 3] = wickeln(pos[i * 3] + schritt * (0.35 + Math.sin(t * 0.6 + ph) * 0.25), px, 84);
        pos[i * 3 + 1] = py + 0.3 + ((pos[i * 3 + 1] - py + schritt * Math.sin(t * 0.9 + ph * 2) * 0.22) % 9 + 9) % 9;
        pos[i * 3 + 2] = wickeln(pos[i * 3 + 2] + schritt * Math.cos(t * 0.5 + ph) * 0.22, pz, 84);
        // Im Sonnenlicht funkeln: Alpha pulsiert leicht.
        this.pollen.alpha[i] = 0.45 + 0.4 * Math.sin(t * 1.7 + ph * 3);
      }
    }
    systemAktualisieren(this.pollen, schritt, alphaBoost);

    // --- Blätter: tagsüber, bei Regen kaum, Nebel gedämpft.
    // Region: Wald voll, Stadt wenige, Hafen/Nacht/Keller keine.
    const blattRegion = this.region === 'wald' ? 1
      : this.region === 'stadt' ? 0.5 : 0;
    this.blaetter.zielAlpha = (istNacht ? 0
      : wetter === 'regen' ? 0.25 : wetter === 'nebel' ? 0.55 : 0.95) * blattRegion * dichteAn;
    if (this.blaetter.istAlpha > 0.01 || this.blaetter.zielAlpha > 0) {
      const pos = this.blaetter.pos;
      for (let i = 0; i < BLAETTER; i++) {
        const ph = this.blattPhase[i];
        let y = pos[i * 3 + 1] - this.blattFall[i] * schritt;
        if (y < py + 0.15) y = py + 9 + Math.random() * 6; // oben neu rein
        pos[i * 3 + 1] = y;
        // Taumeln: seitliches Pendeln + leichter Wind.
        pos[i * 3] = wickeln(pos[i * 3] + schritt * (0.5 + Math.sin(t * 1.9 + ph) * 0.85), px, 96);
        pos[i * 3 + 2] = wickeln(pos[i * 3 + 2] + schritt * Math.cos(t * 1.6 + ph) * 0.7, pz, 96);
      }
    }
    systemAktualisieren(this.blaetter, schritt, alphaBoost);

    // --- Rauch: steigt, wächst, verweht mit dem Wind (+x) ---
    const rauchNah = this.rauchQuellen.some(
      (q) => (q.x - px) ** 2 + (q.z - pz) ** 2 < 320 * 320,
    );
    this.rauch.zielAlpha = this.rauchQuellen.length > 0 && rauchNah ? dichteAn : 0;
    this.rauch.uniforms.uToenung.value.setScalar(istNacht ? 0.38 : 1);
    if (this.rauch.istAlpha > 0.01 || this.rauch.zielAlpha > 0) {
      const pos = this.rauch.pos;
      let idx = 0;
      for (const q of this.rauchQuellen) {
        for (let k = 0; k < RAUCH_PRO_QUELLE; k++, idx++) {
          // Lebenszyklus 9 s, versetzt gestartet (höhere Säulen).
          const leben = (t / 9 + this.rauchPhase[idx]) % 1;
          const alter = leben * 9;
          const wirbel = this.rauchPhase[idx] * Math.PI * 2;
          pos[idx * 3] = q.x + Math.sin(wirbel + alter * 0.55) * 0.35 * leben
            + alter * alter * 0.07; // Wind biegt die Säule zunehmend
          pos[idx * 3 + 1] = q.y + alter * 1.2;
          pos[idx * 3 + 2] = q.z + Math.cos(wirbel + alter * 0.48) * 0.35 * leben
            + alter * 0.12;
          this.rauch.groesse[idx] = 0.7 + leben * 3.4;
          // Sanft einblenden, oben ausdünnen. Alpha je Partikel niedriger
          // als früher, weil jetzt fast doppelt so viele überlagern.
          this.rauch.alpha[idx] = Math.sin(leben * Math.PI) * 0.125;
        }
      }
    }
    systemAktualisieren(this.rauch, schritt, alphaBoost);

    // --- Glühwürmchen: nur nachts, Regen aus, Nebel gedämpft ---
    this.glueh.zielAlpha = (!istNacht ? 0
      : wetter === 'regen' ? 0 : wetter === 'nebel' ? 0.45 : 1) * dichteAn;
    if (this.glueh.istAlpha > 0.01 || this.glueh.zielAlpha > 0) {
      const pos = this.glueh.pos;
      for (let i = 0; i < GLUEHWUERMCHEN; i++) {
        const ph = this.gluehPhase[i];
        // Eigenes Wander-Feld pro Tier (Sinus-Überlagerung), Box um Spieler.
        pos[i * 3] = wickeln(pos[i * 3] + schritt * Math.sin(t * 0.7 + ph) * 0.65, px, 84);
        pos[i * 3 + 1] = py + 1.6 + Math.sin(t * 0.9 + ph * 2.3) * 1.3;
        pos[i * 3 + 2] = wickeln(pos[i * 3 + 2] + schritt * Math.cos(t * 0.6 + ph * 1.7) * 0.65, pz, 84);
        // Blinken: kurze helle Pulse statt Dauerleuchten.
        const puls = Math.max(0, Math.sin(t * 1.35 + ph * 4));
        this.glueh.alpha[i] = puls * puls * 0.95;
      }
    }
    systemAktualisieren(this.glueh, schritt, alphaBoost);

    // --- Teleporter-Glitzer: aufsteigende Spirale, Tag wie Nacht ---
    const teleNah = this.teleporterPunkte.some(
      (q) => (q.x - px) ** 2 + (q.z - pz) ** 2 < 180 * 180,
    );
    this.teleporter.zielAlpha = this.teleporterPunkte.length > 0 && teleNah ? dichteAn : 0;
    if (this.teleporter.istAlpha > 0.01 || this.teleporter.zielAlpha > 0) {
      const pos = this.teleporter.pos;
      let idx = 0;
      for (const q of this.teleporterPunkte) {
        for (let k = 0; k < TELEPORTER_PRO_PUNKT; k++, idx++) {
          const leben = (t / 2.6 + this.teleporterPhase[idx]) % 1;
          const winkel = this.teleporterPhase[idx] * Math.PI * 2 + leben * Math.PI * 3.2;
          const radius = 0.95 * (1 - leben * 0.55); // Spirale zieht sich zu
          pos[idx * 3] = q.x + Math.cos(winkel) * radius;
          pos[idx * 3 + 1] = q.y + 0.15 + leben * 3.1;
          pos[idx * 3 + 2] = q.z + Math.sin(winkel) * radius;
          this.teleporter.alpha[idx] = Math.sin(leben * Math.PI) * 0.9;
        }
      }
    }
    systemAktualisieren(this.teleporter, schritt, alphaBoost);

    this.funkenUpdate(schritt);
  }

  /** Treffer-Funken: Ballistik + Schwerkraft, dann wieder aus. */
  private funkenUpdate(schritt: number): void {
    let lebendig = false;
    for (let i = 0; i < FUNKEN; i++) {
      if (this.funkenLeben[i] <= 0) continue;
      lebendig = true;
      this.funkenLeben[i] -= schritt;
      this.funkenVel[i * 3 + 1] -= 5.5 * schritt;
      this.funken.pos[i * 3] += this.funkenVel[i * 3] * schritt;
      this.funken.pos[i * 3 + 1] += this.funkenVel[i * 3 + 1] * schritt;
      this.funken.pos[i * 3 + 2] += this.funkenVel[i * 3 + 2] * schritt;
      this.funken.alpha[i] = Math.max(0, Math.min(1, this.funkenLeben[i] * 2.2));
      if (this.funkenLeben[i] <= 0) this.funken.pos[i * 3 + 1] = -100;
    }
    this.funken.zielAlpha = lebendig ? 1 : 0;
    systemAktualisieren(this.funken, schritt);
  }
}
