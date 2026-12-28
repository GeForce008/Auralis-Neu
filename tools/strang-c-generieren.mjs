// Auralis Neu v1.0.0 Strang C – Generator: 8 Dungeons + Aschenreich
// (eigene Instanz-Maps) und Welt-Erweiterung (Handelsstadt Goldmarkt,
// Dörfer Seebrück/Steinfall/Fichtenhain, Dungeon-Eingänge, Wege, Regionen).
// Namen/IDs nach NPC-Vertrag Strang D (src/game/story.ts).
// Aufruf: node tools/strang-c-generieren.mjs
// Idempotent: eigene Einträge tragen das Präfix "v100-" (Welt) bzw. werden
// als ganze Dateien neu geschrieben (Dungeons). Vor dem Schreiben von
// welt.json wird ein Backup nach /tmp gelegt. KEIN Push – Parent integriert.

import { readFileSync, writeFileSync, copyFileSync, existsSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const mapsDir = join(wurzel, 'src/maps');
const r2 = (v) => Math.round(v * 100) / 100;

// Deterministischer Zufall (gleicher Seed = gleiche Deko)
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- Map-Bauhelfer ----------
class Bau {
  constructor(id, name, size, texture, seed, heightScale = 0) {
    this.map = {
      version: 1, id, name, size,
      spawn: { x: 0, z: 0, yaw: Math.PI },
      terrain: { seed, heightScale, texture },
      objects: [], npcs: [], portals: [],
    };
    this.id = id;
    this.n = 0;
    this.rand = rng(seed * 7919 + 13);
  }
  oid(typ) { return `${this.id}-c${++this.n}-${typ}`; }
  obj(type, x, z, ry = 0, s = 1, y = 0) {
    this.map.objects.push({ id: this.oid(type), type, x: r2(x), y, z: r2(z), ry: r2(ry), s: r2(s) });
  }
  npc(kind, name, x, z, level, patrol = 0, ry = 0) {
    const e = { id: this.oid('npc'), kind, name, x: r2(x), z: r2(z), ry: r2(ry), level };
    if (patrol) e.patrol = patrol;
    this.map.npcs.push(e);
  }
  /** Wandlauf aus Segmenten (verbindbar 8,6 m) von A nach B, Lücken = Türen. */
  wand(x1, z1, x2, z2, type = 'dungeon-wand', luecken = []) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const seg = 8.6;
    const anzahl = Math.max(1, Math.round(len / seg));
    const ry = Math.atan2(-dz, dx);
    for (let i = 0; i < anzahl; i++) {
      const t = (i + 0.5) / anzahl;
      const x = x1 + dx * t, z = z1 + dz * t;
      if (luecken.some((l) => Math.hypot(x - l[0], z - l[1]) < seg * 0.62)) continue;
      this.obj(type, x, z, ry);
    }
  }
  /** Rechteckiger Außenring, Türlücke optional an der Südseite (z = +hd). */
  ring(hw, hd, type = 'dungeon-wand', tuerSued = null) {
    this.wand(-hw, -hd, hw, -hd, type);
    this.wand(-hw, hd, hw, hd, type, tuerSued ? [[tuerSued, hd]] : []);
    this.wand(-hw, -hd, -hw, hd, type);
    this.wand(hw, -hd, hw, hd, type);
  }
  /** Deko streuen in einem Rechteck, Mindestabstand zu Sperrpunkten. */
  streu(type, anzahl, x0, x1, z0, z1, sMin = 0.85, sMax = 1.25, sperr = []) {
    let gesetzt = 0, versuche = 0;
    while (gesetzt < anzahl && versuche++ < anzahl * 30) {
      const x = x0 + this.rand() * (x1 - x0);
      const z = z0 + this.rand() * (z1 - z0);
      if (sperr.some(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) < sr)) continue;
      this.obj(type, x, z, this.rand() * Math.PI * 2, sMin + this.rand() * (sMax - sMin));
      gesetzt++;
    }
  }
  ausgang(x, z, label, weltPortal) {
    this.map.portals.push({
      id: `${this.id}-ausgang`, x, z, ry: Math.PI, label,
      toMap: 'welt', toPortal: weltPortal,
    });
    this.map.spawn = { x, z: z - 4, yaw: Math.PI };
  }
  fertig() { return this.map; }
}

// ---------- 1) Eichengruft (Untote/Krypta) – Kreuzgrundriss, Sarkophag-Kammern ----------
function eichengruft() {
  const b = new Bau('eichengruft', 'Eichengruft', 160, 'stone', 1101);
  b.ring(43, 52, 'dungeon-wand');
  b.wand(-43, 18, 43, 18, 'dungeon-wand', [[0, 18]]);       // Vorhalle
  b.wand(-43, -18, 43, -18, 'dungeon-wand', [[0, -18]]);    // Bosskammer
  b.wand(-17, -18, -17, 18, 'dungeon-wand', [[-17, 0]]);    // Westkammer
  b.wand(17, -18, 17, 18, 'dungeon-wand', [[17, 0]]);       // Ostkammer
  b.obj('ruine-bogen', 0, 18); b.obj('ruine-bogen', 0, -18);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {   // Sarkophag-Reihen
    b.obj('sarkophag', sx * 30, -10 + i * 10, Math.PI / 2);
    b.obj('sarkophag', sx * 30, -38 + i * 4, 0, 0.9);
  }
  b.obj('sarkophag', 0, -44, 0, 1.5);                        // Fürstensarkophag
  b.obj('feuer-schale', -6, -40); b.obj('feuer-schale', 6, -40);
  b.obj('friedhof-grabmal', -34, 34, 0.4); b.obj('grabstein', 34, 36, -0.3);
  for (const [x, z] of [[-8, 30], [8, 30], [-8, -8], [8, -8], [-8, -28], [8, -28],
                        [-30, 12], [30, 12], [-30, -30], [30, -30]])
    b.obj('fackelstaender', x, z);
  b.streu('knochen-haufen', 10, -38, 38, -46, 46, 0.9, 1.4, [[0, 46, 8], [0, 0, 7]]);
  b.streu('kiste', 5, -38, 38, 24, 46);
  b.streu('fels', 6, -40, 40, -48, 48, 0.55, 0.9, [[0, 46, 9]]);
  b.npc('gegner', 'Skelettkrieger', -28, 4, 8, 6);
  b.npc('gegner', 'Skelettkrieger', 28, -4, 8, 6);
  b.npc('gegner', 'Skelettkrieger', -10, 34, 7, 5);
  b.npc('gegner', 'Skelettkrieger', 12, 28, 7, 5);
  b.npc('gegner', 'Grabwächter', -12, -30, 10, 5);
  b.npc('gegner', 'Grabwächter', 12, -30, 10, 5);
  b.npc('gegner', 'Gruftwächter Morvain (Boss · Loot: Morvains Siegelring)', 0, -36, 12, 4);
  b.ausgang(0, 46, 'Hinauf in den Eichenwald', 'portal-eichengruft');
  return b.fertig();
}

