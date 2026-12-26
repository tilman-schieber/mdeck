import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSlides } from '../src/core/parseSlides.js'
import { validateDeck } from '../src/core/validateDeck.js'
import { compactSize, compactSlides } from '../src/core/compact.js'
import { splitSlide, splitTexts } from '../src/editor/splitSlide.js'

const deckOf = source => parseSlides(source)
const LONG = 'Studierende lernen, ihr Fachwissen in komplexen, realitätsnahen Problemstellungen selbstständig anzuwenden und Lösungen zu entwickeln.'
const words = text => text.replace(/[#*\s]+/g, ' ').trim().split(' ')

test('compact is a size in percent, set and taken away without touching the rest', () => {
  const source = '# A\n\nText\n\n---\n:::meta\nid: b\n:::\n# B\n'
  const next = compactSlides(deckOf(source), new Map([[0, 80], [1, 70]]))
  assert.deepEqual(deckOf(next).slides.map(slide => slide.meta.compact), [80, 70])
  assert.equal(compactSlides(deckOf(next), new Map([[0, null], [1, null]])), source)
  assert.deepEqual([80, 50, 95, 20, 100, '80', true, undefined].map(compact => compactSize({ compact })), [80, 50, 95, null, null, null, null, null])
  const problems = value => validateDeck(deckOf(`:::meta\ncompact: ${value}\n:::\n# A\n`)).map(({ message }) => message)
  assert.deepEqual(problems(80), [])
  assert.match(problems('small')[0], /compact must be a number from 50 to 95/)
})

test('a full slide is split at its bold lines, with the heading on each slide', () => {
  const body = `**Ziel:** ${LONG}\n\n**1. Authentische Problemstellungen**\n\n- ${LONG}\n- Zweitens\n\n${LONG}\n\n**2. Student Ownership**\n\n- ${LONG}\n- Viertens\n`
  const deck = deckOf(`# First\n\n---\n:::meta\nid: pbl\ncompact: 90\n:::\n# Projekte\n\n${body}\n:::notes\nSay it.\n:::\n\n---\n# Last\n`)
  const { source, index } = splitSlide(deck, 1, 1.3)
  const after = deckOf(source)
  assert.equal(index, 1)
  const headings = after.slides.map(slide => /^# (.*)$/m.exec(slide.content)[1])
  assert.deepEqual([headings[0], ...new Set(headings.slice(1, -1)), headings.at(-1)], ['First', 'Projekte', 'Last'])
  assert.ok(after.slides.length > 3)
  const parts = after.slides.slice(1, -1)
  assert.equal(parts[0].id, 'pbl')
  assert.equal(parts[0].meta.notes.trim(), 'Say it.')
  assert.ok(parts.every(slide => slide.meta.compact === undefined))
  assert.ok(parts.slice(1).every(slide => /^# Projekte\n\n\*\*\d\. /.test(slide.content.trim())), source)
  assert.deepEqual(words(parts.map(slide => slide.content.replace('# Projekte', '')).join('\n')), words(body))
})

test('without smaller headings it is split evenly between paragraphs and list items', () => {
  const list = Array.from({ length: 12 }, (_, i) => `${i + 1}. Point ${i + 1}`).join('\n')
  const texts = splitTexts(deckOf(`# List\n\nThese:\n\n${list}\n`), 0, 1.5)
  assert.equal(texts.length, 2)
  assert.match(texts[0], /^# List\n\nThese:\n\n1\. Point 1\n/)
  assert.match(texts[1], /^# List\n\n(\d+)\. Point \1\n/)
  assert.ok(Math.abs(texts[0].length - texts[1].length) < 40)
  assert.equal(texts.join('\n').match(/Point/g).length, 12)
  // Nested items stay with theirs, code and components stay whole.
  const nested = splitTexts(deckOf('# N\n\n- a\n  - a1\n  - a2\n- b\n  - b1\n\n```js\none()\n\ntwo()\n```\n\n<div>\n\nText\n\n</div>\n'), 0, 3)
  assert.ok(nested.every(text => (text.match(/```/g) ?? []).length % 2 === 0 && (text.match(/<div>/g) ?? []).length === (text.match(/<\/div>/g) ?? []).length), nested.join('\n=====\n'))
  assert.ok(nested.some(text => text.includes('- a\n  - a1\n  - a2')))
})

test('two columns become two slides; footnotes follow their text; some slides cannot be split', () => {
  const deck = deckOf(':::meta\nlayout: split\nprops:\n  ratio: [1, 2]\n:::\n# Both\n\n:::slot left\nLeft\n:::\n\n:::slot right\nRight\n:::\n')
  const after = deckOf(splitSlide(deck, 0, 2).source)
  assert.deepEqual(after.slides.map(slide => [slide.meta.layout, slide.content.trim(), Object.keys(slide.regions)]), [[undefined, '# Both\n\nLeft', ['body']], [undefined, '# Both\n\nRight', ['body']]])
  const notes = splitTexts(deckOf(`# F\n\n${LONG}[^a]\n\n${LONG}[^b]\n\n[^a]: Source A\n[^b]: Source B\n`), 0, 1.5)
  assert.equal(notes.length, 2)
  assert.ok(notes[0].includes('[^a]: Source A') && !notes[0].includes('Source B') && notes[1].includes('[^b]: Source B'), notes.join('\n==\n'))
  assert.equal(splitTexts(deckOf('# One\n\nOnly this\n'), 0), null)
  assert.equal(splitTexts(deckOf(':::meta\nlayout: chapter\n:::\n# One\n\nA\n\nB\n'), 0), null)
  assert.equal(splitTexts(deckOf(':::include ./x.md\n'), 0), null)
  const hidden = deckOf(splitSlide(deckOf(':::meta\nhidden: true\n:::\n# H\n\nA\n\nB\n'), 0, 2).source)
  assert.deepEqual(hidden.slides.map(slide => slide.meta.hidden), [true, true])
})
