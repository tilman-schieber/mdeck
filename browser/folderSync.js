// The open deck and the folder on this computer it is kept in, if any. Only
// Chrome and Edge let a page write into a folder that somebody chose. The
// folder and what was last the same on both sides (folder.js) are in
// IndexedDB, which alone can keep a folder; the deck itself stays where
// store.js has it, so the page works on while the folder cannot be reached.
import { store, deck, base, openCache, placeFiles, touched, oneAtATime, onNudge } from './deck.js'
import { DECK_KEY, cacheName, createTouched, fileUrl, isTouch, keptFiles } from './store.js'
import { hashOf, lookInto, syncFolder } from './folder.js'
import { drawnInk, forgetInk, inkLog, isInkLog } from './ink.js'
import { inkFileFor, serializeInk } from '../src/core/ink.js'
import { sharedName } from '../src/core/languages.js'

export const canUseFolders = () => 'showDirectoryPicker' in window && !!globalThis.caches && !!navigator.locks

const LOOK_EVERY = 2000, SOON = 150, AGAIN = 600
const ACCESS = { mode: 'readwrite' }

// The folders by deck: { id, handle, synced, writing }.
const done = request => new Promise((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error) })
let opened = null
const database = () => opened ??= (async () => {
  const opening = indexedDB.open('mdeck-browser-folders', 1)
  opening.onupgradeneeded = () => opening.result.createObjectStore('folders', { keyPath: 'id' })
  return done(opening)
})().catch(error => { opened = null; throw error })
const table = async mode => (await database()).transaction('folders', mode).objectStore('folders')
const links = {
  get: async id => done((await table('readonly')).get(id)),
  all: async () => done((await table('readonly')).getAll()),
  put: async link => done((await table('readwrite')).put(link)),
  delete: async id => done((await table('readwrite')).delete(id)),
}

/** Asks for a folder to work in; null when the person changed their mind. */
export async function chooseFolder() {
  try { return await window.showDirectoryPicker({ id: 'mdeck', ...ACCESS }) } catch (error) {
    if (error.name === 'AbortError') return null
    throw error
  }
}

/** Keeps a deck that is about to be opened in step with a folder, which has `files` already: { path: bytes }. */
export async function linkDeck(id, handle, files = {}) {
  const there = Object.keys(files).length ? await lookInto(handle) : null
  const synced = {}
  for (const [path, bytes] of Object.entries(files)) {
    const file = await there.files.get(path)?.handle.getFile()
    // Its time says nothing yet (`at`): the first pass reads it once more.
    if (file) synced[path] = { hash: await hashOf(bytes), size: file.size, mtime: file.lastModified, at: 0 }
  }
  await links.put({ id, handle, synced, writing: {} })
}

/** The kept deck that is in this folder already, so that it is not opened twice. */
export async function deckIn(handle, file) {
  const kept = new Map([store.read(), ...store.shelf()].filter(({ disk }) => disk).map(item => [item.id, item]))
  for (const link of await links.all()) {
    const item = kept.get(link.id)
    if (item && sharedName(item.file) === sharedName(file) && await link.handle.isSameEntry(handle).catch(() => false)) return item
  }
  return null
}

/** Whether a deck that is not open has changes that never reached its folder. */
export async function lacksChanges({ id, file, source }) {
  const link = await links.get(id)
  return !link || createTouched(id).all().size > 0 || link.synced?.[file]?.hash !== await hashOf(new TextEncoder().encode(source))
}
export async function forgetFolder(id) {
  createTouched(id).clear()
  await links.delete(id)
}

/** Asks for a folder again that was allowed before, for a deck that is about to be opened. */
export async function askAgain(id) {
  try { await (await links.get(id))?.handle.requestPermission(ACCESS) } catch (error) { console.warn(error) }
}

