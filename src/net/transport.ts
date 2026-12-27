// Auralis Neu – Transport-Abstraktion (Netzwerk).
//
// ZIELBILD (spätere Stufe): server-autoritativ. Der Server besitzt den
// echten Spielzustand (Positionen, HP, Quest-Fortschritt, Inventar),
// Clients senden nur Absichten („bewege mich“, „greife Ziel X an“,
// „interagiere“) und rendern den vom Server bestätigten Zustand.
// Dadurch sind Cheats (Teleport, Schaden fälschen) serverseitig abwehrbar.
//
// HEUTE (Stufe 1): LocalTransport = Einzelspieler. Er simuliert denselben
// Nachrichtenfluss lokal (fester Server-Tick 20 Hz, Nachrichten-Queue),
// damit Spiel-Logik schon jetzt gegen das Interface geschrieben ist und
// später nur die Transport-Implementierung getauscht wird (WebSocket).
// KEIN Fake-Multiplayer: es gibt keine anderen Spieler, nichts wird
// vorgetäuscht – der „Server“ läuft ehrlich im selben Tab.

export interface NetMessage {
  type: string;
  payload?: Record<string, unknown>;
}

export interface Transport {
  readonly kind: 'local' | 'websocket';
  send(msg: NetMessage): void;
  onMessage(handler: (msg: NetMessage) => void): void;
  /** Server-Tick (nur LocalTransport treibt ihn selbst; WS bekommt ihn vom Server). */
  onTick(handler: (tick: number, dt: number) => void): void;
  dispose(): void;
}

export class LocalTransport implements Transport {
  readonly kind = 'local' as const;
  private handlers: ((msg: NetMessage) => void)[] = [];
  private tickHandlers: ((tick: number, dt: number) => void)[] = [];
  private queue: NetMessage[] = [];
  private timer: number | null = null;
  tick = 0;
  sentCount = 0;

  constructor(tickHz = 20) {
    const dt = 1 / tickHz;
    this.timer = window.setInterval(() => {
      this.tick++;
      // Eingehende „Client-Absichten“ werden im Tick verarbeitet und als
      // bestätigte Ereignisse an die Spiellogik zurückgegeben.
      const pending = this.queue.splice(0);
      for (const msg of pending) {
        for (const h of this.handlers) h({ type: `${msg.type}:ack`, payload: msg.payload });
      }
      for (const h of this.tickHandlers) h(this.tick, dt);
    }, dt * 1000);
  }

  send(msg: NetMessage): void {
    this.sentCount++;
    this.queue.push(msg);
  }

  onMessage(handler: (msg: NetMessage) => void): void { this.handlers.push(handler); }
  onTick(handler: (tick: number, dt: number) => void): void { this.tickHandlers.push(handler); }

  dispose(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }
}
