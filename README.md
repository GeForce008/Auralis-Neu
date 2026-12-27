# Auralis Neu

Kompletter Neustart von Ronnys Browser-MMORPG **Auralis** – sauber modular gebaut statt als eine riesige Datei. Ziel ist ein 3D-MMORPG im Browser, das auch in einer dichten Stadt flüssig läuft.

> **Ehrlicher Stand: v0.7.0 – Überraschungs-Paket.** Grauwacht, Eichenwald und Salzbucht in EINER 1792-m-Map mit Wegenetz, Fluss Salzach + Brücken, Flora/Fauna und neuen Bäumen; Keller als Dungeon-Instanz. 73 Katalog-Typen, Editor mit Weg-/Fluss-/Bodenpinsel-Werkzeugen, dynamisches Boden-Blending ohne Kachelkanten, Maus fangen per F7, Tag/Nacht + Wetter, Sound nur im Spiel – **kein fertiges MMORPG**, kein Server, kein echtes Multiplayer. Kriterien: [ROADMAP.md](ROADMAP.md).

## Was v0.7.0 enthält

- Spiel (`index.html`) und Editor (`editor.html`) als getrennte Einstiege, die dieselben Map-Dateien und denselben Objekt-Katalog nutzen.
- Eine Oberwelt (1792 m, 819 Objekte): Grauwacht, Eichenwald, Salzbucht als Regionen, nahtlos begehbar; Gebiete-Menü (M) + Schnellreise-Portale als Reisepunkte, Keller als eigene Dungeon-Instanz (Ausstieg exakt am Einstiegsportal). Wege/Fluss/Flora im Editor baubar, Regionen-Liste fliegt zum Ort.
- Laufen, Kamera, Kollision, einfache NPCs/Gegner, Kampf-, Quest- und Inventar-Grundgerüste im lokalen Modus (kein Fake-Multiplayer, keine Bots als „Spieler“).
- Firebase (v0.2.0): Konto (E-Mail/Passwort), Map aus dem Editor online veröffentlichen, Spiel lädt die neuere Welt ohne Charakterverlust, Charakterstand pro Konto. Anleitung: [FIREBASE.md](FIREBASE.md). Ohne Netz/Config läuft alles lokal weiter.
- Performance-Architektur von Anfang an: 192-m-Chunk-Zellen, Merging/Instancing, KTX2-Texturen in 1024, echtes Ausladen weit entfernter Zellen, PERF-Overlay zum Messen. Details: [PERFORMANCE.md](PERFORMANCE.md).
- Eigene, prozedural erzeugte PBR-Textur-Sets (grass, dirt, cobble, stone, brick, plaster, planks, roof, sand, moss, thatch) – keine fremden Assets mit unklarer Lizenz. Details: [LIZENZEN.md](LIZENZEN.md).

## Starten

**Im Browser (GitHub Pages, immer aktuell):**

- Spiel: https://geforce008.github.io/Auralis-Neu/
- Editor: https://geforce008.github.io/Auralis-Neu/editor.html

Jeder Push auf `main` baut und veröffentlicht automatisch neu (GitHub Actions, `.github/workflows/pages.yml`) – nichts herunterladen, einfach Seite neu laden.

**Für Ronny (Windows, offline/Testpaket):** ZIP entpacken, `START.bat` doppelklicken, dann im Browser Spiel oder Editor öffnen. Schritt für Schritt und ohne Technik-Wörter: [ANLEITUNG.txt](ANLEITUNG.txt).

**Für Entwickler / KI:**

```bash
npm install
npm run dev      # Vite-Dev-Server, Spiel + Editor
npm run build    # TypeScript-Prüfung (tsc --noEmit) + Produktions-Build
npm run preview  # gebauten Stand lokal ansehen
```

Voraussetzung: Node.js (aktuelle LTS). Ein Konto ist optional (nur für Online-Welt/Charakterstand, siehe [FIREBASE.md](FIREBASE.md)).

## Technik

