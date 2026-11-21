import { isConfigured, supabase } from '@/lib/supabase';

/**
 * Supabase Realtime (postgres_changes) üçün ortaq abunəlik qatı.
 * Eyni (cədvəl, hadisə, filtr) üçün bir kanal açılır və bütün komponentlər onu bölüşür;
 * son abunə getdikdə kanal bağlanır. İcazələr serverdə RLS ilə yoxlanılır.
 */
export type RealtimeEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';
export interface RealtimeChange<T = Record<string, unknown>> {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new: T;
  old: Partial<T>;
}
export interface RealtimeOptions { table: string; event?: RealtimeEvent; filter?: string }
type Handler = (change: RealtimeChange) => void;

interface Hub {
  channel: ReturnType<typeof supabase.channel>;
  handlers: Set<Handler>;
  resync: Set<() => void>;
}

const hubs = new Map<string, Hub>();
let topicSeq = 0;
let visibilityBound = false;

function bindVisibility() {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  // Fon sekmədə brauzer WebSocket-i yavaşlada bilər: səhifəyə qayıdanda hamı yenidən yüklənir.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    hubs.forEach((h) => h.resync.forEach((fn) => fn()));
  });
}

export function subscribeTable(opts: RealtimeOptions, handler: Handler, onResync?: () => void): () => void {
  if (!isConfigured || typeof supabase?.channel !== 'function') return () => {};
  bindVisibility();

  const event = opts.event ?? '*';
  const key = `${opts.table}|${event}|${opts.filter ?? ''}`;
  let hub = hubs.get(key);

  if (!hub) {
    const handlers = new Set<Handler>();
    const resync = new Set<() => void>();
    let subscribedOnce = false;
    const channel = supabase
      .channel(`rt-${++topicSeq}`)
      .on(
        'postgres_changes' as never,
        { event, schema: 'public', table: opts.table, ...(opts.filter ? { filter: opts.filter } : {}) } as never,
        ((payload: { eventType: RealtimeChange['eventType']; new: Record<string, unknown>; old: Record<string, unknown> }) => {
          const change: RealtimeChange = { eventType: payload.eventType, new: payload.new ?? {}, old: payload.old ?? {} };
          handlers.forEach((h) => h(change));
        }) as never,
      )
      .subscribe((status: string) => {
        if (status !== 'SUBSCRIBED') return;
        // Bağlantı kəsilib bərpa olunubsa, itirilmiş hadisələr üçün məlumat yenidən yüklənir.
        if (subscribedOnce) resync.forEach((fn) => fn());
        subscribedOnce = true;
      });
    hub = { channel, handlers, resync };
    hubs.set(key, hub);
  }

  hub.handlers.add(handler);
  if (onResync) hub.resync.add(onResync);

  const current = hub;
  return () => {
    current.handlers.delete(handler);
    if (onResync) current.resync.delete(onResync);
    if (current.handlers.size === 0 && hubs.get(key) === current) {
      hubs.delete(key);
      void supabase.removeChannel(current.channel);
    }
  };
}
