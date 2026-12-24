// Live polls where an MDeck server hands out this page (src/live/editor.js):
// the deck gets a join code there, and a token that may steer its polls. A
// deck with a `server:` of its own uses that one instead.
import { deck } from './deck.js'

const KEY = 'mdeck-browser-live'
const isServed = () => !!document.querySelector('meta[name="mdeck-live"]')

const kept = () => {
  try {
    const session = JSON.parse(localStorage.getItem(KEY))
    return session?.id === deck.id && session.code && session.token ? session : null
  } catch { return null }
}

// Asks the server for a session unless the kept one still holds: a server
// without a key forgets its sessions when it restarts.
async function find() {
  const session = kept()
  if (session) {
    const response = await fetch(`/info?session=${session.code}`, { headers: { Authorization: `Bearer ${session.token}` }, cache: 'no-store' })
    if (!response.ok || (await response.json()).canReset) return session
  }
  const response = await fetch('./session', { method: 'POST' })
  if (!response.ok) return session
  const next = { id: deck.id, ...await response.json() }
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}

/** { server, code, token }, or {} where polls have no server. */
export async function liveSession() {
  if (!isServed()) return {}
  try {
    // One at a time: the presenter's page and its frames open together and need the same code.
    const session = await (navigator.locks ? navigator.locks.request(KEY, find) : find())
    return session ? { server: location.origin, code: session.code, token: session.token } : {}
  } catch (error) {
    console.warn(`Polls are off: ${error.message}`)
    return {}
  }
}
