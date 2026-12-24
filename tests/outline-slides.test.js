import test from 'node:test'
import assert from 'node:assert/strict'
import { outlineMarkdown, readOutline } from '../src/core/outlineSlides.js'
import { parseSlides } from '../src/core/parseSlides.js'

// [title, [heading, content] …], after checking that the Markdown holds as many slides.
function read(text) {
  const outline = readOutline(text)
  const slides = outlineMarkdown(outline)
  assert.equal(parseSlides(`---\ntheme: neue\n---\n\n---\n${slides.join('\n---\n')}`).slides.length, slides.length, text)
  return [outline.title, ...outline.slides.map(({ title, content }) => [title, content])]
}

test('blocks: a heading and its points, listed or not, with a title first', () => {
  assert.deepEqual(read('Our garden\r\n\r\nWhat grew\r\nBeans\r\nPeas\r\n\r\nNext\r\n- Seeds\r\n  - early\r\n- Beds'),
    ['Our garden', ['What grew', '- Beans\n- Peas'], ['Next', '- Seeds\n  - early\n- Beds']])
  assert.deepEqual(read('Intro\n\nThis is a paragraph that says something about the talk.\n\nEnd'),
    [null, ['Intro', 'This is a paragraph that says something about the talk.'], ['End', '']])
})

test('indented lines are points, however they are indented', () => {
  assert.deepEqual(read('Talk\nIntro\n  why\n  who\nMethods\n\ta\n\t\tb'), ['Talk', ['Intro', '- why\n- who'], ['Methods', '- a\n  - b']])
  assert.deepEqual(read('    One\n      a\n    Two\n      b'), [null, ['One', '- a'], ['Two', '- b']])
})

test('text copied from Word: levels show only in the markers', () => {
  assert.deepEqual(read('Results\n•\tFirst\no\tDeeper\n§\tDeepest\n•\tSecond\nNext steps\n•\tOrder'),
    [null, ['Results', '- First\n  - Deeper\n    - Deepest\n- Second'], ['Next steps', '- Order']])
})

test('a title, then headings with lists of several kinds', () => {
  assert.deepEqual(read('Our garden\n\nWhat grew\n•\tBeans\no\tmany\n•\tPeas\n\nNext\n- Seeds'),
    ['Our garden', ['What grew', '- Beans\n  - many\n- Peas'], ['Next', '- Seeds']])
})

test('numbers and letters are markers only in a series', () => {
  assert.deepEqual(read('My talk\n1. Intro\n1.1 Why\n1.2 Who\n2. End'), ['My talk', ['Intro', '- Why\n- Who'], ['End', '']])
  assert.deepEqual(read('I. Intro\n  A. Why\n  B. Who\nII. End'), [null, ['Intro', '- Why\n- Who'], ['End', '']])
  assert.deepEqual(read('Harvest\n\t2.5 kg beans\n\tA. Smith helped\nEnd\n\t3 kg'), [null, ['Harvest', '- 2.5 kg beans\n- A. Smith helped'], ['End', '- 3 kg']])
})

test('plain lines or one list: a slide each', () => {
  assert.deepEqual(read('Intro\nMethods\nResults'), [null, ['Intro', ''], ['Methods', ''], ['Results', '']])
  assert.deepEqual(read('- A\n- B'), [null, ['A', ''], ['B', '']])
})

test('Markdown headings start slides, and their text stays as it is', () => {
  assert.deepEqual(read('# Garden\n\n## Why\n- a\n\n---\n\n## How\n**text**\n\n#### Detail\nx'), ['Garden', ['Why', '- a'], ['How', '**text**\n\n### Detail\n\nx']])
  assert.deepEqual(read('# A\n```\n# no\n---\n```\n# B'), [null, ['A', '```\n# no\n---\n```'], ['B', '']])
  const { slides } = readOutline('# Part A\n## One\nx\n# Part B\n## Two\ny')
  assert.deepEqual(slides.map(slide => slide.chapter), [true, false, true, false])
  assert.match(outlineMarkdown({ title: null, slides })[2], /layout: chapter\nnumber: 2\n:::\n# Part B/)
})

test('a code block stays whole, also without headings', () => {
  assert.deepEqual(read('Intro\n  why\n```js\n- a\n\n---\n```\nEnd\n  bye'), [null, ['Intro', '- why\n\n```js\n- a\n\n---\n```'], ['End', '- bye']])
  assert.deepEqual(read('# A\n```\nopen'), [null, ['A', '```\nopen\n```']])
  assert.deepEqual(read('Intro\n- ``` left open\n\nEnd'), [null, ['Intro', '- \\``` left open'], ['End', '']])
})

test('text that reads like settings or a closing heading mark stays text', () => {
  const [first] = outlineMarkdown(readOutline('- time: 9\n\nLearning C #\n- x')).slice(-1)
  assert.match(first, /# Learning C \\#\n/)
  const deck = parseSlides(`---\ntheme: neue\n---\n\n---\n${outlineMarkdown(readOutline('time: 9 to 10\n\n# A\nx')).join('\n---\n')}`)
  assert.deepEqual(deck.slides.map(slide => slide.authoredMeta), [{}, {}])
  assert.match(deck.slides[0].content, /9 to 10/)
})

test('nothing in, nothing out; mdeck blocks stay text', () => {
  assert.deepEqual(readOutline(' \n---\n'), { title: null, slides: [] })
  assert.deepEqual(outlineMarkdown(readOutline('')), [])
  const [slide] = outlineMarkdown(readOutline('# A\n:::notes\nx'))
  assert.equal(parseSlides(slide).slides[0].meta.notes, undefined)
})