// ---------- 2) Spinnenhöhle – Spiralgang ----------
function spinnenhoehle() {
  const b = new Bau('spinnenhoehle', 'Spinnenhöhle', 160, 'dirt', 1102);
  b.ring(47, 47, 'hoehlen-wand');
  b.wand(-47, 22, 14, 22, 'hoehlen-wand');                   // Spiralwände
  b.wand(-14, -2, 47, -2, 'hoehlen-wand');
  b.wand(-47, -26, 8, -26, 'hoehlen-wand');
  b.wand(14, 22, 14, -2, 'hoehlen-wand', [[14, 10]]);
  b.streu('spinnennetz', 14, -42, 42, -42, 42, 0.9, 1.5, [[0, 41, 9]]);
  b.streu('stalagmit', 16, -43, 43, -43, 43, 0.7, 1.5, [[0, 41, 9], [24, 10, 8]]);
  b.streu('pilz-gross', 7, -42, 42, -42, 42, 0.8, 1.3);
  b.streu('pilze', 10, -42, 42, -42, 42, 0.9, 1.4);
  b.streu('knochen-haufen', 8, -40, 40, -40, 40, 0.9, 1.3, [[0, 41, 8]]);
  b.streu('fels', 10, -44, 44, -44, 44, 0.7, 1.4, [[0, 41, 9]]);
  for (const [x, z] of [[24, 34], [-24, 10], [24, -14], [-20, -36]])
    b.obj('fackelstaender', x, z);
  b.obj('lagerfeuer', 30, 34);                               // verlassenes Lager
  b.obj('zelt', 35, 38, 2.6); b.obj('kiste', 27, 38, 0.5);
  const spinnen = [[-30, 34], [8, 32], [-34, 10], [30, 8], [-6, -14],
                   [34, -16], [-30, -36], [18, -38]];
  spinnen.forEach(([x, z], i) =>
    b.npc('gegner', i % 3 === 2 ? 'Giftspinne' : 'Höhlenspinne', x, z, 7 + (i % 3), 7));
  b.npc('gegner', 'Arachna, Mutter der Brut (Boss · Loot: Seidenfaden der Arachna)', -24, -38, 11, 5);
  b.ausgang(0, 41, 'Hinaus in den Eichenwald', 'portal-spinnenhoehle');
  return b.fertig();
}

// ---------- 3) Mine (Banditen/Erz) – Stollengitter ----------
function mine() {
  const b = new Bau('mine', 'Silbermine der Banditen', 192, 'dirt', 1103);
  b.ring(60, 64, 'hoehlen-wand');
  b.wand(-20, -64, -20, 64, 'hoehlen-wand', [[-20, 26], [-20, -30]]);
  b.wand(20, -64, 20, 64, 'hoehlen-wand', [[20, -6], [20, 40]]);
  b.wand(-60, 0, -20, 0, 'hoehlen-wand', [[-40, 0]]);
  b.wand(20, -34, 60, -34, 'hoehlen-wand', [[40, -34]]);
  for (let i = 0; i < 12; i++) {                             // Erzadern an den Wänden
    const links = i % 2 === 0;
    b.obj('erz-ader', links ? -55 + (i % 3) * 4 : 55 - (i % 3) * 4,
          -52 + i * 9.5, links ? Math.PI / 2 : -Math.PI / 2, 0.9 + (i % 3) * 0.2);
  }
  b.obj('lagerfeuer', 40, 18); b.obj('zelt', 48, 26, -2.2);  // Banditenlager
  b.obj('zelt', 33, 28, 2.9); b.obj('karren', 44, 8, 0.7);
  b.streu('kiste', 12, -54, 54, -58, 58, 0.9, 1.25, [[0, 58, 9]]);
  b.streu('fass', 8, -54, 54, -58, 58, 0.95, 1.1, [[0, 58, 9]]);
  b.streu('stalagmit', 10, -56, 56, -60, 60, 0.6, 1.2, [[0, 58, 9]]);
  b.streu('fels', 12, -56, 56, -60, 60, 0.6, 1.2, [[0, 58, 9]]);
  for (const [x, z] of [[-8, 44], [8, 44], [-40, 30], [40, 44], [-40, -30],
                        [0, -20], [40, -48], [-40, -52], [8, -52]])
    b.obj('fackelstaender', x, z);
  b.obj('zaun', -46, -52, 0); b.obj('zaun', -34, -52, 0);    // Zelle des Bergmanns
  const banditen = [[-38, 34], [38, 14], [46, 22], [-38, -18], [6, -34], [-8, 12], [42, -46]];
  banditen.forEach(([x, z], i) => b.npc('gegner', 'Bandit', x, z, 8 + (i % 3), 7));
  b.npc('questgeber', 'Gefangener Bergmann Jost', -40, -56, 4);
  b.npc('gegner', 'Banditenhauptmann Roderik (Boss · Loot: Erzschlüssel und Silbererz)', 0, -52, 12, 5);
  b.ausgang(0, 58, 'Hinaus nach Steinfall', 'portal-mine');
  return b.fertig();
}

// ---------- 4) Tempel (Skelett-Priester) – Säulenhalle ----------
function tempel() {
  const b = new Bau('tempel', 'Versunkener Tempel des Sethos', 160, 'stone', 1104);
  b.ring(43, 52, 'dungeon-wand');
  b.wand(-26, -52, -26, 14, 'dungeon-wand', [[-26, -6]]);   // Seitenkammern
  b.wand(26, -52, 26, 14, 'dungeon-wand', [[26, -6]]);
  for (const sx of [-12, 12]) for (let i = 0; i < 6; i++)    // Säulenreihen
    b.obj('ruine-saeule', sx, 32 - i * 12, 0, 1.35);
  b.obj('sarkophag', 0, -42, 0, 1.6);                        // Altar
  b.obj('feuer-schale', -7, -42); b.obj('feuer-schale', 7, -42);
  b.obj('steinkreis', 0, -30, 0, 0.8);
  b.obj('ruine-bogen', 0, 40, 0, 1.2);
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++)
    b.obj('sarkophag', sx * 35, -34 + i * 16, Math.PI / 2);
  b.streu('knochen-haufen', 8, -38, 38, -46, 46, 0.9, 1.3, [[0, 46, 8], [0, -36, 9]]);
  b.streu('grabstein', 8, -40, 40, 18, 46, 0.9, 1.2, [[0, 46, 8]]);
  for (const [x, z] of [[-20, 38], [20, 38], [-20, -2], [20, -2], [-35, 6], [35, 6]])
    b.obj('fackelstaender', x, z);
  const priester = [[-18, 16], [18, 16], [-18, -22], [18, -22], [0, -24]];
  priester.forEach(([x, z]) => b.npc('gegner', 'Skelett-Priester', x, z, 10, 5));
  [[-34, -14], [34, -14], [-6, 30], [6, 30]].forEach(([x, z]) =>
    b.npc('gegner', 'Skelettkrieger', x, z, 9, 6));
  b.npc('gegner', 'Hohepriester Sethos, der Knochenpriester (Boss · Loot: Stab des Sethos)', 0, -37, 13, 3);
  b.ausgang(0, 46, 'Hinaus zu den Alten Ruinen', 'portal-tempel');
  return b.fertig();
}

