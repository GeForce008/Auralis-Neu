# Hotfixes – Auralis Neu

**Regel: Jeder Fix wird hier eingetragen – ohne Ausnahme.** Auch kleine. Wer einen Fehler behebt und ihn hier nicht einträgt, macht ihn für Ronny und die nächste KI unsichtbar. Ein Fix entfernt die Ursache aus den Daten; er versteckt sie nicht (z. B. Phantom-Kollision löschen statt Kollision abschalten).

## Vorlage (kopieren und ausfüllen)

```markdown
### HF-<Nummer>: <Kurztitel> (v<Version>, <Datum>)

- **Symptom:** Was Ronny/der Test gesehen hat (Screenshot/Log, falls vorhanden).
- **Ursache:** Die echte Ursache, nicht das Symptom. Datei/Modul nennen.
- **Fix:** Was geändert wurde – chirurgisch, nur das Nötige.
- **Beweis:** Wie geprüft wurde (Klick-Test, Screenshot, Log, PERF-Zeile vorher/nachher). Regel 5: funktional + gegen den Auftrag.
- **Offen:** Was nur auf Ronnys Gerät prüfbar ist und noch aussteht. „Nichts“ nur, wenn wirklich nichts offen ist.
```

## Einträge

### HF-10: PBR-Modelle im Editor unsichtbar/nicht editierbar (v1.7.1, 2026-12-29)

- **Symptom:** Ronnys Auftrag 28.12. 22:18 „denk an den editor den noch anzupassen an die neue version“ – die v1.7.0-PBR-Modelle standen hartcodiert in `src/world/pbr-modelle.ts`, waren in keiner Map, im Editor weder sichtbar noch platzierbar; eine veröffentlichte Map hätte sie nie mitgenommen.
- **Ursache:** v1.7.0 hat die glTF-Modelle als feste Platzierungsliste statt als Katalog-/Map-Objekte eingebaut.
- **Fix:** Katalog-Typen `pbr-fass/-kiste/-tisch/-felsen` (Kategorie „PBR-Modelle“, maßgenaue Editor-Vorschau, Fußabdruck-Kollision), Spiel rendert glTF instanziert aus den Map-Objekten (Chunks überspringen die Vorschau – kein Doppelbild), Seed-Migration alter Maps (`src/world/pbr-seed.ts`, `pbrSeedMigriert` optional in Format v1), 27 Seed-Objekte fest in `welt.json`, Ereignis-/Questgeber-Marker auf der Editor-Karte.
- **Beweis:** `npm run test:editor` (Katalog, Migration alt/gelöscht/Dungeon, welt.json), tsc/Build, Playwright Editor-Katalog + PBR platzieren + Spiel laden (siehe Release-Bericht v1.7.1).
- **Offen:** Einmal aus dem Editor veröffentlichen (Cloud-Live-Map trägt die Objekte dann fest); Look/FPS auf Ronnys RTX 3060.

### HF-9: Wasser-Endlossprung, Hofhund als Schaf, Sonne durch Wände (v1.6.1, 2026-12-28)

- **Symptom:** Space im Wasser gehalten = endlos hochspringen; Hofhund sah aus wie ein Schaf und stand im Gesicht; Sonne/Sonnenfleck glitchte durch Wände.
- **Ursache:** Schwimmzustand wurde schon bei `vy <= 1.5` am Sprungscheitel wieder aktiv und Space löste sofort erneut aus (`src/main.ts`); Hofhund hatte kein eigenes Modell (skalierter Wolf, Fallback Schaf) und Tiere ohne Mindestabstand; Schatten-Radius 7 weichzeichnete Licht um Kanten durch Wände, Sonnen-Glow ohne expliziten Tiefentest.
- **Fix:** Frischer Tastendruck pro Wasserhüpfer + Schwimmen erst nahe Oberfläche; `makeDog()` in `src/entities/figures.ts`, Schaf nur noch bei „Schaf“, 1,7-m-Abstand für Tier-NPCs und Herden; `depthTest` an Sonne/Glow/Kuppel/Wolken, Schatten-Radius max. 3.
- **Beweis:** `test:nachtraege` (inkl. 20-s-Simulation Space gehalten: max. Höhe unter Wasserlinie), `test:cloud`, tsc/Build, Playwright Hauptmenü.
- **Offen:** Look/Gefühl auf Ronnys RTX 3060.

### HF-8: Steinbrücke nicht begehbar, Holzbrücken-Deck schief/grob (v1.1.6, 2026-12-28)

