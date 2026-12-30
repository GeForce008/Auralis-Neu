# Changelog – Auralis Neu

Alle nennenswerten Änderungen, neueste zuerst. Format: Version – Datum – Stufe. Jeder Eintrag sagt ehrlich, was drin ist und was noch offen ist. Einzelne Bugfixes stehen zusätzlich in [HOTFIXES.md](HOTFIXES.md).

## v1.11.0 – Fotorealismus Bestand (2026-12-30, lokal, noch nicht live)
- Bestehende Häuser/Deko: UV-Kachel 2,4→1,7 m (1024er PBR feiner),
  triplanares Welt-Mikrodetail im Shader auch auf 'plain' (384 Flächen),
  runde Deko feiner segmentiert; betretbar/Kollision unverändert.
- Natur: Laub/Büsche auf 1024er moss-PBR statt plain.
- Figuren: Stoff/Haut/Fell-Korn über grafik-material.
- Fix: Dialog (Händler Tammo) über Hotbar/Fähigkeiten/Hilfe (bottom/z-index).
- Ehrlich: kein Fotorealismus wie Unreal; prozedurale Geometrie bleibt,
  Oberflächen wirken jetzt wie Material statt Plastik. Urteil RTX 3060 offen.

## v1.10.0 – Fotorealismus (2026-12-30, lokal, noch nicht live)
- **Blender-Fachwerkhaus eingebaut:** eigenes Blender-Modell
  (8,25 × 7,7 × 8,82 m, 3.556 Dreiecke), Diffuse auf 1024er
  Originale zurückgesetzt, alle Texturen 1024 WebP, Geometrie
  meshoptimizer-komprimiert, eingebettete glTF-Textdatei
  `public/modelle/fachwerkhaus_blender.gltf` (527 KB),
  MeshoptDecoder im Loader, Katalog-Typ `pbr-haus-blender`
  (Editor-Vorschau + Kollision), 3 Orte (Südtor, Seebrück, Fichtenhain) in
  `welt.json`, Kontakt-AO am Sockel stärker.
- **Boden CC0-Foto-PBR:** Poly Haven „Aerial Ground Rock“
  (Rob Tuytel, CC0) als KTX2-Set `felsboden` 1024
  (diff/nor/rough + diff als .b64), Fels-Layer nutzt echte
  Foto-Textur statt grau getönter Erde, Erd-Layer mit
  Foto-Korn gemischt, Editor kennt das Set.
- **Licht/Schatten:** Tagessonne 2,85→3,15, Fülllicht
  0,74→0,62, Exposure 1,16→1,12, Nebel klar 95–600 m
  (Luftperspektive); Editor gleiche Werte, Schatten-
  normalBias 0,6→0,05, Radius 7/4→3/2 wie im Spiel.
- Ehrlich: ein Haus-Modell + Boden-Set sind der Anfang,
  kein Fotorealismus der ganzen Welt; Häuser/Bäume sonst
  weiter prozedural/stilisiert. Urteil auf RTX 3060 offen.

## v1.9.0 – Großes Paket Punkte 2–5 (2026-12-30)
- **Häuser/Bäume echte CC0-Modelle:** 3 KayKit-Fachwerkhäuser/Schmiede
  (CC0, Kay Lousberg) + 3 Poly-Haven-Bäume (Tanne/Kiefer/Laubbaum,
  fotogrammetrisch, auf <15k Dreiecke dezimiert, Texturen 512),
  eingebettete glTF, Katalog-Typen `pbr-haus-*`/`pbr-baum-*`,
  15 Orte in `welt.json`, im Editor platzierbar, Kollision
  Fußabdruck/Stamm. Ehrlich: Häuser stilisiert/nicht betretbar,
  Bäume Jungbäume – Ergänzung, kein Ersatz aller prozeduralen.
- **Kampf wie New World:** Ausdauer 100, Ausweichen Alt (35, i-Frames
  0,35 s), Blocken F (50 %, Schild 80 %, Block-Bruch), leicht/schwer
  (Klick/halten, Faktor bis 1,9, Stagger), 3 Fähigkeiten je
  Waffengruppe auf 1/2/3 mit Cooldown, Waffen-Stufen 1–10 je
  Waffentyp mit Boni, Save rückwärtskompatibel (`kampf`).
- **Endgame:** 2 Weltbosse (Pyroth Ruinen, Fenrir Eichenwald) mit
  Spawn-Terminen, Phasen/Adds/Flächenwarnung/Enrage; Raid
  „Malachars Thron“ 3 Bosse + Wochensperre; PvP-Arena Salzstraße
  mit Ehre/Rangliste; Gilden-Krieg Feldlager mit Wellen/Punkten/
  Gebiets-Bonus. Ehrlich NPC-Kämpfer, kein Fake-Multiplayer
  (Ronny: Multiplayer in früher Phase nicht).
- **Handy:** Touch-Joystick/Kamera/Pinch, Knöpfe Angriff (tippen/
  halten, Bogen spannen), Ausweichen/Blocken/Springen/E/Trank,
  Menü-Reihe, kompaktes HUD nur auf Touch, Quest einklappbar,
  Safe-Areas, Querformat-Hinweis, manuelles Handy-Preset
  (Sichtweite 180, Schatten mittel, Flora 75 %; Schärfe/Texturen
  unangetastet, keine Auto-Qualität), einmalige Ja/Nein-Frage.
- Editor mitgezogen: gleiche Version 1.9.0, neue PBR-Typen im
  Katalog. Tests: kampf/endgame/touch/v190 + alle Suiten.
- Ehrlich offen: Look/Balance/Handy-Gefühl/FPS auf Ronnys Geräten,
  Benchmark-Log, Bauen ohne Touch-UI.

## v1.8.0 – Grafik-Paket: weg vom Kindergame-Look (2026-12-30, über Nacht lokal, Live nach Ronnys Freigabe)
- **Figuren komplett neu:** erwachsene Proportionen, Gesicht/Haare/Bart,
  Kleidung mit Falten/Saum/Gürtel/Stiefeln, Stoff-Variation statt
  flacher Farbflächen (Details im Bericht an Ronny).
- **PBR-Modelle erweitert (CC0 Poly Haven):** Bank, Laterne, Holzeimer,
  Feuerstelle, Farn als eingebettete glTF (Texturen 512 JPEG q82,
  Farn-Alpha PNG), Katalog-Typen `pbr-bank/-laterne/-eimer/
  -feuerstelle/-farn`, 26 Orte in `welt.json`, im Editor platzierbar.
  Verworfene Kandidaten (zu viele Dreiecke): Baumstumpf 41k,
  Schatztruhe 103k, toter Stamm 102k, Felsen-Set 63k, kleiner Baum 2M.
- **Boden/Natur/Licht:** Tiling gebrochen, erdige Palette, Grading/
  Kontakt-AO/Nebel, Laub unregelmäßiger mit Blatt-/Olive-Flecken und
  dunklem Unterwuchs, große Kronen feiner (Detail 2).
- **HUD:** dunkel-edel, kleiner, halbtransparent, PERF kompakt,
  Quest/Toasts ohne Überlappung, Handy-Layout ohne Overflow.
- Ehrlich offen: Look/FPS auf Ronnys RTX 3060 + Handy, Benchmark-Log.

## v1.7.2 – Offenes Paket abgearbeitet (2026-12-30)
- **Entsättigte Texturen live ohne Browser-Upload:** Die 11
  Diffuse-KTX2 aus v1.2.0 liegen als Base64-Textdateien
  `public/texturen/*_diff.ktx2.b64` im Repo; der Loader dekodiert
  sie per Blob-URL (Fallback: direkte .ktx2 lokal). Die 11
  PNG-Quellen bleiben lokal in `tools/texturen-src/` (nicht fürs
  Spiel nötig).
- **Lehm-Quelle:** Neuer Katalog-Typ `lehmgrube` (sichtbare Grube
  mit Lehmhaufen/Schaufel/Eimern/Schild, Kategorie Natur, im Editor
  setzbar), 10 Gruben in `welt.json` am Salzach-Ufer und bei den
  Dörfern/Städten. Sammel-Knoten gab es schon (Spitzhacke, 2–3 Lehm).
