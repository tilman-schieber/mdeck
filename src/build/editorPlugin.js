// Local editing API for `mdeck edit`. The server is a guarded file writer:
// it only ever writes the one deck path, rejects stale writes with the
// current content, and tells the editor when the file changed on disk.
// Before its first write it copies the file into .mdeck-backups/ beside it.
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync, rmSync, unlinkSync } from 'node:fs'
import { resolve, basename, dirname, relative } from 'node:path'
import { loadRegistry, removedBuiltIns, serializeRegistry, userExtensionsDir } from '../extensions/discover.js'
import { findEntry, installedPackages, keyOf, loadCatalogue, PackageError } from '../extensions/packages.js'
import { installHere, removeHere, target } from '../extensions/installed.js'
import { savePicture } from './pictures.js'
import { createRequire } from 'node:module'
import { ManifestError, KINDS, ID_RE, MANIFEST_FILENAME, parseManifestText, validateManifest } from '../extensions/manifest.js'

const VERSION = createRequire(import.meta.url)('../../package.json').version

const BODY_LIMIT = 32 * 1024 * 1024
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

export function hashSource(source) {
  return createHash('sha1').update(source, 'utf8').digest('hex')
}

export const BACKUP_DIR = '.mdeck-backups'
const BACKUPS_KEPT = 10

// Copies the deck as it is now to .mdeck-backups/<name>-<time>.md and keeps
// the newest few copies of this deck.
export function backupDeck(abs, source, now = new Date()) {
  const dir = resolve(dirname(abs), BACKUP_DIR)
  mkdirSync(dir, { recursive: true })
  const name = basename(abs).replace(/\.md$/i, '')
  const stamp = now.toISOString().replace(/[:.]/g, '-').replace(/-\d{3}Z$/, 'Z')
  const file = resolve(dir, `${name}-${stamp}.md`)
  writeFileSync(file, source, 'utf8')
  const prefix = `${name}-`
  const copies = readdirSync(dir).filter(entry => entry.startsWith(prefix) && /^\d{4}-\d{2}-\d{2}T[\d-]+Z\.md$/.test(entry.slice(prefix.length))).sort()
  for (const old of copies.slice(0, -BACKUPS_KEPT)) unlinkSync(resolve(dir, old))
  return file
}