- **Symptom:** Steinbrücke aus dem Katalog war im Spiel kein Boden (Durchfallen), Holzbrücke nur 7 grobe Decksegmente mit falscher Neigungsrichtung (Sägezahn statt Bogen), kein Uferanschluss, Geländer ohne Kollision (seitlich runterfallen), Pfeiler ohne Kollision.
- **Ursache:** `terrain.groundAt` kannte nur `bruecke`, nicht `steinbruecke`; Deckzahlen standen doppelt (catalog.ts vs. terrain.ts), Segment-Neigung `rx` mit falschem Vorzeichen; Kollision war rein 2D ohne Höhe, darum durfte das Geländer gar keinen Collider haben (unsichtbare Wand unter der Brücke).
- **Fix:** Neue gemeinsame Geometrie `src/world/bruecke.ts` (Profil/Breiten/Rampen) für Modell + `groundAt` (beide Typen) + Collider; beide Brücken komplett neu gebaut (Bohlen-/Pflaster-Deck, Geländer/Brüstung, Joche/Strompfeiler, Widerlager/Flügelmauern/Rampen, Laternen); höhenbewusste Collider (`y0/y1` in catalog.ts, Auswertung in collision.ts mit Terrain-Basis aus main.ts): Geländer wirkt nur auf Deckhöhe, Pfeiler nur darunter.
- **Beweis:** `npm run test:bruecke` (Profil, Begehung Rampe→Deck→Rampe Holz+Stein, echte Salzach-Brücken in welt.json ohne Sprung + Deck über Wasser, Geländer/Pfeiler oben/unten), tsc/Build, Playwright Editor+Spiel mit Screenshots (siehe Release-Bericht v1.1.6).
- **Offen:** Look/Begehung auf Ronnys PC (RTX 3060), Salzach-Brücken ggf. im Editor fein nachsetzen, wenn er die Rampen anders will.

### HF-7: Editor-Entwurf nur in localStorage, unveröffentlicht unsichtbar (v1.1.5, 2026-12-28)

- **Symptom:** Entwurf lag nur im localStorage (ein Browserdaten-Löschen = Arbeit weg), kein sichtbares Zeichen für unveröffentlichte Änderungen, keine Schließ-Warnung; Hilfe-Text behauptete fälschlich automatische Wiederherstellung statt Banner (v1.1.2).
- **Ursache:** `autosave()` in `src/editor/editor.ts` schrieb nur localStorage; `mapDirty` wurde nur in `commit()` gesetzt (Ziehen/Terraforming/Rückgängig nicht) und nirgends angezeigt; kein beforeunload, kein Cloud-Entwurf, Firestore-Regeln ohne Entwurfs-Pfad.
- **Fix:** Neues `src/editor/entwurf-speicher.ts` (IndexedDB + localStorage-Spiegel, Spiegel-Heilung, persistenter Speicher), Cloud-Entwurf `editor-drafts/<uid>` (+Chunks) in `src/net/firebase.ts`/`welt-paket.ts`, Regeln in `firestore.rules`, Dirty = Vergleich gegen Live-Baseline, Badge/Titel/Publish-Markierung, beforeunload nur wenn dirty, Banner mit Herkunft (lokal/Cloud), Veröffentlichen/Verwerfen räumt Entwürfe auf.
- **Beweis:** tsc/Build, `test:cloud` + neues `test:entwurf` grün; Playwright: Änderung → Autosave-Status/Badge, Reload → Live-Map + Banner → Entwurf laden, localStorage gelöscht → IndexedDB heilt, IndexedDB gelöscht → localStorage heilt, beforeunload nur dirty, Screenshot angesehen.
- **Offen:** Cloud-Entwurf live erst, wenn Ronny die neuen Firestore-Regeln in der Console veröffentlicht (FIREBASE.md) – bis dahin meldet der Editor den Fehler ehrlich und lokal gilt weiter. Echte Schließ-Warnung + Anmeldung auf Ronnys PC prüfen.

### HF-6: Grabspinne/Hafen/Lava/Admin-Keller/Ladezeit/Editor-Terraforming (v1.1.4, 2026-12-28)

