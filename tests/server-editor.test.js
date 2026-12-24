import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request } from 'node:http'
import { startLiveServer } from '../src/live/server.js'
import { parseArgs } from '../src/cli/args.js'

const folder = mkdtempSync(join(tmpdir(), 'mdeck-editor-'))
const dir = join(folder, 'dist')
mkdirSync(join(dir, '_mdeck'), { recursive: true })
writeFileSync(join(dir, 'editor.html'), '<html><head></head>editor')
writeFileSync(join(dir, 'index.html'), '<html><head></head>deck')
writeFileSync(join(dir, '_mdeck', 'main-AbCd_123.js'), 'run()')
writeFileSync(join(folder, 'private.txt'), 'private')
const live = await startLiveServer({ port: 0, key: 'secret', editor: dir })
const plain = await startLiveServer({ port: 0, key: 'secret' })
after(async () => { await Promise.all([live.close(), plain.close()]); rmSync(folder, { recursive: true }) })
const get = (path, init) => fetch(`${live.url}${path}`, { redirect: 'manual', ...init })

test('the editor and the deck page are at /edit/, only when asked for', async () => {
  for (const path of ['/edit', '/edit/']) assert.equal((await get(path)).headers.get('location'), '/edit/editor.html')
  const editor = await get('/edit/editor.html')
  assert.match(await editor.text(), /<meta name="mdeck-live" content="here" \/>[^]*editor/)
  assert.match(editor.headers.get('content-security-policy'), /frame-ancestors 'self'/)
  assert.match(await (await get('/edit/?view=deck')).text(), /deck$/)
  const script = await get('/edit/_mdeck/main-AbCd_123.js')
  assert.match(script.headers.get('content-type'), /^text\/javascript/)
  assert.match(script.headers.get('cache-control'), /immutable/)
  assert.match(await (await get('/')).text(), /href="\/edit\/editor.html"/)
  assert.equal((await fetch(`${plain.url}/edit/editor.html`)).status, 404)
  assert.doesNotMatch(await (await fetch(plain.url)).text(), /\/edit\//)
})

test('nothing outside the editor\'s folder is handed out, and nothing is stored', async () => {
  const raw = path => new Promise((done, fail) => request(`${live.url}`, { path }, response => { response.resume(); done(response.statusCode) }).on('error', fail).end())
  for (const path of ['/edit/%2e%2e%2fprivate.txt', '/edit/..%2fprivate.txt', '/edit/_mdeck/..%2f..%2fprivate.txt', '/edit/%00', '/edit/%', '/edit/_mdeck']) assert.equal(await raw(path), 404, path)
  assert.equal((await get('/edit/slides.md', { method: 'PUT', body: '# Deck' })).status, 405)
})

test('a folder without the built editor is refused', async () => {
  assert.throws(() => startLiveServer({ port: 0, editor: folder }), /build:browser-editor/)
  assert.equal(parseArgs('server', ['--editor', 'browser/dist']).options['--editor'], 'browser/dist')
  assert.throws(() => parseArgs('server', ['--check', '--editor', 'x']), /leave out/)
})
