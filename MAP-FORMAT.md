# Map-Format v1 – Auralis Neu

Der Vertrag zwischen Spiel, Editor und jeder weiteren KI. Maßgeblich ist der Code in `src/world/mapformat.ts`; diese Datei erklärt ihn. **Änderungen nur mit Versionserhöhung + Migration** (siehe unten) – nie still ein Feld umdeuten.

## Grundregeln

- Eine Map = eine JSON-Datei unter `src/maps/<id>.json`, z. B. `oberwelt.json`, `dungeon-krypta.json`.
- **Dungeons sind eigene Instanz-Maps** ohne Oberwelt. Ein Portal führt hinein, das Gegenportal führt exakt ans Einstiegsportal zurück.
- Koordinaten in **Metern**, Ursprung in der Map-Mitte. `x`/`z` = Bodenebene, `y` = Höhe. Rotationen (`ry`, `yaw`) in **Radiant** um die Y-Achse.
- **Stabile IDs:** Jedes Objekt, jeder NPC und jedes Portal hat eine eindeutige `id`, die **nie wiederverwendet** wird – auch nicht nach Löschen. Format: `"<typ>-<laufnummer>"` oder UUID; der Editor erzeugt sie über `newId()` aus `mapformat.ts`. IDs sind die Identität für Editor, Spiel, Quests und später den Server.
- Kollision steht **nicht** in der Map. Sie wird beim Laden aus dem Katalog-Fußabdruck (`src/world/catalog.ts`) jedes Objekts generiert. Dadurch kann es keine Phantom-Kollisionen geben: Was nicht (mehr) in der Map steht, kollidiert auch nicht; was steht, kollidiert genau mit seiner sichtbaren Größe.

## Aufbau (GameMap)

| Feld | Typ | Bedeutung |
|---|---|---|
| `version` | `1` | Format-Version. Muss exakt `1` sein, sonst lehnt `validateMap()` die Map ab. |
| `id` | string | Map-ID = Dateiname ohne `.json`. Portale verweisen darauf. |
| `name` | string | Anzeigename (deutsch), z. B. „Grauwacht und Umgebung“. |
| `size` | number | Kantenlänge der quadratischen Map in Metern, gültig 32–4096. |
| `spawn` | `{x, z, yaw}` | Startpunkt neuer Spieler / Notfall-Rücksetzpunkt. Nicht der Portal-Ausstieg. |
| `terrain` | Objekt | Siehe unten. |
| `objects` | `MapObject[]` | Platzierte Welt-Objekte (Häuser, Bäume, Mauern …). |
| `npcs` | `MapNpc[]` | Händler, Questgeber, Wachen, Gegner, Tiere. |
| `portals` | `MapPortal[]` | Übergänge in andere Maps (Dungeon) oder Schnellreise in derselben Map (`toPoint`). |
| `regions` | optional `MapRegion[]` | Regionen in einer großen Map (v0.4.0): `{id, name, art, beschreibung, x, z, yaw, r}` – Reisepunkte, Flora-/Terrain-Tönung, HUD-Regionsname. |
| `paths` | optional `MapPath[]` | Wege (v0.4.0): `{id, name, kind: pflaster\|weg\|sandweg, width, points[{x,z}]}` – Band folgt Terrain, Weg glättet den Boden. |
| `rivers` | optional `MapRiver[]` | Flüsse (v0.4.0): `{id, name, width, depth, points[{x,z,y}]}` – `y` = Wasserhöhe je Punkt, Terrain gräbt Bett darunter. |
| `flora` | optional `{seed, density}` | Automatische Flora-Streuung (Gras/Büsche/Blumen/Farn/Schilf/Pilze), deterministisch per Seed; `density` 0–2. |
| `groundPaint` | optional `GroundPaint[]` | Bodenpinsel (v0.6.0): `{x, z, r, kind: gras\|moos\|dirt\|sand\|fels\|pflaster}` – weiche Kreise, Boden-Blend im Spiel/Editor identisch. |

### terrain

| Feld | Typ | Bedeutung |
|---|---|---|
| `seed` | number | Startwert der prozeduralen Hügel-Erzeugung. Gleicher Seed = gleiche Hügel. |
| `heightScale` | number | Maximale Hügelhöhe in Metern. `0` = flach (z. B. Dungeon). |
| `texture` | string | Boden-Textur-Set, siehe `TEXTURE_SETS` in `catalog.ts` (z. B. `grass`, `dirt`, `stone`). |
| `flatten` | optional `{x, z, r}[]` | Abflachungs-Zonen (Stadtplätze): Höhe wird im Radius `r` gegen 0 gezogen, damit Häuser eben stehen. |
| `deltas` | optional `{cell, chunks[{cx, cz, v[289]}]}` | Terraforming (Editor-Pinsel): Höhen-Deltas in Metern über dem Noise-Terrain, sparse Grid (nur berührte 16×16-Zellen-Chunks, `cell` = Vertex-Abstand, große Welt 4 m), bilinear interpoliert. Wird vor Weg-Glättung/Flussbett addiert, Spiel=Editor identisch (`Terrain.deltaAt`). Alte Maps ohne Feld laden unverändert. |

### objects (MapObject)

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | string | Stabile, eindeutige ID, nie wiederverwenden. |
| `type` | string | Katalog-Typ aus `CATALOG` in `catalog.ts` (z. B. `haus-fachwerk`, `baum-eiche`). Bestimmt Aussehen, Größe, Fußabdruck/Kollision. |
| `x`, `y`, `z` | number | Position in Metern. `y` meist `0` bzw. Geländehöhe am Platz. |
| `ry` | number | Rotation um Y in Radiant. |
| `s` | number | Gleichmäßige Skalierung, `1` = Katalog-Standardgröße. Skaliert auch den Fußabdruck. |
| `props` | optional | Zusatzdaten je Typ (z. B. Farbvariante), nur string/number/boolean. Keine Logik, keine Skripte in der Map. |

