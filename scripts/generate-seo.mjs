// build-dən əvvəl (prebuild) robots.txt və sitemap.xml yaradır. Marşrut siyahısı AppRoutes.tsx-dən oxunur.
// Saytın ünvanı src/config/site.ts-dən oxunur (tək mənbə; mühit dəyişəni ilə dəyişdirilmir ki, yanlış domen sitemap-a düşməsin).
import { writeFileSync, mkdirSync } from 'node:fs';
import { buildSitemap, fetchRows, fileDate, latest, readRouteSources } from './seo-sitemap.mjs';
import { readPublicRoutes, readSiteUrl, ROUTE_META } from './seo-routes.mjs';

export const SITE_URL = readSiteUrl();

const routes = readPublicRoutes();
const sources = readRouteSources('src/routes/AppRoutes.tsx');
const today = new Date().toISOString().slice(0, 10);

const announcements = (await fetchRows('announcements?select=id,created_at&published=eq.true&order=created_at.desc&limit=1000')) ?? [];
const materials = (await fetchRows('materials?select=created_at&order=created_at.desc&limit=1')) ?? [];
const newestAnnouncement = latest(announcements.map((a) => String(a.created_at ?? '').slice(0, 10)));
const newestMaterial = latest(materials.map((m) => String(m.created_at ?? '').slice(0, 10)));

const lastmodFor = (route) => {
  const own = sources[route] ? fileDate(sources[route]) : null;
  if (route === '/announcements') return latest([newestAnnouncement, own]) ?? today;
  if (route === '/') return latest([newestAnnouncement, own]) ?? today;
  if (route === '/materials') return latest([newestMaterial, own]) ?? today;
  if (route === '/schedule') return latest([own, fileDate('src/data/timetable.json')]) ?? today;
  return own ?? today;
};

mkdirSync('public', { recursive: true });

const robots = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /admin',
  'Disallow: /dashboard',
  'Disallow: /f/',
  'Disallow: /login',
  'Disallow: /register',
  'Disallow: /forgot-password',
  'Disallow: /reset-password',
  '',
  `Sitemap: ${SITE_URL}/sitemap.xml`,
];
writeFileSync('public/robots.txt', robots.join('\n') + '\n');

writeFileSync('public/sitemap.xml', buildSitemap({ siteUrl: SITE_URL, routes, routeMeta: ROUTE_META, lastmodFor, announcements }));
console.log(`[seo] robots.txt və sitemap.xml yaradıldı (${SITE_URL}, ${routes.length} səhifə, ${announcements.length} elan)`);
