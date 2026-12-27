/* Web Push only. No page caching, so a new release is never held back by this worker. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Only paths inside this site may be opened from a notification.
const safePath = (url) => (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/dashboard');

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data.json(); } catch { /* empty or unreadable message */ }
  event.waitUntil(Promise.all([
    self.registration.showNotification(data.title || 'New Auto Palace', {
      body: data.body || '',
      icon: '/favicon.svg',
      lang: data.lang || 'en',
      dir: data.lang === 'ur' ? 'rtl' : 'ltr',
      data: { url: safePath(data.url) },
    }),
    self.clients.matchAll({ type: 'window' }).then((list) => list.forEach((c) => c.postMessage({ type: 'nap:notification' }))),
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = safePath(event.notification.data?.url);
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list[0];
    if (!open) return self.clients.openWindow(url);
    open.postMessage({ type: 'nap:navigate', url });
    return open.focus();
  }));
});
