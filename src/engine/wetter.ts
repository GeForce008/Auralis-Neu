// Auralis Neu – Tag/Nacht + Wetter (Stufe 2, nur Darstellung, nur Spiel).
// Performance-neutral: höchstens 3 zusätzliche Draw Calls (Regen-Punkte,
// Sterne, Mond) und nur, wenn sie sichtbar sind. Kein Extra-Schatten,
// keine Auto-Qualität. Im Dungeon (Keller) ist das System aus: dort bleibt
// es dunkel mit Laternenlicht, wie main.ts es einstellt.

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

// Ein voller Tag dauert 20 Minuten Echtzeit – langsam genug, dass man
// nicht ständig im Dunkeln steht, schnell genug, dass man ihn erlebt.
const STUNDEN_PRO_SEKUNDE = 24 / (20 * 60);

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
  { stunde: 0,    himmel: 0x0b1226, nebel: 0x101a30, sonne: 0x9db8e8, sonnenStaerke: 0.95, hemiStaerke: 0.9, hemiHimmel: 0x5a74a8, hemiBoden: 0x36422e },
  { stunde: 5,    himmel: 0x101a33, nebel: 0x16223c, sonne: 0x9db8e8, sonnenStaerke: 0.9, hemiStaerke: 0.88, hemiHimmel: 0x6078ac, hemiBoden: 0x38442f },
  { stunde: 6.5,  himmel: 0xe8a06a, nebel: 0xd9a37e, sonne: 0xffb066, sonnenStaerke: 1.15, hemiStaerke: 0.62, hemiHimmel: 0xf2c49b, hemiBoden: 0x4a4232 },
  { stunde: 8,    himmel: 0x8fc0e4, nebel: 0xa9c8de, sonne: 0xffe3b8, sonnenStaerke: 2.15, hemiStaerke: 0.9,  hemiHimmel: 0xcfe6ff, hemiBoden: 0x5c6b4a },
  { stunde: 12.5, himmel: 0x87b5d9, nebel: 0x9dbfd9, sonne: 0xfff1d6, sonnenStaerke: 2.4,  hemiStaerke: 0.95, hemiHimmel: 0xcfe6ff, hemiBoden: 0x5c6b4a },
  { stunde: 16.5, himmel: 0x84aed4, nebel: 0x9db4cc, sonne: 0xffedb8, sonnenStaerke: 2.25, hemiStaerke: 0.92, hemiHimmel: 0xc8dcf2, hemiBoden: 0x586644 },
  { stunde: 18.7, himmel: 0xe08a52, nebel: 0xc98d66, sonne: 0xff9a4d, sonnenStaerke: 1.25, hemiStaerke: 0.66, hemiHimmel: 0xefb98a, hemiBoden: 0x4c3e2e },
  { stunde: 19.8, himmel: 0x3d3a63, nebel: 0x44406b, sonne: 0xb08fd0, sonnenStaerke: 0.5,  hemiStaerke: 0.46, hemiHimmel: 0x5a5a8e, hemiBoden: 0x2c2c26 },
  { stunde: 21,   himmel: 0x0d1529, nebel: 0x121e36, sonne: 0x9db8e8, sonnenStaerke: 0.95, hemiStaerke: 0.9, hemiHimmel: 0x5c76aa, hemiBoden: 0x36422e },
  { stunde: 24,   himmel: 0x0b1226, nebel: 0x101a30, sonne: 0x9db8e8, sonnenStaerke: 0.95, hemiStaerke: 0.9, hemiHimmel: 0x5a74a8, hemiBoden: 0x36422e },
];

const REGEN_TROPFEN = 900;
const REGEN_BREITE = 46; // Meter um den Spieler
const REGEN_HOEHE = 30;
const STERNE = 700;

export class WetterSystem {
  private scene: THREE.Scene;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;

  stunde = 10.5; // Standard: heller Vormittag
  automatik = true;
  wetter: WetterArt = 'klar';
  aktiv = true;

  private regen: THREE.Points;
  private regenPos: Float32Array;
  private sterne: THREE.Points;
  private sterneMat: THREE.PointsMaterial;
  private mond: THREE.Mesh;
  private mondMat: THREE.MeshBasicMaterial;

  private cA = new THREE.Color();
  private cB = new THREE.Color();
  private cGrau = new THREE.Color(0x8a949e);

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;

