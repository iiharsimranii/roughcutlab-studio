// Rough Cut Labs service worker: makes the studio installable and gives a friendly page when
// offline. It never stores anything from /api (tasks and people are always live), and pages are
// always fetched fresh; only static files are kept for speed.
const V = 'rcl-v1';
const SHELL = ['/offline.html', '/icon-192.png', '/rcl-logo.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api')) return;
  if (req.mode === 'navigate') {   // pages: network first, offline page if there is no connection
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }
  if (/^\/assets\//.test(url.pathname) || /\.(css|js|svg|png|woff2?)$/.test(url.pathname)) {   // static files: cache first, refresh in background
    e.respondWith(caches.open(V).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })));
  }
});
