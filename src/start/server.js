// The start page: `mdeck` alone, or `mdeck run` and `mdeck edit` where there
// is no slides.md. It makes a talk, copies an example or finds the talks in
// the folder, then hands the slides file to `start` and sends the browser to
// the address that returns. It listens on this computer only.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { isAllowedRequest, send, readBody, readJson } from '../build/editorPlugin.js'
import { loadRegistry } from '../extensions/discover.js'
import { assetsRoot } from '../paths.js'
import { importTalk } from '../import/importTalk.js'
import { EXAMPLES, copyExample, createTalk, talksIn } from './talks.js'

// Talks full of photographs are large; the page says so for larger ones.
const IMPORT_LIMIT = 512 * 1024 * 1024

const FILES = {
  '/': ['text/html; charset=utf-8', new URL('./start.html', import.meta.url)],
  '/start.css': ['text/css; charset=utf-8', new URL('./start.css', import.meta.url)],
  '/start.js': ['text/javascript; charset=utf-8', new URL('./page.js', import.meta.url)],
  '/mark.svg': ['image/svg+xml', resolve(assetsRoot, 'logo/mark.svg')],
}

// `start(file, { isNew })` starts mdeck on the slides file and returns the
// address to show. It runs once: the page is done after that.
export function startHandler(folder, start) {
  let chosen = false
  function choose(body) {
    if (body?.action === 'new') {
      const [title, author, outline] = [body.title, body.author, body.outline].map(value => String(value ?? '').trimEnd())
      return createTalk(folder, { title: title.trim(), author: author.trim(), outline }, loadRegistry(resolve(folder, 'slides.md')))
    }
    if (body?.action === 'example') return copyExample(folder, body.id)
    if (body?.action === 'open') {
      // Only what the page listed, so no other file can be named.
      if (!talksIn(folder).some(talk => talk.file === body.file)) throw Object.assign(new Error('That talk is no longer there'), { status: 404 })
      return resolve(folder, body.file)
    }
    throw Object.assign(new Error('Unknown action'), { status: 400 })
  }
  // Runs `make` for the one talk this page opens, and starts it.
  async function open(response, isNew, make) {
    if (chosen) return send(response, 409, { error: 'A talk is already opening' })
    chosen = true
    try {
      const { file, ...rest } = await make()
      // A deck with its own code: the page asks before it is unpacked.
      if (!file) { chosen = false; return send(response, 200, rest) }
      return send(response, 200, { url: await start(file, { isNew }), ...rest })
    } catch (error) { chosen = false; throw error }
  }
  return async (request, response) => {
    if (!isAllowedRequest(request)) return send(response, 403, { error: 'The start page only answers on this computer' })
    const { pathname, searchParams } = new URL(request.url, 'http://localhost')
    try {
      if (pathname === '/talks' && request.method === 'GET') return send(response, 200, { folder, talks: talksIn(folder), examples: EXAMPLES.map(({ id, title, description }) => ({ id, title, description })) })
      if (pathname === '/start' && request.method === 'POST') {
        const body = await readJson(request)
        return await open(response, body?.action === 'new', () => ({ file: choose(body) }))
      }
      // A PowerPoint or .mdeck file's bytes; its type keeps other pages' forms from sending one.
      if (pathname === '/import' && request.method === 'POST') {
        if (request.headers['content-type'] !== 'application/octet-stream') return send(response, 415, { error: 'Send the file as application/octet-stream' })
        const data = await readBody(request, IMPORT_LIMIT)
        return await open(response, true, () => importTalk(folder, { name: searchParams.get('name'), data, trusted: searchParams.has('trusted') }))
      }
      if (request.method === 'GET' && Object.hasOwn(FILES, pathname)) {
        const [type, file] = FILES[pathname]
        response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
        return response.end(readFileSync(file))
      }
      return send(response, 404, { error: 'Not found' })
    } catch (error) {
      return send(response, error.status ?? 500, { error: error.message })
    }
  }
}

export async function startPage(folder, start) {
  const server = createServer(startHandler(folder, start))
  await new Promise((done, failed) => { server.once('error', failed); server.listen(0, '127.0.0.1', done) })
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() }
}
