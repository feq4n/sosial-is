/* Sosial İş — Web Push service worker. Push göstərir və test səhifəsinin offline işləməsini təmin edir. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  // Köhnə versiyanın keşi silinir
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = {}; }
  const title = typeof d.title === 'string' && d.title ? d.title : 'Sosial İş';
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof d.body === 'string' ? d.body : '',
    icon: '/icon-192.png',
    badge: '/favicon-32.png',
    tag: typeof d.tag === 'string' ? d.tag : 'sosial-is',
    data: { url: typeof d.url === 'string' ? d.url : '/dashboard/notifications' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || '/dashboard/notifications';
  // Yalnız eyni mənşəli ünvan açılır.
  let target;
  try { const u = new URL(raw, self.location.origin); target = u.origin === self.location.origin ? u.href : self.location.origin; } catch { target = self.location.origin; }
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url === target && 'focus' in c) return c.focus();
    }
    for (const c of all) {
      if ('navigate' in c && 'focus' in c) { await c.navigate(target); return c.focus(); }
    }
    return self.clients.openWindow(target);
  })());
});

/* Offline rejim: yalnız öz saytımızın səhifəsi və statik faylları. API cavabları keşlənmir. */
const CACHE = 'sosial-is-offline-v3';
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'offline') return;
  const files = ['/', ...event.data.files.filter((f) => new URL(f).origin === self.location.origin)];
  event.waitUntil(caches.open(CACHE).then(async (c) => {
    const ok = await Promise.all(files.map((f) => c.add(f).then(() => true, () => false)));
    // Hamısı yüklənibsə, köhnə versiyanın fayllarını silirik
    const complete = ok.every(Boolean);
    if (complete) for (const req of await c.keys()) if (req.url.includes('/assets/') && !files.includes(req.url)) await c.delete(req);
    event.ports?.[0]?.postMessage(complete);
  }));
});
async function page(req) {
  const saved = await caches.match('/');
  const fresh = fetch(req);
  if (!saved) return fresh;
  let timer;
  const slow = new Promise((done) => { timer = setTimeout(() => done(saved), 12000); });
  return Promise.race([fresh, slow]).catch(() => saved).finally(() => clearTimeout(timer));
}
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Bilik ruleti yalnız internetlə işləyir: ona heç vaxt saxlanmış köhnə səhifə verilmir.
  if (req.mode === 'navigate' && (['/d', '/dashboard/duel', '/y', '/dashboard/race'].includes(url.pathname))) return;
  if (req.mode === 'navigate') {
    event.respondWith(page(req));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
  }
});