// The open deck, as folder.js asks about it.
// Another one may take its place in the middle of a pass, which then ends:
// nothing of that one may get into this folder.
function current() {
  const now = store.read()
  if (now.id !== deck.id) throw new Error('Another talk was opened')
  return now
}
const mine = {
  slides: () => current(),
  setSlides(source, hash) {
    if (!store.write(source, hash).ok) return false
    // As if another window had saved it: that is what this page listens to.
    window.dispatchEvent(new StorageEvent('storage', { key: DECK_KEY }))
    return true
  },
  touched() {
    const all = touched.all(), now = current(), log = inkLog(now)
    if (log && log !== inkSaved) all.set(inkFileFor(now.file), log)
    return all
  },
  untouch(path, token) {
    if (path === inkFileFor(current().file) && token === inkLog(current())) { inkSaved = token; touched.remove(path, touched.token(path)) } else touched.remove(path, token)
  },
  async read(path) {
    const now = current()
    // The drawings of this browser are in their file only once the deck is left.
    if (path === inkFileFor(now.file) && inkLog(now)) return new TextEncoder().encode(serializeInk(drawnInk(now)))
    const kept = await (await openCache()).match(fileUrl(path, base))
    return kept ? new Uint8Array(await kept.arrayBuffer()) : null
  },
  take: (path, bytes, token) => oneAtATime(async () => {
    if (mine.touched().get(path) !== token) return false
    // They were in the folder's file before it changed there.
    if (path === inkFileFor(current().file)) forgetInk()
    await placeFiles({ [path]: bytes })
    return true
  }),
  keep: link => links.put(link),
}
let inkSaved = null

// What the page says about the folder: { name, folder, conflicts?, message? }.
// `name`: off, ok, ask (it has to be allowed again), gone (the folder),
// missing (the slides in it), lost (the browser no longer knows it),
// conflict, error.
let state = { name: 'off' }
const listeners = new Set()
export const folderState = () => state
export function onFolderState(callback) { listeners.add(callback); return () => listeners.delete(callback) }
function say(next) {
  next.folder = store.read().disk ?? null
  if (JSON.stringify(next) === JSON.stringify(state)) return
  state = next
  for (const callback of listeners) callback(state)
}

const decided = new Map(), seen = new Map()
let link = null, timer = null, running = null, changes = 0, reached = 0

// Whether something changed here that the folder does not have, but soon will.
export const isWaiting = () => changes !== reached && ['ok', 'conflict'].includes(state.name)

async function pass() {
  const now = store.read()
  // Another window opened another deck; this one is about to load anew.
  if (!now.disk || now.id !== deck.id) { reached = changes; return say({ name: 'off' }) }
  const upTo = changes
  try {
    link = await links.get(deck.id)
    if (!link) return say({ name: 'lost' })
    if (await link.handle.queryPermission(ACCESS) !== 'granted') return say({ name: 'ask' })
    const hold = document.visibilityState === 'hidden' || !!document.querySelector('.present-layer')
    const { conflicts, missing, waiting } = await syncFolder({ link, mine, decided, seen, hold })
    if (waiting) schedule(AGAIN)
    else reached = upTo
    if (missing) say({ name: 'missing' })
    else say(conflicts.length ? { name: 'conflict', conflicts } : { name: 'ok' })
  } catch (error) {
    if (store.read().id !== deck.id) return
    console.warn(error)
    if (error?.name === 'NotFoundError') say({ name: 'gone' })
    else if (error?.name === 'NotAllowedError') say({ name: 'ask' })
    else say({ name: 'error', message: error?.name === 'QuotaExceededError' ? 'There is no more room, in the folder or in this browser.' : error?.message ?? String(error) })
  }
}

// One pass at a time, over all windows: they share what is written down.
function run() {
  clearTimeout(timer)
  timer = null
  return running ??= navigator.locks.request(`mdeck-browser-folder:${deck.id}`, pass).catch(error => console.warn(error)).finally(() => {
    running = null
    if (!timer && store.read().disk && document.visibilityState !== 'hidden') schedule(LOOK_EVERY)
  })
}
let due = 0
function schedule(ms) {
  if (timer && due <= Date.now() + ms) return
  clearTimeout(timer)
  due = Date.now() + ms
  timer = setTimeout(run, ms)
}
function changed() {
  changes++
  schedule(SOON)
}