- **Firebase Cloud-Entwurf:** `firestore.rules` enthält
  `editor-drafts/{uid}` + Chunks (nur eigenes Konto) und
  `spieler/{uid}`; geprüft per `tools/test-v172.mjs`. Veröffentlichen
  muss Ronny einmal in der Firebase-Console (siehe FIREBASE.md).
- **Editor/Spiel-Konsistenz:** Eine Version 1.7.2 (`src/version.ts`),
  Lehmgrube erbt der Editor aus dem Spiel-Katalog.
- Ehrlich offen: Ronny einmal Editor „☁ Online veröffentlichen“,
  Firebase-Regeln veröffentlichen, Benchmark-Log (kommt morgen).

## v1.7.1 – Editor an v1.7.0 angepasst: PBR-Modelle sind Map-Objekte (2026-12-29)
- **PBR-Modelle platzierbar (Ronnys Auftrag 28.12. 22:18):** Fass,
  Holzkiste, Tisch und Felsen (CC0 glTF aus v1.7.0) waren hartcodiert
  in `pbr-modelle.ts` – im Editor unsichtbar und nicht editierbar.
  Jetzt echte Katalog-Typen `pbr-fass/-kiste/-tisch/-felsen`, eigene
  Kategorie „PBR-Modelle“ (📷) im Editor-Katalog, in jeder Map inkl.
  Dungeon platzierbar/verschiebbar/löschbar, Kollision über den
  Fußabdruck. Spiel rendert das glTF instanziert aus den Map-Daten
  (Chunks zeichnen die maßgenaue Editor-Vorschau-Geometrie nicht –
  kein Doppelbild); Editor zeigt die Vorschau-Form, das Spiel die
  Foto-Textur.
- **Migration ohne Verlust:** Die 27 bisherigen Orte stehen als Seed
  in `src/world/pbr-seed.ts` und fest in `welt.json`
  (`pbrSeedMigriert: true`, Format v1 bleibt, Feld optional). Eine
  alte Live-Map aus der Cloud (ohne PBR-Objekte/Marker) zeigt im
  Spiel weiter die Seed-Orte; der Editor übernimmt sie einmalig als
  Objekte und markiert ehrlich „unveröffentlicht“, bis einmal
  veröffentlicht wird. Wer alle PBR löscht und veröffentlicht,
  bekommt sie nicht wiederbelebt.
- **Schon im Katalog, jetzt geprüft:** Gasthaus, Gildenhaus,
  Reihen-/Fischer-/Berghaus und beide Brücken erbt der Editor aus
  dem Spiel-Katalog (Gebäude/Deko); Werkzeugleiste, Dreifach-
  Autosave, Unveröffentlicht-Badge und Schließ-Warnung unverändert.
- **Editor-Karte:** Dynamische Ereignis-Orte als orange Rauten
  (nur Oberwelt, reine Anzeige), Questgeber gold mit Ring statt
  türkis wie alle NPCs, Legende ergänzt.
- **Version:** Spiel und Editor weiter eine Nummer (`src/version.ts`),
  jetzt v1.7.1; Hauptmenü-Changelog ergänzt.
- Geprüft: tsc/Build, Test-Suiten inkl. neuem `test:editor`,
  Playwright Editor (Katalog/Platzieren) + Spiel (siehe Bericht).
- Ehrlich offen: Look/FPS auf Ronnys RTX 3060; einmal aus dem Editor
  veröffentlichen, damit die Cloud-Live-Map die PBR-Objekte fest
  trägt; 22 entsättigte Textur-Dateien aus v1.2.0 weiter nur per
  Browser-Upload (binäres KTX2 geht nicht über den Connector).

## v1.7.0 – Ruhe, Charakter-Bühne, Changelog, PBR-Modelle (2026-12-28)
- **Stimmen (Ronny):** Nur noch Questgeber (aus den Quest-Definitionen)
  und Hauptstory/Cutscenes sprechen hörbar. Alle anderen NPCs
  schweigen, Dialogtexte bleiben lesbar; kein Gruß-Geplapper/Toast
  mehr. F3 schaltet weiterhin alles an/aus.
- **Charakter-Bühne (Ronny):** Erstellung und Spiegeltisch spawnen den
  Charakter auf eine freie Wiese östlich von Grauwacht (100,90),
  blenden HUD/Menüs komplett aus, Charakter links groß im Bild,
  nur das Charaktermenü rechts. Danach exakt zurück an den alten Ort.
- **Changelog im Hauptmenü:** Knopf „📜 Changelog“ mit den letzten
  Versionen (Kurzfassung in `src/ui/changelog.ts`, ESC schließt).
- **PBR-Modelle (CC0 glTF, Poly Haven):** Fass, Holzkiste, Tisch und
  Felsen mit 1024er PBR-Texturen (Diffuse/Normal/ARM), eingebettete
  glTF-Textdateien unter `public/modelle/` (2,4 MB, lazy nach
  Welt-Load, blockiert den Start nicht). Je Modell ein InstancedMesh
  pro Teil (max. 5 Draw Calls für 27 Vorkommen), Distanz-Gating
  170 m, Grading wie der Rest der Welt. Platziert an Markt, Taverne,
  Hafen, Goldmarkt, Wald und Fluss. Lizenz/Autoren in LIZENZEN.md.
  Ehrlich: Häuser/Bäume von Poly Haven haben Millionen Dreiecke und
  sind browseruntauglich – Pipeline nimmt weitere glTF-Modelle mit
  einem Eintrag in `src/world/pbr-modelle.ts` auf.
- Geprüft: tsc/Build, Test-Suiten, Playwright (siehe Release-Bericht).
- Ehrlich offen: Bühnen-/PBR-Look und FPS auf Ronnys RTX 3060.

## v1.6.1 – Nachträge: Slots, Hofhund, Wasser, Sonne (2026-12-28)
- **5 Charakter-Slots pro Konto** im Hauptmenü: Charakter wählen,
  in leerem Slot neuen erstellen, Charakter mit Rückfrage löschen.
  Ohne Konto liegen die 5 Slots lokal im Browser, mit Konto online
  in `spieler/<uid>`; alte Einzelstände migrieren in Slot 1, andere
  Slots bleiben beim Löschen/Wechseln erhalten (Inventar, Quests,
  Lager, Basis, Aussehen je Charakter getrennt).
- **Wasser-Bug:** Space im Wasser gehalten ließ endlos hochspringen.
  Jetzt ein Hüpfer pro frischem Tastendruck und Schwimmen erst wieder
  nahe der Oberfläche statt Snap am Scheitelpunkt.
- **Hofhund:** eigenes Hundemodell (Schlappohren, Halsband, Zunge,
  Flecken) statt Schaf/Wolf-Fallback; Tiere und Herden halten
  mindestens 1,7 m Abstand und stehen nicht mehr im Gesicht.
- **Sonne durch Wände:** Sonnenscheibe/Glow/Himmel mit explizitem
  Tiefentest und kleinerem Schatten-Weichzeichner-Radius (3 statt 7),
  damit kein Sonnenfleck mehr durch Wände/Dächer leckt.
- Geprüft: tsc/Build, `test:cloud` inkl. Slot-Migration,
  neues `test:nachtraege` inkl. Wasser-Simulation, Playwright
  Hauptmenü-Slots (siehe Release-Bericht).
- Ehrlich offen: Slot-Wechsel/Löschen mit echtem Konto und
  Sonnen-/Hundelook auf Ronnys RTX 3060 prüfen.

## v1.6.0 – Welt lebt: Ereignisse, Gasthaus/Gilde, KI, Stimmen, Cutscenes (2026-12-28)
- **Dynamische Welt-Ereignisse (Strang A):** Markttag, Salzfest,
  Wolfsrudel, Karawane, Ascheregen, Erntefest, Sternschnuppen,
  Banditen an der Salzstraße – Kalender tickt mit Spieltag/Uhrzeit,
  Requisiten + Zusatz-NPCs spawnen sichtbar, Toast klein links,
  Buffs (XP/Gold/Schaden) wirken wirklich, Wetter-/Nacht-Stimmung.
