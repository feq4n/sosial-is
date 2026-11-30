import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { GET } from '../api/seo';

const INDEX = readFileSync('index.html', 'utf8');
const ID = '8f14e45f-ceea-467f-a0e6-1f6b0a9a3c11';

function stubFetch(routes: { seo?: unknown; announcement?: unknown; indexStatus?: number }) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: URL | string) => {
    const u = String(input);
    calls.push(u);
    if (u.endsWith('/index.html')) return new Response(INDEX, { status: routes.indexStatus ?? 200 });
    if (u.includes('/rest/v1/site_config')) return Response.json(routes.seo ? [{ value: routes.seo }] : []);
    if (u.includes('/rest/v1/announcements')) return Response.json(routes.announcement ? [routes.announcement] : []);
    return new Response('x', { status: 500 });
  }));
  return calls;
}
const call = (path: string) => GET(new Request(`https://sosial-is.info/api/seo?path=${encodeURIComponent(path)}`));
const meta = (html: string, re: RegExp) => re.exec(html)?.[1];

beforeEach(() => { vi.resetModules(); process.env.SUPABASE_URL = 'https://x.supabase.co'; process.env.SUPABASE_ANON_KEY = 'sb_publishable_x'; });
afterEach(() => { vi.unstubAllGlobals(); });

describe('api/seo (bot üçün statik meta)', () => {
  it('admin SEO tənzimləməsi başlığı, təsviri və şəkli əvəz edir', async () => {
    stubFetch({ seo: { ogImageUrl: 'https://x.supabase.co/og.png', pages: { events: { title: 'Tədbirlər 2026', description: 'Yaxın tədbirlər', image: '' } } } });
    // modul keşi: hər testdə təzə import
    const { GET: fresh } = await import('../api/seo');
    const html = await (await fresh(new Request('https://sosial-is.info/api/seo?path=/events'))).text();
    expect(meta(html, /<title>([^<]*)<\/title>/)).toBe('Tədbirlər 2026');
    expect(meta(html, /property="og:description" content="([^"]*)"/)).toBe('Yaxın tədbirlər');
    expect(meta(html, /property="og:image" content="([^"]*)"/)).toBe('https://x.supabase.co/og.png');
    expect(meta(html, /rel="canonical" href="([^"]*)"/)).toBe('https://sosial-is.info/events');
    expect(meta(html, /property="og:url" content="([^"]*)"/)).toBe('https://sosial-is.info/events');
  });

  it('tənzimləmə yoxdursa səhifə adı + sayt adı yazılır, ana səhifə dəyişmir', async () => {
    stubFetch({});
    const { GET: fresh } = await import('../api/seo');
    const ev = await (await fresh(new Request('https://sosial-is.info/api/seo?path=/schedule'))).text();
    expect(meta(ev, /<title>([^<]*)<\/title>/)).toBe('Dərs cədvəli · Sosial İş');
    const home = await (await fresh(new Request('https://sosial-is.info/api/seo?path=/'))).text();
    expect(meta(home, /<title>([^<]*)<\/title>/)).toBe('Sosial İş');
  });

  it('elan detalı: başlıq və xülasə bazadan, HTML escape olunur', async () => {
    stubFetch({ announcement: { title: 'Qəbul "2026" <b>', summary: 'Sənədlər & tarixlər' } });
    const { GET: fresh } = await import('../api/seo');
    const html = await (await fresh(new Request(`https://sosial-is.info/api/seo?path=/announcements/${ID}`))).text();
    expect(meta(html, /<title>([^<]*)<\/title>/)).toBe('Qəbul &quot;2026&quot; &lt;b&gt; · Sosial İş');
    expect(meta(html, /name="description" content="([^"]*)"/)).toBe('Sənədlər &amp; tarixlər');
    expect(html).not.toContain('<b>');
  });

  it('özəl yollar və yanlış id dəyişmədən qayıdır, bazaya sorğu getmir', async () => {
    const calls = stubFetch({});
    const { GET: fresh } = await import('../api/seo');
    const adm = await fresh(new Request('https://sosial-is.info/api/seo?path=/admin/appearance'));
    expect(await adm.text()).toBe(INDEX);
    expect(adm.headers.get('Cache-Control')).toBe('no-store');
    const bad = await (await fresh(new Request('https://sosial-is.info/api/seo?path=/announcements/not-a-uuid'))).text();
    expect(bad).toBe(INDEX);
    expect(calls.some((c) => c.includes('/rest/v1/announcements'))).toBe(false);
  });

  it('http şəkil rədd edilir; baza xətasında index.html qaytarılır', async () => {
    stubFetch({ seo: { ogImageUrl: 'http://evil.example/x.png', pages: {} } });
    const { GET: fresh } = await import('../api/seo');
    const html = await (await fresh(new Request('https://sosial-is.info/api/seo?path=/about'))).text();
    expect(meta(html, /property="og:image" content="([^"]*)"/)).toBe('https://sosial-is.info/og-image.png');
  });

  it('index.html tapılmasa 404; keş başlığı bot cavabında var', async () => {
    stubFetch({ indexStatus: 404 });
    expect((await call('/')).status).toBe(404);
    stubFetch({});
    expect((await call('/')).headers.get('Cache-Control')).toContain('s-maxage=300');
  });
});

