import type * as THREE from 'three';

/** Ein Geometrie-Teil eines Katalog-Typs (Vertrag mit dem Spiel-Strang). */
export interface CatalogPart {
  geometry: THREE.BufferGeometry;
  /** Textur-Set-Name, 'plain'/'emissive' (Vertex-Farben) oder 'farbe:#rrggbb' / 'emissive:#rrggbb' (Fallback). */
  materialKey: string;
}

export interface CatalogEntry {
  name: string;
  kategorie: string;
  radius: number;
  hoehe: number;
  /** Segment-Typ: Länge entlang lokal X (Mauer/Zaun/…). Editor rastet
   *  Segmente an Enden gleicher Typen ein, UVs weltbasiert (Nahtlos). */
  verbindbar?: number;
  buildGeometry: () => CatalogPart[];
}

export type Catalog = Record<string, CatalogEntry>;

/** TEXTURE_SETS aus catalog.ts: Liste von Set-Namen (defensiv als unknown). */
export type TextureSets = unknown;

export type EntityKind = 'object' | 'npc' | 'portal' | 'spawn' | 'path' | 'river';

export interface Selection {
  kind: EntityKind;
  id: string;
}

/** Werkzeug der zusätzlichen Werkzeugleiste (v1.1.6): Auswahl wie bisher,
 *  Verschieben/Drehen/Skalieren wirken per Ziehen auf die Auswahl. */
export type ToolMode = 'auswahl' | 'verschieben' | 'drehen' | 'skalieren';

/** Rasterfang in Metern, 0 = aus. */
export type SnapMode = 4 | 2 | 1 | 0.25 | 0;

/** Terraforming-Pinsel (Landschafts-Tab), Modi siehe SculptMode in world/terrain. */
export interface SculptSettings {
  mode: 'heben' | 'senken' | 'glaetten' | 'einebnen' | 'berg' | 'tal';
  /** Radius in Metern. */
  radius: number;
  /** 0..1 */
  strength: number;
  /** Zielhöhe für 'einebnen' in Metern, null = Höhe am Strich-Startpunkt. */
  targetHeight: number | null;
  /** Betroffene Objekte am Strich-Ende auf den Boden setzen (Y-Offset 0). */
  groundAffected: boolean;
}

/** Ein Gebiet/eine Map in der Gebiete-Liste des Editors. */
export interface GebietInfo {
  id: string;
  /** Anzeigename, z. B. „Eichenwald“. */
  label: string;
  /** Art, z. B. „Stadt“, „Gebiet“, „Dungeon“. */
  art: string;
  /** Kurze Beschreibung aus der Registry (für den Tooltip). */
  beschreibung?: string;
  /** Diese Map ist gerade im Editor geladen. */
  active: boolean;
  /** Echte Map-Datei (oder Cloud-Stand) vorhanden, kein Platzhalter. */
  available: boolean;
  /** Es gibt einen lokalen Entwurf, der vom Original abweicht. */
  hasDraft: boolean;
  /** Objektzahl, wenn bekannt (aktive Map, Entwurf oder Original), sonst null. */
  objectCount: number | null;
}

export interface EditorHooks {
  ready: boolean;
  mapId: () => string;
  objectCount: () => number;
  addObject: (type: string, x: number, z: number) => string;
  select: (id: string) => boolean;
  undo: () => boolean;
  saveJson: () => string;
  /** Anzahl der aktuell ausgewählten Einträge (Mehrfachauswahl). */
  selectionCount: () => number;
  /** Auswahl kopieren (Objekte/NPCs/Portale, kein Spawn). Rückgabe: kopierte Anzahl. */
  copySelection: () => number;
  /** Zwischenablage einfügen (neue IDs, Versatz). Rückgabe: eingefügte Anzahl. */
  pasteClipboard: () => number;
  /** Map per ID laden (Entwurf-Logik wie Gebiete-Liste). false = unbekannte ID. */
  loadMapById: (id: string) => boolean;
  /** Alle dem Editor bekannten Map-IDs. */
  mapIds: () => string[];
  /** Weg aus Punkten anlegen (Test-Hook), gibt die ID zurück. */
  addPath: (points: { x: number; z: number }[], kind?: string, width?: number) => string;
  /** Fluss aus Punkten anlegen (Test-Hook), gibt die ID zurück. */
  addRiver: (points: { x: number; z: number }[], width?: number) => string;
  /** Anzahl Wege + Flüsse der aktuellen Map. */
  lineCount: () => { paths: number; rivers: number };
  /** Prüf-Bericht (Kategorie + Meldung) für Tests. */
  validationReport: () => { severity: string; category: string; message: string }[];
  /** Kamera zu einem Weltpunkt fliegen (Minimap-Test). */
  flyToPoint: (x: number, z: number, radius?: number) => void;
  /** Aktuelles Kamera-Ziel + Abstand. */
  cameraView: () => { x: number; z: number; radius: number };
  /** Tag/Nacht-Vorschau setzen (Uhrzeit oder null = Standard). */
  setDayPreview: (hour: number | null) => void;
  /** Aktive Vorschau-Uhrzeit oder null. */
  dayPreviewHour: () => number | null;
  /** Objektzahlen je Region. */
  regionStats: () => { name: string; objects: number; npcs: number; portals: number }[];
  /** Bodenhöhe (Spiel=Editor) an einem Punkt. */
  heightAt: (x: number, z: number) => number;
  /** Ein Terraforming-Stempel als ein Undo-Schritt (Test-Hook). */
  sculptAt: (mode: SculptSettings['mode'], x: number, z: number,
    radius?: number, strength?: number, targetHeight?: number) => void;
  /** true = Terraforming/Bodenpinsel geändert, Texturen noch nicht per Go angepasst. */
  texturesDirty: () => boolean;
  /** „▶ Texturen anpassen (Go)“: Splat/Boden-Blend + Wege/Fluss-Linien neu, Rückgabe = Dauer in ms. */
  applyTextures: () => number;
  /** Salzbucht-Meer im Editor sichtbar (nur Welt-Map mit hafen-Region). */
  seaVisible: () => boolean;
  /** true = unveröffentlichte Änderungen gegenüber der Live-Map (v1.1.5). */
  unveroeffentlicht: () => boolean;
  /** Letzte Autosave-Statuszeile (Zeit/Objekte/Stufen) für Tests. */
  autosaveStatus: () => string;
  /** Aktives Werkzeug der Werkzeugleiste (v1.1.6). */
  toolMode: () => ToolMode;
  setToolMode: (mode: ToolMode) => void;
  /** Objekt-Zustand für Tests (Position/Drehung/Skalierung). */
  objectState: (id: string) => { x: number; y: number; z: number; ry: number; s: number; type: string } | null;
}

declare global {
  interface Window {
    __editor?: EditorHooks;
  }
}
