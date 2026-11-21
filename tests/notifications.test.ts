import { describe, expect, it } from 'vitest';
import { isStoredKey, notificationFromRow } from '@/services/notifications';
import { urlBase64ToUint8Array } from '@/lib/push';

describe('notificationFromRow', () => {
  const base = { id: 'abc', kind: 'reply', title: 'Yeni cavab', body: 'Salam', href: '/dashboard/messages', created_at: '2026-11-20T10:00:00Z', read_at: null };
  it('sətri bildiriş elementinə çevirir', () => {
    expect(notificationFromRow(base)).toMatchObject({ key: 'n-abc', kind: 'reply', title: 'Yeni cavab', text: 'Salam', href: '/dashboard/messages', read: false });
    expect(notificationFromRow({ ...base, read_at: '2026-11-20T11:00:00Z' }).read).toBe(true);
  });
  it('naməlum növ "system"-ə, xarici/boş href bildiriş səhifəsinə düşür', () => {
    expect(notificationFromRow({ ...base, kind: 'weird' }).kind).toBe('system');
    expect(notificationFromRow({ ...base, href: 'https://evil.example' }).href).toBe('/dashboard/notifications');
    expect(notificationFromRow({ ...base, href: '//evil.example' }).href).toBe('/dashboard/notifications');
    expect(notificationFromRow({ ...base, href: null, body: null }).text).toBe('');
  });
  it('isStoredKey daimi və törədilmiş açarları ayırır', () => {
    expect(isStoredKey('n-abc')).toBe(true);
    expect(isStoredKey('a-1')).toBe(false);
    expect(isStoredKey('e-1')).toBe(false);
  });
});

describe('urlBase64ToUint8Array', () => {
  it('base64url açarı baytlara çevirir', () => {
    expect(Array.from(urlBase64ToUint8Array('AQID'))).toEqual([1, 2, 3]);
    expect(Array.from(urlBase64ToUint8Array('-_8'))).toEqual([251, 255]);
  });
});
