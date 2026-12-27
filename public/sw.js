/* Sosial İş — Web Push service worker. Yalnız push göstərir və kliklənəndə saytı açır; keşləmə etmir. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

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
