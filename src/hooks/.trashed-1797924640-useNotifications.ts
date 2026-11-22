import { useCallback, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { announcementsApi, eventsApi } from '@/services/content';
import { listReadKeys, markRead } from '@/services/personal';
import { isStoredKey, listStoredNotifications, markAllStoredRead, markStoredRead } from '@/services/notifications';
import { useAsync } from './useAsync';
import { useRealtime } from './useRealtime';
import type { NotificationItem } from '@/types';

/**
 * Bildirişlər iki mənbədən birləşir: (1) elan və tədbirlərdən törədilənlər (oxunma vəziyyəti saved reads-də),
 * (2) daimi `notifications` cədvəli (mesaj, cavab, form və s.; oxunma vəziyyəti sətirin özündə).
 */
export function useNotifications() {
  const { user } = useAuth();
  const src = useAsync(async () => {
    if (!user) return { items: [] as NotificationItem[] };
    const [ann, ev, reads, stored] = await Promise.all([
      announcementsApi.list(), eventsApi.list(), listReadKeys(user.uid),
      listStoredNotifications().catch(() => [] as NotificationItem[]),
    ]);
    const now = new Date();
    const soon = new Date(now.getTime() + 3 * 864e5).toISOString();
    const monthAgo = new Date(now.getTime() - 30 * 864e5).toISOString();
    const items: NotificationItem[] = [
      ...ann.filter((a) => a.createdAt >= monthAgo).map((a) => ({ key: `a-${a.id}`, kind: 'announcement' as const, title: a.title, text: a.summary, href: `/announcements/${a.id}`, date: a.createdAt, read: reads.has(`a-${a.id}`) })),
      ...ev.filter((e) => e.startsAt >= now.toISOString() && e.startsAt <= soon).map((e) => ({ key: `e-${e.id}`, kind: 'event' as const, title: `Tezliklə: ${e.title}`, text: e.location, href: `/events/${e.id}`, date: e.startsAt, read: reads.has(`e-${e.id}`) })),
      ...stored,
    ].sort((a, b) => b.date.localeCompare(a.date));
    return { items };
  }, [user?.uid]);

  // Yeni elan / tədbir dərhal bildiriş kimi görünür.
  useRealtime({ table: 'announcements', enabled: !!user }, src.refresh, src.refresh);
  useRealtime({ table: 'events', enabled: !!user }, src.refresh, src.refresh);
  useRealtime({ table: 'notifications', filter: user ? `user_id=eq.${user.uid}` : undefined, enabled: !!user }, src.refresh, src.refresh);

  const items = useMemo(() => src.data?.items ?? [], [src.data]);
  const unread = useMemo(() => items.filter((i) => !i.read).length, [items]);

  const read = useCallback(async (keys: string[]) => {
    if (!user || !keys.length) return;
    src.setData((p) => ({ items: (p?.items ?? []).map((i) => (keys.includes(i.key) ? { ...i, read: true } : i)) }));
    try {
      const derived = keys.filter((k) => !isStoredKey(k));
      await Promise.all([
        derived.length ? markRead(user.uid, derived) : Promise.resolve(),
        keys.some(isStoredKey) ? markStoredRead(keys) : Promise.resolve(),
      ]);
    } catch { src.reload(); }
  }, [user, src]);

  /** Hamısını oxunmuş et: daimi bildirişlər bir RPC ilə, törədilmişlər açar siyahısı ilə. */
  const readAll = useCallback(async () => {
    if (!user) return;
    const derived = items.filter((i) => !i.read && !isStoredKey(i.key)).map((i) => i.key);
    src.setData((p) => ({ items: (p?.items ?? []).map((i) => ({ ...i, read: true })) }));
    try {
      await Promise.all([markAllStoredRead(), derived.length ? markRead(user.uid, derived) : Promise.resolve()]);
    } catch { src.reload(); }
  }, [user, items, src]);

  return { items, unread, loading: src.loading, error: src.error, reload: src.reload, markRead: read, markAllRead: readAll };
}
