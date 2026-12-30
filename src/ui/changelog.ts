// Auralis Neu – Changelog im Hauptmenü (v1.7.0, Ronnys Wunsch).
// Kurzfassung für Spieler; ausführlich steht alles in CHANGELOG.md
// im Repo. Bei jedem Release hier oben einen Eintrag ergänzen.

export interface ChangelogEintrag {
  version: string;
  datum: string;
  titel: string;
  punkte: string[];
}

export const CHANGELOG: ChangelogEintrag[] = [
  {
    version: '1.11.0', datum: '30.12.2026',
    titel: 'Fotorealismus Bestand: Häuser, Deko, Natur, Figuren',
    punkte: [
      '🏠 Alle bestehenden Häuser und Deko (Brunnen, Stände, Zäune, Lampen, Fässer, Kisten) mit feinerer 1024er PBR-Kachelung und Mikro-Korn statt flacher Farbflächen; betretbar und Kollision unverändert.',
      '🌳 Baumkronen und Büsche auf 1024er PBR statt grünem Klumpen, runde Deko feiner gerundet.',
      '🧍 Figuren mit Stoff-/Haut-Korn statt Plastik; Dialog-Fenster überlappt Fähigkeiten-Leiste nicht mehr.',
    ],
  },
  {
    version: '1.10.0', datum: '30.12.2026',
    titel: 'Fotorealismus: Blender-Haus, Foto-Boden, Licht',
    punkte: [
      '🏠 Blender-Fachwerkhaus eingebaut: in Blender modelliert, 1024er PBR-Texturen, 3 Stück in der Welt (Südtor, Seebrück, Fichtenhain) und im Editor unter „PBR-Modelle“ platzierbar.',
      '🪨 Boden mit echtem Foto-Material (CC0): Fels- und Erdflächen bekommen Steinchen und Relief statt weicher Flecken und Kacheln.',
      '🌅 Licht wie Foto: stärkere Sonne, schattigere Schattenseiten, Luftperspektive im Nebel, Kontakt-Schatten an Haussockeln.',
    ],
  },
  {
    version: '1.9.0', datum: '30.12.2026',
    titel: 'Großes Paket: Modelle, Kampf, Endgame, Handy',
    punkte: [
      '🏠 Echte CC0-Modelle: 3 Fachwerkhäuser/Schmiede und 3 Bäume (Tanne, Kiefer, Laubbaum) in der Welt und im Editor unter „PBR-Modelle“.',
      '⚔ Kampf wie New World: Ausdauer, Ausweichen mit i-Frames (Alt), Blocken (F halten, Schild besser), leichter/schwerer Angriff (Klick/halten), 3 Waffen-Fähigkeiten (1/2/3) mit Cooldown und Waffen-Stufen 1–10.',
      '🏆 Endgame: 2 Weltbosse mit Terminen/Phasen, Raid „Malachars Thron“ (3 Bosse, Wochensperre), PvP-Arena und Gilden-Krieg – ehrlich gegen NPC-Kämpfer, kein Fake-Multiplayer. Einstieg über Gildenhaus/Gasthaus.',
      '📱 Handy-Version: Joystick, Kamera-Wischen, Touch-Knöpfe für Kampf/Menüs, kompaktes HUD und manuelles Handy-Preset (Schärfe/Texturen bleiben voll, keine Auto-Qualität).',
    ],
  },
  {
    version: '1.8.0', datum: '30.12.2026',
    titel: 'Grafik-Paket: weg vom Kindergame-Look',
    punkte: [
      '🧍 Figuren komplett überarbeitet: erwachsene Proportionen, Gesicht, Haare, Kleidung mit Falten und Stoff-Farben statt Holzpuppen.',
      '📷 Mehr echte PBR-Modelle (CC0): Bank, Laterne, Holzeimer, Feuerstelle und Farn – auch im Editor platzierbar.',
      '🌿 Boden und Natur: Kachelung gebrochen, erdige Farben, Bäume/Büsche unregelmäßiger mit Blatt-Flecken statt grüner Klumpen.',
      '🌅 Licht, Schatten, Nebel und Farbgrading wie in erwachsenen MMOs; HUD kleiner, dunkel-edel und handytauglich ohne Überlappungen.',
    ],
  },
  {
    version: '1.7.2', datum: '30.12.2026',
    titel: 'Offenes Paket: Texturen, Lehm, Editor-Stand',
    punkte: [
      '🎨 Die entsättigten Texturen aus der Grafik-Überarbeitung sind jetzt wirklich live (als Textdateien im Repo, kein Extra-Upload nötig).',
      '🟫 Lehmgruben in der Welt: sichtbare Gruben am Fluss und bei den Dörfern, Lehm mit der Spitzhacke abbauen – auch im Editor unter „Natur“ setzbar.',
      '☁ Cloud-Entwurf des Editors ist vorbereitet; einmal Regeln in der Firebase-Console veröffentlichen und einmal im Editor online veröffentlichen, dann ist alles fest.',
    ],
  },
  {
    version: '1.7.1', datum: '29.12.2026',
    titel: 'Editor auf v1.7-Stand: PBR-Modelle platzierbar',
    punkte: [
      '📷 Die Foto-Modelle (Fass, Holzkiste, Tisch, Felsen) sind jetzt echte Map-Objekte: im Editor unter „PBR-Modelle“ platzieren, verschieben, löschen – auch im Dungeon.',
      '🗺 Editor-Karte zeigt Ereignis-Orte (orange) und Questgeber (gold). Gasthaus, Gildenhaus und neue Häuser stehen im Katalog unter „Gebäude“.',
      '☁ Alte Live-Map ohne PBR-Objekte: Die bisherigen Orte werden einmalig übernommen, nichts verschwindet. Einmal im Editor veröffentlichen, dann sind sie fest drin.',
    ],
  },
  {
    version: '1.7.0', datum: '28.12.2026',
    titel: 'Ruhe in der Stadt, Charakter-Bühne, PBR-Modelle',
    punkte: [
      '🔇 Nur noch Questgeber und die Hauptstory sprechen – alle anderen NPCs schweigen (Dialoge bleiben lesbar). Kein Gruß-Geplapper mehr.',
      '🧍 Charakter bearbeiten neu: freie Fläche, alles ausgeblendet, Charakter links groß, Menü rechts. Danach geht es exakt an den alten Ort zurück.',
      '📜 Dieser Changelog im Hauptmenü.',
      '🛢 Echte PBR-Modelle (CC0, Poly Haven): Fass, Holzkiste, Tisch und Felsen mit Foto-Texturen (Farbe, Normalen, Rauheit) an Markt, Hafen, Taverne und im Wald.',
    ],
  },
  {
    version: '1.6.1', datum: '28.12.2026',
    titel: '5 Charakter-Slots, Hofhund, Wasser, Sonne',
    punkte: [
      '👥 5 Charakter-Slots pro Konto im Hauptmenü: wählen, neu erstellen, löschen.',
      '🐶 Hofhund ist jetzt ein Hund, Tiere halten Abstand.',
      '🏊 Wasser-Sprung-Bug weg, Sonne glitcht nicht mehr durch Wände.',
    ],
  },
  {
    version: '1.6.0', datum: '28.12.2026',
    titel: 'Großes Paket: Welt lebt',
    punkte: [
      '🎪 8 dynamische Welt-Ereignisse, Gasthaus + Gildenhaus mit Buffs und Beispielgilden.',
      '🗡 Speer und Armbrust, Häuservielfalt, Nacht-Licht ohne Aufploppen.',
      '🧭 Modernes HUD, Hilfe mit F2, Berufe, kein Ladescreen – die Welt baut sich sichtbar auf.',
      '🎙 Sprachausgabe mit eigener Stimme je Charakter (F3), Story-Cutscenes mit Kamera.',
    ],
  },
  {
    version: '1.5.0', datum: '28.12.2026',
    titel: 'Story-Tiefe',
    punkte: [
      '📖 Hauptstory „Die Aschekrone“ mit Cutscene-Dialogen, 7 Entscheidungen mit Folgen und Lore-Codex (J).',
      '💬 NPCs erinnern sich an deine Entscheidungen, 36 Quests insgesamt.',
    ],
  },
  {
    version: '1.4.0', datum: '28.12.2026',
    titel: 'Fadenkreuz, Ego-Ansicht, Animationen',
    punkte: [
      '🏹 Richtiges Fadenkreuz, Bogen spannen mit Rechtsklick, echter Pfeil mit Schwerkraft.',
      '👁 Ego-Ansicht mit Taste V, Waffe in der Hand.',
      '🏊 Schwimmen, Teleport-, Kampf- und Loot-Animationen überall.',
    ],
  },
  {
    version: '1.3.0', datum: '28.12.2026',
    titel: 'Figuren, Anpassen, Motivation',
    punkte: [
      '🧍 Figuren besser modelliert, Charakter anpassen mit C, Waffe beim Schmied verbessern und verzaubern.',
      '🎁 Mehr und besserer Loot mit Lichtstrahl und Pity-Garantie.',
    ],
  },
  {
    version: '1.2.0', datum: '28.12.2026',
    titel: 'Grafik-Überarbeitung',
    punkte: [
      '🎨 Weg vom Kindergame-Look: erdige Farben, dunklere Nacht, tiefes Wasser, Anthrazit-Messing-UI.',
      '🌉 Brücke komplett neu und begehbar, zusätzliche Werkzeugleiste im Editor.',
    ],
  },
];
