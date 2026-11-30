/// <reference types="node" />
/**
 * Statik SEO: GET /api/seo?path=/yol (yalnız bot/önizləmə istifadəçi agentləri üçün vercel.json-dakı rewrite ilə çağırılır).
 *
 * Problem: Telegram, WhatsApp, Facebook, Slack və s. JavaScript işlətmir; React `useSeo` başlığı və təsviri yazana qədər onlar
 * yalnız index.html-i görür. Bu funksiya həmin index.html-in <title>/og/twitter/canonical teqlərini səhifəyə uyğun doldurub qaytarır:
 *   * admin SEO tənzimləməsi (site_config.seo): səhifə başlığı, təsviri, paylaşım şəkli (yalnız https);
 *   * /announcements/<id>: dərc olunmuş elanın başlığı və xülasəsi.
 * Adi istifadəçilər bu funksiyaya düşmür (onlar birbaşa SPA-nı alır). Xəta olarsa dəyişməmiş index.html qaytarılır.
 *
 * Təhlükəsizlik: giriş yalnız `path` (/ ilə başlayan, ≤200 simvol, özəl yollar xaric); bütün dəyərlər HTML-escape olunur;
 * şəkil yalnız https://; service_role açarı istifadə olunmur (yalnız ictimai oxunan cədvəllər, publishable açarla).
 * Bu fayl bilərəkdən özünə yetərlidir (nisbi import yoxdur): Vercel ESM həlli ilə bağlı deploy riskini aradan qaldırır.
 */

const SITE_NAME = 'Sosial İş';
// src/config/site.ts SITE_URL ilə eyni host (tests/seo-api.test.ts uyğunluğu yoxlayır). Preview deploy-lar üçün *.vercel.app və Vercel-in öz host dəyişənləri.
const SITE_HOSTS = ['sosial-is.info', 'www.sosial-is.info'];
const TIMEOUT_MS = 4_000;
const CACHE_MS = 5 * 60_000;
const PRIVATE_PATH_RE = /^\/(admin|dashboard|login|register|forgot-password|reset-password|f|api)(\/|$)/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// src/lib/siteConfig.ts SEO_PAGES ilə eyni marşrutlar və adlar
const PAGES: Record<string, { id: string; title: string }> = {
  '/': { id: 'home', title: SITE_NAME }, '/announcements': { id: 'announcements', title: 'Elanlar' }, '/materials': { id: 'materials', title: 'Materiallar' },
  '/schedule': { id: 'schedule', title: 'Dərs cədvəli' }, '/events': { id: 'events', title: 'Tədbirlər' }, '/about': { id: 'about', title: 'İxtisaslar' },
  '/staff': { id: 'staff', title: 'Şöbə əməkdaşları' }, '/contact': { id: 'contact', title: 'Əlaqə' },
};

interface SeoPage { title?: string; description?: string; image?: string }
interface SeoCfg { ogImageUrl: string; pages: Record<string, SeoPage> }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const httpsUrl = (v: unknown) => { const s = clip(v, 500); return /^https:\/\/[^\s\\"'<>]+$/.test(s) ? s : ''; };

/** index.html yalnız bu layihənin öz hostundan götürülür: saxta Host başlığı ilə başqa saytın səhifəsini qaytarmaq/keşləmək mümkün olmasın. */
function ownHost(u: URL): boolean {
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'https:') return false;
  const vercel = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean).map((x) => String(x).toLowerCase());
  return SITE_HOSTS.includes(host) || host.endsWith('.vercel.app') || vercel.includes(host);
}

