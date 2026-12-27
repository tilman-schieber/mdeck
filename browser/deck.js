// The deck kept in this browser, with its files where mdeck's readers look
// for them (node/fs.js). `loadFiles` comes before anything reads the deck.
import { example, extensions } from 'virtual:browser-deck'
import { createStore, createTouched, cacheName, fileUrl, keptFiles, putFile, DECK_KEY } from './store.js'
import { files, changes } from './node/fs.js'
import { holdFiles, openFiles } from './worker.js'
import { builtinExtensionsRoot, deckRoot } from './paths.js'
import { loadRegistry, mdeckHome } from '../src/extensions/discover.js'
import { expandDeck } from '../src/build/include.js'
import { langOfSource } from '../src/core/deckLanguage.js'
import { languageFiles } from '../src/core/languages.js'
import { parseSlides } from '../src/core/parseSlides.js'

// A file for readers carries its deck (readerFile.js); the page that prints
// one, or is drawn from, gets it from the editor that opened it (share.js,
// slidePictures.js).
const given = () => {
  const query = new URLSearchParams(location.search)
  try { return query.has('print') ? window.opener?.mdeckPrint : query.has('pictures') ? window.parent.mdeckPictures : null } catch { return null }
}
export const embedded = JSON.parse(document.getElementById('mdeck-deck')?.textContent || 'null') ?? given() ?? null
export const store = embedded ? { read: () => embedded.deck } : createStore({ example })
export const deck = store.read()
export const deckPath = `${deckRoot}/${deck.file}`
export const base = new URL('./', document.baseURI).href
// Kept open while the page is there (files-worker.js says why).
let opened = null
export const openCache = () => opened ??= caches.open(cacheName(deck.id))

// A deck that is kept in a folder on this computer (folderSync.js): what
// changes beside its slides is noted before and after, so that a page closed
// in between leaves nothing out, and one page writes at a time.
export const touched = embedded ? null : createTouched(deck.id)
export const oneAtATime = work => navigator.locks ? navigator.locks.request(`mdeck-browser-put:${deck.id}`, work) : work()
let nudged = () => {}
export const onNudge = callback => { nudged = callback }
export const nudge = () => nudged()
export async function changing(paths, work) {
  if (embedded || !store.read().disk) return work()
  return oneAtATime(async () => {
    for (const path of paths) touched.add(path)
    const result = await work()
    for (const path of paths) touched.add(path)
    nudge()
    return result
  })
}

const TEXT = /\.(md|csv|tsv|txt|json|toml|ya?ml|bib|bibtex|csl|svg|jsx?|css)$/i
// The languages of the kept deck: [{ lang, file }], or none (core/languages.js).
export const deckLanguages = (file = deck.file) => languageFiles(file, [...files.keys()].filter(isDecks).map(path => path.slice(deckRoot.length + 1)).filter(path => !path.includes('/')), name => langOfSource(files.get(`${deckRoot}/${name}`) ?? ''))
export const addFile = async (path, response) => files.set(`${deckRoot}/${path}`, TEXT.test(path) ? await response.text() : null)

export async function loadFiles() {
  for (const [path, text] of Object.entries(extensions)) files.set(`${builtinExtensionsRoot}/${path}`, text)
  if (embedded) {
    for (const [path, text] of Object.entries(embedded.files)) files.set(`${deckRoot}/${path}`, text)
    files.set(deckPath, deck.source)
    return
  }
  await openFiles(deck.id)
  await bringExample()
  if (globalThis.caches) window.addEventListener('pagehide', () => { if (opened) holdFiles(deck.id) })
  await readFiles()
  files.set(deckPath, deck.source)
}

// The example that the editor opens with has pictures beside it, in the zip
// file that the menu opens it from. Without a network its text is there alone.
const BROUGHT = 'mdeck-browser-example'
async function bringExample() {
  if (deck.hash !== 'example' || !globalThis.caches) return
  try {
    if (localStorage.getItem(BROUGHT) === deck.id && await caches.has(cacheName(deck.id))) return
    const [{ readZip, deckFrom }, answer] = await Promise.all([import('../src/core/deckFiles.js'), fetch(new URL(`_mdeck/examples/${example.id}.zip`, base))])
    if (!answer.ok) return
    const { files: beside } = deckFrom(readZip(new Uint8Array(await answer.arrayBuffer())), `${example.id}/${deck.file}`)
    for (const [path, data] of Object.entries(beside)) await putFile(await openCache(), path, data, { base })
    localStorage.setItem(BROUGHT, deck.id)
  } catch (error) { console.warn(error) }
}

