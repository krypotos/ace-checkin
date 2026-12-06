import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { t } from '../strings';

interface Props {
  onLoggedIn: () => void;
}

function loginErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return t.errors.generic;
  if (error.status === 401) return t.login.wrongPassword;
  if (error.status === 429) return t.login.tooManyAttempts;
  if (error.status === 503) return t.login.notConfigured;
  if (error.status === 0) return t.errors.network;
  return t.errors.generic;
}

export default function LoginPage({ onLoggedIn }: Props) {
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.login(password);
      onLoggedIn();
    } catch (err) {
      setError(loginErrorMessage(err));
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="centered">
      <form className="card login" onSubmit={submit}>
        <h1>{t.appName}</h1>
        <p className="muted">{t.login.subtitle}</p>
        <label className="field">
          <span>{t.login.password}</span>
          <input
            type="password"
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary" type="submit" disabled={submitting || !password}>
          {submitting ? t.login.submitting : t.login.submit}
        </button>
      </form>
    </main>
  );
}