- **Gasthaus + Gildenhaus:** Bei Wirtin Marla (und anderen Wirten)
  Essen/Trinken/Zimmer kaufen = Heilung + zeitlicher Buff, Zimmer =
  bis morgens schlafen. Gildenhäuser in Grauwacht/Salzbucht/
  Goldmarkt/Fichtenhain: Beispielgilden beitreten, eigene gründen
  (500 Gold, ab Stufe 5), Ränge, Gilden-Buff, verlassen. Stand
  (Name/Berufe/Buffs/Gilde/Spieltag/Kapitel) lokal + Cloud gespeichert.
  Gasthaus-/Gildenhaus-Gebäude + Fischer-/Berg-/Reihenhäuser in
  welt.json platziert (bestehende Häuser umgewidmet).
- **Grafik:** Nachtlicht-Pool mit Hysterese/Faden statt Aufploppen,
  Grafik-Material im Loader (Welt-Noise gegen Kachelung, Kontakt-AO,
  Rauheits-Variation, Materialwerte je Oberfläche; Emissive/Glas
  bleiben warm). Kein Ladescreen: kleine Welt-Aufbau-Fortschrittskarte.
- **KI (Strang C):** NPCs/Tiere mit Tagesablauf, Patrol, Herde,
  Flucht, Gruß und Stuck-Eskalation (Seitenschritt → Ziel aufgeben →
  gemeldeter Heimat-Reset); Gegner-Aggro unverändert, Treffer
  alarmieren Rudel/Herde. Patrol-Ziele nie in Hindernissen
  (Bürgerin Finn klebt nicht mehr am Brunnen). Armbrust ist jetzt
  Fernkampf (Fadenkreuz, Zielen, Bolzen, langsames Nachladen).
- **Stimmen:** Jeder NPC spricht mit eigener TTS-Stimme bei Dialogen,
  Quest-Szenen und Grüßen; F3 schaltet Stimmen an/aus (gespeichert).
- **Cutscenes:** Quest-Annahme/Abgabe und Kapitel-Intros (1–7,
  einmalig) mit Kamera-Fahrten, Letterbox, Untertiteln, Stimmen,
  E = weiter, ESC/Knopf = überspringen, Entscheidungen bleiben.
- **UI/Erklären (Strang B):** HUD-Aktionsleiste verdrahtet, F2 Hilfe,
  Tutorial-Ereignisse aus dem Spiel, Berufe-XP bei Sammeln
  (Holzfällen/Bergbau/Sammeln), Bauen und Schmieden. Charakter-
  Erstellung beim neuen Spielstart (Name/Aussehen, Kamera vorne),
  Spiegeltisch in Marlas Taverne (Kamera vorne + Rückkehr),
  Waffen-Anpassung nur an der Schmiede.
- Ehrlich offen: Look/FPS/Stimmen auf Ronnys RTX 3060/Windows prüfen;
  TTS-Stimmen hängen vom Gerät ab.

## v1.5.0 – Story-Tiefe: Aschekrone erzählt (2026-12-28)
- **Cutscene-Dialoge:** Alle 14 Hauptquests haben Annahme- und
  Abgabe-Szenen mit mehreren Sprechern (Letterbox, Weiter/
  Überspringen, E) statt Ein-Satz-Dialogen.
- **Entscheidungen mit Folgen (7):** Keller versiegeln oder
  Vorräte retten, Rudel ziehen lassen oder ausrotten, Lene
  verschonen oder ausliefern, Gruft-Schätze, Salzarbeiter,
  Korbins Schuld, Schicksal der Aschekrone. Folgen: Ansehen,
  Gold/XP, NPC-Erinnerungen, Korbin-Preis 8 statt 12 Gold.
- **Charaktere mit Motivation/Beziehungen:** Elna, Marla, Bram,
  Fenja, Runa, Korbin, Vera, Talia, Yara, Nyra, Hagen, Tammo –
  Profile + Ansehen im Questlog-Codex (J).
- **Lore-Codex:** 22 Bücher/Briefe/Gebietsgeschichten, freigeschaltet
  durch Quests und Betreten von Gebieten, im Questlog lesbar.
- **NPCs erinnern sich** an Entscheidungen und Taten; die Welt
  verändert sich sichtbar (Meldungen + Dialoge je Kapitel).
- **6 neue Quest-Ketten** mit Wendungen: Marlas Brief/Brams
  Antwort, Severins Wache (Verräter), Hildas Berg, Idas Sägewerk.
  Nebenquests haben Wendungen statt nur Töte-X.
- Speicherstand erweitert (Entscheidungen/Lore/Ansehen/Regionen),
  alte Stände laden weiter. Test: `npm run test:story`.

## v1.4.0 – Fadenkreuz, Ego-Ansicht, Animationen überall (2026-12-28)
- **Richtiges Fadenkreuz:** vier Linien + Punkt statt Punkt allein,
  Ziel-Markierung (rot/gold), Lade-Ring beim Bogen-Spannen,
  Treffer-X. Sichtbar in Ego-Ansicht, beim Zielen und mit
  Fernkampfwaffe (Bogen/Stab).
- **Bogen echt:** Rechtsklick halten spannt (Animation + Sehnen-
  Klang + Zoom), Loslassen oder Linksklick schießt einen Pfeil
  mit Schwerkraft; Schaden steigt mit der Ladung. Stab wirkt
  einen Zauber-Projektil mit Partikelspur.
- **Ego-Ansicht (V):** First Person mit Waffen-Viewmodel
  (Bogen/Schwert/Stab … in der Hand, Bob beim Laufen),
  Third Person wie bisher; Ansicht wird gespeichert.
  Zielen in Third Person über die Schulter mit Zoom.
- **Animationen komplett:** Teleport (Drehen/Glitzer), Kampf
  (Schlag/Bogen/Zauber), Treffer-Zucken Spieler+Gegner,
  Gegner-Tod (Umfallen statt Verschwinden), Loot-Bücken,
  Sammeln/Bauen (Hämmern + Funken), NPC-Sprechen/Arbeiten,
  Tiere Fressen/Alarm, Level-Up (Arme hoch + Goldglitzer),
  Spieler-Tod/Respawn, Trinken, Ausweichen (Alt),
  Sprung/Fall/Landung.
- **Schwimmen:** Fluss Salzach + Salzbucht-Meer – Körper im
  Wasser, Armzüge/Beinschlag, Spritzer + Platschen,
  Leertaste hüpft raus.
- Ehrlich offen: Look/FPS auf Ronnys RTX 3060; Pfeilflug und
  Ego-Waffe nur hier in SwiftShader-Screenshots geprüft.

## v1.3.0 – Figuren, Charakter/Waffen, Motivation (2026-12-28)
- **Figuren besser modelliert:** Gesicht mit Ohren/Brauen/Mund/Kiefer,
  geschichtete Kleidung (Weste/Saum/Schulterpolster/Taschen), segmentierte
  Arme/Beine mit Händen/Stiefeln, Idle-Atmung und Laufneigung.
- **Waffen sichtbar passend:** Schwert/Axt/Bogen/Stab/Dolch/Streitkolben
  eigene Modelle in der Hand, Ausrüstungswechsel aktualisiert sofort.
- **Charakter-Anpassung (C):** Haut, Haarfarbe/Frisur/Bart, Kleidung/Hose/
  Umhang, Körperbau, Griff- und Klingenfarbe; lokal + Cloud gespeichert.
- **Beim Schmied Bram (E):** Waffe bis +5 verbessern (+9 % Schaden je
  Stufe) und verzaubern (Feuer/Frost/Blitz/Gift/Licht, sichtbar + Bonus),
  Kosten Gold + Material.
