// The AI editing part of `mdeck edit`'s server: it keeps the connections to
// AI services, with their keys, in a file of the person's home folder, sends
// the requests, and writes the interactive parts the person accepted into the
// deck's components folder. No answer ever holds a key: a page can use a
// connection, not read it.
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { resolve, dirname } from 'node:path'
import { mdeckHome } from '../extensions/discover.js'
import { shownConnection, withConnection } from '../ai/connections.js'
import { AiError, complete, listModels } from '../ai/providers.js'
import { partScript } from './partScript.js'
import { isAllowedRequest, readJson, send } from './editorPlugin.js'

export const connectionsFile = () => resolve(mdeckHome(), 'ai-connections.json')

function writeWhole(file, text, mode) {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  try {
    writeFileSync(temp, text, { encoding: 'utf8', ...(mode ? { mode } : {}) })
    if (mode) chmodSync(temp, mode)
    renameSync(temp, file)
  } catch (error) { rmSync(temp, { force: true }); throw error }
}

/** The saved connections; only the person's own account may read the file. */
export function createConnectionStore(file = connectionsFile()) {
  const read = () => {
    let saved
    try { saved = JSON.parse(readFileSync(file, 'utf8')) } catch (error) {
      if (error.code === 'ENOENT') return []
      throw new Error(`${file} could not be read: ${error.message}`)
    }
    return Array.isArray(saved?.connections) ? saved.connections : []
  }
  const write = connections => writeWhole(file, `${JSON.stringify({ connections }, null, 2)}\n`, 0o600)
  return {
    file, read,
    find(id) {
      const found = read().find(connection => connection.id === id)
      if (!found) throw Object.assign(new Error('This connection is no longer there'), { status: 404 })
      return found
    },
    save(given) { const { saved, list } = withConnection(read(), given); write(list); return saved },
    remove(id) { write(read().filter(connection => connection.id !== id)) },
  }
}

const PART = /^[A-Z][A-Za-z0-9]{1,39}$/
const PART_LIMIT = 200_000
/** The deck's own components: { Name: code }. */
export function deckParts(deckFile) {
  const dir = resolve(dirname(deckFile), 'components')
  if (!existsSync(dir)) return {}
  return Object.fromEntries(readdirSync(dir).filter(name => name.endsWith('.jsx')).sort().map(name => [name.slice(0, -4), readFileSync(resolve(dir, name), 'utf8')]))
}
export function savePart(deckFile, name, { code, replaces = false }) {
  const refuse = (message, status = 400) => { throw Object.assign(new Error(message), { status }) }
  if (!PART.test(name)) refuse(`"${name}" cannot be the name of a component`)
  if (typeof code !== 'string' || !code.trim() || code.length > PART_LIMIT) refuse('Expected { code: string }')
  const there = Object.keys(deckParts(deckFile)).find(other => other.toLowerCase() === name.toLowerCase())
  if (there && (!replaces || there !== name)) refuse(`The talk already has a part named ${there}`, 409)
  const file = resolve(dirname(deckFile), 'components', `${name}.jsx`)
  writeWhole(file, code.endsWith('\n') ? code : `${code}\n`)
  return file
}

const problemOf = error => ({ code: error instanceof AiError ? error.code : 'failed', message: error.message, detail: error.detail ?? '', status: error.status ?? null })

export function aiMiddleware(deckFile, { store = createConnectionStore(), designOnly = false, partAdded = async () => {} } = {}) {
  return async (request, response, next) => {
    // The script inside the frames of proposed parts (src/runtime/isolated). It
    // is mdeck's own code and the same for all, and those frames have no origin
    // to be known by, so whoever asks gets it.
    if (request.method === 'GET' && /^\/part\.js(\?|$)/.test(request.url)) {
      try {
        const script = await partScript()
        response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' })
        return response.end(script)
      } catch (error) { return send(response, 500, { error: error.message }) }
    }
    if (!isAllowedRequest(request)) return send(response, 403, { error: 'Requests are only accepted from this editor on this computer' })
    const url = new URL(request.url, 'http://localhost')
    const [, what, id] = url.pathname.split('/').map(decodeURIComponent)
    const is = (method, name) => request.method === method && what === name
    const stopped = new AbortController()
    response.on('close', () => stopped.abort())
    try {
      if (is('GET', 'connections')) return send(response, 200, { connections: store.read().map(shownConnection), place: store.file })
      if (is('POST', 'connections')) return send(response, 200, { connection: shownConnection(store.save(await readJson(request) ?? {})) })
      if (is('DELETE', 'connections')) { store.remove(id); return send(response, 200, {}) }
      if (is('GET', 'models')) return send(response, 200, { models: await listModels(store.find(id), { signal: stopped.signal }) })
      if (is('GET', 'parts')) return send(response, 200, { parts: designOnly ? {} : deckParts(deckFile) })
      if (is('PUT', 'parts')) {
        if (designOnly) return send(response, 403, { error: 'There is no deck to add a part to' })
        await partAdded(savePart(deckFile, id, await readJson(request) ?? {}))
        return send(response, 200, {})
      }
      if (is('POST', 'complete')) {
        const { connection, model, form, system, messages, schema, effort } = await readJson(request) ?? {}
        const found = store.find(connection)
        if (typeof model?.id !== 'string' || typeof system !== 'string' || !Array.isArray(messages)) return send(response, 400, { error: 'Expected { connection, model, system, messages }' })
        // The answer goes on as it comes, one JSON line for each piece.
        const line = value => response.write(`${JSON.stringify(value)}\n`)
        response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
        response.flushHeaders()
        try { line({ done: await complete(found, { model, form, system, messages, schema, effort, signal: stopped.signal, onText: text => line({ text }) }) }) } catch (error) { line({ error: problemOf(error) }) }
        return response.end()
      }
      return next()
    } catch (error) {
      if (response.headersSent) return response.end()
      return send(response, error instanceof AiError ? 502 : error.status ?? 500, { error: error.message, ai: problemOf(error) })
    }
  }
}