// ---------- 5) Kanalisation (Ratten/Gift) – Parallelkanäle ----------
function kanalisation() {
  const b = new Bau('kanalisation', 'Kanalisation von Grauwacht', 192, 'stone', 1105);
  b.ring(64, 56, 'dungeon-wand');
  b.wand(-64, 16, 64, 16, 'dungeon-wand', [[-38, 16], [38, 16]]);
  b.wand(-64, -16, 64, -16, 'dungeon-wand', [[0, -16]]);
  for (const sx of [-1, 1]) {                                // Rohre an den Enden
    b.obj('kanal-rohr', sx * 58, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    b.obj('kanal-rohr', sx * 58, 36, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 0.85);
    b.obj('kanal-rohr', sx * 58, -36, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 0.85);
  }
  for (let i = 0; i < 9; i++)                                // Giftkanal Mitte
    b.obj('gift-lache', -48 + i * 12, (i % 2 ? 3.5 : -3.5), i, 1.25);
  b.streu('gift-lache', 8, -56, 56, -50, 50, 0.8, 1.2, [[0, 50, 10], [0, 0, 12]]);
  b.obj('kanal-einstieg', 0, 44); b.obj('kanal-einstieg', -38, -38);
  b.streu('kiste', 10, -56, 56, -50, 50, 0.9, 1.2, [[0, 50, 9]]);
  b.streu('fass', 12, -56, 56, -50, 50, 0.95, 1.1, [[0, 50, 9]]);
  b.streu('pilze', 12, -58, 58, -52, 52, 1, 1.6);
  b.streu('knochen-haufen', 6, -54, 54, -48, 48, 0.9, 1.2, [[0, 50, 8]]);
  for (const [x, z] of [[-50, 36], [50, 36], [-50, -36], [50, -36], [0, 30], [0, -30]])
    b.obj('lampe', x, z);
  const ratten = [[-44, 34], [44, 30], [-30, 2], [30, -4], [-48, -34],
                  [48, -30], [-16, -38], [18, -42]];
  ratten.forEach(([x, z], i) =>
    b.npc('gegner', i % 3 === 2 ? 'Seuchenratte' : 'Kanalratte', x, z, 6 + (i % 3), 8));
  b.npc('questgeber', 'Kanalwärterin Edda', 7, 46, 5);
  b.npc('gegner', 'Rattenkönig Groll (Boss · Loot: Krone aus Kanalgold)', 0, -44, 10, 5);
  b.ausgang(0, 50, 'Hinauf nach Grauwacht', 'portal-kanalisation');
  return b.fertig();
}

// ---------- 6) Eishöhle (Frost) – S-förmiger Eispfad ----------
function eishoehle() {
  const b = new Bau('eishoehle', 'Eishöhle des Frostriesen', 160, 'stone', 1106);
  b.ring(43, 52, 'eis-wand');
  b.wand(-43, 20, 12, 20, 'eis-wand');
  b.wand(-12, -8, 43, -8, 'eis-wand');
  b.wand(-43, -34, 6, -34, 'eis-wand', [[-16, -34]]);
  b.streu('eis-kristall', 20, -39, 39, -48, 48, 0.8, 1.9, [[0, 46, 9], [24, 6, 8]]);
  b.streu('stalagmit', 12, -39, 39, -48, 48, 0.7, 1.4, [[0, 46, 9]]);
  b.streu('fels', 8, -40, 40, -48, 48, 0.6, 1.1, [[0, 46, 9]]);
  b.obj('lagerfeuer', 26, 38); b.obj('zelt', 32, 42, 2.4);   // erfrorenes Lager
  b.obj('kiste', 22, 42, 0.4); b.obj('knochen-haufen', 28, 34, 1, 1.2);
  for (const [x, z] of [[24, 30], [-24, 6], [24, -20], [-8, -44]])
    b.obj('fackelstaender', x, z);
  [[-28, 34], [10, 32], [-30, 2], [30, -18], [-24, -22]].forEach(([x, z]) =>
    b.npc('gegner', 'Frostwolf', x, z, 10, 8));
  [[-14, 8], [16, -24], [-30, -42]].forEach(([x, z]) =>
    b.npc('gegner', 'Eisgeist', x, z, 11, 6));
  b.npc('gegner', 'Frostriese Ymir (Boss · Loot: Herz aus Blaueis)', 14, -44, 14, 4);
  b.ausgang(0, 46, 'Hinaus in die Berge', 'portal-eishoehle');
  return b.fertig();
}

// ---------- 7) Aschenreich (Vulkan-Unterwelt, große Instanz) ----------
function aschenreich() {
  const b = new Bau('aschenreich', 'Aschenreich', 384, 'dirt', 1107, 4);
  b.map.terrain.flatten = [
    { x: 0, z: 118, r: 62 }, { x: 0, z: -138, r: 46 }, { x: 0, z: 20, r: 30 },
  ];
  b.map.regions = [{
    id: 'vulkan', name: 'Aschenreich', art: 'dungeon',
    beschreibung: 'Vulkan-Unterwelt: Lavaflüsse, Obsidian und das Dorf Aschenwacht. Im Norden führt ein Tor in den Aschenkern.',
    x: 0, z: 118, yaw: Math.PI, r: 190,
  }];
  b.map.paths = [{
    id: 'weg-aschenreich', name: 'Aschepfad', kind: 'sandweg', width: 3.6,
    points: [{ x: 0, z: 158 }, { x: -6, z: 110 }, { x: 4, z: 60 },
             { x: 0, z: 20 }, { x: -8, z: -40 }, { x: 6, z: -96 }, { x: 0, z: -128 }],
  }];
  b.map.groundPaint = [
    { x: 0, z: 118, r: 52, kind: 'dirt' }, { x: -90, z: -60, r: 60, kind: 'fels' },
    { x: 95, z: -70, r: 62, kind: 'fels' }, { x: 0, z: -140, r: 44, kind: 'fels' },
    { x: -110, z: 80, r: 55, kind: 'dirt' }, { x: 115, z: 70, r: 55, kind: 'dirt' },
  ];
  // Klippenring als Weltgrenze
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    b.obj('klippe', Math.sin(a) * 178, Math.cos(a) * 178, a + 0.4, 1.7 + (i % 3) * 0.25);
  }
  // Lavafluss quer durch die Mitte, Brücke in der Mitte
  for (let x = -146; x <= 146; x += 8.6) {
    if (Math.abs(x) < 9) continue;
    b.obj('lava-fluss', x, 20 + Math.sin(x / 34) * 5, Math.cos(x / 34) * 0.14);
  }
  b.obj('bruecke', 0, 20, 0, 1.35);
  // Lavaseen
  b.obj('lava-see', -72, -64, 0, 2.3); b.obj('lava-see', 78, -78, 1, 2.0);
  b.obj('lava-see', -118, 34, 2, 1.6); b.obj('lava-see', 122, 44, 0.5, 1.7);
  b.obj('lava-see', -44, -132, 0, 1.5); b.obj('lava-see', 46, -132, 0, 1.5);
  b.obj('lava-see', -96, 118, 0, 1.4); b.obj('lava-see', 102, 108, 0, 1.3);
  // Aschensiedlung im Süden (Questgeber + Händler + Wache)
  b.obj('haus-holzhuette', -24, 104, 0.9); b.obj('haus-holzhuette', 24, 102, -0.9);
  b.obj('haus-stein', -30, 132, 2.4); b.obj('zelt', 30, 130, -2.5);
  b.obj('schmiede', 17, 122, -Math.PI / 2);
  b.obj('marktstand', -13, 120, Math.PI / 2);
  b.obj('lagerfeuer', 0, 112); b.obj('feuer-schale', -7, 146); b.obj('feuer-schale', 7, 146);
  b.obj('felsbogen', 0, 156, 0, 1.25);
  b.streu('kiste', 8, -34, 34, 96, 142, 0.9, 1.2, [[0, 158, 10]]);
  b.streu('fass', 6, -34, 34, 96, 142, 0.95, 1.1, [[0, 158, 10]]);
  // Landschaft: Obsidian, Asche, tote Bäume, Feuerschalen am Pfad
  b.streu('obsidian-fels', 42, -165, 165, -165, 165, 0.8, 2.0,
          [[0, 118, 48], [0, 20, 26], [0, -138, 30]]);
  b.streu('asche-haufen', 30, -160, 160, -160, 160, 0.9, 1.8, [[0, 118, 44]]);
  b.streu('toter-baum', 16, -155, 155, -155, 155, 0.9, 1.4, [[0, 118, 46], [0, 20, 24]]);
  b.streu('fels', 24, -165, 165, -165, 165, 0.8, 1.7, [[0, 118, 46], [0, 20, 24]]);
  for (const [x, z] of [[-7, 84], [8, 52], [-8, -12], [9, -52], [-7, -92], [8, -116]])
    b.obj('feuer-schale', x, z);
  b.obj('steinkreis', 0, -138, 0, 1.1);                      // Tor zum Aschenkern
  b.obj('felsbogen', 0, -152, 0, 1.3);
  b.obj('feuer-schale', -13, -138); b.obj('feuer-schale', 13, -138);
  b.obj('steinkreis', -38, 118, 0, 0.55);                    // Schrein von Aschenwacht
  b.obj('feuer-schale', -38, 110);
  b.npc('questgeber', 'Aschenpriesterin Nyra', -36, 114, 12);
  b.npc('haendler', 'Gluthändler Vex (Obsidian 25 Gold · Feuertrank 60 Gold)', -10, 118, 10);
  b.npc('questgeber', 'Glutschmiedin Yara', 13, 120, 11);
  b.npc('questgeber', 'Bergführerin Talia', 6, 126, 10);
  b.npc('wache', 'Siedlungswache Bram', -4, 132, 12, 6);
  b.npc('tier', 'Aschenkatze', 8, 106, 1, 5);
  [[-34, 62], [36, 48], [-52, -18], [54, -30], [-30, -84], [34, -96]].forEach(([x, z]) =>
    b.npc('gegner', 'Glutgeist', x, z, 12, 9));
  [[-70, 76], [74, 66], [-84, -44], [88, -52]].forEach(([x, z]) =>
    b.npc('gegner', 'Glutbestie', x, z, 12, 10));
  b.npc('gegner', 'Lavaelementar Pyroth (Boss · Loot: Pyroths Glutkrone)', 0, -132, 15, 5);
  b.map.portals.push({
    id: 'portal-aschenkern', x: 0, z: -148, ry: 0,
    label: 'Aschenkern betreten', toMap: 'aschenkern', toPortal: 'aschenkern-ausgang',
  });
  b.ausgang(0, 158, 'Hinauf an die Oberfläche', 'portal-aschenreich');
  return b.fertig();
}

