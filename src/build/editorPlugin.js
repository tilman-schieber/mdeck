// Local editing API for `mdeck edit`. The server is a guarded file writer:
// of the slides it only ever writes the one deck path (a new language of the
// deck gets a file of its own, never an existing one), rejects stale writes with the
// current content, and tells the editor when the file changed on disk.
// Before its first write it copies the file into .mdeck-backups/ beside it.
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync, rmSync, unlinkSync } from 'node:fs'
import { resolve, basename, dirname, extname, sep } from 'node:path'
import { extensionRoots, loadRegistry, serializeRegistry } from '../extensions/discover.js'
import { PackageError } from '../extensions/packages.js'
import { installForAll, offeredPackages, removeHere, target } from '../extensions/installed.js'
import { packedDeck } from './packedDeck.js'
import { savePicture } from './pictures.js'
import { createRequire } from 'node:module'
import { ManifestError } from '../extensions/manifest.js'
import { createExtensionStore } from '../extensions/store.js'
import { isLanguageCode, languageOfFile, sharedName } from '../core/languages.js'
import { readRecord, recordFileFor, writeRecord } from '../core/translations.js'
import { aiMiddleware } from './aiPlugin.js'
import { readReferences, writeReferences } from './references.js'
import { listDataFiles, readDataFile, writeDataFile } from './dataTables.js'
import { parseSlides } from '../core/parseSlides.js'
import { expandDeck } from './include.js'
import { drawnSlides } from '../core/drawnSlides.js'
import { resultsReport } from '../core/resultsReport.js'
export { createExtensionStore }

const VERSION = createRequire(import.meta.url)('../../package.json').version

const BODY_LIMIT = 32 * 1024 * 1024
const VIDEO_LIMIT = 1024 * 1024 * 1024
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

export function hashSource(source) {
  return createHash('sha1').update(source, 'utf8').digest('hex')
}

export const BACKUP_DIR = '.mdeck-backups'
const BACKUPS_KEPT = 10

