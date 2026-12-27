// Auralis Neu – Benchmark (v0.9.2): Kamera-Flug über eine durchgehende
// Route mit Effekt-Stresstests (Kampf, Wetter, NPCs/Tiere, Wasser,
// Innenraum-Licht). Reine Auswertung/Formatierung hier, Ablauf
// (Spline-Flug + Effekte) in main.ts, Anzeige in ui/hud.ts.
// Keine Auto-Qualität, Schärfe bleibt voll.

export type BenchmarkWetter = 'klar' | 'bewoelkt' | 'regen' | 'nebel';
export type BenchmarkEffekt =
  | 'npcs' | 'kampf' | 'regen' | 'nebel' | 'wasser' | 'tiere' | 'nacht' | 'innen';

/** Ein Flug-Segment: sanfte Spline über Wegpunkte mit Blickzielen. */
export interface BenchmarkSegment {
  id: string;
  name: string;
  beschreibung: string;
  /** Flugdauer in Sekunden. */
  dauerS: number;
  /** Tageszeit am Segmentende (Stunde, wird sanft übergeblendet). */
  stunde: number;
  wetter: BenchmarkWetter;
  effekt: BenchmarkEffekt;
  /** Kamera-Wegpunkte [x, z, Höhe über Boden]. */
  route: [number, number, number][];
  /** Blickziele [x, z, Höhe über Boden], gleiche Länge wie route. */
  blick: [number, number, number][];
}

/** Rohdaten eines Flug-Segments, gesammelt in main.ts pro Frame. */
export interface BenchmarkRohdaten {
  segment: BenchmarkSegment;
  /** Tatsächlich gemessene Position (nach Kollision/Teleport). */
  x: number;
  y: number;
  z: number;
  /** Gebäude-Name, wenn drinnen gemessen wurde, sonst null. */
  gebaeude: string | null;
  /** Framezeiten in ms (nur Messphase, ohne Aufwärmen). */
  frameMs: number[];
  drawCalls: number[];
  dreiecke: number[];
  texturen: number;
  gpuTexturen: number;
  geometrien: number;
  vramMB: number;
  aktiveZellen: number;
  zellenGesamt: number;
  objekte: number;
  gemergteMeshes: number;
}

/** Ausgewertete Kennzahlen eines Flug-Segments. */
export interface BenchmarkErgebnis {
  name: string;
  beschreibung: string;
  x: number;
  y: number;
  z: number;
  stunde: number;
  wetter: BenchmarkWetter;
  effekt: BenchmarkEffekt;
  gebaeude: string | null;
  frames: number;
  dauerS: number;
  fpsAvg: number;
  fpsMin: number;
  fpsLow1: number;
  frameMsAvg: number;
  frameMsP95: number;
  frameMsMax: number;
  /** Frames über 50 ms (sichtbare Ruckler). */
  ruckler50: number;
  drawCallsAvg: number;
  drawCallsMax: number;
  dreieckeAvg: number;
  dreieckeMax: number;
  texturen: number;
  gpuTexturen: number;
  geometrien: number;
  vramMB: number;
  aktiveZellen: number;
  zellenGesamt: number;
  objekte: number;
  gemergteMeshes: number;
}

export interface BenchmarkSysteminfo {
  gpu: string;
  gpuHersteller: string;
  webglVersion: string;
  shaderVersion: string;
  fenster: string;
  zeichenflaeche: string;
  pixelRatio: number;
  bildschirm: string;
  browser: string;
  plattform: string;
  sprache: string;
  cpuKerne: number | null;
  ramGB: number | null;
  jsHeapMB: number | null;
  touchPunkte: number;
}

export interface BenchmarkBericht {
  version: string;
  datum: string;
  abgebrochen: boolean;
  segmenteGesamt: number;
  /** Ladezeit: Skriptstart bis Welt bereit (Boot), ms; null = unbekannt. */
  ladezeitMs: number | null;
  /** Gesamtdauer des Benchmark-Laufs in Sekunden. */
  dauerS: number;
  system: BenchmarkSysteminfo;
  einstellungen: string;
  ergebnisse: BenchmarkErgebnis[];
  log: string;
}

const mittel = (werte: number[]): number =>
  werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : 0;
const maxWert = (werte: number[]): number =>
  werte.length ? Math.max(...werte) : 0;

