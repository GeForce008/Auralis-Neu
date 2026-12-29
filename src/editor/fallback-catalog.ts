// Fallback-Katalog des Editors: greift nur, wenn src/world/catalog.ts
// (Spiel-Strang) noch fehlt oder ein Typ dort nicht existiert. Gleiche
// Typen/Namen/Kategorien wie der Vertrag, einfache aber erkennbare Formen,
// damit der Editor eigenständig lauffähig bleibt.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Catalog, CatalogEntry, CatalogPart } from './types';

type Geo = THREE.BufferGeometry;

function box(w: number, h: number, d: number, x = 0, y = h / 2, z = 0, ry = 0): Geo {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}
function cyl(rt: number, rb: number, h: number, x = 0, y = h / 2, z = 0, seg = 12): Geo {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return g;
}
function cone(r: number, h: number, x = 0, y = h / 2, z = 0, seg = 10): Geo {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
}
function sphere(r: number, x: number, y: number, z: number): Geo {
  const g = new THREE.SphereGeometry(r, 12, 9);
  g.translate(x, y, z);
  return g;
}
/** Satteldach: dreieckiges Prisma, First entlang Z. */
function gableRoof(w: number, h: number, d: number, yBase: number): Geo {
  const g = new THREE.CylinderGeometry(0.001, 1, d, 4, 1);
  // 4-seitiges "Prisma" als Raute -> um 45° drehen und flach skalieren gibt ein Dach.
  g.rotateY(Math.PI / 4);
  g.rotateX(Math.PI / 2);
  g.scale(w / Math.SQRT2, h / Math.SQRT2, 1);
  g.translate(0, yBase + h / 2, 0);
  return g;
}
function part(materialKey: string, geos: Geo[]): CatalogPart {
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  return { geometry: merged ?? geos[0], materialKey };
}

function entry(
  name: string, kategorie: string, radius: number, hoehe: number,
  build: () => CatalogPart[],
): CatalogEntry {
  return { name, kategorie, radius, hoehe, buildGeometry: build };
}

