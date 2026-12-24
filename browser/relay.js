// Lets an iPad or a phone present the deck kept in this browser, as
// `mdeck run --server` does (src/build/tunnelClient.js; the server's end is
// src/live/tunnel.js): the presenter view keeps one connection open to the
// MDeck server, and answers what a paired device asks for down it. That is
// the deck as one page, and its drawings; all else goes through the
// server's rooms. The server passes the slides on and keeps nothing.
import { deck, onFilesChange, store } from './deck.js'
import { drawnInk, inkLogKey, savedInk } from './ink.js'
import { relayLoader } from './readerFile.js'
import { liveCode, liveServer, serverKeyName } from '../src/live/client.js'

// The address, one-time offers and paired devices, for all presenter views
// of this browser; the one that holds the lock keeps the connection.
const STATE = 'mdeck-browser-relay'
const OFFER_MS = 10 * 60 * 1000, KEPT_MS = 12 * 60 * 60 * 1000
const CHUNK = 192 * 1024
const random = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll('+', '-').replaceAll('/', '_')
const base64 = bytes => { let text = ''; for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768)); return btoa(text) }

function saved() {
  try {
    const state = JSON.parse(localStorage.getItem(STATE))
    if (state?.deck === deck.id && state.server === liveServer() && Date.now() - state.at < KEPT_MS) return state
  } catch {}
  return null
}
const keep = state => { state.at = Date.now(); localStorage.setItem(STATE, JSON.stringify(state)); return state }

export const devices = () => saved()?.tokens.length ?? 0

/** The address a device opens to present: works once, for ten minutes. */
export async function pair(layout) {
  const server = liveServer()
  const state = saved() ?? { id: random(), deck: deck.id, server, offers: {}, tokens: [] }
  const offer = random()
  state.offers = Object.fromEntries([...Object.entries(state.offers).filter(([, until]) => until > Date.now()), [offer, Date.now() + OFFER_MS]])
  keep(state)
  host()
  await connected()
  return `${server}/t/${state.id}/?view=presenter&layout=${layout === 'remote' ? 'remote' : 'slide'}&pair=${offer}`
}

export function unpair() {
  localStorage.removeItem(STATE)
  tunnel?.stop()
}

/** A presenter view that opens, or is loaded again, takes the connection up. */
export function resume() { if (saved()?.tokens.length) host() }

let tunnel = null, waiting = false, elsewhere = false
function host() {
  if (tunnel || waiting) return
  if (!navigator.locks) { serve(); return }
  waiting = true
  navigator.locks.request('mdeck-browser-relay', { ifAvailable: true }, lock => { elsewhere = !lock; if (lock) { waiting = false; return serve() } })
    // Another presenter view has it: wait for that one to close.
    .then(() => { if (elsewhere) navigator.locks.request('mdeck-browser-relay', () => { waiting = elsewhere = false; if (saved()) return serve() }) })
}

function connected() {
  return new Promise((done, fail) => {
    const until = Date.now() + 8000
    const look = () => {
      if (elsewhere || tunnel?.up) return done()
      if (Date.now() > until) { unpair(); return fail(new Error('The server did not let this page connect. It may need an update to this version of mdeck, or the web server in front of it does not pass WebSockets on.')) }
      setTimeout(look, 100)
    }
    look()
  })
}

