# Firebase – Auralis Neu

Cloud-Speicher für die veröffentlichte Welt (Maps) und die Charakter-Slots
jedes Spielers. Wie im alten Auralis, aber sauber: Passwörter macht nur
Firebase Auth, veröffentlicht wird aus dem Editor, das Spiel lädt beim
Start den neueren Stand und übernimmt ihn ohne Charakterverlust.

## Stand

- Firebase-Projekt **„Auralis Neu“** (`auralis-neu`), Spark-Plan (kostenlos).
- Firestore im Produktionsmodus, Region **europe-west3 (Frankfurt)**.
- Web-Config steht in [`src/net/firebase-config.ts`](src/net/firebase-config.ts)
  (öffentliche Web-Konfiguration, kein Geheimnis – Schutz kommt aus den
  Firestore-Regeln und der Anmeldung).
- Code: [`src/net/firebase.ts`](src/net/firebase.ts) (Auth + Firestore),
  [`src/net/welt-paket.ts`](src/net/welt-paket.ts) (reine Logik, per Mock
  getestet), Login-Box [`src/ui/login.ts`](src/ui/login.ts).

**Noch zu tun in der Firebase-Console** (einmalig, siehe unten):
1. Auth: E-Mail/Passwort aktivieren.
2. Firestore-Regeln aus [`firestore.rules`](firestore.rules) einsetzen.
3. Ronnys UID in den Regeln freigeben (nach der ersten Registrierung).

Bis dahin läuft alles lokal weiter: Spiel und Editor starten normal, die
Maps kommen aus dem Repo, im Debug-Log (Taste L) steht der Hinweis.
Fehlt die Auth-Aktivierung, zeigt die Login-Box eine klare Meldung statt
eines kryptischen Fehlers.

## Console-Schritte (einmalig)

### 1. E-Mail/Passwort aktivieren

