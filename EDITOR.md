# Editor – Bedienung (Stufe 2)

**Neu in v1.7.1 (Editor an v1.7.0 angepasst):** Die PBR-Foto-Modelle
(Fass, Holzkiste, Tisch, Felsen) stehen im Katalog unter der eigenen
Kategorie **📷 PBR-Modelle** und sind echte Map-Objekte: platzieren,
verschieben, drehen, skalieren, löschen – in jeder Map, auch im
Dungeon. Im Editor siehst du die maßgenaue Vorschau-Form, im Spiel
das Foto-Modell. Die 27 bisherigen Orte wurden einmalig als Objekte
übernommen: Lädt der Editor eine alte Live-Map ohne PBR-Objekte,
setzt er sie automatisch ein und zeigt „● Unveröffentlichte
Änderungen“ – einmal **☁ Online veröffentlichen**, dann sind sie
fest in der Live-Map. Gasthaus/Gildenhaus und die neuen Häuser
(Reihen-/Fischer-/Berghaus) stehen unter **Gebäude**. Auf der Karte
rechts sind **Ereignis-Orte** orange Rauten (Markttag, Karawane,
Banditen … – dort spawnt zeitweise etwas, am besten nichts zubauen)
und **Questgeber** gold statt türkis.

**Neu in v0.6.0:** Bodenpinsel im Katalog-Tab (Art + Radius wählen, „Boden malen“, in der Welt klicken, ESC fertig) – Übergänge entstehen automatisch weich; Weg/Fluss malen erzeugt ebenfalls weiche Boden-Übergänge wie im Spiel. **v0.5.0:** 23 neue Katalog-Typen (Fachwerk groß, Steinhaus, kaputt/verlassen, Ruinen-Tempel/Turm, Friedhof, Teleporter, Höhle, Wassermühle, Steinbrücke u. a.), NPCs/Portale wie bisher setzbar (Mob-Spawns = NPC Art „gegner“ mit Name Wildschwein/Spinne/Skelett/Bandit). **v0.4.0:** Eine Welt + Dungeon links oben (Grauwacht/Eichenwald/Salzbucht sind Regionen in einer Map, Klick fliegt dorthin; Keller lädt als Dungeon). Landschaft-Werkzeuge im Katalog-Tab: „Weg malen“ und „Fluss setzen“ (Punkte klicken, Enter/Doppelklick fertig, ESC abbricht), Weg-Art/Breite und Fluss-Breite/Tiefe/Wasserhöhe in den Eigenschaften, Flora-Dichte in den Map-Einstellungen, Bäume/Büsche/Gras/Schilf/Farn/Blumen einzeln im Katalog. Weiterhin: Mehrfachauswahl, Kopieren/Einfügen, Snap-Stufen, Kategorie-Filter, Autosave-Status.

Der Editor ist Ronnys Mapping-Werkzeug: Welt bauen, ohne Code anzufassen. Er arbeitet auf denselben Map-Dateien wie das Spiel (`src/maps/*.json`, Format v1) und demselben Objekt-Katalog – was du im Editor siehst, steht so im Spiel.

## Öffnen

1. Projekt starten (`START.bat` oder `npm run dev`, siehe [ANLEITUNG.txt](ANLEITUNG.txt)).
2. Im Browser die Editor-Seite öffnen (`editor.html`; die genaue Adresse zeigt das Startfenster).
3. Map wählen: Oberwelt oder eine Dungeon-Map. Die Map lädt vollständig in den Editor; das Spiel bleibt davon unberührt, bis du speicherst.

## Werkzeugleiste + Brücken (v1.1.6)

- **Werkzeugleiste:** Senkrecht links neben der Welt, dockt ans linke Panel und wandert beim Einklappen mit (überlagert keine Panels). **1 Auswahl** (Klick wählt, Ziehen verschiebt, Ziehen ins Leere dreht die Kamera), **2 Verschieben** (Ziehen auch ins Leere verschiebt die Auswahl), **3 Drehen** (links/rechts ziehen, Snap = 15°-Schritte, Shift = fein), **4 Skalieren** (hoch/runter ziehen, Objekte 0,1–3×, Snap = 0,05). Darunter: Kopieren/Einfügen/Duplizieren/Löschen, Rückgängig/Wiederholen, **Auf Boden (H)**, Fokus (F), Größe ±10 %, Snap mit Wert (G), Karte (M), Prüfung (öffnet den Bericht rechts), Testen, Online. Jeder Knopf hat einen Tooltip mit Shortcut; das aktive Werkzeug ist gold, gerade nicht mögliche Aktionen sind grau.
- **Brücken setzen:** Katalog → Deko → **Holzbrücke (begehbar)** oder **Steinbrücke (begehbar)**. Längs über den Fluss setzen: Mitte über dem Wasser, Rampen-Enden auf den Ufern, ggf. mit Skalieren größer stellen (Salzach: s≈1,7). Deck + Rampen sind im Spiel begehbar, Geländer/Brüstung hält einen oben, Pfeiler stehen im Wasser – unter der Brücke kommt man durch.

