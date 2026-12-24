// Data (.csv, .tsv) as rows of cells and back; the first row has the names.
import { parseCsv } from '../src/core/csv.js'

export function tableOf(text) {
  const { header, rows, separator } = parseCsv(text)
  return { separator, rows: header.length ? [header, ...rows] : [['', ''], ['', '']] }
}
// Quotes only where a cell needs them; empty rows are left out.
export const csvOf = ({ rows, separator }) => `${rows.filter(row => row.some(cell => cell.trim())).map(row => row.map(cell => cell.includes(separator) || /["\n]|^\s|\s$/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell).join(separator)).join('\n')}\n`
