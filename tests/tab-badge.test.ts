import { afterEach, describe, expect, it } from 'vitest';
import { clearTitleBadge, setTitleBadge, stripBadge, withBadge } from '@/lib/tabBadge';

describe('sekmə başlığı nişanı', () => {
  afterEach(() => { clearTitleBadge(); document.title = ''; });

  it('withBadge / stripBadge', () => {
    expect(withBadge('Sosial İş', 3)).toBe('(3) Sosial İş');
    expect(withBadge('(3) Sosial İş', 5)).toBe('(5) Sosial İş');
    expect(withBadge('Sosial İş', 0)).toBe('Sosial İş');
    expect(withBadge('Sosial İş', 150)).toBe('(99+) Sosial İş');
    expect(stripBadge('(12) Mesajlar · Sosial İş')).toBe('Mesajlar · Sosial İş');
  });

  it('say başlığa yazılır və səhifə başlığı dəyişəndə qorunur', async () => {
    document.title = 'Ana səhifə';
    setTitleBadge(2);
    expect(document.title).toBe('(2) Ana səhifə');
    document.title = 'Mesajlar · Sosial İş';
    await new Promise((r) => setTimeout(r, 0));
    expect(document.title).toBe('(2) Mesajlar · Sosial İş');
    clearTitleBadge();
    expect(document.title).toBe('Mesajlar · Sosial İş');
  });
});