// ---------- 8) Salzgrotte (unter der Salzbucht, Boss Salzmutter) ----------
function salzgrotte() {
  const b = new Bau('salzgrotte', 'Salzgrotte', 160, 'sand', 1108);
  b.ring(43, 52, 'hoehlen-wand');
  b.wand(-43, 14, 10, 14, 'hoehlen-wand');
  b.wand(-10, -16, 43, -16, 'hoehlen-wand');
  b.obj('salzberg', -28, -38, 0.4, 1.5); b.obj('salzberg', 28, -40, 1.2, 1.3);
  b.obj('salzberg', 0, -46, 0, 1.8);
  b.obj('salzpfanne', -30, 32, 0.3); b.obj('salzpfanne', 30, 30, -0.5);
  b.streu('eis-kristall', 18, -38, 38, -46, 46, 0.7, 1.6, [[0, 46, 9]]); // Salzkristalle
  b.streu('stalagmit', 12, -38, 38, -46, 46, 0.6, 1.3, [[0, 46, 9]]);
  b.streu('kiste', 7, -36, 36, 20, 44, 0.9, 1.2);
  b.streu('fass', 7, -36, 36, -44, 44, 0.95, 1.1, [[0, 46, 9]]);
  b.streu('knochen-haufen', 5, -36, 36, -44, 20, 0.9, 1.2);
  for (const [x, z] of [[-24, 38], [24, 38], [-24, 0], [24, -30], [0, -28]])
    b.obj('fackelstaender', x, z);
  [[-28, 26], [26, 22], [-30, -4], [28, -34], [-14, -34], [14, -24]].forEach(([x, z]) =>
    b.npc('gegner', 'Salzgeist', x, z, 9, 7));
  b.npc('gegner', 'Salzmutter (Boss · Loot: Siegel der Salzmutter)', 0, -38, 11, 4);
  b.ausgang(0, 46, 'Hinauf zur Salzbucht', 'portal-salzgrotte');
  return b.fertig();
}

