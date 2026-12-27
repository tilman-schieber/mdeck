// The browser-only editor (browser/) on a standalone server:
// `mdeck server --editor <folder>` hands out its built files at /edit/. The
// server keeps no decks; they stay in the browser of whoever writes them.
// Polls work as for any deck: whoever steers them types the server's key into
// the editor (src/editor/components/ServerForm.jsx).
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
}

/** Returns a function that answers a request and says whether it was one for the editor. */
export function editorRoutes({ dir }) {
  const root = resolve(dir)
  if (!existsSync(resolve(root, 'editor.html'))) throw new Error(`${dir} has no editor.html: build the editor first with  npm run build:browser-editor`)

  function file(pathname) {
    let path
    try { path = resolve(root, `.${decodeURIComponent(pathname)}`) } catch { return null }
    if (path.includes('\0') || !path.startsWith(root + sep)) return null
    return statSync(path, { throwIfNoEntry: false })?.isFile() ? path : null
  }

  return (request, response) => {
    const { pathname, search } = new URL(request.url, 'http://localhost')
    if (pathname !== '/edit' && !pathname.startsWith('/edit/')) return false
    const send = (status, headers, body) => {
      response.writeHead(status, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', ...headers })
      response.end(request.method === 'HEAD' ? undefined : body)
      return true
    }
    const json = (status, body) => send(status, { 'Content-Type': 'application/json; charset=utf-8' }, JSON.stringify(body))
    if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'Use GET' })
    // /edit/ alone is the deck's page, as in `mdeck edit`; people want the editor.
    if (pathname === '/edit' || (pathname === '/edit/' && !search)) return send(302, { Location: '/edit/editor.html' })
    const path = file(pathname === '/edit/' ? '/index.html' : pathname.slice('/edit'.length))
    if (!path) return json(404, { error: 'Not found' })
    const type = TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'
    // The built scripts and styles change their names with their content.
    const headers = { 'Content-Type': type, 'Cache-Control': /^\/edit\/_mdeck\/[^/]+-[\w-]{8}\.\w+$/.test(pathname) ? 'public, max-age=31536000, immutable' : 'no-cache' }
    if (extname(path) !== '.html') return send(200, headers, readFileSync(path))
    // Says that this host takes polls (browser/live.js); a plain file server does not.
    return send(200, { ...headers, 'Content-Security-Policy': "frame-ancestors 'self'" }, readFileSync(path, 'utf8').replace('<head>', '<head>\n    <meta name="mdeck-live" content="here" />'))
  }
}
