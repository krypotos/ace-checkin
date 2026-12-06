import { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import type { TodayResponse } from '../api/types';
import { errorMessage } from '../errors';
import { formatEuro, formatTime } from '../format';
import { t } from '../strings';

interface Props {
  data: TodayResponse | null;
  error: string | null;
  onChanged: () => void;
}

type Target = { kind: 'entry' | 'payment'; id: number };

const CONFIRM_TIMEOUT_MS = 4000;
const key = (target: Target) => `${target.kind}-${target.id}`;

export default function TodayPanel({ data, error, onChanged }: Props) {
  // Undo takes two clicks: the first arms the button, the second voids the record
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(null), CONFIRM_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [confirming]);

  async function undo(target: Target) {
    if (confirming !== key(target)) {
      setConfirming(key(target));
      setUndoError(null);
      return;
    }
    setConfirming(null);
    setBusy(key(target));
    try {
      await (target.kind === 'entry' ? api.voidEntry(target.id) : api.voidPayment(target.id));
    } catch (err) {
      // 409: already undone elsewhere; the refresh below brings the list up to date
      if (!(err instanceof ApiError && err.status === 409)) setUndoError(errorMessage(err));
    } finally {
      setBusy(null);
      onChanged();
    }
  }

  const undoButton = (target: Target, description: string) => {
    const k = key(target);
    return (
      <button
        type="button"
        className={confirming === k ? 'button small danger' : 'button small'}
        disabled={busy !== null}
        onClick={() => undo(target)}
        aria-label={confirming === k ? t.today.confirmUndo : description}
      >
        {busy === k ? '…' : confirming === k ? t.today.confirmUndo : t.today.undo}
      </button>
    );
  };

  return (
    <aside className="today card" aria-label={t.today.title}>
      <header className="today-header">
        <h2>{t.today.title}</h2>
        {data && (
          <div className="today-stats">
            <span>{t.today.entryCount(data.entries.length)}</span>
            <strong>{formatEuro(data.total_amount)}</strong>
          </div>
        )}
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {undoError && (
        <p className="error" role="alert">
          {undoError}
        </p>
      )}
      {!data && !error && <p className="muted">{t.loading}</p>}

      {data && (
        <>
          <section>
            <h3>{t.today.entries}</h3>
            {data.entries.length === 0 ? (
              <p className="muted">{t.today.noEntries}</p>
            ) : (
              <ul className="today-list">
                {data.entries.map((entry) => (
                  <li key={entry.id}>
                    <span className="time">{formatTime(entry.timestamp)}</span>
                    <span className="grow">{entry.member_name}</span>
                    {undoButton(
                      { kind: 'entry', id: entry.id },
                      t.today.undoEntry(entry.member_name),
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3>{t.today.payments}</h3>
            {data.payments.length === 0 ? (
              <p className="muted">{t.today.noPayments}</p>
            ) : (
              <ul className="today-list">
                {data.payments.map((payment) => (
                  <li key={payment.id}>
                    <span className="time">{formatTime(payment.timestamp)}</span>
                    <span className="grow">{payment.member_name}</span>
                    <span className="amount">{formatEuro(payment.amount)}</span>
                    {undoButton(
                      { kind: 'payment', id: payment.id },
                      t.today.undoPayment(payment.member_name, formatEuro(payment.amount)),
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </aside>
  );
}
