import test from 'node:test'
import assert from 'node:assert/strict'
import { dataText, fillCells, isTable, pastedCells, plainNumber, pollText, roomFor, unclearNumber } from '../src/editor/insert.js'
import { insertBlock } from '../src/editor/markdownText.js'
import { starterDeck } from '../src/editor/model.js'
import { expandPollLists, pollChoices } from '../src/core/pollList.js'
import { dataTagsIn } from '../src/core/dataTag.js'
import { parseCsv } from '../src/core/csv.js'
import { openTagsIn } from '../src/core/tags.js'
import { parseSlides } from '../src/core/parseSlides.js'

const answers = (...texts) => texts.map(text => ({ text, right: false }))

test('a poll reads back as it was filled in', () => {
  const question = 'Is "a" > b & c?'
  const { text } = pollText({ question, room: 'q', multiple: true, answers: [{ text: 'Yes | no', right: true }, { text: '$x$', right: false }, { text: ' ', right: false }] })
  const [poll] = openTagsIn(expandPollLists(text))
  assert.equal(poll.attrs.question, question)
  assert.ok('multiple' in poll.attrs)
  assert.deepEqual(pollChoices(poll.attrs['data-choices']), [{ text: 'Yes | no', right: true }, { text: '$x$', right: false }])
  assert.doesNotMatch(pollText({ room: 'q', answers: answers('A', 'B') }).text, /question|multiple|\[/)
  assert.ok(pollText({ room: 'q', answers: answers('A', '') }).error)
  assert.ok(pollText({ room: 'q', answers: answers('A', 'A ') }).error)
})

test('room names are valid and new', () => {
  assert.equal(roomFor('Wo essen wir früh?', []), 'wo-essen-wir-fruh')
  assert.equal(roomFor('', ['poll', 'poll-2']), 'poll-3')
})

test('a grid becomes data that reads back, without its empty rows and columns', () => {
  const { text } = dataText({ show: 'table', title: 'A "b"', rows: [['Name', '', 'Note'], ['Smith, J.', '', 'said "hi"'], ['', '', ''], ['<5', '', '7,1']] })
  const [{ attrs, csv }] = dataTagsIn(text)
  assert.deepEqual([attrs.show, attrs.title], ['table', 'A "b"'])
  const { header, rows, problems } = parseCsv(csv)
  assert.deepEqual([header, rows, problems], [['Name', 'Note'], [['Smith, J.', 'said "hi"'], ['<5', '7,1']], []])
})

test('a chart without numbers, or a grid without rows, says what is missing', () => {
  assert.match(dataText({ show: 'bar', rows: [['A', 'B'], ['x', 'y']] }).error, /numbers/)
  assert.ok(dataText({ show: 'table', rows: [['A', 'B'], ['', '']] }).error)
  assert.ok(dataText({ show: 'stat', rows: [['A', 'B'], ...[1, 2, 3, 4, 5].map(n => [`r${n}`, String(n)])] }).error)
  assert.ok(dataText({ show: 'line', rows: [['Year', 'N'], ['2025', '1']] }).text)
})

test('thousands separators: clear ones go, unclear ones are pointed out', () => {
  assert.deepEqual(["1'234", '1,234,567', '1,234.5', '7,1', '1,234', 'a'].map(plainNumber), ['1234', '1234567', '1234.5', '7,1', '1,234', 'a'])
  assert.equal(unclearNumber([['1,234'], ['7,1'], ['1,234']]), '1,234')
  assert.equal(unclearNumber([['a'], ['0,125']]), null)
})

test('cells pasted from a spreadsheet fill the grid', () => {
  assert.equal(pastedCells('one cell'), null)
  const cells = pastedCells('a\t"b ""c"""\r\n1\t2\r\n')
  assert.deepEqual(cells, [['a', 'b "c"'], ['1', '2']])
  assert.deepEqual(fillCells([['x', ''], ['', '']], 1, 1, cells), [['x', '', ''], ['', 'a', 'b "c"'], ['', '1', '2']])
})

test('pasted CSV becomes cells, whatever parts them', () => {
  const cells = [['Ort', 'kg'], ['Bern, Stadt', '7,8']]
  assert.deepEqual(pastedCells('\uFEFFsep=;\r\nOrt;kg\r\nBern, Stadt;7,8\r\n'), cells)
  assert.deepEqual(pastedCells('Ort,kg\n"Bern, Stadt","7,8"'), cells)
  assert.deepEqual(pastedCells('Ort\tkg\nBern, Stadt\t7,8'), cells)
  assert.deepEqual(pastedCells('\t2024\t2025\nA\t1\t2\nB\t3'), [['', '2024', '2025'], ['A', '1', '2'], ['B', '3', '']])
  assert.deepEqual(pastedCells('a,b\n"two\nlines",1'), [['a', 'b'], ['two\nlines', '1']])
  // One column, as it was copied.
  assert.deepEqual(pastedCells('7,8\n9,1'), [['7,8'], ['9,1']])
  assert.deepEqual(pastedCells('Smith, J.\nDoe, A.', { copied: true }), [['Smith, J.'], ['Doe, A.']])
  assert.equal(pastedCells('Smith, J.'), null)
  assert.deepEqual([[['a', 'b'], ['1', '2']], [['a'], ['1']], [['a', 'b']], null].map(isTable).map(Boolean), [true, false, false, false])
})

test('thousands in a pasted table are read by the numbers beside them', () => {
  const column = (...numbers) => pastedCells(['a\tb', ...numbers.map(number => `x\t${number}`)].join('\n')).slice(1).map(row => row[1])
  assert.deepEqual(column('1.234,50', '2.000', '980,5'), ['1234,50', '2000', '980,5'])
  assert.deepEqual(column('1,234', '7.5'), ['1234', '7.5'])
  assert.deepEqual(column('1.234', '2.000'), ['1.234', '2.000'])
  assert.deepEqual(column('0.125', '7,5'), ['0.125', '7,5'])
})

test('a block does not cut code, a poll or data in two', () => {
  assert.equal(insertBlock('# A\n\ntext', 1, 'NEW').text, '# A\n\nNEW\n\ntext')
  const code = '```\na\nb\n```'
  assert.equal(insertBlock(`${code}\n\nend`, 5, 'NEW').text, `${code}\n\nNEW\n\nend`)
  assert.equal(insertBlock(`${code}\n\nend`, 0, 'NEW').text, `${code}\n\nNEW\n\nend`)
  const data = '<data show="bar">\na, b\n1, 2\n</data>'
  assert.equal(insertBlock(`${data}\n\nend`, 20, 'NEW').text, `${data}\n\nNEW\n\nend`)
  assert.deepEqual(insertBlock('', 0, 'NEW'), { text: 'NEW', start: 3, end: 3 })
})

test('a layout is pictured with the settings of the deck', () => {
  const layout = { starter: '# Example\n' }
  const shown = parseSlides(starterDeck(parseSlides('---\ntheme: work\n---\n\n---\n# A\n\n---\n# B\n'), layout))
  assert.deepEqual([shown.deckConfig.theme, shown.slides.length], ['work', 1])
  assert.equal(parseSlides(starterDeck(parseSlides('# A\n'), layout)).slides.length, 1)
})
