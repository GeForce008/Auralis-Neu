// Auralis Neu v1.5.0 – Story-Tiefe: Szenen, Entscheidungen, Lore, Personen.
// Storytelling wie New World/WoW: Gebietsgeschichten, Charaktere mit
// Motivation und Beziehungen, Wendungen, Entscheidungen mit Folgen,
// NPCs erinnern sich, die Welt verändert sich sichtbar.
import type { DialogZeile, EntscheidungDef, LoreDef, QuestDef } from './quests';

const z = (sprecher: string, text: string, stimmung?: string): DialogZeile => ({ sprecher, text, stimmung });

interface Tiefe {
  szeneAnnahme?: DialogZeile[]; szeneAbgabe?: DialogZeile[];
  entscheidung?: EntscheidungDef; lore?: string; weltFolge?: string; wendung?: string;
}

export const STORY_TIEFE: Record<string, Tiefe> = {
  haupt_01_ratten_im_keller: {
    lore: 'lore_grauwacht_gruendung', weltFolge: 'Marlas Taverne öffnet wieder, Grauwacht spricht von dir.',
    wendung: 'Die Ratten kamen nicht aus dem Keller – sie flohen vor etwas darunter.',
    szeneAnnahme: [
      z('Bürgermeisterin Elna', 'Du bist neu hier. Gut. Neue Leute stellen noch die richtigen Fragen.', 'müde'),
      z('Wirtin Marla', 'Und sie hören noch zu, wenn eine Wirtin sagt: Meine Ratten haben glühende Augen!', 'aufgebracht'),
      z('Bürgermeisterin Elna', 'Marla übertreibt gern. Aber ihre Vorräte sind leer, und der Winter kommt. Drei Ratten, Keller unter der Taverne.'),
      z('Du', 'Und wenn Marla nicht übertreibt?'),
      z('Bürgermeisterin Elna', 'Dann kommst du lebend zurück und erzählst es mir. Das ist der Deal.'),
    ],
    szeneAbgabe: [
      z('Wirtin Marla', 'Tot? Alle? Endlich kann ich wieder schlafen, ohne dass es unter mir kratzt.'),
      z('Bürgermeisterin Elna', 'Warte … diese Augen glühen noch. Und der Staub in ihrem Fell ist warm.'),
      z('Du', 'Warm wie frische Asche.'),
      z('Bürgermeisterin Elna', 'Grauwacht wurde auf einem Siegel gebaut, Kind. Wenn etwas darunter aufwacht, will ich es wissen, bevor es die Stadt weiß.'),
    ],
    entscheidung: {
      id: 'keller_schicksal', zeitpunkt: 'abgabe',
      frage: 'Elna will den Keller versiegeln, Marla ihre Vorräte retten. Was tust du?',
      optionen: [
        { id: 'versiegeln', label: 'Keller versiegeln', folge: 'Elna vertraut dir, Marla ist sauer – die Taverne bleibt eine Weile leer.', ansehen: { 'Bürgermeisterin Elna': 2, 'Wirtin Marla': -1 } },
        { id: 'vorraete', label: 'Marlas Vorräte retten', folge: 'Marla schuldet dir was, Elna notiert sich deinen Eigensinn.', ansehen: { 'Wirtin Marla': 2, 'Bürgermeisterin Elna': -1 }, gold: 30 },
      ],
    },
  },
  haupt_02_zeichen_in_der_asche: {
    lore: 'lore_obsidianstaub', weltFolge: 'Vor Grauwachts Mauern brennen jetzt Wachfeuer.',
    wendung: 'Der Staub ist Obsidian aus dem Aschenreich – jemand trägt ihn absichtlich hierher.',
    szeneAnnahme: [
      z('Wirtin Marla', 'Fass den Staub nicht mit bloßen Händen an. Er hat sich durch mein bestes Tuch gefressen.'),
      z('Du', 'Ratten, Wölfe, derselbe Staub. Das ist kein Zufall, das ist eine Lieferkette.'),
      z('Wirtin Marla', 'Dann folg ihr. Aber komm zurück, ja? Du schuldest mir noch eine Suppe. Oder ich dir. Egal.'),
    ],
    szeneAbgabe: [
      z('Schmied Bram', 'Obsidianstaub. Aus dem Aschenreich. Ich habe das Zeug seit dreißig Jahren nicht gesehen – und damals hat es eine Schmiede abgefackelt.'),
      z('Wirtin Marla', 'Dreißig Jahre? Bram, du hast nie erzählt, dass du im Vulkan warst.'),
      z('Schmied Bram', 'Manche Geschichten schmiedet man zu, Marla. Fenja im Wald sieht dieselben Tiere. Geh zu ihr – und nimm mein Schwert. Es kennt den Weg besser als ich.'),
    ],
  },
  haupt_03_der_stumme_wald: {
    lore: 'lore_eichenwald', weltFolge: 'Die Vögel kehren in den Eichenwald zurück.',
    wendung: 'Die Wölfe jagen wie Soldaten – jemand gibt ihnen Befehle.',
    szeneAnnahme: [
      z('Jägerin Fenja', 'Hörst du das? Nichts. Ein Wald ohne Vögel ist ein Wald, der den Atem anhält.'),
      z('Du', 'Seit wann ist es so still?'),
      z('Jägerin Fenja', 'Seit die Wölfe aufgehört haben, Wölfe zu sein. Sie stellen Fallen. Wölfe stellen keine Fallen. Menschen schon.'),
    ],
    szeneAbgabe: [
      z('Jägerin Fenja', 'Vier weniger. Aber der Leitwolf trägt ein Brandzeichen. Kein Fellmuster – ein Siegel.'),
      z('Du', 'Wer brandmarkt einen Wolf?'),
      z('Jägerin Fenja', 'Jemand, der keine Angst vor ihm hat. Oder jemand, der ihn füttert.'),
    ],
  },
  haupt_04_der_leitwolf: {
    lore: 'lore_aschekrone_siegel', weltFolge: 'Das Jägerlager ist wieder sicher, Fenjas Leute patrouillieren.',
    wendung: 'Banditen füttern die Wölfe mit Asche – bezahlt aus der Salzbucht.',
    szeneAnnahme: [
      z('Jägerin Fenja', 'Ich habe die Banditen beobachtet. Sie füttern die Wölfe mit Aschebrocken und beten dabei. Beten!'),
      z('Du', 'Zu wem betet man mit Asche?'),
      z('Jägerin Fenja', 'Zur Aschekrone, wenn man verrückt ist. Oder bezahlt wird. Beides macht sie gefährlich.'),
    ],
    szeneAbgabe: [
      z('Jägerin Fenja', 'Der Leitwolf ist tot. Er hat nicht gejault. Er hat mich angesehen, als wüsste er etwas.'),
      z('Du', 'Die Banditen wurden aus der Salzbucht bezahlt. Kapitänin Runa weiß mehr.'),
      z('Jägerin Fenja', 'Runa schuldet mir noch einen Gefallen. Sag ihr, Fenja sammelt ein.'),
    ],
    entscheidung: {
      id: 'rudel_schicksal', zeitpunkt: 'abgabe',
      frage: 'Das restliche Rudel ist führerlos. Fenja will es ausrotten, du könntest es ziehen lassen.',
      optionen: [
        { id: 'ziehen_lassen', label: 'Rudel ziehen lassen', folge: 'Fenja ist erst wütend, dann dankbar – die Wölfe werden wieder Wölfe.', ansehen: { 'Jägerin Fenja': 2 }, xp: 80 },
        { id: 'ausrotten', label: 'Rudel ausrotten', folge: 'Der Wald ist sicher, aber still. Fenja zahlt gut und schaut dich anders an.', ansehen: { 'Jägerin Fenja': -1 }, gold: 120 },
      ],
    },
  },
  haupt_05_salz_und_luegen: {
    lore: 'lore_salzbucht', weltFolge: 'Runas Leute bewachen wieder den Oststrand.',
    wendung: 'Fremde kaufen Salz mit warmen schwarzen Münzen – der Kult zahlt.',
    szeneAnnahme: [
      z('Kapitänin Runa', 'Fenja schickt dich? Dann ist es ernst. Sie schickt sonst niemanden, sie schießt selbst.'),
      z('Du', 'Fremde kaufen Salz und zahlen mit Asche. Deine Räuber arbeiten für sie.'),
      z('Kapitänin Runa', 'Meine Räuber. Ich habe sie jahrelang gejagt, und jetzt muss ich sie vermissen, wenn sie weg sind. Oststrand. Vier.'),
    ],
    szeneAbgabe: [
      z('Kapitänin Runa', 'Sie liefern Salz in die Grotte unter der Bucht. Salz gegen Asche, sagt der Kult.'),
      z('Du', 'Was frisst Salz und gibt Asche zurück?'),
      z('Kapitänin Runa', 'Etwas Altes. Meine Großmutter nannte sie die Salzmutter – und sie hat nie gelogen, nur getrunken.'),
    ],
  },
  haupt_06_die_salzgrotte: {
    lore: 'lore_salzmutter', weltFolge: 'Die Salzgrotte ist still, die Salzarbeiter kehren zurück.',
    wendung: 'Das Siegel der Salzmutter war von innen gebrochen.',
    szeneAnnahme: [
      z('Kapitänin Runa', 'Die Grotte war ein Siegelort, bevor meine Großmutter geboren wurde. Jetzt trägt der Kult Salz hinein und Asche heraus.'),
      z('Du', 'Und wenn die Salzmutter aufwacht?'),
      z('Kapitänin Runa', 'Dann weck sie nicht. Stell sie ab. Ich halte dir oben den Rückweg frei.'),
    ],
    szeneAbgabe: [
      z('Kapitänin Runa', 'Tot? Und das Siegel an ihrem Hals – gebrochen. Von innen.'),
      z('Du', 'Der Kult sammelt Siegel, um die Aschekrone zu wecken. Ihre Spur führt nach Goldmarkt.'),
      z('Kapitänin Runa', 'Korbin fährt dich. Er schuldet mir Geld. Und Fenja einen Gefallen. Der Mann ist ein wandelndes Schuldbuch.'),
    ],
    entscheidung: {
      id: 'salzarbeiter', zeitpunkt: 'abgabe',
      frage: 'Die Salzarbeiter haben ihre Arbeit verloren. Runa will sie entschädigen – aus der Beute?',
      optionen: [
        { id: 'entschaedigen', label: 'Salzarbeiter entschädigen', folge: 'Die Bucht liebt dich, Runa respektiert dich. Weniger Gold, mehr Ehre.', ansehen: { 'Kapitänin Runa': 2, 'Fischhändler Ole': 1 }, xp: 100 },
        { id: 'beute_behalten', label: 'Beute behalten', folge: 'Mehr Gold für dich. In der Salzbucht nennt man dich jetzt anders.', ansehen: { 'Kapitänin Runa': -1 }, gold: 150 },
      ],
    },
  },
  haupt_07_der_weg_nach_goldmarkt: {
    lore: 'lore_goldmarkt', weltFolge: 'Goldmarkts Tore stehen dir offen, die Gilde kennt deinen Namen.',
    wendung: 'In Goldmarkt kauft der Kult alles, was glänzt oder brennt – über die Gilde selbst.',
    szeneAnnahme: [
      z('Fahrender Händler Korbin', 'Nach Goldmarkt? Steig auf. Runa sagt, ich schulde ihr Geld – glatte Lüge, aber ihre Faust war überzeugend.'),
      z('Du', 'Was weißt du über die Gilde?'),
      z('Fahrender Händler Korbin', 'Vera führt sie wie ein Schiff: Wer nicht rudert, schwimmt. Und neuerdings kauft jemand in ihrem Namen Asche. In ihrem Namen, Freund.'),
    ],
    szeneAbgabe: [
      z('Gildemeisterin Vera', 'Du bist also Runas und Fenjas Held. Zwei Frauen, die nie loben, loben dich. Das macht dich entweder gut – oder gefährlich.'),
      z('Du', 'Der Kult kauft in deinem Namen.'),
      z('Gildemeisterin Vera', 'Dann hat jemand meine Bücher gefälscht. Das verzeihe ich nicht. Die Lagerhäuser zuerst.'),
    ],
  },
  haupt_08_die_gilde_blutet: {
    lore: 'lore_lene', weltFolge: 'Die Lagerhäuser von Goldmarkt gehören wieder der Gilde.',
    wendung: 'Lene war Veras beste Diebin – und sie kennt den Kult von innen.',
    szeneAnnahme: [
      z('Gildemeisterin Vera', 'Lene war meine beste Diebin. Ich habe sie von der Straße geholt, ihr Lesen beigebracht, ihr vertraut.'),
      z('Du', 'Und jetzt führt sie Kultisten in deine Lagerhäuser.'),
      z('Gildemeisterin Vera', 'Bring sie mir. Tot oder gefesselt – aber wenn sie noch spricht, will ich hören, warum.'),
    ],
    szeneAbgabe: [
      z('Gildemeisterin Vera', 'In Lenes Papieren: Das zweite Siegel liegt in der Eichengruft, bewacht von Morvain.'),
      z('Du', 'Sie hat alles aufgeschrieben. Wie eine Versicherung.'),
      z('Gildemeisterin Vera', 'Lene versichert sich immer. Das habe ich ihr beigebracht. Verdammt.'),
    ],
    entscheidung: {
      id: 'lene_schicksal', zeitpunkt: 'abgabe',
      frage: 'Lene lebt noch und bietet Informationen über den Kult. Vera will ein Exempel.',
      optionen: [
        { id: 'verschonen', label: 'Lene verschonen (Informantin)', folge: 'Lene wird deine Informantin in Goldmarkt, Vera ist kalt – vorerst.', ansehen: { 'Gildemeisterin Vera': -1, 'Fahrender Händler Korbin': 1 }, xp: 120 },
        { id: 'ausliefern', label: 'Lene der Gilde ausliefern', folge: 'Vera zahlt und vertraut dir. Lenes Wissen geht mit ihr.', ansehen: { 'Gildemeisterin Vera': 2 }, gold: 200 },
      ],
    },
  },
  haupt_09_die_eichengruft: {
    lore: 'lore_morvain', weltFolge: 'Die Eichengruft ist versiegelt, Hagen pflanzt eine neue Eiche.',
    wendung: 'Morvain war kein Monster – er war ein Wächter, der zu lange gewacht hat.',
    szeneAnnahme: [
      z('Förster Hagen', 'Die Gruft ist älter als der Wald. Morvain wacht dort – oder das Siegel wacht über ihn. Die Sagen sind sich uneinig.'),
      z('Du', 'Der Kult war schon da.'),
      z('Förster Hagen', 'Dann geh runter, bevor sie es noch einmal versuchen. Und wenn Morvain spricht: Hör zu. Er tut es selten.'),
    ],
    szeneAbgabe: [
      z('Förster Hagen', 'Morvain ist gefallen. Hat er etwas gesagt?'),
      z('Du', '„Zwei Siegel offen. Das dritte brennt.“ Dann war er still.'),
      z('Förster Hagen', 'Achthundert Jahre Wache, und das sind seine letzten Worte. Vera muss das hören.'),
    ],
    entscheidung: {
      id: 'gruft_schicksal', zeitpunkt: 'abgabe',
      frage: 'In der Gruft liegen Schätze der alten Könige. Hagen will sie ruhen lassen.',
      optionen: [
        { id: 'ruhen_lassen', label: 'Schätze ruhen lassen', folge: 'Hagen pflanzt eine Eiche für dich. Der Wald erinnert sich.', ansehen: { 'Förster Hagen': 2, 'Jägerin Fenja': 1 }, xp: 100 },
        { id: 'schaetze_bergen', label: 'Schätze bergen', folge: 'Gold für den Krieg gegen den Kult. Hagen sagt nichts. Das ist schlimmer.', ansehen: { 'Förster Hagen': -2 }, gold: 250 },
      ],
    },
  },
  haupt_10_zwei_siegel: {
    lore: 'lore_malachar', weltFolge: 'Die Ruinen sind ruhig, die Toten schlafen wieder.',
    wendung: 'Das dritte Siegel hält Malachar selbst gefangen – im Vulkan.',
    szeneAnnahme: [
      z('Gildemeisterin Vera', 'Zwei Siegel gebrochen, und der Kult weckt Tote, um die Reste zu holen. Sie sammeln, was sie zerstört haben. Warum?'),
      z('Du', 'Weil die Reste noch Macht haben. Oder weil jemand sie als Beweis will.'),
      z('Gildemeisterin Vera', 'Fünf Skelette, zwei Siegelreste. Dann sage ich dir, wie du in den Vulkan kommst, ohne zu verbrennen. Fast ohne.'),
    ],
    szeneAbgabe: [
      z('Gildemeisterin Vera', 'Da ist es: Malachar, der Aschenfürst, gefangen im dritten Siegel. Bricht es, trägt er die Krone.'),
      z('Du', 'Wer war Malachar, bevor er ein Fürst der Asche wurde?'),
      z('Gildemeisterin Vera', 'Ein König, der sein Volk vor dem Feuer retten wollte – und das Feuer in sich aufnahm. Talia bringt dich hin. Sie ist teuer und unhöflich. Also richtig.'),
    ],
  },
  haupt_11_ins_aschenreich: {
    lore: 'lore_aschenreich', weltFolge: 'Aschenwacht nimmt dich auf, Talias Route ist wieder offen.',
    wendung: 'Aschenwacht lebt seit Generationen im Schatten des Vulkans – und betet nicht zu Malachar, sondern gegen ihn.',
    szeneAnnahme: [
      z('Bergführerin Talia', 'Du willst ins Aschenreich. Freiwillig. Der Boden ist heiß, die Luft ist heiß, die Einheimischen sind heiß – im Sinne von wütend.'),
      z('Du', 'Warum hilfst du mir?'),
      z('Bergführerin Talia', 'Weil Aschenwacht meine Heimat ist. Und weil Vera zahlt. In der Reihenfolge, wenn mich jemand fragt.'),
    ],
    szeneAbgabe: [
      z('Glutschmiedin Yara', 'Talia bringt sonst nur Leichen oder Lügner. Du bist keins von beidem. Interessant.'),
      z('Bergführerin Talia', 'Er ist der Held von Grauwacht, Wald, Bucht und Goldmarkt. Die Liste wird lang.'),
      z('Glutschmiedin Yara', 'Dann machen wir sie hier nicht kürzer. Runenpanzer, für dich. Er hält Hitze ab und sieht aus wie ein Gewitter.'),
    ],
  },
  haupt_12_glut_und_obsidian: {
    lore: 'lore_obsidianklinge', weltFolge: 'Yaras Schmiede brennt wieder hell über Aschenwacht.',
    wendung: 'Nur Obsidian kann Malachar verletzen – er ist selbst aus Asche und Stein.',
    szeneAnnahme: [
      z('Glutschmiedin Yara', 'Normales Eisen schmilzt an Malachar wie Butter an der Sonne. Obsidian nicht.'),
      z('Du', 'Fünf Brocken, drei Glutbestien. Und dann?'),
      z('Glutschmiedin Yara', 'Dann schmiede ich dir eine Klinge, die sogar einen Fürsten ärgert. Meine Mutter hat das Rezept ins Feuer gesprochen. Ich habe zugehört.'),
    ],
    szeneAbgabe: [
      z('Glutschmiedin Yara', 'Fertig. Das Schwert singt, wenn es schneidet. Hörst du?'),
      z('Du', 'Es klingt wie Wind über Glas.'),
      z('Glutschmiedin Yara', 'Nyra am Schrein kennt den Weg in den Kern. Sie ist die Einzige, die Malachar gesehen hat und noch darüber redet.'),
    ],
  },
  haupt_13_die_aschenpriesterin: {
    lore: 'lore_nyra', weltFolge: 'Aschenwacht ist frei, der Schrein leuchtet wieder.',
    wendung: 'Nyra war Malachars Priesterin – sie hat ihn verraten, um die Welt zu retten.',
    szeneAnnahme: [
      z('Aschenpriesterin Nyra', 'Der Kult betet vor Aschenwacht. Sie beten nicht leise. Sechs Kultisten und ihr Lavaelementar.'),
      z('Du', 'Du kennst ihre Gebete.'),
      z('Aschenpriesterin Nyra', 'Ich habe sie geschrieben. Vor langer Zeit, für einen König, der noch keiner war. Unterbrich sie. Endgültig.'),
    ],
    szeneAbgabe: [
      z('Aschenpriesterin Nyra', 'Stille. Endlich. Der Weg in den Aschenkern ist offen, und Malachar weiß, dass du kommst.'),
      z('Du', 'Was wird er tun, wenn er mich sieht?'),
      z('Aschenpriesterin Nyra', 'Er wird dich fragen, ob du die Krone willst. Alle Helden vor dir haben gezögert. Zögere nicht.'),
    ],
  },
  haupt_14_der_aschenkern: {
    lore: 'lore_aschekrone_ende', weltFolge: 'Die Asche fällt kalt. In ganz Auralis läuten die Glocken.',
    wendung: 'Malachar wollte die Krone nicht aus Gier – er wollte, dass endlich jemand sie ihm abnimmt.',
    szeneAnnahme: [
      z('Aschenpriesterin Nyra', 'Malachar probiert die Krone an wie ein Kind einen zu großen Hut. Nur dass der Hut die Welt verbrennt.'),
      z('Du', 'Und wenn er mich fragt, ob ich sie will?'),
      z('Aschenpriesterin Nyra', 'Dann antworte ehrlich. Die Krone hört Lügen. Sie frisst sie.'),
    ],
    szeneAbgabe: [
      z('Aschenpriesterin Nyra', 'Du lebst. Und die Krone ist kalt. Zum ersten Mal seit Jahrhunderten ist sie kalt.'),
      z('Du', 'Er hat sie losgelassen. Am Ende hat er sie einfach losgelassen.'),
      z('Aschenpriesterin Nyra', 'Dann war noch ein König in ihm. Auralis ist frei, Held. Geh und erzähl es allen – Marla gibt bestimmt einen aus.'),
    ],
    entscheidung: {
      id: 'krone_schicksal', zeitpunkt: 'abgabe',
      frage: 'Die Aschekrone ist kalt und wartet. Was geschieht mit ihr?',
      optionen: [
        { id: 'zerstoeren', label: 'Krone zerstören', folge: 'Nyra weint und lacht zugleich. Die Krone wird zu kaltem Stein – für immer.', ansehen: { 'Aschenpriesterin Nyra': 3, 'Bürgermeisterin Elna': 1 }, xp: 300 },
        { id: 'nyra_anvertrauen', label: 'Nyra anvertrauen', folge: 'Nyra versiegelt die Krone im Schrein. Aschenwacht wird ihr Wächter.', ansehen: { 'Aschenpriesterin Nyra': 2, 'Glutschmiedin Yara': 1 }, gold: 300 },
        { id: 'behalten', label: 'Krone behalten', folge: 'Die Krone ist kalt in deiner Hand. Noch. Alle schauen dich an – und warten.', ansehen: { 'Aschenpriesterin Nyra': -2, 'Gildemeisterin Vera': 1 }, gold: 500 },
      ],
    },
  },
  // Nebenquests mit kleiner Geschichte / Wendung
  neben_finn_versteck: {
    wendung: 'Finn versteckte sich, weil Lotta ihn beim Klauen von Marlas Kuchen erwischt hatte.',
    lore: 'lore_brief_marla',
  },
  neben_tammo_lieferung: {
    wendung: 'Im Paket war kein Käse, sondern Tammos Schuldbuch – Marla sollte es verstecken.',
  },
  neben_korbin_strasse: {
    lore: 'lore_korbin_route',
    entscheidung: {
      id: 'korbin_schuld', zeitpunkt: 'abgabe',
      frage: 'Korbin bietet dir an, seine Schulden bei Runa zu übernehmen – gegen einen Anteil an seiner Route.',
      optionen: [
        { id: 'ablehnen', label: 'Ablehnen, Freundschaft zählt', folge: 'Korbin verkauft dir Heiltränke ab jetzt für 8 statt 12 Gold.', ansehen: { 'Fahrender Händler Korbin': 2 } },
        { id: 'anteil', label: 'Anteil an der Route nehmen', folge: 'Gold jetzt, aber Korbin schaut dich an wie einen Gläubiger.', ansehen: { 'Fahrender Händler Korbin': -1 }, gold: 180 },
      ],
    },
  },
  neben_mira_heilkraeuter: { lore: 'lore_mira_rezept' },
  neben_nyra_ascheblumen: { lore: 'lore_ascheblumen' },
};

