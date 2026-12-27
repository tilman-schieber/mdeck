import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import preact from '../src/build/preact.js'
import { slidesPlugin } from '../src/build/slidesPlugin.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { splitTexts } from '../src/editor/splitSlide.js'
import { addedTo, findAdded, findPicked, moveToNewSlide, placeBeside } from '../src/editor/moveThing.js'

// With the Markdown extensions of the slides, as in the editor.
const server = await createServer({ configFile: false, plugins: [preact(), slidesPlugin('docs/site/examples/custom-layouts/slides.md')], server: { middlewareMode: true, hmr: { server: createHttpServer() } }, optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: mkdtempSync(resolve(tmpdir(), 'mdeck-vite-cache-')), appType: 'custom' })
after(() => server.close())
await server.ssrLoadModule('/src/runtime/markedSetup.js')

const deckOf = source => parseSlides(source)
const CHART = '<data show="bar">\nyear, kg\n2025, 3\n2026, 4\n</data>'
const change = (before, after, index = 0) => {
  const deck = deckOf(after), added = addedTo(deckOf(before).slides[index], deck.slides[index])
  return { deck, added, thing: findAdded(deck.slides[index], added) }
}

test('what was put on a slide is found, also after its settings changed', () => {
  const { added, thing } = change('# A\n\n- One\n- Two\n\nEnd\n', `# A\n\n- One\n- Two\n\n${CHART}\n\nEnd\n`)
  assert.equal(thing.text, CHART)
  assert.equal(thing.word, 'chart')
  assert.equal(findAdded(deckOf('# A\n\n- One\n- Two\n\n<data show="table">\na, b\n1, 2\n</data>\n\nEnd\n').slides[0], added).word, 'table of numbers')
  // Gone again, or the text around it is another one.
  assert.equal(findAdded(deckOf('# A\n\n- One\n- Two\n\nEnd\n').slides[0], added), null)
  assert.equal(findAdded(deckOf(`# B\n\n${CHART}\n`).slides[0], added), null)
})

test('only something new counts: no other words, no heading', () => {
  const text = '# A\n\nOne\n'
  assert.equal(change(text, '# A\n\nOne more\n').added, null)
  assert.equal(change(text, '# A\n').added, null)
  assert.equal(change(text, '# A\n\nOne\n\n## Next\n').thing, null)
  const words = after => change(text, `# A\n\nOne\n\n${after}\n`).thing.word
  assert.deepEqual(['![](a.png)', '![](a.png)\n\n![](b.png)', '- a\n- b', '| a |\n|---|\n| b |', '<qrcode join />', '<poll room="a">\n\n- a\n- b\n\n</poll>', '<my-part />', ':::diagram cycle\n- a\n- b\n:::', '$$\nx\n$$', 'Text\n\n- a'].map(words),
    ['picture', 'pictures', 'list', 'table', 'QR code', 'poll', 'my part', 'diagram', 'formula', null])
})

test('it moves to a slide of its own, under the same heading', () => {
  const { deck, thing } = change('# A\n\nOne\n\nTwo\n\n:::notes\nSay it.\n:::\n\n---\n# Last\n', `# A\n\nOne\n\n${CHART}\n\nTwo\n\n:::notes\nSay it.\n:::\n\n---\n# Last\n`)
  const { source, index } = moveToNewSlide(deck, 0, thing)
  const { slides } = deckOf(source)
  assert.equal(index, 1)
  assert.deepEqual(slides.map(slide => slide.content.trim()), ['# A\n\nOne\n\nTwo', `# A\n\n${CHART}`, '# Last'])
  assert.deepEqual(slides.map(slide => slide.meta.notes?.trim()), ['Say it.', undefined, undefined])
  // On its own it would be no better off on another slide.
  const alone = deckOf(`# A\n\n${CHART}\n`)
  assert.equal(moveToNewSlide(alone, 0, findPicked(alone.slides[0], { region: 'body', start: 5, end: 5 + CHART.length, text: CHART })), null)
})

test('a hidden slide, a title slide and one with places keep what is theirs', () => {
  const hidden = change(':::meta\nhidden: true\n:::\n# A\n\nOne\n', ':::meta\nhidden: true\n:::\n# A\n\nOne\n\n- a\n')
  assert.deepEqual(deckOf(moveToNewSlide(hidden.deck, 0, hidden.thing).source).slides.map(slide => slide.meta.hidden), [true, true])
  const title = change(':::meta\nlayout: title\n:::\n# The talk\n', ':::meta\nlayout: title\n:::\n# The talk\n\n- a\n')
  assert.equal(moveToNewSlide(title.deck, 0, title.thing), null)
  const split = (right = '') => `:::meta\nlayout: split\n:::\n# Both\n\n:::slot left\nLeft\n:::\n\n:::slot right\nRight\n${right}:::\n`
  const { deck, thing } = change(split(), split(`\n${CHART}\n`))
  assert.equal(thing.region, 'right')
  assert.equal(placeBeside(deck, 0, thing), null)
  const { slides } = deckOf(moveToNewSlide(deck, 0, thing).source)
  assert.equal(slides[0].regions.right.content.trim(), 'Right')
  assert.equal(slides[1].content.trim(), `# Both\n\n${CHART}`)
})

test('footnotes go with their text, and stay where they are needed', () => {
  const notes = '[^a]: Source A\n[^b]: Source B'
  const { deck, thing } = change(`# A\n\nOne[^a]\n\n${notes}\n`, `# A\n\nOne[^a]\n\nTwo[^a] and three[^b]\n\n${notes}\n`)
  const { slides } = deckOf(moveToNewSlide(deck, 0, thing).source)
  assert.equal(slides[0].content.trim(), '# A\n\nOne[^a]\n\n[^a]: Source A')
  assert.equal(slides[1].content.trim(), `# A\n\nTwo[^a] and three[^b]\n\n${notes}`)
  assert.equal(placeBeside(deck, 0, thing), null)
})

test('beside the text, the heading stays above both', () => {
  for (const heading of ['# A\n\n', '']) {
    const { deck, thing } = change(`# First\n\n---\n${heading}One\n\nTwo\n\n:::notes\nSay it.\n:::\n`, `# First\n\n---\n${heading}One\n\n${CHART}\n\nTwo\n\n:::notes\nSay it.\n:::\n`, 1)
    const { source, index } = placeBeside(deck, 1, thing)
    const slide = deckOf(source).slides[index]
    assert.equal(slide.meta.layout, 'split')
    // Neither this nor taking it back puts anything new there.
    assert.deepEqual([addedTo(deck.slides[1], slide), addedTo(slide, deck.slides[1])], [null, null])
    assert.equal(slide.meta.notes.trim(), 'Say it.')
    assert.deepEqual(['body', 'left', 'right'].map(name => slide.regions[name]?.content.trim() ?? ''), [heading.trim(), 'One\n\nTwo', CHART])
  }
})

test('a full slide is not split inside a box or a diagram', () => {
  const box = ':::note\nOne\n\nTwo\n:::', diagram = ':::diagram cycle\n- a\n- b\n:::'
  assert.deepEqual(splitTexts(deckOf(`# A\n\n${box}\n\n${diagram}\n`), 0, 3), [`# A\n\n${box}`, `# A\n\n${diagram}`])
})
