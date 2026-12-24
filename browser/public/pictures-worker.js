// Answers for the pictures added in the browser-only editor, which are kept
// in this browser under img/. Everything else goes to the network as usual.
const PICTURES = new URL('img/', self.registration.scope).href

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(PICTURES)) return
  event.respondWith(caches.open('mdeck-browser-pictures')
    .then(cache => cache.match(event.request, { ignoreSearch: true }))
    .then(kept => kept ?? fetch(event.request)))
})
