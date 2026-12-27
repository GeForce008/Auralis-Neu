# Architektur – Auralis Neu

v0.6.0 (Terrain-Blend: Splat-Boden in `src/world/ground.ts`, weiche Weg-/Flusskanten, Bodenpinsel; v0.5.0 Ultra-Realismus). Eine 1792-m-Oberwelt `src/maps/welt.json` mit Regionen Grauwacht/Eichenwald/Salzbucht plus Keller-Dungeon (Registry `src/maps/registry.ts`), Wege/Flüsse/Flora als Map-Format-v1-Erweiterung (`regions`/`paths`/`rivers`/`flora`, Landschaft in `src/world/landscape.ts`, Terrain formt Wege/Flussbett in `src/world/terrain.ts` – Editor nutzt dieselbe Terrain-Klasse), 73 Katalog-Typen, 11 Textur-Sets, Wetter/Himmel `src/engine/wetter.ts`, Partikel-Effekte `src/engine/effekte.ts`, Sound `src/engine/sound.ts` (nur Spiel), Pointer Lock mit F7 nur im Spiel. Diese Datei beschreibt den gebauten Rahmen und die Regeln, nach denen erweitert wird. Sie verspricht keine Features, die es noch nicht gibt – der Stufenplan steht in [ROADMAP.md](ROADMAP.md).

## Grundidee

Spiel und Editor sind zwei Einstiege (`index.html`, `editor.html`) über **denselben Daten**: Map-JSONs (`src/maps/*.json`, Format v1) plus Objekt-Katalog (`src/world/catalog.ts`). Was der Editor speichert, lädt das Spiel ohne Übersetzungsschicht – und umgekehrt. Kein Monolith: jedes Modul hat eine Aufgabe und eine schmale Schnittstelle.

```
index.html ──► src/main (Spiel) ──┐
                                  ├─► src/engine ─► src/world ─► src/maps/*.json
editor.html ─► src/editor ────────┘        │            ▲
                                           ├─► src/entities   │
                                           ├─► src/net        └─ Katalog (catalog.ts)
                                           └─► src/ui
```

## Module

| Modul | Aufgabe | Darf nicht |
|---|---|---|
| `src/engine/` | Renderer (Three.js/WebGL), Kamera, Eingabe, Spielschleife, Chunk-Verwaltung (96-m-Zellen laden/ausladen), Ressourcen-Zähler, PERF-Messung | Spielregeln (Kampf/Quests) enthalten |
| `src/world/` | Map-Format (`mapformat.ts`, Vertrag), Katalog (`catalog.ts`: Typen, Fußabdruck, Textur-Sets), Terrain-Erzeugung, Weltaufbau aus Map-JSON (Merging/Instancing), Kollision aus Katalog-Fußabdruck | UI zeichnen, Netzwerk kennen |
| `src/entities/` | Spieler, NPCs, Gegner, Kampf-, Quest- und Inventar-Grundgerüste, Zustände und Regeln | Direkt rendern oder Map-Dateien schreiben |
| `src/net/` | Transport-Abstraktion: Stufe 1 lokaler Modus; später Server-Anbindung hinter derselben Schnittstelle | Spielregeln duplizieren oder Fake-Spieler erfinden |
| `src/ui/` | HUD, Menüs, Dialoge, PERF-Overlay, Debug-Log – alles deutsch, Meldungen klein am Rand | Weltzustand heimlich ändern |
| `src/editor/` | Editor-Logik: Platzieren/Verschieben/Rotieren, Undo, Entwurf-Autosave + Wiederherstellung, Speichern als Map-JSON, „Im Spiel testen“ | Eigenes Map-Format erfinden; Spiel-Code kopieren statt teilen |
| `src/maps/` | Map-JSONs (Oberwelt, Dungeons als eigene Instanz-Maps) | Code enthalten |

## Datenfluss

1. **Laden:** Map-JSON → `validateMap()` (`src/world/mapformat.ts`) → bei Fehlern sichtbare Meldung mit allen Fehlern, kein stilles Weiterlaufen mit kaputter Welt.
2. **Weltaufbau:** Objekte werden nach 96-m-Zelle und Katalog-Typ gruppiert, statische Geometrie pro Zelle gemerged, Wiederholungen (Bäume, Steine, Zäune) instanziiert. Kollision entsteht aus dem Katalog-Fußabdruck jedes Objekts – nicht aus einer zweiten, handgepflegten Liste.
3. **Spielen:** `entities` hält Zustand (Position, Leben, Questfortschritt, Inventar); `engine` rendert; `ui` zeigt an. Änderungen laufen über klare Funktionen/Ereignisse, nicht über gegenseitiges Herumschreiben in fremden Objekten.
4. **Editor:** arbeitet auf derselben Map-Struktur im Speicher, autosavt den Entwurf laufend, exportiert beim Speichern valides Map-JSON v1. „Im Spiel testen“ übergibt genau diese Map ans Spiel – kein Sonderweg.
5. **Portal:** Map-Wechsel lädt die Ziel-Map und setzt den Spieler exakt ans Ziel-Portal (`toPortal`). Dungeon verlassen = zurück ans Einstiegsportal der Oberwelt, nicht an den Spawn.