| Bereich | Wahl |
|---|---|
| Build | Vite 6 |
| Sprache | TypeScript 5.7 (strikt, Module statt Monolith) |
| 3D | Three.js 0.188, WebGL (fester Standard, kein Auto-Qualitätswechsel) |
| Texturen | KTX2 (Basis Universal), immer 1024 × 1024, nie 512 |
| Maps | JSON, Format v1 – Vertrag in `src/world/mapformat.ts`, erklärt in [MAP-FORMAT.md](MAP-FORMAT.md) |
| Netzwerk | Transport-Abstraktion, Stufe 1 nur lokaler Modus; Zielbild server-autoritativ ([ARCHITEKTUR.md](ARCHITEKTUR.md)) |

## Projektstruktur

```
auralis-neu/
├─ index.html          Spiel-Einstieg
├─ editor.html         Editor-Einstieg
├─ START.bat           Start für Ronny (Windows)
├─ src/
│  ├─ engine/          Renderer, Kamera, Eingabe, Chunk-/Ressourcen-Verwaltung
│  ├─ world/           Map-Format (mapformat.ts), Katalog (catalog.ts), Terrain, Kollision
│  ├─ entities/        Spieler, NPCs, Gegner, Kampf, Quests, Inventar (Grundgerüste)
│  ├─ net/             Transport-Abstraktion (lokal; Server später)
│  ├─ ui/              HUD, Menüs, PERF-Overlay, Debug-Log (deutsch)
│  ├─ editor/          Editor-Logik (Platzieren, Undo, Entwurf-Autosave)
│  └─ maps/            Map-JSONs, z. B. oberwelt.json, dungeon-*.json
├─ public/
│  ├─ texturen/        KTX2-Texturen 1024 (wird ausgeliefert)
│  ├─ texturen-src/    PNG-Quellen der eigenen Texturen
│  └─ basis/           KTX2-Transcoder (Basis Universal)
├─ tools/
│  └─ texturen-generieren.py   Erzeugt die eigenen Texturen prozedural
└─ *.md                Diese Dokumentation
```

## Dokumentation

- [ANLEITUNG.txt](ANLEITUNG.txt) – für Ronny: Starten, Testen, Messen, Fehler melden.
- [KI-ANLEITUNG.md](KI-ANLEITUNG.md) – verbindliche Regeln für jede KI, die mitbaut. **Zuerst lesen.**
- [ARCHITEKTUR.md](ARCHITEKTUR.md) – Module, Datenfluss, Erweiterungsregeln.
- [MAP-FORMAT.md](MAP-FORMAT.md) – Map-JSON v1 vollständig.
- [EDITOR.md](EDITOR.md) – Editor-Bedienung Schritt für Schritt.
- [PERFORMANCE.md](PERFORMANCE.md) – Budgets, Messung, Verbote (keine Auto-Qualität, keine 512-Texturen).
- [ROADMAP.md](ROADMAP.md) – Stufen 1–5 mit Erfolgskriterien.
- [CHANGELOG.md](CHANGELOG.md) / [HOTFIXES.md](HOTFIXES.md) – Änderungen und jeder Fix, eingetragen.
- [CONTRIBUTING.md](CONTRIBUTING.md) – Zusammenarbeit: Ronny + zwei KIs ohne Überschreiben.
- [LIZENZEN.md](LIZENZEN.md) – Lizenzen aller Bestandteile und Regel für neue Assets.

## Status und Grenzen

- Repo: https://github.com/GeForce008/Auralis-Neu (seit 2026-12-27 auf Ronnys Entscheidung), Live über GitHub Pages: https://geforce008.github.io/Auralis-Neu/ – Auto-Deploy bei jedem Push auf `main`.
- Das alte Auralis bleibt unverändert live, bis Ronny einen Umzug ausdrücklich entscheidet (Roadmap Stufe 5).
- Performance-Zahlen gelten erst als bewiesen, wenn sie auf Ronnys PC gemessen wurden (FPS + PERF-Zeile). Alles andere ist ein Modell, kein Beweis.
