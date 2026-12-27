import test from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { kindOfFormat, readXlsx, tableIn } from '../src/import/xlsx.js'
import { dataFileFrom } from '../src/editor/dataImport.js'

const row = (r, cells, more = '') => `<row r="${r}"${more}>${cells.join('')}</row>`
const book = (sheets, { date1904 = false } = {}) => zipSync(Object.fromEntries(Object.entries({
  'xl/workbook.xml': `<workbook xmlns:r="x"><workbookPr${date1904 ? ' date1904="1"' : ''}/><sheets>${sheets.map(({ name, state }, i) => `<sheet name="${name}" sheetId="${i + 1}"${state ? ` state="${state}"` : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
  'xl/sharedStrings.xml': '<sst><si><t>Month</t></si><si><r><t>k</t></r><r><t xml:space="preserve">g &amp; more</t></r><rPh><t>aid</t></rPh></si><si><t>Our harvest</t></si></sst>',
  'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="mmm\\ yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00\\ &quot;days&quot;"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="10"/><xf numFmtId="14"/><xf numFmtId="46"/></cellXfs></styleSheet>',
  ...Object.fromEntries(sheets.map(({ rows, cols = '' }, i) => [`xl/worksheets/sheet${i + 1}.xml`, `<worksheet>${cols}<sheetData>${rows.join('')}</sheetData></worksheet>`])),
}).map(([name, text]) => [name, strToU8(text)])))

const harvest = { name: 'Harvest', cols: '<cols><col min="5" max="5" hidden="1"/></cols>', rows: [
  row(1, ['<c r="B1" t="s"><v>2</v></c>']),
  row(3, ['<c r="B3" t="s"><v>0</v></c>', '<c r="C3" t="s"><v>1</v></c>', '<c r="D3" t="inlineStr"><is><t>Share</t></is></c>', '<c r="E3" t="str"><v>secret</v></c>']),
  row(4, ['<c r="B4" s="1"><v>45444</v></c>', '<c r="C4" s="2"><f>0.1+0.2</f><v>0.30000000000000004</v></c>', '<c r="D4" s="3"><v>0.125</v></c>', '<c r="E4"><v>1</v></c>']),
  row(5, ['<c r="B5" s="1"><v>45474</v></c>', '<c r="C5" s="2"><v>9</v></c>'], ' hidden="1"'),
  row(6, ['<c r="B6" s="1"><v>45505</v></c>', '<c r="C6" t="e"><v>#N/A</v></c>', '<c r="D6" s="3"><v>1</v></c>']),
] }
const days = { name: 'Days', rows: [row(1, ['<c t="str"><v>Day</v></c>', '<c t="str"><v>n</v></c>']), row(2, ['<c s="4"><v>45366.604166666664</v></c>', '<c><v>1E-7</v></c>'])] }

test('a sheet becomes a table: numbers, dates, percentages and results, without title, hidden rows and columns', async () => {
  assert.deepEqual(await readXlsx(book([harvest, { name: 'Empty', rows: [] }, { ...days, name: 'Gone', state: 'hidden' }, days])), [
    { name: 'Harvest', rows: [['Month', 'kg & more', 'Share'], ['2024-06', '0.3', '12.5%'], ['2024-08', '', '100%']] },
    { name: 'Days', rows: [['Day', 'n'], ['2024-03-15 14:30', '1e-7']] },
  ])
  assert.equal((await readXlsx(book([days], { date1904: true })))[0].rows[1][0], '2028-03-16 14:30')
})

test('hours go on after 24 where Excel counts them, and a time just before midnight is the next day', async () => {
  const hours = { name: 'Hours', rows: [row(1, ['<c t="str"><v>Task</v></c>', '<c t="str"><v>Hours</v></c>']), row(2, ['<c t="str"><v>Sowing</v></c>', '<c s="5"><v>1.25</v></c>']), row(3, ['<c s="4"><v>45366.99995</v></c>', '<c s="5"><v>0.25</v></c>'])] }
  assert.deepEqual((await readXlsx(book([hours])))[0].rows, [['Task', 'Hours'], ['Sowing', '30:00'], ['2024-03-16', '06:00']])
})

test('what is no table or no Excel file is said', async () => {
  await assert.rejects(readXlsx(strToU8('hello, this is not a zip file')), /not an Excel file/)
  await assert.rejects(readXlsx(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0])), /old .xls/)
  await assert.rejects(readXlsx(zipSync({ 'a.txt': strToU8('x') })), /not an Excel file/)
  await assert.rejects(readXlsx(book([{ name: 'x', rows: [row(1, ['<c><v>1</v></c>'])] }])), /no table/)
  await assert.rejects(readXlsx(book([{ name: 'x', rows: [row(1, ['<c><f>A2</f></c>'])] }])), /no results yet/)
})

test('formats say what a number is', () => {
  for (const [code, kind] of [['General', null], ['0.00', null], ['#,##0 "Mio"', null], ['[Red]0.0', null], ['0%', 'percent'], ['dd.mm.yyyy', 'date'], ['[$-407]d. mmmm yyyy;@', 'date'], ['mmm yy', 'month'], ['yyyy', 'year'], ['hh:mm', 'time'], ['[h]:mm', 'duration'], ['[mm]:ss', 'duration']]) assert.equal(kindOfFormat(code), kind, code)
})

test('columns without a name or with the same one get one of their own', () => {
  assert.deepEqual(tableIn([['', 'a', 'a', ''], ['x', '1', '2', '3']]), [['', 'a', 'a 2', 'Column 4'], ['x', '1', '2', '3']])
  assert.equal(tableIn([['a'], ['b']]), null)
})

test('the chosen sheet is a CSV file named after it', async () => {
  const file = new File([book([harvest, days])], 'Farm.xlsx')
  const chosen = await dataFileFrom(file, { chooseSheet: (sheets, name) => { assert.deepEqual([name, sheets.length], ['Farm.xlsx', 2]); return sheets[1] } })
  assert.deepEqual([chosen.name, await chosen.text()], ['Farm Days.csv', 'Day,n\n2024-03-15 14:30,1e-7\n'])
  assert.equal((await dataFileFrom(new File([book([days])], 'Farm.xlsx'))).name, 'Farm.csv')
  await assert.rejects(dataFileFrom(file, { chooseSheet: () => null }), { name: 'AbortError' })
})