// ---------- 9) Aschenkern (Final-Dungeon im Vulkan, Boss Malachar) ----------
function aschenkern() {
  const b = new Bau('aschenkern', 'Aschenkern', 192, 'dirt', 1109);
  b.ring(56, 64, 'hoehlen-wand');
  b.wand(-56, 24, 16, 24, 'hoehlen-wand', [[-20, 24]]);
  b.wand(-16, -12, 56, -12, 'hoehlen-wand', [[20, -12]]);
  for (let x = -48; x <= 48; x += 8.6) {                     // Lavagraben vor der Arena
    if (Math.abs(x) < 9) continue;
    b.obj('lava-fluss', x, -34);
  }
  b.obj('bruecke', 0, -34, 0, 1.2);
  b.obj('lava-see', -34, -52, 0, 1.6); b.obj('lava-see', 34, -52, 1, 1.6);
  b.obj('steinkreis', 0, -52, 0, 1.15);
  b.obj('feuer-schale', -13, -52); b.obj('feuer-schale', 13, -52);
  b.streu('obsidian-fels', 20, -50, 50, -58, 58, 0.8, 1.7, [[0, 58, 10], [0, -52, 16]]);
  b.streu('asche-haufen', 14, -50, 50, -58, 58, 0.9, 1.6, [[0, 58, 10]]);
  b.streu('lava-see', 5, -48, 48, -24, 48, 0.55, 0.9, [[0, 58, 12]]);
  for (const [x, z] of [[-10, 44], [10, 44], [-30, 8], [30, 8], [-10, -22], [10, -22]])
    b.obj('feuer-schale', x, z);
  [[-34, 38], [34, 34], [-38, -2], [38, -24]].forEach(([x, z]) =>
    b.npc('gegner', 'Aschenkultist', x, z, 13, 7));
  [[-22, 12], [24, -20], [-26, -26]].forEach(([x, z]) =>
    b.npc('gegner', 'Glutbestie', x, z, 14, 8));
  b.npc('gegner', 'Lavaelementar', -20, -48, 15, 4);
  b.npc('gegner', 'Lavaelementar', 20, -48, 15, 4);
  b.npc('gegner', 'Aschenfürst Malachar (Finalboss · Loot: Die Aschekrone)', 0, -54, 18, 4);
  // Ausgang zurück ins Aschenreich (nicht in die Oberwelt)
  b.map.portals.push({
    id: 'aschenkern-ausgang', x: 0, z: 58, ry: Math.PI,
    label: 'Zurück ins Aschenreich', toMap: 'aschenreich', toPortal: 'portal-aschenkern',
  });
  b.map.spawn = { x: 0, z: 54, yaw: Math.PI };
  return b.fertig();
}

const DUNGEONS = [eichengruft, spinnenhoehle, mine, tempel, kanalisation,
  eishoehle, salzgrotte, aschenreich, aschenkern];

// ---------- Welt-Erweiterung (idempotent über Präfix v100-) ----------
const NEUE_REGIONEN = ['handelsstadt', 'fischerdorf', 'bergdorf', 'holzfaellerdorf',
  'silbermarkt', 'auenfurt', 'erzweiler', 'fichtenhain']; // alte IDs mit entfernen
const NEUE_FLATTEN = [
  { x: 520, z: -60, r: 95 }, { x: 560, z: 390, r: 72 }, { x: -430, z: 545, r: 66 },
  { x: 170, z: -625, r: 62 }, { x: 665, z: 685, r: 42 }, { x: 660, z: -600, r: 58 },
  { x: 632, z: 352, r: 38 },
];

