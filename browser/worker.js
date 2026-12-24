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

// Has the service worker keep a deck's files open (files-worker.js says why).
export async function holdFiles(name) {
  const worker = navigator.serviceWorker?.controller
  if (!worker) return
  const { port1, port2 } = new MessageChannel()
  await new Promise(done => {
    port1.onmessage = done
    worker.postMessage({ hold: name }, [port2])
    setTimeout(done, 1000)
  })
  port1.close()
}
