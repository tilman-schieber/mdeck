import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { mkdtempSync, copyFileSync, cpSync, writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { homeMiddleware, outputsFor, liveStatus } from '../src/build/homePlugin.js'

const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-home-'))
cpSync(new URL('../docs/site/examples/custom-layouts/extensions', import.meta.url), resolve(dir, 'extensions'), { recursive: true })
const deck = resolve(dir, 'talk.md')
copyFileSync(new URL('../docs/site/examples/custom-layouts/slides.md', import.meta.url), deck)
mkdirSync(resolve(dir, 'components'))
writeFileSync(resolve(dir, 'components', 'Chart.jsx'), 'export default () => null\n')

const runs = [], revealed = []
let editorStarts = 0
const handler = homeMiddleware(deck, {
  urls: () => ({ local: ['http://localhost:5173/'], network: ['http://192.168.1.20:5173/'] }),
  services: { editor: async () => ({ url: `http://127.0.0.1:5183/editor.html#${++editorStarts}` }) },
  run: async (args, cwd) => { runs.push({ args, cwd }); return args[0] === 'send' ? { code: 1, output: 'boom' } : { code: 0, output: 'ok' } },
  open: file => revealed.push(file),
})
const http = createServer((request, response) => handler(request, response, () => { response.writeHead(404); response.end() }))
await new Promise(done => http.listen(0, '127.0.0.1', done))
const base = `http://127.0.0.1:${http.address().port}`
after(() => http.close())

const get = (path, headers) => fetch(base + path, { headers })
const act = body => fetch(base + '/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('info describes the deck, its check results and addresses', async () => {
  const response = await get('/info')
  assert.equal(response.status, 200)
  const info = await response.json()
  assert.equal(info.name, 'talk.md')
  assert.ok(info.slides > 0)
  assert.deepEqual(info.diagnostics.filter(d => d.severity === 'error'), [])
  assert.equal(info.live, null, 'no polls section without a server setting')
  assert.deepEqual(Object.keys(info.outputs), ['folder', 'send', 'pdf', 'pack'])
  assert.ok(outputsFor(deck).folder.args.includes('--reader'), 'hosted output strips notes by default')
  assert.equal(info.services.editor, null)
})

test('missing pictures show up as check errors', async () => {
  writeFileSync(deck, '---\ntheme: neue\n---\n\n---\n# Hi\n\n![](./img/missing.png)\n')
  const info = await (await get('/info')).json()
  assert.deepEqual(info.diagnostics.map(d => d.code), ['missing-asset'])
  copyFileSync(new URL('../docs/site/examples/custom-layouts/slides.md', import.meta.url), deck)
})

test('bibliography problems show up in launch page diagnostics', async () => {
  const bibDeck = resolve(dir, 'bib-check.md')
  writeFileSync(bibDeck, '---\ntheme: neue\nbibliography: missing.bib\n---\n\n---\n# Hi [@nobody]\n')
  const info = await infoFor(bibDeck, {})
  assert.ok(info.diagnostics.some(d => d.code === 'bibliography-file'))
})

test('services start once and report their address', async () => {
  const first = await (await act({ action: 'editor' })).json()
  const second = await (await act({ action: 'editor' })).json()
  assert.equal(first.url, second.url)
  assert.equal(editorStarts, 1)
  assert.equal((await (await get('/info')).json()).services.editor, first.url)
})

test('builds run the CLI beside the deck and keep their result', async () => {
  const done = await (await act({ action: 'build', output: 'pdf' })).json()
  assert.equal(done.status, 'done')
  assert.deepEqual(runs.at(-1), { args: outputsFor(deck).pdf.args, cwd: dir })
  const failed = await (await act({ action: 'build', output: 'send' })).json()
  assert.equal(failed.status, 'failed')
  assert.equal(failed.log, 'boom')
  const info = await (await get('/info')).json()
  assert.equal(info.outputs.pdf.status, 'done')
  assert.equal(info.outputs.send.status, 'failed')
  assert.equal((await act({ action: 'build', output: 'nope' })).status, 400)
})

test('reveal only opens known files that exist', async () => {
  assert.equal((await act({ action: 'reveal', output: 'deck' })).status, 200)
  assert.deepEqual(revealed, [deck])
  assert.equal((await act({ action: 'reveal', output: 'pdf' })).status, 404)
  assert.equal((await act({ action: 'reveal', output: '../../etc/passwd' })).status, 404)
  assert.equal((await act({ action: 'rm -rf' })).status, 400)
})

test('requests from other hosts or pages are refused', async () => {
  // fetch() cannot set Host, so send this one by hand.
  const status = await new Promise((done, fail) => request(base + '/info', { headers: { Host: '192.168.1.20:5173' } }, response => { response.resume(); done(response.statusCode) }).on('error', fail).end())
  assert.equal(status, 403)
  assert.equal((await get('/info', { Origin: 'http://evil.example' })).status, 403)
  assert.equal((await fetch(base + '/info', { method: 'POST' })).status, 405)
})

