import { useEffect, useRef } from 'react';
import { clearTitleBadge, playBeep, setTitleBadge } from '@/lib/tabBadge';

/** Sekmə başlığında oxunmamış say; say ARTANDA (ilk yükləmədən sonra) yüngül səs. */
export function useTabBadge(count: number) {
  const prev = useRef<number | null>(null);
  useEffect(() => {
    setTitleBadge(count);
    if (prev.current !== null && count > prev.current) playBeep();
    prev.current = count;
  }, [count]);
  useEffect(() => () => clearTitleBadge(), []);
}
