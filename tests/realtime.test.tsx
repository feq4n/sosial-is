import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { StaffMessage } from '@/types';

const h = vi.hoisted(() => {
  const channels: { cb?: (p: unknown) => void; status?: (s: string) => void; opts?: unknown }[] = [];
  const supabase = {
    channel: vi.fn(() => {
      const ch: { cb?: (p: unknown) => void; status?: (s: string) => void; opts?: unknown } = {};
      channels.push(ch);
      const api = {
        on: (_t: string, opts: unknown, cb: (p: unknown) => void) => { ch.opts = opts; ch.cb = cb; return api; },
        subscribe: (st: (s: string) => void) => { ch.status = st; st('SUBSCRIBED'); return api; },
      };
      return api;
    }),
    removeChannel: vi.fn(),
  };
  return { channels, supabase, listReplies: vi.fn(), sendReply: vi.fn(), markRead: vi.fn() };
});

vi.mock('@/lib/supabase', () => ({ isConfigured: true, supabase: h.supabase, NotConfiguredError: class extends Error {} }));
vi.mock('@/services/staffMessages', async (orig) => ({
  ...(await orig<typeof import('@/services/staffMessages')>()),
  listReplies: (...a: unknown[]) => h.listReplies(...a),
  sendReply: (...a: unknown[]) => h.sendReply(...a),
  markRepliesRead: (...a: unknown[]) => h.markRead(...a),
}));

import { ToastProvider } from '@/components/Toast';
import { StaffThread } from '@/components/StaffThread';
import { subscribeTable } from '@/lib/realtime';

const msg: StaffMessage = { id: 'm1', senderId: 'stu', recipientId: 'stf', subject: 'Sual', message: 'Salam', status: 'read', createdAt: '2026-11-01T10:00:00Z', senderName: 'Aysel', senderVerified: true, recipientName: 'Elnur' };

describe('subscribeTable', () => {
  beforeEach(() => { h.channels.length = 0; h.supabase.removeChannel.mockClear(); });

  it('eyni cədvəl/filtr üçün bir kanal bölüşülür və son abunə gedəndə bağlanır', () => {
    const a = vi.fn(); const b = vi.fn();
    const offA = subscribeTable({ table: 'staff_messages', filter: 'recipient_id=eq.1' }, a);
    const offB = subscribeTable({ table: 'staff_messages', filter: 'recipient_id=eq.1' }, b);
    expect(h.channels).toHaveLength(1);
    h.channels[0].cb?.({ eventType: 'INSERT', new: { id: 'x' }, old: {} });
    expect(a).toHaveBeenCalledOnce(); expect(b).toHaveBeenCalledOnce();
    offA(); expect(h.supabase.removeChannel).not.toHaveBeenCalled();
    offB(); expect(h.supabase.removeChannel).toHaveBeenCalledOnce();
  });

  it('bağlantı bərpa olunanda onResync çağırılır', () => {
    const resync = vi.fn();
    const off = subscribeTable({ table: 'events' }, vi.fn(), resync);
    expect(resync).not.toHaveBeenCalled();
    h.channels[0].status?.('SUBSCRIBED');
    expect(resync).toHaveBeenCalledOnce();
    off();
  });
});

describe('StaffThread', () => {
  beforeEach(() => { h.channels.length = 0; h.listReplies.mockReset(); h.sendReply.mockReset(); h.markRead.mockReset().mockResolvedValue(1); });
  const wrap = (m = msg) => render(<ToastProvider><StaffThread message={m} viewerId="stu" /></ToastProvider>);

  it('yeni cavab canlı gəlir və qarşı tərəfin cavabı oxundu işarələnir', async () => {
    h.listReplies.mockResolvedValue([]);
    wrap();
    await waitFor(() => expect(h.channels.length).toBeGreaterThan(0));
    act(() => h.channels[0].cb?.({ eventType: 'INSERT', old: {}, new: { id: 'r1', message_id: 'm1', author_id: 'stf', author_name: 'Elnur', body: 'Cavab budur', created_at: '2026-11-01T11:00:00Z' } }));
    expect(await screen.findByText('Cavab budur')).toBeInTheDocument();
    await waitFor(() => expect(h.markRead).toHaveBeenCalledWith('m1'));
  });

  it('öz cavabı göndərilir; qarşı tərəf oxuyanda «Göndərildi» → «Oxundu» dəyişir', async () => {
    h.listReplies.mockResolvedValue([]);
    h.sendReply.mockResolvedValue({ id: 'r2', messageId: 'm1', authorId: 'stu', authorName: 'Aysel', body: 'Təşəkkürlər', createdAt: '2026-11-01T12:00:00Z' });
    wrap();
    await userEvent.type(await screen.findByLabelText('Cavabınız'), 'Təşəkkürlər');
    await userEvent.click(screen.getByRole('button', { name: 'Cavab göndər' }));
    expect(await screen.findByText('Təşəkkürlər', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByTestId('reply-status')).toHaveTextContent('Göndərildi');
    act(() => h.channels[0].cb?.({ eventType: 'UPDATE', old: {}, new: { id: 'r2', message_id: 'm1', author_id: 'stu', body: 'Təşəkkürlər', created_at: '2026-11-01T12:00:00Z', read_at: '2026-11-01T12:01:00Z' } }));
    await waitFor(() => expect(screen.getByTestId('reply-status')).toHaveTextContent('Oxundu'));
  });

  it('qonaq mesajına cavab forması göstərilmir', async () => {
    h.listReplies.mockResolvedValue([]);
    wrap({ ...msg, senderId: undefined });
    expect(await screen.findByText(/hesabsız istifadəçi/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Cavabınız')).toBeNull();
  });
});