- **Motivation/Finden:** deutlich mehr Gold/Pool-Loot, Ausrüstungs-Chance
  38 %+ statt 16 %+, bessere Seltenheiten, Pity-Garantie nach 4 Kills ohne
  Teil, höhere/hellere Loot-Beams, Loot-Punkte auf Minimap, Beute-Liste im
  Toast, mehr XP, Stufenbelohnung Gold+Trank, kritische Treffer.
- Ehrlich offen: Look/FPS auf Ronnys RTX 3060; Cloud-Anpassung braucht
  Login, lokal gilt sie auch ohne Konto.

## v1.2.1 – Editor-Start-Fix Werkzeugleiste (2026-12-28)
- Live-editor.html fehlte die #toolbar aus v1.1.6 (Push-Lücke), Editor
  startete nicht. editor.html jetzt mitgepusht; zusätzlich erzeugt der
  Editor die Werkzeugleiste selbst, falls eine alte editor.html aus dem
  Cache kommt – kein Absturz mehr bei Versions-Mismatch.

## v1.2.0 – Grafik-Überarbeitung: erwachsen statt Kindergame (2026-12-28)
- **Neue Farbpalette (entsättigt/erdig):** Knallgrün/Bonbon ist raus.
  Alle 11 eigenen 1024-Texturen neu eingefärbt (Gras Oliv, Putz Greige,
  Stroh grau-braun, Sand gedämpft, Ziegel/Dach verwittert) und als
  Diff-KTX2 neu kodiert; Normal-/Roughness-Maps unverändert (Höhen
  gleich). Dazu gedeckte Farb-Tints im Katalog: Dächer Ton/Schiefer/
  Stroh, Holz dunkler, Laub tiefes Oliv/Tannengrün, Blumen Wiesenfarben,
  Marktstände verwittertes Leinen statt Zirkus-Streifen, Portal
  gedecktes Violett statt Neon.
- **Shader-Farbgrading** (`src/engine/grading.ts`): Alle Standard-
  Materialien (Spiel, Figuren, Editor) werden im Shader entsättigt,
  Grün Richtung Olive gezogen, mit S-Kurve (Kontrast) und Split-Tone
  (kühle Schatten, warme Lichter). Kein Post-Processing, kein CSS-Filter
  im Standard-Stil, keine Extra-Draw-Calls, keine Unschärfe, keine
  Auto-Qualität – Schärfe bleibt voll. Laternen/Lava/Fenster (Emissive/
  Glas) bleiben ungegraded und dürfen warm leuchten.
- **Licht/Himmel/Nebel/Wasser:** Stahlblau-grauer Taghimmel statt
  Bonbon-Blau, gedämpfte Dämmerung, dunklere Nacht mit warmen
  Laternen-Pools, mehr Sonne + weniger Fülllicht (echte Schattenseiten),
  Nebel beginnt früher (Atmosphäre, kaschiert Chunk-Pop-in) und endet
  weiter als die Sichtweite. Wasser tiefes Blaugrün statt Pool-Türkis,
  Schaum/Kaustik ruhiger. Laternen glühen tagsüber kaum noch.
- **Bäume/Flora:** Laub-Cluster jetzt weich schattiert (verschmolzene
  Vertices, glatte Normalen) statt facettierter Low-Poly-Kugeln –
  gleiche Dreieckszahl. Grasbüschel Oliv, Pilze/Beeren/Blumen gedeckt.
- **Charaktere/NPCs erwachsener:** Kleinerer, länglicher Kopf mit Hals,
  längere Beine/Arme, schmalerer Rumpf, längerer Umhang; Hüte/Haare/
  Bart/Maske/Kapuze/Schürze/Kette/Rüstung an die neuen Proportionen
  angepasst. Kleidung/Haut/Haar entsättigt (kein Bonbon-Violett/Rot mehr).
- **UI dunkel-edel:** Anthrazit + gedecktes Messing statt Zitronengold,
  Serif-Titel mit Metallverlauf, kleinere Radien, ruhigere HP/XP-Balken,
  dezente Vignette auch im Standard-Stil. Editor zeigt denselben Look
  (Licht/Himmel/Grading angeglichen), Werkzeugleiste unverändert.
- **Unverändert:** Spielstand/Cloud, Welt-Daten, Kollision, Brücke und
  Werkzeugleiste aus v1.1.6, Draw-Call-Architektur (keine neuen
  Draw Calls), Texturauflösung 1024, keine Auto-Qualität.
- **Ehrlich offen:** Echte FPS auf Ronnys RTX 3060 und sein Look-Urteil
  stehen aus (hier nur SwiftShader-Screenshots Stadt/Wald/Hafen/Nacht/
  Dämmerung, vorher v1.1.6 gegen nachher v1.2.0). Die Draw-Call-Zahl
  schwankt je nach aktiven Zellen/NPCs (gemessen 74–228, vorher wie
  nachher gleicher Bereich) – das <150-Ziel ist in der Stadt mit vielen
  NPCs schon vor v1.2.0 nicht immer eingehalten gewesen.

## v1.1.6 – Brücke komplett neu + Werkzeugleiste (2026-12-28)
- **Brücke komplett neu (Holz + Stein, Salzach + alle):** Durchgehendes
  Deck im flachen Bogen (Holz: Querbohlen mit Farbwechsel, Längsträger,
  Querbalken; Stein: Pflaster-Fahrbahn mit Bordsteinen), Geländer mit
  Handlauf/Mittelholm/Diagonalen bzw. Steinbrüstung mit Decksteinen,
  Pfahljoche mit X-/Längsstreben bzw. Strompfeiler mit Eisbrecher-Nasen
  und Bogenring aus Keilsteinen, Stein-Widerlager mit Flügelmauern und
  Rampen als sauberer Uferanschluss, Laternen an den Enden (Stein auch
  Mitte). Eine Geometrie-Quelle (`src/world/bruecke.ts`) für Modell,
  Begehbarkeit und Kollision – Deck und Bodenhöhe laufen nie auseinander.
- **Begehbar + Kollision ehrlich:** Die Steinbrücke war vorher gar kein
  Deck (man fiel durch), jetzt sind beide begehbar inkl. Rampen ohne
  Stufe. Geländer/Brüstung und Pfeiler sind höhenbewusste Collider:
  oben hält einen das Geländer auf der Brücke, unter der Brücke kommt
  man durch (keine unsichtbare Wand), Pfeiler blockieren nur unten.
  Im Editor unter Deko als „Holzbrücke/Steinbrücke (begehbar)“ setzbar,
  Skalieren für breite Flüsse (Salzach-Brücken weiter s=1,7).
- **Zusätzliche Werkzeugleiste im Editor:** Senkrechte Leiste links
  neben der Welt (dockt ans linke Panel, wandert beim Einklappen mit,
  überlagert keine Panels, scrollt bei niedrigen Fenstern). Werkzeuge
  Auswahl/Verschieben/Drehen/Skalieren (Tasten 1–4, Ziehen wirkt auf
  die Auswahl, Snap 15°/0,05, Shift = fein), Kopieren/Einfügen/
  Duplizieren/Löschen, Rückgängig/Wiederholen, Auf Boden (H), Fokus,
  Größe ±10 %, Snap (mit Wert), Karte, Prüfung (öffnet Bericht rechts),
  Testen, Online. Tooltips mit Shortcuts, aktive Zustände gold,
  nicht mögliche Aktionen grau (z. B. ohne Auswahl/leere Zwischenablage).
- Grafik-Überarbeitung weg vom Kindergame-Look ist die nächste eigene
  Aufgabe (Release 3), hier bewusst nicht vermischt.

## v1.1.5 – Editor-Sicherung (2026-12-28)
- **Entwurf dreifach gesichert:** Jede Änderung wird automatisch als
  Entwurf gespeichert – IndexedDB (Hauptspeicher) + localStorage-Spiegel
  (sofort/synchron, Fallback) und, wenn angemeldet, als **Cloud-Entwurf**
  im eigenen Konto (`editor-drafts/<uid>`, Firestore-Regeln ergänzt).
  Autosave-Status unten rechts zeigt Zeit + Objektzahl + ehrlich, welche
  Stufen geklappt haben (💾 … lokal ✓ · ☁ Cloud-Entwurf ✓/✗/nur mit Konto).
