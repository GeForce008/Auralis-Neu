// Auralis Neu – UI (deutsch): Hauptmenü, HUD, Quest-Tracker klein links,
// Minimap, Perf-Overlay, Debug-Log, Dialog, Inventar, Admin, ESC-Menü,
// Gebiete-Menü (M), Tag/Nacht- + Wetter-Auswahl, Lautstärke (v0.4.0: eine Welt).
// Quest-Meldungen erscheinen klein links, nie Bildschirmmitte.

import { logLines, onLog } from '../engine/log';
import type { WetterArt, ZeitPreset } from '../engine/wetter';

export interface GebietInfo {
  id: string;
  name: string;
  icon: string;
  beschreibung: string;
}

export interface HudCallbacks {
  onPlay: () => void;
  onResume: () => void;
  onMainMenu: () => void;
  onDialogClose: () => void;
  onTeleport: (label: string, x: number, z: number) => void;
  onToggleFly: () => void;
  onTravel: (mapId: string) => void;
  onGebieteClose: () => void;
  onZeitPreset: (preset: ZeitPreset) => void;
  onWetter: (wetter: WetterArt) => void;
  onLautstaerke: (wert: number) => void;
  onStumm: (stumm: boolean) => void;
}

const ZEIT_OPTIONEN: [ZeitPreset, string][] = [
  ['morgen', '🌅 Morgen'], ['mittag', '☀ Mittag'], ['abend', '🌇 Abend'],
  ['nacht', '🌙 Nacht'], ['auto', '▶ Automatik'],
];
const WETTER_OPTIONEN: [WetterArt, string][] = [
  ['klar', '☀ Klar'], ['bewoelkt', '☁ Bewölkt'], ['regen', '🌧 Regen'], ['nebel', '🌫 Nebel'],
];

export interface MinimapDot { x: number; z: number; color: string; r?: number }

