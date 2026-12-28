// Story-Tiefe v1.5.0: Szenen, Entscheidungen, Lore/Codex, NPC-Gedächtnis.
import { readFileSync } from 'node:fs';
import ts from '../node_modules/typescript/lib/typescript.js';
let fails = 0;
const check = (n, ok, extra = '') => { console.log((ok ? 'OK  ' : 'FAIL') + ' ' + n + (extra ? ' – ' + extra : '')); if (!ok) fails++; };
const transpile = (path) => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
// quests + story-tiefe + story in ein Modul fügen (Imports sind nur Typen/Re-Exports)
let code = transpile('../src/game/quests.ts')
  + transpile('../src/game/story-tiefe.ts').replace(/^import[^;]+;$/gm, '')
  + transpile('../src/game/story.ts')
    .replace(/^import[^;]+;$/gm, '')
    .replace(/^export \{[^}]+\} from[^;]+;$/gm, '');
const m = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const { QuestSystem, pruefeQuestDefs, ALLE_QUESTS, ALLE_LORE, CHARAKTERE, npcErinnerung, HAUPTQUESTS } = m;

check('Quest-Defs valide', pruefeQuestDefs(ALLE_QUESTS).length === 0, pruefeQuestDefs(ALLE_QUESTS).join('; '));
check('36 Quests (14 Haupt + 16 Neben + 6 Ketten)', ALLE_QUESTS.length === 36, String(ALLE_QUESTS.length));
check('Alle Hauptquests haben Annahme+Abgabe-Szene', HAUPTQUESTS.every((q) => q.szeneAnnahme?.length >= 2 && q.szeneAbgabe?.length >= 2));
check('Szenen mehrsprecher', HAUPTQUESTS.every((q) => new Set(q.szeneAnnahme.map((z) => z.sprecher)).size >= 2));
const entscheidungen = ALLE_QUESTS.filter((q) => q.entscheidung);
check('>=7 Entscheidungen mit Folgen', entscheidungen.length >= 7
  && entscheidungen.every((q) => q.entscheidung.optionen.every((o) => o.folge)), String(entscheidungen.length));
check('>=18 Lore-Einträge', ALLE_LORE.length >= 18, String(ALLE_LORE.length));
check('12 Charakter-Profile', CHARAKTERE.length === 12);
check('Gebietsgeschichten für 7 Regionen', ALLE_LORE.filter((l) => l.art === 'gebiet').length >= 7);
check('Ketten-Quests mit Wendung', ALLE_QUESTS.filter((q) => q.id.startsWith('kette_')).every((q) => q.wendung));

// Ablauf: Szene + Entscheidung + Lore + Erinnerung + Speicherstand
const qs = new QuestSystem(ALLE_QUESTS, ALLE_LORE);
qs.setLevel(20);
let r = qs.onSprechen('Bürgermeisterin Elna');
check('Annahme liefert Szene', !!r.szene && r.phase === 'annahme');
qs.onKill('Kellerratte'); qs.onKill('Kellerratte'); qs.onKill('Kellerratte');
r = qs.onSprechen('Bürgermeisterin Elna');
check('Abgabe liefert Szene + Entscheidung', !!r.szene && r.phase === 'abgabe' && r.entscheidung?.id === 'keller_schicksal');
check('Lore nach Abschluss im Codex', qs.codex().some((c) => c.id === 'lore_grauwacht_gruendung'));
const ev = qs.entscheidungTreffen('haupt_01_ratten_im_keller', 'vorraete');
check('Entscheidung mit Folge + Gold', ev.length === 1 && ev[0].belohnung.gold === 30);
check('Ansehen Marla gestiegen', qs.ansehenVon('Wirtin Marla') === 2);
check('Entscheidung nur einmal', qs.entscheidungTreffen('haupt_01_ratten_im_keller', 'versiegeln').length === 0);
const erinnerung = npcErinnerung('Wirtin Marla',
  (id) => qs.istAbgeschlossen(id), (id) => qs.entscheidungVon(id), (n) => qs.ansehenVon(n));
check('NPC erinnert sich an Entscheidung', !!erinnerung && erinnerung.includes('Vorrats-Retter'));
const ortEv = qs.onOrt('wald');
check('Gebietsgeschichte beim Betreten', ortEv.some((e) => e.text.includes('Gebietsgeschichte')));
check('Gebietsgeschichte nur einmal', qs.onOrt('wald').every((e) => !e.text.includes('Gebietsgeschichte')));
const stand = qs.serialize();
const qs2 = new QuestSystem(ALLE_QUESTS, ALLE_LORE);
qs2.laden(JSON.parse(JSON.stringify(stand)));
check('Speicherstand: Entscheidung/Lore/Ansehen bleiben',
  qs2.entscheidungVon('keller_schicksal') === 'vorraete'
  && qs2.loreFreigeschaltet('lore_grauwacht_gruendung')
  && qs2.ansehenVon('Wirtin Marla') === 2);
check('Questlog zeigt Entscheidung + Wendung',
  qs.questlog().some((q) => q.entscheidungText && q.wendung));
check('Entscheidungsliste für Codex', qs.entscheidungenListe().length === 1);
// Alter Stand ohne neue Felder lädt weiter
const qs3 = new QuestSystem(ALLE_QUESTS, ALLE_LORE);
check('Alter Stand kompatibel', qs3.laden({ version: 2, aktiv: {}, abgeschlossen: ['haupt_01_ratten_im_keller'] }).length === 0
  && qs3.istAbgeschlossen('haupt_01_ratten_im_keller'));

console.log(fails ? `${fails} FEHLER` : 'Alle Story-Tests bestanden.');
process.exitCode = fails ? 1 : 0;
