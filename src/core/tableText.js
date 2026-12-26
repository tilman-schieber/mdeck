// Data (.csv, .tsv) as rows of cells and back; the first row has the names.
// What a spreadsheet needs to read the file again (its separator, the mark in
// front of UTF-8, its line ends) stays as it was.
import { parseCsv, recordsOf } from './csv.js'

export function tableOf(text) {
  const { separator } = parseCsv(text)
  const { records } = recordsOf(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), separator)
  const width = Math.max(0, ...records.map(row => row.length))
  return {
    separator, mark: text.startsWith('\uFEFF'), lineEnd: /\r\n/.test(text) ? '\r\n' : '\n',
    rows: width ? records.map(row => Array.from({ length: width }, (_, column) => row[column] ?? '')) : [['', ''], ['', '']],
  }
}
// Quotes only where a cell needs them; empty rows are left out.
export const csvOf = ({ rows, separator, mark = false, lineEnd = '\n' }) => (mark ? '\uFEFF' : '') + rows.filter(row => row.some(cell => cell.trim())).map(row => row.map(cell => cell.includes(separator) || /["\n]|^\s|\s$/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell).join(separator) + lineEnd).join('')