- **Symptom:** Ronny-Screenshots: Grabspinne wie Ratte, Hafen-Boote/Wasserlinie kaputt, Lava wie belegtes Brot, Admin-Kellerportal führt ins Nichts, Map lädt unnormal lange (Benchmark 21,6 s), Editor ohne Salzbucht-Wasser, Terraforming hängt 2–5 s.
- **Ursache:** Spinne: Altmodell mit Kopf-Ball + Beinen teils am Hinterleib (Case-Bug selbst war in v1.1.3 schon gefixt, Routing geprüft). Hafen: Meer-Plane mit gerader Ost-Kante + flaches Box-Segel. Lava: zu viel helle Fläche im Shader. Admin: Spot teleportierte nur neben das Portal (12/22 statt Reise). Ladezeit: Cloud-Check bis 6 s blockierend vor Weltstart, Textur-Sets seriell, CPU-Arbeit erst nach Texturen, alle Chunk-Zellen synchron. Editor: Meer existierte nur im Spiel (leben.ts), Splat-Rechnung bei jedem Strich-Ende.
- **Fix:** Spinne neu mit Varianten; organische Uferlinie + Schaum, geblähtes Segel; Lava-Kruste/Risse; Admin reist direkt in Keller; Cloud im Hintergrund, Texturen parallel, Überlappung, Chunk-Streaming mit Spawn-Priorität, Phasen-Log; Editor-Meer + Ronnys Go-Knopf (Texturen erst auf Knopfdruck).
- **Beweis:** tsc/Build/test:cloud/test-items/test-sammeln grün, Playwright-Screenshots Spinne/Hafen/Lava/Keller/Editor-Meer + Go-Dirty-Test, Ladezeit-Log.
- **Offen:** Ladezeit/FPS/Look auf Ronnys RTX 3060 (Benchmark-Log), Terraforming-Gefühl im Editor.

### HF-5: Waldwolf sah aus wie Maus/Ratte (v1.1.3, 2026-12-28)

- **Symptom:** Ronny-Screenshot v1.1.2: Waldwolf klein, rund, rosa Pfoten/Schnauze – trotz „Wolf neu“ in v1.1.0.
- **Ursache (doppelt, im Playwright-Zoom gefunden):** 1. `main.ts` prüfte `name.includes('Wolf')` – aber „Waldwolf/Eichenwolf/Leitwolf“ enthalten „wolf“ klein, der Test war immer false, alle Wölfe fielen auf `makeRat()` zurück. Ronny sah buchstäblich eine Ratte mit Namensschild „Waldwolf“ (runde rosa Ohren, rote Augen, Schnurrhaare). Gleicher Bug bei Wald-/Grab-/Giftspinnen, Lavaelementar, Glutbestie, Strand-/Grabräubern und Aschenkultisten – das erklärt sein „fast alle Gegner sehen aus wie Mäuse“ (v1.1.1). Das „neue“ Wolf-Modell aus v1.1.0 wurde bei Gegnern nie angezeigt, nur beim Hund. 2. Auch das alte `makeWolf` selbst war ein Kugel-Rumpf mit gemergten Stummelbeinen ohne Animation.
- **Fix:** Komplette Gegner-Modellauswahl + Aggro/Tempo/Schaden in `main.ts` case-insensitiv (Kleinschreibung); Grabwächter→Skelett, Arachna→Spinne ergänzt. Modell komplett neu: schmaler langer Rumpf, Widerrist ~1,15 m, Körper ~1,6 m, 4 animierte Bein-Pivots (Trab), Kopf hoch, lange Schnauze/Fangzähne, große spitze Ohren, Mähne/Fellzacken, buschige Rute als Pivot, Biss-Sprung (`lungeT`), Rudel-Aggro + Leitwolf 1,28× in `main.ts`, gedeckte Farben statt Rosa.
- **Beweis:** Playwright-Screenshots Wolf groß im Bild (Seite/Front/Lauf) kritisch angesehen, tsc/Build/Tests grün. Details im Release-Bericht v1.1.3.
- **Offen:** Look/Animation auf Ronnys PC (echte Kamera/FPS).

### HF-4: Mauer-Segmente mit sichtbaren Nähten/Lücken (v0.8.1, 2026-12-27)

- **Symptom:** Ronny-Screenshot Stadtmauer: Segmente als Einzelstücke erkennbar, Kanten/Lücken zwischen ihnen. Wunsch: optisch ein großes Stück, Objekte einzeln bleiben.
- **Ursache:** Segmente stehen 8,6 m auseinander, Mauer-Geometrie war nur 8 m lang (Wehrgang 8,2 m) → 0,6-m-Lücke; Zinnen-Muster startete je Segment neu; Textur-UVs pro Objekt → Muster-Neustart an jeder Naht. Zaun gleich: 4,1-m-Abstand, Doppelpfosten an der Naht.
- **Fix:** `verbindbar`-Segmentlänge im Katalog (Mauer/Ruinenmauer 8,6 m, Zaun 4,1 m, Busch 1,7 m als Hecke); Geometrie füllt Länge + 2 cm Überlappung (Endkappen im Nachbarn versteckt), Zinnen/Pfosten periodisch; weltbasierte UVs (`weltUv` Chunks, `weltUvLokal` Editor) entlang der Segment-Achse; Editor-Rastung an Segment-Enden beim Setzen/Ziehen. Objekte bleiben einzelne Datenobjekte.
- **Beweis:** tsc/Build/test:cloud grün, Playwright-Screenshot Stadtmauer vorher/nachher angesehen, Editor-Segment-Rastung per Test-Hook geprüft.
- **Offen:** Look auf Ronnys PC.

