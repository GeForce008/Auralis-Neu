# Roadmap – Auralis Neu

Ehrliche Stufen statt Wunschliste. Jede Stufe hat Erfolgskriterien, die man prüfen kann. Eine Stufe gilt erst als erreicht, wenn ihre Kriterien **bewiesen** sind (Klick-Test/Screenshot/Log, FPS auf Ronnys PC) – nicht, wenn der Code „fertig aussieht“. Reihenfolge und Umfang entscheidet Ronny; diese Datei ist der Plan, kein Versprechen mit Datum.

## Stufe 1 – Fundament (Vertical Slice, v0.1.0)

**Ziel:** Beweisen, dass Architektur, Editor und Performance tragen – mit einer kleinen, aber echten Spielwelt.

Enthält: Vite + TypeScript + Three.js/WebGL, Module `engine/world/entities/net/ui/editor`, Map-Format v1, Oberwelt + Dungeon-Instanz mit Portal-Paar, Editor (Platzieren/Verschieben/Rotieren/Undo/Autosave/Testen), KTX2-Texturen 1024 (eigene Sets), 96-m-Zellen mit Merging/Instancing und echtem Ausladen, PERF-Overlay + Debug-Log, Kampf-/Quest-/Inventar-Grundgerüste, lokaler Modus ohne Fake-Multiplayer.

**Erfolgskriterien:**

- [ ] Spiel startet lokal per `START.bat`/`npm run dev`, lädt die Oberwelt fehlerfrei (Log sichtbar).
- [ ] Ronny kann laufen, Kamera steuern, Kollision spüren (keine Phantom-Wände, keine Durchlässigkeit an Häusern).
- [ ] Dungeon betreten und verlassen: Ausstieg exakt am Einstiegsportal.
- [ ] Editor: Objekt platzieren/verschieben/rotieren/löschen, Undo, speichern, „Im Spiel testen“ zeigt denselben Stand; Entwurf überlebt Browser-Neustart.
- [ ] Stadt: Draw Calls < 150 im PERF-Overlay; FPS auf Ronnys PC gemessen und benannt (Ziel 60, Minimum 30 ohne Einbrüche).
- [ ] Auslade-Beweis: Ressourcenzähler nach Laufrunde wieder auf Ausgangsniveau.
- [ ] Kein Fake-Multiplayer, keine Auto-Qualität, keine 512-Textur im Paket.

## v1.0.0 – MMORPG-Kern (2026-12-28) ← aktueller Stand

NPC-Looks nach Rolle, Waffen/Inventar/Loot-Beam, Hausbau + Material
sammeln, 8 Dungeons + Vulkan-Aschenreich, Hauptstory „Die
Aschekrone“ + Nebenquests, Handelsstadt Goldmarkt + 3 Dörfer,
strikt getrennte Stadt-/Hauslager. Offen: Ronnys PC-Test.

## v0.7.0 – Überraschungs-Paket (2026-12-27)

Begehbare Gebäude + Fenster, Editor-QoL (Minimap/Properties/
Validierung/Tag-Nacht/Statistik), Menü/HUD/Karte/Einstellungen,
Musik+Ambiente pro Region. Offen: Ronnys PC-Test.

## v0.6.0 – Terrain-Blend-Pass (2026-12-27)

Dynamisches Boden-Blending (Splat + Shader-Warp, Anti-Kachel), weiche
Weg-/Flusskanten, Bodenpinsel im Editor. Offen: Ronnys PC-Test
(Look/FPS).

## v0.5.0 – Ultra-Realismus-Pass (2026-12-27)

Himmel/Wolken/Effekte, Welt dicht gefüllt (991 Objekte, 58 NPCs), fahrender Händler, neue Mobs, Teleporter, Ruinen/Friedhof/Dorf. Offen: Ronnys PC-Test (FPS/Look).

## v0.4.0 – Eine Welt (2026-12-27)

Ronnys Zwischenauftrag nach Stufe 2: Grauwacht/Eichenwald/Salzbucht in
EINER 1792-m-Map (Keller bleibt Dungeon), Wegenetz, Fluss Salzach mit
Brücken, Flora/Fauna, neue Bäume, Editor-Werkzeuge Weg/Fluss/Flora,
Maus fangen mit F7, Blur-Fix. Kriterien: nahtlos Stadt↔Wald↔Hafen
ohne Map-Wechsel (Playwright bewiesen), Draw Calls < 150 an
Messpunkten (VM gemessen, Eichenwald-Spannweite 93–151 je Blick/
NPCs), Editor Weg+Fluss bauen (Playwright bewiesen). Offen: Ronnys
PC-FPS, Schärfe in Bewegung, Look-Abnahme Bäume/Fluss/Wege.

## Stufe 2 – Welt- und Editor-Ausbau (v0.3.0)

**Ziel:** Aus dem Slice wird eine baubare Welt, die Ronny (Mapping/Editor) und Rainer (Spiel/Funktionen) produktiv füllen können.