export const ALLE_LORE: LoreDef[] = [
  { id: 'lore_grauwacht_gruendung', titel: '📖 Die Gründung von Grauwacht', art: 'buch', text: 'Grauwacht wurde nicht auf einem Hügel gebaut, sondern auf einem Siegel. Die ersten Siedler wussten es und bauten trotzdem – weil der Boden warm war und nie fror. Elna stammt von den Siegelwächtern ab, auch wenn sie es nie zugibt.' },
  { id: 'lore_obsidianstaub', titel: '📖 Obsidianstaub', art: 'buch', text: 'Obsidianstaub entsteht, wo Lava zu schnell abkühlt. Er bleibt warm, frisst sich durch Leder und macht Tiere wahnsinnig vor Hunger. Bram sah ihn vor dreißig Jahren in einer Schmiede, die danach brannte.' },
  { id: 'lore_eichenwald', titel: '🌲 Gebietsgeschichte: Eichenwald', art: 'gebiet', region: 'wald', text: 'Der Eichenwald ist älter als Grauwacht. Fenjas Familie jagt hier seit sechs Generationen. Der Steinkreis in der Mitte war ein Gerichtsort, bevor es Könige gab.' },
  { id: 'lore_aschekrone_siegel', titel: '📖 Die drei Siegel', art: 'buch', text: 'Drei Siegel hielten die Aschekrone: Salzmutter in der Grotte, Morvain in der Gruft, Malachar im Vulkan. Wer alle drei bricht, weckt die Krone – oder befreit ihren Träger.' },
  { id: 'lore_salzbucht', titel: '⚓ Gebietsgeschichte: Salzbucht', art: 'gebiet', region: 'hafen', text: 'Die Salzbucht lebte vom Salz, lange bevor es Goldmarkt gab. Runas Großmutter war die erste Kapitänin, die den Salzhandel gegen die Gilde verteidigte.' },
  { id: 'lore_salzmutter', titel: '📖 Die Salzmutter', art: 'buch', text: 'Die Salzmutter war keine Göttin und kein Monster, sondern eine Wächterin aus Salz und Schmerz. Sie fraß Salz, damit die Asche darunter schlafen konnte.' },
  { id: 'lore_goldmarkt', titel: '🪙 Gebietsgeschichte: Goldmarkt', art: 'gebiet', region: 'handelsstadt', text: 'Goldmarkt wurde von Händlern gegründet, die keinen König wollten. Vera ist die erste Gildemeisterin, die selbst Diebin war – und die erste, die es zugibt.' },
  { id: 'lore_lene', titel: '✉️ Lenes Notizbuch', art: 'brief', text: '„Vera hat mir Lesen beigebracht. Der Kult hat mir Angst beigebracht. Ich weiß nicht mehr, welche Lektion stärker ist. Wenn ich falle, soll wenigstens die Wahrheit stehen bleiben.“' },
  { id: 'lore_morvain', titel: '📖 Morvain, der Wächter', art: 'buch', text: 'Morvain war ein Ritter, der freiwillig in die Gruft ging, um das Siegel zu bewachen. Achthundert Jahre später war er nur noch die Wache selbst.' },
  { id: 'lore_malachar', titel: '📖 König Malachar', art: 'buch', text: 'Malachar nahm das Feuer des Vulkans in sich auf, um sein Volk zu retten. Die Krone war sein Gefängnis, nicht sein Thron. Nyra war seine Priesterin – und seine Verräterin.' },
  { id: 'lore_aschenreich', titel: '🌋 Gebietsgeschichte: Aschenreich', art: 'gebiet', region: 'vulkan', text: 'Aschenwacht lebt im Schatten des Vulkans, weil die Asche fruchtbar ist und die Glut wärmt. Die Leute hier beten nicht zu Malachar. Sie beten, dass er schläft.' },
  { id: 'lore_obsidianklinge', titel: '📖 Die Obsidianklinge', art: 'buch', text: 'Yaras Mutter sprach das Rezept ins Feuer. Obsidian singt, wenn er schneidet – und nur er kann verletzen, was selbst aus Asche und Stein besteht.' },
  { id: 'lore_nyra', titel: '✉️ Nyras Brief', art: 'brief', text: '„Ich habe Malachar verraten, um die Welt zu retten. Jeden Tag frage ich mich, ob er mich dafür hasst – oder ob er mir dankt. Bald werde ich es wissen.“' },
  { id: 'lore_aschekrone_ende', titel: '👑 Die kalte Krone', art: 'buch', text: 'Am Ende ließ Malachar die Krone los. Nicht besiegt – erlöst. Was mit ihr geschieht, entscheidet, ob Auralis frei bleibt.' },
  { id: 'lore_brief_marla', titel: '✉️ Marlas Kuchenrezept', art: 'brief', text: '„Für Finn: Wenn du Kuchen willst, frag. Klauen macht Bauchweh und Ärger. In der Reihenfolge. – Marla“' },
  { id: 'lore_korbin_route', titel: '📖 Korbins Route', art: 'buch', text: 'Korbin fährt Salzbucht, Grauwacht, Eichenwald und Goldmarkt ab. Er schuldet Runa Geld, Fenja einen Gefallen und Vera eine Erklärung. Trotzdem kommt er immer an.' },
  { id: 'lore_mira_rezept', titel: '📖 Miras Heiltrank', art: 'buch', text: 'Miras Tränke schmecken nach Minze und Verantwortung. Das Geheimnis: Heilkräuter, Honig – und nie die Leiter erwähnen.' },
  { id: 'lore_ascheblumen', titel: '🌸 Ascheblumen', art: 'buch', text: 'Ascheblumen wachsen, wo die Asche am tiefsten liegt. Aschenwacht stellt sie auf den Schrein, um sich zu erinnern: Auch hier blüht etwas freiwillig.' },
  { id: 'lore_grauwacht_gebiet', titel: '🏰 Gebietsgeschichte: Grauwacht', art: 'gebiet', region: 'grauwacht', text: 'Grauwacht: Marktplatz, Kirche, Taverne, Mauern. Eine Stadt, die auf einem Siegel steht und so tut, als wäre das normal. Elna regiert, Marla füttert, Bram schmiedet – das ist die Verfassung.' },
  { id: 'lore_seebrueck', titel: '🎣 Gebietsgeschichte: Seebrück', art: 'gebiet', region: 'fischerdorf', text: 'Seebrück lebt vom Fisch und von Alvas Stolz. Joris flickt Netze und schlechte Laune, in der Reihenfolge.' },
  { id: 'lore_steinfall', titel: '⛏️ Gebietsgeschichte: Steinfall', art: 'gebiet', region: 'bergdorf', text: 'Steinfall gräbt Erz und Geschichten aus dem Berg. Kolja flucht, Hilda entscheidet, der Berg gibt – und nimmt Ruhe.' },
  { id: 'lore_fichtenhain', titel: '🪓 Gebietsgeschichte: Fichtenhain', art: 'gebiet', region: 'holzfaellerdorf', text: 'Fichtenhain sägt, baut und friert zusammen. Bertram fällt Bäume, Ida sägt sie, und beide streiten, wer wichtiger ist. Seit zwanzig Jahren. Verheiratet.' },
];

