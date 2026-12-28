const CACHE = 'acervo-shell-v3';
const SHELL = [
  '/', '/index.html', '/app.js', '/studio.js', '/engine.js', '/ui.js', '/theme.js',
  '/identify.js', '/scan.js', '/photos.js', '/copy.js', '/retouch.js', '/business.js',
  '/dashboard.js', '/finance.js', '/inventory.js', '/prices.js', '/export.js',
  '/style.css', '/business.css', '/dashboard.css', '/interface.css',
  '/manifest.webmanifest', '/mark.svg', '/icons.svg', '/icon-192.png', '/icon-512.png',
  '/dm-sans-latin-wght-normal.woff2', '/instrument-serif-latin-400-normal.woff2',
  '/instrument-serif-latin-400-italic.woff2'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

function offlinePage() {
  return new Response(`<!doctype html>
    <html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Acervo · Sem ligação</title>
    <main style="font:18px/1.55 system-ui;color:#24493e;max-width:30em;margin:12vh auto;padding:24px">
    <h1>Sem ligação ao Acervo</h1><p>A interface pode abrir, mas o inventário precisa do servidor neste computador.</p>
    <a style="color:#ad3e1f" href="/">Tentar novamente</a></main></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, status: 503 });
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ocr/')) return;
  if (request.mode === 'navigate' || url.pathname === '/') {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put('/', copy)).catch(() => {});
      return response;
    }).catch(() => caches.match('/').then(cached => cached || offlinePage())));
    return;
  }
  event.respondWith(caches.match(request).then(cached => {
    const fetching = fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    }).catch(() => cached);
    return cached || fetching;
  }));
});
