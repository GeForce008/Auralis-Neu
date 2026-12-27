# Performance – Budgets, Messung, Regeln

Auralis Neu wird von Anfang an auf Performance gebaut, nicht nachträglich „optimiert“. Maßstab: eine dichte Stadt, die auf Ronnys PC flüssig läuft – bei voller Schärfe. **Performance wird nie über Unschärfe erkauft.**

## Harte Regeln (nicht verhandelbar)

1. **Keine Auto-Qualität.** Die Option existiert nicht. Kein heimliches Herunterschalten von Auflösung, Schatten oder Sichtweite.
2. **Schärfe immer voll.** Native Auflösung, WebGL als fester Standard.
3. **Texturen immer 1024 × 1024, nie 512.** Speicher wird über echtes Ausladen gelöst, nicht über kleinere Texturen.
4. **Echtes Ausladen:** Ferne 192-m-Zellen geben Geometrie, Instanzen und Kollision frei – unsichtbar schalten zählt nicht. Der Ressourcenzähler muss es beweisen.
5. **Erst messen, dann optimieren.** Jede Änderung, die „schneller“ sein soll, braucht eine Zahl vorher/nachher aus dem PERF-Overlay.

## Stand v0.5.0 (Ultra-Realismus, 1792 m, 991 Objekte, 58 NPCs)

192-m-Zellen, Sichtweite 205 m, Terrain in 4×4 Kacheln (Frustum-Culling),
Flora in dieselben Zell-/Material-Buckets gemergt, NPCs < 105 m,
Portale < 160 m, Namensschilder < 55 m. Playwright/VM (SwiftShader):
Draw Calls Stadt-Spawn 136, Marktplatz 102, Waldweg 115, Eichenwald
93–151 (je Blick/NPCs), Salzbucht 79–123, Keller 35; Dreiecke Stadt
~0,6 Mio., Wald bis ~1,3 Mio.; 33 Texturen, VRAM-Schätzung 43,9 MB.
VM-FPS ist kein GPU-Maß – echte FPS nur auf Ronnys PC.

## Budgets (Stufe 1)

| Größe | Budget | Warum |
|---|---|---|
| Draw Calls in der Stadt | **< 150** | Jeder Draw Call kostet CPU-Zeit pro Bild; tausende Einzelobjekte = Ruckeln, egal wie stark die Grafikkarte ist. |
| Draw Calls freie Landschaft | < 80 | Weniger Dichte, gleiches Prinzip. |
| Dreiecke sichtbar | < 1,5 Mio. | Großzügig für moderne GPUs, deckelt aber Modell-Wildwuchs. |
| Textur-VRAM (alle geladenen Sets) | < 512 MB | Rechnung unten; KTX2 macht das leicht erreichbar. |
| Ladezeit bis spielbar (lokal) | < 5 s | Kaltstart inklusive Texturen; gemessen auf Ronnys PC. |
| Bildrate Stadt (Ronnys PC) | Ziel 60 FPS, Minimum 30 FPS ohne Einbrüche | Erst sein Messwert zählt als Beweis. |

Budgets sind Obergrenzen, keine Ziele zum Ausreizen. Wer ein Budget reißen will, begründet es vorher gegenüber Ronny – nicht hinterher.

## Textur-VRAM: die KTX2-Rechnung

Ein PBR-Set = 3 Karten (diff, nor, rough), jede 1024 × 1024:

- **Unkomprimiert (RGBA):** 1024 × 1024 × 4 Byte = 4 MB pro Karte, mit Mipmaps ≈ 5,3 MB → **≈ 16 MB pro Set**.
- **KTX2/Basis (GPU-komprimiert, ca. 1 Byte pro Pixel):** ≈ 1 MB pro Karte, mit Mipmaps ≈ 1,3 MB → **≈ 4 MB pro Set**.
- Alle 8 Sets (grass, dirt, cobble, stone, brick, plaster, planks, roof) gleichzeitig geladen: **≈ 32 MB** statt ≈ 128 MB – und in der Praxis sind nur die Sets der geladenen Zellen im Speicher.

Darum KTX2: volle 1024er-Schärfe bei einem Viertel des Speichers. 512er-Texturen würden nur noch einmal sparen, was längst kein Problem ist – und das Bild sichtbar matschig machen. Verboten.

## Wie die Architektur die Budgets hält