// A write to a file that is gone (moved or deleted) is `missing`, so the
// editor keeps its text and tries again, rather than a conflict.
export function createDeckFile(abs, { backup = true } = {}) {
  let backupFile = null
  const read = () => {
    const source = readFileSync(abs, 'utf8')
    return { source, hash: hashSource(source) }
  }
  return {
    path: abs,
    read,
    write(source, base) {
      if (!existsSync(abs)) return { ok: false, missing: true }
      const current = read()
      if (base !== current.hash) return { ok: false, conflict: true, ...current }
      if (backup && !backupFile && source !== current.source) backupFile = backupDeck(abs, current.source)
      const temp = `${abs}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
      try {
        writeFileSync(temp, source, 'utf8')
        renameSync(temp, abs)
      } catch (error) {
        rmSync(temp, { force: true })
        throw error
      }
      return { ok: true, hash: hashSource(source) }
    },
    get backupFile() { return backupFile },
  }
}

function hostname(host = '') {
  const match = host.match(/^(\[[^\]]*\]|[^:]+)(?::\d+)?$/)
  return match ? match[1].toLowerCase() : ''
}

// Names under .localhost always mean this computer and are never looked up
// in DNS (RFC 6761), so local proxies such as `name.localhost` count too.
const isLoopbackName = name => LOOPBACK.has(name) || name.endsWith('.localhost')

// Browsers send Origin on cross-site requests; a page served by this server
// has the same host. Everything else is refused, and only loopback hosts are
// served at all.
export const TUNNEL_MARK = 'x-mdeck-tunnel'

export function isAllowedRequest(request) {
  // Through `mdeck run --server` every request arrives from this computer; the
  // tunnel marks them (src/build/tunnelClient.js), and they must show a paired
  // device's token instead.
  if (request.headers[TUNNEL_MARK] != null) return false
  const peer = request.socket?.remoteAddress
  if (peer && peer !== '::1' && !/^(?:::ffff:)?127\.\d+\.\d+\.\d+$/.test(peer)) return false
  const host = request.headers.host ?? ''
  if (!isLoopbackName(hostname(host))) return false
  const origin = request.headers.origin
  if (origin == null) return true
  try { return new URL(origin).host.toLowerCase() === host.toLowerCase() } catch { return false }
}

export function send(response, status, body) {
  const text = JSON.stringify(body)
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  response.end(text)
}

export function readBody(request, limit = BODY_LIMIT) {
  return new Promise((resolvePromise, reject) => {
    const chunks = []
    let size = 0
    request.on('data', chunk => {
      size += chunk.length
      if (size > limit) { reject(Object.assign(new Error('Request body too large'), { status: 413 })); request.destroy(); return }
      chunks.push(chunk)
    })
    request.on('end', () => resolvePromise(Buffer.concat(chunks)))
    request.on('error', reject)
  })
}

export async function readJson(request) {
  const type = request.headers['content-type'] ?? ''
  if (!/^application\/json\b/i.test(type)) throw Object.assign(new Error('Send JSON with Content-Type: application/json'), { status: 415 })
  const body = await readBody(request)
  try { return JSON.parse(body.toString('utf8')) } catch { throw Object.assign(new Error('Request body is not valid JSON'), { status: 400 }) }
}

// ─── Deck-local extensions ────────────────────────────────────────────────
// Extension folders beside the deck can be read, written and removed. Built-in
// extensions are readable only. File names are plain basenames inside the
// extension folder; the manifest must validate before anything is written.

const FILE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const TEXT_FILE_RE = /\.(toml|jsx|js|css|md|txt|json)$/i

export function createExtensionStore(deckDir, { registryFor }) {
  const root = resolve(deckDir, 'extensions')
  const folder = id => resolve(root, id)
  const check = (kind, id) => {
    if (!KINDS.includes(kind)) throw Object.assign(new Error('Unknown extension kind'), { status: 400 })
    if (typeof id !== 'string' || !ID_RE.test(id)) throw Object.assign(new Error('Extension ids use lowercase letters, digits and hyphens and start with a letter'), { status: 400 })
  }
  const readFolder = dir => Object.fromEntries(readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isFile() && TEXT_FILE_RE.test(entry.name) && FILE_NAME_RE.test(entry.name))
    .map(entry => [entry.name, readFileSync(resolve(dir, entry.name), 'utf8')]))
  return {
    root,
    read(kind, id) {
      check(kind, id)
      const record = registryFor()[`${kind}s`][id]
      if (!record) throw Object.assign(new Error(`No ${kind} "${id}"`), { status: 404 })
      return { kind, id, source: record.source, dir: record.dir, files: readFolder(record.dir), manifest: record.manifest }
    },
    // Validates the manifest against the files that will exist, then writes.
    write(kind, id, files) {
      check(kind, id)
      if (!files || typeof files !== 'object' || Array.isArray(files)) throw Object.assign(new Error('Expected files: { name: text | null }'), { status: 400 })
      for (const [name, text] of Object.entries(files)) {
        if (!FILE_NAME_RE.test(name) || !TEXT_FILE_RE.test(name)) throw Object.assign(new Error(`Cannot write "${name}"`), { status: 400 })
        if (text !== null && typeof text !== 'string') throw Object.assign(new Error(`"${name}" must be text or null`), { status: 400 })
      }
      const registry = registryFor()
      const existing = registry[`${kind}s`][id]
      if (existing && existing.source !== 'local') throw Object.assign(new Error(`"${id}" is ${existing.source === 'user' ? 'installed for every deck' : 'built into mdeck'}; copy it into this deck under a new id to change it`), { status: 403 })
      for (const other of KINDS.filter(k => k !== kind)) if (registry[`${other}s`][id]) throw Object.assign(new Error(`"${id}" is already a ${other}`), { status: 409 })
      const dir = folder(id)
      const current = existsSync(dir) ? readFolder(dir) : {}
      const next = { ...current }
      for (const [name, text] of Object.entries(files)) { if (text === null) delete next[name]; else next[name] = text }
      if (typeof next[MANIFEST_FILENAME] !== 'string') throw Object.assign(new Error(`${MANIFEST_FILENAME} is required`), { status: 400 })
      const manifestPath = resolve(dir, MANIFEST_FILENAME)
      const record = validateManifest(parseManifestText(next[MANIFEST_FILENAME], manifestPath), {
        file: manifestPath, dir, folderName: id, fileExists: path => Object.hasOwn(next, relative(dir, path)),
      })
      if (record.kind !== kind) throw Object.assign(new Error(`The manifest says kind = "${record.kind}", not "${kind}"`), { status: 400 })
      mkdirSync(dir, { recursive: true })
      for (const [name, text] of Object.entries(files)) {
        const path = resolve(dir, name)
        if (text === null) { if (existsSync(path)) unlinkSync(path) } else writeFileSync(path, text, 'utf8')
      }
      return { kind, id, dir, files: readFolder(dir) }
    },
    remove(kind, id) {
      check(kind, id)
      const record = registryFor()[`${kind}s`][id]
      if (!record) throw Object.assign(new Error(`No ${kind} "${id}"`), { status: 404 })
      if (record.source !== 'local') throw Object.assign(new Error(`"${id}" is ${record.source === 'user' ? 'installed for every deck; remove it with mdeck themes remove --global' : 'built into mdeck and cannot be removed'}`), { status: 403 })
      rmSync(record.dir, { recursive: true, force: true })
      return { kind, id }
    },
  }
}

export function editorMiddleware(deckFile, { registryFor, extensions = createExtensionStore(dirname(deckFile.path), { registryFor }), pictureAdded = async () => {} }) {
  return async (request, response, next) => {
    const pathname = new URL(request.url, 'http://localhost').pathname
    if (!isAllowedRequest(request)) return send(response, 403, { error: 'Requests are only accepted from this editor on this computer' })
    try {
      const extension = pathname.match(/^\/extension\/([a-z]+)\/([^/]+)$/)
      if (extension) {
        const [, kind, id] = extension
        if (request.method === 'GET') return send(response, 200, extensions.read(kind, id))
        if (request.method === 'PUT') {
          const body = await readJson(request)
          const result = extensions.write(kind, id, body?.files)
          return send(response, 200, { ...result, registry: serializeRegistry(registryFor()) })
        }
        if (request.method === 'DELETE') {
          const result = extensions.remove(kind, id)
          return send(response, 200, { ...result, registry: serializeRegistry(registryFor()) })
        }
        response.setHeader('Allow', 'GET, PUT, DELETE')
        return send(response, 405, { error: 'Method not allowed' })
      }
      // Themes and palettes: what mdeck and the repository offer, and
      // installing or removing one for every deck (as mdeck themes does).
      if (pathname === '/themes/catalogue' && request.method === 'GET') {
        const catalogue = await loadCatalogue()
        const hidden = removedBuiltIns()
        const installed = installedPackages(userExtensionsDir())
        const entries = catalogue.entries.map(({ dir, ...entry }) => {
          const key = keyOf(entry.kind, entry.id)
          const removed = entry.builtIn && hidden.includes(key)
          return { ...entry, removed, available: Boolean(installed[key]) || (entry.builtIn && !removed), ...(entry.preview ? { preview: new URL(entry.preview, catalogue.url).href } : {}) }
        })
        return send(response, 200, { url: catalogue.url, offline: catalogue.offline, entries })
      }
      if (pathname === '/themes/install' && request.method === 'POST') {
        const body = await readJson(request)
        const kind = String(body?.kind ?? ''), id = String(body?.id ?? '')
        const catalogue = await loadCatalogue()
        findEntry(catalogue, kind, id)
        const steps = await installHere(catalogue, kind, id, target(null, false), { mdeckVersion: VERSION })
        return send(response, 200, { steps, registry: serializeRegistry(registryFor()) })
      }
      if (pathname === '/themes/remove' && request.method === 'POST') {
        const body = await readJson(request)
        const removed = removeHere(String(body?.kind ?? ''), String(body?.id ?? ''), target(null, false))
        return send(response, 200, { removed, registry: serializeRegistry(registryFor()) })
      }
      if (pathname === '/deck' && request.method === 'GET') {
        const registry = registryFor()
        const where = deckFile.designOnly ? { path: dirname(deckFile.path), name: basename(dirname(deckFile.path)), designOnly: true } : { path: deckFile.path, name: basename(deckFile.path) }
        return send(response, 200, { ...where, ...deckFile.read(), registry: serializeRegistry(registry), warnings: registry.warnings })
      }
      if (pathname === '/source' && request.method === 'POST' && deckFile.designOnly) return send(response, 403, { error: 'There is no deck to save: the design page was started without one' })
      if (pathname === '/source' && request.method === 'POST') {
        const body = await readJson(request)
        if (typeof body?.source !== 'string' || typeof body?.base !== 'string') return send(response, 400, { error: 'Expected { source: string, base: string }' })
        const result = deckFile.write(body.source, body.base)
        if (result.ok) return send(response, 200, { hash: result.hash })
        if (result.missing) return send(response, 404, { error: 'The slide file is no longer where it was' })
        return send(response, 409, { error: 'conflict', source: result.source, hash: result.hash })
      }
      // A picture for a slide, as the request's body: kept in img/ beside the deck.
      if (pathname === '/picture' && request.method === 'POST') {
        if (deckFile.designOnly) return send(response, 403, { error: 'There is no deck to add a picture to' })
        const type = String(request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
        const { file, path, added } = savePicture(dirname(deckFile.path), { name: new URL(request.url, 'http://localhost').searchParams.get('name'), type, data: await readBody(request) })
        if (added) await pictureAdded(file)
        return send(response, 200, { path })
      }
      if (['/deck', '/source'].includes(pathname)) { response.setHeader('Allow', pathname === '/deck' ? 'GET' : 'POST'); return send(response, 405, { error: 'Method not allowed' }) }
      return next()
    } catch (error) {
      if (error instanceof PackageError) return send(response, 400, { error: error.message })
      if (error instanceof ManifestError) return send(response, 400, { error: error.message })
      return send(response, error.status ?? 500, { error: error.message })
    }
  }
}

// Vite serves a new file beside the deck once its watcher has seen it; until
// then the preview would show a missing picture. Gives up after two seconds.
function watched(watcher, file) {
  return new Promise(done => {
    const finish = () => { clearTimeout(timer); watcher.off('add', added); setImmediate(done) }
    const added = path => { if (resolve(path) === file) finish() }
    const timer = setTimeout(finish, 2000)
    watcher.on('add', added)
  })
}

// A deck that is only text and is never written: what the design page shows
// when `mdeck design` starts it without a deck. `abs` places it in the folder
// whose extensions are edited.
export function createSampleDeck(abs, source) {
  return { path: abs, designOnly: true, read: () => ({ source, hash: hashSource(source) }), write: () => ({ ok: false, conflict: true, source, hash: hashSource(source) }), backupFile: null }
}

// `source` is given for `mdeck design` without a deck: the editing API then
// serves it read-only and only extensions are written.
export function editorPlugin(slidesPath, { source = null } = {}) {
  const abs = resolve(slidesPath)
  const deckFile = source === null ? createDeckFile(abs) : createSampleDeck(abs, source)
  return {
    name: 'vite-plugin-mdeck-editor',
    configureServer(server) {
      server.middlewares.use('/__mdeck', editorMiddleware(deckFile, { registryFor: () => loadRegistry(abs), pictureAdded: file => watched(server.watcher, file) }))
      if (source !== null) return
      server.watcher.add(abs)
      let timer
      // Every change is announced, the editor's own saves too: each page
      // knows the hash it last saved and ignores that one, so a save from
      // another page (a second editor tab, the design page) reaches it.
      const changed = file => {
        if (resolve(file) !== abs) return
        clearTimeout(timer)
        timer = setTimeout(() => {
          let content
          try { content = readFileSync(abs, 'utf8') } catch { return }
          server.ws.send('mdeck:deck-changed', { hash: hashSource(content) })
        }, 75)
      }
      server.watcher.on('change', changed)
      server.watcher.on('add', changed)
    },
    // The deck sits in Vite's public folder, so deleting or moving it would
    // reload every page; the editor keeps its text and saves again once the
    // file is back.
    hotUpdate({ type, file }) {
      if (source === null && type === 'delete' && resolve(file) === abs) return []
    },
  }
}
