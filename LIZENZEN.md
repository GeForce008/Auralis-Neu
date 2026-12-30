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

## PBR-Modelle (CC0, Poly Haven, v1.7.0)

Alle Modelle von [Poly Haven](https://polyhaven.com/), Lizenz
**CC0 1.0** (Public Domain, Redistribution erlaubt, keine
Namensnennung nötig – Autoren hier freiwillig genannt). Texturen
1024 (Diffuse/Normal GL/ARM), als eingebettete glTF-Textdateien
unter `public/modelle/` (Texturen JPEG q82 neu kodiert, Geometrie
unverändert). Geprüft 2026-12-28 über die Poly-Haven-API
(`api.polyhaven.com/files/<modell>`).

| Modell | Quelle | Autor(en) | Datei |
|---|---|---|---|
| Barrel 03 (Fass) | https://polyhaven.com/a/barrel_03 | Serhii Khromov | `public/modelle/barrel_03.gltf` |
| Wooden Crate 02 (Holzkiste) | https://polyhaven.com/a/wooden_crate_02 | James Ray Cock, Jurita Burger | `public/modelle/wooden_crate_02.gltf` |
| Painted Wooden Table (Tisch) | https://polyhaven.com/a/painted_wooden_table | Kirill Sannikov | `public/modelle/painted_wooden_table.gltf` |
| Moon Rock 02 (Felsen) | https://polyhaven.com/a/moon_rock_02 | Rico Cilliers, Greg Zaal, Jenelle van Heerden | `public/modelle/moon_rock_02.gltf` |

| Painted Wooden Bench (Bank) | https://polyhaven.com/a/painted_wooden_bench | Kirill Sannikov | `public/modelle/painted_wooden_bench.gltf` |
| Wooden Lantern 01 (Laterne) | https://polyhaven.com/a/wooden_lantern_01 | James Ray Cock | `public/modelle/wooden_lantern_01.gltf` |
| Wooden Bucket 01 (Eimer) | https://polyhaven.com/a/wooden_bucket_01 | James Ray Cock | `public/modelle/wooden_bucket_01.gltf` |
| Stone Fire Pit (Feuerstelle) | https://polyhaven.com/a/stone_fire_pit | Sebastian Platen | `public/modelle/stone_fire_pit.gltf` |
| Fern 02 (Farn) | https://polyhaven.com/a/fern_02 | Rob Tuytel, Rico Cilliers | `public/modelle/fern_02.gltf` |

Texturen der v1.8.0-Modelle auf 512 JPEG q82 verkleinert (Farn-Alpha PNG), Geometrie unverändert, geprüft 2026-12-30.

## PBR-Häuser und -Bäume (CC0, Strang 2)

Echte Modelle statt prozeduraler Häuser/Bäume, alle **CC0 1.0**
(Public Domain, Redistribution erlaubt, keine Namensnennung nötig –
Autoren freiwillig genannt), geprüft 2026-12-30. Alle als
eingebettete glTF unter `public/modelle/`, Texturen 512 (JPEG,
Alpha als PNG), Geometrie quantisiert (KHR_mesh_quantization).

### Häuser – KayKit Medieval Hexagon Pack

Quelle: https://kaylousberg.itch.io/kaykit-medieval-hexagon
(Pack-Repo: https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0,
LICENSE.txt im Pack: „Creative Commons Zero, CC0“), Autor
**Kay Lousberg**. Atlas-Textur 1024 → 512 JPEG, leicht entsättigt/
abgedunkelt (weniger Bonbon), Geometrie unverändert.

| Modell | Datei | Dreiecke |
|---|---|---|
| Building Home A (rot) | `public/modelle/building_home_a_red.gltf` | 1011 |
| Building Home B (rot) | `public/modelle/building_home_b_red.gltf` | 1393 |
| Building Blacksmith (rot, Schmiede) | `public/modelle/building_blacksmith_red.gltf` | 2410 |

### Bäume – Poly Haven (Fotogrammetrie, dezimiert)

Quelle: https://polyhaven.com/ (API `api.polyhaven.com/files/<modell>`,
1k-glTF). Originale 125k–1,07 Mio. Dreiecke je Baum, mit
gltf-transform/meshoptimizer auf <15k dezimiert; Zweig-/Blatt-Schicht
gedreht dupliziert (dichteres Laub ohne Zusatzdatei), ARM-Texturen
entfernt (Roughness fest), Laub-Normalmaps entfernt.

| Modell | Quelle | Autor(en) | Datei | Dreiecke |
|---|---|---|---|---|
| Fir Sapling (Jungtanne, Variante a) | https://polyhaven.com/a/fir_sapling | Rob Tuytel, Rico Cilliers | `public/modelle/fir_sapling.gltf` | 12191 |
| Pine Sapling Small (Jungkiefer, Variante a) | https://polyhaven.com/a/pine_sapling_small | Rob Tuytel, Rico Cilliers | `public/modelle/pine_sapling_small.gltf` | 11319 |
| Island Tree 02 (Laubbaum) | https://polyhaven.com/a/island_tree_02 | Rob Tuytel, Rico Cilliers | `public/modelle/island_tree_02.gltf` | 14281 |

## Fotorealismus v1.10.0 (2026-12-30)

| Bestandteil | Quelle | Lizenz | Datei |
|---|---|---|---|
| Fachwerkhaus (Blender-Modell) | Eigenes Werk, in Blender modelliert (`~/workspace/blender-haus/`, Skript `haus_bauen.py`), Texturen prozedural erzeugt (1024) | Eigenes Werk des Projekts | `public/modelle/fachwerkhaus_blender.gltf` |
| Aerial Ground Rock (Boden-Foto-Textur, diff/nor/rough 1024) | https://polyhaven.com/a/aerial_ground_rock, Autor Rob Tuytel, geprüft 2026-12-30 (MD5s gegen Poly-Haven-API) | CC0 1.0 (Redistribution erlaubt, keine Nennung nötig, Autor freiwillig genannt) | `public/texturen/felsboden_diff.ktx2` (+ `.b64`), `felsboden_nor.ktx2`, `felsboden_rough.ktx2` |

## Neue Assets aufnehmen (Checkliste)

1. Lizenz an der Quelle prüfen und wörtlich festhalten (Link + Lizenzname). „Free“ auf einer Download-Seite ist keine Lizenz.
2. Redistribution erlaubt? Wenn nein oder unklar: **nicht** ins Repo, Ronny fragen.
3. Eintrag in dieser Datei: Name, Quelle (URL), Lizenz, betroffene Dateien, ggf. geforderte Namensnennung.
4. Bei CC-BY: Namensnennung zusätzlich an der im Spiel vorgesehenen Stelle (Credits), sobald es eine gibt.
5. Asset in der kleinsten nötigen Form einbauen (keine Rohdaten-Berge), Texturen 1024 als KTX2.