// Resolves when it is stopped.
function serve() {
  const { id, server } = saved()
  let socket = null, timer = null, wait = 1000, over
  const ended = new Promise(done => { over = done })
  const send = message => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)) }
  const push = () => send({ t: 'tokens', tokens: saved()?.tokens ?? [], session: liveCode() })
  const changed = event => { if (event.key !== STATE) return; if (saved()?.id === id) push(); else tunnel?.stop() }
  tunnel = {
    up: false,
    stop() {
      clearTimeout(timer)
      window.removeEventListener('storage', changed)
      tunnel = null
      socket?.close(1000)
      over()
    },
  }
  const mine = tunnel
  window.addEventListener('storage', changed)

  function connect() {
    const key = base64(new TextEncoder().encode(localStorage.getItem(serverKeyName(server)) ?? '')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
    socket = new WebSocket(`${server.replace(/^http/, 'ws')}/tunnel/${id}`, ['mdeck-tunnel', `mdeck-key.${key}`])
    socket.onopen = () => { mine.up = true; wait = 1000; push() }
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data)
      if (message.t === 'wsopen') send({ t: 'wsclose', id: message.id, code: 1008 })
      if (message.t === 'req') reply(message).catch(error => { console.warn(error); send({ t: 'err', id: message.id, status: 500, message: 'The presenter\'s computer could not answer' }) })
    }
    socket.onclose = () => {
      mine.up = false
      if (tunnel !== mine) return
      timer = setTimeout(connect, wait)
      wait = Math.min(wait * 2, 15000)
    }
  }

  async function reply(message) {
    const { status, headers, body } = await answer({ ...message, base: `/t/${id}/`, push })
    send({ t: 'head', id: message.id, status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } })
    for (let at = 0; at < body.length; at += CHUNK) {
      while (socket?.bufferedAmount > 8 * 1024 * 1024) await new Promise(done => setTimeout(done, 20))
      send({ t: 'data', id: message.id, b: base64(body.subarray(at, at + CHUNK)) })
    }
    send({ t: 'end', id: message.id })
  }
  connect()
  return ended
}

// The deck as one packed page. Its frames ask for it again, so each version
// has an address the device keeps.
let page = null
onFilesChange(() => { page = null })
async function deckPage() {
  const now = store.read()
  const version = `${now.hash}:${JSON.stringify(drawnInk(now))?.length}`
  if (page?.version === version) return page
  const { readerFile } = await import('./share.js')
  const { html } = await readerFile({ notes: true, languages: true, session: { server: liveServer(), code: liveCode() } })
  const packed = new Blob([html]).stream().pipeThrough(new CompressionStream('gzip'))
  return page = { version, name: `deck-${random()}`, bytes: new Uint8Array(await new Response(packed).arrayBuffer()) }
}

const text = value => new TextEncoder().encode(value)
const json = (status, value) => ({ status, headers: { 'content-type': 'application/json; charset=utf-8' }, body: text(JSON.stringify(value)) })

async function answer({ method, path, headers = {}, body, base, push }) {
  const { pathname } = new URL(path, 'http://localhost')
  const asked = pathname.startsWith(base) ? pathname.slice(base.length) : null
  const state = saved()
  const given = () => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body ?? ''), letter => letter.charCodeAt(0))))
  const paired = !!state?.tokens.includes(String(headers.authorization ?? '').replace(/^Bearer\s+/i, ''))

  if (method === 'GET' && asked === '') return { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: text(relayLoader((await deckPage()).name)) }
  if (method === 'GET' && asked && asked === page?.name) return { status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=86400, immutable' }, body: page.bytes }
  if (method === 'GET' && asked === '__mdeck/pair/status') return json(200, { paired })
  if (method === 'POST' && asked === '__mdeck/pair/claim') {
    const { token: offer } = given()
    if (typeof offer !== 'string' || !(state?.offers[offer] > Date.now())) return json(403, { error: 'This pairing code was used or is too old; show a new one in the presenter view' })
    const token = random()
    delete state.offers[offer]
    state.tokens.push(token)
    keep(state)
    push()
    return json(200, { token })
  }
  if (asked === '__mdeck/ink' && method === 'GET' && paired) return json(200, inkNow())
  if (asked === '__mdeck/ink/ops' && method === 'POST' && paired) {
    // Kept like a drawing made here (src/runtime/ink/controller.js).
    const { ops } = given()
    const key = inkLogKey(deck)
    localStorage.setItem(key, JSON.stringify([...JSON.parse(localStorage.getItem(key) ?? '[]'), ...ops]))
    return json(200, { deckHash: store.read().hash })
  }
  return json(403, { error: 'This address is not shared' })
}

const inkNow = () => { const now = store.read(); return { ink: drawnInk(now) ?? savedInk(now), deckHash: now.hash } }
