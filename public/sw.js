const CACHE = 'an-nhien-family-v4';
const SHELL = ['/', '/styles.css', '/fonts.css', '/app.js', '/skytruong-voice-client.js', '/audio-capture.js', '/manifest.webmanifest', '/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
 const url = new URL(event.request.url);
 if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname === '/health') return;
 event.respondWith(fetch(event.request).then(response => {
  if (response.ok && (SHELL.includes(url.pathname) || event.request.mode === 'navigate')) {
   const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request.mode === 'navigate' ? '/' : event.request, copy));
  }
  return response;
 }).catch(async () => (await caches.match(event.request)) || (event.request.mode === 'navigate' ? await caches.match('/') : Response.error())));
});
