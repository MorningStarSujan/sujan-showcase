// Offline support: the site shell and the last viewed pages keep working without a connection.
const VERSION = 'v3';
const SHELL = `shell-${VERSION}`, PAGES = `pages-${VERSION}`, ASSETS = `assets-${VERSION}`;
const PRECACHE = ['/styles.css', '/theme.js', '/i18n.js', '/accent.js', '/common.js', '/consent.js', '/analytics.js', '/app.js', '/extras.js', '/contact.js', '/scroller.js', '/profile.js', '/live.js', '/pwa.js', '/subpage.js', '/fonts/inter-latin.woff2', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function networkFirst(req, cacheName, ms) {
  const cache = await caches.open(cacheName);
  try {
    const res = await withTimeout(fetch(req), ms);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req)) || null;
  }
}
async function staleWhileRevalidate(req) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  const fresh = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await fresh) || Response.error();
}
async function cacheFirst(req) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/admin')) return;

  if (url.pathname.startsWith('/api/')) {
    // Only public, read-only data is cached; sign-in, forms and tracking always go to the network.
    if (url.pathname === '/api/profile' && url.searchParams.has('bundle')) {
      e.respondWith(networkFirst(req, PAGES, 4000).then((r) => r || Response.error()));
    } else if (url.pathname === '/api/image' && (url.searchParams.has('id') || url.searchParams.has('favicon') || url.searchParams.has('v'))) {
      e.respondWith(cacheFirst(req).catch(() => Response.error()));
    }
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const res = await networkFirst(req, PAGES, 4000);
      if (res) return res;
      const home = await caches.match('/', { cacheName: PAGES });
      return home || Response.error();
    })());
    return;
  }
  e.respondWith(staleWhileRevalidate(req));
});

// Tapping a new-message notification brings the admin page forward.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => {
    const admin = list.find((c) => new URL(c.url).pathname.startsWith('/admin'));
    return admin ? admin.focus() : self.clients.openWindow('/admin');
  }));
});