- **Unveröffentlicht sichtbar:** Badge „● Unveröffentlichte Änderungen“
  oben, Punkt im Tab-Titel, Publish-Knopf markiert, Zeile im Map-Stand.
  Schließen/Neuladen warnt (beforeunload) **nur**, wenn wirklich
  unveröffentlichte Änderungen da sind. Rückgängig bis zur Live-Map
  schaltet die Warnung wieder aus (Vergleich gegen die Live-Baseline).
- **Wiederherstellung:** Editor startet weiter immer mit der neuesten
  Live-Map (v1.1.2), der neueste Entwurf (lokal oder Cloud) wird per
  Banner mit Herkunft/Zeit/Objektzahl angeboten, nie automatisch geladen.
  Cache-Teillöschung (nur localStorage oder nur IndexedDB weg) wird aus
  der jeweils anderen Stufe geheilt. Ehrliche Grenze: Komplettes
  Browserdaten-Löschen löscht IndexedDB + localStorage – dann hilft nur
  der Cloud-Entwurf (Anmeldung nötig; neue Firestore-Regeln einmal in der
  Console veröffentlichen, siehe FIREBASE.md).
- Veröffentlichen räumt den Entwurf (lokal + Cloud) auf; Verwerfen löscht
  ihn überall. Alt-Cloud-Schutz und Live-Map-Verhalten unverändert.
  Cloud-Entwurf überschreibt nie die Live-Map (`welt/live`).

## v1.1.4 – Spinne/Hafen/Lava/Admin/Ladezeit/Editor-Go (2026-12-28)
- **Grabspinne echte Spinne:** Modell komplett neu (kein Kopf-Ball mehr):
  flacher Vorderleib mit 8 Augen, schmale Taille, hoch gewölbter
  Hinterleib, 8 lange zweigliedrige Beine nur am Vorderleib
  (Spannweite ~4,1 m), Giftklauen, kein Rosa. Varianten Grab
  (aschgrau, Knochenkreuz), Wald (braun/grün), Sumpf (moosgrün),
  Arachna-Boss 1,5× schwarzviolett/gold. Case-Bug aus v1.1.3
  geprüft: Routing läuft über Kleinschreibung.
- **Hafen/Strand:** Meer-Uferlinie organisch statt gerader
  Plane-Kante (Noise-Ufer + Schaumsaum, Kai bleibt Wasser bis zum
  Kai), Fischerboot-Segel gebläht/segmentiert statt flacher Tafel.
- **Lava:** dunkle Kruste dominiert, dünne glühende Risse/Adern,
  tiefrot-orange, helle Stellen selten, langsames Fließen –
  kein „belegtes Brot“ mehr.
- **Admin Keller-Portal:** reist jetzt direkt in den Keller statt
  daneben zu teleportieren („führte ins Nichts“).
- **Ladezeit:** Cloud-Check blockiert den Start nicht mehr (bis
  6 s weg; Cache/Repo zuerst, Cloud danach im Hintergrund ohne
  Charakterverlust), Textur-Sets laden parallel, CPU-Arbeit
  (Splat/Terrain/Flora/NPCs) überlappt mit Textur-Laden, Chunk-
  Zellen um den Spawn zuerst, Rest streamt in Zeitscheiben nach
  (Benchmark wartet auf alle Zellen). Phasen-Timing im Log.
  Keine Auto-Qualität, keine Sichtweiten-Kürzung.
- **Editor:** Salzbucht-Meer sichtbar (wie im Spiel). Terraforming
  ohne 2–5-s-Hänger: erst terraformen, dann Knopf
  „▶ Texturen anpassen (Go)“ im Landschafts-Tab – erst dann
  Boden-Blend + Wege/Fluss neu. Bodenpinsel genauso.
- Kindergame-Grafik-Überarbeitung ist die nächste eigene Aufgabe,
  hier bewusst nicht vermischt.

## v1.1.3 – Wolf + Quest-Navi (2026-12-28)
- **Wolf komplett neu** (Ronnys Screenshot: „sieht immer noch aus wie
  Maus/Ratte“): Ursache gefunden – ein Groß-/Kleinschreibungs-Fehler
  ließ alle Wölfe auf das Ratten-Modell zurückfallen, er sah
  buchstäblich eine Ratte. Behoben, plus Modell komplett neu statt
  Kugel-Rumpf mit gemergten Stummelbeinen ohne Bein-Animation. Jetzt echte
  Wolf-Proportionen: Widerrist ~1,15 m, Körperlänge ~1,6 m, schmaler
  langer Rumpf, lange Beine mit Trab-Animation (diagonal), Kopf hoch
  mit langer Schnauze + Fangzähnen, große spitze Ohren, Nackenmähne,
  buschige Rute als eigenes Pivot, Biss-Sprung-Animation, Rudel-Aggro
  (einen reizen = alle kommen), Leitwolf deutlich größer, kein Rosa
  mehr an Pfoten/Ohren.
- **Quest-Wegweiser/Navi:** Goldener Marker ◆ auf dem Kompass,
  Richtungs-Pfeil mit Meter-Angabe am Bildschirmrand, Ziel-Marke
  (Lichtstrahl + schwebende Raute + Name/Entfernung) in der Welt,
  Raute auf Minimap und großer Karte, Ziel + Entfernung im
  Quest-Tracker. Standard folgt der Hauptstory; im Questlog (J)
  Quest anklicken = diese verfolgen, erneut klicken = Leitfaden.
  Ziele in Dungeons führen ans Eingangs-Portal, bewegliche NPCs
  (Korbin) werden live verfolgt.

## v1.1.2 – Editor zieht mit (2026-12-28)
- **Editor lädt die neueste Live-Map:** Start lädt immer die Live-Map
  (Repo, danach Cloud-Check). Ein alter lokaler Entwurf blockiert sie
  nicht mehr und wird nur noch per Banner angeboten (Entwurf laden /
  verwerfen / Live-Map behalten) – nichts geht verloren. Live-Maps
  werden nicht mehr als „Entwurf“ autosaved.
- **Alt-Cloud-Schutz auch im Editor:** Eine deutlich ärmere alte
  Cloud-Map wird verworfen (wie im Spiel v1.1.1), die aktuelle
  Live-Map bleibt; Hinweis + einmal veröffentlichen bringt die
  Cloud auf Stand. Eigene Änderungen werden nie still überschrieben.
- **„Eine Welt + Dungeon“ ist ein eigenes Menü** (Reiter 🗺
  Welt+Dungeon); Objekte/Landschaft/Liste/NPC sind daneben alle
  erreichbar, nichts liegt mehr über den Reitern.
- **Eine Versionsnummer für Spiel + Editor** (`src/version.ts`):
  Editor zeigt v1.1.2 statt des alten v0.4.0. Map-Stand (Quelle,
  Cloud-Version/Zeit, Objektzahl) steht im Welt-Menü und in der
  Statuszeile. Regel: Bei jedem Spiel-Release Editor/Map mitziehen.

## v1.1.1 – Bugliste (2026-12-28)
- **Leere Gebiete:** Ursache alte Cloud-/Cache-Map überschrieb die volle
  Repo-Welt. Schutz: Cloud-Map wird verworfen, wenn sie deutlich weniger
  Objekte/Regionen hat als die mitgelieferte Welt (Log-Hinweis, im Editor
  neu veröffentlichen). Goldmarkt/Friedhof/Seebrück/Steinfall/
  Fichtenhain/Holzfällerdorf sind in den Daten gefüllt.
- **Dungeon-Gegner:** Respawn 10 Minuten (Oberwelt 30 s).
- **Abbau nur an sichtbaren Objekten:** Knoten exakt an Baum/Fels/Erz/
  Salzberg/Heu; keine Zufallspunkte. Salzgrotte gibt Salz (Spitzhacke),
  kein Holz mehr. Lehm braucht noch ein Lehmgruben-Objekt im Editor.