// Calls the launch page API for a deck, as a browser at `host` would.
const infoFor = (deck, options, host = 'localhost:5173') => new Promise(done => homeMiddleware(deck, options)({ url: '/info', method: 'GET', headers: { host } }, { setHeader() {}, writeHead() {}, end: body => done(JSON.parse(body)) }, () => {}))

test('a deck with its own server shows its health and join link without exposing the key', async () => {
  const liveDeck = resolve(dir, 'live.md')
  writeFileSync(liveDeck, '---\ntheme: neue\nmeta:\n  title: Live talk\nserver: https://example.org/live/\n---\n\n---\n# Q\n\n<poll room="q" options="a|b" />\n')
  const asked = []
  const roomServer = async (url, { headers }) => { asked.push([url, headers.Authorization]); return { ok: true, json: async () => ({ canReset: headers.Authorization === 'Bearer s3cret' }) } }
  const { live } = await infoFor(liveDeck, { serverKey: 's3cret', fetch: roomServer, urls: () => ({ local: ['http://localhost:5173/'], network: [] }) })
  assert.deepEqual(asked, [['https://example.org/live/info', 'Bearer s3cret']])
  assert.equal(live.server, 'https://example.org/live/')
  assert.equal(live.reachable, true)
  assert.equal(live.keyAccepted, true)
  assert.equal(live.key, undefined, 'MDECK_SERVER_KEY stays in the Node process')
  assert.match(live.code, /^\d{6}$/)
  assert.equal(live.joinUrl, `https://example.org/live/${live.code}`)
})

test('the launch page hears who is connected where the deck windows meet', async () => {
  const deck = resolve(dir, 'live.md')
  const fetchInfo = async () => ({ ok: true, json: async () => ({ canReset: true }) })
  const direct = await infoFor(deck, { serverKey: null, fetch: fetchInfo })
  assert.match(direct.presence, /^https:\/\/example\.org\/live\/rooms\/\d{6}\.stage\/presence$/)
  const proxied = await infoFor(deck, { serverKey: 's3cret', fetch: fetchInfo })
  assert.match(proxied.presence, /^__mdeck\/live\/rooms\/\d{6}\.stage\/presence$/, 'through this server, which holds the key')
  const none = resolve(dir, 'presence-plain.md')
  writeFileSync(none, '---\ntheme: neue\n---\n\n---\n# Nothing to ask\n')
  assert.match((await infoFor(none, { serverKey: null })).presence, /^__mdeck\/live\/rooms\/\d{6}\.stage\/presence$/)
})

test("a deck with polls and no server setting uses the dev server's, on the network or here", async () => {
  const plain = resolve(dir, 'plain-live.md')
  writeFileSync(plain, '---\ntheme: neue\nmeta:\n  title: Plain\n---\n\n---\n# Q\n\n<poll room="q" options="a|b" />\n')
  const local = await infoFor(plain, { urls: () => ({ local: ['http://localhost:4104/'], network: [] }) }, 'deck.localhost:7777')
  assert.equal(local.live.server, null)
  assert.equal(local.live.joinUrl, null, 'phones cannot reach this computer')
  assert.equal(local.live.localJoinUrl, `http://deck.localhost:7777/__mdeck/live/${local.live.code}`, 'the address the page was opened with')
  assert.equal(local.live.key, undefined)
  const shared = await infoFor(plain, { urls: () => ({ local: ['http://localhost:4104/'], network: ['http://192.168.1.20:4104/'] }) })
  assert.equal(shared.live.joinUrl, `http://192.168.1.20:4104/__mdeck/live/${shared.live.code}`)
  const none = resolve(dir, 'no-polls.md')
  writeFileSync(none, '---\ntheme: neue\n---\n\n---\n# Nothing to ask\n')
  assert.equal((await infoFor(none, {})).live, null)
})

test('server problems are reported, not thrown', async () => {
  const down = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }) }
  assert.deepEqual(await liveStatus({ server: 'http://127.0.0.1:1' }, { fetch: down }), { reachable: false, error: 'ECONNREFUSED' })
  const wrong = async () => ({ ok: false, status: 404 })
  assert.deepEqual(await liveStatus({ server: 'http://x' }, { fetch: wrong }), { reachable: false, error: 'It answered with status 404' })
  const noKey = async () => ({ ok: true, json: async () => ({ canReset: false }) })
  assert.equal((await liveStatus({ server: 'http://x' }, { fetch: noKey })).keyAccepted, null, 'without a code there is nothing to accept')
})