- **96-m-Chunk-Zellen:** Die Map ist in Zellen geteilt; nur Zellen in Reichweite sind aufgebaut. Stadt-Detail belastet nicht die Landschaft und umgekehrt.
- **Merging:** Statische Geometrie einer Zelle wird pro Material zu wenigen großen Meshes zusammengefasst. 200 Mauern = 1 Draw Call statt 200.
- **Instancing:** Wiederholungen (Bäume, Steine, Zäune, Fässer) werden als Instanzen eines Modells gezeichnet – ein Draw Call für alle Exemplare einer Zelle.
- **Kollision aus Katalog-Fußabdruck:** ein schlanker Körper pro Objekt, generiert statt handgepflegt; ferne Zellen geben ihre Kollision mit frei.
- **Echtes Ausladen mit Ressourcenzähler:** Geometrien/Texturen werden gezählt; nach Verlassen einer Zelle sinken die Zahlen nachweislich. Wachsen sie über eine Laufrunde (Stadt → Landschaft → Stadt) immer weiter, ist das ein Leck und ein Bug.
- **Wenige Lichter, ein Schatten-System:** Jede zusätzliche dynamische Lichtquelle vervielfacht Zeichenarbeit und muss sich im Overlay rechtfertigen.

## Messen

### PERF-Overlay (im Spiel)

Einblendbar per Taste (im Spiel angezeigt) und immer ehrlich – keine geglätteten Wunschwerte. Zeigt mindestens:

```
FPS 58 | Bild 17,2 ms | Draw Calls 112 | Dreiecke 640k | Zellen 9/64 | Geometrien 210 | Texturen 24
```

- **FPS / Bildzeit:** Durchschnitt und schlechtester Wert der letzten Sekunde (Einbrüche zählen, nicht nur der Mittelwert).
- **Draw Calls / Dreiecke:** direkt gegen die Budgets oben prüfen.
- **Zellen geladen/gesamt:** zeigt, ob das Chunk-System greift.
- **Geometrien/Texturen (Ressourcenzähler):** Auslade-Beweis – nach Weglaufen müssen die Zahlen sinken, nach Rückkehr aufs Ausgangsniveau, nicht darüber.

### Debug-Log

Sichtbar im Spiel/Editor, ab der ersten Zeile: Map geladen (Name, Objekte, Zellen), Texturen geladen, Fehler mit Ursache. Kein stiller Fehler. Für Fehlermeldungen: Screenshot + Log-Auszug an Ronny bzw. in den Bericht.

### Playwright / automatisierte Prüfung

- Rauchtests laden Spiel und Editor, klicken die Kernwege durch (Start, Laufen, Portal, Editor platzieren/speichern) und machen Screenshots.
- Performance-Regression: fester Kamera-Standpunkt in der Stadt, Draw Calls/Dreiecke aus dem Overlay als Zahl assertieren (< 150). Steigt der Wert über Budget, schlägt der Test fehl – bevor Ronny es merkt.
- Automatisierte Zahlen ersetzen **nicht** Ronnys PC-Messung (FPS), sie verhindern nur Rückschritte.

### Ronnys Messung (der eigentliche Beweis)

1. In die Stadt laufen, PERF-Overlay einblenden, eine Runde drehen.
2. FPS + Draw Calls ablesen, Screenshot machen.
3. Weit in die Landschaft laufen und zurück: Geometrie-/Textur-Zähler vergleichen (Auslade-Beweis).
Details in [ANLEITUNG.txt](ANLEITUNG.txt).

## Fehler der alten Version, die hier vermieden werden

| Alter Fehler | Folge | Auralis Neu |
|---|---|---|
| Monolith (eine riesige Datei) | Jede Änderung riskant, zwei KIs überschreiben sich | Module `engine/world/entities/net/ui/editor`, schmale Schnittstellen |
| UUID-Buckets / Objekt-für-Objekt-Zeichnen | Draw Calls im Tausenderbereich, Stadt bei 10–13 FPS | 96-m-Zellen + Merging/Instancing, Budget < 150 |
| 512-Texturen als „Performance-Fix“ | Matschiges Bild, Problem nur verschoben | 1024 + KTX2, Speicher über Ausladen |
| Phantom-Kollisionen (handgepflegte Listen) | Unsichtbare Wände, 70 Stück mussten aus Daten entfernt werden | Kollision generiert aus Katalog-Fußabdruck; was nicht steht, kollidiert nicht |
| Auto-Qualität / Unschärfe | Bild wird schlechter, Ursache bleibt | Option existiert nicht; Architektur trägt die Last |
| Kein Ausladen / wachsender Speicher | Lange Sessions werden immer langsamer | Zellen echt freigeben, Ressourcenzähler als Beweis |
| Stille Fehler | Ronny findet Bugs, die das Log längst wusste | Sichtbares Debug-Log ab Zeile 1 |

## Checkliste vor „fertig“ (Performance-Teil von Regel 5)

- [ ] Stadt-Standpunkt: Draw Calls < 150, Dreiecke im Budget, Screenshot mit Overlay.
- [ ] Laufrunde Stadt → fern → Stadt: Ressourcenzähler wieder auf Ausgangsniveau.
- [ ] Keine neue Auto-Qualität, keine 512-Textur, keine Auflösungssenkung eingeschlichen.
- [ ] Ladezeit gemessen, Fehler im Log sichtbar statt still.
- [ ] Was nur Ronnys PC beweisen kann (echte FPS), als offen benannt.
