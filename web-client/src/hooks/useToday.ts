import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import type { TodayResponse } from '../api/types';
import { errorMessage } from '../errors';

// Other devices (the mobile app, a second laptop) can log entries too, so refresh regularly
const REFRESH_MS = 60_000;

export function useToday() {
  const [data, setData] = useState<TodayResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++latestRequest.current;
    try {
      const today = await api.today();
      if (requestId !== latestRequest.current) return;
      setData(today);
      setError(null);
    } catch (err) {
      if (requestId === latestRequest.current) setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  // member id -> timestamp of their latest check-in today (entries arrive newest first)
  const checkedIn = useMemo(() => {
    const map = new Map<number, string>();
    for (const entry of data?.entries ?? []) {
      if (!map.has(entry.member_id)) map.set(entry.member_id, entry.timestamp);
    }
    return map;
  }, [data]);

  return { data, error, refresh, checkedIn };
}
