# Liste (Ronny Go 2026-12-30 11:18) + Plan
1. Alle bestehenden Häuser PBR 1024, betretbar/Kollision erhalten
2. Alle Deko Brunnen/Stände/Zäune/Lampen/Fässer/Kisten fotorealistisch
3. Bäume/Natur PBR
4. Figuren Kleidung/Haut-Texturen
5. Screenshot Stadt vorher/nachher selbst ansehen ehrlich
6. Tests grün, Editor, FPS/Dreiecke
7. NICHTS live ohne Ronny Go. Dialog-Überlappung Tammo mit fixen.

Plan wie/wo/wann/was:
- Bestand: catalog.ts (384x 'plain' ohne Textur = Hauptursache flacher Look), loader/grafik-material, figures.ts, style.css Dialog.
- Umbau: plain/flora/Figuren bekommen triplanares Welt-Detail (Stoff/Haut/Deko-Korn) im Shader; Laub auf 1024er moss-PBR; UV-Kachel feiner (2,4->1,7 m); runde Deko feiner segmentiert; Dialog über Hotbar/Hilfe (z-index+Abstand).
- Beweis: Vorher-Screenshot v1.10 Stadt, Nachher gleiche Kamera per Playwright, selbst ansehen; Dreieck-/Draw-Call-Zählung; alle Test-Suiten; Editor-Build.
- Upload-Liste .v111-upload-dateien.txt, kein Push.

Endprüfung v1.11.0 lokal:
- [x] Häuser/Deko feinere PBR-Kachel + Mikrodetail, Kollision/betretbar unverändert (kein Geometrie-/Collider-Eingriff)
- [x] Laub moss-PBR, runde Deko feiner (Dreiecke Szene Haus 1,88 Mio, Draw Calls 281, VM SwiftShader 18 FPS - kein RTX-Urteil)
- [x] Figuren Korn, Dialog Tammo Fix
- [x] Screenshot v111b-haus angesehen vs v110: Haus-Material klarer, Hintergrund weiter sehr dunkel, Distanz-Unterschied klein - ehrlich kein Fotorealismus
- [x] Alle tools/test-*.mjs grün, Vitest 2/2, Build grün, Editor gleicher Look
- [x] Nichts gepusht/live, Upload-Liste .v111-upload-dateien.txt
