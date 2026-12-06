import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import { t } from './strings';

type AuthState = 'checking' | 'unreachable' | 'loggedOut' | 'loggedIn';

export default function App() {
  const [auth, setAuth] = useState<AuthState>('checking');

  const checkSession = useCallback(async () => {
    setAuth('checking');
    try {
      const { authenticated } = await api.authStatus();
      setAuth(authenticated ? 'loggedIn' : 'loggedOut');
    } catch {
      setAuth('unreachable');
    }
  }, []);

  useEffect(() => {
    api.setUnauthorizedHandler(() => setAuth('loggedOut'));
    checkSession();
  }, [checkSession]);

  const logout = async () => {
    await api.logout().catch(() => {});
    setAuth('loggedOut');
  };

  switch (auth) {
    case 'checking':
      return <div className="centered muted">{t.loading}</div>;
    case 'unreachable':
      return (
        <div className="centered">
          <p className="error">{t.errors.network}</p>
          <button className="button" onClick={checkSession}>
            {t.errors.retry}
          </button>
        </div>
      );
    case 'loggedOut':
      return <LoginPage onLoggedIn={() => setAuth('loggedIn')} />;
    case 'loggedIn':
      return <HomePage onLogout={logout} />;
  }
}
