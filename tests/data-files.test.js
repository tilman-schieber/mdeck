import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { listDataFiles, readDataFile, writeDataFile } from '../src/build/dataTables.js'
import { savePicture } from '../src/build/pictures.js'
import { dataFileFrom, readableData, showFor } from '../src/editor/dataImport.js'
import { createDataFile } from '../src/editor/dataFile.js'
import * as objects from '../src/editor/objects.js'

const bytes = text => new TextEncoder().encode(text)
const talk = () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-data-'))
  const deck = resolve(dir, 'talk', 'slides.md')
  for (const folder of ['talk/data', 'talk/node_modules/x', 'talk/.git']) mkdirSync(resolve(dir, folder), { recursive: true })
  writeFileSync(deck, '# Yields\n\n<data src="../shared.csv" />\n')
  for (const [file, text] of [['talk/yields.csv', 'a,b\n1,2\n'], ['talk/data/more.tsv', 'a\tb\n1\t2\n'], ['talk/node_modules/x/no.csv', 'a,b\n'], ['talk/.git/no.csv', 'a,b\n'], ['shared.csv', 'a,b\n1,2\n'], ['private.csv', 'a,b\n1,2\n'], ['talk/notes.txt', 'x']]) writeFileSync(resolve(dir, file), text)
  return { dir, deck }
}

test('the files of numbers beside the slides are listed, read and written, and no others', () => {
  const { dir, deck } = talk()
  assert.deepEqual(listDataFiles(deck), ['data/more.tsv', 'yields.csv'])
  assert.equal(readDataFile(deck, './yields.csv').text, 'a,b\n1,2\n')
  assert.equal(readDataFile(deck, '../shared.csv').text, 'a,b\n1,2\n', 'the talk names it')
  for (const file of ['../private.csv', 'notes.txt', 'slides.md', '/etc/passwd', '', null]) assert.throws(() => readDataFile(deck, file), { status: 400 })
  assert.throws(() => readDataFile(deck, 'gone.csv'), { status: 404 })
  const kept = []
  writeDataFile(deck, { file: 'yields.csv', text: 'a,b\n1,3\n', base: 'a,b\n1,2\n' }, { beforeWrite: (path, text) => kept.push(text) })
  assert.equal(readFileSync(resolve(dir, 'talk/yields.csv'), 'utf8'), 'a,b\n1,3\n')
  assert.deepEqual(kept, ['a,b\n1,2\n'])
  assert.throws(() => writeDataFile(deck, { file: 'yields.csv', text: 'x', base: 'a,b\n1,2\n' }), { status: 409 })
  assert.throws(() => writeDataFile(deck, { file: '../private.csv', text: 'x', base: 'a,b\n1,2\n' }), { status: 400 })
  writeFileSync(deck, '<data src="notes.txt" />')
  assert.equal(readDataFile(deck, 'notes.txt').text, 'x')
  assert.throws(() => writeDataFile(deck, { file: 'notes.txt', text: 'y', base: 'x' }), /Only .csv/)
  writeFileSync(resolve(dir, 'talk/old.csv'), Buffer.from([0x47, 0x72, 0xfc, 0x6e, 0x2c, 0x62, 0x0a]))
  assert.throws(() => writeDataFile(deck, { file: 'old.csv', text: 'x', base: readDataFile(deck, 'old.csv').text }), /UTF-8/)
})

test('a chosen file goes into data/, unless it is one of the talk already', () => {
  const { dir, deck } = talk()
  const save = (name, text) => savePicture(resolve(deck, '..'), { name, type: 'text/csv', data: Buffer.from(text) }).path
  assert.equal(save('Meine Ernte.CSV', 'a,b\n5,6\n'), './data/meine-ernte.csv')
  assert.equal(save('yields.csv', 'a,b\n1,2\n'), 'yields.csv')
  assert.equal(save('yields.csv', 'a,b\n1,9\n'), './data/yields.csv')
  assert.equal(readFileSync(resolve(dir, 'talk/yields.csv'), 'utf8'), 'a,b\n1,2\n')
})

