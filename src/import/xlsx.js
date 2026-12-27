// Reads the tables in an Excel file (.xlsx, .xlsm) as rows of text that a
// chart can read: numbers with a point, dates as 2024-03-15. Formulas come
// with the result Excel saved. It runs in Node and in a browser.
import { parseXml } from './xml.js'
import { unzip } from './zip.js'

const refuse = message => { throw Object.assign(new Error(message), { status: 415 }) }
const MAX_ROWS = 20000

// How a number is meant, by the format its cell has: 'date', 'month', 'year', 'time', 'duration', 'percent' or null.
export function kindOfFormat(code) {
  // What stands in quotes, in [brackets] or after a backslash is not part of the pattern.
  const plain = code.split(';')[0].replace(/"[^"]*"|\\.|_.|\*./g, '').replace(/\[(?![hms]+\])[^\]]*\]/gi, '').toLowerCase()
  if (plain.includes('%')) return 'percent'
  if (/general|[0#?]/.test(plain) && !/[dy]/.test(plain)) return null
  // In [brackets] hours go on after 24, as in a sum of working hours.
  if (/\[[hms]+\]/.test(plain)) return 'duration'
  if (/d/.test(plain)) return 'date'
  if (/y/.test(plain)) return /m/.test(plain) ? 'month' : 'year'
  return /[hs]/.test(plain) ? 'time' : /m/.test(plain) ? 'month' : null
}
const BUILT_IN = { 9: 'percent', 10: 'percent', 14: 'date', 15: 'date', 16: 'date', 17: 'month', 18: 'time', 19: 'time', 20: 'time', 21: 'time', 22: 'date', 45: 'time', 46: 'duration', 47: 'time' }

// The digits a person typed, without the noise of binary fractions.
const written = value => String(Number(value.toPrecision(15)))
const two = n => String(n).padStart(2, '0')
function shown(value, kind, from1904) {
  if (kind === 'percent') return `${written(value * 100)}%`
  if (!kind) return written(value)
  const all = Math.round(value * 1440)
  if (kind === 'duration') return `${all < 0 ? '-' : ''}${two(Math.floor(Math.abs(all) / 60))}:${two(Math.abs(all) % 60)}`
  const minutes = all % 1440
  const time = `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
  if (kind === 'time' && value < 1) return time
  // Day 60 of Excel is 29 February 1900, which never was.
  const days = Math.floor(all / 1440) + (from1904 ? 1462 : value < 60 ? 1 : 0)
  const date = new Date(Date.UTC(1899, 11, 30) + days * 86400000)
  if (Number.isNaN(date.getTime())) return written(value)
  const day = date.toISOString().slice(0, 10)
  return kind === 'year' ? day.slice(0, 4) : kind === 'month' ? day.slice(0, 7) : minutes ? `${day} ${time}` : day
}

const columnOf = ref => { let n = 0; for (const char of /^[A-Z]+/.exec(ref)?.[0] ?? '') n = n * 26 + char.charCodeAt(0) - 64; return n - 1 }
// Without the reading aids of Japanese text.
const textOf = item => item.children.map(child => child.name === 't' ? child.text : child.name === 'r' ? child.child('t')?.text ?? '' : '').join('').replace(/\s+/g, ' ').trim()

// A sheet often has a title above its table and notes around it: the largest
// part without an empty row or column in it, from the row that has the names.
export function tableIn(rows) {
  const full = row => row?.some(Boolean)
  const count = part => part.flat().filter(Boolean).length
  const parts = (length, isFull) => { const out = []; for (let i = 0; i < length; i++) if (isFull(i)) { if (i && isFull(i - 1)) out.at(-1)[1] = i + 1; else out.push([i, i + 1]) } return out }
  const largest = found => found.sort((a, b) => count(b) - count(a))[0] ?? []
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0)
  const even = rows.map(row => Array.from({ length: width }, (_, column) => row[column] ?? ''))
  let table = largest(parts(even.length, i => full(even[i])).map(([from, to]) => even.slice(from, to)))
  table = largest(parts(width, column => table.some(row => row[column])).map(([from, to]) => table.map(row => row.slice(from, to))))
  while (table.length > 1 && table[0].filter(Boolean).length < 2 && table[1].filter(Boolean).length > 1) table = table.slice(1)
  table = table.filter(full)
  if (table.length < 2 || table[0].length < 2) return null
  // Every column needs a name of its own; the first may go without.
  const names = []
  table[0].forEach((name, i) => { const base = name || (i ? `Column ${i + 1}` : ''); let own = base; for (let n = 2; own && names.includes(own); n++) own = `${base} ${n}`; names.push(own) })
  return [names, ...table.slice(1)]
}

/** The sheets that hold a table: [{ name, rows }], the names of the columns first. */
export async function readXlsx(data) {
  if (data[0] === 0xd0 && data[1] === 0xcf) refuse('This is an old .xls file, or it has a password. Open it in Excel and save it as .xlsx without a password.')
  if (data.length < 22 || data[0] !== 0x50 || data[1] !== 0x4b) refuse('This is not an Excel file. Choose a .xlsx or .csv file.')
  const files = await unzip(data, name => /^xl\/(?:[^/]+|worksheets\/[^/]+|_rels\/[^/]+)\.(?:xml|rels)$/.test(name))
  const part = path => { const file = files.get(path.toLowerCase()); return file && parseXml(new TextDecoder().decode(file)) }
  const root = part('xl/workbook.xml') ?? null
  if (!root) refuse('This is not an Excel file. Choose a .xlsx or .csv file.')
  const targets = Object.fromEntries((part('xl/_rels/workbook.xml.rels')?.all('Relationship') ?? []).map(({ attrs }) => [attrs.Id, attrs.Target?.startsWith('/') ? attrs.Target.slice(1) : `xl/${attrs.Target}`]))
  const strings = (part('xl/sharedStrings.xml')?.all('si') ?? []).map(textOf)
  const styles = part('xl/styles.xml')
  const formats = Object.fromEntries((styles?.child('numFmts')?.all('numFmt') ?? []).map(({ attrs }) => [attrs.numFmtId, kindOfFormat(attrs.formatCode ?? '')]))
  const kinds = (styles?.child('cellXfs')?.all('xf') ?? []).map(({ attrs }) => formats[attrs.numFmtId] ?? BUILT_IN[attrs.numFmtId] ?? null)
  const from1904 = /^(?:1|true)$/.test(root.child('workbookPr')?.attrs.date1904 ?? '')
  let uncounted = false
  const cellText = cell => {
    const type = cell.attrs.t, value = cell.child('v')?.text
    if (type === 'inlineStr') return cell.child('is') ? textOf(cell.child('is')) : ''
    if (value == null || value === '') { if (cell.child('f')) uncounted = true; return '' }
    if (type === 's') return strings[Number(value)] ?? ''
    if (type === 'e') return ''
    if (type === 'b') return value === '1' ? 'TRUE' : 'FALSE'
    if (type === 'str' || type === 'd') return value.replace(/\s+/g, ' ').trim()
    return Number.isFinite(Number(value)) ? shown(Number(value), kinds[Number(cell.attrs.s ?? 0)], from1904) : ''
  }
  const sheets = []
  for (const { attrs } of root.child('sheets')?.all('sheet') ?? []) {
    if (attrs.state && attrs.state !== 'visible') continue
    const sheet = targets[attrs['r:id'] ?? Object.entries(attrs).find(([name]) => /:id$/.test(name))?.[1]]
    const content = sheet && part(sheet)
    if (!content) continue
    // As in Excel's own charts, what is hidden or filtered away stays out.
    const hidden = (content.child('cols')?.all('col') ?? []).filter(col => col.attrs.hidden === '1').map(col => [Number(col.attrs.min) - 1, Number(col.attrs.max) - 1])
    const rows = []
    let at = -1
    for (const row of content.child('sheetData')?.all('row') ?? []) {
      const place = Number(row.attrs.r) - 1
      const next = place > at ? place : at + 1
      // A gap stays a gap, but one empty row is enough of it.
      if (next > at + 1 && rows.length) rows.push([])
      at = next
      if (row.attrs.hidden === '1') continue
      const cells = []
      let column = -1
      for (const cell of row.all('c')) {
        column = cell.attrs.r ? columnOf(cell.attrs.r) : column + 1
        if (column >= 0 && column < 16384) cells[column] = cellText(cell)
      }
      rows.push(Array.from(cells, cell => cell ?? '').filter((_, i) => !hidden.some(([from, to]) => i >= from && i <= to)))
      if (rows.length > MAX_ROWS) refuse(`The sheet “${attrs.name}” has more than ${MAX_ROWS.toLocaleString('en')} rows, too many for a chart. Put the rows you need on a sheet of their own.`)
    }
    const table = tableIn(rows)
    if (table) sheets.push({ name: attrs.name ?? `Sheet ${sheets.length + 1}`, rows: table })
  }
  if (!sheets.length) refuse(uncounted ? 'The formulas in this file have no results yet. Open it in Excel, save it, and choose it again.' : 'There is no table in this file. It needs a row with the names of the columns, and rows of values below.')
  return sheets
}