function weltErweitern(welt) {
  // Alte Strang-C-Einträge entfernen (Wiederholungslauf = gleiches Ergebnis)
  welt.objects = welt.objects.filter((o) => !o.id.startsWith('v100-'));
  welt.npcs = welt.npcs.filter((n) => !n.id.startsWith('v100-'));
  const eigenePortale = ['portal-krypta', 'portal-eichengruft', 'portal-spinnenhoehle',
    'portal-mine', 'portal-tempel', 'portal-kanalisation', 'portal-eishoehle',
    'portal-salzgrotte', 'portal-aschenreich'];
  welt.portals = welt.portals.filter((p) => !p.id.startsWith('v100-')
    && !eigenePortale.includes(p.id));
  welt.paths = (welt.paths ?? []).filter((p) => !p.id.startsWith('v100-'));
  welt.regions = (welt.regions ?? []).filter((r) => !NEUE_REGIONEN.includes(r.id));
  welt.terrain.flatten = (welt.terrain.flatten ?? []).filter(
    (f) => !NEUE_FLATTEN.some((n) => n.x === f.x && n.z === f.z && n.r === f.r));
  welt.terrain.flatten.push(...NEUE_FLATTEN);

  let n = 0;
  const rand = rng(20261228);
  const obj = (type, x, z, ry = 0, s = 1) => welt.objects.push({
    id: `v100-${++n}-${type}`, type, x: r2(x), y: 0, z: r2(z), ry: r2(ry), s: r2(s),
  });
  const npc = (kind, name, x, z, level, patrol = 0, ry = 0) => {
    const e = { id: `v100-npc-${++n}`, kind, name, x: r2(x), z: r2(z), ry: r2(ry), level };
    if (patrol) e.patrol = patrol;
    welt.npcs.push(e);
  };
  const portal = (id, x, z, ry, label, toMap) => welt.portals.push({
    id, x, z, ry: r2(ry), label, toMap, toPortal: `${toMap}-ausgang`,
  });
  const streu = (type, anzahl, cx, cz, rMin, rMax, sMin = 0.9, sMax = 1.3) => {
    for (let i = 0; i < anzahl; i++) {
      const a = rand() * Math.PI * 2;
      const r = rMin + rand() * (rMax - rMin);
      obj(type, cx + Math.sin(a) * r, cz + Math.cos(a) * r,
          rand() * Math.PI * 2, sMin + rand() * (sMax - sMin));
    }
  };
  // Front (+Z lokal) zum Zielpunkt drehen
  const zu = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

  // ===== Handelsstadt Goldmarkt (520,-60) =====
  const SX = 520, SZ = -60;
  obj('brunnen-gross', SX, SZ);
  obj('auktionshaus', SX, SZ - 40, 0);                       // Nordseite, Front zum Platz
  const staende = ['marktstand', 'marktstand-stoff', 'marktstand-gross', 'marktstand',
                   'marktstand-stoff', 'marktstand-gross', 'marktstand', 'marktstand-stoff'];
  staende.forEach((type, i) => {
    const a = (i / staende.length) * Math.PI * 2 + 0.39;
    const x = SX + Math.sin(a) * 17, z = SZ + Math.cos(a) * 17;
    obj(type, x, z, zu(x, z, SX, SZ));
  });
  const stadthaeuser = [
    ['haus2', -34, -30], ['haus-fachwerk-gross', 34, -30], ['haus2', -40, 2],
    ['haus-stein', 40, 2], ['haus-fachwerk-gross', -32, 32], ['haus2', 32, 32],
    ['haus', -12, 42], ['haus', 14, 42], ['haus-stein', -52, -34], ['haus', 52, -34],
  ];
  for (const [type, dx, dz] of stadthaeuser)
    obj(type, SX + dx, SZ + dz, zu(SX + dx, SZ + dz, SX, SZ));
  obj('schmiede', SX + 44, SZ + 26, zu(SX + 44, SZ + 26, SX, SZ));
  obj('lagerhaus', SX - 58, SZ + 18, Math.PI / 2);
  obj('lagerhaus', SX + 58, SZ - 8, -Math.PI / 2);
  obj('tor', SX - 66, SZ, Math.PI / 2);                      // Westtor zur Straße
  for (let i = -3; i <= 3; i++) {
    if (i !== 0) obj('mauer', SX - 66, SZ + i * 8.6, Math.PI / 2);
    obj('mauer', SX + 66, SZ + i * 8.6, Math.PI / 2);
  }
  obj('warenstapel', SX - 48, SZ + 30); obj('warenstapel', SX + 48, SZ + 14, 0.7);
  obj('wimpelkette', SX, SZ - 14); obj('wimpelkette', SX, SZ + 14, Math.PI / 2);
  obj('fahnenmast', SX - 10, SZ - 24); obj('fahnenmast', SX + 10, SZ - 24);
  obj('wegweiser', SX - 60, SZ + 8, -0.6); obj('karren', SX - 44, SZ - 16, 0.9);
  obj('bank', SX - 8, SZ + 8, 0.8); obj('bank', SX + 8, SZ - 8, -2.3);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    obj('laterne-strasse', SX + Math.sin(a) * 24, SZ + Math.cos(a) * 24);
  }
  streu('kiste', 12, SX, SZ, 26, 58, 0.9, 1.2);
  streu('fass', 10, SX, SZ, 26, 58, 0.95, 1.1);
  streu('baum', 14, SX, SZ, 78, 120, 0.9, 1.3);
  streu('busch', 12, SX, SZ, 70, 115, 0.9, 1.3);
  npc('questgeber', 'Gildemeisterin Vera', SX + 6, SZ - 26, 9);
  npc('haendler', 'Auktionatorin Selene (Auktionshaus)', SX, SZ - 30, 8);
  npc('haendler', 'Händler Pius', SX - 4, SZ + 16, 5);
  npc('questgeber', 'Alchemistin Mira', SX - 30, SZ + 24, 7);
  npc('haendler', 'Stoffhändlerin Sibel (Seide 30 Gold)', SX - 14, SZ + 12, 5);
  npc('haendler', 'Gewürzhändler Kaspar (Safran 40 Gold)', SX + 14, SZ + 12, 5);
  npc('haendler', 'Waffenhändler Dorn (Schwert 120 Gold)', SX + 16, SZ - 10, 6);
  npc('questgeber', 'Schmiedemeisterin Odette', SX + 38, SZ + 20, 8);
  npc('haendler', 'Geldwechsler Anselm (Wechselkurs 1:1)', SX - 16, SZ - 10, 6);
  npc('haendler', 'Pferdehändler Jorin', SX - 38, SZ + 26, 5);
  npc('haendler', 'Kräuterfrau Tilda (Heiltrank 25 Gold)', SX + 4, SZ + 18, 5);
  npc('wache', 'Hauptmann Severin', SX - 58, SZ, 9, 6);
  npc('questgeber', 'Bergführerin Talia', SX - 56, SZ + 8, 8);
  npc('wache', 'Marktwache Sanna', SX + 58, SZ + 4, 8, 8);
  npc('gegner', 'Diebin Lene (Boss · Loot: Gildensiegel)', SX - 52, SZ + 26, 11, 5);
  npc('gegner', 'Aschenkultist', SX - 46, SZ + 32, 9, 6);
  npc('gegner', 'Aschenkultist', SX + 50, SZ + 22, 9, 6);
  npc('gegner', 'Aschenkultist', SX + 54, SZ - 18, 9, 6);
  npc('haendler', 'Bürgerin Tale', SX - 24, SZ + 20, 2, 6);
  npc('haendler', 'Bürger Janus', SX + 26, SZ - 20, 2, 6);
  npc('tier', 'Stadtkatze', SX + 9, SZ + 6, 1, 6);
  npc('tier', 'Pferd', SX - 42, SZ + 32, 2, 4);

  // ===== Fischerdorf Seebrück (170,-625), Ostufer der Salzach =====
  const AX = 170, AZ = -625;
  obj('brunnen-klein', AX, AZ);
  [['haus-klein', -16, -14], ['haus-klein', 16, -12], ['haus-holzhuette', -18, 12],
   ['haus-klein', 18, 14], ['haus-holzhuette', 2, 24], ['haus-klein', -30, 0],
  ].forEach(([type, dx, dz]) => obj(type, AX + dx, AZ + dz, zu(AX + dx, AZ + dz, AX, AZ)));
  obj('marktstand-fisch', AX - 8, AZ + 6, -Math.PI / 2);
  obj('steg', AX - 62, AZ + 14, Math.PI / 2);                // Stege zum Fluss
  obj('steg', AX - 62, AZ - 16, Math.PI / 2);
  obj('boot', AX - 82, AZ + 20, 0.4); obj('boot', AX - 84, AZ - 8, -0.3);
  obj('boot', AX - 78, AZ - 26, 0.9);
  obj('netzgestell', AX - 34, AZ + 18, 0.5); obj('fischgestell', AX - 30, AZ - 20, -0.4);
  obj('lagerfeuer', AX + 10, AZ - 4); obj('karren', AX + 26, AZ + 4, 1.8);
  obj('wegweiser', AX - 44, AZ + 2, 1.2);
  streu('kiste', 8, AX, AZ, 12, 40, 0.9, 1.15);
  streu('fass', 8, AX, AZ, 12, 40, 0.95, 1.1);
  streu('schilf', 14, AX - 70, AZ, 8, 46, 0.9, 1.4);
  streu('baum', 10, AX, AZ, 48, 85, 0.9, 1.25);
  npc('questgeber', 'Fischerin Alva', AX - 52, AZ + 14, 6);
  npc('haendler', 'Fischhändlerin Rieke (Forelle 8 Gold)', AX - 12, AZ + 2, 4);
  npc('haendler', 'Bootsbauer Fiete', AX - 40, AZ - 12, 5);
  npc('haendler', 'Netzmacher Joris', AX - 30, AZ + 14, 4);
  npc('questgeber', 'Kind Mila', AX + 6, AZ + 12, 1, 5);
  npc('tier', 'Möwe', AX - 60, AZ + 24, 1, 9);
  npc('tier', 'Hofkatze', AX + 12, AZ - 10, 1, 5);

  // ===== Bergdorf Steinfall (560,390) =====
  const EX = 560, EZ = 390;
  obj('brunnen-klein', EX, EZ);
  [['haus-stein', -20, -16], ['haus-stein', 20, -14], ['haus-klein', -24, 12],
   ['haus-klein', 24, 14], ['haus-stein', 0, 28],
  ].forEach(([type, dx, dz]) => obj(type, EX + dx, EZ + dz, zu(EX + dx, EZ + dz, EX, EZ)));
  obj('schmiede', EX + 34, EZ - 2, -Math.PI / 2);
  obj('lagerhaus', EX - 38, EZ - 24, 0.5);
  obj('karren', EX + 14, EZ + 20, 2.4); obj('karren', EX + 44, EZ - 22, 0.8);
  obj('wegweiser', EX + 30, EZ - 26, -0.8);
  obj('erz-ader', EX + 48, EZ - 34, -2.2); obj('erz-ader', EX - 44, EZ - 36, 2.6);
  obj('klippe', EX - 30, EZ - 52, 0.3, 1.3); obj('klippe', EX + 16, EZ - 56, 1.1, 1.5);
  obj('klippe', EX + 56, EZ - 44, 2.0, 1.2);
  streu('kiste', 9, EX, EZ, 14, 44, 0.9, 1.2);
  streu('fass', 6, EX, EZ, 14, 44, 0.95, 1.1);
  streu('fels', 14, EX, EZ, 46, 90, 0.8, 1.6);
  streu('kiefer', 16, EX, EZ, 52, 105, 0.9, 1.3);
  npc('haendler', 'Schmiedin Brunhild', EX + 28, EZ + 2, 8);
  npc('haendler', 'Erzhändler Veit (Silbererz 35 Gold)', EX + 8, EZ - 8, 6);
  npc('questgeber', 'Bergmann Kolja', EX + 42, EZ - 24, 7);
  npc('questgeber', 'Älteste Hilda', EX - 6, EZ + 10, 6);
  npc('haendler', 'Bergfrau Alke', EX + 40, EZ - 26, 5, 6);
  npc('wache', 'Dorfwache Hartwig', EX, EZ + 16, 7, 7);
  npc('tier', 'Ziege', EX - 26, EZ + 22, 1, 6);
  npc('tier', 'Ziege', EX + 30, EZ + 24, 1, 6);

  // ===== Holzfällerlager Fichtenhain (-430,545) =====
  const FX = -430, FZ = 545;
  obj('saegewerk', FX, FZ - 22, 0);
  [['haus-holzhuette', -26, 6], ['haus-holzhuette', 26, 4], ['haus-holzhuette', -14, 26],
  ].forEach(([type, dx, dz]) => obj(type, FX + dx, FZ + dz, zu(FX + dx, FZ + dz, FX, FZ)));
  obj('zelt', FX + 18, FZ + 24, -2.4); obj('zelt', FX - 32, FZ - 16, 1.1);
  obj('lagerfeuer', FX, FZ + 8); obj('karren', FX + 12, FZ - 6, 0.6);
  obj('wegweiser', FX + 34, FZ + 12, 1.4);
  streu('baumstumpf', 14, FX, FZ, 30, 80, 0.9, 1.3);
  streu('kiefer', 26, FX, FZ, 44, 110, 0.95, 1.4);
  streu('tanne', 18, FX, FZ, 44, 110, 0.95, 1.35);
  streu('kiste', 6, FX, FZ, 14, 36, 0.9, 1.15);
  streu('fass', 5, FX, FZ, 14, 36, 0.95, 1.1);
  npc('questgeber', 'Holzfäller Bertram', FX + 4, FZ - 12, 7);
  npc('haendler', 'Holzhändler Eike (Eichenbalken 18 Gold)', FX - 8, FZ + 14, 5);
  npc('haendler', 'Sägemüllerin Ida', FX - 6, FZ - 16, 5);
  npc('haendler', 'Holzfällerin Wiebke', FX + 22, FZ + 14, 5, 7);
  npc('questgeber', 'Jägerin Fenna', FX - 24, FZ + 18, 6);
  npc('tier', 'Hofhund', FX + 8, FZ + 16, 1, 6);

  // ===== Dungeon-Eingänge in der Welt =====
  // Eichengruft am Steinkreis im Eichenwald (-110,490)
  obj('hoehle-eingang', -128, 476, 2.2, 1.15);
  portal('portal-eichengruft', -122, 480, 2.2, 'Eichengruft betreten', 'eichengruft');
  obj('sarkophag', -116, 472, 0.4); obj('grabstein', -120, 486, -0.3);
  obj('fackelstaender', -118, 476); obj('fackelstaender', -126, 484);
  obj('wegweiser', -104, 484, 2.6);
  // Friedhof bleibt Deko (Kapelle/Grabmal Bestand)
  obj('sarkophag', -171, -290, 0.4); obj('fackelstaender', -186, -296);
  obj('fackelstaender', -174, -296);
  // Spinnenhöhle am vorhandenen Höhleneingang (-210,500, ry 1,2)
  portal('portal-spinnenhoehle', -203, 503, 1.2, 'Spinnenhöhle betreten', 'spinnenhoehle');
  obj('spinnennetz', -197, 510, 0.8, 1.2); obj('knochen-haufen', -200, 496, 0, 1.1);
  // Mine östlich von Steinfall
  obj('hoehle-eingang', 638, 348, -2.2, 1.25);
  portal('portal-mine', 632, 344, -2.2, 'Silbermine betreten', 'mine');
  obj('klippe', 648, 332, 0.7, 1.35); obj('klippe', 652, 364, 1.9, 1.2);
  obj('klippe', 630, 330, 2.8, 1.1);
  obj('erz-ader', 622, 356, -1.4); obj('karren', 618, 340, 2.2);
  obj('kiste', 624, 334, 0.5); obj('fackelstaender', 628, 338);
  // Tempel an der Ruine (300,-180)
  portal('portal-tempel', 300, -161, 0.5, 'Versunkenen Tempel betreten', 'tempel');
  obj('feuer-schale', 293, -164); obj('feuer-schale', 307, -164);
  obj('knochen-haufen', 296, -156, 0, 1.2);
  // Kanalisation in Grauwacht (südöstliche Mauer)
  obj('kanal-einstieg', 27, -45);
  portal('portal-kanalisation', 27, -45, 0, 'Kanalisation betreten', 'kanalisation');
  obj('fass', 23.5, -48); obj('kiste', 30.5, -48.5, 0.4);
  // Eishöhle im Nordosten
  obj('hoehle-eingang', 672, 692, -2.6, 1.3);
  portal('portal-eishoehle', 668, 686, -2.6, 'Eishöhle betreten', 'eishoehle');
  obj('eis-kristall', 660, 694, 0, 1.5); obj('eis-kristall', 678, 680, 1, 1.2);
  obj('eis-kristall', 656, 680, 2, 1.0); obj('eis-kristall', 684, 698, 0.5, 1.7);
  obj('klippe', 688, 706, 0.9, 1.4); obj('klippe', 650, 706, 2.2, 1.25);
  streu('tanne', 12, 665, 685, 34, 80, 0.95, 1.35);
  streu('eis-kristall', 8, 665, 685, 26, 70, 0.7, 1.3);
  // Aschenreich-Eingang im Südosten (Vulkanbogen)
  obj('felsbogen', 660, -602, 0.6, 1.35);
  portal('portal-aschenreich', 660, -596, 0.6, 'Aschenreich betreten', 'aschenreich');
  obj('obsidian-fels', 648, -608, 0.4, 1.5); obj('obsidian-fels', 672, -610, 2.1, 1.7);
  obj('obsidian-fels', 642, -592, 1.2, 1.1); obj('obsidian-fels', 678, -594, 0.2, 1.2);
  obj('lava-see', 640, -618, 0, 0.85); obj('lava-see', 684, -622, 1, 0.7);
  obj('feuer-schale', 653, -594); obj('feuer-schale', 667, -594);
  obj('klippe', 636, -628, 0.5, 1.6); obj('klippe', 662, -636, 1.4, 1.8);
  obj('klippe', 688, -630, 2.4, 1.5);
  streu('obsidian-fels', 16, 660, -600, 36, 95, 0.8, 1.7);
  streu('asche-haufen', 12, 660, -600, 30, 90, 0.9, 1.6);
  streu('toter-baum', 8, 660, -600, 40, 95, 0.9, 1.3);
  npc('gegner', 'Glutgeist', 648, -582, 11, 9);
  npc('gegner', 'Glutbestie', 676, -580, 11, 10);
  // Salzgrotte unter der Salzbucht (östlich der Salzpfannen)
  obj('hoehle-eingang', 130, -561, -Math.PI / 2, 1.2);
  portal('portal-salzgrotte', 123, -561, -Math.PI / 2, 'Salzgrotte betreten', 'salzgrotte');
  obj('salzberg', 122, -574, 0.5, 1.1); obj('eis-kristall', 120, -550, 1, 1.0);
  obj('fackelstaender', 120, -554); obj('fackelstaender', 120, -568);

  // Brücken über die Salzach (Oststraße + Auenfurt)
  obj('bruecke', 201, -20, Math.PI / 2, 1.25);
  obj('bruecke', 78, -615, Math.PI / 2, 1.15);

  // ===== Regionen + Wege =====
  welt.regions.push(
    { id: 'handelsstadt', name: 'Goldmarkt', art: 'stadt', x: SX, z: SZ + 22, yaw: Math.PI, r: 175,
      beschreibung: 'Handelsstadt im Osten: großer Markt, Auktionshaus, Lagerhäuser und Händler für alles.' },
    { id: 'fischerdorf', name: 'Seebrück', art: 'gebiet', x: AX - 6, z: AZ, yaw: Math.PI, r: 150,
      beschreibung: 'Fischerdorf am Ostufer der Salzach: Stege, Boote, Netze und frischer Fisch.' },
    { id: 'bergdorf', name: 'Steinfall', art: 'gebiet', x: EX, z: EZ + 18, yaw: Math.PI, r: 160,
      beschreibung: 'Bergdorf mit Schmiede und Erzhändler. Östlich liegt die Silbermine – Banditen inklusive.' },
    { id: 'holzfaellerdorf', name: 'Fichtenhain', art: 'gebiet', x: FX, z: FZ + 16, yaw: Math.PI, r: 160,
      beschreibung: 'Holzfällerlager mit Sägewerk tief im Westwald.' },
  );
  const weg = (id, name, kind, width, points) => welt.paths.push({
    id: `v100-${id}`, name, kind, width,
    points: points.map(([x, z]) => ({ x, z })),
  });
  weg('weg-silbermarkt', 'Oststraße nach Goldmarkt', 'pflaster', 4.6,
      [[52, 0], [120, -8], [201, -20], [300, -38], [420, -52], [452, -58]]);
  weg('weg-erzweiler', 'Bergstraße nach Steinfall', 'weg', 4.0,
      [[520, -16], [545, 120], [535, 260], [552, 368]]);
  weg('weg-mine', 'Minenpfad', 'sandweg', 2.8,
      [[586, 374], [610, 360], [628, 348]]);
  weg('weg-fichtenhain', 'Holzfällerweg', 'weg', 3.8,
      [[-6, 470], [-140, 505], [-280, 530], [-396, 544]]);
  weg('weg-auenfurt', 'Fischerweg nach Seebrück', 'weg', 3.8,
      [[28, -598], [78, -615], [128, -622], [158, -625]]);
  weg('weg-eishoehle', 'Frostpfad zur Eishöhle', 'sandweg', 2.8,
      [[568, 428], [612, 540], [648, 638], [664, 680]]);
  weg('weg-aschenreich', 'Aschepfad', 'sandweg', 3.2,
      [[548, -112], [600, -300], [638, -478], [654, -578]]);
  weg('weg-friedhof', 'Friedhofsweg', 'weg', 3.2,
      [[-16, -185], [-90, -225], [-150, -262], [-174, -286]]);
  weg('weg-spinnenhoehle', 'Höhlenpfad', 'sandweg', 2.6,
      [[-6, 470], [-92, 488], [-182, 500], [-200, 503]]);
  weg('weg-tempel', 'Ruinenpfad', 'weg', 3.2,
      [[165, -215], [235, -195], [294, -166]]);
  weg('weg-eichengruft', 'Gruftpfad', 'sandweg', 2.6,
      [[-92, 488], [-108, 484], [-120, 481]]);
  weg('weg-salzgrotte', 'Salzpfad', 'sandweg', 2.8,
      [[45, -600], [92, -614], [116, -588], [121, -568]]);
  return welt;
}

