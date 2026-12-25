import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, relative, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { packDeck, packTarget } from '../src/build/packDeck.js'
import { deckZip, zipOf } from '../src/core/deckFiles.js'
import { importTalk } from '../src/import/importTalk.js'
import { startPage } from '../src/start/server.js'

const folder = () => mkdtempSync(resolve(tmpdir(), 'mdeck-pack-'))
function write(dir, files) {
  for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(resolve(dir, path)), { recursive: true }); writeFileSync(resolve(dir, path), text) }
}
const under = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => relative(dir, resolve(entry.parentPath, entry.name)).replaceAll('\\', '/')).sort()

const used = {
  'talk.md': `---
bibliography: refs.bib
meta:
  title: Talk
  logo: ./img/logo.svg
---

# One

![](img/my%20garden.png)

<videoplayer src="video/tour.mp4" />

<gauge file="data/gauge.json" />

---

:::include ./parts/more.md
`,
  'talk.de.md': '# Eins\n\n![](img/de.png)\n\n---\n\n# Zwei\n',
  'parts/more.md': '# More\n\n![](dot.png)\n',
  'parts/dot.png': 'dot', 'img/logo.svg': '<svg/>', 'img/my garden.png': 'g', 'img/de.png': 'de', 'video/tour.mp4': 'v', 'data/gauge.json': '1',
  'refs.bib': '@book{a, title={A}, author={B, C}, year={2020}}',
  'components/Gauge.jsx': "import './gauge.css'\nexport default () => <img src=\"img/needle.png\" />\n", 'components/gauge.css': '.g{}', 'img/needle.png': 'n',
  'extensions/house/extension.toml': 'schema = 1\nid = "house"\nkind = "layout"\ntitle = "House"\n\n[[areas]]\nkind = "title"\nx = 5\ny = 5\nwidth = 90\nheight = 20\n',
  'talk.drawings.json': '{"version":1,"width":1920,"height":1080,"slides":{}}', 'talk.results.json': '{"version":1,"rooms":{}}',
}

test('a packed deck holds what the deck uses, and nothing else from its folder', async () => {
  const dir = resolve(folder(), 'garden')
  write(dir, { ...used, 'private.txt': 'x', 'other-talk.md': '# Other', '.env': 'KEY=1', 'dist/index.html': '' })
  const { data, files, missing } = packDeck(resolve(dir, 'talk.md'))
  assert.deepEqual([...files].sort(), Object.keys(used).sort())
  assert.deepEqual(missing, [])

  const home = folder()
  assert.deepEqual(await importTalk(home, { name: 'talk.mdeck', data }), { code: true }, 'its code needs a yes')
  assert.deepEqual(readdirSync(home), [])
  const made = await importTalk(home, { name: 'talk.mdeck', data, trusted: true })
  assert.equal(relative(home, made.file).replaceAll('\\', '/'), 'talk/talk.md')
  assert.deepEqual(under(resolve(home, 'talk')), Object.keys(used).sort())
  for (const [path, text] of Object.entries(used)) assert.equal(readFileSync(resolve(home, 'talk', path), 'utf8'), text, path)
  assert.equal(basename(dirname((await importTalk(home, { name: 'talk.mdeck', data, trusted: true })).file)), 'talk-2', 'a folder that is there stays as it is')
})

test('files outside the deck folder are named, and stay behind', () => {
  const dir = folder()
  write(dir, { 'shared/x.png': 'x', 'deck/slides.md': '# A\n\n![](../shared/x.png)\n' })
  const { files, missing } = packDeck(resolve(dir, 'deck/slides.md'))
  assert.deepEqual([files, missing], [['slides.md'], ['../shared/x.png']])
  assert.equal(basename(packTarget(resolve(dir, 'deck/slides.md'))), 'deck.mdeck')
  assert.equal(packTarget('talk.de.md', resolve(dir, 'a')), resolve(dir, 'a.mdeck'))
})

test('files that are no deck are refused, and leave nothing behind', async () => {
  const home = folder(), bytes = text => new TextEncoder().encode(text)
  const bring = (name, data) => importTalk(home, { name, data })
  await assert.rejects(bring('x.mdeck', bytes('nothing')), { status: 400, message: /damaged/ })
  await assert.rejects(bring('x.zip', zipOf({ 'a.txt': bytes('a') })), /no slides file/)
  await assert.rejects(bring('x.zip', zipOf({ 'a.md': bytes('# a'), 'b.md': bytes('# b') })), /several decks \(a\.md, b\.md\)/)
  await bring('x.mdeck', deckZip({ file: 'a.md', folder: 'x', source: '# a', files: { '../../out.txt': bytes('o') } }))
  assert.deepEqual(under(home), ['x/a.md'])
  assert.ok(!existsSync(resolve(home, '../out.txt')))
})

test('the start page opens a .mdeck file, and asks about its code first', async () => {
  const home = folder(), started = []
  const page = await startPage(home, async file => { started.push(file); return 'http://localhost/x' })
  const bring = async (data, query = '') => (await fetch(`${page.url}import?name=t.mdeck${query}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: data })).json()
  try {
    const data = deckZip({ file: 'a.md', folder: 't', source: '# a', files: { 'components/X.jsx': new TextEncoder().encode('export default () => null') } })
    assert.deepEqual(await bring(data), { code: true })
    assert.deepEqual([started, readdirSync(home)], [[], []])
    assert.equal((await bring(data, '&trusted')).url, 'http://localhost/x')
    assert.deepEqual(started, [resolve(home, 't/a.md')])
  } finally { page.close() }
})

test('mdeck pack and mdeck import on the command line', () => {
  const dir = folder(), mdeck = (...args) => spawnSync(process.execPath, [resolve(import.meta.dirname, '../bin/mdeck.js'), ...args], { cwd: dir, encoding: 'utf8' })
  write(dir, { 'talk.md': '# A\n\n![](a.png)\n', 'a.png': 'a' })
  assert.match(mdeck('pack', 'talk.md').stdout, /talk\.mdeck.*2 files/)
  assert.equal(mdeck('import', 'talk.mdeck').status, 0)
  assert.deepEqual(under(resolve(dir, 'talk')), ['a.png', 'talk.md'])
  writeFileSync(resolve(dir, 'talk.zip'), readFileSync(resolve(dir, 'talk.mdeck')))
  const edit = mdeck('edit', 'talk.zip')
  assert.equal(edit.status, 1)
  assert.match(edit.stdout + edit.stderr, /mdeck import talk\.zip/)
})
