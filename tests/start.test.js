import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { startPage } from '../src/start/server.js'
import { EXAMPLES, copyExample, createTalk, fileNameFor, talksIn } from '../src/start/talks.js'
import { newDeckText } from '../src/cli/newDeck.js'
import { loadRegistry } from '../src/extensions/discover.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { checkDeck } from '../src/build/check.js'

const folder = () => mkdtempSync(resolve(tmpdir(), 'mdeck-start-'))

test('a new talk opens on a title slide with its title and passes the check', () => {
  const dir = folder(), registry = loadRegistry(resolve(dir, 'slides.md'))
  const title = 'Say "$& hi": Grüße'
  const file = createTalk(dir, { title }, registry)
  assert.equal(file, resolve(dir, 'say-hi-gruße/say-hi-gruße.md'))
  const deck = parseSlides(readFileSync(file, 'utf8'))
  assert.equal(deck.deckConfig.meta.title, title)
  assert.equal(deck.deckConfig.meta.author, undefined)
  assert.equal(deck.deckConfig.meta.organization, undefined)
  assert.equal(deck.slides[0].meta.layout, 'title')
  assert.match(deck.slides[0].content, /^# Say "\$& hi": Grüße$/m)
  assert.deepEqual(checkDeck(createTalk(dir, { title: 'Plain' }, registry), registry).diagnostics, [])
  assert.ok(existsSync(resolve(file, '../img')))
  assert.notEqual(createTalk(dir, { title }, registry), file)
})

test('a new talk from an outline has its slides instead of the examples', () => {
  const dir = folder(), registry = loadRegistry(resolve(dir, 'slides.md'))
  const headings = options => parseSlides(readFileSync(createTalk(dir, options, registry), 'utf8')).slides.map(slide => slide.content.match(/^# (.*)$/m)[1])
  const outline = 'Our garden\n\nBeans\n- grew\n\nPeas\n- did not'
  assert.deepEqual(headings({ outline }), ['Our garden', 'Beans', 'Peas'])
  assert.deepEqual(headings({ title: 'Spring', outline }), ['Spring', 'Our garden', 'Beans', 'Peas'])
  assert.deepEqual(headings({ outline: 'One\nTwo' }), ['One', 'One', 'Two'])
  assert.throws(() => createTalk(dir, { outline: ' ' }, registry), { status: 400 })
})

test('starter texts do not mention settings a newcomer cannot know', () => {
  for (const layout of Object.values(loadRegistry(resolve(folder(), 'slides.md')).layouts)) assert.doesNotMatch(layout.manifest.starter, /props\.image/)
  assert.doesNotMatch(newDeckText({ theme: 'neue', title: 'T', layouts: [] }), /FHNW|Your Name/)
})

test('file names come from titles', () => {
  assert.equal(fileNameFor('  Our Garden, 2026! '), 'our-garden-2026')
  assert.equal(fileNameFor('../..'), 'talk')
})

test('talks are found in the folder and one level down, without readmes and notes', () => {
  const dir = folder()
  mkdirSync(resolve(dir, 'spring')); mkdirSync(resolve(dir, 'node_modules'))
  writeFileSync(resolve(dir, 'README.md'), '# A\n\n---\n\n# B\n')
  writeFileSync(resolve(dir, 'notes.md'), '# Only notes\n')
  writeFileSync(resolve(dir, 'plain.md'), '# Plain\n\n---\n\n# Two\n')
  writeFileSync(resolve(dir, 'node_modules/x.md'), '# A\n\n---\n\n# B\n')
  writeFileSync(resolve(dir, 'spring/talk.md'), '---\ntheme: neue\nmeta:\n  title: Spring\n---\n\n# Hi\n')
  assert.deepEqual(talksIn(dir).map(({ file, title, slides }) => [file, title, slides]).sort(), [['plain.md', 'Plain', 2], ['spring/talk.md', 'Spring', 1]])
})

test('every example is copied whole and passes the check', () => {
  const dir = folder()
  for (const { id } of EXAMPLES) {
    const file = copyExample(dir, id)
    assert.deepEqual(checkDeck(file, loadRegistry(file)).diagnostics.filter(d => d.severity === 'error'), [], id)
  }
})

test('the start page starts one talk, only a listed one, and only for this computer', async t => {
  const dir = folder(), started = []
  let fail = true
  const page = await startPage(dir, async (file, { isNew }) => { if (fail) throw new Error('no luck'); started.push([file, isNew]); return 'http://localhost/x' })
  t.after(() => page.close())
  writeFileSync(resolve(dir, 'a.md'), '# One\n\n---\n\n# Two\n')
  writeFileSync(resolve(dir, 'README.md'), 'secret')
  const post = (body, headers = {}) => fetch(`${page.url}start`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
  assert.match(await (await fetch(page.url)).text(), /New talk/)
  assert.deepEqual((await (await fetch(`${page.url}talks`)).json()).talks.map(talk => talk.file), ['a.md'])
  assert.equal((await post({ action: 'open', file: 'a.md' }, { Origin: 'http://evil.test' })).status, 403)
  assert.equal((await post({ action: 'open', file: 'README.md' })).status, 404)
  assert.equal((await post({ action: 'open', file: '../a.md' })).status, 404)
  assert.equal((await post({ action: 'new', title: ' ' })).status, 400)
  assert.equal((await post({ action: 'open', file: 'a.md' })).status, 500)
  fail = false
  assert.deepEqual(await (await post({ action: 'open', file: 'a.md' })).json(), { url: 'http://localhost/x' })
  assert.equal((await post({ action: 'new', title: 'Second' })).status, 409)
  assert.deepEqual(started, [[resolve(dir, 'a.md'), false]])
})
