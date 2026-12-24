// Stands in for src/editor/api.js where there is no `mdeck edit` server: the
// same calls, answered from this browser's own storage.
import { version } from 'virtual:browser-deck'
import { store, deck, base, openCache, addFile, loadFiles, registry, onDeckChange, onFilesChange, keepChanges } from './deck.js'
import { files } from './node/fs.js'
import { dirname } from './node/path.js'
import { builtinExtensionsRoot, deckRoot } from './paths.js'
import { keepPicture, fileUrl } from './store.js'
import { underWorker } from './worker.js'
import { serializeRegistry } from '../src/extensions/discover.js'
import { installForAll, offeredPackages, removeHere, target } from '../src/extensions/installed.js'
import { createExtensionStore } from '../src/extensions/store.js'
export { presentHere } from './present.js'
export { DeckMenu } from './DeckMenu.jsx'

export const canDesign = true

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

// Themes and palettes: the deck's own, in its extensions folder, and those
// installed for every deck of this browser. mdeck's own code reads and
// writes them in memory (node/fs.js); then they are kept.
const extensions = createExtensionStore(deckRoot, { registryFor: registry })
let styles
const withStyles = () => styles ??= import('virtual:browser-theme-styles').then(({ default: texts }) => { for (const [path, text] of Object.entries(texts)) files.set(`${builtinExtensionsRoot}/${path}`, text) })
const kept = async work => {
  await withStyles()
  if (!globalThis.caches) throw new Error('This browser does not let the page keep files. A private window may be the reason.')
  const result = await work()
  await keepChanges()
  return { ...result, registry: serializeRegistry(registry()) }
}
export const loadExtension = async (kind, id) => { await withStyles(); return extensions.read(kind, id) }
export const saveExtension = (kind, id, texts) => kept(() => extensions.write(kind, id, texts))
export const deleteExtension = (kind, id) => kept(() => extensions.remove(kind, id))
export const loadCatalogue = async () => { await withStyles(); return offeredPackages() }
export const installPackage = (kind, id) => kept(async () => ({ steps: await installForAll(kind, id, { mdeckVersion: version }) }))
export const removePackage = (kind, id) => kept(() => ({ removed: removeHere(kind, id, target(null, false)) }))

// Another tab saved the deck, or opened another one in its place; a page
// changed a theme or palette.
export function onServerEvent(event, callback) {
  // Once for each extension's folder.
  if (event === 'mdeck:extensions-changed') return onFilesChange(changed => { for (const file of new Map(changed.map(file => [dirname(file), file])).values()) callback({ file }) })
  if (event !== 'mdeck:deck-changed') return () => {}
  return onDeckChange({ changed: ({ hash }) => callback({ hash }), replaced: () => location.reload() })
}