test('files as spreadsheets save them become readable, and the others stay as they are', async () => {
  assert.equal(readableData(bytes('year;kg\n2024;7,5\n')), 'year;kg\n2024;7,5\n')
  assert.equal(readableData(Uint8Array.from([...bytes('name;Gr'), 0xfc, ...bytes('n\r\na;1.200,5\r\n')])), 'name;Grün\r\na;1200,5\r\n')
  assert.equal(readableData(bytes('\uFEFFsep=;\r\na;b\r\n1;2\r\n')), '\uFEFFa;b\r\n1;2\r\n')
  assert.equal(readableData(bytes('city,people\nBern,"1,234,567"\n')), 'city,people\nBern,1234567\n')
  assert.throws(() => readableData(bytes('hello')), /no table/)
  const same = new File(['a,b\n1,2\n'], 'x.csv')
  assert.equal(await dataFileFrom(same), same)
  await assert.rejects(dataFileFrom(new File(['PK'], 'x.xlsx')), /not an Excel file/)
})

test('years are first shown as a line, names as bars, words as a table', () => {
  assert.equal(showFor([['y', 'n'], ['2021', '1'], ['2022', '2'], ['2023', '3'], ['2024', '4']]), 'line')
  assert.equal(showFor([['c', 'n'], ['Bern', '1'], ['Jura', '2']]), 'bar')
  assert.equal(showFor([['c', 'n'], ['Bern', 'good'], ['Jura', 'bad']]), 'table')
})

test('a chart takes its numbers from a file and drops settings that no longer fit', () => {
  const chart = '<data show="bar" title="A > B" highlight="2024" sort="kg desc">\nyear, kg\n2024, 3\n</data>'
  assert.equal(objects.linkData(chart, './data/x.csv', [['city', 'kg'], ['Bern', '3']]), '<data show="bar" title="A > B" sort="kg desc" src="./data/x.csv" />')
  assert.equal(objects.linkData('<data src="a.csv" show="line" />', 'b.csv', [['a', 'b'], ['1', '2']]), '<data src="b.csv" show="line" />')
})

test('changes to a linked file are saved together, taken back, and never put over those of others', async () => {
  let text = 'a;b\r\n1;2\r\n'
  const saves = []
  const file = createDataFile('x.csv', { wait: 5, load: async () => ({ text }), save: async (_, next, base) => { if (base !== text) throw Object.assign(new Error('changed'), { status: 409 }); text = next; saves.push(next) } })
  await file.read()
  file.change([['a', 'b'], ['1', '3']])
  file.change([['a', 'b', ''], ['1', '4', ''], ['', '', '']])
  await file.flush()
  assert.deepEqual(saves, ['a;b\r\n1;4\r\n'])
  file.restore()
  await file.flush()
  assert.equal(text, 'a;b\r\n1;2\r\n')
  assert.equal(file.state.changed, false)
  text = 'a;b\r\n1;99\r\n'
  file.change([['a', 'b'], ['1', '5']])
  await file.flush()
  assert.equal(text, 'a;b\r\n1;99\r\n')
  assert.match(file.state.error, /changed elsewhere/)
  assert.deepEqual(file.state.table.rows, [['a', 'b'], ['1', '99']])
  file.change([['a', 'b'], ['1', '5']])
  await file.flush()
  assert.equal(text, 'a;b\r\n1;5\r\n')
  assert.equal(file.state.error, null)
})

test('a file that was gone for a moment shows again, also with the same numbers', async () => {
  let gone = false
  const file = createDataFile('x.csv', { load: async () => { if (gone) throw Object.assign(new Error('There is no x.csv'), { status: 404 }); return { text: 'a,b\n1,2\n' } }, save: async () => {} })
  await file.read()
  gone = true
  await file.read()
  assert.equal(file.state.table, null)
  gone = false
  await file.read()
  assert.deepEqual([file.state.error, file.state.table.rows], [null, [['a', 'b'], ['1', '2']]])
})
