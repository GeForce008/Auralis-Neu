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
