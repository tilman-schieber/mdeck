import test from 'node:test'
import assert from 'node:assert/strict'
import { csvOf, tableOf } from '../src/core/tableText.js'
import { createStore, DECK_KEY } from '../browser/store.js'

test('a table of data keeps its separator and quotes what needs it', () => {
  const text = 'region;yield\nBern;7,8\n"a;b";"say ""hi"""\n'
  assert.deepEqual(tableOf(text), { separator: ';', mark: false, lineEnd: '\n', rows: [['region', 'yield'], ['Bern', '7,8'], ['a;b', 'say "hi"']] })
  assert.equal(csvOf(tableOf(text)), text)
  assert.equal(csvOf({ separator: ',', rows: [['a', 'b'], ['', ' '], ['1', 'x\ny']] }), 'a,b\n1,"x\ny"\n')
  const excel = '\uFEFFname,kg\r\nÄpfel,3,late\r\n'
  assert.equal(csvOf(tableOf(excel)), '\uFEFFname,kg,\r\nÄpfel,3,late\r\n', 'what Excel needs to read it stays, and a cell without a name too')
  assert.deepEqual(tableOf('').rows, [['', ''], ['', '']])
})

test('another language takes the place of the slides, in the same deck', () => {
  const kept = new Map()
  const storage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key), key: i => [...kept.keys()][i], get length() { return kept.size } }
  let n = 0
  const store = createStore({ example: { source: '# x', id: 'x', file: 'slides.md' }, storage, newHash: () => `h${++n}` })
  store.open({ source: '# Hello', file: 'talk.en.md', folder: 'talk', trusted: false, id: 'a' })
  const before = store.read()
  store.turnTo({ file: 'talk.de.md', source: '# Hallo' })
  store.trust()
  const now = store.read()
  assert.deepEqual([now.id, now.file, now.source, now.folder, now.trusted], ['a', 'talk.de.md', '# Hallo', 'talk', true])
  assert.notEqual(now.hash, before.hash)
  assert.deepEqual([...kept.keys()], [DECK_KEY])
})