export const FALLBACK_CATALOG: Catalog = {
  haus: entry('Haus', 'Gebäude', 4.5, 7, () => [
    part('plaster', [box(7, 4, 6, 0, 2, 0)]),
    part('roof', [gableRoof(8, 3, 7, 4)]),
    part('planks', [box(1.2, 2.4, 0.15, 0, 1.2, 3.05)]),
    part('emissive:#ffb45e', [box(1, 1, 0.12, -2.2, 2.4, 3.05), box(1, 1, 0.12, 2.2, 2.4, 3.05)]),
  ]),
  haus2: entry('Haus, groß', 'Gebäude', 6, 10, () => [
    part('brick', [box(9, 6.5, 8, 0, 3.25, 0)]),
    part('roof', [gableRoof(10, 3.5, 9, 6.5)]),
    part('planks', [box(1.6, 3, 0.15, 0, 1.5, 4.05)]),
    part('emissive:#ffd28a', [
      box(1.1, 1.4, 0.12, -3, 2.6, 4.05), box(1.1, 1.4, 0.12, 3, 2.6, 4.05),
      box(1.1, 1.4, 0.12, -3, 5.2, 4.05), box(1.1, 1.4, 0.12, 3, 5.2, 4.05),
    ]),
  ]),
  kirche: entry('Kirche', 'Gebäude', 7, 18, () => [
    part('stone', [box(9, 7, 16, 0, 3.5, 2), box(4.5, 13, 4.5, 0, 6.5, -7)]),
    part('roof', [gableRoof(10, 4, 17, 7), cone(3.6, 5, 0, 15.5, -7, 4)]),
    part('emissive:#ffe2a8', [
      box(1.4, 3.4, 0.12, -4.55, 4, 0), box(1.4, 3.4, 0.12, 4.55, 4, 0),
      box(1.4, 3.4, 0.12, -4.55, 4, 6), box(1.4, 3.4, 0.12, 4.55, 4, 6),
    ]),
    part('planks', [box(2, 3.6, 0.15, 0, 1.8, -9.3)]),
  ]),
  turm: entry('Turm', 'Gebäude', 3.5, 15, () => [
    part('stone', [cyl(2.6, 3.2, 12, 0, 6, 0, 14), cyl(3.4, 3.4, 1.2, 0, 12.6, 0, 14)]),
    part('roof', [cone(3.8, 3.4, 0, 14.9, 0, 14)]),
    part('emissive:#ffb45e', [box(0.7, 1.1, 0.12, 0, 9.5, 2.75)]),
  ]),
  schmiede: entry('Schmiede', 'Gebäude', 5, 6.5, () => [
    part('stone', [box(8, 3.6, 6.5, 0, 1.8, 0), box(1.2, 5.5, 1.2, 2.8, 2.75, -1.5)]),
    part('roof', [gableRoof(9, 2.8, 7.5, 3.6)]),
    part('emissive:#ff7a2e', [box(2.6, 1.6, 0.15, -1.6, 1.5, 3.3)]),
    part('planks', [box(1.4, 2.6, 0.15, 2.2, 1.3, 3.3)]),
  ]),
  mauer: entry('Mauer', 'Befestigung', 3, 5, () => [
    part('stone', [
      box(6, 4.4, 1.4, 0, 2.2, 0),
      box(0.9, 0.9, 1.5, -2.4, 4.85, 0), box(0.9, 0.9, 1.5, -0.8, 4.85, 0),
      box(0.9, 0.9, 1.5, 0.8, 4.85, 0), box(0.9, 0.9, 1.5, 2.4, 4.85, 0),
    ]),
  ]),
  tor: entry('Tor', 'Befestigung', 4.5, 7.5, () => [
    part('stone', [box(1.8, 6.5, 2.2, -3.2, 3.25, 0), box(1.8, 6.5, 2.2, 3.2, 3.25, 0), box(8.4, 1.6, 2.2, 0, 6.9, 0)]),
    part('roof', [gableRoof(9, 1.6, 3, 7.7)]),
    part('planks', [box(2.2, 4.6, 0.18, -1.15, 2.3, 0), box(2.2, 4.6, 0.18, 1.15, 2.3, 0)]),
  ]),
  zaun: entry('Zaun', 'Befestigung', 2, 1.3, () => [
    part('planks', [
      box(0.16, 1.3, 0.16, -1.8, 0.65, 0), box(0.16, 1.3, 0.16, -0.6, 0.65, 0),
      box(0.16, 1.3, 0.16, 0.6, 0.65, 0), box(0.16, 1.3, 0.16, 1.8, 0.65, 0),
      box(4, 0.16, 0.08, 0, 1.05, 0.1), box(4, 0.16, 0.08, 0, 0.5, 0.1),
    ]),
  ]),
  baum: entry('Baum (Laub)', 'Natur', 2.2, 7.5, () => [
    part('planks', [cyl(0.28, 0.45, 3.2, 0, 1.6, 0, 8)]),
    part('farbe:#4a7031', [sphere(2.1, 0, 5.2, 0), sphere(1.5, 1.3, 4.2, 0.6), sphere(1.4, -1.3, 4.4, -0.5)]),
  ]),
  kiefer: entry('Kiefer', 'Natur', 1.8, 9, () => [
    part('planks', [cyl(0.22, 0.4, 2.6, 0, 1.3, 0, 8)]),
    part('farbe:#2e5233', [cone(1.9, 3.6, 0, 4.2, 0, 10), cone(1.45, 3.2, 0, 6.2, 0, 10), cone(0.95, 2.8, 0, 8.1, 0, 10)]),
  ]),
  fels: entry('Fels', 'Natur', 2, 2.6, () => {
    const g = new THREE.DodecahedronGeometry(1.9, 0);
    g.scale(1, 0.72, 0.85);
    g.translate(0, 1.15, 0);
    return [part('stone', [g])];
  }),
  lampe: entry('Lampe', 'Stadt & Deko', 0.5, 3.6, () => [
    part('farbe:#2c2f36', [cyl(0.07, 0.1, 3.2, 0, 1.6, 0, 8), box(0.55, 0.1, 0.55, 0, 3.62, 0)]),
    part('emissive:#ffc46b', [box(0.42, 0.5, 0.42, 0, 3.32, 0)]),
  ]),
  brunnen: entry('Brunnen', 'Stadt & Deko', 2.4, 3.4, () => [
    part('cobble', [cyl(2.2, 2.4, 1, 0, 0.5, 0, 16), cyl(0.35, 0.5, 2.2, 0, 1.1, 0, 10)]),
    part('farbe:#3d6e8f', [cyl(1.95, 1.95, 0.15, 0, 0.92, 0, 16)]),
    part('roof', [cone(1.5, 1, 0, 3.1, 0, 8)]),
  ]),
  kiste: entry('Kiste', 'Stadt & Deko', 0.7, 1, () => [
    part('planks', [box(1.1, 1, 1.1, 0, 0.5, 0)]),
  ]),
  fass: entry('Fass', 'Stadt & Deko', 0.55, 1.1, () => [
    part('planks', [cyl(0.42, 0.42, 1.05, 0, 0.53, 0, 12)]),
    part('farbe:#3a3d44', [cyl(0.45, 0.45, 0.09, 0, 0.22, 0, 12), cyl(0.45, 0.45, 0.09, 0, 0.85, 0, 12)]),
  ]),
  'pbr-fass': entry('Fass (PBR, Foto-Textur)', 'PBR-Modelle', 0.36, 0.95, () => [
    part('planks', [cyl(0.32, 0.32, 0.92, 0, 0.47, 0, 14)]),
  ]),
  'pbr-kiste': entry('Holzkiste (PBR, Foto-Textur)', 'PBR-Modelle', 0.42, 0.58, () => [
    part('planks', [box(0.58, 0.58, 0.58, 0, 0.29, 0)]),
  ]),
  'pbr-tisch': entry('Tisch (PBR, Foto-Textur)', 'PBR-Modelle', 0.65, 0.82, () => [
    part('planks', [
      box(1.4, 0.07, 0.8, 0, 0.79, 0),
      box(0.09, 0.76, 0.09, -0.6, 0.38, -0.3), box(0.09, 0.76, 0.09, 0.6, 0.38, -0.3),
      box(0.09, 0.76, 0.09, -0.6, 0.38, 0.3), box(0.09, 0.76, 0.09, 0.6, 0.38, 0.3),
    ]),
  ]),
  'pbr-felsen': entry('Felsen (PBR, Foto-Textur)', 'PBR-Modelle', 0.85, 1.5, () => {
    const g = new THREE.DodecahedronGeometry(0.85, 0);
    g.scale(1.05, 0.92, 0.95);
    g.translate(0, 0.68, 0);
    return [part('stone', [g])];
  }),
  marktstand: entry('Marktstand', 'Stadt & Deko', 2.4, 3.2, () => [
    part('planks', [
      box(3.4, 0.15, 1.6, 0, 1.05, 0.4),
      box(0.14, 2.6, 0.14, -1.7, 1.3, 1.1), box(0.14, 2.6, 0.14, 1.7, 1.3, 1.1),
      box(0.14, 2.6, 0.14, -1.7, 1.3, -1.1), box(0.14, 2.6, 0.14, 1.7, 1.3, -1.1),
    ]),
    part('farbe:#a63d3d', [gableRoof(4.2, 1.1, 3, 2.6)]),
    part('farbe:#d9a441', [sphere(0.32, -0.9, 1.35, 0.4), sphere(0.32, 0, 1.35, 0.5), sphere(0.32, 0.9, 1.35, 0.4)]),
  ]),
};

/** Notfall-Form für unbekannte Typen (nie abstürzen, sichtbar markiert). */
export function unknownTypeEntry(type: string): CatalogEntry {
  return entry(`Unbekannt: ${type}`, 'Unbekannt', 1.5, 3, () => [
    part('farbe:#c0392b', [box(2.4, 3, 2.4, 0, 1.5, 0)]),
    part('emissive:#ffffff', [box(2.5, 0.35, 2.5, 0, 3.1, 0)]),
  ]);
}
