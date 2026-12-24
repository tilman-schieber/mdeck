import { OPEN_CACHE, cacheName, fileUrl } from './store.js'

// Waits until the service worker answers for this page. A page loaded with a
// forced reload goes past it, and its pictures would be missing.
export async function underWorker(registration) {
  if (navigator.serviceWorker.controller || !registration?.active) return
  await new Promise(done => {
    navigator.serviceWorker.addEventListener('controllerchange', done, { once: true })
    registration.active.postMessage('claim')
    setTimeout(done, 1000)
  })
}

// Tells the service worker whose files to answer with. The cache stays open
// while the page is there (files-worker.js says why).
let opened = null
export async function openFiles(id) {
  if (!globalThis.caches) return
  opened = await caches.open(OPEN_CACHE)
  const url = fileUrl('_mdeck/open', new URL('./', document.baseURI).href)
  if (await (await opened.match(url))?.text() !== id) await opened.put(url, new Response(id))
}

// Has the service worker keep a deck's files open.
export async function holdFiles(id) {
  const worker = navigator.serviceWorker?.controller
  if (!worker) return
  const { port1, port2 } = new MessageChannel()
  await new Promise(done => {
    port1.onmessage = done
    worker.postMessage({ hold: [cacheName(id), OPEN_CACHE] }, [port2])
    setTimeout(done, 1000)
  })
  port1.close()
}
