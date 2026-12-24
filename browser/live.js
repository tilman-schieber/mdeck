// Live polls through an MDeck server (`mdeck server`): its address and its
// server code, the key its owner set, are typed in once (PollsMenu.jsx) and
// kept in this browser. A page that such a server hands out itself
// (src/live/editor.js) knows the address already.
import { deck } from './deck.js'
import { serverKeyName } from '../src/live/client.js'

const SERVER = 'mdeck-browser-server', JOIN = 'mdeck-browser-join'
const read = name => { try { return localStorage.getItem(name) } catch { return null } }

/** The server polls go through when the deck names none, or null. */
export const pollServer = () => read(SERVER) ?? (document.querySelector('meta[name="mdeck-live"]') ? location.origin : null)
export const hasKey = server => !!read(serverKeyName(server))
export const forgetKey = server => localStorage.removeItem(serverKeyName(server))

// Each opened deck gets a join code of its own: everybody starts from the same
// example, and a code taken from its title would bring their polls together.
function joinCode() {
  const [id, code] = (read(JOIN) ?? '').split(' ')
  if (id === deck.id && code) return code
  const next = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000)
  try { localStorage.setItem(JOIN, `${deck.id} ${next}`) } catch {}
  return next
}

/** What the deck's page tells src/live/client.js: { server, code }, or {}. */
export function liveSession() {
  const server = pollServer()
  return server ? { server, code: joinCode() } : {}
}

/** Keeps a server and its code once the server has accepted them. */
export async function connect(address, key) {
  const typed = address.trim()
  let server
  try { server = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`).origin } catch { throw new Error('That is not a server address. It looks like https://slides.example.org') }
  let info
  try {
    const response = await fetch(`${server}/info`, { headers: { Authorization: `Bearer ${key.trim()}` }, cache: 'no-store' })
    if (!response.ok) throw new Error()
    info = await response.json()
  } catch { throw new Error(`No MDeck server answers at ${server}`) }
  if (!info.canReset) throw new Error('The server does not accept this code')
  localStorage.setItem(serverKeyName(server), key.trim())
  return server
}
export const keepServer = server => localStorage.setItem(SERVER, server)