Mögliche Inhalte (Ronny priorisiert): größere Oberwelt mit mehreren Gebieten, mehr Katalog-Objekte und Textur-Sets, Editor-Komfort (Mehrfachauswahl, Kopieren, Raster, Gebiete/Dungeon-Liste mit Klick lädt die Map), Tag/Nacht und Wetter als reine Darstellung, Sound-Grundgerüst nur im Spiel.

**Erfolgskriterien:**

- [ ] Ronny baut ein neues Gebiet komplett im Editor, ohne Code-Hilfe, und testet es im Spiel. (Werkzeuge da: Gebiete-Liste, Mehrfachauswahl, Kopieren/Einfügen, Snap; sein Bau-Test steht aus.)
- [x] Größere Welt hält die Budgets an den Messpunkten (Playwright/VM: Grauwacht Spawn 117, Marktplatz ~90, Eichenwald 93–95, Keller 30 Draw Calls; echte FPS auf Ronnys PC offen).
- [x] Editor-Arbeit geht auch bei Absturz/Neuladen nicht verloren (Autosave + Wiederherstellung per Test bewiesen, Status mit Uhrzeit/Objektzahl).
- [x] Map-Format bleibt v1 – alte Maps (Grauwacht/Keller, Cloud) laden weiter, neue Gebiete sind v1-Maps.

## Stufe 3 – Quests und Kampf-Tiefe

**Ziel:** Aus Grundgerüsten wird ein Spiel: Quest-Ketten, Fähigkeiten, Gegner-Verhalten, Fortschritt, der sich lohnt.

Mögliche Inhalte: Quest-System mit Ketten/Voraussetzungen als Daten, Klassen/Fähigkeiten-Grundgerüst, Gegner-KI (Aggro, Patrouille, Flucht), Beute und Händler-Wirtschaft im Kleinen, Charakter-Fortschritt mit lokalem Spielstand.

**Erfolgskriterien:**

- [ ] Eine komplette Quest-Kette ist von Annahme bis Belohnung spielbar und im Log nachvollziehbar.
- [ ] Kampf fühlt sich aus Spielersicht richtig an (Blick-/Laufrichtung, Treffer-Feedback) – von Ronny abgenommen, nicht nur vom Autotest.
- [ ] Spielstand überlebt Neustart; kaputter Spielstand meldet sich sichtbar statt still zu resetten.
- [ ] Performance-Budgets halten auch mit Gegnergruppen in der Stadt.

## Stufe 4 – Server und Multiplayer

**Ziel:** Echtes Multiplayer – server-autoritativ, kein Fake.

Mögliche Inhalte: Server-Prozess hinter der Transport-Abstraktion (`src/net/`), Login/Charaktere auf dem Server, synchronisierte Spieler/NPCs, Kampf und Inventar serverseitig geprüft, Chat-Grundgerüst. Hosting/Kosten entscheidet Ronny vorher mit ehrlichen Zahlen.

**Erfolgskriterien:**

- [ ] Zwei echte Clients (z. B. Ronnys PC + zweites Gerät) sehen sich gegenseitig laufen – bewiesen per Screenshot/Video, nicht per Behauptung.
- [ ] Server ist Autorität: Client kann keine Gegenstände/Positionen fälschen (Negativ-Test dokumentiert).
- [ ] Verbindungsabbruch und Wiederverbinden ohne Charakterverlust.
- [ ] Kein Bot wird als Spieler angezeigt; Online-Anzeige zählt nur echte Verbindungen.

## Stufe 5 – Live-Umzug (Entscheidung)

**Ziel:** Ronny entscheidet, ob und wann Auralis Neu das alte Auralis ersetzt.

Voraussetzungen: Stufen 1–4 abgenommen, Welt/Inhalte auf einem Stand, den Ronny zeigen will, GitHub-/Hosting-Frage geklärt, Backup- und Rückfallplan. Das alte Auralis bleibt bis dahin unverändert live; nichts wird still umgestellt, keine Welt zurückgespult, keine fremde Arbeit überschrieben.

**Erfolgskriterien:**

- [ ] Ronnys ausdrückliches Ja zum Umzug (nicht „wird schon passen“).
- [ ] Ein komplettes, getestetes Paket; Schutz-Check grün; Backup des alten Stands vorhanden.
- [ ] Live-Seite nach Umzug verifiziert (Spiel lädt, Editor lädt, Log sauber) und prominent gemeldet.
- [ ] Rückfallweg benannt, falls etwas klemmt.

## Was ausdrücklich nicht auf der Roadmap steht

- Fake-Multiplayer oder Bots als Spieler – in keiner Stufe.
- Auto-Qualität, 512-Texturen, Unschärfe als Performance-Mittel.
- Assets ohne CC0/permissive Lizenz im öffentlichen Repo.
- Ein Datum-Versprechen. Stufen werden fertig, wenn ihre Kriterien bewiesen sind.
