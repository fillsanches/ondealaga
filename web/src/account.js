import { t } from './i18n.js';
import { Button } from './ui/primitives.js';

const { createElement: h, useEffect, useState } = globalThis.React;
let sessionRequest;

export function useAccount() {
  const [session, setSession] = useState(null);
  useEffect(() => {
    let active = true;
    sessionRequest ??= fetch('/api/auth/session', { cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('Session unavailable');
        return response.json();
      })
      .catch(() => ({ unavailable: true }));
    sessionRequest.then(result => { if (active) setSession(result); });
    return () => { active = false; };
  }, []);
  return session;
}

export function AccountPage({ registering }) {
  const session = useAccount();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const loginError = new URLSearchParams(location.search).get('erro') === 'login';

  async function signOut() {
    setSigningOut(true);
    setLogoutError(false);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Logout failed');
      location.replace('/entrar');
    } catch {
      setSigningOut(false);
      setLogoutError(true);
    }
  }

  if (!session) return h('p', { role: 'status' }, t('Loading account status.'));
  if (!session.enabled) return h('p', { role: 'status' }, t('Sign-in is currently unavailable.'));

  if (session.authenticated) {
    return h('div', { className: 'account-card' },
      h('p', null, t('You are signed in.')),
      h(Button, { type: 'button', onClick: signOut, disabled: signingOut }, t('Sign out')),
      logoutError && h('p', { role: 'alert' }, t('Could not sign out. Try again.')),
    );
  }

  return h('div', { className: 'account-card' },
    h('p', null, t(registering
      ? 'Use your Google account to create an Onde Alaga account.'
      : 'Use your Google account to sign in. The first visit creates your account.')),
    loginError && h('p', { role: 'alert' }, t('Sign-in could not be completed. Try again.')),
    h('a', { href: '/api/auth/google', 'data-slot': 'button', 'data-variant': 'default' },
      t('Continue with Google')),
  );
}