export interface CharakterProfil {
  name: string; motivation: string; beziehung: string;
}
export const CHARAKTERE: CharakterProfil[] = [
  { name: 'Bürgermeisterin Elna', motivation: 'Grauwacht schützen, ohne Panik zu säen. Stammt von Siegelwächtern ab.', beziehung: 'Vertraut Marla, streitet mit ihr wie mit einer Schwester.' },
  { name: 'Wirtin Marla', motivation: 'Ihre Taverne und ihre Gäste satt und sicher halten.', beziehung: 'Kennt jeden in Grauwacht. Bram war mal mehr als ein Gast.' },
  { name: 'Schmied Bram', motivation: 'Nie wieder eine Schmiede brennen sehen. War vor 30 Jahren im Aschenreich.', beziehung: 'Schweigt über seine Vergangenheit, außer zu Marla.' },
  { name: 'Jägerin Fenja', motivation: 'Den Wald im Gleichgewicht halten. Hasst, wenn Menschen Tiere zu Waffen machen.', beziehung: 'Runa schuldet ihr einen Gefallen. Hagen ist wie ein Vater.' },
  { name: 'Kapitänin Runa', motivation: 'Die Salzbucht ehrlich halten, so ehrlich wie ein Hafen wird.', beziehung: 'Korbin schuldet ihr Geld. Fenja sammelt Gefallen bei ihr ein.' },
  { name: 'Fahrender Händler Korbin', motivation: 'Fahren, verkaufen, Schulden jonglieren – und nie ankommen müssen.', beziehung: 'Schuldet Runa Geld, Fenja einen Gefallen, Vera eine Erklärung.' },
  { name: 'Gildemeisterin Vera', motivation: 'Die Gilde führen, ohne König zu werden. Bücher sind heilig.', beziehung: 'Hat Lene von der Straße geholt. Das tut am meisten weh.' },
  { name: 'Bergführerin Talia', motivation: 'Aschenwacht schützen und ihre Route behalten.', beziehung: 'Yara ist ihre Schwester im Herzen, wenn auch nicht im Blut.' },
  { name: 'Glutschmiedin Yara', motivation: 'Die beste Klinge schmieden, die Aschenwacht je gesehen hat.', beziehung: 'Ihre Mutter sprach Rezepte ins Feuer. Nyra hört sie noch.' },
  { name: 'Aschenpriesterin Nyra', motivation: 'Malachar erlösen, ohne die Welt zu verbrennen. Schuld und Liebe zugleich.', beziehung: 'War Malachars Priesterin. Hat ihn verraten, um alle zu retten.' },
  { name: 'Förster Hagen', motivation: 'Der Wald soll schlafen dürfen. Er auch.', beziehung: 'Fenja ist wie eine Tochter. Morvain kannte er aus Sagen.' },
  { name: 'Händler Tammo', motivation: 'Fast ehrliche Preise und ein ruhiges Leben.', beziehung: 'Marla versteckt sein Schuldbuch. Finn klaut seinen Käse.' },
];

