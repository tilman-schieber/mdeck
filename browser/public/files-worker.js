// Answers for the files of the deck opened in the browser-only editor, which
// are kept in this browser (store.js), and for the editor's own files, which
// it keeps too, so that the editor starts and presents without a network.
// What neither has comes from the network as usual.
const CACHE = 'mdeck-browser-files:', OPEN = 'mdeck-browser-open'
const SCOPE = self.registration.scope
const OWN = /^(?:$|index\.html$|editor\.html$|design\.html$|files-worker\.js$|_mdeck\/)/

// The editor's files, all of one version; the build fills these in (vite.config.js).
const APP = 'mdeck-browser-app:', VERSION = '', FILES = []
// Styles and fonts of the themes in use, from the font services themes may name.
const FONTS = 'mdeck-browser-fonts', FONT_SHEETS = /^https:\/\/fonts\.(googleapis\.com|bunny\.net)\/.*css/, FONT_FILES = /^https:\/\/fonts\.(gstatic\.com|bunny\.net)\//

// On the first visit the editor opens first, and then asks for its files to be
// kept (deck-page.js). They are kept all together or not at all.
const isKept = () => caches.match(new URL('editor.html', SCOPE).href, { cacheName: APP + VERSION })
const keep = async () => (await caches.open(APP + VERSION)).addAll(FILES.map(file => new Request(new URL(file, SCOPE), { cache: 'no-cache', priority: 'low' })))
let keeping = null
const keepOnce = () => keeping ??= (async () => { if (FILES.length && !await isKept()) { writing.begin(); await keep() } })().catch(() => {}).finally(() => { keeping = null; writing = notWriting() })
// Looking into the cache waits until all of them are written, also a look that
// began just before. `writing.begun` answers in its place.
const notWriting = () => { let begin; const begun = new Promise(done => { begin = () => done('writing') }); return { begin, begun } }
let writing = notWriting()

// A new version waits until no window of the one before is open: an editor and
// the slides it opens later must be of the same version. An editor that is the
// only window asks for it when it starts, and loads anew (worker.js).
self.addEventListener('install', event => event.waitUntil((async () => {
  const before = (await caches.keys()).some(name => name.startsWith(APP))
  if (!before) return self.skipWaiting()
  if (FILES.length) await keep()
})()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(APP) && name !== APP + VERSION) await caches.delete(name)
  await self.clients.claim()
})()))
// A page loaded past the worker (a forced reload) asks to be answered again.
// A private window in Safari empties a cache that nothing has open, also while
// a page reloads, so the worker keeps the opened deck's open too (worker.js).
let held = null
self.addEventListener('message', event => {
  if (event.data === 'claim') event.waitUntil(self.clients.claim())
  if (event.data === 'take over') event.waitUntil(takeOver(event.ports[0]))
  if (event.data === 'keep') event.waitUntil(keepOnce())
  if (event.data?.hold) event.waitUntil(Promise.all(event.data.hold.map(name => caches.open(name))).then(open => { held = open; event.ports[0]?.postMessage('held') }))
})
async function takeOver(port) {
  const windows = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(client => client.frameType !== 'nested')
  const alone = windows.length === 1
  port.postMessage(alone)
  if (alone) await self.skipWaiting()
}
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method === 'GET' && (FONT_SHEETS.test(url.href) || FONT_FILES.test(url.href))) return event.respondWith(font(event, url.href))
  if (request.method !== 'GET' || !(url.origin + url.pathname).startsWith(SCOPE)) return
  let path
  try { path = decodeURIComponent((url.origin + url.pathname).slice(SCOPE.length)) } catch { return }
  if (OWN.test(path)) return event.respondWith(own(request, path, url.search))
  event.respondWith(answer(request, path))
})

async function own(request, path, search) {
  // The address by itself is the deck's page, as in `mdeck edit`; people want the editor.
  if (!path && !search && request.destination === 'document') return Response.redirect(new URL('editor.html', SCOPE))
  const look = caches.match(new URL(path || 'index.html', SCOPE).href, { cacheName: APP + VERSION })
  if (await Promise.race([look, writing.begun]) === 'writing') try { return await fetch(request) } catch { /* no network: maybe they are there already */ }
  return await look ?? fetch(request)
}

// A font file never changes at its address; a list of them may.
async function font(event, address) {
  const cache = await caches.open(FONTS)
  const load = async () => {
    const answer = await fetch(address, { mode: 'cors', credentials: 'omit' })
    if (answer.ok) event.waitUntil(cache.put(address, answer.clone()))
    return answer
  }
  const kept = await cache.match(address)
  if (kept && FONT_FILES.test(address) && !FONT_SHEETS.test(address)) return kept
  return load().catch(error => { if (kept) return kept; throw error })
}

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
