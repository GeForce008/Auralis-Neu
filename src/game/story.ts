// Auralis Neu v1.0.0 – Hauptstory „Die Aschekrone“ + Nebenquests (Strang D).
//
// Nur Daten + Listen für die anderen Stränge, keine Logik (die steht in
// quests.ts). main.ts: `new QuestSystem(ALLE_QUESTS)`, Leitfaden führt den
// Spieler immer zur nächsten Hauptquest.
//
// ⚠ NAMENS-VERTRAG mit Strang C (NPCs/Maps) und Strang A (Items):
// NPC-Namen, Regions-IDs, Gegner-Arten und Item-IDs unten müssen exakt so
// in Map/Katalog stehen, sonst greifen sprich/toete/sammle-Schritte nicht.
// Neue NPCs/Regionen sind als `neu: true` markiert – Strang C setzt sie,
// Koordinaten stehen dann in der Map (Marker lösen über NPC-Name/Region auf).

import type { QuestDef, QuestMarker, QuestSchritt } from './quests';
import { storyTiefeAnwenden } from './story-tiefe';
export { ALLE_LORE, CHARAKTERE, npcErinnerung } from './story-tiefe';

// ---------- Regionen (IDs = Vertrag mit Strang C) ----------

export interface StoryRegion {
  id: string;
  name: string;
  art: 'stadt' | 'gebiet' | 'dorf' | 'dungeon';
  neu: boolean;
}

export const REGIONEN: StoryRegion[] = [
  { id: 'grauwacht', name: 'Grauwacht', art: 'stadt', neu: false },
  { id: 'wald', name: 'Eichenwald', art: 'gebiet', neu: false },
  { id: 'hafen', name: 'Salzbucht', art: 'gebiet', neu: false },
  { id: 'keller', name: 'Keller der Taverne', art: 'dungeon', neu: false },
  { id: 'handelsstadt', name: 'Goldmarkt (Handelsstadt)', art: 'stadt', neu: true },
  { id: 'fischerdorf', name: 'Seebrück (Fischerdorf)', art: 'dorf', neu: true },
  { id: 'bergdorf', name: 'Steinfall (Bergdorf)', art: 'dorf', neu: true },
  { id: 'holzfaellerdorf', name: 'Fichtenhain (Holzfällerdorf)', art: 'dorf', neu: true },
  { id: 'vulkan', name: 'Aschenreich (Vulkan, Dorf Aschenwacht)', art: 'gebiet', neu: true },
  { id: 'salzgrotte', name: 'Salzgrotte (Dungeon unter der Salzbucht)', art: 'dungeon', neu: true },
  { id: 'eichengruft', name: 'Eichengruft (Dungeon im Eichenwald)', art: 'dungeon', neu: true },
  { id: 'aschenkern', name: 'Aschenkern (Final-Dungeon im Vulkan)', art: 'dungeon', neu: true },
];

// ---------- NPCs (Namen = Vertrag mit Strang C) ----------

export interface StoryNpc {
  /** Exakter Map-Name, z. B. 'Bürgermeisterin Elna'. */
  name: string;
  rolle: string;
  /** Regions-ID, in der der NPC steht. */
  region: string;
  /** Ort in Worten, z. B. 'Marktplatz von Grauwacht'. */
  ort: string;
  /** Bekannte Koordinaten (nur Bestand); neue NPCs setzt Strang C. */
  x?: number;
  z?: number;
  /** true = existiert noch nicht in welt.json, Strang C muss ihn setzen. */
  neu: boolean;
}

export const NPCS: StoryNpc[] = [
  // Bestand (welt.json v0.9.2, Koordinaten von dort)
  { name: 'Bürgermeisterin Elna', rolle: 'Questgeberin Kapitel 1', region: 'grauwacht', ort: 'Marktplatz von Grauwacht', x: 3.5, z: -4.5, neu: false },
  { name: 'Wirtin Marla', rolle: 'Wirtin, Questgeberin', region: 'grauwacht', ort: 'Taverne von Grauwacht', x: 16.5, z: 30.5, neu: false },
  { name: 'Schmied Bram', rolle: 'Schmied, Questgeber', region: 'grauwacht', ort: 'Schmiede von Grauwacht', x: 27.3, z: 13.8, neu: false },
  { name: 'Händler Tammo', rolle: 'Händler, Questgeber', region: 'grauwacht', ort: 'Marktplatz von Grauwacht', x: 9, z: -4.6, neu: false },
  { name: 'Fahrender Händler Korbin', rolle: 'Fahrender Händler (Route Stadt/Wald/Hafen/Goldmarkt), Questgeber Kapitel 4', region: 'grauwacht', ort: 'auf seiner Route (beweglich!)', x: 0, z: 20, neu: false },
  { name: 'Jägerin Fenja', rolle: 'Jägerin, Questgeberin Kapitel 2', region: 'wald', ort: 'Jägerlager im Eichenwald', x: 3.2, z: 622.5, neu: false },
  { name: 'Förster Hagen', rolle: 'Förster, Questgeber Kapitel 5', region: 'wald', ort: 'Eichenwald', x: 12, z: 560, neu: false },
  { name: 'Kapitänin Runa', rolle: 'Kapitänin, Questgeberin Kapitel 3', region: 'hafen', ort: 'Kai der Salzbucht', x: -66, z: -577, neu: false },
  { name: 'Fischhändler Ole', rolle: 'Fischhändler, Questgeber', region: 'hafen', ort: 'Salzbucht', x: -63, z: -600, neu: false },
  { name: 'Händlerin Sigrun', rolle: 'Händlerin, Questgeberin', region: 'hafen', ort: 'Salzbucht', x: -51, z: -549, neu: false },
  { name: 'Bäuerin Frieda', rolle: 'Bäuerin, Questgeberin', region: 'grauwacht', ort: 'Bauerndorf westlich von Grauwacht', x: -254, z: 192, neu: false },
  { name: 'Junge Finn', rolle: 'Kind, Questgeber', region: 'grauwacht', ort: 'Grauwacht', x: 8, z: 30, neu: false },
  { name: 'Mädchen Lotta', rolle: 'Kind, Questziel', region: 'grauwacht', ort: 'Grauwacht', x: 6, z: 24, neu: false },
  // NEU – Strang C setzt diese NPCs (Namen exakt so!)
  { name: 'Gildemeisterin Vera', rolle: 'Oberhaupt der Händlergilde, Questgeberin Kapitel 4+5', region: 'handelsstadt', ort: 'Gildenhaus in Goldmarkt', neu: true },
  { name: 'Händler Pius', rolle: 'Händler in Goldmarkt', region: 'handelsstadt', ort: 'Markt von Goldmarkt', neu: true },
  { name: 'Alchemistin Mira', rolle: 'Alchemistin, Questgeberin', region: 'handelsstadt', ort: 'Alchemieladen in Goldmarkt', neu: true },
  { name: 'Hauptmann Severin', rolle: 'Stadtwache Goldmarkt', region: 'handelsstadt', ort: 'Tor von Goldmarkt', neu: true },
  { name: 'Schmiedemeisterin Odette', rolle: 'Schmiedin in Goldmarkt', region: 'handelsstadt', ort: 'Schmiede von Goldmarkt', neu: true },
  { name: 'Diebin Lene', rolle: 'BOSS Kapitel 4 (Gegner, kein Dialog-NPC)', region: 'handelsstadt', ort: 'Lagerhäuser von Goldmarkt', neu: true },
  { name: 'Fischerin Alva', rolle: 'Fischerin, Questgeberin', region: 'fischerdorf', ort: 'Steg von Seebrück', neu: true },
  { name: 'Netzmacher Joris', rolle: 'Netzmacher', region: 'fischerdorf', ort: 'Seebrück', neu: true },
  { name: 'Bergmann Kolja', rolle: 'Bergmann, Questgeber', region: 'bergdorf', ort: 'Mine von Steinfall', neu: true },
  { name: 'Älteste Hilda', rolle: 'Dorfälteste', region: 'bergdorf', ort: 'Steinfall', neu: true },
  { name: 'Holzfäller Bertram', rolle: 'Holzfäller, Questgeber', region: 'holzfaellerdorf', ort: 'Sägewerk von Fichtenhain', neu: true },
  { name: 'Sägemüllerin Ida', rolle: 'Sägemüllerin', region: 'holzfaellerdorf', ort: 'Fichtenhain', neu: true },
  { name: 'Bergführerin Talia', rolle: 'Bergführerin, Questgeberin Kapitel 6 (Start: Tor von Goldmarkt, danach Aschenwacht)', region: 'handelsstadt', ort: 'Tor von Goldmarkt', neu: true },
  { name: 'Glutschmiedin Yara', rolle: 'Schmiedin, Questgeberin Kapitel 6', region: 'vulkan', ort: 'Schmiede von Aschenwacht', neu: true },
  { name: 'Aschenpriesterin Nyra', rolle: 'Priesterin, Questgeberin Kapitel 6+7', region: 'vulkan', ort: 'Schrein von Aschenwacht', neu: true },
];

// ---------- Gegner-Arten (Namen = Vertrag mit Strang C) ----------

export interface StoryGegner {
  /** Gegner-Name in der Map; Quest-Ziele matchen als Teilstring. */
  art: string;
  region: string;
  boss: boolean;
  neu: boolean;
}

export const GEGNER: StoryGegner[] = [
  { art: 'Kellerratte', region: 'keller', boss: false, neu: false },
  { art: 'Waldwolf', region: 'grauwacht', boss: false, neu: false },
  { art: 'Eichenwolf', region: 'wald', boss: false, neu: false },
  { art: 'Leitwolf', region: 'wald', boss: true, neu: false },
  { art: 'Bandit', region: 'wald', boss: false, neu: false },
  { art: 'Strandräuber', region: 'hafen', boss: false, neu: false },
  { art: 'Skelettkrieger', region: 'grauwacht', boss: false, neu: false },
  { art: 'Grabspinne', region: 'grauwacht', boss: false, neu: false },
  { art: 'Wildschwein', region: 'wald', boss: false, neu: false },
  { art: 'Diebin Lene', region: 'handelsstadt', boss: true, neu: true },
  { art: 'Aschenkultist', region: 'handelsstadt', boss: false, neu: true },
  { art: 'Salzmutter', region: 'salzgrotte', boss: true, neu: true },
  { art: 'Gruftwächter Morvain', region: 'eichengruft', boss: true, neu: true },
  { art: 'Glutbestie', region: 'vulkan', boss: false, neu: true },
  { art: 'Lavaelementar', region: 'vulkan', boss: true, neu: true },
  { art: 'Aschenfürst Malachar', region: 'aschenkern', boss: true, neu: true },
];

