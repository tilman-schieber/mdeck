// Stands in for src/editor/api.js where there is no `mdeck edit` server: the
// same calls, answered from this browser's own storage.
import { store, deck, base, openCache, addFile, loadFiles, registry, onDeckChange } from './deck.js'
import { keepPicture, fileUrl } from './store.js'
import { underWorker } from './worker.js'
import { serializeRegistry } from '../src/extensions/discover.js'
export { presentHere } from './present.js'
export { DeckMenu } from './DeckMenu.jsx'

export const canDesign = false

export class ConflictError extends Error {
  constructor({ source, hash }) {
    super('The deck changed in another tab')
    this.conflict = true
    this.source = source
    this.hash = hash
  }
}

// Pictures need the service worker. Where there is none (some private
// windows), the editor works without them.
const worker = navigator.serviceWorker
  ? navigator.serviceWorker.register('./files-worker.js').then(() => navigator.serviceWorker.ready).then(underWorker).then(() => true, () => false)
  : Promise.resolve(false)

let loaded
export async function loadDeck() {
  await Promise.all([worker, loaded ??= loadFiles()])
  const { source, hash } = store.read()
  return { path: `${deck.folder}/${deck.file}, kept in this browser`, name: deck.folder, source, hash, registry: serializeRegistry(registry()), warnings: registry().warnings }
}

// Runs without waiting, so that a save on leaving the page is finished in time.
export async function saveSource(source, base) {
  const result = store.write(source, base)
  if (!result.ok) throw new ConflictError(result)
  return { hash: result.hash }
}

export async function savePictureFile(file) {
  if (!await worker) throw new Error('This browser does not let the page keep pictures. A private window may be the reason.')
  const cache = await openCache()
  const path = await keepPicture(cache, file, { base })
  await addFile(path.slice(2), await cache.match(fileUrl(path.slice(2), base)))
  return { path }
}

// Another tab saved the deck, or opened another one in its place.
export function onServerEvent(event, callback) {
  if (event !== 'mdeck:deck-changed') return () => {}
  return onDeckChange({ changed: ({ hash }) => callback({ hash }), replaced: () => location.reload() })
}
