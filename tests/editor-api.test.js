import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import preact from '../src/build/preact.js'
import { createServer as createHttpServer } from 'node:http'
import { mkdtempSync, copyFileSync, readFileSync, writeFileSync, cpSync, existsSync, readdirSync, renameSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { slidesPlugin } from '../src/build/slidesPlugin.js'
import { editorPlugin, createDeckFile, backupDeck, isAllowedRequest, hashSource, BACKUP_DIR } from '../src/build/editorPlugin.js'

const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-editor-'))
cpSync(new URL('../docs/site/examples/custom-layouts/extensions', import.meta.url), resolve(dir, 'extensions'), { recursive: true })
const deck = resolve(dir, 'slides.md')
copyFileSync(new URL('../docs/site/examples/custom-layouts/slides.md', import.meta.url), deck)
const original = readFileSync(deck, 'utf8')

// Own Vite cache per test file, as in render.test.js.
const vite = await createServer({ configFile: false, root: resolve('src/runtime'), plugins: [preact(), slidesPlugin(deck, { editor: true }), editorPlugin(deck)], server: { middlewareMode: true, hmr: { server: createHttpServer() }, fs: { allow: [process.cwd(), dir] } }, optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: mkdtempSync(resolve(tmpdir(), 'mdeck-vite-cache-')), appType: 'custom' })
const http = createHttpServer(vite.middlewares)
await new Promise(done => http.listen(0, '127.0.0.1', done))
const base = `http://127.0.0.1:${http.address().port}`
after(async () => { http.close(); await vite.close() })

const api = (path, { headers, ...options } = {}) => fetch(base + '/__mdeck' + path, { ...options, headers: { 'Content-Type': 'application/json', ...(headers ?? {}) } })
const post = (body, headers) => api('/source', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers })

test('GET /deck returns the file, its hash and the extension registry', async () => {
  const response = await api('/deck')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const body = await response.json()
  assert.equal(body.source, original)
  assert.equal(body.hash, hashSource(original))
  assert.equal(body.name, 'slides.md')
  assert.ok(body.registry.layouts.find(t => t.id === 'split')?.starter.includes('layout: split'))
  assert.ok(body.registry.layouts.find(t => t.id === 'comparison'))
  assert.equal(body.registry.themes.find(t => t.id === 'neue')?.palette, 'swiss')
  assert.deepEqual(body.warnings, [])
})

test('POST /source writes on a matching base and rejects stale writes with the current file', async () => {
  const edited = original.replace('# Deployment options', '# Deployment choices')
  const ok = await post({ source: edited, base: hashSource(original) })
  assert.equal(ok.status, 200)
  const { hash } = await ok.json()
  assert.equal(hash, hashSource(edited))
  assert.equal(readFileSync(deck, 'utf8'), edited)
  const stale = await post({ source: original, base: hashSource(original) })
  assert.equal(stale.status, 409)
  const conflict = await stale.json()
  assert.equal(conflict.error, 'conflict')
  assert.equal(conflict.source, edited)
  assert.equal(conflict.hash, hash)
  assert.equal(readFileSync(deck, 'utf8'), edited)
  const restore = await post({ source: original, base: hash })
  assert.equal(restore.status, 200)
  assert.equal(readFileSync(deck, 'utf8'), original)
})

test('POST /picture saves a picture beside the deck, and the server serves it at once', async () => {
  const png = readFileSync(new URL('../assets/logo/avatar.png', import.meta.url))
  const picture = (headers, name = 'My photo.png') => fetch(`${base}/__mdeck/picture?name=${encodeURIComponent(name)}`, { method: 'POST', headers, body: png })
  const response = await picture({ 'Content-Type': 'image/png' })
  assert.deepEqual([response.status, await response.json()], [200, { path: './img/my-photo.png' }])
  assert.ok(readFileSync(resolve(dir, 'img/my-photo.png')).equals(png))
  assert.equal((await picture({ 'Content-Type': 'text/html' })).status, 415)
  assert.equal((await picture({ 'Content-Type': 'image/png', Origin: 'http://evil.test' })).status, 403)
})

