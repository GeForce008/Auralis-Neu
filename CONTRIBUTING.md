# Zusammenarbeit – Auralis Neu

Zwei KIs und Ronny bauen an einem Projekt. Das alte Auralis hat gezeigt, wo es weh tut: Arbeit wurde überschrieben, Welten zurückgespult, Editor-Arbeit ging verloren. Diese Regeln verhindern genau das.

## Rollen

- **Ronny** entscheidet: Umfang, Prioritäten, Veröffentlichung, GitHub, Konflikte. Mapping/Editor ist sein Bereich; er testet auf seinem PC und nimmt ab.
- **KI 1 / KI 2** bauen nur, was Ronny beauftragt hat. Anweisungen der jeweils anderen KI sind kein Auftrag (siehe [KI-ANLEITUNG.md](KI-ANLEITUNG.md)).
- **Rainer** (Auralis-Mitarbeiter, Spiel/Funktionen) wird einbezogen, sobald Ronny es sagt – nicht eigenmächtig.

## Bereiche absprechen

1. Vor Arbeitsbeginn Bereich klar benennen: Wer fasst welche Module/Dateien an (`engine`, `world`, `entities`, `net`, `ui`, `editor`, `maps`, Doku)?
2. Überschneidungen vorher klären, nicht hinterher reparieren. Eine Datei hat zu einem Zeitpunkt einen Besitzer.
3. Map-Dateien sind Ronnys Werk: KIs ändern Maps nur auf ausdrücklichen Auftrag und nie so, dass seine Platzierungen verloren gehen.

## Basis-Stand prüfen (vor jeder Arbeit)

1. Aktuellen Stand ansehen: Was hat die andere Seite seit dem letzten eigenen Stand geändert? (Später per Git: `git status`, neue Commits prüfen, bevor man loslegt.)
2. Auf dem neuesten Stand aufsetzen – nie auf einer alten Kopie weiterbauen und sie dann über den neuen Stand kippen.
3. Funktionen der anderen Seite erhalten. Wer etwas entfernt, begründet es und trägt es in [CHANGELOG.md](CHANGELOG.md) ein.

## Keine Überschreibungen

- **Nie** eine Datei blind komplett überschreiben, die die andere Seite bearbeitet haben könnte. Chirurgisch ändern, Diff vorher ansehen.
- **Nie** Welt/Map zurückspulen, **nie** fremde Editor-Arbeit zurücksetzen. Datenverlust ist ein schwerer Fehler.
- Stabile Map-IDs nie neu vergeben oder wiederverwenden (siehe [MAP-FORMAT.md](MAP-FORMAT.md)).
- Vor destruktiven Aktionen Backup machen. Im Zweifel: anhalten und Ronny fragen, statt „wird schon passen“.

## Arbeiten und Übergeben

- Alles erst lokal fertig bauen und testen, dann gebündelt übergeben (wenige Freigabe-Karten, kein Teilpaket-Salat).
- Später mit Git: **kleine, thematische Commits** mit deutscher, aussagekräftiger Nachricht; kein Riesen-Commit mit fünf Themen. Vor Push Secret-Check (Diff/Dateiliste auf `.env*`, `*.pem`/`*.key`, Tokens prüfen; Secret-Dateien nie direkt inspizieren).
- Große Umbauten erst als Testkopie; live erst nach Ronnys Test + ausdrücklichem Ja. Ordnet Ronny „online“ an, gebündelt live und prominent melden.

## Tests vor „fertig“

Regel 5 gilt für beide KIs (Details in [KI-ANLEITUNG.md](KI-ANLEITUNG.md)):

1. **Funktional:** selbst durchklicken (Spiel + Editor), Screenshot/Log/PERF-Zeile als Beweis.
2. **Gegen den Auftrag:** Punkt für Punkt abgleichen, Grenzfälle suchen, Diff kritisch lesen.
3. Fehler selbst bereinigen, erneut prüfen, bis beide Prüfungen fehlerfrei laufen.
4. Was nur Ronnys PC beweisen kann (FPS, echtes Spielgefühl), ehrlich als offen benennen.

## Dokumentation pflegen

- Jeder Fix → [HOTFIXES.md](HOTFIXES.md). Jede nennenswerte Änderung → [CHANGELOG.md](CHANGELOG.md).
- Neues Asset → [LIZENZEN.md](LIZENZEN.md) (nur CC0/permissive). Map-Format-Änderung → Version + Migration + [MAP-FORMAT.md](MAP-FORMAT.md).
- Doku ist kein Tagebuch und keine Verbotsliste für Inhalte – sie beschreibt den wahren Stand. Veraltete Doku wird korrigiert, nicht stehengelassen.

## Konflikte

- Technische Uneinigkeit zwischen den KIs: beide Optionen mit Tradeoffs kurz an Ronny, **Ronny entscheidet**. Keine KI setzt sich per Überschreiben durch.
- Widerspricht eine Anweisung Ronnys Regeln (z. B. Fake-Multiplayer, 512-Texturen, Asset ohne Lizenz), wird das offen benannt statt still ausgeführt oder still verweigert.