[Firebase-Console](https://console.firebase.google.com/) → Projekt
**Auralis Neu** → **Authentication** → **Anmeldemethode** (Sign-in method)
→ **E-Mail/Passwort** → aktivieren → speichern. Nur der erste Schalter
(„E-Mail/Passwort“), **nicht** „E-Mail-Link“.

### 2. Firestore-Regeln einsetzen

Console → **Firestore Database** → Tab **Regeln** (Rules) → den kompletten
Inhalt von [`firestore.rules`](firestore.rules) aus diesem Repo
hineinkopieren → **Veröffentlichen** (Publish).

Die Regeln sagen:

- **Welt lesen:** jeder, auch ohne Anmeldung (das Spiel muss die Map laden).
- **Welt schreiben/veröffentlichen:** nur freigegebene Konten (Allowlist).
- **Spielerdaten:** nur der Spieler selbst.
- **Editor-Entwürfe (v1.1.5):** nur das eigene Konto (`editor-drafts/<uid>`).
- **Alles andere:** verboten.

**Update v1.1.5:** Für den Cloud-Entwurf müssen die Regeln einmal neu
veröffentlicht werden (Console → Firestore → Regeln → Inhalt von
`firestore.rules` einfügen → Veröffentlichen). Bis dahin lehnt Firebase
Cloud-Entwürfe ab; der Editor zeigt das ehrlich an und der lokale
Entwurf (IndexedDB + localStorage) gilt weiter. Veröffentlichen und
Spielen sind davon nicht betroffen.

### 3. Eigene UID freigeben (Veröffentlichen erlauben)

1. Im Spiel oder Editor über die Konto-Box mit E-Mail + Passwort
   **registrieren** (Passwort mindestens 6 Zeichen, nur Firebase kennt es).
2. Console → **Authentication** → **Nutzer** (Users) → die **UID** des
   Kontos kopieren.
3. In den Firestore-Regeln (Console, Tab Regeln) den Platzhalter
   `HIER-RONNYS-UID-EINTRAGEN` durch diese UID ersetzen → Veröffentlichen.
   Dieselbe Änderung auch in `firestore.rules` im Repo eintragen, damit
   Repo und Console gleich bleiben.
4. Weitere Herausgeber (z. B. Rainer): deren UID als weitere Zeile in
   dieselbe Liste.

Erst danach geht „☁ Online veröffentlichen“ im Editor durch. Vorher
lehnt Firebase mit einer verständlichen Meldung ab – das ist Absicht,
kein Bug.

## So läuft es im Spiel und Editor

### Veröffentlichen (Editor)

Konto-Box oben rechts („Konto“) → anmelden → **☁ Online veröffentlichen**.
Die aktuelle Map wird geprüft (Map-Format v1), als JSON in Firestore
geschrieben und die Version steigt um 1. Ein lokaler Entwurf wird nie
überschrieben; der Online-Stand ist beim Editor-Start die Ausgangsbasis,
solange kein Entwurf vorliegt.

### Laden (Spiel)

Beim Start prüft das Spiel die Cloud (mit Zeitlimit, damit ein hängendes
Netz den Start nicht blockiert): Gibt es eine neuere veröffentlichte Map,
wird sie geprüft und übernommen. Danach prüft das Spiel alle 60 Sekunden
erneut und übernimmt neue Versionen im laufenden Spiel – Position, Quest,
Inventar und Charakter bleiben erhalten, Meldung klein links. Offline
gilt die zuletzt geladene Version aus dem Geräte-Cache, sonst die Map aus
dem Repo.

**Wichtig:** Die veröffentlichte Map ist die Quelle der Wahrheit. Die
Maps im Repo (`src/maps/*.json`) sind Startwert und Offline-Ersatz. Wer
die Welt ändern will, veröffentlicht aus dem Editor – ein Repo-Edit allein
ändert online nichts.

### Charakter-Slots (Spiel)

Im Hauptmenü gibt es 5 Charakter-Slots: wählen, in leerem Slot neu
erstellen und mit Rückfrage löschen. Je Slot getrennt gespeichert:
Stufe, XP, HP, Gold, Map + Position, Quests, Inventar, Lager, Basis,
Aussehen, Berufe/Gilde. Mit Konto liegen alle 5 Slots online in
`spieler/<uid>` (aktiver Stand zusätzlich als `charakter`, damit alte
Spielversionen weiter laden; alte Einzelstände migrieren in Slot 1).
Ohne Konto liegen dieselben 5 Slots lokal im Browser. Gespeichert wird
automatisch (alle 30 Sekunden, bei Quest-Abschluss, Stufenaufstieg,
Trank, Hauptmenü, Slot-Wechsel und beim Wegschalten des Tabs).

Ehrliche Grenze: Das ist Speichern, kein Server und kein Multiplayer.
Der Client meldet seinen Stand selbst; gegen Cheats hilft erst der echte
Server (Roadmap Stufe 4).

## Datenaufbau in Firestore

| Pfad | Inhalt |
| --- | --- |
| `welt/live` | Index: je Map Version, Zeitpunkt, Autor-UID, Chunk-Anzahl |
| `welt/live/chunks/<mapId>_<i>` | Map-JSON in Stücken à 700.000 Zeichen (Firestore-Limit: 1 MB pro Dokument) |
| `spieler/<uid>` | 5 Charakter-Slots (`charakterSlots`, aktiver Stand zusätzlich als `charakter` für alte Versionen), nur für dieses Konto les-/schreibbar |
| `editor-drafts/<uid>` | Editor-Entwurfs-Index (je Map Zeit/Objekte/Chunks), nur eigenes Konto |
| `editor-drafts/<uid>/chunks/<mapId>_<i>` | Entwurfs-Map-JSON in Stücken à 700.000 Zeichen |

Erst werden die Chunks geschrieben, dann der Index – der Index zeigt nie
auf halb geschriebene Daten. Jede Map wird vor dem Hochladen und nach dem
Herunterladen mit `validateMap` (Map-Format v1) geprüft; eine ungültige
Cloud-Map wird verworfen und die lokale gilt weiter (Fehler im Debug-Log).

## Config tauschen (neues Projekt)

Nur [`src/net/firebase-config.ts`](src/net/firebase-config.ts) ändern:
Werte aus Console → Projekteinstellungen → Deine Apps → Web-App →
SDK-Setup und -Konfiguration. Stehen dort Platzhalter (`HIER-…`), läuft
alles im Lokal-Modus. Keine Passwörter, keine Service-Account-Schlüssel,
keine Tokens in den Code – die Web-Config ist der einzige erlaubte Wert.

### Editor-Cloud-Entwurf (v1.1.5)

Angemeldet sichert der Editor unveröffentlichte Änderungen zusätzlich
entprellt (4 s nach der letzten Änderung) als eigenen Cloud-Entwurf –
**nie** in `welt/live`, Spieler sehen davon nichts. Beim Start lädt
weiter die neueste Live-Map; der neueste Entwurf (lokal oder Cloud)
wird per Banner angeboten. Veröffentlichen/Verwerfen löscht den
Entwurf lokal und in der Cloud. Zweck: Komplettes Browserdaten-Löschen
löscht IndexedDB + localStorage – der Cloud-Entwurf überlebt das.
Ohne Anmeldung gibt es keinen Cloud-Entwurf (Statuszeile sagt das).
