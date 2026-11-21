import { supabase } from '@/lib/supabase';
import type { NotificationItem, NotificationPrefs, StoredNotificationKind } from '@/types';
import type { PushKeys } from '@/lib/push';
import { iso, need, unwrap } from './db';

/** Daimi bildirişlər (public.notifications). Yalnız sahibi oxuyur; yazmanı tətiklər edir. */

const KINDS: readonly StoredNotificationKind[] = ['message', 'reply', 'message_read', 'form', 'schedule', 'system'];
export const STORED_PREFIX = 'n-';
export const isStoredKey = (key: string) => key.startsWith(STORED_PREFIX);
const idOf = (key: string) => key.slice(STORED_PREFIX.length);

interface Row { id: string; kind: string; title: string; body: string | null; href: string | null; created_at: string; read_at: string | null }

export function notificationFromRow(r: Row): NotificationItem {
  const kind = (KINDS as readonly string[]).includes(r.kind) ? (r.kind as StoredNotificationKind) : 'system';
  const href = typeof r.href === 'string' && r.href.startsWith('/') && !r.href.startsWith('//') ? r.href : '/dashboard/notifications';
  return { key: `${STORED_PREFIX}${r.id}`, kind, title: String(r.title ?? ''), text: String(r.body ?? ''), href, date: iso(r.created_at, new Date().toISOString()), read: !!r.read_at };
}

export async function listStoredNotifications(limit = 50): Promise<NotificationItem[]> {
  need();
  const rows = unwrap(await supabase.from('notifications').select('id,kind,title,body,href,created_at,read_at').order('created_at', { ascending: false }).limit(limit)) as Row[];
  return rows.map(notificationFromRow);
}

export async function markStoredRead(keys: string[]): Promise<void> {
  need();
  const ids = keys.filter(isStoredKey).map(idOf);
  if (!ids.length) return;
  unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids).is('read_at', null));
}

export async function markAllStoredRead(): Promise<void> {
  need();
  unwrap(await supabase.rpc('mark_all_notifications_read'));
}

// ---- Seçimlər (push / e-poçt)
export async function getPrefs(): Promise<NotificationPrefs> {
  need();
  const rows = unwrap(await supabase.from('notification_prefs').select('push_on,email_on').limit(1)) as { push_on: boolean; email_on: boolean }[];
  return { push: rows[0]?.push_on ?? true, email: rows[0]?.email_on ?? true };
}

export async function savePrefs(uid: string, p: Partial<NotificationPrefs>): Promise<void> {
  need();
  const cur = await getPrefs();
  const next = { push_on: p.push ?? cur.push, email_on: p.email ?? cur.email };
  unwrap(await supabase.from('notification_prefs').upsert({ user_id: uid, ...next }, { onConflict: 'user_id' }));
}

// ---- Push abunəlikləri
export async function savePushSubscription(k: PushKeys, userAgent = ''): Promise<void> {
  need();
  unwrap(await supabase.from('push_subscriptions').upsert(
    { endpoint: k.endpoint, p256dh: k.p256dh, auth: k.auth, user_agent: userAgent.slice(0, 300) },
    { onConflict: 'endpoint', ignoreDuplicates: true },
  ));
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
  need();
  unwrap(await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint));
}

/** Serverdən özünə test bildirişi (trigger -> webhook -> push zəncirini yoxlayır). */
export async function sendTestNotification(): Promise<void> {
  need();
  unwrap(await supabase.rpc('send_test_notification'));
}
