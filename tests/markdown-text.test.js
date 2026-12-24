import test from 'node:test'
import assert from 'node:assert/strict'
import { bulletsToLists, pasteBullets, toggleMark, toggleHeading, toggleList, insertLink, insertPictures } from '../src/editor/markdownText.js'

const selected = ({ text, start, end }) => text.slice(start, end)

test('bullet characters at the start of a line become list items, outside code', () => {
  assert.equal(bulletsToLists('Results\n• First\n  ◦ Second\nA • B'), 'Results\n- First\n  - Second\nA • B')
  assert.equal(bulletsToLists('```\n• kept\n```\n• item'), '```\n• kept\n```\n- item')
  assert.equal(bulletsToLists('•'), '•')
})

test('pasted bullets lose tabs and foreign line ends; other text is left to the browser', () => {
  const list = '- One\n  - Two\n- Three'
  const paste = (text, at = text.length) => pasteBullets(text, at, at, '•\tOne\r\n\t•\tTwo\r•\tThree')
  assert.deepEqual(paste(''), { text: list, start: list.length, end: list.length })
  assert.equal(paste('# A\n- ').text, `# A\n${list}`)
  assert.equal(paste('# A').text, `# A\n${list}`)
  assert.equal(pasteBullets('', 0, 0, 'Just text\n- a list'), null)
})

test('bold goes around the selection and off again', () => {
  const on = toggleMark('a word here', 2, 7)
  assert.equal(on.text, 'a **word** here')
  assert.equal(selected(on), 'word')
  assert.deepEqual(toggleMark(on.text, on.start, on.end), { text: 'a word here', start: 2, end: 6 })
  assert.equal(toggleMark('**all**', 0, 7).text, 'all')
  assert.deepEqual(toggleMark('', 0, 0), { text: '****', start: 2, end: 2 })
})

test('heading and lists work on whole lines and toggle', () => {
  assert.equal(toggleHeading('one\ntwo', 5, 5).text, 'one\n# two')
  assert.equal(toggleHeading('## one', 0, 0).text, 'one')
  assert.equal(toggleList('one\n\ntwo\nthree', 0, 8).text, '- one\n\n- two\nthree')
  assert.equal(toggleList('- one\n- two', 0, 11).text, 'one\ntwo')
  assert.equal(toggleList('- one\n- two', 0, 11, 'numbers').text, '1. one\n2. two')
  assert.equal(toggleList('one\ntwo', 0, 4).text, '- one\ntwo')
  assert.deepEqual(toggleList('', 0, 0), { text: '- ', start: 2, end: 2 })
})

test('a link takes the selection as its words, or as its address', () => {
  const link = insertLink('see docs', 4, 8)
  assert.equal(link.text, 'see [docs](https://)')
  assert.equal(selected(link), 'https://')
  const address = insertLink('https://a.example', 0, 17)
  assert.equal(address.text, '[link text](https://a.example)')
  assert.equal(selected(address), 'link text')
})

test('pictures go on lines of their own after the caret', () => {
  assert.equal(insertPictures('# A\n\nText\n\nMore', 6, ['./img/a.png']), '# A\n\nText\n\n![](./img/a.png)\n\nMore')
  assert.equal(insertPictures('', 0, ['a.png', 'b.png']), '![](a.png)\n\n![](b.png)')
})
