// The start page: `mdeck` alone, or `mdeck run` and `mdeck edit` where there
// is no slides.md. It makes a talk, copies an example or finds the talks in
// the folder, then hands the slides file to `start` and sends the browser to
// the address that returns. It listens on this computer only.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { isAllowedRequest, send, readJson } from '../build/editorPlugin.js'
import { loadRegistry } from '../extensions/discover.js'
import { assetsRoot } from '../paths.js'
import { EXAMPLES, copyExample, createTalk, talksIn } from './talks.js'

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
      const title = String(body.title ?? '').trim()
      if (!title) throw Object.assign(new Error('Give the talk a title'), { status: 400 })
      return createTalk(folder, { title, author: String(body.author ?? '').trim() }, loadRegistry(resolve(folder, 'slides.md')))
    }
    if (body?.action === 'example') return copyExample(folder, body.id)
    if (body?.action === 'open') {
      // Only what the page listed, so no other file can be named.
      if (!talksIn(folder).some(talk => talk.file === body.file)) throw Object.assign(new Error('That talk is no longer there'), { status: 404 })
      return resolve(folder, body.file)
    }
    throw Object.assign(new Error('Unknown action'), { status: 400 })
  }
  return async (request, response) => {
    if (!isAllowedRequest(request)) return send(response, 403, { error: 'The start page only answers on this computer' })
    const { pathname } = new URL(request.url, 'http://localhost')
    try {
      if (pathname === '/talks' && request.method === 'GET') return send(response, 200, { folder, talks: talksIn(folder), examples: EXAMPLES.map(({ id, title, description }) => ({ id, title, description })) })
      if (pathname === '/start' && request.method === 'POST') {
        const body = await readJson(request)
        if (chosen) return send(response, 409, { error: 'A talk is already opening' })
        chosen = true
        try { return send(response, 200, { url: await start(choose(body), { isNew: body.action === 'new' }) }) }
        catch (error) { chosen = false; throw error }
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