    // Regen: EIN Points-Objekt um den Spieler, Tropfen fallen und
    // springen oben wieder rein. Kein Schatten, kein Post-Processing.
    this.regenPos = new Float32Array(REGEN_TROPFEN * 3);
    for (let i = 0; i < REGEN_TROPFEN; i++) {
      this.regenPos[i * 3] = (Math.random() - 0.5) * REGEN_BREITE;
      this.regenPos[i * 3 + 1] = Math.random() * REGEN_HOEHE;
      this.regenPos[i * 3 + 2] = (Math.random() - 0.5) * REGEN_BREITE;
    }
    const regenGeo = new THREE.BufferGeometry();
    regenGeo.setAttribute('position', new THREE.BufferAttribute(this.regenPos, 3));
    this.regen = new THREE.Points(regenGeo, new THREE.PointsMaterial({
      color: 0xbdd6ee, size: 0.11, transparent: true, opacity: 0.5,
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
    scene.add(this.sterne);

    // Mond: eine einfache helle Scheibe, immer zum Spieler gedreht.
    this.mondMat = new THREE.MeshBasicMaterial({
      color: 0xe9edda, transparent: true, opacity: 0, fog: false, depthWrite: false,
    });
    this.mond = new THREE.Mesh(new THREE.CircleGeometry(17, 24), this.mondMat);
    this.mond.frustumCulled = false;
    this.mond.visible = false;
    scene.add(this.mond);
  }

  /** Dungeon an/aus: aus = keine Wetter-Objekte, main.ts setzt Dunkelheit. */
  setAktiv(aktiv: boolean): void {
    this.aktiv = aktiv;
    if (!aktiv) {
      this.regen.visible = false;
      this.sterne.visible = false;
      this.mond.visible = false;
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
   * Pro Frame aufrufen. Setzt Sonne/Himmel/Nebel und bewegt Regen,
   * Sterne und Mond mit dem Spieler. Im Dungeon (!aktiv) wird nur die
   * Sonne am Spieler gehalten (Schattenkamera), sonst nichts angefasst.
   */
  update(dt: number, spieler: THREE.Vector3): void {
    if (!this.aktiv) {
      this.sun.position.set(spieler.x + 55, spieler.y + 80, spieler.z + 30);
      this.sun.target.position.copy(spieler);
      return;
    }
    if (this.automatik) this.setTime(this.stunde + dt * STUNDEN_PRO_SEKUNDE);

    const { a, b, t } = this.phase();
    const lerp = THREE.MathUtils.lerp;

    // Wetter-Einfluss: Grauanteil, Sonnen-Dämpfung, Nebelweite.
    let grau = 0, sonnenFaktor = 1, nebelNah = 170, nebelFern = 430;
    if (this.wetter === 'bewoelkt') { grau = 0.55; sonnenFaktor = 0.45; nebelNah = 130; nebelFern = 360; }
    else if (this.wetter === 'regen') { grau = 0.68; sonnenFaktor = 0.3; nebelNah = 70; nebelFern = 280; }
    else if (this.wetter === 'nebel') { grau = 0.5; sonnenFaktor = 0.35; nebelNah = 16; nebelFern = 105; }

    // Himmel + Nebel (vorhandene Objekte mutieren, nichts neu anlegen)
    if (!(this.scene.background instanceof THREE.Color)) {
      this.scene.background = new THREE.Color(0x87b5d9);
    }
    const himmel = this.scene.background as THREE.Color;
    this.misch(a.himmel, b.himmel, t, himmel).lerp(this.cGrau, grau * (this.tag ? 1 : 0.35));
    if (!(this.scene.fog instanceof THREE.Fog)) {
      this.scene.fog = new THREE.Fog(0x9dbfd9, nebelNah, nebelFern);
    }
    const fog = this.scene.fog as THREE.Fog;
    this.misch(a.nebel, b.nebel, t, fog.color).lerp(this.cGrau, grau * (this.tag ? 1 : 0.35));
    fog.near = nebelNah;
    fog.far = nebelFern;

    // Sonne/Mond-Licht: Winkel aus der Tageszeit (6h Ost, 12h oben, 18h West).
    const winkel = ((this.stunde - 6) / 12) * Math.PI;
    const hoehe = Math.sin(winkel); // -1..1, nachts negativ
    const nacht = THREE.MathUtils.clamp(-hoehe * 2.2, 0, 1);
    const sonnenDir = new THREE.Vector3(Math.cos(winkel) * 0.85, Math.max(hoehe, -0.9), 0.38).normalize();
    // Nachts kommt das (schwache, blaue) Licht vom Mond, gegenüber der Sonne.
    const lichtDir = nacht > 0.5
      ? new THREE.Vector3(-sonnenDir.x, Math.max(0.35, -hoehe), -0.3).normalize()
      : sonnenDir;
    this.sun.position.copy(spieler).addScaledVector(lichtDir, 110);
    this.sun.target.position.copy(spieler);
    this.misch(a.sonne, b.sonne, t, this.sun.color);
    this.sun.intensity = lerp(a.sonnenStaerke, b.sonnenStaerke, t) * sonnenFaktor;
    this.misch(a.hemiHimmel, b.hemiHimmel, t, this.hemi.color);
    this.misch(a.hemiBoden, b.hemiBoden, t, this.hemi.groundColor);
    this.hemi.intensity = lerp(a.hemiStaerke, b.hemiStaerke, t) * (1 - grau * 0.25);

    // Sterne + Mond: nur nachts und nur bei klarem Himmel richtig sichtbar.
    const klarFaktor = this.wetter === 'klar' ? 1 : this.wetter === 'bewoelkt' ? 0.25 : 0;
    const sternAlpha = nacht * klarFaktor;
    this.sterne.visible = sternAlpha > 0.03;
    this.sterneMat.opacity = sternAlpha * 0.95;
    this.sterne.position.set(spieler.x, spieler.y, spieler.z);

    const mondAlpha = nacht * (this.wetter === 'klar' ? 1 : this.wetter === 'bewoelkt' ? 0.4 : 0.08);
    this.mond.visible = mondAlpha > 0.03;
    this.mondMat.opacity = mondAlpha;
    this.mond.position.copy(spieler).addScaledVector(lichtDir, 410);
    this.mond.lookAt(spieler.x, spieler.y + 2, spieler.z);

    // Regen um den Spieler
    const regnet = this.wetter === 'regen';
    this.regen.visible = regnet;
    if (regnet) {
      const pos = this.regenPos;
      const fall = 24 * dt;
      for (let i = 0; i < REGEN_TROPFEN; i++) {
        let y = pos[i * 3 + 1] - fall;
        if (y < 0) y += REGEN_HOEHE;
        pos[i * 3 + 1] = y;
      }
      (this.regen.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      this.regen.position.set(spieler.x, spieler.y, spieler.z);
    }
  }
}