// ---------- Item-IDs (Vertrag mit Strang A, Katalog) ----------
// IDs sind auf den Strang-A-Katalog (items.ts) abgeglichen. Nur
// 'aschesiegel' und 'ascheblume' fehlen dort noch (s. Liste unten).

export const ITEM_IDS: string[] = [
  // Bestand + Strang-A-Katalog (src/game/items.ts), IDs exakt von dort:
  'schwert', 'trank', 'brot', 'grosser-trank', 'elixier', 'gebratener-fisch',
  'stahlschwert', 'salzklinge', 'schattendolch', 'runenschwert', 'kronenschwert',
  'eibenbogen', 'jagd-dolch',
  'lederwams', 'kettenhemd', 'plattenpanzer', 'runenpanzer',
  // Sammel-/Material-Items (Loot/Fund/Kauf, main.ts meldet onSammeln):
  'eisenerz', 'wolfspelz', 'salz', 'spinnenseide', 'holz', 'kraeuter',
  'obsidian', 'schwefel',
  // NEU, muss Strang A noch anlegen (art 'quest' bzw. 'material'):
  'aschesiegel', 'ascheblume',
];

// ---------- Kapitel ----------

export const KAPITEL: Record<number, string> = {
  1: 'Kapitel 1: Asche im Keller (Grauwacht)',
  2: 'Kapitel 2: Der stumme Wald (Eichenwald)',
  3: 'Kapitel 3: Salz und Lügen (Salzbucht)',
  4: 'Kapitel 4: Die Händlergilde (Goldmarkt)',
  5: 'Kapitel 5: Die tiefen Orte (Dungeons)',
  6: 'Kapitel 6: Das glühende Land (Aschenreich)',
  7: 'Kapitel 7: Die Aschekrone (Finale)',
};

// ---------- Schritt-Bauhelfer (nur Daten-Kurzschrift) ----------

const npcMarker = (npc: string, region: string, label: string, x?: number, z?: number): QuestMarker =>
  ({ region, npc, label, x, z });
const ortMarker = (region: string, label: string, x?: number, z?: number, mapId?: string): QuestMarker =>
  ({ region, label, x, z, mapId });

const ELNA = npcMarker('Bürgermeisterin Elna', 'grauwacht', 'Marktplatz von Grauwacht', 3.5, -4.5);
const MARLA = npcMarker('Wirtin Marla', 'grauwacht', 'Taverne von Grauwacht', 16.5, 30.5);
const BRAM = npcMarker('Schmied Bram', 'grauwacht', 'Schmiede von Grauwacht', 27.3, 13.8);
const TAMMO = npcMarker('Händler Tammo', 'grauwacht', 'Marktplatz von Grauwacht', 9, -4.6);
const KORBIN = npcMarker('Fahrender Händler Korbin', 'grauwacht', 'Korbin auf seiner Route');
const FENJA = npcMarker('Jägerin Fenja', 'wald', 'Jägerlager im Eichenwald', 3.2, 622.5);
const HAGEN = npcMarker('Förster Hagen', 'wald', 'Eichenwald', 12, 560);
const RUNA = npcMarker('Kapitänin Runa', 'hafen', 'Kai der Salzbucht', -66, -577);
const OLE = npcMarker('Fischhändler Ole', 'hafen', 'Salzbucht', -63, -600);
const SIGRUN = npcMarker('Händlerin Sigrun', 'hafen', 'Salzbucht', -51, -549);
const FRIEDA = npcMarker('Bäuerin Frieda', 'grauwacht', 'Bauerndorf westlich von Grauwacht', -254, 192);
const FINN = npcMarker('Junge Finn', 'grauwacht', 'Grauwacht', 8, 30);
const LOTTA = npcMarker('Mädchen Lotta', 'grauwacht', 'Grauwacht', 6, 24);
const VERA = npcMarker('Gildemeisterin Vera', 'handelsstadt', 'Gildenhaus in Goldmarkt');
const MIRA = npcMarker('Alchemistin Mira', 'handelsstadt', 'Alchemieladen in Goldmarkt');
const TALIA = npcMarker('Bergführerin Talia', 'handelsstadt', 'Tor von Goldmarkt');
const ALVA = npcMarker('Fischerin Alva', 'fischerdorf', 'Steg von Seebrück');
const KOLJA = npcMarker('Bergmann Kolja', 'bergdorf', 'Mine von Steinfall');
const BERTRAM = npcMarker('Holzfäller Bertram', 'holzfaellerdorf', 'Sägewerk von Fichtenhain');
const YARA = npcMarker('Glutschmiedin Yara', 'vulkan', 'Schmiede von Aschenwacht');
const TALIA_ASCHEN = npcMarker('Bergführerin Talia', 'vulkan', 'Aschenwacht');
const NYRA = npcMarker('Aschenpriesterin Nyra', 'vulkan', 'Schrein von Aschenwacht');

const sprich = (name: string, marker: QuestMarker, text?: string): QuestSchritt =>
  ({ typ: 'sprich', ziel: name, text: text ?? `Sprich mit ${name}.`, marker });
const toete = (ziel: string, anzahl: number, text: string, marker: QuestMarker): QuestSchritt =>
  ({ typ: 'toete', ziel, anzahl, text, marker });
const boss = (ziel: string, text: string, marker: QuestMarker): QuestSchritt =>
  ({ typ: 'boss', ziel, anzahl: 1, text, marker });
const sammle = (itemId: string, anzahl: number, text: string, marker: QuestMarker): QuestSchritt =>
  ({ typ: 'sammle', ziel: itemId, anzahl, text, marker });
const gehe = (region: string, text: string, marker: QuestMarker): QuestSchritt =>
  ({ typ: 'gehe', ziel: region, text, marker });

// ---------- Hauptstory (14 Quests, 7 Kapitel, eine Kette) ----------
// Geschichte: Ratten mit glühenden Augen tragen Obsidianstaub aus dem
// Aschenreich. Der Aschenkult will die Aschekrone erwecken; Siegel in
// Salzgrotte und Eichengruft hielten Malachar gefangen. Von Grauwacht über
// Wald, Salzbucht und Goldmarkt in die Dungeons, dann ins Aschenreich.