// ---------- Hauptlauf ----------
const backup = join(tmpdir(), `auralis-neu-welt-backup-${Date.now()}.json`);
copyFileSync(join(mapsDir, 'welt.json'), backup);
console.log(`Backup: ${backup}`);

// Migration: Krypta wurde per Vertrag zur Eichengruft
if (existsSync(join(mapsDir, 'krypta.json'))) unlinkSync(join(mapsDir, 'krypta.json'));
for (const bau of DUNGEONS) {
  const map = bau();
  writeFileSync(join(mapsDir, `${map.id}.json`), JSON.stringify(map, null, 1) + '\n');
  console.log(`${map.id}: ${map.objects.length} Objekte, ${map.npcs.length} NPCs, ${map.portals.length} Portal`);
}
const welt = JSON.parse(readFileSync(join(mapsDir, 'welt.json'), 'utf8'));
const vorher = { o: welt.objects.length, n: welt.npcs.length, p: welt.portals.length };
weltErweitern(welt);
writeFileSync(join(mapsDir, 'welt.json'), JSON.stringify(welt, null, 1) + '\n');
console.log(`welt: Objekte ${vorher.o} -> ${welt.objects.length}, `
  + `NPCs ${vorher.n} -> ${welt.npcs.length}, Portale ${vorher.p} -> ${welt.portals.length}, `
  + `Regionen ${welt.regions.length}, Wege ${welt.paths.length}`);