describe('təhlükəsizlik', () => {
  it('yad host rədd edilir, öz host-lar və *.vercel.app qəbul olunur; fetch çağırılmır', async () => {
    const calls = stubFetch({});
    const { GET: fresh } = await import('../api/seo');
    for (const bad of ['https://evil.example/api/seo?path=/', 'http://sosial-is.info/api/seo?path=/', 'https://sosial-is.info.evil.example/api/seo?path=/']) {
      expect((await fresh(new Request(bad))).status, bad).toBe(400);
    }
    expect(calls).toHaveLength(0);
    for (const ok of ['https://sosial-is.info/api/seo?path=/', 'https://www.sosial-is.info/api/seo?path=/', 'https://sosial-is-git-x-team.vercel.app/api/seo?path=/']) {
      expect((await fresh(new Request(ok))).status, ok).toBe(200);
    }
  });

  it('SITE_HOSTS src/config/site.ts SITE_URL ilə uyğundur', () => {
    const site = /SITE_URL = 'https:\/\/([^']+)'/.exec(readFileSync('src/config/site.ts', 'utf8'))![1].replace(/\/+$/, '');
    expect(readFileSync('api/seo.ts', 'utf8')).toContain(`'${site}'`);
  });

  it('SEO tənzimləməsində __proto__ və naməlum açarlar nəzərə alınmır', async () => {
    stubFetch({ seo: JSON.parse('{"pages":{"__proto__":{"title":"HACK"},"evil":{"title":"X"},"events":{"title":"Real"}}}') });
    const { GET: fresh } = await import('../api/seo');
    const html = await (await fresh(new Request('https://sosial-is.info/api/seo?path=/events'))).text();
    expect(meta(html, /<title>([^<]*)<\/title>/)).toBe('Real');
    const home = await (await fresh(new Request('https://sosial-is.info/api/seo?path=/'))).text();
    expect(meta(home, /<title>([^<]*)<\/title>/)).toBe('Sosial İş');
  });
});

describe('vercel.json bot rewrite-ı', () => {
  const cfg = JSON.parse(readFileSync('vercel.json', 'utf8'));
  it('bot rewrite-ı ümumi SPA rewrite-ından əvvəl gəlir və api/seo-ya yönləndirir', () => {
    expect(cfg.rewrites[0].destination).toBe('/api/seo?path=/$1');
    expect(cfg.rewrites[1].destination).toBe('/index.html');
    expect(cfg.rewrites[0].source).toBe(cfg.rewrites[1].source);
    const ua = new RegExp(cfg.rewrites[0].has[0].value.replace('(?i)', ''), 'i');
    for (const a of ['TelegramBot (like TwitterBot)', 'WhatsApp/2.23', 'facebookexternalhit/1.1', 'Slackbot-LinkExpanding 1.0', 'Mozilla/5.0 (compatible; Googlebot/2.1)']) expect(ua.test(a), a).toBe(true);
    expect(ua.test('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/605.1.15')).toBe(false);
    expect(cfg.functions['api/seo.ts']).toBeTruthy();
  });
});
