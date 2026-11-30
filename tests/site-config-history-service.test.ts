import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const state = { results: {} as Record<string, { data: unknown; error: unknown }>, calls: [] as [string, string, unknown[]][] };
  const from = (table: string) => {
    const b: Record<string, unknown> = {};
    let eqId = '';
    for (const m of ['select', 'order', 'limit', 'in', 'eq', 'insert', 'update']) b[m] = (...a: unknown[]) => { state.calls.push([table, m, a]); if (m === 'eq') eqId = String(a[1]); return b; };
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(state.results[`${table}:${eqId}`] ?? state.results[table] ?? { data: [], error: null }).then(res, rej);
    return b;
  };
  const rpc = (name: string, args: unknown) => {
    state.calls.push(['rpc', name, [args]]);
    return { then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(state.results[`rpc:${name}`] ?? { data: null, error: null }).then(res, rej) };
  };
  return { state, supabase: { from, rpc, auth: {} } };
});
vi.mock('@/lib/supabase', () => ({ isConfigured: true, supabase: h.supabase, NotConfiguredError: class extends Error {} }));

import { createPreviewLink, diffForVersion, fetchPreviewConfig, getSavedConfig, listAuditLog, listConfigHistory, restoreConfigVersion, saveSiteConfig } from '@/services/siteConfig';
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

const UUID = '8f14e45f-ceea-467f-a0e6-1f6b0a9a3c11';

describe('listAuditLog', () => {
  it('müəllif adı, hərəkət və naməlum hərəkət “update”ə düşür', async () => {
    h.state.results.admin_audit_log = { error: null, data: [
      { id: 7, created_at: '2026-11-30T09:00:00Z', actor_id: 'u1', action: 'delete', entity: 'Elan', summary: 'Köhnə' },
      { id: 6, created_at: '2026-11-30T08:00:00Z', actor_id: null, action: 'zzz', entity: 'Material', summary: 'X' },
    ] };
    h.state.results.profiles = { error: null, data: [{ id: 'u1', first_name: 'Fəqan', last_name: 'Gəraylı', email: 'f@x.az' }] };
    const list = await listAuditLog();
    expect(list.map((e) => [e.id, e.action, e.author])).toEqual([['7', 'delete', 'Fəqan Gəraylı'], ['6', 'update', 'Naməlum']]);
    expect(h.state.calls.find(([t, m]) => t === 'admin_audit_log' && m === 'limit')?.[2]).toEqual([200]);
  });
});

describe('önizləmə linki', () => {
  it('qaralama normallaşdırılıb yazılır, link id ilə qurulur', async () => {
    h.state.results.site_config_previews = { error: null, data: [{ id: UUID }] };
    const draft = normalizeConfig({ theme: { light: { brand: '#112233' } } });
    const url = await createPreviewLink(draft);
    expect(url).toBe(`${window.location.origin}/?preview=${UUID}`);
    const ins = h.state.calls.find(([t, m]) => t === 'site_config_previews' && m === 'insert')![2][0] as { snapshot: { theme: { light: { brand: string } } } };
    expect(ins.snapshot.theme.light.brand).toBe('#112233');
  });
  it('id qaytarılmasa xəta atır', async () => {
    h.state.results.site_config_previews = { error: null, data: [] };
    await expect(createPreviewLink(normalizeConfig({}))).rejects.toThrow('preview-failed');
  });
  it('fetchPreviewConfig: yanlış id sorğu atmır, düzgün id snapshot-ı normallaşdırır, vaxtı bitmiş null verir', async () => {
    expect(await fetchPreviewConfig('not-a-uuid')).toBeNull();
    expect(h.state.calls.some(([, m]) => m === 'get_site_preview')).toBe(false);
    h.state.results['rpc:get_site_preview'] = { error: null, data: configToRows(normalizeConfig({ texts: { 'home.hero.login': 'Giriş' } })) };
    expect((await fetchPreviewConfig(UUID))?.texts['home.hero.login']).toBe('Giriş');
    expect(h.state.calls.find(([t, n]) => t === 'rpc' && n === 'get_site_preview')?.[2]).toEqual([{ p_id: UUID }]);
    h.state.results['rpc:get_site_preview'] = { error: null, data: null };
    expect(await fetchPreviewConfig(UUID)).toBeNull();
  });
});

describe('seçmə bərpa', () => {
  it('yalnız seçilmiş bölmə köhnə versiyadan götürülür, qalanı hazırkı qalır; yalnız dəyişən sətir yazılır', async () => {
    const old = configToRows(normalizeConfig({ theme: { light: { brand: '#112233' } }, texts: { 'home.hero.login': 'Köhnə mətn' } }));
    h.state.results['site_config_history:old'] = { error: null, data: [{ snapshot: old }] };
    h.state.results.site_config = { error: null, data: [{ key: 'theme' }] };
    // hazırkı vəziyyəti bazadan yüklənmiş kimi normallaşdır (yükləmə sonrası real vəziyyət), sonra yalnız bərpanı izlə
    await saveSiteConfig(normalizeConfig({}));
    h.state.calls = [];
    const res = await restoreConfigVersion('old', '29 noyabr', ['theme']);
    expect(res.historySaved).toBe(true);
    expect(getSavedConfig().theme.light.brand).toBe('#112233');
    expect(getSavedConfig().texts['home.hero.login']).toBeUndefined();
    const keys = h.state.calls.filter(([t, m]) => t === 'site_config' && m === 'eq').map(([, , a]) => a[1]);
    expect(keys).toEqual(['theme']);
    const hist = h.state.calls.filter(([t, m]) => t === 'site_config_history' && m === 'insert').at(-1)![2][0] as { note: string; changed_keys: string[] };
    expect(hist.note).toBe('Bərpa (Rənglər və şrift): 29 noyabr');
    expect(hist.changed_keys).toEqual(['theme']);
  });
});
