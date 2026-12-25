import test from 'node:test'
import assert from 'node:assert/strict'
import { duplicateSlides, hideSlides, insertSlides, moveSlides, pickSlides, removeSlides, slidesText } from '../src/editor/slides.js'
import { initialState, reduce } from '../src/editor/state.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { NEW } from '../src/editor/objects.js'
import { validateDeck } from '../src/core/validateDeck.js'

const deck = parseSlides('---\ntheme: neue\n---\n\n---\n# A\n\n---\n# B\n\n:::notes\nSay b\n:::\n\n---\n# C\n\n```\n---\n```\n\n---\n# D\n')
const names = source => parseSlides(source).slides.map(slide => /^# (.)/m.exec(slide.content)[1]).join('')

test('several slides are deleted, duplicated and moved together', () => {
  const gone = removeSlides(deck, [2, 0])
  assert.deepEqual([names(gone.source), gone.index, gone.range], ['BD', 0, [0]])
  assert.equal(removeSlides(deck, [0, 1, 2, 3]).index, 0)
  const twice = duplicateSlides(deck, [1, 2])
  assert.deepEqual([names(twice.source), twice.range], ['ABCBCD', [3, 4]])
  assert.equal(parseSlides(twice.source).slides[3].meta.notes, 'Say b')
  assert.equal(parseSlides(twice.source).deckConfig.theme, 'neue')
  const moves = [[[0], 2, 'BACD'], [[0, 2], 4, 'BDAC'], [[1, 3], 0, 'BDAC'], [[3], 0, 'DABC'], [[0, 3], 2, 'BADC']]
  for (const [indexes, gap, expected] of moves) {
    const moved = moveSlides(deck, indexes, gap)
    assert.equal(names(moved.source), expected)
    assert.deepEqual(moved.range.map(index => expected[index]).join(''), indexes.map(index => 'ABCD'[index]).join(''))
  }
  for (const [indexes, gap] of [[[1], 1], [[1], 2], [[1, 2], 1], [[1, 2], 3], [[0], -1], [[3], 5]]) assert.equal(moveSlides(deck, indexes, gap), null)
})

test('copied slides go into another talk, also an empty one', () => {
  const text = slidesText(deck, [2, 1])
  const empty = insertSlides(parseSlides(''), 0, text)
  assert.deepEqual([names(empty.source), empty.range], ['BC', [0, 1]])
  assert.equal(names(insertSlides(deck, 4, text).source), 'ABCDBC')
})

test('slides are hidden and shown again together', () => {
  const hidden = parseSlides(hideSlides(deck, [0, 2], true).source)
  assert.deepEqual(hidden.slides.map(slide => slide.meta.hidden === true), [true, false, true, false])
  assert.equal(hideSlides(hidden, [0, 2], false).source, deck.source)
})

test('Shift selects up to a slide, ⌘ one more or one less', () => {
  const state = { range: [1], selectedIndex: 1 }
  assert.deepEqual(pickSlides(state, 3, { shift: true }), { index: 1, range: [1, 2, 3] })
  assert.deepEqual(pickSlides(state, 0, { shift: true }), { index: 1, range: [0, 1] })
  assert.deepEqual(pickSlides(state, 3, { mod: true }), { index: 3, range: [1, 3] })
  assert.deepEqual(pickSlides({ range: [1, 3], selectedIndex: 3 }, 3, { mod: true }), { index: 1, range: [1] })
  assert.deepEqual(pickSlides(state, 1, { mod: true }), { index: 1, range: [1] })
  assert.deepEqual(pickSlides({ range: [1, 3], selectedIndex: 3 }, 2), { index: 2, range: [2] })
})

test('several slides stay selected until another step', () => {
  const loaded = reduce(initialState, { type: 'load', source: deck.source, hash: 'a', name: 'x', path: 'x', registry: { layouts: [], themes: [], palettes: [] } })
  const chosen = reduce(loaded, { type: 'select', index: 1, range: [1, 2] })
  assert.deepEqual(chosen.range, [1, 2])
  assert.deepEqual(reduce(chosen, { type: 'saved', hash: 'b', source: deck.source }).range, [1, 2])
  const hidden = reduce(chosen, { type: 'edit', apply: d => hideSlides(d, chosen.range, true) })
  assert.deepEqual([hidden.selectedIndex, hidden.range], [1, [1, 2]])
  assert.deepEqual(reduce(hidden, { type: 'undo' }).range, [1])
  assert.deepEqual(reduce(chosen, { type: 'select', index: 3 }).range, [3])
  assert.deepEqual(reduce(chosen, { type: 'edit', apply: d => removeSlides(d, [1, 2, 3]) }).range, [0])
})

test('what the bar above the slide adds has no mistakes in it', () => {
  for (const what of ['poll', 'chart', 'numbers', 'textTable', 'scale', 'numeric', 'wordcloud', 'question']) {
    const made = parseSlides(`# A\n\n${NEW[what](name => name)}\n`)
    assert.deepEqual([...made.diagnostics, ...validateDeck(made)].filter(d => d.severity === 'error'), [], what)
  }
})
