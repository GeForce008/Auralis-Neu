# Changelog – Auralis Neu

Alle nennenswerten Änderungen, neueste zuerst. Format: Version – Datum – Stufe. Jeder Eintrag sagt ehrlich, was drin ist und was noch offen ist. Einzelne Bugfixes stehen zusätzlich in [HOTFIXES.md](HOTFIXES.md).

## v0.1.0 – Stufe 1: Fundament (Vertical Slice)

Erster Stand des kompletten Neustarts. Repository: https://github.com/GeForce008/Auralis-Neu (seit 2026-12-27, auf Ronnys Entscheidung). **Kein fertiges MMORPG, kein Server, kein Multiplayer.**

### Hinzugefügt

- Projektgerüst: Vite 6 + TypeScript 5.7 + Three.js 0.188 (WebGL), Spiel `index.html`, Editor `editor.html`, Start per `START.bat` / `npm run dev`.
- Modulare Architektur: `src/engine`, `src/world`, `src/entities`, `src/net`, `src/ui`, `src/editor`, Maps als JSON unter `src/maps/` (siehe [ARCHITEKTUR.md](ARCHITEKTUR.md)).
- Map-Format v1 als Vertrag (`src/world/mapformat.ts`): stabile IDs, Validierung mit allen Fehlern, Portal-Paare, Kollision aus Katalog-Fußabdruck (keine Phantom-Kollisionen). Erklärt in [MAP-FORMAT.md](MAP-FORMAT.md).
- Oberwelt-Map und Dungeon als eigene Instanz-Map; Ausstieg exakt am Einstiegsportal.
- Editor: Platzieren, Verschieben, Rotieren, Größe, Löschen, Undo/Wiederholen, Entwurf-Autosave mit Wiederherstellung, Speichern mit Validierung, „Im Spiel testen“ (siehe [EDITOR.md](EDITOR.md)).
- Eigene prozedurale PBR-Texturen 1024 × 1024 als KTX2 unter `public/texturen/` (Sets: grass, dirt, cobble, stone, brick, plaster, planks, roof; je diff/nor/rough), PNG-Quellen unter `tools/texturen-src/`, Erzeugung per `tools/texturen-generieren.py`, Basis-Transcoder unter `public/basis/`.
- Performance-Architektur: 96-m-Chunk-Zellen, Merging/Instancing, Draw-Call-Budget Stadt < 150, echtes Ausladen mit Ressourcenzähler, PERF-Overlay, sichtbares Debug-Log. Keine Auto-Qualität, Schärfe immer voll, keine 512-Texturen (siehe [PERFORMANCE.md](PERFORMANCE.md)).
- Grundgerüste: Spieler/NPCs/Gegner, Kampf, Quests, Inventar, Händler – lokal, als Daten statt Sonderfälle.
- Netzwerk-Transport-Abstraktion mit lokalem Modus; Zielbild server-autoritativ. Kein Fake-Multiplayer, keine Bots als Spieler.
- Dokumentation komplett auf Deutsch: README, KI-ANLEITUNG, ARCHITEKTUR, MAP-FORMAT, EDITOR, PERFORMANCE, ROADMAP, CHANGELOG, HOTFIXES, CONTRIBUTING, LIZENZEN, ANLEITUNG.txt.

### Offen / noch nicht enthalten

- Echte FPS- und Ladezeit-Messung auf Ronnys PC (bis dahin sind Zahlen Modelle, keine Beweise).
- Server/Multiplayer (Roadmap Stufe 4), Quest-Kampagnen und Kampf-Tiefe (Stufe 3), Welt-/Editor-Ausbau (Stufe 2).
- GitHub-Repo und Live-Umzug: erst nach Ronnys ausdrücklicher Entscheidung (Stufe 5). Das alte Auralis bleibt unverändert.
