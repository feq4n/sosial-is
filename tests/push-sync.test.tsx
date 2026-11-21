import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({
  uid: 'u1' as string | undefined,
  enablePush: vi.fn(), save: vi.fn(), prefs: vi.fn(), supported: true,
}));

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: h.uid ? { uid: h.uid } : null }) }));
vi.mock('@/lib/supabase', () => ({ isConfigured: true, supabase: {} }));
vi.mock('@/lib/push', () => ({ VAPID_PUBLIC_KEY: 'pub', pushSupported: () => h.supported, enablePush: () => h.enablePush() }));
vi.mock('@/services/notifications', () => ({ getPrefs: () => h.prefs(), savePushSubscription: (...a: unknown[]) => h.save(...a) }));

import { usePushSync } from '@/hooks/usePushSync';

const keys = { endpoint: 'https://push.example/1', p256dh: 'k'.repeat(30), auth: 'a'.repeat(12) };

beforeEach(() => {
  h.uid = 'u1'; h.supported = true;
  h.enablePush.mockReset().mockResolvedValue(keys); h.save.mockReset().mockResolvedValue(undefined); h.prefs.mockReset().mockResolvedValue({ push: true, email: true });
  vi.stubGlobal('Notification', { permission: 'granted' });
});

describe('usePushSync', () => {
  it('icazə verilibsə, giriş edən hesaba bu cihazın abunəsi yazılır', async () => {
    renderHook(() => usePushSync());
    await waitFor(() => expect(h.save).toHaveBeenCalledWith(keys, expect.any(String)));
  });

  it('hesab dəyişəndə yeni hesab üçün yenidən yazılır', async () => {
    const { rerender } = renderHook(() => usePushSync());
    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(1));
    h.uid = 'u2'; rerender();
    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(2));
  });

  it('istifadəçi push-u söndürübsə, icazə olsa da abunə yazılmır', async () => {
    h.prefs.mockResolvedValue({ push: false, email: true });
    renderHook(() => usePushSync());
    await waitFor(() => expect(h.prefs).toHaveBeenCalled());
    expect(h.save).not.toHaveBeenCalled();
  });

  it('icazə verilməyibsə və ya giriş yoxdursa heç nə etmir', async () => {
    vi.stubGlobal('Notification', { permission: 'default' });
    renderHook(() => usePushSync());
    h.uid = undefined; renderHook(() => usePushSync());
    await new Promise((r) => setTimeout(r, 10));
    expect(h.enablePush).not.toHaveBeenCalled();
    expect(h.save).not.toHaveBeenCalled();
  });
});
