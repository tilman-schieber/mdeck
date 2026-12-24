// The deck kept in this browser, with its files where mdeck's readers look
// for them (node/fs.js). `loadFiles` comes before anything reads the deck.
import { example, extensions } from 'virtual:browser-deck'
import { createStore, cacheName, keptFiles, DECK_KEY } from './store.js'
import { files } from './node/fs.js'
import { holdFiles } from './worker.js'
import { builtinExtensionsRoot, deckRoot } from './paths.js'
import { loadRegistry } from '../src/extensions/discover.js'
import { expandDeck } from '../src/build/include.js'

// A file for readers carries its deck (readerFile.js), and the page that
// prints one gets it from the editor that opened it (share.js).
const printing = () => { try { return new URLSearchParams(location.search).has('print') ? window.opener?.mdeckPrint : null } catch { return null } }
export const embedded = JSON.parse(document.getElementById('mdeck-deck')?.textContent || 'null') ?? printing() ?? null
export const store = embedded ? { read: () => embedded.deck } : createStore({ example })
export const deck = store.read()
export const deckPath = `${deckRoot}/${deck.file}`
export const base = new URL('./', document.baseURI).href
// Kept open while the page is there (files-worker.js says why).
let opened = null
export const openCache = () => opened ??= caches.open(cacheName(deck.id))

const TEXT = /\.(md|csv|tsv|txt|json|toml|ya?ml|bib|bibtex|csl|svg|jsx?|css)$/i
export const addFile = async (path, response) => files.set(`${deckRoot}/${path}`, TEXT.test(path) ? await response.text() : null)

export async function loadFiles() {
  for (const [path, text] of Object.entries(extensions)) files.set(`${builtinExtensionsRoot}/${path}`, text)
  if (embedded) {
    for (const [path, text] of Object.entries(embedded.files)) files.set(`${deckRoot}/${path}`, text)
    files.set(deckPath, deck.source)
    return
  }
  // No Cache API outside https and localhost: the deck then has no files.
  if (globalThis.caches && await caches.has(cacheName(deck.id))) {
    for (const [path, response] of await keptFiles(await openCache(), { base })) await addFile(path, response)
  }
  if (globalThis.caches) window.addEventListener('pagehide', () => { if (opened) holdFiles(cacheName(deck.id)) })
  files.set(deckPath, deck.source)
}

// The files and the text as they are now: another page may have changed them.
export async function readAgain() {
  if (globalThis.caches && await caches.has(cacheName(deck.id))) {
    for (const [path, response] of await keptFiles(await openCache(), { base })) await addFile(path, response)
  }
  const now = store.read()
  files.set(deckPath, now.source)
  return now
}

// mdeck's extensions and the deck's own; a mistake in one of the deck's
// leaves out all of them and says so in the deck settings.
let found
export function registry() {
  if (found) return found
  try { found = loadRegistry(deckPath, { userRoot: null }) } catch (error) {
    found = loadRegistry('/none/slides.md', { userRoot: null })
    found.warnings.push(`This deck's extensions are left out: ${error.message.replaceAll(`${deckRoot}/`, '')}`)
  }
  return found
}

// A deck's text with the files it includes in place, as it is presented.
export function expanded(path, source) {
  const { source: text, diagnostics } = expandDeck(path, { source })
  for (const { message } of diagnostics) console.warn(message)
  return text
}

// Calls back when another page of this browser saved this deck, or opened another.
export function onDeckChange({ changed = () => {}, replaced = () => {} }) {
  const listener = ({ key }) => {
    if (key !== DECK_KEY && key !== null) return
    const now = store.read()
    if (now.id === deck.id) changed(now)
    else replaced()
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}
