// The decks of the browser-only editor, kept in this browser: text and name
// in localStorage, the files beside each in the Cache API, where the service
// worker (public/files-worker.js) finds the open deck's under their paths.
import { pictureName, pictureExtension, numberedName, folderFor } from '../src/core/pictureNames.js'

export const DECK_KEY = 'mdeck-browser-deck'
// Set once someone closed the choice of how to start and stayed with the example.
const BEGUN = 'mdeck-browser-begun'
// The decks that are kept but not open, one entry each.
const SHELF = 'mdeck-browser-deck:'
// The packages from npm that a deck's code uses (npm.js).
export const PACKAGES = 'mdeck-packages.json'
const CACHE = 'mdeck-browser-files:'
export const cacheName = id => CACHE + id
export const isDeckCache = name => name.startsWith(CACHE)
// Tells the service worker which deck is open.
export const OPEN_CACHE = 'mdeck-browser-open'

// A deck record: `source` and its version `hash`; `id` names the opened deck
// and its files; `file` the slide file's name; `folder` the deck's; `trusted`
// whether its own code may run; `kept` the version last opened or downloaded;
// `changed` when it was last opened or written; `disk` the name of the folder
// on this computer that it is kept in step with (folderSync.js), if there is one.
export function createStore({ example, storage = globalThis.localStorage, newHash = () => crypto.randomUUID() }) {
  const first = { source: example.source, hash: 'example', id: `example-${example.id}`, file: example.file, folder: 'example-talk', trusted: false, kept: 'example' }
  const read = () => {
    try {
      const saved = JSON.parse(storage.getItem(DECK_KEY))
      if (typeof saved?.source === 'string' && typeof saved.hash === 'string' && typeof saved.id === 'string') return saved
    } catch {}
    return first
  }
  const save = deck => storage.setItem(DECK_KEY, JSON.stringify(deck))
  const shelved = id => { try { return JSON.parse(storage.getItem(SHELF + id)) } catch { return null } }
  // The open deck makes room for `next`. The example nobody changed is not kept.
  const change = next => {
    const current = read()
    if ((current.hash !== first.hash || current.disk) && current.id !== next.id) storage.setItem(SHELF + current.id, JSON.stringify(current))
    save(next)
    storage.removeItem(SHELF + next.id)
  }
  return {
    read,
    /** Whether nobody has written, opened or chosen anything in this browser yet. */
    isNew: () => read() === first && !storage.getItem(BEGUN),
    begin() { storage.setItem(BEGUN, '1') },
    // Like the file writer of `mdeck edit`: a write based on another version
    // than the saved one is refused and gets the saved one back.
    write(source, base) {
      const current = read()
      if (base !== current.hash) return { ok: false, source: current.source, hash: current.hash }
      const hash = newHash()
      save({ ...current, source, hash, changed: Date.now() })
      return { ok: true, hash }
    },
    open({ source, file, folder, trusted, id, disk }) {
      const hash = newHash()
      change({ source, hash, id, file, folder, trusted, kept: hash, changed: Date.now(), ...(disk ? { disk } : {}) })
    },
    /** Names the folder the open deck is kept in step with; null for none any more. */
    setDisk(disk) {
      const { disk: before, ...deck } = read()
      save(disk ? { ...deck, disk } : deck)
    },
    /** The kept decks that are not open, the last used first. */
    shelf() {
      const current = read().id
      return Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(key => key.startsWith(SHELF)).map(key => shelved(key.slice(SHELF.length)))
        .filter(deck => typeof deck?.source === 'string' && deck.id !== current).sort((a, b) => (b.changed ?? 0) - (a.changed ?? 0))
    },
    takeUp(id) {
      const deck = shelved(id)
      if (!deck) throw new Error('This deck is no longer kept here')
      change(deck)
    },
    /** Another slide file of the open deck takes its place, a translation say. */
    turnTo({ file, source }) {
      const current = read()
      save({ ...current, file, source, hash: newHash(), changed: Date.now() })
    },
    trust() { save({ ...read(), trusted: true }) },
    drop(id) { storage.removeItem(SHELF + id) },
    markKept(hash) { save({ ...read(), kept: hash }) },
  }
}

// The files of a deck that changed here and are not in its folder yet, an
// entry each: several windows write them. Its value is new with each change.
const TOUCHED = 'mdeck-browser-touched:'
export const isTouch = key => key.startsWith(TOUCHED)
export function createTouched(id, { storage = globalThis.localStorage, newToken = () => crypto.randomUUID() } = {}) {
  const start = `${TOUCHED}${id}:`
  return {
    all: () => new Map(Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(key => key.startsWith(start)).map(key => [key.slice(start.length), storage.getItem(key)])),
    add: path => storage.setItem(start + path.normalize('NFC'), newToken()),
    token: path => storage.getItem(start + path) ?? undefined,
    remove(path, token) { if (storage.getItem(start + path) === token) storage.removeItem(start + path) },
    clear() { for (const path of this.all().keys()) storage.removeItem(start + path) },
  }
}

// One spelling of a file's address, however a slide or a zip writes its name.
export const fileUrl = (path, base) => new URL(path.normalize('NFC').split('/').map(encodeURIComponent).join('/'), base).href
export const filePath = (url, base) => decodeURIComponent(url.slice(new URL('./', base).href.length))

const TYPES = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml',
  mp4: 'video/mp4', m4v: 'video/x-m4v', webm: 'video/webm', ogv: 'video/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav',
  pdf: 'application/pdf', html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json',
  woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf',
}
const typeOf = path => TYPES[/\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase()] ?? 'application/octet-stream'

export const putFile = (cache, path, data, { base, type = typeOf(path) }) =>
  cache.put(fileUrl(path, base), new Response(data, { headers: { 'Content-Type': type, 'Content-Length': String(data.length) } }))

// The deck's files as [path, response] pairs.
export async function keptFiles(cache, { base }) {
  const requests = await cache.keys()
  return Promise.all(requests.map(async request => [filePath(request.url, base), await cache.match(request)]))
}

const sameBytes = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i])

// Keeps a picture and returns its path as the slides name it. The same
// picture is kept once; another one of that name gets a number.
export async function keepPicture(cache, file, { base }) {
  const extension = pictureExtension(file.type, file.size, file.name)
  const data = new Uint8Array(await file.arrayBuffer())
  const wanted = pictureName(file.name, extension)
  for (let n = 1; ; n++) {
    const path = `${folderFor(extension)}${numberedName(wanted, extension, n)}`
    const kept = await cache.match(fileUrl(path, base))
    if (!kept) await putFile(cache, path, data, { base, type: file.type || typeOf(path) })
    else if (!sameBytes(new Uint8Array(await kept.arrayBuffer()), data)) continue
    return `./${path}`
  }
}