/** Kennzahlen aus den Rohdaten eines Segments berechnen. */
export function benchmarkAuswerten(roh: BenchmarkRohdaten): BenchmarkErgebnis {
  const frames = roh.frameMs.filter((ms) => ms > 0 && Number.isFinite(ms));
  const sortiert = [...frames].sort((a, b) => a - b);
  const dauerS = frames.reduce((a, b) => a + b, 0) / 1000;
  const frameMsAvg = mittel(frames);
  const frameMsMax = maxWert(frames);
  // 1 % Low: Mittel der schlechtesten 1 % Framezeiten -> FPS.
  const lowAnzahl = Math.max(1, Math.ceil(frames.length * 0.01));
  const lowMs = mittel(sortiert.slice(-lowAnzahl));
  const p95Index = Math.min(sortiert.length - 1,
    Math.max(0, Math.ceil(sortiert.length * 0.95) - 1));
  return {
    name: roh.segment.name,
    beschreibung: roh.segment.beschreibung,
    x: roh.x, y: roh.y, z: roh.z,
    stunde: roh.segment.stunde,
    wetter: roh.segment.wetter,
    effekt: roh.segment.effekt,
    gebaeude: roh.gebaeude,
    frames: frames.length,
    dauerS,
    fpsAvg: frameMsAvg > 0 ? 1000 / frameMsAvg : 0,
    fpsMin: frameMsMax > 0 ? 1000 / frameMsMax : 0,
    fpsLow1: lowMs > 0 ? 1000 / lowMs : 0,
    frameMsAvg,
    frameMsP95: sortiert.length ? sortiert[p95Index] : 0,
    frameMsMax,
    ruckler50: frames.filter((ms) => ms > 50).length,
    drawCallsAvg: mittel(roh.drawCalls),
    drawCallsMax: maxWert(roh.drawCalls),
    dreieckeAvg: mittel(roh.dreiecke),
    dreieckeMax: maxWert(roh.dreiecke),
    texturen: roh.texturen,
    gpuTexturen: roh.gpuTexturen,
    geometrien: roh.geometrien,
    vramMB: roh.vramMB,
    aktiveZellen: roh.aktiveZellen,
    zellenGesamt: roh.zellenGesamt,
    objekte: roh.objekte,
    gemergteMeshes: roh.gemergteMeshes,
  };
}

/** Systeminfo einsammeln (GPU über WEBGL_debug_renderer_info, falls da). */
export function benchmarkSysteminfo(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  pixelRatio: number,
): BenchmarkSysteminfo {
  let gpu = 'unbekannt';
  let gpuHersteller = 'unbekannt';
  try {
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    if (debug) {
      gpu = String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) ?? gpu);
      gpuHersteller = String(gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) ?? gpuHersteller);
    } else {
      gpu = String(gl.getParameter(gl.RENDERER) ?? gpu);
      gpuHersteller = String(gl.getParameter(gl.VENDOR) ?? gpuHersteller);
    }
  } catch { /* GPU-Info blockiert: bleibt „unbekannt“ */ }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const heap = (performance as Performance & {
    memory?: { usedJSHeapSize?: number };
  }).memory?.usedJSHeapSize;
  return {
    gpu,
    gpuHersteller,
    webglVersion: String(gl.getParameter(gl.VERSION) ?? 'unbekannt'),
    shaderVersion: String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION) ?? 'unbekannt'),
    fenster: `${window.innerWidth} × ${window.innerHeight}`,
    zeichenflaeche: `${canvas.width} × ${canvas.height}`,
    pixelRatio,
    bildschirm: `${window.screen.width} × ${window.screen.height} (${window.screen.colorDepth} Bit)`,
    browser: navigator.userAgent,
    plattform: navigator.platform || 'unbekannt',
    sprache: navigator.language || 'unbekannt',
    cpuKerne: navigator.hardwareConcurrency ?? null,
    ramGB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    jsHeapMB: typeof heap === 'number' ? Math.round(heap / 1048576) : null,
    touchPunkte: navigator.maxTouchPoints ?? 0,
  };
}

