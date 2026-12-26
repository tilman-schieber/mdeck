import test from 'node:test'
import assert from 'node:assert/strict'
import { createStore, keepPicture, fileUrl, filePath, DECK_KEY } from '../browser/store.js'

const example = { source: '# Example\n', id: 'tour', file: 'slides.en.md' }
function memoryStorage() {
  const items = new Map()
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value) }, removeItem: key => { items.delete(key) }, key: n => [...items.keys()][n], get length() { return items.size } }
}

test('the browser store starts with the example and refuses stale writes', () => {
  const storage = memoryStorage()
  const store = createStore({ example, storage })
  const first = store.read()
  assert.equal(first.source, '# Example\n')
  const saved = store.write('# Mine\n', first.hash)
  assert.ok(saved.ok)
  assert.deepEqual((({ source, hash, id, kept }) => ({ source, hash, id, kept }))(createStore({ example, storage }).read()), { source: '# Mine\n', hash: saved.hash, id: 'example-tour', kept: 'example' })
  assert.deepEqual(store.write('# Late\n', first.hash), { ok: false, source: '# Mine\n', hash: saved.hash })
  store.open({ source: '# Other\n', file: 'talk.md', folder: 'talk', trusted: true, id: 'two' })
  assert.equal(store.write('# Late\n', saved.hash).ok, false, 'an edit of the deck before does not reach the one opened')
  const other = store.read()
  assert.deepEqual([other.source, other.id, other.trusted, other.hash === other.kept], ['# Other\n', 'two', true, true])
  storage.setItem(DECK_KEY, 'broken')
  assert.equal(store.read().source, '# Example\n')
})

test('the browser store is new until something is chosen, opened or written', () => {
  const fresh = () => createStore({ example, storage: memoryStorage() })
  const begun = fresh(), written = fresh(), opened = fresh()
  for (const store of [begun, written, opened]) assert.equal(store.isNew(), true)
  begun.begin()
  written.write('# Mine\n', written.read().hash)
  opened.open({ source: '# Other\n', file: 'talk.md', folder: 'talk', trusted: false, id: 'two' })
  for (const store of [begun, written, opened]) assert.equal(store.isNew(), false)
  assert.equal(begun.read().source, '# Example\n', 'the example stays open')
})

test('decks make room for each other and come back as they were', () => {
  const store = createStore({ example, storage: memoryStorage() })
  const open = id => store.open({ source: `# ${id}\n`, file: 'slides.md', folder: id, trusted: id === 'one', id })
  open('one')
  assert.deepEqual(store.shelf(), [], 'the untouched example is not kept')
  store.write('# one, changed\n', store.read().hash)
  const one = store.read()
  open('two')
  open('three')
  assert.deepEqual(store.shelf().map(deck => deck.id).sort(), ['one', 'two'])
  store.takeUp('one')
  assert.deepEqual(store.read(), one)
  assert.deepEqual(store.shelf().map(deck => deck.id).sort(), ['three', 'two'])
  store.drop('two')
  assert.deepEqual(store.shelf().map(deck => deck.id), ['three'])
  assert.throws(() => store.takeUp('two'), /no longer/)
  assert.equal(store.read().id, 'one')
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