- **Gegner-Modelle komplett neu:** Ratten hundegroß (Keller/Kanal/
  Seuche/Boss Groll), Keiler, Skelett/Priester/Bosse, Bandit/Räuber/
  Strandräuber/Hauptmann/Diebin, Kultist, Salz-/Eis-/Glutgeist,
  Lava-Elementar/Frostriese, Glutbestie – eigene Silhouette/Farben,
  Namensschild über Modellhöhe.
- **Spinnennetz:** echtes Radnetz aus Fäden statt Leuchttafel.
- **Lava:** Krustenplatten, glühende Adern/Blasen, Fließen/Pulsieren.
- **Sound:** Grillen −14 dB und tiefer/langsamer, Musik sanfter
  (Lowpass, leisere Pads, Atempausen, weichere Crossfades).
- **NPC-Wegfindung:** Ausweich-Sondierung ±35°/±70° um Hindernisse,
  Stuck-Erkennung (14 s) mit neuem Ziel.

## v1.1.0 – Grafik & Leben Max (2026-12-28)

Ronnys Benchmark auf der RTX 3060 (v1.0.0): 240 FPS Ø, 1 % Low 181,9,
Draw Calls max. 103, VRAM ≈ 44 MB. Seine Entscheidung: freie Leistung
für mehr Grafik und Leben nutzen, Ladezeit später. Ziel: weiter
> 120 FPS, Draw Calls < 150, keine Auto-Qualität, Schärfe voll.

- **Neue Standards:** Sichtweite 205 → 285 m (Regler bis 380),
  Schattenreichweite 46 → 72 m + weiche Kanten, Flora/Partikel
  100 → 135 %, Texturpaket Realismus als Standard. Gespeicherte
  Einstellungen werden nur bei exakten alten Standards einmalig
  gehoben, eigene Abweichungen bleiben. Preset Max: 340 m / 84 m /
  170 %. NPC-Sicht 42 → 62 m, Portale 125 → 175 m, Innenräume
  34 m/4 → 44 m/6 Gebäude.
- **Leben:** Wesen 289 → 794 (Herdentiere 79 → 266 inkl. 60 Hühner,
  Vögel 84 → 238, Fische 82 → 180, Falter/Libellen 44 → 110),
  dazu 68 Ambient-Bürger/Arbeiter/Tiere in Städten und Dörfern.
  Eine Galeone fährt jetzt wirklich im Hafenbecken (Route, Krängung,
  Kielwasser, 7 Draw Calls nur in Hafen-Nähe).
- **Flora:** Streu-Raster 14 → 10 m, Büschel 11.470 → 21.391
  (bei Dichte 1; Standard 135 % noch dichter, Kappe gegen
  Ladezeit-Explosion), größere Skalierung, mehr Büsche/Blumen,
  Wegrand/Ufer dichter. Draw Calls strukturell gleich (Zell-Merge).
- **Partikel/Wetter:** Pollen 600 → 1.800, Blätter 260 → 750,
  Glühwürmchen 140 → 420, Rauch 30 → 55 je Quelle, Regen
  900 → 2.200 Doppelstriche, Wolken 40 → 85, Sterne 700 → 1.400,
  klare Sichtweite im Nebel-System 190/540 → 215/625 m.
- **Shader/Texturen:** Realismus-Detail greift jetzt auch auf dem
  Boden (Anker-Bug behoben), zwei Detail-Skalen, stärkere Normalen,
  Flora-Wind mit Böenfront, Wasser mit Vertex-Bob/Kaustik/Glitzer.
- **Benchmark:** neues Segment Goldmarkt/Handelsstadt (11 Segmente).
- **Gegner:** 29 → ~150 in der Oberwelt (30 Rudel/Lager-Zonen:
  Wölfe, Banditen/Räuber, Spinnen, Skelette, Wildschweine/Keiler,
  Strandräuber, Kultisten), Patrol, Respawn 45 → 30 s, Aggro
  Wölfe 15 m, Schaden skaliert mit Gegner-Level. Wölfe komplett neu:
  echte Silhouette (Schnauze, Fangzähne, Ohren, Mähne, buschige Rute,
  1,14 m Schulterhöhe), Farbvarianten grau/braun/schwarz/weiß
  (Frostwolf), Spinne ~20 % größer (3,36 m Spannweite).
- **Bugfix:** „Unbekannte Item-ID: stroh“ – `stroh` und `lehm` fehlten
  im Item-Katalog (Sammeln/Bauen/Lager nutzten sie), jetzt ergänzt;
  Audit aller 36 Item-ID-Literale sauber, Laden alter Spielstände
  wirft bei unbekannten IDs kein Banner mehr.
- Ehrlich: FPS-Wirkung ist Schätzung (erwartet weiter deutlich über
  120 FPS, Draw Calls ca. 110–135 je Ort) – Beweis ist Ronnys
  neuer Benchmark-Lauf. Flora-Merge-Ladezeit steigt (~2× Flora-Anteil).

## v1.0.0 – MMORPG-Kern (2026-12-28)

- Jeder NPC eigenes Aussehen nach Rolle (Kleidung/Hut/Rüstung/
  Werkzeug, deterministische Variation, keine Klone).
- Waffen (30) + Rüstung (16), richtiges Inventar (Raster,
  Ausrüstungsslots, Stats, Vergleich), Loot-Pool mit Seltenheit
  Gewöhnlich→Legendär und Loot-Beam am Boden (E aufheben).
- Hausbau: Grundstück östlich von Grauwacht (86,86), Bau-Modus B,
  Tab Teil, R drehen, Klick bauen, X entfernen; Material sammeln
  (Holz/Stein/Erze/Obsidian/Schwefel/Salz, E abbauen, Respawn).
- 8 neue Dungeons (Eichengruft, Spinnenhöhle, Mine, Tempel,
  Kanalisation, Eishöhle, Salzgrotte, Aschenkern) + Vulkan-
  Unterwelt Aschenreich mit eigenen Quests, keiner wie der andere.
- Hauptstory „Die Aschekrone“ (7 Kapitel, 14 Hauptquests mit
  Leitfaden/Marker) + 16 Nebenquests; Handelsstadt Goldmarkt,
  Dörfer Seebrück/Steinfall/Fichtenhain mit Funktion.
- Lager strikt getrennt: Stadtlager nur in der Stadt, Hauslager
  nur im Haus/Basis (G einlagern, H entnehmen); Bau-Material
  zuerst Inventar, dann Hauslager.
- Firebase-Charakterstand erweitert (Inventar/Quests/Lager/Basis),
  alte Stände migrieren. Offen: Ronnys PC-Test (FPS Stadt-Spawn
  Draw Calls über Budget, Look, Bau-Gefühl).

## v0.9.2 – Benchmark als Kamera-Flug mit Effekt-Stresstests (2026-12-28)

- Benchmark komplett neu (Ronnys Feedback: „bissel fail“): statt
  Teleport-Messpunkten ein durchgehender Kamera-Flug auf sanften
  Splines mit Blickzielen – Spawn → Markt → Straße → Waldweg →
  Fluss/Brücke → Eichenwald → Salzbucht/Hafen/Schiffe → Ruinen →
  Friedhof → Nacht in Grauwacht → drinnen in der Taverne (ca. 90 s).
- Effekt-Stresstests je Segment: Kampf-Partikel/Zauber/Explosionen
  an Mobs im Eichenwald, Regen am Waldweg, Nebel am Friedhof, viele
  NPCs in der Stadt, Tiere an den Ruinen, Wasser/Hafen, Nachtlichter,
  Innenraum-Licht in der Taverne. Tageszeit/Wetter blenden sanft über.
- Fortschrittsanzeige mit Segment, Beschreibung und Live-FPS,
  Abbrechen per ESC/Knopf mit Teilergebnis. Charakter/Spielstand
  bleiben unverändert (kein Schaden, kein Speichern), Position/
  Zeit/Wetter/Kamera werden exakt wiederhergestellt.
- Log wie bisher kopierbar und als .txt, jetzt mit Segment-Tabelle
  (FPS Ø/min/1 % Low, Framezeit, Draw Calls, Dreiecke, Wetter/Effekt)
  plus Segment-Details.

