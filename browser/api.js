// Stands in for src/editor/api.js where there is no `mdeck edit` server: the
// same calls, answered from this browser's own storage.
import { registry, example, name } from 'virtual:browser-deck'
import { createStore, keepPicture, DECK_KEY, PICTURE_CACHE } from './store.js'
export { presentHere } from './present.js'

export const canDesign = false

export class ConflictError extends Error {
  constructor({ source, hash }) {
    super('The deck changed in another tab')
    this.conflict = true
    this.source = source
    this.hash = hash
  }
}

const store = createStore({ example })

// Pictures need the service worker. Where there is none (some private
// windows), the editor works without them.
const worker = navigator.serviceWorker
  ? navigator.serviceWorker.register('./pictures-worker.js').then(() => navigator.serviceWorker.ready).then(() => true, () => false)
  : Promise.resolve(false)

export async function loadDeck() {
  await worker
  return { path: 'Kept in this browser', name, ...store.read(), registry, warnings: registry.warnings }
}

// Runs without waiting, so that a save on leaving the page is finished in time.
export async function saveSource(source, base) {
  const result = store.write(source, base)
  if (!result.ok) throw new ConflictError(result)
  return { hash: result.hash }
}

export async function savePictureFile(file) {
  if (!await worker) throw new Error('This browser does not let the page keep pictures. A private window may be the reason.')
  return { path: await keepPicture(await caches.open(PICTURE_CACHE), file, { base: document.baseURI }) }
}

// Another tab saved the deck; nothing else changes behind the editor's back.
export function onServerEvent(event, callback) {
  if (event !== 'mdeck:deck-changed') return () => {}
  const changed = ({ key }) => { if (key === DECK_KEY || key === null) callback({ hash: store.read().hash }) }
  window.addEventListener('storage', changed)
  return () => window.removeEventListener('storage', changed)
}
