const CACHE = 'viora-shell-v46';
const SHELL = ['/','/index.html','/app.html','/mobile.html','/labs-article.html','/manifest.json','/assets/x/icon32.png','/assets/mark.png','/assets/pwa-icon.svg','/assets/icons/icon-192.png','/assets/icons/icon-512.png','/assets/icons/apple-touch-180.png','/assets/x/studio-polish.css','/assets/x/app-polish.css','/assets/x/viora-theme.css','/assets/x/chat-surface.css','/assets/x/pwa.js','/assets/x/mobile-first.css','/assets/x/mobile-fit.css','/assets/x/mobile-viewport.js'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('viora-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Never cache API, auth, or user-specific chat responses.
  if (url.pathname.startsWith('/api/') || url.pathname.includes('login') || url.pathname.includes('signup') || url.pathname.includes('account')) return;
  if (req.mode === 'navigate') {
    // Network first, so a new deploy shows up right away. If the network is slow (over 3 s) and this page
    // is already saved, open the saved copy instead of leaving the logo screen up; the fresh copy is
    // still fetched in the background and used next time.
    event.respondWith((async () => {
      const network = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
        return res;
      });
      const saved = await caches.match(req);
      if (!saved) return network.catch(() => caches.match('/mobile.html'));
      event.waitUntil(network.catch(() => {}));
      return Promise.race([network.catch(() => saved), new Promise(resolve => setTimeout(() => resolve(saved), 3000))]);
    })());
    return;
  }
  // Files whose address carries ?v=… change address whenever their content changes, so a saved copy is
  // always the right one: serve it straight from the device with no network round trip.
  if (/\.(?:css|js)$/i.test(url.pathname) && url.searchParams.has('v')) {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (/\.(?:css|js)$/i.test(url.pathname)) {
    event.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
    return res;
  })));
});

/* Planner reminders and Community notifications sent by the server, shown even when Viora is closed. */
self.addEventListener('push', event => {
  let data = {}; try { data = event.data.json(); } catch {}
  const call = data.kind === 'call';
  const options = { body: data.body || '', tag: data.tag, renotify: !!data.tag && (call || data.kind === 'community'), icon: '/assets/icons/icon-192.png', data: { url: data.url || 'planner.html', call } };
  // An incoming call stays on screen and vibrates like one, where the device allows it.
  if (call) Object.assign(options, { requireInteraction: true, vibrate: [700, 300, 700, 300, 700, 900, 700, 300, 700, 300, 700], actions: [{ action: 'answer', title: 'Answer' }, { action: 'dismiss', title: 'Dismiss' }] });
  const show = () => self.registration.showNotification(data.title || 'Viora Planner reminder', options);
  // No banner while the person is looking at Community. Apple devices require one for every push.
  if ((data.kind !== 'community' && !call) || /iPad|iPhone|iPod|Macintosh/.test(self.navigator.userAgent)) return event.waitUntil(show());
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => list.some(c => c.focused && c.url.includes('community')) ? null : show()));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  if (event.action === 'dismiss') return;
  const target = new URL((event.notification.data && event.notification.data.url) || 'app.html', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const same = list.find(c => c.url.split('#')[0] === target.split('#')[0]) || list[0];
    // A window this worker does not control cannot be steered, so a new one opens at the chat instead.
    if (same && 'focus' in same) { return same.focus().then(c => { if (c && 'navigate' in c && c.url !== target) return c.navigate(target); }).catch(() => self.clients.openWindow(target)); }
    return self.clients.openWindow(target);
  }));
});
