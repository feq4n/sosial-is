import { useCallback, useEffect, useRef, useState } from 'react';
import { friendlyError } from '@/utils/errors';

export interface AsyncState<T> {
  data: T | undefined;
  loading: boolean;
  error: string | null;
  reload: () => void;
  /** Yükləmə göstəricisi olmadan səssiz yenidən yükləmə (canlı yeniləmələr üçün). */
  refresh: () => void;
  setData: (v: T | ((prev: T | undefined) => T | undefined)) => void;
}

/** Asinxron yükləmə üçün loading/error/data vəziyyəti. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const silentRef = useRef(false);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let alive = true;
    const silent = silentRef.current;
    silentRef.current = false;
    if (!silent) { setLoading(true); setError(null); }
    fnRef.current()
      .then((v) => { if (alive) setData(v); })
      .catch((e) => { if (alive && !silent) setError(friendlyError(e)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const refresh = useCallback(() => { silentRef.current = true; setTick((t) => t + 1); }, []);
  return { data, loading, error, reload, refresh, setData };
}