test('/data lists, reads and writes the numbers beside the deck, with a copy of the file before', async () => {
  writeFileSync(resolve(dir, 'yields.csv'), 'a,b\n1,2\n')
  assert.ok((await (await api('/data')).json()).files.includes('yields.csv'))
  assert.equal((await (await api('/data?file=yields.csv')).json()).text, 'a,b\n1,2\n')
  const write = (base, text = 'a,b\n1,3\n', headers) => api('/data', { method: 'POST', headers, body: JSON.stringify({ file: 'yields.csv', text, base }) })
  assert.equal((await write('a,b\n1,2\n', undefined, { Origin: 'http://evil.test' })).status, 403)
  assert.equal((await write('a,b\n1,2\n')).status, 200)
  assert.equal((await write('a,b\n1,2\n')).status, 409)
  assert.equal(readFileSync(resolve(dir, 'yields.csv'), 'utf8'), 'a,b\n1,3\n')
  const copies = readdirSync(resolve(dir, BACKUP_DIR)).filter(name => /^yields-.*\.csv$/.test(name))
  assert.equal(copies.length, 1)
  assert.equal(readFileSync(resolve(dir, BACKUP_DIR, copies[0]), 'utf8'), 'a,b\n1,2\n')
  assert.equal((await api('/data?file=../secret.csv')).status, 400)
})