## v0.9.1 – Einstellungsmenü fein granuliert + Textur-/Shader-Pakete (2026-12-28)

- Einstellungen mit Tabs Grafik/Audio/Steuerung/HUD/Tuning/Spiel
  (Hauptmenü + ESC), alles gespeichert und sofort wirksam, Presets
  Schärfe/Max, Ausgewogen, Performance (manuell, keine Auto-Qualität)
  plus Zurücksetzen.
- Grafik: PixelRatio, Schattenqualität/-reichweite, Sichtweite,
  Flora-/Partikel-Dichte, Wasser, Nebel, FOV, FPS-Limit, VSync-Hinweis.
- Texturpakete: Standard 1024, Hoch 1024+, Realismus (eigene
  Detail-Shader-Textur, kein Download), Leistung 512 (nur manuell).
  Shader-/Stil-Pakete: Realistisch, Kino, Fantasy, Düster.
- Audio Master/Musik/Effekte/Ambiente/UI einzeln; Steuerung Maus X/Y,
  Invertieren, Lauf-/Sprinttempo, Kamera-Distanz; HUD Skalierung,
  Kompass, Questtracker, PERF-Detailgrad; Spiel Tageslänge,
  Wetter-Häufigkeit, Schadenszahlen.

## v0.9.0 – Lebendige Welt, Hafen Salzbucht, Benchmark, Terraforming (2026-12-27)

- **Leben x4:** neues System `src/engine/leben.ts` – Tierherden,
  Vögel/Möwen, Fische, Insekten, Fahnen/Wimpel, schaukelnde Boote,
  Lagerfeuer-Rauch, NPC-Alltag; instanziert/gated fürs Draw-Call-Budget.
- **Salzbucht-Hafen:** mächtige Galeonen (Masten/Segel/Taue/Anker/
  Kanonenluken), Kai mit Kränen, Lagerhäuser, Fässer/Kisten/Netze,
  Wellenbrecher, Hafenarbeiter, Salzberge/Salzpfannen, Markt am Kai.
  Neue Katalog-Typen, im Editor setzbar.
- **Benchmark im Hauptmenü:** automatische Messpunkte (Spawn, Markt,
  Wald, Fluss/Brücke, Hafen, Ruinen, Nacht, drinnen), FPS Ø/min/
  1 % Low, Framezeiten, Draw Calls/Dreiecke/Texturen/VRAM, Systeminfo;
  Ergebnis-Log kopierbar und als .txt herunterladbar.
- **Terraforming im Editor:** Landschafts-Pinsel Heben/Senken/Glätten/
  Einebnen/Berg/Tal mit Radius/Stärke/weicher Kante, Undo/Redo,
  Objekte/Wege/Fluss/Boden-Blend reagieren, Höhenänderungen kompakt
  im Map-Format (`terrain.deltas`, alte Maps laden weiter),
  Spiel und Editor identische Terrainhöhe/Kollision.
- Segmente verschmelzen optisch (siehe v0.8.1-Eintrag unten, Teil
  dieses Releases).

## v0.8.1 – Segmente verschmelzen optisch (2026-12-27)

- Stadtmauer/Holzzaun/Ruinenmauer/Busch (Hecke): benachbarte Segmente
  wirken wie ein großes Stück, bleiben aber einzelne Objekte.
  Geometrie füllt die Segmentlänge exakt (Mauer 8,6 m statt 8 m mit
  0,6-m-Lücke, Zaun 4,1 m), Zinnen/Pfosten periodisch ohne
  Doppelung an der Naht, weltbasierte UVs (Muster läuft über die
  Naht durch) in Spiel und Editor.
- Editor: Segmente rasten beim Setzen und Ziehen an Enden
  gleichartiger Segmente ein (Position + Drehung).

## v0.8.0 – Editor-Übersicht + Hotfix Audio/Wasser (2026-12-27)

- AudioParam-NaN-Bug behoben (Arpeggio-Index außerhalb des Arrays,
  siehe HOTFIXES HF-3), finite-Guards im Sound-System.
- Wasser-Reflexion bei Dämmerung/Nebel gedämpft, Felsbrocken heller.
- Editor: Tabs Objekte/Landschaft/Liste/NPC klar getrennt, Kategorie-Chips mit Anzahl, Favoriten + Zuletzt benutzt, kompakte Kacheln; Landschaft (Wege/Fluss/Bodenpinsel/Flora) eigener Tab.

## v0.7.0 – Überraschungs-Paket (2026-12-27)

Ronnys Auftrag: Editor-QoL, Grafik, Sounddesign, Ambiente, Menü,
vernünftige Oberfläche – plus begehbare Gebäude mit Fenstern.

### Hinzugefügt / geändert
- **Begehbare Gebäude:** 16 Typen / 58 Gebäude mit Türöffnungen,
  eingerichteten Innenräumen (Möbel, Kamin/Kerzen, Theke, Betten),
  Glasfenstern (rein/raus sehen, nachts warm leuchtend), exakter
  Wand-Kollision mit freier Türlücke, Innenraum-Gating (max. +8
  Draw Calls), Kamera fährt drinnen näher ran. Wirtin Marla und
  Schmied Bram stehen jetzt drinnen. Vernagelt/verschlossen bleiben
  verlassenes Haus und Grabmal (Geschichte).
- **Editor-QoL:** Minimap mit Regionen/Objekten/Portalen/Spawn
  (Klick fliegt hin), Eigenschaften-Panel (Position/Drehung/Skala,
  „Auf Boden“), Validierungs-Bericht (schwebend, doppelte IDs,
  Portal-Ziele, Sammel-Fix), Shortcuts-Übersicht (?), Tag/Nacht-
  Vorschau, Statistik pro Region.
- **Menü/Oberfläche:** neues Hauptmenü, HUD mit Kompass/Quest-
  Tracker, echte Karte auf M (Regionen, Wege, Fluss, Spieler,
  klickbare Reisepunkte), Einstellungen (Musik/Effekte getrennt,
  Maus-Empfindlichkeit, Schatten), Ladebildschirm mit Tipps,
  Questlog (J) und Inventar (I) lesbarer.
- **Sound/Ambiente:** Musik pro Region (Stadt/Wald/Hafen/Nacht/
  Keller) mit Crossfade, Ambiente (Glocken, Vögel, Möwen/Wellen,
  Grillen/Eule, Tropfen), Schritte pro Untergrund, neue Kampf/UI-
  Sounds. Nur im Spiel, prozedural.
- **Grafik/Performance:** Himmel/Wasser/Partikel veredelt (Wasser
  jetzt mit Nebel/Nacht), NPC-/Fauna-/Schatten-Gating, Chunk-Build
  speicherschonender.

### Offen
FPS/Look/Klang auf Ronnys PC; Stadt-Spawn Draw Calls im VM-Test
weiter über Budget (viele NPCs im Blick), übrige Messpunkte darunter.

## v0.6.0 – Terrain-Blend-Pass (2026-12-27)

Ronnys Auftrag: Bodentexturen dynamisch ans Umfeld anpassen, Kanten
bei Wegen/Flüssen weicher, nichts mehr kachelmäßig.

### Hinzugefügt / geändert
- **Dynamisches Boden-Blending** (`src/world/ground.ts`): Splat-Steuerkarten
  (512² nur Gewichte, Detail bleibt 1024 KTX2) aus Regionen/Wegen/Fluss/
  Hangneigung/Noise; Shader mischt grass/moss/dirt/sand/stone/cobble mit
  Domain-Warp + Doppel-Sampling (zwei Skalen/Rotationen) gegen
  Kachelmuster, Makro-Tönung gegen große Einheitsflächen. Wald =
  Moos/Waldboden, Hafen = Sand/Erde, Stadt = Pflaster-Kern mit erdigem
  Ring, Klippen = Fels, Ufer = nasser Sand/Schlamm (dunkler + glatter).
