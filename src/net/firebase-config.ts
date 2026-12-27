// Auralis Neu – Firebase-Web-Config (EINZIGE Stelle, die ausgefüllt wird).
//
// So geht es (Details in FIREBASE.md):
// 1. Firebase-Projekt „Auralis Neu“ anlegen, Web-App registrieren.
// 2. Die Werte aus der Firebase-Console hier unten eintragen
//    (Projekteinstellungen → Deine Apps → Web-App → SDK-Setup und -Konfiguration).
// 3. Fertig – Spiel und Editor erkennen die Config automatisch.
//
// Die Web-Config ist KEIN Geheimnis (sie steht in jeder Web-App im
// Quellcode). Geschützt wird über die Firestore-Regeln (firestore.rules)
// und die Anmeldung, nicht über diese Werte. Trotzdem: keine echten
// Passwörter, keine Service-Account-Schlüssel, keine Tokens hier eintragen.

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

// Echte Config des Projekts „Auralis Neu“ (eingetragen 2026-12-27).
export const FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: 'AIzaSyCSGPXN5BZV4ohYcQHKTkFX8LrtKEBWEBI',
  authDomain: 'auralis-neu.firebaseapp.com',
  projectId: 'auralis-neu',
  storageBucket: 'auralis-neu.firebasestorage.app',
  messagingSenderId: '153440844623',
  appId: '1:153440844623:web:7da9cf85462d1f2637e33a',
};
// Mehr muss nirgends geändert werden.

/** true, sobald echte Werte eingetragen sind (keine Platzhalter mehr). */
export function firebaseKonfiguriert(cfg: FirebaseWebConfig = FIREBASE_CONFIG): boolean {
  const werte = [cfg.apiKey, cfg.authDomain, cfg.projectId, cfg.storageBucket, cfg.messagingSenderId, cfg.appId];
  return werte.every((w) => typeof w === 'string' && w.length > 0 && !w.includes('HIER-'));
}