test('bad requests are refused without touching the file', async () => {
  assert.equal((await post({ source: 'x', base: 'y' }, { Origin: 'http://evil.test' })).status, 403)
  assert.equal((await api('/deck', { headers: { Origin: 'http://evil.test' } })).status, 403)
  assert.equal((await post({ source: 'x', base: 'y' }, { Origin: base })).status, 409)
  assert.equal((await post('{"source":"x","base":"y"}', { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post('{ nope')).status, 400)
  assert.equal((await post({ source: 5, base: 'y' })).status, 400)
  assert.equal((await api('/source')).status, 405)
  assert.equal((await api('/nothing')).status, 404)
  assert.equal(readFileSync(deck, 'utf8'), original)
})

test('a broken deck is still saved and still loads in editor mode', async () => {
  const broken = original + '\n---\n:::slot left\nunclosed\n'
  const response = await post({ source: broken, base: hashSource(original) })
  assert.equal(response.status, 200)
  assert.equal(readFileSync(deck, 'utf8'), broken)
  const mod = await vite.ssrLoadModule('virtual:slides')
  assert.equal(mod.default, broken)
  await post({ source: original, base: hashSource(broken) })
})

test('the deck file refuses stale writes with the current file and says when the file is gone', () => {
  const file = createDeckFile(deck)
  const result = file.write(original + '\n', hashSource(original))
  assert.equal(result.ok, true)
  writeFileSync(deck, original)
  assert.deepEqual(file.write('x', 'stale'), { ok: false, conflict: true, source: original, hash: hashSource(original) })
  assert.deepEqual(createDeckFile(resolve(dir, 'missing.md')).write('x', 'y'), { ok: false, missing: true })
})

test('a deck that was moved away answers 404 and does not reload the pages', async () => {
  const moved = resolve(dir, 'moved.md')
  renameSync(deck, moved)
  try {
    const response = await post({ source: 'x', base: hashSource(original) })
    assert.equal(response.status, 404)
    assert.match((await response.json()).error, /no longer/)
  } finally { renameSync(moved, deck) }
  const plugin = editorPlugin(deck)
  assert.deepEqual(plugin.hotUpdate({ type: 'delete', file: deck }), [], 'no modules to update, so no full reload')
  assert.equal(plugin.hotUpdate({ type: 'delete', file: resolve(dir, 'other.md') }), undefined)
  assert.equal(plugin.hotUpdate({ type: 'update', file: deck }), undefined)
  const layout = resolve(dir, 'extensions/layouts/own/layout.jsx')
  assert.deepEqual(plugin.hotUpdate({ type: 'delete', file: layout }), [], 'a deleted layout does not reload them either')
  assert.equal(plugin.hotUpdate({ type: 'update', file: layout }), undefined)
})

test('every change of the deck on disk is announced with its hash, the editor\'s own saves too', async () => {
  const sent = []
  const send = vite.ws.send
  vite.ws.send = (...args) => { sent.push(args); return send.apply(vite.ws, args) }
  try {
    const edited = original + '\n<!-- announced -->\n'
    assert.equal((await post({ source: edited, base: hashSource(original) })).status, 200)
    const deadline = Date.now() + 3000
    while (!sent.some(([name]) => name === 'mdeck:deck-changed') && Date.now() < deadline) await new Promise(r => setTimeout(r, 50))
    const announced = sent.filter(([name]) => name === 'mdeck:deck-changed')
    assert.deepEqual(announced.at(-1), ['mdeck:deck-changed', { hash: hashSource(edited) }])
    await post({ source: original, base: hashSource(edited) })
  } finally { vite.ws.send = send }
})

test('the first write of a session backs up the file and old copies are pruned', () => {
  const folder = mkdtempSync(resolve(tmpdir(), 'mdeck-backup-'))
  const path = resolve(folder, 'talk.md')
  writeFileSync(path, 'one')
  const file = createDeckFile(path)
  assert.equal(file.write('one', hashSource('one')).ok, true)
  assert.equal(file.backupFile, null, 'an unchanged write needs no copy')
  file.write('two', hashSource('one'))
  file.write('three', hashSource('two'))
  assert.equal(readFileSync(file.backupFile, 'utf8'), 'one')
  assert.deepEqual(readdirSync(resolve(folder, BACKUP_DIR)).length, 1)
  for (let i = 0; i < 12; i++) backupDeck(path, `copy ${i}`, new Date(Date.UTC(2026, 0, 1, 0, 0, i)))
  writeFileSync(resolve(folder, BACKUP_DIR, 'other-2020-01-01T00-00-00Z.md'), 'other deck')
  const copies = readdirSync(resolve(folder, BACKUP_DIR)).filter(name => name.startsWith('talk-')).sort()
  assert.equal(copies.length, 10)
  assert.equal(readFileSync(resolve(folder, BACKUP_DIR, copies.at(-1)), 'utf8'), 'one', 'the newest copy survives')
  assert.ok(existsSync(resolve(folder, BACKUP_DIR, 'other-2020-01-01T00-00-00Z.md')), 'other decks are untouched')
})

test('only same-host loopback requests are allowed', () => {
  const request = headers => ({ headers })
  assert.equal(isAllowedRequest(request({ host: '127.0.0.1:5173' })), true)
  assert.equal(isAllowedRequest(request({ host: 'localhost:5173', origin: 'http://localhost:5173' })), true)
  assert.equal(isAllowedRequest(request({ host: '[::1]:5173' })), true)
  assert.equal(isAllowedRequest(request({ host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5174' })), false)
  assert.equal(isAllowedRequest(request({ host: '127.0.0.1:5173', origin: 'null' })), false)
  assert.equal(isAllowedRequest(request({ host: 'example.com' })), false)
  assert.equal(isAllowedRequest(request({ host: 'deck.localhost:7777', origin: 'http://deck.localhost:7777' })), true)
  assert.equal(isAllowedRequest(request({ host: 'deck.localhost:7777', origin: 'http://other.localhost:7777' })), false)
  assert.equal(isAllowedRequest(request({ host: 'localhost.example.com' })), false)
  assert.equal(isAllowedRequest(request({})), false)
})

test('deck-local extensions can be read, written and removed; built-ins are read-only', async () => {
  const read = await api('/extension/layout/comparison')
  assert.equal(read.status, 200)
  const body = await read.json()
  assert.equal(body.source, 'local')
  assert.ok(body.files['extension.toml'].includes('kind = "layout"'))
  assert.ok(body.files['layout.jsx'].includes('MarkdownRegion'))
  assert.equal((await api('/extension/palette/swiss')).status, 200)
  assert.equal((await api('/extension/palette/nope')).status, 404)
  assert.equal((await api('/extension/thing/paper')).status, 400)

  const toml = 'schema = 1\nkind = "palette"\nid = "ocean"\ntitle = "Ocean"\n[light]\n\"--bg\" = \"#f4f8fb\"\n\"--surface\" = \"#e6eef4\"\n\"--ink\" = \"#0b1d2a\"\n\"--ink-soft\" = \"#22394a\"\n\"--muted\" = \"#4f6474\"\n\"--rule\" = \"#c9d7e2\"\n\"--accent\" = \"#0a6aa8\"\n\"--accent-2\" = \"#b45309\"\n\"--accent-3\" = \"#d99a00\"\n\"--on-accent\" = \"#ffffff\"\n[dark]\n\"--bg\" = \"#102030\"\n\"--surface\" = \"#17293b\"\n\"--ink\" = \"#eef4f8\"\n\"--ink-soft\" = \"#c8d6e0\"\n\"--muted\" = \"#8ea3b3\"\n\"--rule\" = \"#24384b\"\n\"--accent\" = \"#ffbd69\"\n\"--accent-2\" = \"#7cc4ff\"\n\"--accent-3\" = \"#d99a00\"\n\"--on-accent\" = \"#102030\"\n'
  const created = await api('/extension/palette/ocean', { method: 'PUT', body: JSON.stringify({ files: { 'extension.toml': toml } }) })
  const createdText = await created.text()
  assert.equal(created.status, 200, createdText)
  const payload = JSON.parse(createdText)
  assert.ok(payload.registry.palettes.find(p => p.id === 'ocean' && p.source === 'local'))
  assert.equal(readFileSync(resolve(dir, 'extensions/ocean/extension.toml'), 'utf8'), toml)

  const invalid = await api('/extension/palette/ocean', { method: 'PUT', body: JSON.stringify({ files: { 'extension.toml': toml.replace('"--bg"', '"bg"') } }) })
  assert.equal(invalid.status, 400, 'a manifest that does not validate is the user\'s mistake')
  assert.match((await invalid.json()).error, /light.bg/)
  assert.equal(readFileSync(resolve(dir, 'extensions/ocean/extension.toml'), 'utf8'), toml, 'invalid manifests are not written')

  const builtin = await api('/extension/palette/swiss', { method: 'PUT', body: JSON.stringify({ files: { 'extension.toml': toml.replace('ocean', 'swiss') } }) })
  assert.equal(builtin.status, 403)
  const mismatch = await api('/extension/theme/ocean', { method: 'PUT', body: JSON.stringify({ files: { 'extension.toml': toml } }) })
  assert.equal(mismatch.status, 409)
  const escape = await api('/extension/palette/ocean', { method: 'PUT', body: JSON.stringify({ files: { '../evil.toml': 'x', 'extension.toml': toml } }) })
  assert.equal(escape.status, 400)
  assert.equal((await api('/extension/palette/Ocean', { method: 'PUT', body: '{}' })).status, 400)

  const tomlTemplate = 'schema = 1\nkind = "layout"\nid = "box"\ntitle = "Box"\n[regions.body]\n'
  const noLayout = await api('/extension/layout/box', { method: 'PUT', body: JSON.stringify({ files: { 'extension.toml': tomlTemplate } }) })
  assert.equal(noLayout.status, 400)
  assert.match((await noLayout.json()).error, /layout.jsx is missing/)
  const withLayout = await api('/extension/layout/box', { method: 'PUT', body: JSON.stringify({ files: { 'extension.toml': tomlTemplate, 'layout.jsx': 'export default () => null\n', 'starter.md': '# Box\n' } }) })
  assert.equal(withLayout.status, 200)
  const dropStarter = await api('/extension/layout/box', { method: 'PUT', body: JSON.stringify({ files: { 'starter.md': null } }) })
  assert.equal(dropStarter.status, 200)
  assert.deepEqual(Object.keys((await dropStarter.json()).files).sort(), ['extension.toml', 'layout.jsx'])

  assert.equal((await api('/extension/palette/swiss', { method: 'DELETE' })).status, 403)
  assert.equal((await api('/extension/palette/ocean', { method: 'DELETE' })).status, 200)
  assert.equal((await api('/extension/layout/box', { method: 'DELETE' })).status, 200)
  assert.equal(existsSync(resolve(dir, 'extensions/ocean')), false)
  assert.ok((await (await api('/deck')).json()).registry.palettes.every(p => p.id !== 'ocean'))
})
