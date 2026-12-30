# Fotorealismus Auralis Neu – Liste + Plan (Ronny Go 2026-12-30)

## Liste (von Ronny geprüft, Go gegeben)
1. Blender-Haus fotorealistisch einbauen (~/workspace/blender-haus/, 1024 PBR, meshoptimizer)
2. Boden fotorealistisch: CC0-PBR statt Kachel
3. Licht/Schatten fotorealistisch: Sonne/Nebel/Kontakt
4. Screenshot-Beweis vorher/nachher selbst ansehen, ehrlich
5. Tests grün, Editor mitziehen
6. NICHTS live/pushen ohne Ronny Go, erst zeigen. Backup v1.9.0 hat Ronny schon.

## Plan wie/wo/wann/was
- Wie: erst Stand prüfen (erledigt: v1.9.0, PBR-Pipeline glTF-Text in
  public/modelle/, Boden-Splat in src/world/ground.ts + loader.ts,
  Licht in src/main.ts + engine/wetter.ts + editor/editor.ts).
  Kleine gezielte Tests, ein gründlicher Endcheck (Regel 5 entschärft).
- Wo: nur ~/workspace/auralis-neu (lokal), Blender-Quelle
  ~/workspace/blender-haus/, CC0-Textur tools/tooling/cc0/.
- Wann: jetzt, ein Durchlauf; Version lokal auf 1.10.0 (Spiel+Editor
  eine Quelle), Upload-Liste vorbereiten, KEIN Push.
- Was je Punkt:
  1. Fachwerkhaus-GLB per gltf-transform + meshoptimizer in eingebettete
     glTF-Textdatei (Connector kann nur Text pushen) nach
     public/modelle/fachwerkhaus_blender.gltf; MeshoptDecoder im
     GLTFLoader; Katalog-Typ pbr-haus-blender (Editor-Vorschau +
     Kollision Fußabdruck), PBR-Def + 3 Orte in welt.json (Grauwacht
     sichtbar, nichts überbauen/löschen), LIZENZEN.md-Eintrag.
  2. Poly-Haven-CC0-Set aerial_ground_rock (1024 diff/nor/rough) als
     KTX2 (+ .b64 für diff wie v1.7.2) nach public/texturen/ als Set
     'felsboden'; Boden-Shader: Fels-Layer nutzt echte Foto-Textur statt
     grau getönter Erde, dazu Foto-Detail-Mischung in Dirt/Wege;
     loader lädt Set mit, Editor-Materialien kennen es.
  3. Sonne/Hemi-Verhältnis + ACES-Exposure feinjustieren, Nebel-
     Luftperspektive, Schatten normalBias/radius gegen Leck/Akne,
     Kontakt-AO am PBR-Haus stärker; Editor gleiche Werte.
  4. Vorher-Screenshots (v1.9.0-Stand) + Nachher gleiche Kameras per
     Playwright (SwiftShader), selbst ansehen, ehrlich urteilen.
  5. tsc + Build + vorhandene Suiten + neue test-v110; Editor bootet,
     Katalog enthält neuen Typ.
  6. Upload-Liste .v110-upload-dateien.txt, Secret-Check, Bericht.
     Kein Push, kein Live.

## Endprüfung (am Ende ausfüllen)
- [x] 1 Haus eingebaut + im Spiel sichtbar (Screenshot)
- [x] 2 Boden CC0-PBR eingebaut (Screenshot)
- [x] 3 Licht/Schatten angepasst (Screenshot)
- [x] 4 Vorher/Nachher angesehen, Urteil ehrlich
- [x] 5 Tests grün, Editor mitgezogen
- [x] 6 Nichts gepusht, Upload-Liste bereit

Ergebnis 2026-12-30: v1.10.0 lokal fertig, NICHT gepusht/live (live v1.9.0).
Upload-Liste .v110-upload-dateien.txt (28 Dateien, Secret-Check sauber).
Screenshots test-screenshots/v110-vorher-stadt.png, v110-vorher-wald.png,
v110-nachher-stadt.png, v110-nachher-wald.png, v110-nachher-haus.png.
Ehrlich: Haus deutlich detailreicher als prozedurale Häuser, Boden-Erdflächen
mit Foto-Korn; Stadt-Pflaster weiter Raster, Weg-Bänder weiter glatt,
Gesamtbild kein Fotorealismus. Urteil RTX 3060/Handy offen.