/** NPCs erinnern sich: Zeile je nach Fortschritt/Entscheidung/Ansehen. */
export function npcErinnerung(
  name: string,
  fertig: (id: string) => boolean,
  entscheidung: (id: string) => string | undefined,
  ansehen: (name: string) => number,
): string | null {
  const a = ansehen(name);
  if (name.includes('Marla') && entscheidung('keller_schicksal') === 'versiegeln') {
    return 'Marla poliert ein Glas und schaut dich an: „Der Keller ist versiegelt, meine Vorräte sind weg. Aber du lebst. Das zählt hier mehr, als ich zugeben will.“';
  }
  if (name.includes('Marla') && entscheidung('keller_schicksal') === 'vorraete') {
    return 'Marla grinst: „Da ist ja mein Vorrats-Retter. Suppe geht aufs Haus. Einmal. Übertreib es nicht.“';
  }
  if (name.includes('Fenja') && entscheidung('rudel_schicksal') === 'ziehen_lassen') {
    return 'Fenja nickt dir zu: „Die Wölfe sind wieder Wölfe. Einer hat mich gestern angesehen – und ist weitergegangen. Das war dein Werk.“';
  }
  if (name.includes('Fenja') && entscheidung('rudel_schicksal') === 'ausrotten') {
    return 'Fenja schärft ihr Messer: „Der Wald ist sicher. Und still. Zu still, wenn du mich fragst. Aber du fragst ja nicht.“';
  }
  if (name.includes('Runa') && entscheidung('salzarbeiter') === 'entschaedigen') {
    return 'Runa salutiert halb: „Die Salzarbeiter reden noch von dir. In der Bucht ist das mehr wert als Gold.“';
  }
  if (name.includes('Vera') && entscheidung('lene_schicksal') === 'verschonen') {
    return 'Vera mustert dich kalt: „Lene lebt, weil du es wolltest. Wenn sie uns verrät, steht dein Name in meinem Buch. In Rot.“';
  }
  if (name.includes('Vera') && entscheidung('lene_schicksal') === 'ausliefern') {
    return 'Vera nickt: „Du hast getan, was nötig war. Die Gilde vergisst das nicht. Ich auch nicht.“';
  }
  if (name.includes('Hagen') && entscheidung('gruft_schicksal') === 'ruhen_lassen') {
    return 'Hagen zeigt auf eine junge Eiche: „Die wächst für dich. Der Wald erinnert sich, wer ihn in Ruhe lässt.“';
  }
  if (name.includes('Korbin') && entscheidung('korbin_schuld') === 'ablehnen') {
    return 'Korbin lacht: „Mein Lieblingskunde! Heiltrank für 8 Gold, wie versprochen. Sag es niemandem, mein Ruf!“';
  }
  if (name.includes('Nyra') && entscheidung('krone_schicksal') === 'zerstoeren') {
    return 'Nyra lächelt zum ersten Mal richtig: „Die Krone ist Stein. Malachar ist frei. Ich auch. Danke.“';
  }
  if (name.includes('Nyra') && entscheidung('krone_schicksal') === 'behalten') {
    return 'Nyra schaut auf deine Hand: „Sie ist noch kalt. Beten wir, dass sie es bleibt. Ich bete. Du solltest es auch.“';
  }
  if (fertig('haupt_14_der_aschenkern')) return `${name} verneigt sich: „Der Held der kalten Krone. Auralis erzählt deine Geschichte schon weiter.“`;
  if (fertig('haupt_08_die_gilde_blutet') && name.includes('Vera')) return 'Vera: „Die Lagerhäuser laufen wieder. Gold fließt, Asche nicht.“';
  if (fertig('haupt_04_der_leitwolf') && name.includes('Fenja')) return 'Fenja: „Die Vögel sind zurück. Einer hat mir auf den Hut gemacht. Ich habe mich selten so gefreut.“';
  if (a >= 2) return `${name} lächelt dich an wie einen alten Freund.`;
  if (a <= -2) return `${name} verschränkt die Arme. „Wir haben noch eine Rechnung offen, du und ich.“`;
  return null;
}

export function storyTiefeAnwenden(quests: QuestDef[]): QuestDef[] {
  for (const q of quests) {
    const t = STORY_TIEFE[q.id];
    if (t) Object.assign(q, t);
  }
  return quests;
}