function supa(): { url: string; headers: Record<string, string> } | null {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const headers: Record<string, string> = { apikey: key, Accept: 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // yeni sb_publishable_ açarları JWT deyil
  return { url: url.replace(/\/$/, ''), headers };
}

async function rest(path: string): Promise<unknown[] | null> {
  const s = supa();
  if (!s) return null;
  try {
    const res = await fetch(`${s.url}/rest/v1/${path}`, { headers: s.headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const rows: unknown = await res.json();
    return Array.isArray(rows) ? rows : null;
  } catch { return null; }
}

let seoCache: { at: number; cfg: SeoCfg } | null = null;
async function loadSeo(): Promise<SeoCfg> {
  if (seoCache && Date.now() - seoCache.at < CACHE_MS) return seoCache.cfg;
  const rows = await rest('site_config?select=value&key=eq.seo&limit=1');
  const v = (rows?.[0] as { value?: Record<string, unknown> } | undefined)?.value;
  const pages: Record<string, SeoPage> = Object.create(null);
  const rawPages = v && typeof v.pages === 'object' && v.pages ? (v.pages as Record<string, Record<string, unknown>>) : {};
  const known = new Set(Object.values(PAGES).map((x) => x.id));
  for (const [id, p] of Object.entries(rawPages)) if (known.has(id) && p && typeof p === 'object') pages[id] = { title: clip(p.title, 70), description: clip(p.description, 200), image: httpsUrl(p.image) };
  const cfg = { ogImageUrl: httpsUrl(v?.ogImageUrl), pages };
  seoCache = { at: Date.now(), cfg };
  return cfg;
}

function setMeta(html: string, attr: 'name' | 'property', key: string, value: string): string {
  const re = new RegExp(`(<meta\\s+${attr}="${key.replace(/[:]/g, '\\:')}"\\s+content=")[^"]*(")`);
  return html.replace(re, (_m, a: string, b: string) => `${a}${esc(value)}${b}`);
}

function render(html: string, o: { title: string; description?: string; url: string; image?: string }): string {
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(o.title)}</title>`);
  out = setMeta(out, 'property', 'og:title', o.title);
  out = setMeta(out, 'name', 'twitter:title', o.title);
  out = setMeta(out, 'property', 'og:url', o.url);
  out = out.replace(/(<link rel="canonical" href=")[^"]*(")/, (_m, a: string, b: string) => `${a}${esc(o.url)}${b}`);
  if (o.description) {
    out = setMeta(out, 'name', 'description', o.description);
    out = setMeta(out, 'property', 'og:description', o.description);
    out = setMeta(out, 'name', 'twitter:description', o.description);
  }
  if (o.image) {
    out = setMeta(out, 'property', 'og:image', o.image);
    out = setMeta(out, 'name', 'twitter:image', o.image);
  }
  return out;
}

const htmlResponse = (body: string, cache = 'public, s-maxage=300, stale-while-revalidate=3600') =>
  new Response(body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache } });

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  if (!ownHost(reqUrl)) return new Response('Bad request', { status: 400 });
  let shell: string;
  try {
    // Statik fayl birbaşa verilir (rewrite yalnız bot agentlərinə tətbiq olunur), dövr yaranmır.
    const res = await fetch(new URL('/index.html', reqUrl.origin), { headers: { 'User-Agent': 'sosial-is-seo' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return new Response('Not found', { status: 404 });
    shell = await res.text();
  } catch { return new Response('Bad gateway', { status: 502 }); }

  try {
    const raw = reqUrl.searchParams.get('path') ?? '/';
    const path = (raw.startsWith('/') && raw.length <= 200 && !/[\s\\<>"']/.test(raw) ? raw : '/').split(/[?#]/)[0].replace(/\/+$/, '') || '/';
    if (PRIVATE_PATH_RE.test(path)) return htmlResponse(shell, 'no-store');

    const siteUrl = (/<link rel="canonical" href="([^"]+)"/.exec(shell)?.[1] ?? reqUrl.origin).replace(/\/+$/, '');
    const url = `${siteUrl}${path === '/' ? '/' : path}`;
    const seo = await loadSeo();
    const page = PAGES[path];
    if (page) {
      const o = seo.pages[page.id];
      const base = o?.title || (page.id === 'home' ? SITE_NAME : `${page.title} · ${SITE_NAME}`);
      return htmlResponse(render(shell, { title: base, description: o?.description || undefined, url, image: o?.image || seo.ogImageUrl || undefined }));
    }
    const m = /^\/announcements\/([^/]+)$/.exec(path);
    if (m && UUID_RE.test(m[1])) {
      const rows = await rest(`announcements?select=title,summary&id=eq.${m[1]}&published=eq.true&limit=1`);
      const a = rows?.[0] as { title?: string; summary?: string } | undefined;
      if (a?.title) return htmlResponse(render(shell, { title: `${clip(a.title, 120)} · ${SITE_NAME}`, description: clip(a.summary, 200) || undefined, url, image: seo.ogImageUrl || undefined }));
    }
    return htmlResponse(shell);
  } catch { return htmlResponse(shell, 'no-store'); }
}
