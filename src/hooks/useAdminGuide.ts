import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useAuth } from '@/context/AuthContext';
import { computeProgress, guideSteps, guideStorageKey, parseRead } from '@/lib/adminGuide';

const fallback = new Map<string, string>();
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

function readRaw(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return fallback.get(key) ?? '';
  }
}

function writeRaw(key: string, raw: string) {
  try {
    if (raw) window.localStorage.setItem(key, raw);
    else window.localStorage.removeItem(key);
  } catch {
    if (raw) fallback.set(key, raw);
    else fallback.delete(key);
  }
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener('storage', cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', cb);
  };
}

export function useAdminGuide() {
  const { user, role } = useAuth();
  const key = guideStorageKey(user?.uid ?? '');
  const raw = useSyncExternalStore(subscribe, () => readRaw(key), () => '');
  const read = useMemo(() => parseRead(raw), [raw]);
  const steps = useMemo(() => guideSteps(role), [role]);
  const progress = useMemo(() => computeProgress(steps, read), [steps, read]);

  const setRead = useCallback((id: string, value: boolean) => {
    const next = parseRead(readRaw(key));
    if (value) next.add(id);
    else next.delete(id);
    writeRaw(key, next.size ? JSON.stringify([...next]) : '');
  }, [key]);

  const reset = useCallback(() => writeRaw(key, ''), [key]);

  return { steps, read, progress, markRead: (id: string) => setRead(id, true), unmarkRead: (id: string) => setRead(id, false), reset, ready: !!user };
}
