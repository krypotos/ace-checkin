import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { api } from '../api/client';
import type { Member } from '../api/types';
import { errorMessage } from '../errors';
import { formatTime } from '../format';
import { t } from '../strings';

const DEBOUNCE_MS = 250;

interface Props {
  /** member id -> latest check-in timestamp today */
  checkedIn: Map<number, string>;
  onSelect: (member: Member) => void;
  onAddNew: (name: string) => void;
}

export default function MemberSearch({ checkedIn, onSelect, onAddNew }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Member[]>([]);
  // The query the current results belong to; differs from `query` while a search is pending
  const [resultsFor, setResultsFor] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const trimmed = query.trim();

  async function runSearch(q: string): Promise<Member[] | null> {
    const requestId = ++latestRequest.current;
    setLoading(true);
    try {
      const members = await api.searchMembers(q);
      if (requestId !== latestRequest.current) return null; // a newer search superseded this one
      setResults(members);
      setResultsFor(q);
      setHighlighted(0);
      setError(null);
      return members;
    } catch (err) {
      if (requestId === latestRequest.current) setError(errorMessage(err));
      return null;
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (!trimmed) {
      latestRequest.current++;
      setResults([]);
      setResultsFor('');
      setLoading(false);
      setError(null);
      return;
    }
    const timer = setTimeout(() => runSearch(trimmed), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed]);

  const onKeyDown = async (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!results.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setHighlighted((i) => (i + step + results.length) % results.length);
    } else if (event.key === 'Escape') {
      setQuery('');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!trimmed) return;
      if (resultsFor === trimmed) {
        if (results[highlighted]) onSelect(results[highlighted]);
        return;
      }
      // Typed faster than the debounce (e.g. a barcode scanner): search now and
      // open the member directly when there is exactly one match.
      const members = await runSearch(trimmed);
      if (members?.length === 1) onSelect(members[0]);
    }
  };

  const showNoResults = trimmed && resultsFor === trimmed && !results.length && !loading;
  const suggestedName = /^\d+$/.test(trimmed) ? '' : trimmed;

  return (
    <section className="search">
      <div className="search-row">
        <label className="field grow">
          <span>{t.search.label}</span>
          <input
            type="search"
            autoFocus
            autoComplete="off"
            placeholder={t.search.placeholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            aria-controls="search-results"
            aria-activedescendant={results.length ? `member-${results[highlighted]?.id}` : undefined}
          />
        </label>
        <button type="button" className="button" onClick={() => onAddNew(suggestedName)}>
          + {t.search.addNew}
        </button>
      </div>
      <p className="hint muted">{loading ? t.search.searching : t.search.hint}</p>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {results.length > 0 && (
        <ul className="results" id="search-results" role="listbox" aria-label={t.search.label}>
          {results.map((member, index) => (
            <li
              key={member.id}
              id={`member-${member.id}`}
              role="option"
              aria-selected={index === highlighted}
              className={index === highlighted ? 'result highlighted' : 'result'}
              onMouseEnter={() => setHighlighted(index)}
              onClick={() => onSelect(member)}
            >
              <span className="result-name">
                {member.name}
                {checkedIn.has(member.id) && (
                  <span className="badge">
                    {t.today.checkedInBadge(formatTime(checkedIn.get(member.id)!))}
                  </span>
                )}
              </span>
              <span className="muted">
                #{member.id}
                {member.phone ? ` · ${member.phone}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}

      {showNoResults && (
        <div className="empty">
          <p className="muted">{t.search.noResults}</p>
          {suggestedName && (
            <button type="button" className="button" onClick={() => onAddNew(suggestedName)}>
              + {t.search.addNamed(suggestedName)}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