// Copies the deck as it is now to .mdeck-backups/<name>-<time>.md and keeps
// the newest few copies of this deck.
export function backupDeck(abs, source, now = new Date(), beside = dirname(abs)) {
  const dir = resolve(beside, BACKUP_DIR)
  mkdirSync(dir, { recursive: true })
  const ending = extname(abs), name = basename(abs, ending)
  const stamp = now.toISOString().replace(/[:.]/g, '-').replace(/-\d{3}Z$/, 'Z')
  const file = resolve(dir, `${name}-${stamp}${ending}`)
  writeFileSync(file, source, 'utf8')
  const prefix = `${name}-`
  const copies = readdirSync(dir).filter(entry => entry.startsWith(prefix) && entry.endsWith(ending) && /^\d{4}-\d{2}-\d{2}T[\d-]+Z$/.test(entry.slice(prefix.length, entry.length - ending.length))).sort()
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

// The deck in its languages: the files beside it that share its name, and the
// record of what belongs together (core/translations.js).
export function createLanguageFiles(abs) {
  const dir = dirname(abs), own = basename(abs)
  const refuse = (message, status = 400) => { throw Object.assign(new Error(message), { status }) }
  const isOne = name => typeof name === 'string' && name === basename(name) && !/[\\/]/.test(name) && sharedName(name) === sharedName(own) && (name === own || name === `${sharedName(own)}.md` || !!languageOfFile(name))
  const record = resolve(dir, recordFileFor(own))
  return {
    read: () => ({ file: own, files: Object.fromEntries(readdirSync(dir).filter(name => /\.md$/i.test(name) && isOne(name)).sort().map(name => [name, readFileSync(resolve(dir, name), 'utf8')])), record: existsSync(record) ? readFileSync(record, 'utf8') : null }),
    add(name, source) {
      if (!isOne(name) || !isLanguageCode(languageOfFile(name)?.lang)) refuse(`${name} is not another language of this deck`)
      if (typeof source !== 'string') refuse('Expected { file: string, source: string }')
      try { writeFileSync(resolve(dir, name), source, { encoding: 'utf8', flag: 'wx' }) } catch (error) { if (error.code === 'EEXIST') refuse(`There is a ${name} already`, 409); throw error }
    },
    keep(text) {
      if (typeof text !== 'string') refuse('Expected { record: string }')
      const temp = `${record}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
      // Only what it can hold is written.
      try { writeFileSync(temp, writeRecord(readRecord(text)), 'utf8'); renameSync(temp, record) } catch (error) { rmSync(temp, { force: true }); throw error }
    },
    path(name) { return isOne(name) && existsSync(resolve(dir, name)) ? resolve(dir, name) : refuse(`There is no ${name}`, 404) },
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

export function editorMiddleware(deckFile, { registryFor, extensions = createExtensionStore(dirname(deckFile.path), { registryFor }), pictureAdded = async () => {}, languages = createLanguageFiles(deckFile.path), openOther = null, resultsFile = null, inkFile = null }) {
  // The deck as it is presented, with the slides it includes.
  const presented = () => { const { source } = deckFile.read(); try { return parseSlides(expandDeck(deckFile.path, { source }).source) } catch { return parseSlides(source) } }
  const drawings = ink => ({ slides: drawnSlides(ink, presented()), ink })
  // The files of numbers that were copied before their first change.
  const copied = new Set()
  const beforeWrite = (path, text) => { if (!copied.has(path)) backupDeck(path, text, new Date(), dirname(deckFile.path)); copied.add(path) }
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
        return send(response, 200, await offeredPackages())
      }
      if (pathname === '/themes/install' && request.method === 'POST') {
        const body = await readJson(request)
        const steps = await installForAll(String(body?.kind ?? ''), String(body?.id ?? ''), { mdeckVersion: VERSION })
        return send(response, 200, { steps, registry: serializeRegistry(registryFor()) })
      }
      if (pathname === '/themes/remove' && request.method === 'POST') {
        const body = await readJson(request)
        const removed = removeHere(String(body?.kind ?? ''), String(body?.id ?? ''), target(null, false))
        return send(response, 200, { removed, registry: serializeRegistry(registryFor()) })
      }
      if (pathname === '/deck' && request.method === 'GET') {
        const registry = registryFor()
        const packed = packedDeck(deckFile.path)
        const where = deckFile.designOnly ? { path: dirname(deckFile.path), name: basename(dirname(deckFile.path)), designOnly: true } : { path: packed?.file ?? deckFile.path, name: basename(packed?.file ?? deckFile.path), notice: packed?.notice ?? null }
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
      if (pathname === '/languages') {
        if (deckFile.designOnly) return send(response, 403, { error: 'There is no deck here' })
        if (request.method === 'GET') return send(response, 200, languages.read())
        if (!['POST', 'PUT'].includes(request.method)) { response.setHeader('Allow', 'GET, POST, PUT'); return send(response, 405, { error: 'Method not allowed' }) }
        const body = await readJson(request)
        if (request.method === 'POST') languages.add(body?.file, body?.source); else languages.keep(body?.record)
        return send(response, 200, {})
      }
      // The editor of another language: a server of its own beside this one.
      if (pathname === '/languages/open' && request.method === 'POST' && openOther) return send(response, 200, { url: await openOther(languages.path((await readJson(request))?.file)) })
      // A picture or film for a slide, as the request's body: kept in img/ or video/ beside the deck.
      if (pathname === '/picture' && request.method === 'POST') {
        if (deckFile.designOnly) return send(response, 403, { error: 'There is no deck to add a picture to' })
        const type = String(request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
        const { file, path, added } = savePicture(dirname(deckFile.path), { name: new URL(request.url, 'http://localhost').searchParams.get('name'), type, data: await readBody(request, type.startsWith('video/') ? VIDEO_LIMIT : BODY_LIMIT) })
        if (added) await pictureAdded(file)
        return send(response, 200, { path })
      }
      // The works of the talk's reference files, and writing a .bib file.
      if (pathname === '/references' && !deckFile.designOnly) {
        if (request.method === 'POST') await writeReferences(deckFile.path, await readJson(request))
        if (['GET', 'POST'].includes(request.method)) return send(response, 200, { files: await readReferences(deckFile.path) })
      }
      // The files of numbers for charts: which there are, one's text (?file=), and writing it.
      if (pathname === '/data' && !deckFile.designOnly) {
        const file = new URL(request.url, 'http://localhost').searchParams.get('file')
        if (request.method === 'POST') return send(response, 200, writeDataFile(deckFile.path, await readJson(request), { beforeWrite }))
        if (request.method === 'GET') return send(response, 200, file == null ? { files: listDataFiles(deckFile.path) } : readDataFile(deckFile.path, file))
      }
      // The answers and drawings kept beside the deck; ?room= or ?slide= drops
      // those of one question or slide, without it all of them.
      const kept = { '/answers': resultsFile, '/drawings': inkFile }[pathname]
      if (kept) {
        const { searchParams } = new URL(request.url, 'http://localhost')
        if (request.method === 'DELETE') kept.drop(searchParams.get(pathname === '/answers' ? 'room' : 'slide'))
        if (['GET', 'DELETE'].includes(request.method)) return send(response, 200, pathname === '/answers' ? { report: resultsReport(kept.readAgain(), presented()) } : drawings(kept.read().ink))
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
export function editorPlugin(slidesPath, { source = null, openOther = null, resultsFile = null, inkFile = null } = {}) {
  const abs = resolve(slidesPath)
  const deckFile = source === null ? createDeckFile(abs) : createSampleDeck(abs, source)
  const extensionDirs = extensionRoots(abs).map(root => root.dir)
  return {
    name: 'vite-plugin-mdeck-editor',
    configureServer(server) {
      server.middlewares.use('/__mdeck/ai', aiMiddleware(abs, { designOnly: source !== null, partAdded: file => watched(server.watcher, file) }))
      server.middlewares.use('/__mdeck', editorMiddleware(deckFile, { registryFor: () => loadRegistry(abs), pictureAdded: file => watched(server.watcher, file), openOther, resultsFile, inkFile }))
      if (source !== null) return
      server.watcher.add(abs)
      // A .mdeck file that cannot take the changes, or a copy that takes them instead.
      const packed = packedDeck(abs)
      const off = packed?.onNotice(notice => server.ws.send('mdeck:notice', { notice, path: packed.file, name: basename(packed.file) }))
      if (off) server.httpServer?.once('close', off)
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
    // file is back. The same goes for a deleted layout, theme or palette: its
    // code is loaded in the pages, and they hear of it on
    // `mdeck:extensions-changed` (slidesPlugin.js).
    hotUpdate({ type, file }) {
      if (type !== 'delete') return
      const gone = resolve(file)
      if (source === null && gone === abs) return []
      if (extensionDirs.some(dir => gone.startsWith(dir + sep))) return []
    },
  }
}
