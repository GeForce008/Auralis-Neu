// Auralis Neu – Firebase-Anbindung (Auth + Firestore).
//
// Regeln hier:
// - Config steht nur in firebase-config.ts. Ohne echte Config läuft alles
//   lokal weiter (Maps aus dem Repo, kein Login) – kein Absturz, nur ein
//   Hinweis im Debug-Log.
// - Passwörter fasst nur Firebase Auth an. Wir speichern/hashen nie selbst.
// - Veröffentlichen darf nur, wer in firestore.rules freigegeben ist
//   (Allowlist). Der Client prüft nur „angemeldet ja/nein“; die echte
//   Sperre sitzt in den Regeln auf dem Server.
// - Das SDK wird erst bei Bedarf geladen (dynamic import), damit Spiel und
//   Editor ohne Config nicht schwerer/langsamer werden.

import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { FIREBASE_CONFIG, firebaseKonfiguriert } from './firebase-config';
import {
  charakterLesen, charakterSlotsLesen, editorEntwurfIndexLesen, editorEntwurfPaket, istNeuer,
  mapAusChunks, mapZumVeroeffentlichen, neuerEintrag,
  weltIndexLesen, type CharakterSlotsStand, type CharakterStand, type EditorEntwurfEintrag,
  type WeltIndex, type WeltMapEintrag,
} from './welt-paket';
import type { GameMap } from '../world/mapformat';
import { log } from '../engine/log';

export interface CloudUser { uid: string; email: string }

export interface GeladeneMap { map: GameMap; json: string; eintrag: WeltMapEintrag }

export interface GeladenerEntwurf { map: GameMap; eintrag: EditorEntwurfEintrag }

type UserListener = (user: CloudUser | null) => void;

function fehlerDeutsch(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const texte: Record<string, string> = {
    'auth/invalid-email': 'Die E-Mail-Adresse sieht nicht gültig aus.',
    'auth/missing-password': 'Bitte ein Passwort eingeben.',
    'auth/weak-password': 'Passwort zu kurz – mindestens 6 Zeichen.',
    'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.',
    'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
    'auth/wrong-password': 'E-Mail oder Passwort stimmt nicht.',
    'auth/user-not-found': 'Kein Konto mit dieser E-Mail. Bitte erst registrieren.',
    'auth/too-many-requests': 'Zu viele Versuche. Bitte kurz warten und erneut versuchen.',
    'auth/network-request-failed': 'Keine Verbindung zu Firebase. Internet prüfen.',
    'auth/operation-not-allowed': 'E-Mail/Passwort ist in Firebase noch nicht aktiviert (Authentication → Anmeldemethode).',
    'permission-denied': 'Firebase hat das abgelehnt (Firestore-Regeln). Veröffentlichen dürfen nur freigegebene Konten – siehe FIREBASE.md.',
    unavailable: 'Firebase ist gerade nicht erreichbar. Später erneut versuchen.',
  };
  return texte[code] ?? `Firebase-Fehler${code ? ` (${code})` : ''}: ${err instanceof Error ? err.message : String(err)}`;
}

export class Cloud {
  readonly konfiguriert = firebaseKonfiguriert();
  user: CloudUser | null = null;
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private db: Firestore | null = null;
  private listeners: UserListener[] = [];
  private initPromise: Promise<boolean> | null = null;

  onUser(fn: UserListener): void {
    this.listeners.push(fn);
    fn(this.user);
  }

  private setUser(user: User | null): void {
    this.user = user ? { uid: user.uid, email: user.email ?? '' } : null;
    for (const fn of this.listeners) fn(this.user);
  }

  /** SDK laden + Auth-Status beobachten. false = ohne Cloud weiter (lokal). */
  init(): Promise<boolean> {
    if (!this.konfiguriert) {
      log.warn('Firebase: keine Config eingetragen (src/net/firebase-config.ts) – Spiel/Editor laufen lokal mit den Repo-Maps. Anleitung: FIREBASE.md');
      return Promise.resolve(false);
    }
    this.initPromise ??= (async () => {
      try {
        const [{ initializeApp }, { getAuth, onAuthStateChanged }, { getFirestore }] = await Promise.all([
          import('firebase/app'),
          import('firebase/auth'),
          import('firebase/firestore'),
        ]);
        this.app = initializeApp(FIREBASE_CONFIG);
        this.auth = getAuth(this.app);
        this.db = getFirestore(this.app);
        onAuthStateChanged(this.auth, (user) => {
          this.setUser(user);
          log.info(user ? `Firebase: angemeldet als ${user.email}` : 'Firebase: nicht angemeldet');
        });
        log.info(`Firebase: verbunden mit Projekt ${FIREBASE_CONFIG.projectId}`);
        return true;
      } catch (err) {
        log.error(`Firebase konnte nicht starten, weiter lokal: ${fehlerDeutsch(err)}`);
        return false;
      }
    })();
    return this.initPromise;
  }

