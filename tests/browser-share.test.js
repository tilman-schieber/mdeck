import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DECK_HERE, readerHtml } from '../browser/readerFile.js'
import { nameFrom } from '../src/core/deckFiles.js'
import { inlineAssets, sharedResults, sharedSource } from '../src/build/shareParts.js'
import { shownIds, timesInto } from '../src/build/times.js'

const dir = mkdtempSync(join(tmpdir(), 'mdeck-share-'))
after(() => rmSync(dir, { recursive: true, force: true }))

test('a deck in the page for readers cannot end its script or the title', () => {
  const deck = { source: '</script><script>alert(1)</script> $& <!-- ' }
  const html = readerHtml(`<html lang="en"><head>${DECK_HERE}<title>x</title></head></html>`, { deck, lang: 'de', title: 'A </title> & $1' })
  const [, json] = /id="mdeck-deck">(.*?)<\/script>/.exec(html)
  assert.deepEqual(JSON.parse(json), deck)
  assert.match(html, /<html lang="de"/)
  assert.match(html, /<title>A &lt;\/title&gt; &amp; \$1<\/title>/)
  assert.throws(() => readerHtml('<html></html>', { deck }), /missing/)
})

test('a deck is published under a name the server takes', () => {
  assert.equal(nameFrom({ file: 'slides.md', folder: 'Übung 1' }), 'ubung-1')
  assert.equal(nameFrom({ file: 'My Talk.de.md', folder: 'x' }), 'my-talk')
  assert.equal(nameFrom({ file: '数学.md', folder: 'x' }), '')
})

test('hidden slides, notes and polls stay here', () => {
  const source = '# One\n\n<!-- notes -->\nSecret note\n\n---\nhidden: true\n---\n# Hidden\n\n<poll room="gone" options="a|b" />\n\n---\nid: ask\n---\n# Ask\n\n<poll room="kept" options="a|b" />\n'
  assert.doesNotMatch(sharedSource(source), /Hidden/)
  assert.match(sharedSource(source, { activities: true }), /room="kept"/)
  assert.doesNotMatch(sharedSource(source, { activities: false }), /room="kept"/)
  assert.deepEqual(Object.keys(sharedResults({ rooms: { gone: {}, kept: {} } }, source).rooms), ['kept'])
})

test('pictures are set into the text, but not into code or links', () => {
  const picture = ref => ref === './a.png' ? 'data:image/png;base64,AA' : null
  assert.equal(inlineAssets('![x](./a.png) ![y](./b.png) [z](./a.png)\n\n```\n![x](./a.png)\n```\n', picture), '![x](data:image/png;base64,AA) ![y](./b.png) [z](./a.png)\n\n```\n![x](./a.png)\n```\n')
})

test('rehearsed times go into the file each slide is written in', () => {
  const file = join(dir, 'slides.md')
  writeFileSync(file, '# One\n\n---\nid: two\n---\n# Two\n')
  const ids = shownIds(file)
  const { status, changed, writes } = timesInto(file, ids, { two: '90s' })
  assert.deepEqual([status, changed, writes.length], [200, 1, 1])
  assert.match(writes[0].source, /id: two\ntime: 1m ?30s/)
  assert.equal(timesInto(file, [...ids, 'x'], {}).status, 409)
  assert.equal(timesInto(file, ids, { none: '90' }).status, 400)
})
