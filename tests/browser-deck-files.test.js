import test from 'node:test'
import assert from 'node:assert/strict'
import { readZip, slideFiles, deckFrom, deckZip, cleanPath } from '../src/core/deckFiles.js'
import { deckZip as exampleZip, files as example } from '../tools/browser-editor-deck.mjs'
import * as fs from '../browser/node/fs.js'
import * as path from '../browser/node/path.js'
import { posix } from 'node:path'
import { createHash } from 'node:crypto'
import * as crypto from '../browser/node/crypto.js'

const bytes = text => new TextEncoder().encode(text)

test('a zipped deck is read without what does not belong to it, and written back the same', () => {
  const files = readZip(exampleZip())
  assert.ok(!Object.keys(files).some(name => /__MACOSX|DS_Store/.test(name)))
  assert.deepEqual(slideFiles(files), ['Übung/slides.md'])
  const deck = deckFrom(files, 'Übung/slides.md')
  assert.deepEqual([deck.folder, deck.file, deck.code, deck.outside], ['Übung', 'slides.md', true, false])
  assert.equal(deck.source, example['slides.md'])
  assert.ok(deck.files['bilder/schön.png'])
  const again = readZip(deckZip(deck))
  assert.deepEqual(Object.keys(again).sort(), Object.keys(files).sort())
  assert.deepEqual(again['Übung/bilder/schön.png'], files['Übung/bilder/schön.png'])
  assert.throws(() => readZip(bytes('not a zip')), /damaged/)
})

test('paths that lead out of a deck are dropped', () => {
  for (const name of ['../x.md', 'a/../../x', '.git/config', 'a/node_modules/b.js', '']) assert.equal(cleanPath(name), null, name)
  assert.equal(cleanPath('a\\b\\./c.png'), 'a/b/c.png')
})

test('the slide file is chosen only when it is clear', () => {
  const found = (...names) => slideFiles(Object.fromEntries(names.map(name => [name, bytes('')])))
  assert.deepEqual(found('t/README.md', 't/talk.md', 't/parts/one.md', 't/extensions/x/starter.md'), ['t/talk.md'])
  assert.deepEqual(found('talk.de.md', 'talk.en.md'), ['talk.de.md'])
  assert.deepEqual(found('a.md', 'b.md', 'slides.md'), ['slides.md'])
  assert.deepEqual(found('b.md', 'a.md'), ['a.md', 'b.md'])
  assert.deepEqual(found('README.md'), [])
  // A .mdeck file has its own slide file first, whatever lies beside it.
  assert.deepEqual(slideFiles({ 't/talk.md': bytes(''), 't/slides.md': bytes('') }, 'x.mdeck'), ['t/talk.md'])
})

test('a deck that names files above its folder says so', () => {
  const files = { 'all/talk/slides.md': bytes('![](../shared/x.png)\n'), 'all/shared/x.png': bytes('x') }
  const deck = deckFrom(files, 'all/talk/slides.md')
  assert.deepEqual([deck.outside, deck.folder, Object.keys(deck.files)], [true, 'talk', []])
})

test('paths in the browser are those of Node', () => {
  for (const args of [['/deck', './a/../b.png'], ['/deck/x', '../../../y'], ['/deck', '/abs/z']]) assert.equal(path.resolve(...args), posix.resolve(...args))
  for (const args of [['/deck', '/deck/a/b'], ['/deck/a', '/deck/b/c'], ['/deck', '/deck']]) assert.equal(path.relative(...args), posix.relative(...args))
  for (const name of ['a/b.tar.gz', '.png', '/x/', 'b', 'a.b/c']) for (const of of ['basename', 'extname']) assert.equal(path[of](name), posix[of](name), `${of} ${name}`)
  for (const name of ['/a/b', '/a', 'a', 'a/b']) assert.equal(path.dirname(name), posix.dirname(name))
  assert.equal(path.basename('Counter.jsx', '.jsx'), 'Counter')
})

test('the opened deck reads like a folder', () => {
  fs.files.set('/deck/img/schön.svg', '<svg/>').set('/deck/a.png', null)
  assert.ok(fs.existsSync('/deck/img') && fs.existsSync('/deck/img/schön.svg'.normalize('NFD')) && !fs.existsSync('/deck/im'))
  assert.deepEqual(fs.readdirSync('/deck').sort(), ['a.png', 'img'])
  assert.throws(() => fs.readFileSync('/deck/none'), { code: 'ENOENT' })
  assert.throws(() => fs.readFileSync('/deck/a.png'), /not a text file/)
  assert.ok(fs.statSync('/deck/img').isDirectory())
})

test('files are written and removed as on a disk, and what changed is noted', () => {
  fs.files.clear()
  fs.mkdirSync('/deck/extensions/mine', { recursive: true })
  fs.writeFileSync('/deck/extensions/mine/extension.toml', 'id')
  fs.writeFileSync('/deck/extensions/mine/styles.css', '')
  fs.writeFileSync('/deck/extensions/mine-too/extension.toml', 'id')
  assert.equal(fs.readFileSync('/deck/extensions/mine/extension.toml'), 'id')
  fs.unlinkSync('/deck/extensions/mine/styles.css')
  assert.throws(() => fs.unlinkSync('/deck/none'), { code: 'ENOENT' })
  assert.throws(() => fs.rmSync('/deck/none'), { code: 'ENOENT' })
  fs.rmSync('/deck/none', { force: true })
  fs.rmSync('/deck/extensions/mine', { recursive: true })
  assert.deepEqual([...fs.files.keys()], ['/deck/extensions/mine-too/extension.toml'])
  assert.equal(fs.changes.size, 3)
})

test('checksums are those of Node', () => {
  for (const text of ['', 'abc', 'ä€😀', ...[55, 56, 63, 64, 65, 1000].map(n => 'x'.repeat(n))]) assert.equal(crypto.createHash('sha256').update(text, 'utf8').digest('hex'), createHash('sha256').update(text, 'utf8').digest('hex'))
})