function el(tag: string, cls: string, parent: HTMLElement, html = ''): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export class Hud {
  private root: HTMLElement;
  private cb: HudCallbacks;
  private hpFill!: HTMLElement; private hpText!: HTMLElement;
  private xpFill!: HTMLElement; private levelText!: HTMLElement;
  private goldText!: HTMLElement; private coordsText!: HTMLElement;
  private wetterText!: HTMLElement;
  private questBox!: HTMLElement; private questTitle!: HTMLElement; private questText!: HTMLElement;
  private toasts!: HTMLElement;
  private perfBox!: HTMLElement;
  private logBox!: HTMLElement; private logBody!: HTMLElement;
  private dialogBox!: HTMLElement; private dialogName!: HTMLElement; private dialogText!: HTMLElement;
  private invBox!: HTMLElement; private invBody!: HTMLElement;
  private adminBox!: HTMLElement; private adminInfo!: HTMLElement;
  private adminSpots!: HTMLElement;
  private promptBox!: HTMLElement;
  private mouseHint!: HTMLElement;
  private menuBox!: HTMLElement; private escBox!: HTMLElement;
  private gebieteBox!: HTMLElement; private gebieteListe!: HTMLElement;
  private zeitButtons: { preset: ZeitPreset; btn: HTMLButtonElement }[] = [];
  private wetterButtons: { wetter: WetterArt; btn: HTMLButtonElement }[] = [];
  private lautstaerkeRegler!: HTMLInputElement;
  private stummBtn!: HTMLButtonElement;
  private loadingBox!: HTMLElement; private loadBar!: HTMLElement; private loadText!: HTMLElement;
  private errorBox!: HTMLElement;
  private minimap!: HTMLCanvasElement;
  /** Platz für die Login-Box im Hauptmenü (wird von main.ts gefüllt). */
  menuLoginSlot!: HTMLElement;
  dialogOpen = false;
  inventoryOpen = false;
  adminOpen = false;
  escOpen = false;
  logOpen = false;
  gebieteOpen = false;

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
    this.build();
    onLog((line) => {
      const div = document.createElement('div');
      div.className = `log-${line.level}`;
      div.textContent = `${line.time} ${line.text}`;
      this.logBody.appendChild(div);
      while (this.logBody.children.length > 80) this.logBody.firstChild?.remove();
      this.logBody.scrollTop = this.logBody.scrollHeight;
    });
    for (const line of logLines) {
      const div = document.createElement('div');
      div.className = `log-${line.level}`;
      div.textContent = `${line.time} ${line.text}`;
      this.logBody.appendChild(div);
    }
  }

  /** Zeit-Auswahl (Morgen/Mittag/Abend/Nacht/Automatik) in ein Panel bauen. */
  private zeitReihe(parent: HTMLElement): void {
    el('div', 'admin-label', parent, 'Tageszeit:');
    const reihe = el('div', 'option-row', parent);
    for (const [preset, label] of ZEIT_OPTIONEN) {
      const b = el('button', 'btn small option', reihe, label) as HTMLButtonElement;
      b.onclick = () => {
        for (const z of this.zeitButtons) z.btn.classList.toggle('active', z.preset === preset);
        this.cb.onZeitPreset(preset);
      };
      this.zeitButtons.push({ preset, btn: b });
    }
  }

  /** Wetter-Auswahl (Klar/Bewölkt/Regen/Nebel) in ein Panel bauen. */
  private wetterReihe(parent: HTMLElement): void {
    el('div', 'admin-label', parent, 'Wetter:');
    const reihe = el('div', 'option-row', parent);
    for (const [wetter, label] of WETTER_OPTIONEN) {
      const b = el('button', 'btn small option', reihe, label) as HTMLButtonElement;
      b.onclick = () => this.cb.onWetter(wetter);
      this.wetterButtons.push({ wetter, btn: b });
    }
  }

  private build(): void {
    const r = this.root;
    // HUD links oben
    const hud = el('div', 'hud', r);
    const bars = el('div', 'bars', hud);
    const hp = el('div', 'bar hp', bars);
    this.hpFill = el('div', 'fill', hp);
    this.hpText = el('span', 'bar-text', hp, '100 / 100');
    const xp = el('div', 'bar xp', bars);
    this.xpFill = el('div', 'fill', xp);
    this.levelText = el('span', 'bar-text', xp, 'Stufe 1');
    const meta = el('div', 'hud-meta', hud);
    this.goldText = el('span', 'gold', meta, '🪙 0');
    this.coordsText = el('span', 'coords', meta, '0, 0');
    this.wetterText = el('span', 'wetter-text', meta, '🕐 --:--');

    // Quest-Tracker klein links
    this.questBox = el('div', 'quest-tracker', r);
    this.questTitle = el('div', 'quest-title', this.questBox, 'Quest');
    this.questText = el('div', 'quest-text', this.questBox, '');
    this.toasts = el('div', 'toasts', r);

    // Minimap rechts oben + Perf darunter
    const right = el('div', 'right-stack', r);
    this.minimap = document.createElement('canvas');
    this.minimap.width = 148; this.minimap.height = 148;
    this.minimap.className = 'minimap';
    right.appendChild(this.minimap);
    this.perfBox = el('div', 'perf', right, 'PERF …');

    this.promptBox = el('div', 'prompt hidden', r);
    el('div', 'crosshair', r, '·');

    // Debug-Log
    this.logBox = el('div', 'log-panel hidden', r);
    el('div', 'panel-title', this.logBox, 'Debug-Log (L)');
    this.logBody = el('div', 'log-body', this.logBox);

    // Dialog
    this.dialogBox = el('div', 'dialog hidden', r);
    this.dialogName = el('div', 'dialog-name', this.dialogBox);
    this.dialogText = el('div', 'dialog-text', this.dialogBox);
    const dlgBtn = el('button', 'btn', this.dialogBox, 'Weiter (E)') as HTMLButtonElement;
    dlgBtn.onclick = () => this.cb.onDialogClose();

    // Inventar
    this.invBox = el('div', 'panel inventory hidden', r);
    el('div', 'panel-title', this.invBox, 'Inventar (I)');
    this.invBody = el('div', 'inv-body', this.invBox);

    // Admin
    this.adminBox = el('div', 'panel admin hidden', r);
    el('div', 'panel-title', this.adminBox, 'Admin (F1)');
    this.adminInfo = el('div', 'admin-info', this.adminBox);
    const flyBtn = el('button', 'btn small', this.adminBox, 'Fliegen an/aus (F)') as HTMLButtonElement;
    flyBtn.onclick = () => this.cb.onToggleFly();
    const gebieteBtn = el('button', 'btn small', this.adminBox, '🗺 Gebiete (M)') as HTMLButtonElement;
    gebieteBtn.onclick = () => this.showGebiete(true);
    el('div', 'admin-label', this.adminBox, 'Teleport:');
    // Spots setzt main.ts je Map (setAdminSpots) – Marktplatz nur Grauwacht.
    this.adminSpots = el('div', 'admin-spots', this.adminBox);
    this.zeitReihe(this.adminBox);
    this.wetterReihe(this.adminBox);

    // Hauptmenü
    this.menuBox = el('div', 'menu', r);
    el('div', 'menu-title', this.menuBox, 'AURALIS');
    el('div', 'menu-sub', this.menuBox, 'v0.4.0 – Eine Welt: Grauwacht · Eichenwald · Salzbucht');
    const play = el('button', 'btn big', this.menuBox, '▶ Spielen') as HTMLButtonElement;
    play.onclick = () => this.cb.onPlay();
    const gebieteMenu = el('button', 'btn big', this.menuBox, '🗺 Gebiete (M)') as HTMLButtonElement;
    gebieteMenu.onclick = () => this.showGebiete(true);
    const editor = el('a', 'btn big link', this.menuBox, '🛠 Editor öffnen') as HTMLAnchorElement;
    editor.href = 'editor.html';
    this.menuLoginSlot = el('div', 'menu-login-slot', this.menuBox);
    el('div', 'controls', this.menuBox, `
      <b>Steuerung</b><br>
      WASD laufen · Maus Kamera (Klick fängt die Maus) · Rad Zoom<br>
      <b>F7 = Maus frei/fangen</b> · Shift Sprint · Leertaste Springen<br>
      Linksklick Schwertschlag · E Sprechen / Portal · Q Heiltrank<br>
      I Inventar · M Gebiete · N Zeit · L Log · F1 Admin · ESC Menü`);

    // ESC-Menü: Weiter, Gebiete, Tageszeit, Wetter, Lautstärke, Hauptmenü
    this.escBox = el('div', 'menu hidden', r);
    el('div', 'menu-title small-title', this.escBox, 'Pause');
    el('div', 'menu-sub small-sub', this.escBox, 'v0.4.0 – Eine Welt');
    const resume = el('button', 'btn big', this.escBox, 'Weiter spielen') as HTMLButtonElement;
    resume.onclick = () => this.cb.onResume();
    const gebieteEsc = el('button', 'btn big', this.escBox, '🗺 Gebiete (M)') as HTMLButtonElement;
    gebieteEsc.onclick = () => { this.showEsc(false); this.showGebiete(true); };
    const escOptionen = el('div', 'esc-optionen', this.escBox);
    this.zeitReihe(escOptionen);
    this.wetterReihe(escOptionen);
    el('div', 'admin-label', escOptionen, 'Lautstärke:');
    const lautReihe = el('div', 'laut-reihe', escOptionen);
    this.lautstaerkeRegler = document.createElement('input');
    this.lautstaerkeRegler.type = 'range';
    this.lautstaerkeRegler.min = '0';
    this.lautstaerkeRegler.max = '100';
    this.lautstaerkeRegler.value = '80';
    this.lautstaerkeRegler.className = 'laut-regler';
    this.lautstaerkeRegler.oninput = () =>
      this.cb.onLautstaerke(Number(this.lautstaerkeRegler.value) / 100);
    lautReihe.appendChild(this.lautstaerkeRegler);
    this.stummBtn = el('button', 'btn small option', lautReihe, '🔊 Ton an') as HTMLButtonElement;
    this.stummBtn.onclick = () => this.cb.onStumm(this.stummBtn.dataset.stumm !== '1');
    const toMenu = el('button', 'btn big', this.escBox, 'Hauptmenü') as HTMLButtonElement;
    toMenu.onclick = () => this.cb.onMainMenu();

    // Gebiete-Menü (Taste M): Reisepunkte mit Beschreibung
    this.gebieteBox = el('div', 'panel gebiete hidden', r);
    el('div', 'panel-title', this.gebieteBox, '🗺 Gebiete – wohin reisen?');
    this.gebieteListe = el('div', 'gebiete-liste', this.gebieteBox);
    el('div', 'gebiete-hinweis', this.gebieteBox,
      'Alles liegt in einer Welt – du kannst überall zu Fuß hin. Reisepunkte bringen dich nur schneller ans Ziel.');
    const gebieteClose = el('button', 'btn small', this.gebieteBox, 'Schließen (M)') as HTMLButtonElement;
    gebieteClose.onclick = () => { this.showGebiete(false); this.cb.onGebieteClose(); };

    this.mouseHint = el('div', 'mouse-hint hidden', r, '🖱 F7 = Maus frei/fangen');

    // Laden + Fehler
    this.loadingBox = el('div', 'loading hidden', r);
    el('div', 'loading-title', this.loadingBox, 'AURALIS lädt …');
    const track = el('div', 'load-track', this.loadingBox);
    this.loadBar = el('div', 'load-bar', track);
    this.loadText = el('div', 'load-text', this.loadingBox, '');
    this.errorBox = el('div', 'error-box hidden', r);
  }

  // ---------- Updates ----------
  setStats(hp: number, maxHp: number, xp: number, xpNext: number, level: number, gold: number): void {
    this.hpFill.style.width = `${Math.max(0, (hp / maxHp) * 100)}%`;
    this.hpText.textContent = `${Math.ceil(hp)} / ${maxHp}`;
    this.xpFill.style.width = `${Math.min(100, (xp / xpNext) * 100)}%`;
    this.levelText.textContent = `Stufe ${level} · ${xp}/${xpNext} XP`;
    this.goldText.textContent = `🪙 ${gold}`;
  }
  setCoords(x: number, y: number, z: number, mapName: string): void {
    this.coordsText.textContent = `${mapName} · ${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}`;
  }
  setWetterText(text: string): void { this.wetterText.textContent = text; }
  /** Aktive Zeit-/Wetter-Auswahl in ESC- und Admin-Panel markieren. */
  setWetterState(automatik: boolean, wetter: WetterArt): void {
    // Automatik markieren; gewähltes Preset bleibt markiert (Klick oben).
    if (automatik) {
      for (const { preset, btn } of this.zeitButtons) {
        btn.classList.toggle('active', preset === 'auto');
      }
    }
    for (const { wetter: w, btn } of this.wetterButtons) {
      btn.classList.toggle('active', w === wetter);
    }
  }
  setSoundState(lautstaerke: number, stumm: boolean): void {
    this.lautstaerkeRegler.value = String(Math.round(lautstaerke * 100));
    this.stummBtn.dataset.stumm = stumm ? '1' : '0';
    this.stummBtn.textContent = stumm ? '🔇 Stumm' : '🔊 Ton an';
    this.stummBtn.classList.toggle('active', stumm);
  }
  /** Teleport-Spots je Map (main.ts entscheidet, was sinnvoll ist). */
  setAdminSpots(spots: [string, number, number][]): void {
    this.adminSpots.innerHTML = '';
    for (const [label, x, z] of spots) {
      const b = el('button', 'btn small', this.adminSpots, label) as HTMLButtonElement;
      b.onclick = () => this.cb.onTeleport(label, x, z);
    }
  }
  /** Gebiete-Liste neu aufbauen, aktuelles Gebiet markiert. */
  setGebiete(gebiete: GebietInfo[], aktuelleId: string | null): void {
    this.gebieteListe.innerHTML = '';
    for (const g of gebiete) {
      const hier = g.id === aktuelleId;
      const b = el('button', `btn gebiet${hier ? ' hier' : ''}`, this.gebieteListe) as HTMLButtonElement;
      const kopf = el('span', 'gebiet-kopf', b,
        `${g.icon} ${g.name}${hier ? ' · 📍 du bist hier' : ''}`);
      kopf.setAttribute('aria-current', hier ? 'true' : 'false');
      el('span', 'gebiet-text', b, g.beschreibung);
      b.onclick = () => this.cb.onTravel(g.id);
    }
  }
  setQuest(title: string, text: string): void {
    this.questTitle.textContent = title;
    this.questText.textContent = text;
    this.questBox.style.display = text ? '' : 'none';
  }
  toast(text: string): void {
    const t = el('div', 'toast', this.toasts, text);
    window.setTimeout(() => t.classList.add('fade'), 4200);
    window.setTimeout(() => t.remove(), 5200);
    while (this.toasts.children.length > 5) this.toasts.firstChild?.remove();
  }
  setPerf(html: string): void { this.perfBox.innerHTML = html; }
  /** Kleiner Maus-Hinweis unten (Pointer Lock, F7). */
  setMouseHint(text: string | null): void {
    if (text) { this.mouseHint.textContent = text; this.mouseHint.classList.remove('hidden'); }
    else this.mouseHint.classList.add('hidden');
  }
  setPrompt(text: string | null): void {
    if (text) { this.promptBox.textContent = text; this.promptBox.classList.remove('hidden'); }
    else this.promptBox.classList.add('hidden');
  }
  drawMinimap(mapSize: number, player: { x: number; z: number; yaw: number },
              dots: MinimapDot[],
              lines: { points: { x: number; z: number }[]; color: string; width: number }[] = [],
              labels: { x: number; z: number; text: string }[] = []): void {
    const ctx = this.minimap.getContext('2d')!;
    const S = 148;
    // Große Welt: lokales Fenster (460 m) um den Spieler statt alles winzig
    const view = mapSize > 600 ? 460 : mapSize;
    const cx = Math.max(-mapSize / 2 + view / 2, Math.min(mapSize / 2 - view / 2, player.x));
    const cz = Math.max(-mapSize / 2 + view / 2, Math.min(mapSize / 2 - view / 2, player.z));
    const px = (x: number) => ((x - (cx - view / 2)) / view) * S;
    const pz = (z: number) => ((z - (cz - view / 2)) / view) * S;
    ctx.fillStyle = 'rgba(24,34,26,0.88)';
    ctx.fillRect(0, 0, S, S);
    for (const line of lines) {
      ctx.strokeStyle = line.color;
      ctx.lineWidth = Math.max(1, (line.width / view) * S);
      ctx.beginPath();
      line.points.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(px(pt.x), pz(pt.z)); else ctx.lineTo(px(pt.x), pz(pt.z));
      });
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.font = 'bold 10px system-ui';
    for (const l of labels) {
      const x = px(l.x), z = pz(l.z);
      if (x < -30 || x > S + 30 || z < 0 || z > S) continue;
      ctx.fillStyle = 'rgba(255,215,94,0.9)';
      ctx.fillText(l.text, x - ctx.measureText(l.text).width / 2, z);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
    for (const d of dots) {
      const x = px(d.x), z = pz(d.z);
      if (x < 0 || x > S || z < 0 || z > S) continue;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(x, z, d.r ?? 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const x = px(player.x), z = pz(player.z);
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.moveTo(x + fx * 7, z + fz * 7);
    ctx.lineTo(x - fz * 4 - fx * 4, z + fx * 4 - fz * 4);
    ctx.lineTo(x + fz * 4 - fx * 4, z - fx * 4 - fz * 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 11px system-ui';
    ctx.fillText('N', S / 2 - 4, 13);
  }

  // ---------- Panels ----------
  showMenu(show: boolean): void { this.menuBox.classList.toggle('hidden', !show); }
  showEsc(show: boolean): void { this.escOpen = show; this.escBox.classList.toggle('hidden', !show); }
  showGebiete(show: boolean): void {
    this.gebieteOpen = show;
    this.gebieteBox.classList.toggle('hidden', !show);
  }
  toggleGebiete(): void { this.showGebiete(!this.gebieteOpen); }
  toggleLog(): void { this.logOpen = !this.logOpen; this.logBox.classList.toggle('hidden', !this.logOpen); }
  showDialog(name: string, text: string): void {
    this.dialogOpen = true;
    this.dialogName.textContent = name;
    this.dialogText.textContent = text;
    this.dialogBox.classList.remove('hidden');
  }
  hideDialog(): void { this.dialogOpen = false; this.dialogBox.classList.add('hidden'); }
  toggleInventory(items: { name: string; count: number; hint: string }[], gold: number): void {
    this.inventoryOpen = !this.inventoryOpen;
    if (this.inventoryOpen) {
      this.invBody.innerHTML = items.map((i) =>
        `<div class="inv-row"><span>${i.name}</span><b>× ${i.count}</b><small>${i.hint}</small></div>`).join('')
        + `<div class="inv-row gold-row"><span>Gold</span><b>${gold}</b><small></small></div>`;
    }
    this.invBox.classList.toggle('hidden', !this.inventoryOpen);
  }
  toggleAdmin(info: string): void {
    this.adminOpen = !this.adminOpen;
    this.adminInfo.textContent = info;
    this.adminBox.classList.toggle('hidden', !this.adminOpen);
  }
  setAdminInfo(info: string): void { if (this.adminOpen) this.adminInfo.textContent = info; }
  showLoading(text: string, frac: number): void {
    this.loadingBox.classList.remove('hidden');
    this.loadText.textContent = text;
    this.loadBar.style.width = `${Math.round(frac * 100)}%`;
  }
  hideLoading(): void { this.loadingBox.classList.add('hidden'); }
  showError(text: string): void {
    this.errorBox.textContent = `⚠ Fehler: ${text}`;
    this.errorBox.classList.remove('hidden');
  }
}