/** Once, in the editor's page: keeps the folder in step from now on. */
export function startFolder() {
  if (!canUseFolders()) {
    if (store.read().disk) say({ name: 'error', message: 'This browser cannot save into folders.' })
    return
  }
  onNudge(() => { if (store.read().disk) changed() })
  window.addEventListener('storage', ({ key }) => { if (key && (key === DECK_KEY || isTouch(key) || isInkLog(key)) && store.read().disk) changed() })
  for (const event of ['focus', 'visibilitychange']) (event === 'focus' ? window : document).addEventListener(event, () => { if (store.read().disk) schedule(0) })
  if (store.read().disk) changed()
}

/** Waits until the folder has the last changes, or cannot have them now. */
export async function settle() {
  if (!canUseFolders() || !store.read().disk) return
  changes++
  const until = Date.now() + 10000
  // The pass that is running may have looked before the last change.
  await running
  do { await run() } while (isWaiting() && Date.now() < until && await new Promise(ok => setTimeout(() => ok(true), 100)))
}

/** The folder is allowed again, by a press on a button. */
export async function allowFolder() {
  await link?.handle.requestPermission(ACCESS)
  await settle()
}

/** An answer for every file that changed on both sides: 'folder' or 'mine'. */
export async function decide(use) {
  for (const { path, disk, here } of state.conflicts ?? []) decided.set(path, { use, disk, here })
  await settle()
}

/** Writes slides again that are no longer in the folder. */
export async function writeAgain() {
  await navigator.locks.request(`mdeck-browser-folder:${deck.id}`, async () => {
    const now = await links.get(deck.id)
    // As if none had ever been there: files taken away with them come back, too.
    const there = await lookInto(now.handle)
    for (const path of Object.keys(now.synced)) if (!there.files.has(path)) { delete now.synced[path]; if (path !== store.read().file) touched.add(path) }
    await links.put(now)
  })
  await settle()
}

const touchAll = async () => { for (const [path] of await keptFiles(await openCache(), { base })) if (path !== store.read().file) touched.add(path) }

/**
 * Keeps the open deck in a folder from now on: in the one chosen when it is
 * empty, else in a new folder inside it. Returns where it is.
 */
export async function keepInFolder(chosen) {
  const { files, folders } = await lookInto(chosen)
  let handle = chosen, place = chosen.name
  if (files.size || folders.size > 1) {
    const name = store.read().folder.replace(/[\\/:*?"<>|]/g, '-').replace(/^\.+|[. ]+$/g, '') || 'talk'
    if (files.has(name) || [...folders.keys()].some(path => path.toLowerCase() === name.toLowerCase())) throw new Error(`There is a “${name}” in the folder “${chosen.name}” already. To go on with the talk in it, choose “New, open, your talks” and “Work in a folder”.`)
    handle = await chosen.getDirectoryHandle(name, { create: true })
    place = `${chosen.name}/${name}`
  }
  await linkDeck(deck.id, handle)
  await touchAll()
  store.setDisk(handle.name)
  await settle()
  return place
}

/** The folder that the browser lost sight of, or that was moved, chosen again. */
export async function findFolder(chosen) {
  const { files } = await lookInto(chosen)
  const { file } = store.read()
  if (!files.has(file)) throw new Error(`There is no ${file} in the folder “${chosen.name}”.`)
  const before = await links.get(deck.id)
  await links.put({ id: deck.id, handle: chosen, synced: before?.synced ?? {}, writing: before?.writing ?? {} })
  if (!before) await touchAll()
  store.setDisk(chosen.name)
  await settle()
}

/** The deck stays in this browser, the files in the folder; they part. */
export async function leaveFolder() {
  await settle()
  store.setDisk(null)
  await navigator.locks.request(`mdeck-browser-folder:${deck.id}`, () => forgetFolder(deck.id))
  say({ name: 'off' })
}
