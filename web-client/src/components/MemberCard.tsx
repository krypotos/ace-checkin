import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { EntryResponse, Member, PaymentResponse } from '../api/types';
import { parseAmount } from '../amount';
import { errorMessage } from '../errors';
import { formatEuro, formatTime } from '../format';
import { t } from '../strings';

export interface CardResult {
  member: Member;
  entry?: EntryResponse;
  payment?: PaymentResponse;
}

interface Props {
  member: Member;
  /** Timestamp of the member's latest check-in today, if any */
  checkedInAt?: string;
  onDone: (result: CardResult) => void;
  onCancel: () => void;
}

type Action = 'entry' | 'payment' | 'both';

export default function MemberCard({ member, checkedInAt, onDone, onCancel }: Props) {
  const [amountInput, setAmountInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when check-in succeeded but the payment in the same step failed
  const [savedEntry, setSavedEntry] = useState<EntryResponse | null>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);

  // Focus the main button so Enter checks the member in straight away
  useEffect(() => primaryRef.current?.focus(), []);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const amount = parseAmount(amountInput);
  const hasAmount = amountInput.trim() !== '';
  const amountLabel = amount ? formatEuro(amount) : '';

  async function run(action: Action) {
    if (action !== 'entry' && !amount) {
      setError(t.card.invalidAmount);
      return;
    }
    setBusy(true);
    setError(null);
    let entry = savedEntry ?? undefined;
    try {
      if (action !== 'payment' && !entry) {
        entry = await api.checkIn(member.id);
      }
      const payment = action !== 'entry' ? await api.recordPayment(member.id, amount!) : undefined;
      onDone({ member, entry, payment });
    } catch (err) {
      if (entry && action === 'both') {
        setSavedEntry(entry);
        setError(t.card.paymentFailedAfterEntry);
      } else {
        setError(errorMessage(err));
      }
      setBusy(false);
    }
  }

  // Enter in the amount field (or on the main button) runs the main action
  const primaryAction: Action = savedEntry ? 'payment' : hasAmount ? 'both' : 'entry';
  const primaryLabel = savedEntry
    ? t.card.pay(amountLabel)
    : hasAmount
      ? t.card.checkInAndPay(amountLabel)
      : t.card.checkIn;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) run(primaryAction);
  };

  return (
    <section className="card member-card">
      <button type="button" className="link" onClick={onCancel} disabled={busy}>
        ← {t.card.back}
      </button>

      <header>
        <h2>{member.name}</h2>
        <p className="muted">
          {t.card.memberNumber(member.id)}
          {member.phone ? ` · ${member.phone}` : ''}
          {member.email ? ` · ${member.email}` : ''}
        </p>
      </header>

      {checkedInAt && !savedEntry && (
        <p className="warning">{t.today.alreadyCheckedIn(formatTime(checkedInAt))}</p>
      )}

      <form onSubmit={submit} className="card-form">
        <label className="field">
          <span>{t.card.amount}</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder={t.card.amountPlaceholder}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            aria-invalid={hasAmount && !amount}
          />
        </label>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button
            ref={primaryRef}
            type="submit"
            className="button primary large"
            disabled={busy || (hasAmount && !amount)}
          >
            {busy ? t.card.saving : primaryLabel}
          </button>
          {hasAmount && !savedEntry && (
            <button
              type="button"
              className="button"
              disabled={busy || !amount}
              onClick={() => run('payment')}
            >
              {t.card.payOnly}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