- **Wege weich:** Alpha-Rand blendet ins Gras, unregelmäßige Breite,
  Spurrillen-Abnutzung, Gras wächst in den Wegrand; Splat malt den
  Wegboden zusätzlich weich ins Terrain.
- **Fluss weich:** Flachwasser heller, bewegte Schaumkante, Alpha-Ufer
  ohne harte Wasserlinie, Schilf am Ufer dichter.
- **Editor:** Weg/Fluss erzeugen automatisch weiche Übergänge; neuer
  **Bodenpinsel** (Gras/Moos/Erde/Sand/Fels/Pflaster, Radius 8–56 m,
  Map-Feld `groundPaint`, alte Maps laden weiter).

### Offen
Look/FPS auf Ronnys PC; Stadt-Spawn Draw Calls im VM-Test weiter über
Budget (NPCs, Bestand v0.5.0), übrige Messpunkte darunter.

## v0.5.0 – Ultra-Realismus-Pass (2026-12-27)

Ronnys Auftrag: Map ultra realistisch – Grafik, Aufbau, Fauna,
visuelle Effekte, mehr Häuser, fahrender Händler, Mobs, Teleporter,
Ruinen, kaputte Häuser. Ehrlich: Browser-WebGL, keine PS5 – aber
Maximum im Budget (Draw Calls, 1024-KTX2, keine Auto-Qualität).

### Hinzugefügt / geändert
- **Himmel:** Gradient-Kuppel mit Sonnenglut, Sonnenscheibe + Glow,
  40 driftende prozedurale Wolken (1 Draw Call), Dämmerung/Nacht/
  Wetter färben alles. **Effekte:** Pollen, fallende Blätter,
  Schornstein-Rauch, Glühwürmchen nachts, Teleporter-Glitzer
  (5 Points-Systeme). Fensterlicht + Nachtlicht-Pool (8 echte
  Punktlichter an nächsten Laternen/Fackeln/Teleportern),
  Schatten 4096 + Radius, Wasser mit mehr Fresnel/Schaum.
- **Welt gefüllt:** 991 Objekte, 58 NPCs. Stadt-Vororte mit
  Fachwerk/Steinhäusern, Gärten, Springbrunnen, Groß-Marktständen,
  Straßenlaternen; Dorf im Westen, alte Ruinen im Osten
  (Tempel/Turm/kaputte Häuser), Friedhof mit Kapelle, Banditenlager
  im Wald, Höhlen-Eingang, Wassermühle, mehr Hafen-Häuser.
  Katalog 50 → 73 Typen, alles im Editor setzbar.
- **Teleporter:** Steinkreis-Teleporter Ruinen ↔ Friedhof ↔
  Eichenwald ↔ Salzbucht mit Glitzer-Effekt.
- **Leben:** Fahrender Händler Korbin mit Pferd + Karren fährt
  Salzbucht ↔ Grauwacht ↔ Eichenwald, hält an Halten und bei
  Spielernähe, verkauft Heiltränke für 12 Gold (E). Neue Mobs:
  Wildschweine/Keiler, Wald-/Grabspinnen, Skelettkrieger,
  Banditen (+Hauptmann), dazu Ziegen/Katzen/Fuchs als eigene
  Modelle, alle mit Gang-Animation.
- **Performance:** Schatten nur nah (Schattenkamera ±46 m),
  NPC-Sichtweite 58 m, Flora-Dichte 1,35.

### Offen
FPS/Look/Sound auf Ronnys PC; Stadt-Spawn Draw Calls im
SwiftShader-Test über Budget (viele NPCs im Blick), Markt/Dorf/
Ruinen darunter – echte GPU entscheidet.

## v0.4.0 – Eine Welt: Wege, Fluss, Flora/Fauna, neue Bäume (2026-12-27)

Ronnys Auftrag: keine 50.000 Einzel-Maps – Grauwacht, Eichenwald und
Salzbucht in EINER großen Map, dazu Gehwege, belebtere Flora/Fauna,
schönere Bäume, Flüsse, alles im Editor baubar. Plus Maus fangen
(F7) und Blur-Fix beim Bewegen.

### Hinzugefügt / geändert
- **Eine Oberwelt** `src/maps/welt.json`, **1792 m**, 819 Objekte,
  36 NPCs: Grauwacht (Mitte), Eichenwald (südlich, z +560),
  Salzbucht (nördlich, z −560) als Regionen in einer Map, nahtlos
  begehbar ohne Portal-Zwang. Gebiete-Menü (M) und Schnellreise-
  Portale sind Reisepunkte in derselben Welt. Keller bleibt eigene
  Dungeon-Instanz, Ausstieg exakt am Taverne-Portal.
- **Wegenetz:** Pflaster-Hauptstraße durch Grauwacht, Waldweg in den
  Eichenwald, Salzstraße zur Salzbucht, Uferpfad – Bänder folgen dem
  Terrain, Wege glätten den Boden.
- **Fluss „Salzach“** vom Eichenwald an Grauwacht vorbei zur
  Salzbucht: animierte Wasserfläche, eingegrabenes Bett, Schilf am
  Ufer, zwei begehbare Holzbrücken an den Wegen.
- **Flora:** ~9.700 automatisch gestreute Büschel (Gras, Büsche,
  Blumen, Farn, Schilf, Pilze), windbewegt, dichter im Wald,
  nichts auf Wegen/im Wasser; Dichte im Editor einstellbar.
  **Fauna:** Vogelschwärme, Schmetterlinge, Rehe/Hasen/Füchse/
  Möwen als eigene Modelle, Fluchtverhalten; Wölfe bleiben Gegner.
- **Bäume neu:** gebogene Stämme mit Wurzeln und Ästen,
  mehrschichtige organische Kronen in natürlichen Grüntönen –
  Eiche, Laubbaum, Kiefer (Schirmkrone), Tanne, Birke, Busch.
  Kollision nur am Stamm. Katalog jetzt 50 Typen (u. a.
  Grasbüschel, Schilf, Farn, Blumenwiese einzeln setzbar).
- **Editor:** „Weg malen“ und „Fluss setzen“ (Punkte klicken,
  Enter fertig), Weg-Art/Breite, Fluss-Breite/Tiefe/Wasserhöhe,
  Flora-Dichte, Regionen-Liste fliegt in der einen Welt zum Ort,
  Keller lädt als Dungeon. Editor-Terrain = Spiel-Terrain (gleiche
  Klasse, Wege/Fluss wirken identisch).
- **Maus fangen (Pointer Lock):** Klick ins Spiel fängt die Maus,
  **F7** gibt frei/fängt wieder, ESC-Menü/Dialoge/Inventar/
  Gebiete geben frei. Hinweis klein im Spiel, kein Lock im Editor.
- **Blur-Fix:** siehe HOTFIXES HF-1 (Kamera-Lerp raus, volle
  PixelRatio, maximale Textur-Anisotropie; keine Auto-Qualität).
- Migration: Charakterstände aus den alten Einzel-Maps werden mit
  Regions-Offset in die eine Welt versetzt. Alte Cloud-Einzelmaps
  (grauwacht/wald/hafen) werden nicht mehr geladen – neue Welt im
  Editor einmal „Online veröffentlichen“, dann gilt sie für alle.
- Performance: 192-m-Zellen, Sichtweite 205 m, NPC-/Portal-/
  Namensschild-Distanzgating, Terrain-Kacheln. Playwright/VM
  (SwiftShader, kein GPU-Maß): Draw Calls Stadt-Spawn 136,
  Marktplatz 102, Waldweg 115, Waldbrücke 58–138, Eichenwald
  93–151, Fluss 83, Hafenbrücke 87, Salzbucht 79–123, Keller 35;
  33 Texturen, VRAM-Schätzung 43,9 MB. Echte FPS: Ronnys PC.

### Offen
- Ronnys PC: FPS + PERF-Zeilen je Region, Bildschärfe in Bewegung,
  Maus-Fangen/F7-Gefühl, Baum-/Fluss-/Wege-Look, Editor Fluss/Weg
  selbst bauen, Brücken überqueren. Quest/Kampf-Tiefe Stufe 3,
  Server Stufe 4.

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
