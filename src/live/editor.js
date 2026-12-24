// The browser-only editor (browser/, a prototype) on a standalone server:
// `mdeck server --editor <folder>` hands out its built files at /edit/. The
// server keeps no decks; they stay in the browser of whoever writes them.
//
// For live polls the editor's page asks for a session of its own: a join code
// and a token that may steer that code's rooms and no others. Whoever writes a
// deck here therefore never needs the server's key.
import { createHmac, randomBytes, randomInt } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { clientAddress, createLimiter, keyMatches } from './rooms.js'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
}

// Seven digits: a deck's own code (code.js) has six unless it sets one, so a
// code from here is not one that a deck elsewhere already uses.
const newCode = () => String(randomInt(1000000, 10000000))

export function editorRoutes({ dir, key = null, rooms, sessionLimit = createLimiter({ burst: 20, perMs: 60000 }) }) {
  const root = resolve(dir)
  if (!existsSync(resolve(root, 'editor.html'))) throw new Error(`${dir} has no editor.html: build the editor first with  npm run build:browser-editor`)
  // Nothing is stored for a session. With a key its token outlives a restart.
  const secret = key ?? randomBytes(32)
  const tokenFor = code => createHmac('sha256', secret).update(`mdeck-edit:${code}`).digest('hex')

  function file(pathname) {
    let path
    try { path = resolve(root, `.${decodeURIComponent(pathname)}`) } catch { return null }
    if (path.includes('\0') || !path.startsWith(root + sep)) return null
    return statSync(path, { throwIfNoEntry: false })?.isFile() ? path : null
  }

  /** Answers a request and says whether it was one for the editor. */
  function handle(request, response) {
    const { pathname, search } = new URL(request.url, 'http://localhost')
    if (pathname !== '/edit' && !pathname.startsWith('/edit/')) return false
    const send = (status, headers, body) => {
      response.writeHead(status, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', ...headers })
      response.end(request.method === 'HEAD' ? undefined : body)
      return true
    }
    const json = (status, body) => send(status, { 'Content-Type': 'application/json; charset=utf-8' }, JSON.stringify(body))
    if (pathname === '/edit/session') {
      if (request.method !== 'POST') return json(405, { error: 'Use POST' })
      if (!sessionLimit(clientAddress(request))) return json(429, { error: 'Too many new sessions; wait a minute' })
      let code
      do code = newCode(); while (rooms.has(code))
      return json(201, { code, token: tokenFor(code) })
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'Use GET' })
    // /edit/ alone is the deck's page, as in `mdeck edit`; people want the editor.
    if (pathname === '/edit' || (pathname === '/edit/' && !search)) return send(302, { Location: '/edit/editor.html' })
    const path = file(pathname === '/edit/' ? '/index.html' : pathname.slice('/edit'.length))
    if (!path) return json(404, { error: 'Not found' })
    const type = TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'
    // The names in _mdeck/ change with their content.
    const headers = { 'Content-Type': type, 'Cache-Control': pathname.startsWith('/edit/_mdeck/') ? 'public, max-age=31536000, immutable' : 'no-cache' }
    if (extname(path) !== '.html') return send(200, headers, readFileSync(path))
    // Says that this host has rooms (browser/live.js); a plain file server does not.
    return send(200, { ...headers, 'Content-Security-Policy': "frame-ancestors 'self'" }, readFileSync(path, 'utf8').replace('<head>', '<head>\n    <meta name="mdeck-live" content="session" />'))
  }

  /** Whether the request brings the token of the session that `room` belongs to. */
  function allows(request, room) {
    const code = /^(\d{7})(?:\.|$)/.exec(room ?? '')?.[1]
    return !!code && keyMatches(request, tokenFor(code))
  }

  return { handle, allows }
}
