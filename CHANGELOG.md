# Changelog – Auralis Neu

Alle nennenswerten Änderungen, neueste zuerst. Format: Version – Datum – Stufe. Jeder Eintrag sagt ehrlich, was drin ist und was noch offen ist. Einzelne Bugfixes stehen zusätzlich in [HOTFIXES.md](HOTFIXES.md).

## v0.3.0 – Stufe 2: Welt- und Editor-Ausbau (2026-12-27)

Ronnys Auftrag: „Ok ab geht's Stufe 2“.

### Hinzugefügt
- Zwei neue Gebiete als eigene Maps (Format v1): **Eichenwald** (215 Objekte, Lichtung, Steinkreis-Ruine, Wölfe) und **Salzbucht** (176 Objekte, Hafen mit Stegen/Booten/Leuchtturm, Ruinen). Portale paarweise Grauwacht↔Wald↔Hafen + Grauwacht↔Hafen; Gebiete-Menü im Spiel (Taste M, Reisepunkte), Gebiete-Liste im Editor (Klick lädt Map).
- Katalog 16 → **46 Typen** (Häuser/Hütte/Scheune/Windmühle, Natur, Ruinen, Hafen, Deko), Kollision aus Fußabdruck. Drei neue eigene PBR-Sets 1024 KTX2: sand, moss, thatch (11 Sets gesamt).
- Editor: Mehrfachauswahl (Strg/Shift+Klick, Strg+A), gemeinsam ziehen/drehen/löschen, Kopieren/Einfügen (Strg+C/V, mapübergreifend), Duplizieren mehrerer, Snap 4/2/1/0,25 m/aus, Kategorie-Filter, Autosave-Status mit Uhrzeit + Objektzahl.
- Tag/Nacht + Wetter (klar/bewölkt/Regen/Nebel) als reine Darstellung, einstellbar in ESC/Admin, Taste N Zeit vorspulen; Keller bleibt dunkel. Draw Calls +max. 3 (Regen +1 gemessen).
- Sound nur im Spiel, komplett prozedural (WebAudio, keine Dateien): Schritte, Kampf, Portal, UI, Wind/Vögel/Regen; Lautstärke/Stumm in ESC, Einstellung gespeichert. Editor stumm.
- Geprüft: tsc + Build grün, Playwright Spiel (Gebiete reisen, Nacht/Regen/Nebel, Sound-Zustand) und Editor (52/52), Draw Calls Messpunkte < 150, Screenshots angesehen. Firebase-Maps bleiben Format v1 kompatibel.

### Offen
- Ronnys PC: FPS in allen Gebieten, Sound-Klang, Editor-Mehrfachauswahl in 3D ziehen, eigenes Gebiet bauen. Quest/Kampf-Tiefe ist Stufe 3, Server Stufe 4.

## GitHub Pages (2026-12-27, in v0.2.0/v0.3.0 live)

- Spiel und Editor im Browser über GitHub Pages startbar (Ronnys Wunsch, wie beim alten Auralis): Spiel https://geforce008.github.io/Auralis-Neu/ , Editor https://geforce008.github.io/Auralis-Neu/editor.html . GitHub-Actions-Workflow `.github/workflows/pages.yml` baut und deployt bei jedem Push auf `main` automatisch; Vite-Base `/Auralis-Neu/` nur in Actions, lokal unverändert `./` (Dev/Testpaket laufen weiter). Aktivierung einmalig: Repo Settings → Pages → Source: GitHub Actions.

## v0.2.0 – Firebase: Welt + Charakterstand online (2026-12-27)

Ronnys Auftrag: Firebase zum Speichern (Map etc.). Projekt „Auralis Neu“
(`auralis-neu`, Spark kostenlos, Firestore europe-west3), Web-Config in
`src/net/firebase-config.ts` eingetragen. Details und Console-Schritte:
[FIREBASE.md](FIREBASE.md).

### Hinzugefügt

- Konto (E-Mail/Passwort über Firebase Auth) im Spiel-Menü und im Editor.
  Passwörter fasst nur Firebase an, nie eigener Code.
- Editor „☁ Online veröffentlichen“: Map geprüft (Map-Format v1) als JSON
  nach Firestore `welt/live` (+ Chunks ab 700.000 Zeichen), Version steigt
  je Veröffentlichung. Nur freigegebene Konten dürfen schreiben
  (Allowlist in `firestore.rules`).
- Spiel lädt beim Start die neuere veröffentlichte Map (Zeitlimit +
  Geräte-Cache + Repo-Map als Ersatz), prüft alle 60 Sekunden erneut und
  übernimmt neue Versionen ohne Charakterverlust. Meldungen klein links.
- Charakterstand pro Konto (`spieler/<uid>`, nur selbst les-/schreibbar):
  Stufe, XP, HP, Gold, Map/Position, Quest, Inventar. Automatisches
  Speichern, Laden nach Anmeldung.
- Ohne Config/Netz läuft alles lokal weiter (Hinweis im Debug-Log).
- Mock-Test der Cloud-Logik: `npm run test:cloud` (Chunking, Validierung,
  Versionen, Charakterstand) – alle Tests OK. Playwright: Spiel + Editor
  mit Login-Box, Fallback bei nicht erreichbarer Cloud.

### Offen

- Console einmalig: Auth E-Mail/Passwort aktivieren, `firestore.rules`
  einsetzen, Ronnys UID freigeben (siehe FIREBASE.md). Erst danach geht
  Registrieren/Veröffentlichen live durch.
- Kein Server/Multiplayer: Charakterstand meldet der Client selbst,
  Cheat-Schutz erst mit echtem Server (Roadmap Stufe 4).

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