### HF-3: AudioParam-Fehlerbanner + Wasser-Glanz überstrahlt (v0.8.0, 2026-12-27)

- **Symptom:** Ronny-Screenshot live v0.7.0: Fehlerbanner „Failed to set the 'value' property on 'AudioParam': The provided float value is non-finite.“ Zweiter Screenshot: Wasser/Ufer bei Dämmerung/Nebel mit hellem Reflexions-Streifen, dunkle Felsen.
- **Ursache:** Arpeggio-Wellenmuster in `src/engine/sound.ts` (`taktSpielen`, Richtung 1) lieferte Index = Tonanzahl (außerhalb des Arrays) → `toene[idx]` undefined → `midi(undefined)` = NaN → `osc.frequency.value = NaN`. Wasser: Fresnel-Himmelsmischung + Sparkle bei flachem Blickwinkel zu stark; Felsbrocken-Tönung zu dunkel.
- **Fix:** Dreieck-Index korrekt auf 0..len-1 begrenzt; defensive finite-Guards an allen variablen AudioParam-Setzungen (note/ton/rauschen/Loop-Filter/Lautstärken/dt). Wasser-Glanz gedämpft (Fresnel-Potenz 3, Himmelsanteil 0,42, Sparkle schmaler/schwächer), Felsbrocken heller getönt. Schärfe/Auto-Qualität unverändert.
- **Beweis:** Index-Rechnung per Node für alle Richtungen/Längen geprüft (vorher i=6 → Index 6 bei Länge 6), tsc/Build/test:cloud grün, Playwright Sound an + Regionen/Nacht/Schritte ohne PageError, Wasser-Screenshot Dämmerung vorher/nachher angesehen.
- **Offen:** Klang + Wasser-Look auf Ronnys PC/Monitor.

### HF-1: Bild „schwimmt“/wird beim Bewegen extrem unscharf (v0.4.0, 2026-12-27)

- **Symptom:** Ronny, live v0.3.0: Beim Bewegen schwimmt das Bild und wird extrem unscharf.
- **Ursache:** Kein TAA/Motion-Blur/Postprocessing und keine dynamische Auflösung im Code. Drei echte Ursachen: (1) Kamera wurde per Exponential-Lerp (`1-exp(-dt*22)`) hinterhergezogen – bei niedrigen FPS hinkt sie sichtbar nach und das Bild wirkt schwimmend; (2) PixelRatio war auf 2 gedeckelt statt volle Geräteauflösung; (3) Textur-Anisotropie nur 4, Boden in flachem Winkel matschig.
- **Fix:** Kamera kopiert die Zielposition direkt (kein Lerp), PixelRatio = volle `devicePixelRatio` (auch bei Resize, Spiel + Editor), Anisotropie = GPU-Maximum. Keine Auto-Qualität, Schärfe immer voll.
- **Beweis:** Code-Prüfung aller Kandidaten (dynamische Auflösung/TAA/Mip-Bias/KTX2 ausgeschlossen), tsc/Build grün, Playwright-Screenshots Stadt/Wald/Hafen scharf, Pointer-Lock-Test. Bewegungs-Schärfe auf echtem Monitor/GPU ist headless nicht beweisbar.
- **Offen:** Ronnys PC: Laufen + Kamera drehen – Bild muss scharf bleiben; falls nicht, Screenshot + PERF-Zeile + Monitor-Hz.

### HF-2: Klick ins Spiel fing die Maus nicht überall (v0.4.0, 2026-12-27)

- **Symptom:** Playwright: Klick auf HUD-Bereich fing die Maus nicht, F7 schon.
- **Ursache:** Pointer-Lock hing nur am Canvas-Klick; HUD-Elemente liegen darüber und schlucken den Klick.
- **Fix:** Klick irgendwo ins Spielfenster (außer Buttons/Eingaben/Menüs) fängt die Maus (`src/main.ts`).
- **Beweis:** Playwright: Klick fängt, F7 frei, F7 fängt wieder, ESC gibt frei.
- **Offen:** Gefühl auf Ronnys PC (Browser-Fokus, ESC-Verhalten).
