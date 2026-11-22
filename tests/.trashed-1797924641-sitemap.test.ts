import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildSitemap, fetchRows, fileDate, latest, readRouteSources } from '../scripts/seo-sitemap.mjs';
import { ROUTE_META } from '../scripts/seo-routes.mjs';

const ID1 = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const mods = (xml: string) => [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);

describe('buildSitemap', () => {
  const base = { siteUrl: 'https://sosial-is.info', routes: ['/', '/announcements', '/about'], routeMeta: ROUTE_META, lastmodFor: (r: string) => (r === '/about' ? '2026-01-02' : '2026-03-04') };

  it('elan detal səhifələri əlavə olunur, lastmod elanın real yaranma tarixidir', () => {
    const xml = buildSitemap({ ...base, announcements: [{ id: ID1, created_at: '2026-10-05T09:00:00Z' }, { id: ID2, created_at: '2026-11-01T23:30:00+00:00' }] });
    expect(locs(xml)).toEqual(['https://sosial-is.info/', 'https://sosial-is.info/announcements', 'https://sosial-is.info/about', `https://sosial-is.info/announcements/${ID1}`, `https://sosial-is.info/announcements/${ID2}`]);
    expect(mods(xml)).toEqual(['2026-03-04', '2026-03-04', '2026-01-02', '2026-10-05', '2026-11-01']);
  });

  it('statik səhifələrin lastmod dəyəri hər səhifə üçün ayrıdır', () => {
    const xml = buildSitemap(base);
    expect(mods(xml)).toEqual(['2026-03-04', '2026-03-04', '2026-01-02']);
  });

  it('etibarsız id və ya tarix atılır/əvəz olunur', () => {
    const xml = buildSitemap({ ...base, announcements: [{ id: 'x"><script>', created_at: '2026-10-05' }, { id: ID1, created_at: 'pis' }] });
    expect(locs(xml)).toHaveLength(4);
    expect(xml).not.toContain('<script>');
    expect(mods(xml)[3]).toBe('2026-03-04');
  });

  it('hər giriş changefreq və priority daşıyır', () => {
    const xml = buildSitemap({ ...base, announcements: [{ id: ID1, created_at: '2026-10-05' }] });
    expect([...xml.matchAll(/<changefreq>/g)]).toHaveLength(4);
    expect([...xml.matchAll(/<priority>/g)]).toHaveLength(4);
  });
});

describe('köməkçilər', () => {
  it('latest ən yeni tarixi seçir, boşları atır', () => {
    expect(latest([null, '2026-01-01', undefined, '2026-05-05'])).toBe('2026-05-05');
    expect(latest([null])).toBeNull();
  });

  it('readRouteSources marşrutu səhifə faylı ilə əlaqələndirir', () => {
    const map = readRouteSources('src/routes/AppRoutes.tsx');
    expect(map['/announcements']).toBe('src/pages/public/Announcements.tsx');
    expect(map['/schedule']).toBe('src/pages/public/Schedule.tsx');
    expect(map['/']).toBe('src/pages/public/Home.tsx');
  });

  it('fileDate git olmayan qovluqda fayl dəyişmə tarixinə keçir', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seo-'));
    mkdirSync(join(dir, 'a'));
    writeFileSync(join(dir, 'a/page.tsx'), 'x');
    expect(fileDate('a/page.tsx', dir)).toBe(new Date().toISOString().slice(0, 10));
    expect(fileDate('a/yoxdur.tsx', dir)).toBeNull();
  });

  it('fileDate git tarixçəsindən commit tarixini oxuyur', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seo-git-'));
    writeFileSync(join(dir, 'p.tsx'), 'x');
    const env = { ...process.env, GIT_AUTHOR_DATE: '2025-02-03T10:00:00Z', GIT_COMMITTER_DATE: '2025-02-03T10:00:00Z', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
    execFileSync('git', ['init', '-q'], { cwd: dir, env });
    execFileSync('git', ['add', '.'], { cwd: dir, env });
    execFileSync('git', ['commit', '-q', '-m', 'x'], { cwd: dir, env });
    expect(fileDate('p.tsx', dir)).toBe('2025-02-03');
  });
});

describe('fetchRows', () => {
  const env = { VITE_SUPABASE_URL: 'https://proj.supabase.co/', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' };

  it('konfiqurasiya yoxdursa null qaytarır və şəbəkəyə çıxmır', async () => {
    const f = vi.fn();
    expect(await fetchRows('announcements', {}, f as never)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it('publishable açarla oxuyur', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify([{ id: ID1 }]), { status: 200 }));
    expect(await fetchRows('announcements?select=id', env, f as never)).toEqual([{ id: ID1 }]);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://proj.supabase.co/rest/v1/announcements?select=id');
    expect((init.headers as Record<string, string>).apikey).toBe('sb_publishable_x');
  });

  it('xəta və ya şəbəkə problemində null qaytarır (build düşmür)', async () => {
    expect(await fetchRows('a', env, (async () => new Response('x', { status: 500 })) as never)).toBeNull();
    expect(await fetchRows('a', env, (async () => { throw new Error('net'); }) as never)).toBeNull();
    expect(await fetchRows('a', env, (async () => new Response('{}', { status: 200 })) as never)).toBeNull();
  });
});

describe('generate-seo və build', () => {
  it('build skripti vite build-dən əvvəl həmişə generate-seo işlədir', async () => {
    const { readFileSync } = await import('node:fs');
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts.build).toBe('node scripts/generate-seo.mjs && vite build');
  });
});