test('kept answers show on the launch page and download as CSV or JSON', async () => {
  assert.equal((await (await get('/info')).json()).results, null, 'no section before anyone answered')
  assert.equal((await get('/results')).status, 404)
  writeFileSync(resolve(dir, 'talk.results.json'), JSON.stringify({ version: 1, rooms: { lunch: { closed: true, answers: [{ phone: 1, at: 't', value: 'Thai' }] } } }))
  const info = await (await get('/info')).json()
  assert.equal(info.results.length, 1)
  assert.equal(info.results[0].room, 'lunch')
  assert.equal(info.results[0].answers, undefined, 'the page gets the summary, not every answer')
  const csv = await get('/results?format=csv')
  assert.equal(csv.status, 200)
  assert.match(csv.headers.get('content-disposition'), /attachment; filename="talk-answers\.csv"/)
  const bytes = Buffer.from(await csv.arrayBuffer())
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'a byte order mark, for Excel')
  assert.equal(bytes.subarray(3).toString('utf8'), 'slide,room,kind,question,phone,at,answer\n,lunch,,,1,t,Thai\n')
  const json = await (await get('/results?format=json')).json()
  assert.equal(json.questions[0].answers[0].value, 'Thai')
  assert.equal((await get('/results', { Origin: 'http://evil.example' })).status, 403)
})

test('a poll server on an older mdeck is told apart', async () => {
  const { olderVersion } = await import('../src/build/homePlugin.js')
  assert.equal(olderVersion('3.11.0', '3.12.0'), true)
  assert.equal(olderVersion('3.12.4', '3.12.0'), false)
  assert.equal(olderVersion('3.12.0', '3.12.1'), true, 'a fix on the server side counts')
  assert.equal(olderVersion('3.12.1', '3.12.1'), false)
  assert.equal(olderVersion('4.0.0', '3.12.0'), false)
  assert.equal(olderVersion('2.9.0', '3.0.1'), true)
  const answers = version => async () => ({ ok: true, json: async () => ({ canReset: true, ...(version ? { version } : {}) }) })
  assert.equal((await liveStatus({ server: 'http://x' }, { fetch: answers('3.12.0') })).serverVersion, '3.12.0')
  assert.equal((await liveStatus({ server: 'http://x' }, { fetch: answers(null) })).serverVersion, null, 'servers before 3.12 do not say')
})

test('kept answers can be dropped one question at a time, or all', async () => {
  const file = resolve(dir, 'talk.results.json')
  const room = (value) => ({ closed: true, answers: [{ phone: 1, at: 't', value }] })
  writeFileSync(file, JSON.stringify({ version: 1, rooms: { lunch: room('Thai'), drink: room('Tea') } }))
  assert.equal((await act({ action: 'drop-answers', room: 'lunch' })).status, 200)
  assert.deepEqual((await (await get('/info')).json()).results.map(question => question.room), ['drink'])
  assert.equal((await act({ action: 'drop-answers' })).status, 200)
  assert.equal(existsSync(file), false, 'dropping all takes the file away')
  assert.equal((await (await get('/info')).json()).results, null)
})

test('drawings show slide by slide and can be dropped', async () => {
  const { parseSlides } = await import('../src/core/parseSlides.js')
  const [first] = parseSlides(readFileSync(deck, 'utf8')).slides
  const stroke = id => ({ id, tool: 'pen', color: '#e11d48', size: 6, points: [[1, 1, 0.5], [9, 9, 0.5]] })
  writeFileSync(resolve(dir, 'talk.drawings.json'), JSON.stringify({ version: 1, width: 1920, height: 1080, slides: { [first.id]: [stroke('a:1'), stroke('a:2')], gone: [stroke('a:3')] } }))
  const { drawings } = await (await get('/info')).json()
  assert.deepEqual(drawings.map(({ slide, strokes }) => ({ slide, strokes })), [{ slide: 1, strokes: 2 }, { slide: null, strokes: 1 }], 'slides of the deck first, then ones it no longer has')
  assert.equal((await act({ action: 'drop-drawings', slide: 'gone' })).status, 200)
  assert.deepEqual((await (await get('/info')).json()).drawings.map(entry => entry.id), [first.id])
  assert.equal((await act({ action: 'drop-drawings' })).status, 200)
  assert.equal((await (await get('/info')).json()).drawings, null)
})

test('a deck in several languages lists them', async () => {
  assert.deepEqual((await (await get('/info')).json()).languages, [], 'one language, nothing to list')
  const { homeMiddleware: middleware } = await import('../src/build/homePlugin.js')
  const showcase = new URL('../examples/showcase/slides.en.md', import.meta.url).pathname
  let body
  await middleware(showcase, { urls: () => ({ local: [], network: [] }) })({ url: '/info', method: 'GET', headers: { host: '127.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } }, { setHeader() {}, writeHead() {}, end(text) { body = JSON.parse(text) } }, () => {})
  assert.deepEqual(body?.languages?.map(({ lang, current }) => [lang, current]), [['ar', false], ['de', false], ['en', true]])
})