## Die Oberfläche

- **Mitte:** 3D-Ansicht der Map. Mit der Maus drehen/zoomen, um dich umzusehen.
- **Katalog (links):** alle platzierbaren Dinge, nach Gruppen sortiert (Häuser, Mauern, Bäume, Steine, Deko …). Jeder Eintrag zeigt Name und Vorschau.
- **Eigenschaften (rechts):** das gerade ausgewählte Objekt – Position, Drehung, Größe, plus Löschen.
- **Oben:** Map-Name, Speichern, Rückgängig/Wiederholen, „Im Spiel testen“, Entwurf-Status („Entwurf gesichert um …“).

## Karte, Eigenschaften, Prüfung, Vorschau (Editor-QoL)

Rechts im Editor, von oben nach unten:

- **Karte (Minimap):** Zeigt die ganze Map von oben – Regionen mit Namen, Wege (hell), Flüsse (blau), Objekte (gold), NPCs (türkis), Portale (violette Rauten), Spawn (grüner Ring) und die Kamera (weißer Punkt mit Sichtkreis). Norden ist oben. **Klick auf die Karte** fliegt die Kamera dorthin; ein Klick nahe einem Eintrag wählt ihn gleich aus. Knöpfe: „Ganze Map“, „Zum Spawn“, „Zur Auswahl“. Taste **M** klappt die Karte ein/aus.
- **Eigenschaften:** Typ, Position X/Z, Y-Offset über dem Boden, Drehung und Skalierung als Zahl **oder Regler** ändern, dann **„Werte anwenden“** (oder Enter im Feld) – ein Rückgängig-Schritt. Die absolute Höhe (Boden + Offset) steht daneben. **„Auf Boden (Y = 0)“** setzt ausgewählte Objekte exakt auf die Bodenhöhe. NPCs, Portale und Spawn stehen immer auf dem Boden; ihre Bodenhöhe wird angezeigt.
- **Tag/Nacht-Vorschau:** Regler (0–24 Uhr) oder Knöpfe Nacht/Morgen/Mittag/Abend ändern nur Licht und Himmel **im Editor** – die Map bleibt unverändert, es gibt keinen Sound. „Standard“ stellt das normale Editor-Licht wieder her. So siehst du vor dem Veröffentlichen, ob ein Platz nachts noch lesbar ist.
- **Prüfung (Validierungs-Bericht):** Listet Fehler und Warnungen mit Kategorie: schwebende oder eingegrabene Objekte (Y-Offset über ±0,6 m), doppelte IDs, Portale ohne oder mit fehlendem Ziel, NPCs ohne Namen, Einträge außerhalb der Map, unbekannte Typen und mehr. Filter: Alle/Fehler/Warnungen. **Klick auf einen Eintrag** springt dorthin und wählt ihn aus. Schwebende/eingegrabene Objekte lassen sich per Knopf alle auf einmal auf den Boden setzen.
- **Statistik:** Objekt-/NPC-/Portalzahlen, Wege+Flüsse, Draw-Call-Schätzung, **Objekte je Region** mit Anteil, Dichte pro Hektar und Balken (Klick fliegt zur Region) sowie die häufigsten Objekt-Typen.
- **Tastatur-Shortcuts:** Taste **?** (oder der ?-Knopf oben rechts) öffnet die vollständige Übersicht aller Tasten.

## Platzieren

1. Im Katalog ein Objekt anklicken.
2. Mit der Maus über die Welt fahren – eine Vorschau folgt dem Boden.
3. Klicken setzt das Objekt ab. Es rastet auf der Geländehöhe ein; in Abflachungs-Zonen (Stadt) steht es eben.
4. Weiter klicken setzt weitere Exemplare; `Esc` oder Rechtsklick beendet das Platzieren.

Jedes gesetzte Objekt bekommt automatisch eine stabile ID. Darum musst du dich nie kümmern – und IDs werden nie wiederverwendet, auch nicht nach Löschen.

## Auswählen, Verschieben, Rotieren, Größe

1. Objekt in der Welt anklicken – es wird markiert, rechts erscheinen seine Werte.
2. **Verschieben:** mit der Maus ziehen (bleibt auf dem Boden) oder Werte rechts direkt eintippen.
3. **Rotieren:** Dreh-Griff am Objekt ziehen oder Gradzahl rechts eintippen. Feinjustierung mit gehaltener `Shift`-Taste.
4. **Größe:** Regler rechts (1,0 = Standardgröße). Achtung: Die Kollision wächst mit – ein doppelt so großes Haus ist auch doppelt so „fest“.
5. **Löschen:** `Entf`-Taste oder Knopf rechts. Gelöscht ist gelöscht – aber Rückgängig holt es zurück (siehe unten).

## NPCs und Portale setzen

- **NPCs:** im Katalog unter „Bewohner & Gegner“ wählen (Händler, Questgeber, Wache, Gegner, Tier), platzieren, dann rechts Name, Level und Patrouillenradius eintragen (0 = steht still).
- **Portale:** Portal platzieren, Beschriftung eintragen (z. B. „Krypta betreten“) und Ziel wählen: Ziel-Map + Ziel-Portal. Portale kommen immer paarweise – der Editor warnt, wenn das Gegenportal fehlt. Beim Verlassen eines Dungeons kommst du exakt am Einstiegsportal heraus.