const z1 = (n: number): string => n.toFixed(1).replace('.', ',');
const z0 = (n: number): string => String(Math.round(n));
const uhr = (stunde: number): string => {
  const h = Math.floor(stunde);
  const m = Math.floor((stunde - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

/** Kurze Einordnung der FPS (für Ergebnis-Screen + Log). */
export function benchmarkUrteil(fpsAvg: number): string {
  if (fpsAvg >= 55) return 'flüssig';
  if (fpsAvg >= 40) return 'gut spielbar';
  if (fpsAvg >= 28) return 'spielbar, aber zäh';
  if (fpsAvg > 0) return 'ruckelig';
  return 'keine Messung';
}

/** Auffälligkeiten fürs Arbeiten herausziehen (schlechteste Segmente zuerst). */
export function benchmarkAuffaelligkeiten(ergebnisse: BenchmarkErgebnis[]): string[] {
  const hinweise: string[] = [];
  if (!ergebnisse.length) return ['Keine Segmente abgeschlossen.'];
  const schlechtester = [...ergebnisse].sort((a, b) => a.fpsAvg - b.fpsAvg)[0];
  const bester = [...ergebnisse].sort((a, b) => b.fpsAvg - a.fpsAvg)[0];
  hinweise.push(
    `Schlechtestes Segment: ${schlechtester.name} mit ${z1(schlechtester.fpsAvg)} FPS Ø ` +
    `(1 % Low ${z1(schlechtester.fpsLow1)} FPS, ${z0(schlechtester.drawCallsAvg)} Draw Calls Ø, ` +
    `${z0(schlechtester.dreieckeAvg / 1000)}k Dreiecke Ø).`);
  hinweise.push(
    `Bestes Segment: ${bester.name} mit ${z1(bester.fpsAvg)} FPS Ø ` +
    `(1 % Low ${z1(bester.fpsLow1)} FPS).`);
  for (const e of ergebnisse) {
    if (e.fpsAvg > 0 && e.fpsAvg < 30) {
      hinweise.push(`⚠ ${e.name}: nur ${z1(e.fpsAvg)} FPS Ø – hier zuerst optimieren.`);
    }
    if (e.ruckler50 > 0) {
      hinweise.push(
        `⚠ ${e.name}: ${e.ruckler50} Ruckler über 50 ms (schlechtester Frame ${z1(e.frameMsMax)} ms).`);
    }
    if (e.drawCallsMax > 200) {
      hinweise.push(
        `⚠ ${e.name}: bis ${z0(e.drawCallsMax)} Draw Calls – über der 200er-Marke.`);
    }
  }
  return hinweise;
}

/** Gesamtwerte über alle abgeschlossenen Segmente. */
export function benchmarkGesamt(ergebnisse: BenchmarkErgebnis[]): {
  fpsAvg: number; fpsLow1: number; drawCallsMax: number; dreieckeMax: number;
} {
  if (!ergebnisse.length) return { fpsAvg: 0, fpsLow1: 0, drawCallsMax: 0, dreieckeMax: 0 };
  const frames = ergebnisse.reduce((a, e) => a + e.frames, 0);
  const dauer = ergebnisse.reduce((a, e) => a + e.dauerS, 0);
  return {
    fpsAvg: dauer > 0 ? frames / dauer : 0,
    fpsLow1: Math.min(...ergebnisse.map((e) => e.fpsLow1)),
    drawCallsMax: Math.max(...ergebnisse.map((e) => e.drawCallsMax)),
    dreieckeMax: Math.max(...ergebnisse.map((e) => e.dreieckeMax)),
  };
}

/** Der detaillierte Log als kopierbarer Text (Deutsch, klar strukturiert). */
export function benchmarkLogErstellen(b: Omit<BenchmarkBericht, 'log'>): string {
  const gesamt = benchmarkGesamt(b.ergebnisse);
  const s = b.system;
  const zeilen: string[] = [
    '============================================================',
    `AURALIS NEU – BENCHMARK-LOG (Version ${b.version})`,
    '============================================================',
    `Datum: ${b.datum}`,
    `Status: ${b.abgebrochen ? 'ABGEBROCHEN (Teilergebnis)' : 'vollständig'}` +
      ` · ${b.ergebnisse.length} von ${b.segmenteGesamt} Flug-Segmenten (Kamera-Flug, kein Teleport)`,
    `Ladezeit gesamt (Start bis Welt bereit): ${
      b.ladezeitMs !== null ? `${z1(b.ladezeitMs / 1000)} s` : 'unbekannt'}`,
    `Benchmark-Dauer: ${z1(b.dauerS)} s`,
    '',
    '--- SYSTEM ---',
    `GPU: ${s.gpu}`,
    `GPU-Hersteller: ${s.gpuHersteller}`,
    `WebGL: ${s.webglVersion} · Shader: ${s.shaderVersion}`,
    `Fenster: ${s.fenster} · Zeichenfläche (echte Pixel): ${s.zeichenflaeche}` +
      ` · PixelRatio: ${z1(s.pixelRatio)} (volle Schärfe, keine Auto-Qualität)`,
    `Bildschirm: ${s.bildschirm}`,
    `CPU-Kerne (hardwareConcurrency): ${s.cpuKerne ?? 'unbekannt'}`,
    `RAM (deviceMemory, nur Chrome): ${s.ramGB !== null ? `ca. ${s.ramGB} GB` : 'nicht verfügbar'}`,
    `JS-Heap (nur Chrome): ${s.jsHeapMB !== null ? `${s.jsHeapMB} MB` : 'nicht verfügbar'}`,
    `Plattform: ${s.plattform} · Sprache: ${s.sprache} · Touch-Punkte: ${s.touchPunkte}`,
    `Browser: ${s.browser}`,
    `Einstellungen: ${b.einstellungen}`,
    '',
    '--- GESAMT ---',
    `FPS Ø über alle Segmente: ${z1(gesamt.fpsAvg)} (${benchmarkUrteil(gesamt.fpsAvg)})`,
    `Schlechtestes 1 % Low: ${z1(gesamt.fpsLow1)} FPS`,
    `Draw Calls max: ${z0(gesamt.drawCallsMax)} · Dreiecke max: ${z0(gesamt.dreieckeMax / 1000)}k`,
    '',
    '--- SEGMENT-TABELLE ---',
    'Segment | FPS Ø | FPS min | 1 % Low | Frame Ø | Draw Calls Ø/max | Dreiecke Ø/max | Wetter/Effekt',
    ...b.ergebnisse.map((e) =>
      `${e.name} | ${z1(e.fpsAvg)} | ${z1(e.fpsMin)} | ${z1(e.fpsLow1)} | ${z1(e.frameMsAvg)} ms | ` +
      `${z0(e.drawCallsAvg)}/${z0(e.drawCallsMax)} | ${z0(e.dreieckeAvg / 1000)}k/${z0(e.dreieckeMax / 1000)}k | ` +
      `${e.wetter}/${e.effekt}`),
    '',
    '--- SEGMENTE IM DETAIL ---',
  ];
  b.ergebnisse.forEach((e, i) => {
    zeilen.push(
      '',
      `[${i + 1}] ${e.name} – ${e.beschreibung}`,
      `    Endposition: x ${z1(e.x)}, y ${z1(e.y)}, z ${z1(e.z)} · Tageszeit ${uhr(e.stunde)} Uhr · Wetter ${e.wetter} · Effekt-Test ${e.effekt}` +
        (e.gebaeude ? ` · drinnen: ${e.gebaeude}` : ''),
      `    FPS: Ø ${z1(e.fpsAvg)} · min ${z1(e.fpsMin)} · 1 % Low ${z1(e.fpsLow1)} (${benchmarkUrteil(e.fpsAvg)})`,
      `    Framezeit: Ø ${z1(e.frameMsAvg)} ms · p95 ${z1(e.frameMsP95)} ms · max ${z1(e.frameMsMax)} ms` +
        ` · Ruckler > 50 ms: ${e.ruckler50}`,
      `    Draw Calls: Ø ${z0(e.drawCallsAvg)} · max ${z0(e.drawCallsMax)}`,
      `    Dreiecke: Ø ${z0(e.dreieckeAvg / 1000)}k · max ${z0(e.dreieckeMax / 1000)}k`,
      `    Texturen: ${e.texturen} geladen (GPU gesamt ${e.gpuTexturen})` +
        ` · Geometrien auf GPU: ${e.geometrien} · VRAM-Schätzung: ${z1(e.vramMB)} MB`,
      `    Zellen aktiv: ${e.aktiveZellen}/${e.zellenGesamt} · Objekte ${e.objekte}` +
        ` → ${e.gemergteMeshes} gemergte Meshes`,
      `    Messung: ${e.frames} Frames in ${z1(e.dauerS)} s (durchgehender Kamera-Flug auf Spline)`,
    );
  });
  zeilen.push('', '--- AUFFÄLLIGKEITEN ---');
  for (const h of benchmarkAuffaelligkeiten(b.ergebnisse)) zeilen.push(`- ${h}`);
  zeilen.push(
    '',
    '--- HINWEISE ZUR MESSUNG ---',
    '- Durchgehender Kamera-Flug auf sanften Splines (kein Teleport): Spawn → Markt → Straße → Waldweg → Fluss/Brücke → Eichenwald (Kampf-Effekte) → Salzbucht/Hafen/Schiffe → Ruinen → Friedhof (Nebel) → Nacht in Grauwacht → drinnen in der Taverne.',
    '- Effekt-Stresstests: Kampf-Partikel an Mobs, Regen/Nebel, viele NPCs/Tiere, Wasser/Hafen, Innenraum-Licht. Charakter/Spielstand bleiben unverändert (kein Schaden, kein Speichern).',
    '- FPS min = schlechtester Einzelframe, 1 % Low = Mittel der schlechtesten 1 % Frames.',
    '- VRAM ist eine Schätzung aus den geladenen KTX2-Texturen (1024), kein Messwert der Grafikkarte.',
    '- Position, Tageszeit und Wetter wurden nach dem Benchmark wiederhergestellt, nichts wurde gespeichert.',
    '============================================================',
  );
  return zeilen.join('\n');
}
