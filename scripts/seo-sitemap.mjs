import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const day = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

function gitDate(file, root) {
  try {
    return day(execFileSync('git', ['log', '-1', '--format=%cI', '--', file], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
  } catch {
    return null;
  }
}

export function fileDate(file, root = process.cwd()) {
  const full = join(root, file);
  if (!existsSync(full)) return null;
  return gitDate(file, root) ?? day(statSync(full).mtime);
}

export function latest(dates) {
  const valid = dates.filter(Boolean).sort();
  return valid.length ? valid[valid.length - 1] : null;
}

export function readRouteSources(file) {
  const src = readFileSync(file, 'utf8');
  const lazyFiles = {};
  for (const m of src.matchAll(/^import (\w+) from '@\/([^']+)';/gm)) lazyFiles[m[1]] = `src/${m[2]}.tsx`;
  for (const m of src.matchAll(/const (\w+) = lazy\(\(\) => (?:named\()?import\('@\/([^']+)'\)/g)) lazyFiles[m[1]] = `src/${m[2]}.tsx`;
  const start = src.indexOf('<Route element={<PublicLayout />}>');
  const block = src.slice(start, src.indexOf('</Route>', start));
  const out = {};
  for (const m of block.matchAll(/<Route\s+([^>]*?)\/>/g)) {
    const attrs = m[1];
    const el = /element=\{<(\w+)/.exec(attrs)?.[1];
    if (/\bindex\b/.test(attrs)) { if (el && lazyFiles[el]) out['/'] = lazyFiles[el]; continue; }
    const path = /path="([^"]+)"/.exec(attrs)?.[1];
    if (path && el && lazyFiles[el]) out['/' + path.replace(/^\//, '')] = lazyFiles[el];
  }
  return out;
}

export function buildSitemap({ siteUrl, routes, routeMeta, lastmodFor, announcements = [] }) {
  const entries = routes.map((r) => ({
    loc: r === '/' ? `${siteUrl}/` : `${siteUrl}${r}`,
    lastmod: lastmodFor(r),
    ...(routeMeta[r] ?? { changefreq: 'monthly', priority: '0.5' }),
  }));
  for (const a of announcements) {
    if (!a || typeof a.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(a.id)) continue;
    entries.push({ loc: `${siteUrl}/announcements/${a.id}`, lastmod: day(a.created_at) ?? lastmodFor('/announcements'), changefreq: 'monthly', priority: '0.6' });
  }
  const urls = entries.map((e) => `  <url>\n    <loc>${e.loc}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export async function fetchRows(path, env = process.env, fetchImpl = fetch) {
  const url = (env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  try {
    const headers = { apikey: key, Accept: 'application/json', ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) };
    const res = await fetchImpl(`${url}/rest/v1/${path}`, { headers, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}