// Themes and palettes installed for every deck, all in one entry, under the
// paths `mdeck themes install` gives them.
const INSTALLED = 'mdeck-browser-installed'
const isInstalled = file => file.startsWith(`${mdeckHome()}/`)
const isDecks = file => file.startsWith(`${deckRoot}/`)

async function readFiles(installedText = localStorage.getItem(INSTALLED)) {
  let installed = {}
  try { installed = JSON.parse(installedText) ?? {} } catch {}
  // No Cache API outside https and localhost: the deck then has no files.
  const kept = globalThis.caches && await caches.has(cacheName(deck.id)) ? await keptFiles(await openCache(), { base }) : []
  const names = new Set([...Object.keys(installed), ...kept.map(([path]) => `${deckRoot}/${path}`)])
  for (const [path, response] of kept) await addFile(path, response)
  for (const [file, text] of Object.entries(installed)) files.set(file, text)
  for (const file of [...files.keys()]) if ((isInstalled(file) || isDecks(file)) && !names.has(file)) files.delete(file)
  found = null
}

// Keeps what mdeck's own writers (node/fs.js) changed, and tells the other pages.
const channel = () => new BroadcastChannel('mdeck-browser-files')
export async function keepChanges() {
  const paths = [...changes]
  changes.clear()
  found = null
  if (paths.some(isInstalled)) localStorage.setItem(INSTALLED, JSON.stringify(Object.fromEntries([...files].filter(([file]) => isInstalled(file)))))
  const own = paths.filter(isDecks).map(file => file.slice(deckRoot.length + 1))
  if (own.length) await changing(own, async () => {
    for (const path of own) {
      const file = `${deckRoot}/${path}`
      if (files.has(file)) await putFile(await openCache(), path, new TextEncoder().encode(files.get(file)), { base })
      else await (await openCache()).delete(fileUrl(path, base))
    }
  })
  if (paths.length) tell(paths)
}
function tell(paths) {
  const out = channel()
  // Firefox can deliver this before other tabs see the new localStorage.
  out.postMessage({ id: deck.id, files: paths, installed: localStorage.getItem(INSTALLED) })
  out.close()
}

// Puts files of any kind beside the slides, under { path: bytes }; null deletes one.
export async function putFiles(entries) {
  if (!globalThis.caches) throw new Error('This browser does not let the page keep files. A private window may be the reason.')
  await changing(Object.keys(entries), () => placeFiles(entries))
}
export async function placeFiles(entries) {
  const cache = await openCache()
  for (const [path, data] of Object.entries(entries)) {
    if (data === null) { await cache.delete(fileUrl(path, base)); files.delete(`${deckRoot}/${path.normalize('NFC')}`); continue }
    await putFile(cache, path, data, { base })
    await addFile(path.normalize('NFC'), new Response(data))
  }
  found = null
  tell(Object.keys(entries).map(path => `${deckRoot}/${path}`))
}

// Calls back with the changed files once this page has them.
export function onFilesChange(callback) {
  const listen = channel()
  listen.onmessage = async ({ data }) => {
    const mine = data.files.filter(file => isInstalled(file) || data.id === deck.id)
    if (!mine.length) return
    await readFiles(data.installed)
    files.set(deckPath, store.read().source)
    callback(mine)
  }
  return () => listen.close()
}

// The theme and palette the deck uses, when they are installed in this
// browser only: as files for its own extensions folder, to go along with it.
export function installedLook(source) {
  const { themes, palettes } = registry()
  const { theme = 'neue', palette } = parseSlides(source).deckConfig ?? {}
  const used = [themes[theme], palettes[palette], palettes[themes[theme]?.manifest.palette]].filter(record => record?.source === 'user')
  return Object.fromEntries(used.flatMap(({ kind, id, dir }) => [...files].filter(([file]) => file.startsWith(`${dir}/`)).map(([file, text]) => [`extensions/${kind}s/${id}/${file.slice(dir.length + 1)}`, text])))
}

// The files and the text as they are now: another page may have changed them.
export async function readAgain() {
  await readFiles()
  const now = store.read()
  files.set(deckPath, now.source)
  return now
}

// mdeck's extensions and the deck's own; a mistake in one of the deck's
// leaves out all of them and says so in the deck settings.
let found = null
export function registry() {
  if (found) return found
  try { found = loadRegistry(deckPath) } catch (error) {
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
    if (now.id === deck.id && now.file === deck.file && now.trusted === deck.trusted) changed(now)
    else replaced()
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}
