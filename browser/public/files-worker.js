// Answers for the files of the deck opened in the browser-only editor, which
// are kept in this browser (store.js). The editor's own files, and what the
// deck does not have, come from the network as usual.
const CACHE = 'mdeck-browser-files:', OPEN = 'mdeck-browser-open'
const SCOPE = self.registration.scope
const OWN = /^(?:$|index\.html$|editor\.html$|design\.html$|files-worker\.js$|_mdeck\/)/

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
// A page loaded past the worker (a forced reload) asks to be answered again.
// A private window in Safari empties a cache that nothing has open, also while
// a page reloads, so the worker keeps the opened deck's open too (worker.js).
let held = null
self.addEventListener('message', event => {
  if (event.data === 'claim') event.waitUntil(self.clients.claim())
  if (event.data?.hold) event.waitUntil(Promise.all(event.data.hold.map(name => caches.open(name))).then(open => { held = open; event.ports[0]?.postMessage('held') }))
})
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || !(url.origin + url.pathname).startsWith(SCOPE)) return
  let path
  try { path = decodeURIComponent((url.origin + url.pathname).slice(SCOPE.length)) } catch { return }
  if (OWN.test(path)) return
  event.respondWith(answer(request, path))
})

// The spelling fileUrl in store.js gives.
const address = path => new URL(path.normalize('NFC').split('/').map(encodeURIComponent).join('/'), SCOPE).href

async function answer(request, path) {
  // The page writes down which deck is open (worker.js).
  const open = await (await caches.match(`${SCOPE}_mdeck/open`, { cacheName: OPEN }))?.text()
  const kept = open && await caches.has(CACHE + open) && await (await caches.open(CACHE + open)).match(address(path))
  // A deck's code runs only in frames of its own (runtime/isolated), never as a script of this site.
  if (kept && /script|worker|worklet|manifest/.test(request.destination)) return new Response(null, { status: 403 })
  return kept ? respond(kept, request.headers.get('Range')) : fetch(request)
}

async function respond(kept, range) {
  const type = kept.headers.get('Content-Type') ?? ''
  const headers = new Headers({ 'Content-Type': type, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' })
  // A page or drawing opened by itself gets none of this site's storage.
  if (/html|svg|xml/.test(type)) headers.set('Content-Security-Policy', 'sandbox allow-scripts allow-popups allow-forms')
  const blob = await kept.blob()
  // Safari plays a video only when it gets the parts it asks for.
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? '')
  if (!asked || (!asked[1] && !asked[2])) return new Response(blob, { headers })
  const start = asked[1] ? Number(asked[1]) : Math.max(0, blob.size - Number(asked[2]))
  const end = asked[1] && asked[2] ? Math.min(Number(asked[2]), blob.size - 1) : blob.size - 1
  if (start > end) { headers.set('Content-Range', `bytes */${blob.size}`); return new Response(null, { status: 416, headers }) }
  headers.set('Content-Range', `bytes ${start}-${end}/${blob.size}`)
  return new Response(blob.slice(start, end + 1, type), { status: 206, headers })
}
