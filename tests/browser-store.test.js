import test from 'node:test'
import assert from 'node:assert/strict'
import { createStore, keepPicture, DECK_KEY } from '../browser/store.js'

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
  assert.deepEqual(createStore({ example: '# Example\n', storage }).read(), { source: '# Mine\n', hash: saved.hash })
  assert.deepEqual(store.write('# Late\n', first.hash), { ok: false, source: '# Mine\n', hash: saved.hash })
  storage.setItem(DECK_KEY, 'broken')
  assert.equal(store.read().source, '# Example\n')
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
