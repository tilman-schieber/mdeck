// The deck of the browser-only editor, kept in this browser: its text in
// localStorage, its pictures in the Cache API, where the service worker
// (public/pictures-worker.js) finds them under their paths in the deck.
import { pictureName, pictureExtension, numberedName } from '../src/core/pictureNames.js'

export const DECK_KEY = 'mdeck-browser-deck'
export const PICTURE_CACHE = 'mdeck-browser-pictures'

// `hash` only names a version of the text; the example has a fixed one.
export function createStore({ example, storage = globalThis.localStorage, newHash = () => crypto.randomUUID() }) {
  const read = () => {
    try {
      const saved = JSON.parse(storage.getItem(DECK_KEY))
      if (typeof saved?.source === 'string' && typeof saved.hash === 'string') return { source: saved.source, hash: saved.hash }
    } catch {}
    return { source: example, hash: 'example' }
  }
  return {
    read,
    // Like the file writer of `mdeck edit`: a write based on another version
    // than the saved one is refused and gets the saved one back.
    write(source, base) {
      const current = read()
      if (base !== current.hash) return { ok: false, ...current }
      const hash = newHash()
      storage.setItem(DECK_KEY, JSON.stringify({ source, hash }))
      return { ok: true, hash }
    },
  }
}

const sameBytes = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i])

// Keeps a picture and returns its path as the slides name it. The same
// picture is kept once; another one of that name gets a number.
export async function keepPicture(cache, file, { base }) {
  const extension = pictureExtension(file.type, file.size)
  const data = new Uint8Array(await file.arrayBuffer())
  const wanted = pictureName(file.name, extension)
  for (let n = 1; ; n++) {
    const path = `./img/${numberedName(wanted, extension, n)}`
    const url = new URL(path, base).href
    const kept = await cache.match(url)
    if (!kept) {
      await cache.put(url, new Response(data, { headers: { 'Content-Type': file.type } }))
      return path
    }
    if (sameBytes(new Uint8Array(await kept.arrayBuffer()), data)) return path
  }
}