  private async bereit(): Promise<{ auth: Auth; db: Firestore }> {
    if (!(await this.init()) || !this.auth || !this.db) {
      throw new Error('Firebase ist nicht eingerichtet (Config fehlt, siehe FIREBASE.md).');
    }
    return { auth: this.auth, db: this.db };
  }

  async registrieren(email: string, passwort: string): Promise<CloudUser> {
    const { auth } = await this.bereit();
    try {
      const { createUserWithEmailAndPassword } = await import('firebase/auth');
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), passwort);
      return { uid: cred.user.uid, email: cred.user.email ?? email.trim() };
    } catch (err) {
      throw new Error(fehlerDeutsch(err));
    }
  }

  async anmelden(email: string, passwort: string): Promise<CloudUser> {
    const { auth } = await this.bereit();
    try {
      const { signInWithEmailAndPassword } = await import('firebase/auth');
      const cred = await signInWithEmailAndPassword(auth, email.trim(), passwort);
      return { uid: cred.user.uid, email: cred.user.email ?? email.trim() };
    } catch (err) {
      throw new Error(fehlerDeutsch(err));
    }
  }

  async abmelden(): Promise<void> {
    if (!this.auth) return;
    const { signOut } = await import('firebase/auth');
    await signOut(this.auth);
  }

  /** Nur den Welt-Index holen (für den Neu-Check ohne Map-Download). */
  async weltIndex(): Promise<WeltIndex | null> {
    if (!this.konfiguriert) return null;
    try {
      const { db } = await this.bereit();
      const { doc, getDoc } = await import('firebase/firestore');
      const snap = await getDoc(doc(db, 'welt', 'live'));
      if (!snap.exists()) return null;
      return weltIndexLesen(snap.data());
    } catch (err) {
      log.warn(`Firebase: Welt-Index nicht lesbar, lokale Maps gelten: ${fehlerDeutsch(err)}`);
      return null;
    }
  }

  /**
   * Neuere Maps aus der Cloud laden. `bekannt` = Versionen, die dieses
   * Gerät schon hat (null = unbekannt). Ergebnis nur mit geprüften Maps.
   */
  async neuereMaps(bekannt: Map<string, number | null>): Promise<Map<string, GeladeneMap>> {
    const ergebnis = new Map<string, GeladeneMap>();
    const index = await this.weltIndex();
    if (!index) return ergebnis;
    const { db } = await this.bereit();
    const { doc, getDoc } = await import('firebase/firestore');
    for (const [mapId, eintrag] of Object.entries(index.maps)) {
      if (!istNeuer(eintrag, bekannt.get(mapId) ?? null)) continue;
      try {
        const teile = await Promise.all(
          Array.from({ length: eintrag.chunks }, async (_, i) => {
            const snap = await getDoc(doc(db, 'welt', 'live', 'chunks', `${mapId}_${i}`));
            const data = snap.exists() ? (snap.data() as { data?: unknown }).data : undefined;
            return typeof data === 'string' ? data : undefined;
          }),
        );
        const check = mapAusChunks(teile, eintrag.chunks);
        if (!check.ok) {
          log.error(`Firebase: Map „${mapId}“ aus der Cloud ungültig, lokale Map gilt: ${check.errors.join('; ')}`);
          continue;
        }
        if (check.map.id !== mapId) {
          log.error(`Firebase: Map-ID passt nicht (${check.map.id} statt ${mapId}), lokale Map gilt.`);
          continue;
        }
        ergebnis.set(mapId, { map: check.map, json: check.json, eintrag });
        log.info(`Firebase: Map „${check.map.name}“ Version ${eintrag.version} geladen (${eintrag.zeichen} Zeichen, ${eintrag.chunks} Chunk(s))`);
      } catch (err) {
        log.warn(`Firebase: Map „${mapId}“ nicht ladbar, lokale Map gilt: ${fehlerDeutsch(err)}`);
      }
    }
    return ergebnis;
  }

  /** Map aus dem Editor veröffentlichen (nur angemeldet + Allowlist in den Regeln). */
  async mapVeroeffentlichen(map: GameMap): Promise<WeltMapEintrag> {
    if (!this.user) throw new Error('Bitte erst anmelden, dann veröffentlichen.');
    if (!/^[a-z0-9][a-z0-9-]*$/.test(map.id)) {
      throw new Error(`Map-ID „${map.id}“ geht online nicht: nur Kleinbuchstaben, Zahlen und Bindestrich.`);
    }
    const paket = mapZumVeroeffentlichen(map);
    if (!paket.ok) throw new Error(`Map ungültig, nichts veröffentlicht: ${paket.errors.join('; ')}`);
    const { db } = await this.bereit();
    const { doc, getDoc, setDoc, writeBatch } = await import('firebase/firestore');
    try {
      const indexSnap = await getDoc(doc(db, 'welt', 'live'));
      const alt = indexSnap.exists() ? weltIndexLesen(indexSnap.data()).maps[map.id] : undefined;
      const eintrag = neuerEintrag(alt, map, paket.json.length, paket.chunks.length, this.user.uid, Date.now());
      // Erst Chunks, dann Index: Der Index zeigt nie auf halb geschriebene Daten.
      const batch = writeBatch(db);
      paket.chunks.forEach((data, i) => {
        batch.set(doc(db, 'welt', 'live', 'chunks', `${map.id}_${i}`), {
          data, mapId: map.id, teil: i, version: eintrag.version,
        });
      });
      await batch.commit();
      await setDoc(doc(db, 'welt', 'live'), { format: 1, maps: { [map.id]: eintrag } }, { merge: true });
      log.info(`Firebase: Map „${map.name}“ als Version ${eintrag.version} veröffentlicht`);
      return eintrag;
    } catch (err) {
      throw new Error(fehlerDeutsch(err));
    }
  }

  async charakterLaden(): Promise<CharakterStand | null> {
    if (!this.user) return null;
    const { db } = await this.bereit();
    const { doc, getDoc } = await import('firebase/firestore');
    try {
      const snap = await getDoc(doc(db, 'spieler', this.user.uid));
      if (!snap.exists()) return null;
      return charakterLesen(snap.data());
    } catch (err) {
      log.warn(`Firebase: Charakterstand nicht ladbar: ${fehlerDeutsch(err)}`);
      return null;
    }
  }

  async charakterSpeichern(charakter: CharakterStand): Promise<void> {
    if (!this.user) return;
    const { db } = await this.bereit();
    const { doc, setDoc } = await import('firebase/firestore');
    await setDoc(doc(db, 'spieler', this.user.uid), {
      format: 1, updatedAtMs: Date.now(), charakter,
    });
  }

  /** Alle 5 Charakter-Slots des Kontos laden (Altstand migriert in Slot 1). */
  async charakterSlotsLaden(): Promise<CharakterSlotsStand | null> {
    if (!this.user) return null;
    const { db } = await this.bereit();
    const { doc, getDoc } = await import('firebase/firestore');
    try {
      const snap = await getDoc(doc(db, 'spieler', this.user.uid));
      if (!snap.exists()) return null;
      return charakterSlotsLesen(snap.data());
    } catch (err) {
      log.warn(`Firebase: Charakter-Slots nicht ladbar: ${fehlerDeutsch(err)}`);
      return null;
    }
  }

  /**
   * Alle Slots in einem Dokument sichern. `charakter` bleibt als
   * aktiver Stand daneben stehen, damit ältere Spielversionen den
   * zuletzt gespielten Charakter weiter laden können.
   */
  async charakterSlotsSpeichern(slots: CharakterSlotsStand): Promise<void> {
    if (!this.user) return;
    const { db } = await this.bereit();
    const { doc, setDoc } = await import('firebase/firestore');
    const aktiv = slots.slots[slots.aktivIndex]?.stand
      ?? slots.slots.find((slot) => slot !== null)?.stand;
    await setDoc(doc(db, 'spieler', this.user.uid), {
      format: 2, updatedAtMs: Date.now(), charakterSlots: slots,
      ...(aktiv ? { charakter: aktiv } : {}),
    });
  }
  /**
   * Editor-Entwurf in der Cloud sichern (v1.1.5): editor-drafts/<uid>,
   * nur das eigene Konto (Firestore-Regeln). Überschreibt NIE die
   * Live-Map (welt/live) – der Entwurf wird im Editor nur angeboten.
   * Wirft bei Fehlern (z. B. Regeln noch nicht veröffentlicht), damit
   * der Editor den Status ehrlich anzeigen kann.
   */
  async editorEntwurfSpeichern(map: GameMap): Promise<EditorEntwurfEintrag> {
    if (!this.user) throw new Error('Nicht angemeldet – Cloud-Entwurf braucht ein Konto.');
    const paket = editorEntwurfPaket(structuredClone(map), Date.now());
    if (!paket.ok) throw new Error(`Entwurf ungültig, nichts gesichert: ${paket.errors.join('; ')}`);
    const { db } = await this.bereit();
    const { doc, setDoc, writeBatch } = await import('firebase/firestore');
    try {
      // Erst Chunks, dann Index (wie beim Veröffentlichen).
      const batch = writeBatch(db);
      paket.chunks.forEach((data, i) => {
        batch.set(doc(db, 'editor-drafts', this.user!.uid, 'chunks', `${map.id}_${i}`), {
          data, mapId: map.id, teil: i,
        });
      });
      await batch.commit();
      await setDoc(doc(db, 'editor-drafts', this.user.uid), {
        format: 1, maps: { [map.id]: paket.eintrag },
      }, { merge: true });
      return paket.eintrag;
    } catch (err) {
      throw new Error(fehlerDeutsch(err));
    }
  }

  /** Eigenen Cloud-Entwurf einer Map laden; null = keiner da. */
  async editorEntwurfLaden(mapId: string): Promise<GeladenerEntwurf | null> {
    if (!this.user) return null;
    const { db } = await this.bereit();
    const { doc, getDoc } = await import('firebase/firestore');
    const snap = await getDoc(doc(db, 'editor-drafts', this.user.uid));
    if (!snap.exists()) return null;
    const eintrag = editorEntwurfIndexLesen(snap.data()).maps[mapId];
    if (!eintrag) return null;
    const teile = await Promise.all(
      Array.from({ length: eintrag.chunks }, async (_, i) => {
        const chunk = await getDoc(doc(db, 'editor-drafts', this.user!.uid, 'chunks', `${mapId}_${i}`));
        const data = chunk.exists() ? (chunk.data() as { data?: unknown }).data : undefined;
        return typeof data === 'string' ? data : undefined;
      }),
    );
    const check = mapAusChunks(teile, eintrag.chunks);
    if (!check.ok || check.map.id !== mapId) {
      log.warn(`Firebase: Cloud-Entwurf „${mapId}“ ungültig, ignoriert.`);
      return null;
    }
    return { map: check.map, eintrag };
  }

  /** Eigenen Cloud-Entwurf einer Map löschen (Index-Eintrag + Chunks). */
  async editorEntwurfLoeschen(mapId: string): Promise<void> {
    if (!this.user) return;
    const { db } = await this.bereit();
    const { deleteDoc, doc, getDoc, setDoc } = await import('firebase/firestore');
    const snap = await getDoc(doc(db, 'editor-drafts', this.user.uid));
    const eintrag = snap.exists()
      ? editorEntwurfIndexLesen(snap.data()).maps[mapId] : undefined;
    // Erst Index-Eintrag weg (Entwurf gilt ab dann als gelöscht), dann Chunks.
    await setDoc(doc(db, 'editor-drafts', this.user.uid), {
      format: 1, maps: { [mapId]: null },
    }, { merge: true });
    const anzahl = eintrag?.chunks ?? 1;
    await Promise.all(Array.from({ length: anzahl }, (_, i) =>
      deleteDoc(doc(db, 'editor-drafts', this.user!.uid, 'chunks', `${mapId}_${i}`))));
  }
}

/** Eine Cloud für Spiel und Editor. */
export const cloud = new Cloud();
