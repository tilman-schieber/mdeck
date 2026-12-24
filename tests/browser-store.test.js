import test from 'node:test'
import assert from 'node:assert/strict'
import { createStore, keepPicture, fileUrl, filePath, DECK_KEY } from '../browser/store.js'

function memoryStorage() {
  const items = new Map()
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value) } }
}

test('the browser store starts with the example and refuses stale writes', () => {
  const storage = memoryStorage()
  const store = createStore({ example: '# Example\n', storage })
  const first = store.read()
  assert.equal(first.source, '# Example\n')
  const saved = store.write('# Mine\n', first.hash)
  assert.ok(saved.ok)
  assert.deepEqual((({ source, hash, id, kept }) => ({ source, hash, id, kept }))(createStore({ example: '# Example\n', storage }).read()), { source: '# Mine\n', hash: saved.hash, id: 'example', kept: 'example' })
  assert.deepEqual(store.write('# Late\n', first.hash), { ok: false, source: '# Mine\n', hash: saved.hash })
  store.open({ source: '# Other\n', file: 'talk.md', folder: 'talk', trusted: true, id: 'two' })
  assert.equal(store.write('# Late\n', saved.hash).ok, false, 'an edit of the deck before does not reach the one opened')
  const other = store.read()
  assert.deepEqual([other.source, other.id, other.trusted, other.hash === other.kept], ['# Other\n', 'two', true, true])
  storage.setItem(DECK_KEY, 'broken')
  assert.equal(store.read().source, '# Example\n')
})

test('a file has one address however its name is written', () => {
  const base = 'https://example.org/try/'
  assert.equal(fileUrl('a b/scho\u0308n@2x#1.png', base), fileUrl('a b/schön@2x#1.png', base))
  assert.equal(filePath(fileUrl('a b/schön@2x#1.png', base), base), 'a b/schön@2x#1.png')
})

test('the browser store keeps a picture once and numbers another of its name', async () => {
  const kept = new Map()
  const cache = { match: async url => kept.get(url)?.clone(), put: async (url, response) => { kept.set(url, response) } }
  const keep = (text, name = 'My Photo.PNG', type = 'image/png') => keepPicture(cache, new File([text], name, { type }), { base: 'https://example.org/try/editor.html' })
  assert.equal(await keep('a'), './img/my-photo.png')
  assert.equal(await keep('a'), './img/my-photo.png')
  assert.equal(await keep('b'), './img/my-photo-2.png')
  assert.deepEqual([...kept.keys()], ['https://example.org/try/img/my-photo.png', 'https://example.org/try/img/my-photo-2.png'])
  await assert.rejects(keep('x', 'x.html', 'text/html'), { status: 415 })
  await assert.rejects(keep(''), { status: 400 })
})
