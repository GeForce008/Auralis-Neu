// Auralis Neu v1.6.1 – Nachträge: Wasser-Space, Hofhund, Tierabstand,
// Sonne durch Wände, 5 Charakter-Slots. Statische Anker + Logik-Simulation.
import { readFileSync } from 'node:fs';
const lies = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const main = lies('src/main.ts');
const figures = lies('src/entities/figures.ts');
const leben = lies('src/engine/leben.ts');
const wetter = lies('src/engine/wetter.ts');
const hud = lies('src/ui/hud.ts');
let fehler = 0;
const pruefe = (name, ok) => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}`); if (!ok) fehler++; };

// Wasser: gehaltener Space darf nur einmal springen und nicht am
// Scheitelpunkt zurück ins Schwimmen snappen (Endlos-Hochschaukeln).
pruefe('Wasser-Sprung braucht frisches Space (Sperre bis Loslassen)',
  main.includes('schwimmSprungSperre')
  && main.includes("if (!keys.has('Space')) schwimmSprungSperre = false")
  && main.includes('!schwimmSprungSperre'));
pruefe('Schwimmen erst wieder nahe Oberfläche',
  main.includes('player.pos.y <= wasserY - 0.35'));
{
  // Simulation der alten vs. neuen Regel: Space dauerhaft gehalten.
  let y = -1.08, vy = 0, sperre = false, maxY = y, schwimmt = true;
  for (let i = 0; i < 60 * 20; i++) {
    const dt = 1 / 60, wasserY = 0;
    schwimmt = vy <= 0.5 && y <= wasserY - 0.35;
    if (schwimmt) {
      y += (-1.08 - y) * Math.min(1, dt * 5); vy = 0;
      if (!sperre) { vy = 6.4; schwimmt = false; sperre = true; }
    } else {
      vy -= 21 * dt; y += vy * dt;
      if (y < -1.08) { y = -1.08; vy = 0; }
    }
    maxY = Math.max(maxY, y);
  }
  pruefe(`Space gehalten: ein Hüpfer, kein Aufstieg (maxY ${maxY.toFixed(2)} < 0,2)`,
    maxY < 0.2 && y <= -1.0);
}

// Hofhund ist Hund, Tiere halten Abstand.
pruefe('Eigenes Hundemodell mit Schlappohren/Halsband/Zunge',
  figures.includes('export function makeDog()')
  && figures.includes('Schlappohren') && figures.includes('Halsband'));
pruefe('Hofhund -> makeDog, Schaf nur bei Schaf',
  main.includes("includes('hund')) return makeDog()")
  && main.includes("name.includes('Schaf')) return makeSheep()"));
pruefe('Tier-Mindestabstand NPC + Herden',
  main.includes("n.def.kind === 'tier' && distToPlayer < 1.7")
  && leben.includes('dSpieler < 1.7') && leben.includes('* 1.7'));

// Sonne: Tiefentest an Scheibe/Glow/Kuppel + kleiner Schatten-Radius.
pruefe('Sonne/Glow/Kuppel mit depthTest (Wände verdecken)',
  (wetter.match(/depthTest: true/g) ?? []).length >= 4);
pruefe('Schatten-Radius klein gegen Licht-Leck',
  main.includes('sun.shadow.radius = e.schattenWeich ? 3 : 2')
  && !main.includes('schattenWeich ? 7'));

// Slots UI + Verdrahtung.
pruefe('Hauptmenü zeigt 5 Slots mit Löschen',
  hud.includes('setCharakterSlots') && hud.includes('slots.slice(0, 5)')
  && hud.includes('onCharakterSlotLoeschen'));
pruefe('Slot wählen/löschen in main verdrahtet',
  main.includes('charakterSlotWaehlen') && main.includes('charakterSlotLoeschen')
  && main.includes('window.confirm') && main.includes('charakterSlotsSpeichern'));

if (fehler) { console.error(`${fehler} Fehler`); process.exit(1); }
console.log('Alle Nachtrags-Tests OK');
