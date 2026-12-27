// Auralis Neu – Debug-Log: sichtbar im Spiel (Taste L), nie stiller Absturz.
// window.__auralisLog hält die letzten Zeilen für Tests/Fehlersuche.

export interface LogLine { time: string; level: 'info' | 'warn' | 'error'; text: string }

const MAX = 300;
export const logLines: LogLine[] = [];
type Listener = (line: LogLine) => void;
const listeners: Listener[] = [];

export function onLog(fn: Listener): void { listeners.push(fn); }

function push(level: LogLine['level'], text: string): void {
  const line: LogLine = { time: new Date().toLocaleTimeString('de-DE'), level, text };
  logLines.push(line);
  if (logLines.length > MAX) logLines.splice(0, logLines.length - MAX);
  (window as unknown as { __auralisLog: LogLine[] }).__auralisLog = logLines;
  for (const fn of listeners) fn(line);
  if (level === 'error') console.error('[Auralis]', text);
  else if (level === 'warn') console.warn('[Auralis]', text);
  else console.log('[Auralis]', text);
}

export const log = {
  info: (t: string) => push('info', t),
  warn: (t: string) => push('warn', t),
  error: (t: string) => push('error', t),
};
