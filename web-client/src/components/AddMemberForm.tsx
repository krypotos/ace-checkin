import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Member } from '../api/types';
import { errorMessage } from '../errors';
import { t } from '../strings';

const DEBOUNCE_MS = 300;

interface Props {
  initialName: string;
  onCreated: (member: Member) => void;
  onSelectExisting: (member: Member) => void;
  onCancel: () => void;
}

export default function AddMemberForm({
  initialName,
  onCreated,
  onSelectExisting,
  onCancel,
}: Props) {
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [similar, setSimilar] = useState<Member[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Warn about likely duplicates while the name is typed
  const trimmedName = name.trim();
  useEffect(() => {
    if (trimmedName.length < 3) {
      setSimilar([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const members = await api.searchMembers(trimmedName, 5).catch(() => []);
      if (!cancelled) setSimilar(members);
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedName]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!trimmedName || busy) return;
    setBusy(true);
    setError(null);
    try {
      const member = await api.createMember({
        name: trimmedName,
        phone: phone.trim() || null,
        email: email.trim() || null,
      });
      onCreated(member);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <section className="card stack">
      <h2>{t.addMember.title}</h2>
      <form onSubmit={submit} className="card-form">
        <label className="field">
          <span>{t.addMember.name}</span>
          <input
            autoFocus
            autoComplete="off"
            required
            maxLength={255}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        {similar.length > 0 && (
          <div className="warning">
            <p>{t.addMember.similar}</p>
            <ul>
              {similar.map((member) => (
                <li key={member.id}>
                  <span>
                    {member.name} <span className="muted">#{member.id}</span>
                  </span>
                  <button
                    type="button"
                    className="button small"
                    onClick={() => onSelectExisting(member)}
                  >
                    {t.addMember.useExisting}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <label className="field">
          <span>{t.addMember.phone}</span>
          <input
            type="tel"
            autoComplete="off"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label className="field">
          <span>{t.addMember.email}</span>
          <input
            type="email"
            autoComplete="off"
            maxLength={255}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button type="submit" className="button primary" disabled={busy || !trimmedName}>
            {busy ? t.addMember.saving : t.addMember.submit}
          </button>
          <button type="button" className="button" onClick={onCancel} disabled={busy}>
            {t.addMember.cancel}
          </button>
        </div>
      </form>
    </section>
  );
}
