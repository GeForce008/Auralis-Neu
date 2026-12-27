// Auralis Neu – UI (deutsch): Hauptmenü, HUD, Quest-Tracker klein links,
// Minimap, Perf-Overlay, Debug-Log, Dialog, Inventar, Admin, ESC-Menü.
// Quest-Meldungen erscheinen klein links, nie Bildschirmmitte.

import { logLines, onLog } from '../engine/log';

export interface HudCallbacks {
  onPlay: () => void;
  onResume: () => void;
  onMainMenu: () => void;
  onDialogClose: () => void;
  onTeleport: (label: string, x: number, z: number) => void;
  onToggleFly: () => void;
}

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
  private questBox!: HTMLElement; private questTitle!: HTMLElement; private questText!: HTMLElement;
  private toasts!: HTMLElement;
  private perfBox!: HTMLElement;
  private logBox!: HTMLElement; private logBody!: HTMLElement;
  private dialogBox!: HTMLElement; private dialogName!: HTMLElement; private dialogText!: HTMLElement;
  private invBox!: HTMLElement; private invBody!: HTMLElement;
  private adminBox!: HTMLElement; private adminInfo!: HTMLElement;
  private promptBox!: HTMLElement;
  private menuBox!: HTMLElement; private escBox!: HTMLElement;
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
    el('div', 'admin-label', this.adminBox, 'Teleport:');
    const spots: [string, number, number][] = [
      ['Marktplatz', 0, 14], ['Kirche', -30, -18], ['Südtor', 0, 48],
      ['Schmiede', 26, 14], ['Keller-Portal', 12, 22], ['Spawn', 0, 40],
    ];
    for (const [label, x, z] of spots) {
      const b = el('button', 'btn small', this.adminBox, label) as HTMLButtonElement;
      b.onclick = () => this.cb.onTeleport(label, x, z);
    }

    // Hauptmenü
    this.menuBox = el('div', 'menu', r);
    el('div', 'menu-title', this.menuBox, 'AURALIS');
    el('div', 'menu-sub', this.menuBox, 'Grauwacht · Stufe 1 – Vertical Slice');
    const play = el('button', 'btn big', this.menuBox, '▶ Spielen') as HTMLButtonElement;
    play.onclick = () => this.cb.onPlay();
    const editor = el('a', 'btn big link', this.menuBox, '🛠 Editor öffnen') as HTMLAnchorElement;
    editor.href = 'editor.html';
    this.menuLoginSlot = el('div', 'menu-login-slot', this.menuBox);
    el('div', 'controls', this.menuBox, `
      <b>Steuerung</b><br>
      WASD laufen · Maus ziehen Kamera · Rad Zoom<br>
      Shift Sprint · Leertaste Springen · Linksklick Schwertschlag<br>
      E Sprechen / Portal · Q Heiltrank · I Inventar<br>
      L Debug-Log · F1 Admin · ESC Menü`);

    // ESC-Menü
    this.escBox = el('div', 'menu hidden', r);
    el('div', 'menu-title small-title', this.escBox, 'Pause');
    const resume = el('button', 'btn big', this.escBox, 'Weiter spielen') as HTMLButtonElement;
    resume.onclick = () => this.cb.onResume();
    const toMenu = el('button', 'btn big', this.escBox, 'Hauptmenü') as HTMLButtonElement;
    toMenu.onclick = () => this.cb.onMainMenu();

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
  setPrompt(text: string | null): void {
    if (text) { this.promptBox.textContent = text; this.promptBox.classList.remove('hidden'); }
    else this.promptBox.classList.add('hidden');
  }
  drawMinimap(mapSize: number, player: { x: number; z: number; yaw: number }, dots: MinimapDot[]): void {
    const ctx = this.minimap.getContext('2d')!;
    const S = 148, half = mapSize / 2;
    const px = (x: number) => ((x + half) / mapSize) * S;
    const pz = (z: number) => ((z + half) / mapSize) * S;
    ctx.fillStyle = 'rgba(24,34,26,0.88)';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
    for (const d of dots) {
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(px(d.x), pz(d.z), d.r ?? 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Spieler als Pfeil (yaw: Blickrichtung)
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
