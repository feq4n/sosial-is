import { useEffect, useRef } from 'react';
import { subscribeTable, type RealtimeChange, type RealtimeEvent } from '@/lib/realtime';

export interface UseRealtimeOptions { table: string; event?: RealtimeEvent; filter?: string; enabled?: boolean }

/**
 * Cədvəldəki dəyişiklikləri canlı dinləyir (səhifəni yeniləmək lazım deyil).
 * `onResync` bağlantı bərpa olunanda və sekmə yenidən görünəndə çağırılır: orada məlumatı yenidən yükləyin.
 */
export function useRealtime<T = Record<string, unknown>>(
  { table, event = '*', filter, enabled = true }: UseRealtimeOptions,
  onChange: (change: RealtimeChange<T>) => void,
  onResync?: () => void,
) {
  const changeRef = useRef(onChange as unknown as (c: RealtimeChange) => void);
  const resyncRef = useRef(onResync);
  changeRef.current = onChange as unknown as (c: RealtimeChange) => void;
  resyncRef.current = onResync;

  useEffect(() => {
    if (!enabled) return;
    return subscribeTable(
      { table, event, filter },
      (c) => changeRef.current(c as RealtimeChange<never>),
      () => resyncRef.current?.(),
    );
  }, [table, event, filter, enabled]);
}
