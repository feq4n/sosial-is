import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const state = { results: {} as Record<string, { data: unknown; error: unknown }>, calls: [] as [string, string, unknown[]][] };
  const from = (table: string) => {
    const b: Record<string, unknown> = {};
    let eqId = '';
    for (const m of ['select', 'order', 'limit', 'in', 'eq']) b[m] = (...a: unknown[]) => { state.calls.push([table, m, a]); if (m === 'eq') eqId = String(a[1]); return b; };
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(state.results[`${table}:${eqId}`] ?? state.results[table] ?? { data: [], error: null }).then(res, rej);
    return b;
  };
  return { state, supabase: { from, auth: {} } };
});
vi.mock('@/lib/supabase', () => ({ isConfigured: true, supabase: h.supabase, NotConfiguredError: class extends Error {} }));

import { diffForVersion, listConfigHistory } from '@/services/siteConfig';
import { configToRows, normalizeConfig } from '@/lib/siteConfig';

beforeEach(() => { h.state.results = {}; h.state.calls = []; });

describe('listConfigHistory: müəllif', () => {
  it('created_by profil adına çevrilir; silinmiş hesab “Naməlum”', async () => {
    h.state.results.site_config_history = { error: null, data: [
      { id: 'v2', created_at: '2026-11-30T10:00:00Z', created_by: 'u1', note: '', changed_keys: ['theme', 'yox'] },
      { id: 'v1', created_at: '2026-11-29T10:00:00Z', created_by: null, note: 'x', changed_keys: ['texts'] },
    ] };
    h.state.results.profiles = { error: null, data: [{ id: 'u1', first_name: 'Fəqan', last_name: 'Gəraylı', email: 'f@x.az' }] };
    const list = await listConfigHistory();
    expect(list.map((v) => v.author)).toEqual(['Fəqan Gəraylı', 'Naməlum']);
    expect(list[0].changedKeys).toEqual(['theme']);
    expect(h.state.calls.find(([t, m]) => t === 'profiles' && m === 'in')?.[2]).toEqual(['id', ['u1']]);
  });

  it('profil sorğusu uğursuz olsa tarixçə yenə də qayıdır', async () => {
    h.state.results.site_config_history = { error: null, data: [{ id: 'v1', created_at: '2026-11-29T10:00:00Z', created_by: 'u1', note: '', changed_keys: ['theme'] }] };
    h.state.results.profiles = { data: null, error: { message: 'denied' } };
    const list = await listConfigHistory();
    expect(list).toHaveLength(1);
    expect(list[0].author).toBe('Naməlum');
  });
});

describe('diffForVersion', () => {
  const snap = (brand: string) => configToRows(normalizeConfig({ theme: { light: { brand } } }));
  it('snapshot → növbəti saxlamanın snapshot-ı', async () => {
    h.state.results['site_config_history:a'] = { error: null, data: [{ snapshot: snap('#112233') }] };
    h.state.results['site_config_history:b'] = { error: null, data: [{ snapshot: snap('#445566') }] };
    expect(await diffForVersion('a', 'b')).toEqual([{ key: 'theme', label: 'Rəng (açıq rejim): Əsas rəng (düymələr, keçidlər)', from: '#112233', to: '#445566' }]);
  });
  it('olmayan versiya xəta verir', async () => {
    h.state.results['site_config_history:zz'] = { error: null, data: [] };
    await expect(diffForVersion('zz', null)).rejects.toThrow('history-not-found');
  });
});