## Rückgängig / Wiederholen (Undo)

- `Strg+Z` macht den letzten Schritt rückgängig, `Strg+Y` (oder `Strg+Shift+Z`) wiederholt ihn.
- Das gilt für Platzieren, Verschieben, Rotieren, Löschen und Wertänderungen – die ganze Sitzung, nicht nur den letzten Klick.

## Speichern und Entwurf-Wiederherstellung

- **Entwurf-Autosave:** Der Editor sichert deinen Arbeitsstand laufend automatisch im Browser. Stürzt der Browser ab oder lädst du die Seite neu, bietet der Editor beim Öffnen an: **„Entwurf wiederherstellen“** mit Zeitangabe. Deine Arbeit geht nicht verloren.
- **Speichern:** Der Speichern-Knopf schreibt die Map als JSON (Format v1). Vorher prüft der Editor die Map; findet er Fehler (z. B. Portal ohne Ziel), zeigt er sie an und speichert nicht kaputt.
- Entwurf ≠ gespeicherte Map: Erst Speichern macht den Stand fürs Spiel gültig. Der Entwurf-Status oben zeigt immer, was gerade gilt.

## Im Spiel testen

1. Knopf **„Im Spiel testen“** drücken.
2. Das Spiel öffnet sich mit genau dieser Map – inklusive ungespeicherter Entwurf-Änderungen, damit du schnell prüfen kannst.
3. Durchlaufen, Kollision prüfen (gegen Wände laufen, durch Türen gehen), Portal benutzen und prüfen, ob du exakt am Gegenportal herauskommst.
4. Zurück im Editor weiterbauen. Gefällt es, speichern.

## Dungeon-Maps bauen

1. Neue Map anlegen oder vorhandene Dungeon-Map öffnen (z. B. `dungeon-krypta`).
2. Dungeons sind eigene Maps ohne Oberwelt: flacher Boden, eigene Räume, eigene Gegner.
3. Ausgangs-Portal setzen und als Ziel das Einstiegsportal der Oberwelt wählen – und umgekehrt in der Oberwelt das Eingangs-Portal auf den Dungeon-Ausgang zeigen lassen.
4. Mit „Im Spiel testen“ beide Richtungen prüfen: hinein und exakt am Eingang wieder heraus.

## Wenn etwas schiefgeht

- **Falsches Objekt gesetzt/gelöscht:** `Strg+Z`.
- **Browser abgestürzt:** Editor neu öffnen, Entwurf wiederherstellen.
- **Fehlermeldung beim Speichern:** Meldung lesen (sie sagt, welches Objekt/Portal gemeint ist), Ursache beheben, erneut speichern. Meldung nie wegklicken und „irgendwie“ weitermachen.
- **Etwas sieht im Spiel anders aus als im Editor:** Screenshot von beiden machen und mit Map-Name melden – das ist ein Bug, kein Bedienfehler.


## Map-Stand & Version (v1.1.2)
- Der Editor startet immer mit der neuesten Live-Map (Repo, danach
  Cloud). Ein lokaler Entwurf wird per Banner angeboten, nie
  automatisch statt der Live-Map geladen.
- „Eine Welt + Dungeon“ ist der Reiter 🗺 Welt+Dungeon; dort steht
  auch der Map-Stand (Quelle, Cloud-Version/Zeit, Objektzahl).
- Spiel und Editor teilen eine Versionsnummer (`src/version.ts`).
  Bei jedem Spiel-Release: Version dort + `package.json` +
  CHANGELOG erhöhen und Map/Editor mitprüfen.

## Entwurf-Sicherung & unveröffentlichte Änderungen (v1.1.5)
- **Dreifach-Autosave:** Jede Änderung sichert den Entwurf automatisch in
  IndexedDB + localStorage-Spiegel und – angemeldet – als Cloud-Entwurf
  im eigenen Konto. Status unten rechts: Zeit, Objektzahl, Stufen-✓/✗.
- **● Unveröffentlichte Änderungen:** Badge oben + Punkt im Tab-Titel.
  Gesichert ≠ veröffentlicht: Spieler sehen den Stand erst nach
  „☁ Online veröffentlichen“. Schließen/Neuladen warnt nur dann.
- **Start:** immer neueste Live-Map; neuester Entwurf (lokal/Cloud) wird
  per Banner angeboten (Herkunft, Zeit, Objektzahl), nie automatisch
  geladen. Verwerfen löscht lokal + Cloud, Veröffentlichen räumt auf.
- **Ehrliche Grenze:** Komplettes Browserdaten-Löschen löscht IndexedDB
  und localStorage. Dann rettet nur der Cloud-Entwurf – dafür anmelden
  und einmal die neuen Firestore-Regeln veröffentlichen (FIREBASE.md).
  Cache-Teillöschung (nur eine Stufe weg) heilt der Editor selbst.
