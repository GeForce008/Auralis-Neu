// Auralis Neu – Login-Box (Spiel-Menü + Editor), deutsch.
// E-Mail/Passwort über Firebase Auth; das Passwort geht nur an Firebase
// und wird hier nie gespeichert. Ohne Config zeigt die Box ehrlich den
// Lokal-Modus statt toter Knöpfe.

import { cloud, type CloudUser } from '../net/firebase';
import { log } from '../engine/log';

export interface LoginBox {
  element: HTMLElement;
  /** Aktueller Nutzer (null = nicht angemeldet / lokal). */
  user: () => CloudUser | null;
}

export function loginBox(onUser?: (user: CloudUser | null) => void): LoginBox {
  const box = document.createElement('div');
  box.className = 'login-box';

  const titel = document.createElement('div');
  titel.className = 'login-title';
  titel.textContent = '☁ Konto';
  box.appendChild(titel);

  const status = document.createElement('div');
  status.className = 'login-status';
  box.appendChild(status);

  const form = document.createElement('div');
  form.className = 'login-form';
  const email = document.createElement('input');
  email.type = 'email';
  email.placeholder = 'E-Mail';
  email.autocomplete = 'email';
  const passwort = document.createElement('input');
  passwort.type = 'password';
  passwort.placeholder = 'Passwort (mind. 6 Zeichen)';
  passwort.autocomplete = 'current-password';
  const btnLogin = document.createElement('button');
  btnLogin.type = 'button';
  btnLogin.textContent = 'Anmelden';
  const btnRegister = document.createElement('button');
  btnRegister.type = 'button';
  btnRegister.textContent = 'Registrieren';
  form.append(email, passwort, btnLogin, btnRegister);
  box.appendChild(form);

  const btnLogout = document.createElement('button');
  btnLogout.type = 'button';
  btnLogout.textContent = 'Abmelden';
  btnLogout.className = 'login-logout';
  box.appendChild(btnLogout);

  const meldung = document.createElement('div');
  meldung.className = 'login-meldung';
  box.appendChild(meldung);

  let busy = false;
  const setBusy = (b: boolean): void => {
    busy = b;
    btnLogin.disabled = b;
    btnRegister.disabled = b;
    btnLogout.disabled = b;
  };

  const aktion = async (art: 'anmelden' | 'registrieren'): Promise<void> => {
    if (busy) return;
    if (!email.value.trim() || !passwort.value) {
      meldung.textContent = 'Bitte E-Mail und Passwort eingeben.';
      return;
    }
    setBusy(true);
    meldung.textContent = art === 'anmelden' ? 'Anmeldung läuft …' : 'Konto wird angelegt …';
    try {
      const user = art === 'anmelden'
        ? await cloud.anmelden(email.value, passwort.value)
        : await cloud.registrieren(email.value, passwort.value);
      passwort.value = '';
      meldung.textContent = `Angemeldet als ${user.email}.`;
      log.info(`Login: ${user.email} (UID ${user.uid})`);
    } catch (err) {
      meldung.textContent = err instanceof Error ? err.message : String(err);
      log.warn(`Login fehlgeschlagen: ${meldung.textContent}`);
    } finally {
      setBusy(false);
    }
  };
  btnLogin.onclick = () => void aktion('anmelden');
  btnRegister.onclick = () => void aktion('registrieren');
  passwort.onkeydown = (ev) => { if (ev.key === 'Enter') void aktion('anmelden'); };
  btnLogout.onclick = () => {
    void cloud.abmelden().then(() => { meldung.textContent = 'Abgemeldet.'; });
  };

  const render = (user: CloudUser | null): void => {
    if (!cloud.konfiguriert) {
      status.textContent = 'Lokal-Modus: Firebase ist noch nicht eingerichtet (siehe FIREBASE.md). Spielstand und Maps bleiben auf diesem Gerät.';
      form.style.display = 'none';
      btnLogout.style.display = 'none';
      return;
    }
    if (user) {
      status.textContent = `Angemeldet als ${user.email}`;
      form.style.display = 'none';
      btnLogout.style.display = '';
    } else {
      status.textContent = 'Nicht angemeldet. Mit Konto wird dein Charakterstand online gespeichert.';
      form.style.display = '';
      btnLogout.style.display = 'none';
    }
  };
  cloud.onUser((user) => {
    render(user);
    onUser?.(user);
  });
  void cloud.init();

  return { element: box, user: () => cloud.user };
}
