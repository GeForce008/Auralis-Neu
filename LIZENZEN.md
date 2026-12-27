# Lizenzen – Auralis Neu

Alles, was in Auralis Neu steckt, mit Lizenz und Quelle. **Regel für neue Assets:** Nur CC0 oder permissive Lizenzen (MIT, Apache-2.0, CC0, CC-BY mit Namensnennung hier). Nichts ins öffentliche Repo, dessen Lizenz Redistribution verbietet (z. B. Poliigon-Free). Jedes neue Asset wird **sofort** hier eingetragen – Name, Quelle, Lizenz, Datei. Ohne Eintrag gilt es als nicht freigegeben und fliegt wieder raus. Im Zweifel: nicht einbauen, Ronny fragen.

## Software

| Bestandteil | Verwendung | Lizenz |
|---|---|---|
| [Three.js](https://threejs.org/) 0.188 (`three`, `@types/three`) | 3D-Engine / WebGL-Rendering | MIT |
| [Vite](https://vitejs.dev/) 6 | Build-Tool / Dev-Server | MIT |
| [TypeScript](https://www.typescriptlang.org/) 5.7 | Sprache / Compiler | Apache-2.0 |
| [Basis Universal](https://github.com/BinomialLLC/basis_universal) (Transcoder unter `public/basis/`) | KTX2-Textur-Dekodierung im Browser | Apache-2.0 |

Die vollständigen Lizenztexte liegen in den jeweiligen Paketen (`node_modules/<paket>/LICENSE`) bzw. beim Basis-Transcoder im Upstream-Repository. MIT und Apache-2.0 erlauben Nutzung, Änderung und Weitergabe unter Beibehaltung der Lizenz-/Copyright-Hinweise.

## Eigene Inhalte

| Bestandteil | Herkunft | Lizenz |
|---|---|---|
| Textur-Sets grass, dirt, cobble, stone, brick, plaster, planks, roof, sand, moss, thatch (Stufe 2) (je diff/nor/rough, 1024 × 1024) unter `public/texturen/` (KTX2) und `tools/texturen-src/` (PNG) | **Selbst prozedural erzeugt** mit `tools/texturen-generieren.py` – keine fremden Vorlagen, keine Stock-Fotos | Eigenes Werk des Projekts; frei verwendbar im Rahmen von Auralis Neu |
| Map-JSONs unter `src/maps/` | Im Editor von Ronny / im Projekt erstellt | Eigenes Werk des Projekts |
| Sounds im Spiel (`src/engine/sound.ts`) | **Selbst prozedural erzeugt** (WebAudio, keine Audio-Dateien) | Eigenes Werk des Projekts |
| Code unter `src/`, Doku (`*.md`, `ANLEITUNG.txt`) | Im Projekt geschrieben | Eigenes Werk des Projekts; Weitergabe entscheidet Ronny |

## Neue Assets aufnehmen (Checkliste)

1. Lizenz an der Quelle prüfen und wörtlich festhalten (Link + Lizenzname). „Free“ auf einer Download-Seite ist keine Lizenz.
2. Redistribution erlaubt? Wenn nein oder unklar: **nicht** ins Repo, Ronny fragen.
3. Eintrag in dieser Datei: Name, Quelle (URL), Lizenz, betroffene Dateien, ggf. geforderte Namensnennung.
4. Bei CC-BY: Namensnennung zusätzlich an der im Spiel vorgesehenen Stelle (Credits), sobald es eine gibt.
5. Asset in der kleinsten nötigen Form einbauen (keine Rohdaten-Berge), Texturen 1024 als KTX2.