export const HAUPTQUESTS: QuestDef[] = [
  {
    id: 'haupt_01_ratten_im_keller', titel: 'Ratten im Keller', kapitel: 1, art: 'haupt',
    geber: 'Bürgermeisterin Elna', region: 'grauwacht',
    beschreibung: 'In Marlas Keller wimmelt es von Ratten. Bürgermeisterin Elna zahlt 50 Gold für Ruhe im Lager.',
    schritte: [
      sprich('Bürgermeisterin Elna', ELNA, 'Sprich mit Bürgermeisterin Elna auf dem Marktplatz.'),
      toete('ratte', 3, 'Besiege 3 Ratten im Keller der Taverne (Eingang südöstlich vom Marktplatz).',
        ortMarker('keller', 'Keller der Taverne', 11.5, 24.5, 'keller')),
      sprich('Bürgermeisterin Elna', ELNA, 'Kehre zu Bürgermeisterin Elna zurück.'),
    ],
    belohnung: { gold: 50, xp: 60, items: [{ id: 'trank', anzahl: 1, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Gut, dass Ihr da seid! In Wirtin Marlas Keller wimmelt es von Ratten, sie fressen ihre Vorräte. Besiegt 3 von ihnen – der Eingang ist bei der Taverne, südöstlich vom Marktplatz. Es gibt 50 Gold Belohnung!',
    dialogFortschritt: 'Die Ratten sind noch im Keller ({fortschritt} erledigt). Der Eingang ist bei der Taverne, südöstlich vom Marktplatz. Ihr schafft das!',
    dialogAbgabe: 'Ihr habt es geschafft! Marla kann wieder ruhig schlafen. Hier sind 50 Gold und ein Heiltrank. Grauwacht dankt Euch! … Moment. Die Augen dieser Ratte glühen ja noch. Das ist nicht normal.',
    dialogNachher: 'Grauwacht ist Euch dankbar. Aber diese glühenden Rattenaugen gehen mir nicht aus dem Kopf. Redet mit Marla, ja?',
  },
  {
    id: 'haupt_02_zeichen_in_der_asche', titel: 'Zeichen in der Asche', kapitel: 1, art: 'haupt',
    geber: 'Wirtin Marla', region: 'grauwacht',
    beschreibung: 'Die Kellerratten trugen schwarzen Staub im Fell. Marla und Bram wollen wissen, woher er kommt.',
    voraussetzung: ['haupt_01_ratten_im_keller'],
    schritte: [
      sprich('Wirtin Marla', MARLA),
      toete('waldwolf', 2, 'Besiege 2 Waldwölfe vor den Mauern von Grauwacht – auch ihre Augen glühen.',
        ortMarker('grauwacht', 'Vor den Mauern von Grauwacht', 95, -80)),
      sprich('Schmied Bram', BRAM, 'Bring Bram eine Probe des schwarzen Staubs.'),
      sprich('Wirtin Marla', MARLA, 'Berichte Marla, was Bram herausgefunden hat.'),
    ],
    belohnung: { gold: 80, xp: 120, items: [{ id: 'stahlschwert', anzahl: 1, seltenheit: 'ungewoehnlich' }] },
    dialogAnnahme: 'Schau dir das an: schwarzer Staub im Rattenfell, und er ist warm. Warm! Mein Keller ist kein Vulkan. Draußen vor den Mauern streifen Wölfe mit denselben Glutaugen umher. Erledige zwei und bring den Staub zu Bram, der kennt sich mit allem aus, was glüht.',
    dialogFortschritt: 'Die Wölfe vor den Mauern, Liebes. Und pass auf deine Stiefel auf, der Staub frisst sich durch Leder. Frag nicht, woher ich das weiß.',
    dialogAbgabe: 'Obsidianstaub aus dem Aschenreich, sagt Bram. Aus dem Vulkan, einmal quer durch Auralis. Irgendwas trägt das Zeug hierher – oder irgendwer. Fenja im Eichenwald hat dieselben Tiere gesehen. Geh zu ihr, und nimm Brams Stahlschwert mit. Er besteht darauf.',
    dialogNachher: 'Seit du da warst, ist mein Keller rattenfrei. Die Gäste zahlen schlechter, aber sie schreien weniger. Fortschritt.',
  },
  {
    id: 'haupt_03_der_stumme_wald', titel: 'Der stumme Wald', kapitel: 2, art: 'haupt',
    geber: 'Jägerin Fenja', region: 'wald',
    beschreibung: 'Im Eichenwald schweigen die Vögel, und die Wölfe jagen im Rudel wie Soldaten. Fenja braucht Hilfe.',
    voraussetzung: ['haupt_02_zeichen_in_der_asche'],
    schritte: [
      sprich('Jägerin Fenja', FENJA, 'Sprich mit Jägerin Fenja im Jägerlager des Eichenwalds.'),
      toete('eichenwolf', 4, 'Besiege 4 Eichenwölfe im Eichenwald.',
        ortMarker('wald', 'Eichenwald', -70, 680)),
      sprich('Jägerin Fenja', FENJA),
    ],
    belohnung: { gold: 120, xp: 200, items: [{ id: 'lederwams', anzahl: 1, seltenheit: 'selten' }] },
    dialogAnnahme: 'Still, hörst du das? Genau. Nichts. Kein Vogel, kein Specht, nur Wölfe, die sich verhalten, als hätte ihnen jemand Befehle gegeben. Vier von den Biestern müssen weg, dann sehen wir weiter. Und schau ihnen nicht zu lange in die Augen. Sie schauen zurück.',
    dialogFortschritt: 'Vier Eichenwölfe. Sie sind lauter, als sie sein sollten – folge einfach dem Knurren.',
    dialogAbgabe: 'Gut gemacht. Aber das Rudel hat einen Leitwolf, größer als ein Karrenpferd, und er trägt ein Zeichen auf der Stirn. Kein Fellmuster. Ein Brandzeichen. Jemand führt diese Tiere.',
    dialogNachher: 'Die Vögel sind zurück. Einer hat mir heute Morgen auf den Hut gemacht. Ich habe mich selten so gefreut.',
  },
  {
    id: 'haupt_04_der_leitwolf', titel: 'Der Leitwolf', kapitel: 2, art: 'haupt',
    geber: 'Jägerin Fenja', region: 'wald', minLevel: 4,
    beschreibung: 'Banditen füttern das Wolfsrudel mit Asche. Fenja will den Leitwolf und seine Herren loswerden.',
    voraussetzung: ['haupt_03_der_stumme_wald'],
    schritte: [
      sprich('Jägerin Fenja', FENJA),
      toete('bandit', 3, 'Besiege 3 Banditen im Osten des Eichenwalds.',
        ortMarker('wald', 'Banditenlager im Eichenwald', 150, 700)),
      boss('leitwolf', 'Besiege den Leitwolf des Eichenwalds.',
        ortMarker('wald', 'Revier des Leitwolfs', -135, 525)),
      sprich('Jägerin Fenja', FENJA),
    ],
    belohnung: { gold: 180, xp: 320, items: [{ id: 'jagd-dolch', anzahl: 1, seltenheit: 'ungewoehnlich' }, { id: 'trank', anzahl: 2, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Ich habe die Spur gefunden: Banditen im Osten füttern die Wölfe mit Aschebrocken. Die zahlen nicht aus Tierliebe. Erledige drei von ihnen und dann den Leitwolf selbst. Er wird nicht weglaufen. Das ist ja das Problem.',
    dialogFortschritt: 'Banditen zuerst, dann der Leitwolf. Andersherum wird es ein sehr kurzer Heldengesang.',
    dialogAbgabe: 'Der Leitwolf ist tot, und das Brandzeichen war ein Siegel der Aschekrone. Die Banditen wurden aus der Salzbucht bezahlt – Kapitänin Runa weiß mehr. Nimm den Jagddolch. Er beißt nicht. Meistens.',
    dialogNachher: 'Der Wald gehört wieder den Tieren, die hierhergehören. Und mir. In der Reihenfolge.',
  },
  {
    id: 'haupt_05_salz_und_luegen', titel: 'Salz und Lügen', kapitel: 3, art: 'haupt',
    geber: 'Kapitänin Runa', region: 'hafen',
    beschreibung: 'In der Salzbucht kaufen Fremde Salz in rauen Mengen und zahlen mit Asche. Runa will Antworten.',
    voraussetzung: ['haupt_04_der_leitwolf'],
    schritte: [
      sprich('Kapitänin Runa', RUNA, 'Sprich mit Kapitänin Runa am Kai der Salzbucht.'),
      toete('räuber', 4, 'Besiege 4 Strandräuber östlich der Salzbucht.',
        ortMarker('hafen', 'Strand östlich der Salzbucht', 128, -464)),
      sprich('Kapitänin Runa', RUNA),
    ],
    belohnung: { gold: 220, xp: 420, items: [{ id: 'salzklinge', anzahl: 1, seltenheit: 'selten' }] },
    dialogAnnahme: 'Fremde kaufen hier Salz, als gäbe es morgen keins mehr, und zahlen mit schwarzen Münzen, die warm sind. Meine Strandräuber arbeiten neuerdings für sie. Vier von denen am Oststrand – bring mir ihre Antwort, notfalls ohne die Räuber drumherum.',
    dialogFortschritt: 'Oststrand, vier Räuber. Das Meer wäscht alles weg, aber ihre Lügen stinken gegen den Wind.',
    dialogAbgabe: 'Sie liefern Salz in die Salzgrotte unter der Bucht. Salz gegen Asche, sagt der Kult. Was immer da unten wohnt, es soll aufwachen. Nimm die Salzklinge – sie schneidet auch durch schlechte Ausreden.',
    dialogNachher: 'Die Bucht ist wieder ehrlich. So ehrlich, wie ein Hafen eben wird. Also: fast.',
  },
  {
    id: 'haupt_06_die_salzgrotte', titel: 'Die Salzgrotte', kapitel: 3, art: 'haupt',
    geber: 'Kapitänin Runa', region: 'hafen', minLevel: 6,
    beschreibung: 'Unter der Salzbucht liegt die Salzgrotte. Etwas Altes schläft dort – und der Kult füttert es.',
    voraussetzung: ['haupt_05_salz_und_luegen'],
    schritte: [
      sprich('Kapitänin Runa', RUNA),
      gehe('salzgrotte', 'Betritt die Salzgrotte unter der Salzbucht.',
        ortMarker('salzgrotte', 'Eingang der Salzgrotte', undefined, undefined, 'salzgrotte')),
      boss('salzmutter', 'Besiege die Salzmutter in der Salzgrotte.',
        ortMarker('salzgrotte', 'Tiefen der Salzgrotte', undefined, undefined, 'salzgrotte')),
      sprich('Kapitänin Runa', RUNA),
    ],
    belohnung: { gold: 300, xp: 600, items: [{ id: 'elixier', anzahl: 1, seltenheit: 'episch' }, { id: 'grosser-trank', anzahl: 2, seltenheit: 'selten' }] },
    dialogAnnahme: 'Die Salzgrotte war ein Siegelort, bevor meine Großmutter geboren wurde. Jetzt trägt der Kult Salz hinein und Asche heraus. Geh runter und stell ab, was da unten frisst. Ich bleibe oben und halte dir den Rückweg frei. Und die Daumen.',
    dialogFortschritt: 'Die Grotte wartet nicht ewig. Was da unten schläft, träumt schon laut.',
    dialogAbgabe: 'Die Salzmutter ist tot, und das Siegel an ihrem Hals war gebrochen – von innen. Der Kult sammelt Siegel, um die Aschekrone zu wecken. Ihre Spur führt nach Goldmarkt, zur Händlergilde. Korbin fährt dich hin. Er schuldet mir Geld, also fährt er umsonst.',
    dialogNachher: 'Das Meer ist ruhig. Zu ruhig, aber ich nehme, was ich kriege.',
  },
  {
    id: 'haupt_07_der_weg_nach_goldmarkt', titel: 'Der Weg nach Goldmarkt', kapitel: 4, art: 'haupt',
    geber: 'Fahrender Händler Korbin', region: 'grauwacht',
    beschreibung: 'Korbin bringt dich in die Handelsstadt Goldmarkt. Dort sitzt die Gilde – und der Kult kauft ein.',
    voraussetzung: ['haupt_06_die_salzgrotte'],
    schritte: [
      sprich('Fahrender Händler Korbin', KORBIN, 'Sprich mit dem fahrenden Händler Korbin.'),
      gehe('handelsstadt', 'Reise in die Handelsstadt Goldmarkt.',
        ortMarker('handelsstadt', 'Goldmarkt')),
      sprich('Gildemeisterin Vera', VERA, 'Sprich mit Gildemeisterin Vera im Gildenhaus.'),
      sprich('Fahrender Händler Korbin', KORBIN, 'Berichte Korbin in Goldmarkt.'),
    ],
    belohnung: { gold: 250, xp: 500, items: [{ id: 'grosser-trank', anzahl: 2, seltenheit: 'selten' }] },
    dialogAnnahme: 'Nach Goldmarkt? Klar, steig auf. Runa sagt, ich schulde ihr Geld – eine glatte Lüge, aber ihre Faust war überzeugend. In Goldmarkt kauft der Kult alles, was glänzt oder brennt. Die Gildemeisterin Vera wird dich sehen wollen. Oder verhaften. Bei Vera ist das manchmal dasselbe.',
    dialogFortschritt: 'Goldmarkt, Gildenhaus, Vera. Und fass nichts an, was teurer aussieht als du.',
    dialogAbgabe: 'Vera hat dich also nicht verhaftet. Dann ist es ernst. Hier, zwei große Heiltränke aufs Haus. Wenn du die Welt rettest, erwähne meinen Namen. Wenn nicht, erwähne ihn bitte auch nicht.',
    dialogNachher: 'Heiltrank gefällig? Für Helden gibt es Rabatt. Für tote Helden leider nicht, also bleib am Leben.',
  },
  {
    id: 'haupt_08_die_gilde_blutet', titel: 'Die Gilde blutet', kapitel: 4, art: 'haupt',
    geber: 'Gildemeisterin Vera', region: 'handelsstadt', minLevel: 8,
    beschreibung: 'Aschenkultisten haben die Lagerhäuser von Goldmarkt besetzt. Vera räumt auf – mit deiner Hilfe.',
    voraussetzung: ['haupt_07_der_weg_nach_goldmarkt'],
    schritte: [
      sprich('Gildemeisterin Vera', VERA),
      toete('aschenkultist', 4, 'Besiege 4 Aschenkultisten in den Lagerhäusern von Goldmarkt.',
        ortMarker('handelsstadt', 'Lagerhäuser von Goldmarkt')),
      boss('lene', 'Besiege die Diebin Lene, Anführerin der Kultisten in Goldmarkt.',
        ortMarker('handelsstadt', 'Lagerhäuser von Goldmarkt')),
      sprich('Gildemeisterin Vera', VERA),
    ],
    belohnung: { gold: 400, xp: 800, items: [{ id: 'schattendolch', anzahl: 1, seltenheit: 'selten' }] },
    dialogAnnahme: 'Der Kult hat meine Lagerhäuser besetzt und meine Bücher gefälscht. Beides verzeihe ich nicht, aber die Bücher weniger. Vier Kultisten und ihre Anführerin Lene – sie war mal meine beste Diebin. Jetzt ist sie nur noch eine Diebin.',
    dialogFortschritt: 'Meine Lagerhäuser, meine Regeln: Kultisten raus, Lene auch. Tot oder gefesselt, ich bin da flexibel.',
    dialogAbgabe: 'Lene ist erledigt. In ihren Papieren steht: Das zweite Siegel liegt in der Eichengruft im Eichenwald, bewacht von Morvain. Förster Hagen kennt den Eingang. Nimm den Gildendolch – er hat schon bessere Zeiten gesehen, aber schlechtere Besitzer.',
    dialogNachher: 'Die Gilde steht wieder. Gold fließt, Asche nicht. So gehört sich das.',
  },
  {
    id: 'haupt_09_die_eichengruft', titel: 'Die Eichengruft', kapitel: 5, art: 'haupt',
    geber: 'Förster Hagen', region: 'wald', minLevel: 9,
    beschreibung: 'In der Eichengruft wacht Gruftwächter Morvain über das zweite Siegel der Aschekrone.',
    voraussetzung: ['haupt_08_die_gilde_blutet'],
    schritte: [
      sprich('Förster Hagen', HAGEN, 'Sprich mit Förster Hagen im Eichenwald.'),
      gehe('eichengruft', 'Betritt die Eichengruft im Eichenwald.',
        ortMarker('eichengruft', 'Eingang der Eichengruft', undefined, undefined, 'eichengruft')),
      boss('morvain', 'Besiege Gruftwächter Morvain in der Eichengruft.',
        ortMarker('eichengruft', 'Grabkammer der Eichengruft', undefined, undefined, 'eichengruft')),
      sprich('Förster Hagen', HAGEN),
    ],
    belohnung: { gold: 450, xp: 1000, items: [{ id: 'kettenhemd', anzahl: 1, seltenheit: 'ungewoehnlich' }] },
    dialogAnnahme: 'Die Eichengruft ist älter als der Wald um sie herum. Morvain wacht dort über ein Siegel – oder das Siegel wacht über ihn, da sind sich die Sagen uneinig. Der Kult war schon da. Geh runter, bevor sie es noch einmal versuchen.',
    dialogFortschritt: 'Die Gruft wartet. Morvain auch. Er hat Übung darin, seit ungefähr achthundert Jahren.',
    dialogAbgabe: 'Morvain ist gefallen, und das Siegel ist gebrochen wie das erste. Zwei Siegel offen, eins bleibt: im Aschenreich selbst. Vera in Goldmarkt sammelt alles, was wir wissen. Bring ihr die Nachricht – und nimm das Kettenhemd, du wirst es brauchen.',
    dialogNachher: 'Der Wald schläft wieder. Ich auch, sobald du aufhörst, mich zu wecken.',
  },
  {
    id: 'haupt_10_zwei_siegel', titel: 'Zwei Siegel', kapitel: 5, art: 'haupt',
    geber: 'Gildemeisterin Vera', region: 'handelsstadt', minLevel: 10,
    beschreibung: 'Vera braucht die gebrochenen Siegel und Ruhe vor den Toten, die der Kult aufgeweckt hat.',
    voraussetzung: ['haupt_09_die_eichengruft'],
    schritte: [
      sprich('Gildemeisterin Vera', VERA),
      toete('skelett', 5, 'Besiege 5 Skelettkrieger bei den alten Ruinen und dem Friedhof.',
        ortMarker('grauwacht', 'Alte Ruinen östlich von Grauwacht', 292, -168)),
      sammle('aschesiegel', 2, 'Sammle 2 gebrochene Aschesiegel (Beute der aufgeweckten Toten).',
        ortMarker('grauwacht', 'Alte Ruinen östlich von Grauwacht', 292, -168)),
      sprich('Gildemeisterin Vera', VERA),
    ],
    belohnung: { gold: 500, xp: 1200, items: [{ id: 'grosser-trank', anzahl: 3, seltenheit: 'selten' }, { id: 'elixier', anzahl: 1, seltenheit: 'episch' }] },
    dialogAnnahme: 'Zwei Siegel sind gebrochen, und der Kult hat bei den Ruinen die Toten aufgeweckt, um die Reste zu holen. Fünf Skelettkrieger und zwei Siegelreste – dann weiß ich, wie wir ins Aschenreich kommen, ohne zu verbrennen. Fast ohne.',
    dialogFortschritt: 'Ruinen, Skelette, Siegelreste. Die Toten haben Zeit, du nicht.',
    dialogAbgabe: 'Da ist es: Das dritte Siegel hält Malachar, den Aschenfürsten, im Vulkan gefangen. Bricht es, trägt er die Aschekrone. Bergführerin Talia bringt dich durchs Aschenreich – sie wartet am Tor. Sie ist teuer und unhöflich. Also genau richtig.',
    dialogNachher: 'Wenn du zurückkommst, gibt es ein Fest. Wenn nicht, gibt es auch eins, aber ein leiseres.',
  },
  {
    id: 'haupt_11_ins_aschenreich', titel: 'Ins Aschenreich', kapitel: 6, art: 'haupt',
    geber: 'Bergführerin Talia', region: 'handelsstadt', minLevel: 11,
    beschreibung: 'Mit Talia geht es ins Vulkanland Aschenreich, zum Dorf Aschenwacht und Glutschmiedin Yara.',
    voraussetzung: ['haupt_10_zwei_siegel'],
    schritte: [
      sprich('Bergführerin Talia', TALIA, 'Sprich mit Bergführerin Talia am Tor von Goldmarkt.'),
      gehe('vulkan', 'Reise ins Aschenreich (Vulkanland).',
        ortMarker('vulkan', 'Aschenreich')),
      sprich('Glutschmiedin Yara', YARA, 'Sprich mit Glutschmiedin Yara in Aschenwacht.'),
      sprich('Bergführerin Talia', TALIA_ASCHEN, 'Melde dich bei Talia in Aschenwacht.'),
    ],
    belohnung: { gold: 400, xp: 1000, items: [{ id: 'runenpanzer', anzahl: 1, seltenheit: 'episch' }] },
    dialogAnnahme: 'Du willst ins Aschenreich. Freiwillig. Gut, dann hör zu: Der Boden ist heiß, die Luft ist heiß, die Einheimischen sind heiß – im Sinne von wütend. Bleib auf dem Weg, trink, wenn ich es sage, und fass nichts an, was leuchtet. Yara in Aschenwacht wartet auf uns.',
    dialogFortschritt: 'Aschenwacht, Yara, nicht sterben. In der Reihenfolge, wenn es geht.',
    dialogAbgabe: 'Angekommen und nicht einmal angesengt. Yara hat dir einen Runenpanzer gemacht – er hält die Hitze ab und sieht aus wie ein Gewitter. Steht dir. Sag ihr das nicht, sie wird teurer.',
    dialogNachher: 'Ich bringe dich auch wieder raus. Falls es ein Raus noch gibt.',
  },
  {
    id: 'haupt_12_glut_und_obsidian', titel: 'Glut und Obsidian', kapitel: 6, art: 'haupt',
    geber: 'Glutschmiedin Yara', region: 'vulkan', minLevel: 12,
    beschreibung: 'Yara schmiedet eine Klinge, die Malachar verletzen kann – aus Obsidian und Glutbestien-Herzen.',
    voraussetzung: ['haupt_11_ins_aschenreich'],
    schritte: [
      sprich('Glutschmiedin Yara', YARA),
      sammle('obsidian', 5, 'Sammle 5 Obsidian im Aschenreich.',
        ortMarker('vulkan', 'Obsidianfelder im Aschenreich')),
      toete('glutbestie', 3, 'Besiege 3 Glutbestien im Aschenreich.',
        ortMarker('vulkan', 'Aschenreich')),
      sprich('Glutschmiedin Yara', YARA),
    ],
    belohnung: { gold: 600, xp: 1500, items: [{ id: 'runenschwert', anzahl: 1, seltenheit: 'episch' }] },
    dialogAnnahme: 'Normales Eisen schmilzt an Malachar wie Butter an der Sonne. Obsidian nicht. Fünf Brocken von den Feldern und drei Glutbestien, die dort jagen – dann schmiede ich dir eine Klinge, die sogar einen Fürsten ärgert.',
    dialogFortschritt: 'Obsidian und Glutbestien. Und wenn es nach verbranntem Haar riecht: Das bist du, lauf schneller.',
    dialogAbgabe: 'Fertig. Das Obsidianschwert singt, wenn es schneidet. Hübsch, oder? Nyra am Schrein weiß, wie man in den Aschenkern kommt. Hör auf sie. Sie ist die Einzige hier, die Malachar schon einmal gesehen hat und noch darüber redet.',
    dialogNachher: 'Pflege die Klinge, dann pflegt sie dich. Schmiedeweisheit, kostenlos.',
  },
  {
    id: 'haupt_13_die_aschenpriesterin', titel: 'Die Aschenpriesterin', kapitel: 6, art: 'haupt',
    geber: 'Aschenpriesterin Nyra', region: 'vulkan', minLevel: 13,
    beschreibung: 'Nyra kennt den Weg in den Aschenkern. Vorher muss der Kult aus Aschenwacht verschwinden.',
    voraussetzung: ['haupt_12_glut_und_obsidian'],
    schritte: [
      sprich('Aschenpriesterin Nyra', NYRA, 'Sprich mit Aschenpriesterin Nyra am Schrein von Aschenwacht.'),
      toete('aschenkultist', 6, 'Besiege 6 Aschenkultisten rund um Aschenwacht.',
        ortMarker('vulkan', 'Aschenwacht')),
      boss('lavaelementar', 'Besiege das Lavaelementar, das der Kult beschworen hat.',
        ortMarker('vulkan', 'Aschenwacht')),
      sprich('Aschenpriesterin Nyra', NYRA),
    ],
    belohnung: { gold: 700, xp: 1800, items: [{ id: 'plattenpanzer', anzahl: 1, seltenheit: 'selten' }, { id: 'grosser-trank', anzahl: 3, seltenheit: 'selten' }] },
    dialogAnnahme: 'Der Kult steht vor Aschenwacht und betet. Sie beten nicht leise. Sechs Kultisten und das Lavaelementar, das sie gerufen haben – dann öffne ich dir den Weg in den Aschenkern. Malachar wartet dort. Er wartet seit Jahrhunderten, aber neuerdings lächelt er dabei.',
    dialogFortschritt: 'Die Kultisten beten weiter. Unterbrich sie. Endgültig.',
    dialogAbgabe: 'Stille. Endlich. Der Weg in den Aschenkern ist offen, und Malachar weiß, dass du kommst. Nimm den Plattenpanzer meiner Tempelwache. Sie braucht ihn nicht mehr. Der Kult war gründlich.',
    dialogNachher: 'Geh, wenn du bereit bist. Der Berg läuft nicht weg. Er ist der einzige hier, der das versprechen kann.',
  },
  {
    id: 'haupt_14_der_aschenkern', titel: 'Der Aschenkern', kapitel: 7, art: 'haupt',
    geber: 'Aschenpriesterin Nyra', region: 'vulkan', minLevel: 15,
    beschreibung: 'Finale: Im Aschenkern trägt Aschenfürst Malachar die Aschekrone. Nimm sie ihm ab.',
    voraussetzung: ['haupt_13_die_aschenpriesterin'],
    schritte: [
      sprich('Aschenpriesterin Nyra', NYRA),
      gehe('aschenkern', 'Betritt den Aschenkern im Herzen des Vulkans.',
        ortMarker('aschenkern', 'Eingang des Aschenkerns', undefined, undefined, 'aschenkern')),
      boss('malachar', 'Besiege Aschenfürst Malachar und nimm ihm die Aschekrone ab.',
        ortMarker('aschenkern', 'Thronsaal des Aschenkerns', undefined, undefined, 'aschenkern')),
      sprich('Aschenpriesterin Nyra', NYRA, 'Kehre zu Aschenpriesterin Nyra zurück.'),
    ],
    belohnung: { gold: 2000, xp: 5000, items: [{ id: 'kronenschwert', anzahl: 1, seltenheit: 'legendaer' }, { id: 'grosser-trank', anzahl: 5, seltenheit: 'selten' }] },
    dialogAnnahme: 'Malachar sitzt im Aschenkern und probiert die Krone an wie ein Kind einen zu großen Hut. Nur dass der Hut die Welt verbrennt. Geh hinein, nimm sie ihm ab und komm zurück. Ich zünde eine Kerze für dich an. Hier oben ist das eine sehr kurze Geste, aber sie zählt.',
    dialogFortschritt: 'Der Aschenkern. Malachar. Und danach: Heimweg. Vergiss den Heimweg nicht.',
    dialogAbgabe: 'Du lebst. Und die Krone ist kalt. Zum ersten Mal seit Jahrhunderten ist sie kalt. Das Kronenschwert der Asche gehört dir – sie hat sich dich ausgesucht, als du nicht weggelaufen bist. Auralis ist frei, Held. Jetzt geh und erzähl es allen. Marla gibt bestimmt einen aus. Bestimmt.',
    dialogNachher: 'Die Asche fällt, aber sie glüht nicht mehr. Das ist dein Werk. Ruhe dich aus – Auralis hat noch genug Ecken für dich.',
  },
];

// ---------- Nebenquests (16, davon 3 im Vulkan) ----------

export const NEBENQUESTS: QuestDef[] = [
  {
    id: 'neben_marla_brot', titel: 'Brot für die Taverne', kapitel: 1, art: 'neben',
    geber: 'Wirtin Marla', region: 'grauwacht',
    beschreibung: 'Die Ratten haben Marlas Vorräte gefressen. Sie braucht frisches Brot.',
    schritte: [
      sprich('Wirtin Marla', MARLA),
      sammle('brot', 3, 'Besorge 3 Brot (Händler Tammo verkauft welches).', TAMMO),
      sprich('Wirtin Marla', MARLA),
    ],
    belohnung: { gold: 40, xp: 50, items: [{ id: 'trank', anzahl: 1, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Die Ratten haben mein Brot gefressen. Alles. Sogar das harte von letzter Woche, und das war schon eine Waffe. Hol mir drei frische Laibe bei Tammo, dann gibt es einen Heiltrank und meine ewige Dankbarkeit. Die Dankbarkeit ist mehr wert.',
    dialogFortschritt: 'Drei Brot, Liebes. Tammo am Marktplatz. Und lass dich nicht über den Tisch ziehen, das ist mein Job.',
    dialogAbgabe: 'Frisches Brot! Die Taverne lebt wieder. Hier, ein Heiltrank. Und wenn du Hunger hast: Für dich gibt es Suppe aufs Haus. Einmal. Übertreib es nicht.',
    dialogNachher: 'Suppe? Für dich immer. Fast immer.',
  },
  {
    id: 'neben_bram_eisenerz', titel: 'Erz für Bram', kapitel: 1, art: 'neben',
    geber: 'Schmied Bram', region: 'grauwacht',
    beschreibung: 'Bram geht das Eisenerz aus. Ohne Erz keine Schwerter, ohne Schwerter keine Helden.',
    voraussetzung: ['haupt_01_ratten_im_keller'],
    schritte: [
      sprich('Schmied Bram', BRAM),
      sammle('eisenerz', 5, 'Sammle 5 Eisenerz (Felsen und Beute rund um Grauwacht).',
        ortMarker('grauwacht', 'Umgebung von Grauwacht')),
      sprich('Schmied Bram', BRAM),
    ],
    belohnung: { gold: 90, xp: 100, items: [{ id: 'trank', anzahl: 2, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Eisenerz, fünf Brocken. Die Mine liefert nicht, die Händler liefern zu teuer, und meine Arme liefern nur noch Beschwerden. Bring mir Erz, dann gibt es Gold und Heiltränke. Schmiedelogik: Wer blutet, braucht beides.',
    dialogFortschritt: 'Fünf Eisenerz. Es glänzt nicht, aber es arbeitet. Wie ich.',
    dialogAbgabe: 'Gutes Erz. Daraus werden Klingen, die Ratten und Schlimmeres überleben. Hier, dein Lohn. Und wenn dein Schwert stumpf wird: Ich schleife es. Gegen Geld. Freundschaft hat Grenzen, Stahl auch.',
    dialogNachher: 'Euer Schwert sieht gut aus. Linksklick, und die Ratten haben nichts zu lachen, ha!',
  },
  {
    id: 'neben_tammo_lieferung', titel: 'Tammos Lieferung', kapitel: 1, art: 'neben',
    geber: 'Händler Tammo', region: 'grauwacht',
    beschreibung: 'Tammo hat eine Lieferung für Marla, aber seine Beine haben heute frei.',
    schritte: [
      sprich('Händler Tammo', TAMMO),
      sprich('Wirtin Marla', MARLA, 'Bring Marla die Lieferung in die Taverne.'),
      sprich('Händler Tammo', TAMMO, 'Melde Tammo die erledigte Lieferung.'),
    ],
    belohnung: { gold: 60, xp: 60, items: [] },
    dialogAnnahme: 'Ein Paket für Marla, schwer wie ein schlechtes Gewissen. Meine Beine streiken, deine sehen frisch aus. Bring es in die Taverne und komm zurück, dann gibt es Gold. Schüttle es nicht. Frag nicht warum.',
    dialogFortschritt: 'Marla, Taverne, Paket abgeben. Und nicht schütteln!',
    dialogAbgabe: 'Erledigt? Und es hat nicht geklappert? Wunderbar. Hier ist dein Gold. Was drin war? Käse. Sehr alter Käse. Marla nennt ihn Charakter.',
    dialogNachher: 'Heiltränke, Brot, fast ehrliche Preise. Komm gern wieder.',
  },
  {
    id: 'neben_finn_versteck', titel: 'Finns Versteck', kapitel: 1, art: 'neben',
    geber: 'Junge Finn', region: 'grauwacht',
    beschreibung: 'Finn hat sich versteckt und Lotta soll ihn suchen. Du bist jetzt der Bote.',
    schritte: [
      sprich('Junge Finn', FINN),
      sprich('Mädchen Lotta', LOTTA, 'Sag Lotta, dass Finn sich versteckt hat. Aber verrate nicht, wo.'),
      sprich('Junge Finn', FINN, 'Berichte Finn.'),
    ],
    belohnung: { gold: 15, xp: 40, items: [{ id: 'brot', anzahl: 1, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Psst! Ich verstecke mich vor Lotta. Sag ihr, dass ich mich versteckt habe, aber nicht wo. Das ist wichtig. Sonst ist es kein Versteck, sondern nur Herumstehen mit Extra-Schritten.',
    dialogFortschritt: 'Hast du es Lotta gesagt? Aber nicht wo! Das wäre Verrat. Großer Verrat.',
    dialogAbgabe: 'Sie hat mich nicht gefunden! Du bist der beste Bote der Welt. Hier, mein Brot. Ich habe es schon angebissen, aber nur ein bisschen. Helden teilen.',
    dialogNachher: 'Wenn ich groß bin, werde ich auch Held. Oder Bäcker. Beides hat Brot.',
  },
  {
    id: 'neben_frieda_wildschweine', titel: 'Schweine im Acker', kapitel: 1, art: 'neben',
    geber: 'Bäuerin Frieda', region: 'grauwacht', minLevel: 2,
    beschreibung: 'Wildschweine zerwühlen Friedas Acker im Bauerndorf. Sie will Ruhe, notfalls mit Schwert.',
    schritte: [
      sprich('Bäuerin Frieda', FRIEDA),
      toete('wildschwein', 3, 'Besiege 3 Wildschweine rund um das Bauerndorf und den Waldrand.',
        ortMarker('wald', 'Waldrand südlich von Grauwacht', -90, 580)),
      sprich('Bäuerin Frieda', FRIEDA),
    ],
    belohnung: { gold: 100, xp: 130, items: [{ id: 'brot', anzahl: 2, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Wildschweine! In meinem Acker! Sie graben, als suchten sie Gold, und finden nur meine Kartoffeln. Drei von den Biestern müssen weg. Ich würde es selbst machen, aber mein Rücken hat gekündigt.',
    dialogFortschritt: 'Drei Wildschweine. Sie grunzen lauter, als sie rennen. Folge dem Grunzen.',
    dialogAbgabe: 'Endlich Ruhe im Acker. Hier, Gold und Brot. Und wenn die Schweine wiederkommen, weiß ich ja, wen ich rufe. Dich. Immer dich.',
    dialogNachher: 'Die Kartoffeln wachsen wieder. Langsam, aber sie wachsen. Wie wir alle.',
  },
  {
    id: 'neben_korbin_strasse', titel: 'Sichere Straßen', kapitel: 2, art: 'neben',
    geber: 'Fahrender Händler Korbin', region: 'grauwacht', minLevel: 3,
    beschreibung: 'Banditen überfallen Korbins Route. Ein Händler ohne Ware ist nur ein Mann mit Karren.',
    voraussetzung: ['haupt_02_zeichen_in_der_asche'],
    schritte: [
      sprich('Fahrender Händler Korbin', KORBIN),
      toete('bandit', 3, 'Besiege 3 Banditen entlang der Straßen zwischen Stadt, Wald und Hafen.',
        ortMarker('wald', 'Straße in den Eichenwald', 142, 692)),
      sprich('Fahrender Händler Korbin', KORBIN),
    ],
    belohnung: { gold: 150, xp: 180, items: [{ id: 'trank', anzahl: 2, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Banditen auf meiner Route! Sie nehmen meine Ware und lassen mir die Rechnungen. Drei von ihnen, dann fahre ich wieder ruhig. Und du bekommst Heiltränke zum Freundschaftspreis: umsonst. Sag es niemandem, mein Ruf!',
    dialogFortschritt: 'Drei Banditen. Sie verstecken sich, wo die Straße am einsamsten ist. Wie alle schlechten Entscheidungen.',
    dialogAbgabe: 'Die Straße ist frei! Du bist jetzt offiziell mein Lieblingskunde. Das steht auf keiner Liste, aber in meinem Herzen. Und in meinem Karren, da ist Platz für deine Heiltränke.',
    dialogNachher: 'Heiltrank für 12 Gold, Reisender – günstiger als in der Stadt!',
  },
  {
    id: 'neben_fenja_wolfspelze', titel: 'Pelze für den Winter', kapitel: 2, art: 'neben',
    geber: 'Jägerin Fenja', region: 'wald',
    beschreibung: 'Fenja braucht Wolfspelze für das Jägerlager, bevor der Winter zubeißt.',
    voraussetzung: ['haupt_03_der_stumme_wald'],
    schritte: [
      sprich('Jägerin Fenja', FENJA),
      sammle('wolfspelz', 4, 'Sammle 4 Wolfspelze (Beute von Wölfen im Eichenwald).',
        ortMarker('wald', 'Eichenwald')),
      sprich('Jägerin Fenja', FENJA),
    ],
    belohnung: { gold: 160, xp: 200, items: [{ id: 'eibenbogen', anzahl: 1, seltenheit: 'ungewoehnlich' }] },
    dialogAnnahme: 'Der Winter kommt, und mein Lager hat mehr Löcher als Decken. Vier Wolfspelze, sauber erlegt. Die Wölfe hier sind zu viele, seit das Rudel verrückt spielt. Du tust also sogar was Gutes. Fast.',
    dialogFortschritt: 'Vier Pelze. Wölfe gibt es genug – leider ist das hier kein Kompliment an den Wald.',
    dialogAbgabe: 'Gute Pelze. Daraus werden Decken, die sogar Hagen warm halten, und der friert aus Prinzip. Nimm den Eibenbogen. Er schießt gerade, was man von den meisten Jägern hier nicht behaupten kann.',
    dialogNachher: 'Der Wald gibt, der Wald nimmt. Meistens nimmt er zuerst.',
  },
  {
    id: 'neben_bertram_eichenholz', titel: 'Holz für Fichtenhain', kapitel: 2, art: 'neben',
    geber: 'Holzfäller Bertram', region: 'holzfaellerdorf',
    beschreibung: 'Das Sägewerk von Fichtenhain braucht Eichenholz für den Winterausbau.',
    voraussetzung: ['haupt_03_der_stumme_wald'],
    schritte: [
      sprich('Holzfäller Bertram', BERTRAM, 'Sprich mit Holzfäller Bertram in Fichtenhain.'),
      sammle('holz', 6, 'Sammle 6 Holz im Eichenwald.',
        ortMarker('wald', 'Eichenwald')),
      sprich('Holzfäller Bertram', BERTRAM),
    ],
    belohnung: { gold: 140, xp: 170, items: [] },
    dialogAnnahme: 'Sechs Stämme Eichenholz, sonst sägt Ida im Winter Schneebälle. Der Wald ist voll davon, aber meine Axt ist stumpf und mein Rücken ist ein Gedicht über Schmerzen. Hilfst du?',
    dialogFortschritt: 'Sechs Eichenholz. Die Bäume stehen im Wald, falls du dich fragst. Gern geschehen.',
    dialogAbgabe: 'Das Holz ist da, Ida sägt, Fichtenhain baut. Hier ist dein Gold. Und wenn du mal ein Haus brauchst: Wir bauen es. Langsam, aber es steht dann auch.',
    dialogNachher: 'Ida sagt, du sägst wie ein Held. Das war ein Kompliment. Glaube ich.',
  },
  {
    id: 'neben_ole_salzheringe', titel: 'Heringe für Ole', kapitel: 3, art: 'neben',
    geber: 'Fischhändler Ole', region: 'hafen',
    beschreibung: 'Ole gehen die Salzheringe aus, und ein Fischhändler ohne Hering ist nur ein Mann, der nach Fisch riecht.',
    voraussetzung: ['haupt_05_salz_und_luegen'],
    schritte: [
      sprich('Fischhändler Ole', OLE),
      sammle('gebratener-fisch', 5, 'Sammle 5 gebratene Fische (Fischer und Beute in der Salzbucht).',
        ortMarker('hafen', 'Salzbucht')),
      sprich('Fischhändler Ole', OLE),
    ],
    belohnung: { gold: 130, xp: 160, items: [{ id: 'brot', anzahl: 2, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Fünf Salzheringe, schnell! Die Leute fragen schon, ob ich jetzt Gemüse verkaufe. Gemüse! Ich! Bring mir Heringe, dann gibt es Gold und Brot. Der Geruch ist gratis, den wirst du nicht los.',
    dialogFortschritt: 'Fünf Heringe. Sie riechen nach Meer und Entscheidungen.',
    dialogAbgabe: 'Heringe! Mein Stand lebt wieder. Hier, Gold und Brot. Iss das Brot, nicht die Heringe. Oder iss die Heringe und bereue es mit Würde.',
    dialogNachher: 'Frischer Fisch! Fast frisch! Ehrlich fast!',
  },
  {
    id: 'neben_sigrun_salzkristalle', titel: 'Kristalle für Sigrun', kapitel: 3, art: 'neben',
    geber: 'Händlerin Sigrun', region: 'hafen',
    beschreibung: 'Sigrun verkauft Salzkristalle an Sammler in Goldmarkt. Der Nachschub stockt.',
    voraussetzung: ['haupt_05_salz_und_luegen'],
    schritte: [
      sprich('Händlerin Sigrun', SIGRUN),
      sammle('salz', 4, 'Sammle 4 Salz bei den Salzpfannen der Salzbucht.',
        ortMarker('hafen', 'Salzpfannen der Salzbucht', 80, -560)),
      sprich('Händlerin Sigrun', SIGRUN),
    ],
    belohnung: { gold: 170, xp: 190, items: [{ id: 'grosser-trank', anzahl: 1, seltenheit: 'selten' }] },
    dialogAnnahme: 'Vier Salzkristalle, groß und klar. In Goldmarkt zahlen Sammler dafür, als wären es Diamanten mit Meeresgeruch. Die Salzpfannen östlich der Bucht sind voll davon – aber die Arbeiter lassen sich ungern helfen. Sei charmant oder schnell.',
    dialogFortschritt: 'Vier Kristalle. Sie glitzern. Das ist die ganze Beschreibung, mehr gibt es nicht.',
    dialogAbgabe: 'Wunderschön. Die verkaufe ich, bevor du blinzelst. Hier, Gold und ein großer Heiltrank. Und wenn du in Goldmarkt bist: Sag Vera, Sigrun schickt dich. Dann wird es entweder billiger oder teurer. Spannung!',
    dialogNachher: 'Salz, Kristalle, fast ehrliche Preise. Wie bei Tammo, nur besser.',
  },
  {
    id: 'neben_alva_netze', titel: 'Netze für Seebrück', kapitel: 3, art: 'neben',
    geber: 'Fischerin Alva', region: 'fischerdorf',
    beschreibung: 'In Seebrück sind die Netze gerissen. Ohne Netze keine Fische, ohne Fische kein Dorf.',
    voraussetzung: ['haupt_05_salz_und_luegen'],
    schritte: [
      sprich('Fischerin Alva', ALVA, 'Sprich mit Fischerin Alva in Seebrück.'),
      sammle('spinnenseide', 3, 'Besorge 3 Spinnenseide (Beute von Spinnen, Händler in Salzbucht und Goldmarkt).',
        ortMarker('hafen', 'Salzbucht')),
      sprich('Fischerin Alva', ALVA),
    ],
    belohnung: { gold: 150, xp: 180, items: [{ id: 'trank', anzahl: 2, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Unsere Netze sind gerissen, alle. Das Meer gibt, das Meer nimmt, und neuerdings nimmt es mit System. Drei Spinnenseide brauche ich, dann flickt Joris die Netze und Seebrück isst wieder Fisch statt Hoffnungen.',
    dialogFortschritt: 'Drei Spinnenseide. Joris wartet schon mit der Nadel und schlechter Laune.',
    dialogAbgabe: 'Die Netze sind geflickt, die Boote fahren wieder. Seebrück dankt dir. Hier, Gold und Heiltränke. Und wenn du mal Fisch brauchst: Für dich liegt immer einer bereit. Ein guter, kein trauriger.',
    dialogNachher: 'Das Meer ist ruhig heute. Ich traue ihm trotzdem nicht, aber ich grüße es.',
  },
  {
    id: 'neben_kolja_spinnen', titel: 'Spinnen in der Mine', kapitel: 4, art: 'neben',
    geber: 'Bergmann Kolja', region: 'bergdorf', minLevel: 7,
    beschreibung: 'Grabspinnen haben die Mine von Steinfall besetzt. Kolja will sein Erz zurück.',
    voraussetzung: ['haupt_07_der_weg_nach_goldmarkt'],
    schritte: [
      sprich('Bergmann Kolja', KOLJA, 'Sprich mit Bergmann Kolja in Steinfall.'),
      toete('spinne', 3, 'Besiege 3 Grabspinnen in und um die Mine von Steinfall.',
        ortMarker('bergdorf', 'Mine von Steinfall')),
      sprich('Bergmann Kolja', KOLJA),
    ],
    belohnung: { gold: 260, xp: 300, items: [{ id: 'eisenerz', anzahl: 3, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Spinnen. In meiner Mine. Große. Sie haben Netze gespannt, als gehörte ihnen der Berg. Drei von den Biestern müssen raus, dann grabe ich wieder Erz statt Ausreden. Hilda sagt, ich soll nett fragen. Ich frage dich. Das ist nett genug.',
    dialogFortschritt: 'Drei Spinnen. Wenn es krabbelt und zu viele Beine hat: drauf.',
    dialogAbgabe: 'Die Mine ist frei! Hier, Gold und Eisenerz obendrauf. Und wenn du Spinnenbeine brauchst – ich habe jetzt welche. Viele. Bitte nimm sie mit, Hilda schaut mich schon so an.',
    dialogNachher: 'Der Berg gibt Erz und nimmt Ruhe. Fairer Tausch.',
  },
  {
    id: 'neben_mira_heilkraeuter', titel: 'Kräuter für Mira', kapitel: 4, art: 'neben',
    geber: 'Alchemistin Mira', region: 'handelsstadt',
    beschreibung: 'Mira braut Heiltränke für die halbe Stadt, aber die Heilkräuter sind aus.',
    voraussetzung: ['haupt_07_der_weg_nach_goldmarkt'],
    schritte: [
      sprich('Alchemistin Mira', MIRA, 'Sprich mit Alchemistin Mira in Goldmarkt.'),
      sammle('kraeuter', 5, 'Sammle 5 Kräuter (Wiesen und Waldränder).',
        ortMarker('wald', 'Waldrand des Eichenwalds')),
      sprich('Alchemistin Mira', MIRA),
    ],
    belohnung: { gold: 200, xp: 240, items: [{ id: 'grosser-trank', anzahl: 2, seltenheit: 'selten' }] },
    dialogAnnahme: 'Fünf Heilkräuter, frisch und nicht zertrampelt. Die Stadt verletzt sich ständig – Helden, Wachen, ein Mann, der mit einer Leiter gekämpft hat. Die Leiter hat gewonnen. Bring Kräuter, dann braue ich dir große Heiltränke.',
    dialogFortschritt: 'Fünf Heilkräuter. Sie wachsen, wo es grün ist. Das ist mein ganzer Hinweis, ich bin Alchemistin, keine Gärtnerin.',
    dialogAbgabe: 'Perfekte Kräuter. Hier, zwei große Heiltränke. Sie schmecken nach Minze und Verantwortung. Und wenn du dich verletzt: Komm zu mir, nicht zur Leiter.',
    dialogNachher: 'Tränke, Salben, ehrliche Etiketten. Meistens ehrlich.',
  },
  {
    id: 'neben_yara_glutkerne', titel: 'Schwefel für Yara', kapitel: 6, art: 'neben',
    geber: 'Glutschmiedin Yara', region: 'vulkan', minLevel: 11,
    beschreibung: 'Yaras Schmiedefeuer braucht Schwefel, sonst wird aus Waffen nur warmes Eisen.',
    voraussetzung: ['haupt_11_ins_aschenreich'],
    schritte: [
      sprich('Glutschmiedin Yara', YARA),
      sammle('schwefel', 3, 'Sammle 3 Schwefel (Beute von Glutbestien im Aschenreich).',
        ortMarker('vulkan', 'Aschenreich')),
      sprich('Glutschmiedin Yara', YARA),
    ],
    belohnung: { gold: 350, xp: 400, items: [{ id: 'grosser-trank', anzahl: 2, seltenheit: 'selten' }] },
    dialogAnnahme: 'Drei Schwefelbrocken von den Glutbestien. Mein Feuer wird müde, und müdes Feuer macht müde Schwerter. Du willst doch kein müdes Schwert, oder? Eben. Also los, und fass die Kerne nur mit Handschuhen an. Oder gar nicht. Am besten gar nicht.',
    dialogFortschritt: 'Drei Schwefelbrocken. Sie stinken nach faulen Eiern und Hitze. Beides ist hier normal, leider.',
    dialogAbgabe: 'Das Feuer singt wieder! Hier, Gold und Heiltränke. Und deine Augenbrauen sind noch dran. In Aschenwacht ist das ein Erfolg, den wir feiern.',
    dialogNachher: 'Die Schmiede läuft, die Waffen glänzen, ich auch. Fast.',
  },
  {
    id: 'neben_talia_kultisten', titel: 'Kultisten am Pass', kapitel: 6, art: 'neben',
    geber: 'Bergführerin Talia', region: 'vulkan', minLevel: 11,
    beschreibung: 'Aschenkultisten sperren den Pass nach Aschenwacht. Talia will ihre Route zurück.',
    voraussetzung: ['haupt_11_ins_aschenreich'],
    schritte: [
      sprich('Bergführerin Talia', TALIA_ASCHEN, 'Sprich mit Bergführerin Talia in Aschenwacht.'),
      toete('aschenkultist', 4, 'Besiege 4 Aschenkultisten am Pass ins Aschenreich.',
        ortMarker('vulkan', 'Pass ins Aschenreich')),
      sprich('Bergführerin Talia', TALIA_ASCHEN),
    ],
    belohnung: { gold: 320, xp: 380, items: [{ id: 'elixier', anzahl: 1, seltenheit: 'episch' }] },
    dialogAnnahme: 'Kultisten am Pass. Sie verlangen Wegzoll in Asche und beten dabei. Vier von ihnen, dann ist meine Route wieder meine Route. Ich würde selbst gehen, aber jemand muss hier die Vernünftige sein.',
    dialogFortschritt: 'Vier Kultisten am Pass. Sie sind laut, das hilft beim Finden.',
    dialogAbgabe: 'Der Pass ist frei. Hier, Gold und große Heiltränke. Wenn du das hier überlebst, führe ich dich umsonst zurück. Das habe ich noch nie gesagt. Genieße es.',
    dialogNachher: 'Die Berge sind ehrlich. Sie warnen dich, bevor sie dich umbringen.',
  },
  {
    id: 'neben_nyra_ascheblumen', titel: 'Ascheblumen für den Schrein', kapitel: 6, art: 'neben',
    geber: 'Aschenpriesterin Nyra', region: 'vulkan', minLevel: 12,
    beschreibung: 'Am Schrein von Aschenwacht blühen Ascheblumen – das einzige, was hier freiwillig wächst.',
    voraussetzung: ['haupt_12_glut_und_obsidian'],
    schritte: [
      sprich('Aschenpriesterin Nyra', NYRA),
      sammle('ascheblume', 4, 'Sammle 4 Ascheblumen rund um Aschenwacht.',
        ortMarker('vulkan', 'Aschenwacht')),
      sprich('Aschenpriesterin Nyra', NYRA),
    ],
    belohnung: { gold: 300, xp: 420, items: [{ id: 'grosser-trank', anzahl: 3, seltenheit: 'selten' }] },
    dialogAnnahme: 'Vier Ascheblumen für den Schrein. Sie wachsen, wo die Asche am tiefsten liegt, und sie blühen, als wäre das hier ein Garten. Die Leute von Aschenwacht brauchen den Anblick. Ich auch, wenn ich ehrlich bin. Bin ich selten, also nimm es als Geschenk.',
    dialogFortschritt: 'Vier Ascheblumen. Grau, still, wunderschön. Wie alles hier, nur ehrlicher.',
    dialogAbgabe: 'Der Schrein blüht wieder. Die Leute lächeln, und niemand ist dabei verbrannt. Ein guter Tag in Aschenwacht. Hier, nimm die Heiltränke. Du wirst sie brauchen, Held.',
    dialogNachher: 'Die Blumen halten sich. Wie wir. Wie du.',
  },
];


// ---------- Neue Quest-Ketten v1.5.0 (kleine Geschichten mit Wendung) ----------
export const KETTENQUESTS: QuestDef[] = [
  {
    id: 'kette_marla_brief_1', titel: 'Marlas Brief', kapitel: 1, art: 'neben',
    geber: 'Wirtin Marla', region: 'grauwacht',
    beschreibung: 'Marla hat einen Brief an Bram, den sie seit Jahren nicht abschickt. Du sollst ihn bringen – ungeöffnet.',
    voraussetzung: ['haupt_02_zeichen_in_der_asche'],
    schritte: [sprich('Wirtin Marla', MARLA), sprich('Schmied Bram', BRAM, 'Bring Bram Marlas Brief.'), sprich('Wirtin Marla', MARLA)],
    belohnung: { gold: 60, xp: 90, items: [{ id: 'brot', anzahl: 1, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Dieser Brief liegt seit drei Jahren in meiner Schublade. An Bram. Öffne ihn nicht, lies ihn nicht, riech nicht einmal daran. Bring ihn hin und komm zurück.',
    dialogFortschritt: 'Bram, Schmiede, Brief. Und kein Wort zu Elna, die macht daraus ein Stadtereignis.',
    dialogAbgabe: 'Er hat ihn gelesen? Und was hat er gesagt? … Nichts? Bram sagt immer nichts, wenn es wichtig ist. Danke. Wirklich.',
    dialogNachher: 'Bram war gestern hier. Hat Suppe bestellt. Zum ersten Mal seit Jahren. Zufall, bestimmt.',
    wendung: 'Im Brief stand keine Liebeserklärung, sondern eine Entschuldigung – für einen Streit vor 30 Jahren.',
  },
  {
    id: 'kette_marla_brief_2', titel: 'Brams Antwort', kapitel: 2, art: 'neben',
    geber: 'Schmied Bram', region: 'grauwacht',
    beschreibung: 'Bram hat eine Antwort geschmiedet statt geschrieben: ein kleines Eisenherz für Marla.',
    voraussetzung: ['kette_marla_brief_1'],
    schritte: [sprich('Schmied Bram', BRAM), sammle('eisenerz', 2, 'Sammle 2 Eisenerz für Brams Geschenk.', ortMarker('grauwacht', 'Umgebung von Grauwacht')), sprich('Schmied Bram', BRAM), sprich('Wirtin Marla', MARLA, 'Bring Marla Brams Eisenherz.')],
    belohnung: { gold: 100, xp: 160, items: [{ id: 'trank', anzahl: 2, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Marlas Brief … Ich schreibe keine Briefe. Ich schmiede. Zwei Eisenerz, dann mache ich etwas, das sagt, was ich nicht kann.',
    dialogFortschritt: 'Zwei Eisenerz. Und erzähl Marla nichts. Sie soll es sehen, nicht hören.',
    dialogAbgabe: 'Marla hat das Eisenherz genommen und nichts gesagt. Dann hat sie gelacht und geweint, beides gleichzeitig. Frauen. Danke, Held.',
    dialogNachher: 'Marla stellt das Herz auf die Theke. Gäste fragen, sie grinst nur.',
    wendung: 'Bram und Marla waren vor 30 Jahren verlobt – der Brand im Aschenreich trennte sie.',
  },
  {
    id: 'kette_severin_wache_1', titel: 'Die Wache von Goldmarkt', kapitel: 4, art: 'neben',
    geber: 'Hauptmann Severin', region: 'handelsstadt',
    beschreibung: 'Hauptmann Severin traut seinen eigenen Wachen nicht mehr. Jemand verkauft Dienstpläne an den Kult.',
    voraussetzung: ['haupt_07_der_weg_nach_goldmarkt'],
    schritte: [sprich('Hauptmann Severin', npcMarker('Hauptmann Severin', 'handelsstadt', 'Tor von Goldmarkt')),
      toete('aschenkultist', 3, 'Besiege 3 Aschenkultisten vor den Toren von Goldmarkt.', ortMarker('handelsstadt', 'Tore von Goldmarkt')),
      sprich('Hauptmann Severin', npcMarker('Hauptmann Severin', 'handelsstadt', 'Tor von Goldmarkt'))],
    belohnung: { gold: 280, xp: 340, items: [{ id: 'grosser-trank', anzahl: 1, seltenheit: 'selten' }] },
    dialogAnnahme: 'Jemand verkauft unsere Dienstpläne. Der Kult weiß immer, wann das Tor unbewacht ist. Drei Kultisten draußen – und schau, ob sie Pläne bei sich tragen.',
    dialogFortschritt: 'Drei Kultisten vor den Toren. Und bring mir, was sie bei sich tragen.',
    dialogAbgabe: 'Die Pläne tragen das Siegel meiner eigenen Wache. Also ist der Verräter einer von uns. Vera darf das noch nicht wissen – erst brauche ich den Namen.',
    dialogNachher: 'Die Wache steht. Wer auch immer verkauft – er wird nervös.',
    wendung: 'Der Verräter ist in Severins eigener Wache.',
  },
  {
    id: 'kette_severin_wache_2', titel: 'Der Name im Dienstplan', kapitel: 4, art: 'neben',
    geber: 'Hauptmann Severin', region: 'handelsstadt', minLevel: 8,
    beschreibung: 'Severin hat den Verräter gefunden: sein eigener Stellvertreter, erpresst vom Kult.',
    voraussetzung: ['kette_severin_wache_1', 'haupt_08_die_gilde_blutet'],
    schritte: [sprich('Hauptmann Severin', npcMarker('Hauptmann Severin', 'handelsstadt', 'Tor von Goldmarkt')),
      sprich('Gildemeisterin Vera', VERA, 'Bring Vera Severins Bericht.'),
      sprich('Hauptmann Severin', npcMarker('Hauptmann Severin', 'handelsstadt', 'Tor von Goldmarkt'))],
    belohnung: { gold: 350, xp: 450, items: [{ id: 'elixier', anzahl: 1, seltenheit: 'episch' }] },
    dialogAnnahme: 'Mein Stellvertreter. Der Kult hat seine Familie bedroht. Er hat gestanden und weint seit Stunden. Bring Vera meinen Bericht – sie entscheidet, ob er hängt oder hilft.',
    dialogFortschritt: 'Vera, Gildenhaus, Bericht. Und sag ihr: Er hat aus Angst gehandelt, nicht aus Gier.',
    dialogAbgabe: 'Vera lässt ihn leben und für uns spionieren. Goldmarkt hat jetzt einen Maulwurf im Kult. Dank dir ist die Stadt sicherer – und ein Mann darf bei seiner Familie bleiben.',
    dialogNachher: 'Die Wache von Goldmarkt steht wieder. Alle. Wirklich alle.',
    wendung: 'Der Verräter wurde erpresst – jetzt spioniert er für die Gilde.',
  },
  {
    id: 'kette_hilda_berg_1', titel: 'Hildas Berg', kapitel: 4, art: 'neben',
    geber: 'Älteste Hilda', region: 'bergdorf',
    beschreibung: 'Älteste Hilda hört den Berg singen. Kolja sagt, das ist der Wind. Hilda sagt, Kolja ist taub.',
    voraussetzung: ['neben_kolja_spinnen'],
    schritte: [sprich('Älteste Hilda', npcMarker('Älteste Hilda', 'bergdorf', 'Steinfall')),
      gehe('bergdorf', 'Geh zur Mine von Steinfall und lausche.', ortMarker('bergdorf', 'Mine von Steinfall')),
      sprich('Älteste Hilda', npcMarker('Älteste Hilda', 'bergdorf', 'Steinfall'))],
    belohnung: { gold: 200, xp: 260, items: [{ id: 'eisenerz', anzahl: 2, seltenheit: 'gewoehnlich' }] },
    dialogAnnahme: 'Der Berg singt, Kind. Tief und langsam, wie ein alter Mann im Schlaf. Kolja sagt Wind. Geh zur Mine und hör selbst. Und wenn du es hörst, sag es ihm. Laut.',
    dialogFortschritt: 'Mine, lauschen, nicht einschlafen. Der Berg singt keine Schlaflieder. Hoffentlich.',
    dialogAbgabe: 'Du hast es gehört! Ich wusste es. Der Berg warnt uns vor dem, was im Vulkan aufwacht. Steinfall wird bereit sein. Dank dir, Kind.',
    dialogNachher: 'Der Berg singt leiser jetzt. Gut so. Er soll schlafen.',
    wendung: 'Das Singen war das Echo des Aschenkerns – der Berg spürte Malachar.',
  },
  {
    id: 'kette_ida_saege_1', titel: 'Idas Sägewerk', kapitel: 2, art: 'neben',
    geber: 'Sägemüllerin Ida', region: 'holzfaellerdorf',
    beschreibung: 'Ida und Bertram streiten, wer wichtiger ist. Ida will einen Beweis: ein Haus, das nur sie gebaut hat.',
    voraussetzung: ['neben_bertram_eichenholz'],
    schritte: [sprich('Sägemüllerin Ida', npcMarker('Sägemüllerin Ida', 'holzfaellerdorf', 'Fichtenhain')),
      sammle('holz', 8, 'Sammle 8 Holz für Idas Haus.', ortMarker('wald', 'Eichenwald')),
      sprich('Sägemüllerin Ida', npcMarker('Sägemüllerin Ida', 'holzfaellerdorf', 'Fichtenhain'))],
    belohnung: { gold: 220, xp: 280, items: [] },
    dialogAnnahme: 'Bertram fällt Bäume, ich mache Häuser daraus. Wer ist wichtiger? Acht Holz, dann baue ich ein Haus, das nur meins ist. Er wird staunen. Oder beleidigt sein. Beides gut.',
    dialogFortschritt: 'Acht Holz. Bertram darf nichts davon wissen. Er würde helfen und dann behaupten, es war seine Idee.',
    dialogAbgabe: 'Das Haus steht! Bertram hat gestarrt, dann gelacht, dann gesagt: „Schön. Unser Haus.“ Unser! Nach zwanzig Jahren. Danke, Held.',
    dialogNachher: 'Bertram und ich bauen jetzt zusammen. Streiten tun wir immer noch. Gehört dazu.',
    wendung: 'Idas Haus wurde das erste gemeinsame Haus von Ida und Bertram.',
  },
];

export const ALLE_QUESTS: QuestDef[] = storyTiefeAnwenden([...HAUPTQUESTS, ...NEBENQUESTS, ...KETTENQUESTS]);