### npcs (MapNpc)

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | string | Stabile, eindeutige ID (gemeinsamer ID-Raum mit Objekten/Portalen). |
| `kind` | `haendler` \| `questgeber` \| `wache` \| `gegner` \| `tier` | Rolle des NPCs. |
| `name` | string | Anzeigename (deutsch). |
| `x`, `z`, `ry` | number | Position und Blickrichtung (Radiant). Höhe folgt dem Gelände. |
| `level` | number | Stufe des NPCs/Gegners. |
| `patrol` | optional number | Patrouillenradius in Metern; `0`/fehlend = steht. |

### portals (MapPortal)

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | string | Stabile, eindeutige ID; Ziel-Portale werden über diese ID angesprochen. |
| `x`, `z`, `ry` | number | Position und Blickrichtung beim Herauskommen. |
| `label` | string | Beschriftung (deutsch), z. B. „Krypta betreten“. |
| `toMap` | string | Ziel-Map-ID (Datei `src/maps/<toMap>.json`). |
| `toPortal` | optional string | Portal-ID **in der Ziel-Map**, an der man exakt herauskommt. |
| `toPoint` | optional `{x, z, yaw}` | Schnellreise-Ziel in derselben Map (statt `toPortal`), kein Map-Wechsel. |

**Portal-Regeln:**

1. Portale kommen immer paarweise: Eingang in Map A → Ausgang in Map B und zurück. Wer einen Dungeon betritt, kommt beim Verlassen **exakt am Einstiegsportal** der Oberwelt heraus – nicht am Spawn, nicht „irgendwo in der Nähe“.
2. `toPortal` muss in der Ziel-Map existieren; ein Portal ohne Ziel ist ein Validierungsfehler, kein stiller Teleport ins Nichts.
3. Portal-IDs sind stabil wie alle IDs; Umbenennen bricht Verweise und ist verboten (neues Portal = neue ID, Verweise bewusst nachziehen).

## Beispiel

```json
{
  "version": 1,
  "id": "oberwelt",
  "name": "Grauwacht und Umgebung",
  "size": 512,
  "spawn": { "x": 0, "z": 24, "yaw": 3.14159 },
  "terrain": {
    "seed": 1337,
    "heightScale": 18,
    "texture": "grass",
    "flatten": [{ "x": 0, "z": 0, "r": 70 }]
  },
  "objects": [
    { "id": "haus-fachwerk-1", "type": "haus-fachwerk", "x": -12, "y": 0, "z": -8, "ry": 0.5, "s": 1 },
    { "id": "baum-eiche-1", "type": "baum-eiche", "x": 30, "y": 0, "z": 40, "ry": 1.2, "s": 1.1 }
  ],
  "npcs": [
    { "id": "npc-haendlerin-mira", "kind": "haendler", "name": "Mira die Händlerin", "x": 4, "z": 2, "ry": 3.14, "level": 5 },
    { "id": "gegner-wolf-1", "kind": "gegner", "name": "Grauwolf", "x": 80, "z": 90, "ry": 0, "level": 2, "patrol": 12 }
  ],
  "portals": [
    { "id": "portal-krypta-eingang", "x": -40, "z": -60, "ry": 0, "label": "Krypta betreten", "toMap": "dungeon-krypta", "toPortal": "portal-krypta-ausgang" }
  ]
}
```

Die zugehörige `dungeon-krypta.json` enthält spiegelbildlich ein Portal `portal-krypta-ausgang` mit `toMap: "oberwelt"` und `toPortal: "portal-krypta-eingang"`, flaches Terrain (`heightScale: 0`) und nur die Dungeon-Inhalte – keine Oberwelt-Objekte.

## Validierung

`validateMap(raw)` in `src/world/mapformat.ts` prüft vor jedem Laden und liefert entweder `{ ok: true, map }` oder `{ ok: false, errors: [...] }` mit **allen** Fehlern auf einmal. Geprüft wird u. a.:

- `version` exakt `1`, `id`/`name` vorhanden, `size` in 32–4096, `spawn` und `terrain` vorhanden.
- Jedes Objekt hat `id` und `type`; **keine doppelten IDs** über Objekte, NPCs und Portale hinweg.
- Jedes Portal hat `toMap` und `toPortal`.
- Fehlende Listen (`objects`/`npcs`/`portals`) werden als leere Listen behandelt.

Bei `ok: false` zeigt Spiel/Editor die Fehler sichtbar an und lädt die Map nicht. Kein stilles Reparieren, kein Teil-Laden. Der Editor validiert zusätzlich vor dem Speichern, damit gar keine kaputte Map auf Platte landet.

## Versionierung und Migration

1. Neues Pflichtfeld oder geänderte Bedeutung = neue `version` (2, 3, …) in `mapformat.ts`.
2. Dazu eine Migrationsfunktion `v1 → v2`, die alte Maps verlustfrei umwandelt (IDs bleiben identisch), plus Test mit einer echten alten Map.
3. Spiel/Editor lesen danach alte Versionen über die Migration und schreiben nur die neue Version.
4. Optionale Felder mit sicherem Standard (wie `props`, `patrol`, `flatten`) dürfen ohne Versionssprung ergänzt werden – alte Maps müssen unverändert weiter funktionieren.
5. Jede Formatänderung wird in [CHANGELOG.md](CHANGELOG.md) eingetragen und Ronny vorher benannt, wenn sie seine Maps berührt. Niemals eine Map still zurückspulen oder IDs neu vergeben.
