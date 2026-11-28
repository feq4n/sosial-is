import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const h = vi.hoisted(() => {
  const db = { result: { data: null as unknown, error: null as unknown }, calls: [] as [string, unknown[]][] };
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'order', 'range', 'limit', 'delete', 'gt']) builder[m] = (...a: unknown[]) => { db.calls.push([m, a]); return builder; };
  builder.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(db.result).then(res, rej);
  const profile = { value: { uid: 'u1', firstName: 'Fəqan', lastName: 'Gəraylı', email: 'a@b.az', role: 'student', identityLocked: true, specialty: 'KŞATS', group: 'KŞATS25/01SB' } as Record<string, unknown> };
  return {
    db, profile,
    supabase: { from: (t: string) => { db.calls.push(['from', [t]]); return builder; }, rpc: (n: string, a: unknown) => { db.calls.push(['rpc', [n, a]]); return builder; } },
  };
});

vi.mock('@/lib/supabase', () => ({ isConfigured: true, supabase: h.supabase, NotConfiguredError: class extends Error {} }));
vi.mock('@/context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({
    profile: h.profile.value, user: { uid: 'u1', email: 'a@b.az' }, role: 'student', configured: true,
    updateProfile: vi.fn(), resetPassword: vi.fn(),
  }),
}));
vi.mock('@/components/Turnstile', () => ({
  Turnstile: () => null,
  useCaptcha: () => ({ token: null, missing: false, setToken: vi.fn(), reset: vi.fn(), resetSignal: 0 }),
  CAPTCHA_REQUIRED_MESSAGE: 'captcha',
}));

import { clearRosterAttempts, listRoster, listRosterAttempts, releaseRosterEntry, rosterStats, updateRosterEntry } from '@/services/roster';
import Profile from '@/pages/dashboard/Profile';
import { ToastProvider } from '@/components/Toast';
import { friendlyError } from '@/utils/errors';

const called = (m: string) => h.db.calls.filter(([n]) => n === m).map(([, a]) => a);

beforeEach(() => { h.db.calls.length = 0; h.db.result = { data: null, error: null }; });

describe('roster servisi', () => {
  it('siyahını camelCase-ə çevirir və səhifələyir', async () => {
    h.db.result = { data: [{ id: 1, full_name: 'Gəraylı Fəqan Elşən', group_code: 'KŞATS25-01SB', email: null, listed: true, claimed_by: 'u1', claimed_at: '2026-11-27T10:00:00Z' }], error: null };
    const rows = await listRoster();
    expect(rows).toEqual([{ id: 1, fullName: 'Gəraylı Fəqan Elşən', groupCode: 'KŞATS25-01SB', email: null, listed: true, claimedBy: 'u1', claimedAt: '2026-11-27T10:00:00Z' }]);
    expect(called('range')).toEqual([[0, 999]]);
  });

  it('statistikanı RPC ilə alır və rəqəmə çevirir', async () => {
    h.db.result = { data: [{ group_code: 'Sİ26-01SB', total: '30', registered: 12 }], error: null };
    expect(await rosterStats()).toEqual([{ groupCode: 'Sİ26-01SB', total: 30, registered: 12 }]);
    expect(called('rpc')).toEqual([['admin_roster_stats', undefined]]);
  });

  it('azad etmə və düzəliş doğru RPC parametrləri ilə çağırılır', async () => {
    await releaseRosterEntry(7);
    await updateRosterEntry(7, { fullName: 'Ad Soyad', groupCode: 'X1', email: '' });
    expect(called('rpc')).toEqual([
      ['admin_roster_release', { p_id: 7 }],
      ['admin_roster_update', { p_id: 7, p_full_name: 'Ad Soyad', p_group_code: 'X1', p_email: '' }],
    ]);
  });

  it('cəhdləri oxuyur və jurnalı təmizləyir; DB xətası atılır', async () => {
    h.db.result = { data: [{ id: 3, created_at: '2026-11-27T10:00:00Z', first_name: 'A', last_name: 'B', group_code: 'Q', email: 'a@b.az' }], error: null };
    expect(await listRosterAttempts()).toEqual([{ id: 3, createdAt: '2026-11-27T10:00:00Z', firstName: 'A', lastName: 'B', groupCode: 'Q', email: 'a@b.az' }]);
    await clearRosterAttempts();
    expect(called('delete')).toHaveLength(1);
    h.db.result = { data: null, error: { code: '42501', message: 'admin-only' } };
    await expect(rosterStats()).rejects.toMatchObject({ message: 'admin-only' });
  });
});

describe('xəta mesajları', () => {
  it('identity-locked və roster xətaları aydın göstərilir', () => {
    expect(friendlyError({ message: 'identity-locked' })).toMatch(/şöbəyə müraciət/);
    expect(friendlyError({ message: 'roster-not-found' })).toMatch(/tapılmadı/);
  });
});

describe('Profil kilidi', () => {
  it('kilidli tələbədə ad, soyad, qrup dəyişdirilə bilmir və saxla düyməsi yoxdur', () => {
    h.profile.value = { ...h.profile.value, identityLocked: true };
    render(<MemoryRouter><ToastProvider><Profile /></ToastProvider></MemoryRouter>);
    expect(screen.getByLabelText('Ad')).toHaveProperty('readOnly', true);
    expect(screen.getByLabelText('Soyad')).toHaveProperty('readOnly', true);
    expect(screen.getByLabelText('İxtisas')).toHaveProperty('disabled', true);
    expect(screen.getByLabelText('Qrup')).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: 'Dəyişiklikləri saxla' })).toBeNull();
    expect(screen.getByText(/rəsmi tələbə siyahısı ilə bağlıdır/)).toBeTruthy();
  });

  it('kilidsiz hesabda sahələr redaktə olunur', () => {
    h.profile.value = { ...h.profile.value, identityLocked: false };
    render(<MemoryRouter><ToastProvider><Profile /></ToastProvider></MemoryRouter>);
    expect(screen.getByLabelText('Ad')).toHaveProperty('readOnly', false);
    expect(screen.getByRole('button', { name: 'Dəyişiklikləri saxla' })).toBeTruthy();
  });
});