## Chunk-System (Kern der Performance)

- Die Map ist in **96-m-Zellen** geteilt. Nur Zellen in Sicht-/Ladereichweite sind aufgebaut; ferne Zellen werden **echt ausgeladen** (Geometrie, Instanzen, Kollision freigegeben), nicht nur unsichtbar geschaltet.
- Ein **Ressourcenzähler** (Geometrien, Texturen, Draw Calls, Dreiecke) beweist das Ausladen: Nach Weglaufen und Zurückkommen müssen die Zahlen wieder auf dem Ausgangsniveau sein, nicht wachsen. Anzeige im PERF-Overlay, Regeln in [PERFORMANCE.md](PERFORMANCE.md).
- Merging pro Zelle + Instancing für Wiederholungen hält die Draw Calls in der Stadt unter dem Budget (< 150), egal wie viele Einzelobjekte Ronny platziert.

## Rendering

- Three.js 0.188, WebGL als fester Standard. **Keine Auto-Qualität**, Schärfe immer voll (native Auflösung), Texturen immer 1024 als KTX2.
- PBR-Materialien aus eigenen Textur-Sets (diff/nor/rough je Set: grass, dirt, cobble, stone, brick, plaster, planks, roof) unter `public/texturen/`, PNG-Quellen unter `tools/texturen-src/`, Transcoder unter `public/basis/`.
- Licht/Schatten sparsam und messbar: jede neue Lichtquelle muss sich im PERF-Overlay rechtfertigen.

## Entities: Kampf, Quests, Inventar (Grundgerüste Stufe 1)

- **Spieler/NPC/Gegner** teilen eine Basis (Position, Blickrichtung, Leben, Level); NPC-Arten aus der Map: `haendler`, `questgeber`, `wache`, `gegner`, `tier` (siehe [MAP-FORMAT.md](MAP-FORMAT.md)).
- **Kampf** Stufe 1: einfaches, ehrliches Grundgerüst (Angriff, Schaden, Tod/Respawn) lokal. Tiefe (Fähigkeiten, Balance, Gruppen) ist Stufe 3.
- **Quests** Stufe 1: annehmen, Ziel prüfen, abgeben, Belohnung – als Daten, nicht als hartcodierte Sonderfälle pro Quest.
- **Inventar** Stufe 1: Gegenstände als Daten mit Stapelung; Händler-Grundgerüst. Kein Auktionshaus, keine Wirtschaftssimulation.
- Alle Regeln liegen in `entities`, damit ein späterer Server dieselben Regeln autoritativ ausführen kann, statt sie neu zu erfinden.

## Netzwerk: Zielbild

- **Stufe 1: nur lokaler Modus.** Die Transport-Abstraktion in `src/net/` trennt „Nachricht senden/empfangen“ von Spielregeln, damit später ein Server angeschlossen werden kann, ohne das Spiel umzuschreiben.
- **Zielbild (Stufe 4): server-autoritativ.** Der Server besitzt den wahren Zustand (Positionen, Kampf, Inventar); Clients senden Absichten (laufen, angreifen), keine Ergebnisse. Das verhindert die Cheats und Desyncs eines Client-vertrauenden Modells.
- **Kein Fake-Multiplayer:** keine Bots als Spieler, keine gefälschten Namen/Online-Zahlen, kein „Multiplayer“ auf dem Etikett, solange es keinen Server gibt.

## Erweiterungsregeln

1. **Neues Modul anlegen statt Monolith wachsen lassen.** Wird eine Datei unübersichtlich (grobe Grenze: sie macht zwei Dinge oder niemand traut sich, sie anzufassen), wird sie entlang einer klaren Aufgabe geteilt – chirurgisch, ohne Drive-by-Refactoring daneben.
2. Neue Objekt-Typen kommen in den Katalog (`catalog.ts`) mit Fußabdruck und Textur-Set; Editor und Spiel sehen sie dann automatisch. Kein Typ nur im Editor oder nur im Spiel.
3. Neue Map-Felder nur mit Format-Versionserhöhung + Migration ([MAP-FORMAT.md](MAP-FORMAT.md)).
4. Neue Assets nur CC0/permissive + Eintrag in [LIZENZEN.md](LIZENZEN.md).
5. Jede Erweiterung muss die Budgets in [PERFORMANCE.md](PERFORMANCE.md) einhalten und per PERF-Overlay/Klick-Test bewiesen werden (Regel 5, [KI-ANLEITUNG.md](KI-ANLEITUNG.md)).
6. Deutsch in UI und Doku; Fehler sichtbar ins Debug-Log, nie still.
