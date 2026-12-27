// Stands in for src/editor/api.js where there is no `mdeck edit` server: the
// same calls, answered from this browser's own storage.
import { version } from 'virtual:browser-deck'
import { store, deck, deckPath, base, openCache, addFile, loadFiles, putFiles, readAgain, expanded, registry, onDeckChange, onFilesChange, keepChanges, changing, nudge, touched } from './deck.js'
import { readResults, writeResults, writeFile } from './deckWrites.js'
import { drawnInk, forgetInk, savedInk } from './ink.js'
import * as tables from '../src/build/dataTables.js'
import { isDataFile } from '../src/core/pictureNames.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { normalizeResults, withRoom } from '../src/core/results.js'
import { resultsReport } from '../src/core/resultsReport.js'
import { emptyInk, inkFileFor, pickInk, serializeInk } from '../src/core/ink.js'
import { drawnSlides } from '../src/core/drawnSlides.js'
import { leave } from './leave.js'
import { files } from './node/fs.js'
import { dirname } from './node/path.js'
import { builtinExtensionsRoot, deckRoot } from './paths.js'
import { keepPicture, fileUrl } from './store.js'
import { takeNewVersion, underWorker } from './worker.js'
import { serializeRegistry } from '../src/extensions/discover.js'
import { installForAll, offeredPackages, removeHere, target } from '../src/extensions/installed.js'
import { languageOfFile, sharedName } from '../src/core/languages.js'
import { recordFileFor } from '../src/core/translations.js'
import { createExtensionStore } from '../src/extensions/store.js'
export { DeckMenu } from './DeckMenu.jsx'
export { FolderNotice, folderItem } from './FolderMenu.jsx'
export { pollServer, keepServer } from './live.js'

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
  ? navigator.serviceWorker.register('./files-worker.js').then(() => navigator.serviceWorker.ready).then(takeNewVersion).then(underWorker).then(() => true, () => false)
  : Promise.resolve(false)

let loaded
export async function loadDeck() {
  await Promise.all([worker, loaded ??= loadFiles()])
  const { source, hash, disk } = store.read()
  return { path: disk ? `${deck.file}, in the folder “${disk}” on this computer` : `${deck.folder}/${deck.file}, kept in this browser`, name: deck.folder, source, hash, registry: serializeRegistry(registry()), warnings: registry().warnings }
}

// Runs without waiting, so that a save on leaving the page is finished in time.
export async function saveSource(source, base) {
  const result = store.write(source, base)
  if (!result.ok) throw new ConflictError(result)
  nudge()
  return { hash: result.hash }
}

export async function savePictureFile(file) {
  if (!await worker) throw new Error('This browser does not let the page keep pictures. A private window may be the reason.')
  const cache = await openCache()
  let path
  // Its name is known only once it is there.
  await changing([], async () => { path = await keepPicture(cache, file, { base }); if (store.read().disk) touched.add(path.slice(2)) })
  await addFile(path.slice(2), await cache.match(fileUrl(path.slice(2), base)))
  // The preview reads numbers itself.
  if (isDataFile(path)) await putFiles({ [path.slice(2)]: new Uint8Array(await file.arrayBuffer()) })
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

// The works of the talk. What reads them is large and comes when it is asked for.
const references = async work => { await readAgain(); return work(await import('../src/build/references.js')) }
export const loadReferences = () => references(({ readReferences }) => readReferences(deckPath))
export const saveReferences = (file, text, base) => references(async ({ readReferences, writeReferences }) => {
  if (!globalThis.caches) throw new Error('This browser does not let the page keep files. A private window may be the reason.')
  await writeReferences(deckPath, { file, text, base })
  await keepChanges()
  return readReferences(deckPath)
})

// The files of numbers for charts.
export const listDataFiles = async () => { await readAgain(); return tables.listDataFiles(deckPath) }
export const loadDataFile = async file => { await readAgain(); return tables.readDataFile(deckPath, file) }
export async function saveDataFile(file, text, base) {
  await readAgain()
  const saved = tables.writeDataFile(deckPath, { file, text, base })
  await keepChanges()
  return saved
}

// The answers and drawings kept with the talk, as src/build/editorPlugin.js gives them.
const presented = source => parseSlides(expanded(deckPath, source))
export const loadAnswers = async () => resultsReport(await readResults(), presented((await readAgain()).source))
export async function dropAnswers(room = null) {
  await writeResults(room == null ? normalizeResults({}) : withRoom(await readResults(), room, { answers: [] }))
  return loadAnswers()
}
export async function loadDrawings() {
  const now = await readAgain()
  const ink = drawnInk(now) ?? savedInk(now)
  return { slides: drawnSlides(ink, presented(now.source)), ink }
}
export async function dropDrawings(slide = null) {
  const now = await readAgain()
  const { width = 1920, height = 1080 } = parseSlides(now.source).deckConfig ?? {}
  const left = slide == null ? emptyInk({ width, height }) : pickInk(drawnInk(now) ?? savedInk(now), id => id !== slide)
  // The changes made in this browser are in the file with that.
  forgetInk()
  await writeFile(inkFileFor(deckPath), serializeInk(left))
  return loadDrawings()
}

// The deck in its languages: the open one is the kept deck, the others wait
// among its files, under the names they have in a folder.
const bytes = text => new TextEncoder().encode(text)
export async function loadLanguages() {
  const { file, source } = await readAgain()
  const beside = [...files].filter(([path, text]) => dirname(path) === deckRoot && typeof text === 'string').map(([path, text]) => [path.slice(deckRoot.length + 1), text])
  const others = beside.filter(([name]) => name !== file && sharedName(name) === sharedName(file) && (languageOfFile(name) || name === `${sharedName(file)}.md`))
  return { file, files: { ...Object.fromEntries(others), [file]: source }, record: files.get(`${deckRoot}/${recordFileFor(file)}`) ?? null }
}
export async function addLanguageFile(file, source) {
  if (files.has(`${deckRoot}/${file}`)) throw new Error(`There is a ${file} already`)
  await putFiles({ [file]: bytes(source) })
}
// Without telling the other pages: no slide shows it.
export const saveLanguageRecord = record => writeFile(`${deckRoot}/${recordFileFor(store.read().file)}`, record)
export async function openLanguageFile(file, query = {}) {
  const now = await readAgain()
  const source = files.get(`${deckRoot}/${file}`)
  if (typeof source !== 'string') throw new Error(`There is no ${file}`)
  // This language's slides wait among the files.
  await leave({ [now.file]: bytes(now.source) })
  store.turnTo({ file, source })
  const url = new URL(location.href)
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value)
  url.hash = ''
  if (url.href === location.href) location.reload(); else location.assign(url)
}

// Another tab saved the deck, or opened another one in its place; a page
// changed a theme or palette.
export function onServerEvent(event, callback) {
  // Once for each extension's folder. New numbers are drawn without loading the preview again (deck-page.js).
  if (event === 'mdeck:extensions-changed') return onFilesChange(changed => { for (const file of new Map(changed.filter(file => !isDataFile(file)).map(file => [dirname(file), file])).values()) callback({ file }) })
  if (event !== 'mdeck:deck-changed') return () => {}
  return onDeckChange({ changed: ({ hash }) => callback({ hash }), replaced: () => location.reload() })
}
