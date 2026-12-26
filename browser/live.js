// Live polls through an MDeck server (`mdeck server`): its address and its
// server code, the key its owner set, are typed in once (editor/components/ServerForm.jsx) and
// kept in this browser. A page that such a server hands out itself
// (src/live/editor.js) knows the address already.
import { deck, deckPath, store } from './deck.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { shownIds } from '../src/build/times.js'
import { liveServer } from '../src/live/client.js'

const SERVER = 'mdeck-browser-server', JOIN = 'mdeck-browser-join:', PUBLISHED = 'mdeck-browser-published:'
const read = name => { try { return localStorage.getItem(name) } catch { return null } }

/** The server the deck names itself, or null. */
export const ownServer = () => {
  const { server } = parseSlides(store.read().source).deckConfig
  return typeof server === 'string' ? server.replace(/\/+$/, '') : null
}
export const deckServer = () => ownServer() ?? pollServer()

/** The server polls go through when the deck names none, or null. */
export const pollServer = () => read(SERVER) ?? (document.querySelector('meta[name="mdeck-live"]') ? location.origin : null)

// Each opened deck gets a join code of its own: everybody starts from the same
// example, and a code taken from its title would bring their polls together.
function joinCode() {
  const kept = read(JOIN + deck.id)
  if (kept) return kept
  const next = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000)
  try { localStorage.setItem(JOIN + deck.id, next) } catch {}
  return next
}

/** What the deck's page tells src/live/client.js: { server, code }, or {}. */
export function liveSession() {
  const server = pollServer()
  return { ...(server ? { server, code: joinCode() } : {}), follow: followAddress }
}

// A published copy of the whole deck is where phones can follow the slides,
// as long as it has the slides of the deck here.
const ids = () => shownIds(deckPath).join(' ')
export function keepPublished(server, url) {
  try { url ? localStorage.setItem(PUBLISHED + deck.id, JSON.stringify({ server, url, ids: ids() })) : localStorage.removeItem(PUBLISHED + deck.id) } catch {}
}
function followAddress() {
  try {
    const { server, url, ids: published } = JSON.parse(read(PUBLISHED + deck.id)) ?? {}
    return url && server === liveServer() && published === ids() ? `${url}?view=follow` : null
  } catch { return null }
}
export function forgetTalk(id) {
  for (const name of [JOIN, PUBLISHED]) localStorage.removeItem(name + id)
}

export const keepServer = server => localStorage.setItem(SERVER, server)
