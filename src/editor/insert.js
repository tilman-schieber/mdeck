// Polls and tables of numbers as text, for an imported talk and the editor's forms: polls and data as they are written by hand
// (docs/site/content/audience.md and data.md), so they can be changed there.
import { parseNumber, recordsOf } from '../core/csv.js'
import { buildDataset, unmetNeeds } from '../core/dataset.js'

const attribute = text => String(text).trim().replace(/\s+/g, ' ').replace(/&/g, '&amp;').replace(/"/g, '&quot;')

// A room name from the question that no other question of the deck has.
export function roomFor(text, taken = []) {
  const base = String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32).replace(/^-+|-+$/g, '') || 'poll'
  for (let n = 1; ; n++) {
    const room = n === 1 ? base : `${base}-${n}`
    if (!taken.includes(room)) return room
  }
}

// `answers` are [{ text, right }]; empty ones are left out. Returns
// { text } or { error }.
export function pollText({ question = '', answers, multiple = false, room }) {
  const filled = answers.map(({ text, right }) => ({ text: text.trim(), right })).filter(answer => answer.text)
  if (filled.length < 2) return { error: 'Write at least two answers.' }
  if (new Set(filled.map(answer => answer.text)).size < filled.length) return { error: 'Two answers are the same.' }
  const marked = filled.some(answer => answer.right)
  const asked = question.trim() ? ` question="${attribute(question)}"` : ''
  return { text: [
    `<poll room="${room}"${asked}${multiple ? ' multiple' : ''}>`, '',
    ...filled.map(({ text, right }) => `- ${marked ? `[${right ? 'x' : ' '}] ` : ''}${text}`), '',
    '</poll>',
  ].join('\n') }
}

// The cells of a grid without its empty rows and columns.
export function filledCells(rows) {
  const kept = rows.map(row => row.map(cell => cell.trim())).filter(row => row.some(Boolean))
  const columns = (kept[0] ?? []).map((_, column) => column).filter(column => kept.some(row => row[column]))
  return kept.map(row => columns.map(column => row[column] ?? ''))
}

const quoted = cell => /[",;\t]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell

const NEEDS = { bar: ['A bar chart', { numbers: 1, rows: 40 }], line: ['A line chart', { numbers: 1 }], stat: ['Key figures', { numbers: 1, rows: 4 }] }

// A <data> tag showing the grid, whose first row names the columns.
export function dataText({ show, title = '', rows }) {
  const cells = filledCells(rows)
  if (cells.length < 2) return { error: 'Fill in the names of the columns and at least one row.' }
  const csv = cells.map(row => row.map(quoted).join(', ')).join('\n')
  const dataset = buildDataset(csv)
  const problem = dataset.problems.find(problem => problem.severity === 'error')?.message ?? (NEEDS[show] && unmetNeeds(dataset, NEEDS[show][1], NEEDS[show][0])[0])
  if (problem) return { error: `${problem}.` }
  const named = title.trim() ? ` title="${attribute(title)}"` : ''
  return { text: `<data show="${show}"${named}>\n${csv}\n</data>` }
}

// 1'234 and 1,234,567 can only be thousands, and are written without the
// separators, which the slides' own language puts back in charts.
export function plainNumber(cell) {
  const text = cell.trim()
  const plain = /^[+-]?\d{1,3}(?:['’]\d{3})+(?:[.,]\d+)?%?$/.test(text) ? text.replace(/['’]/g, '')
    : /^[+-]?\d{1,3}(?:(?:,\d{3}){2,}(?:\.\d+)?|,\d{3}\.\d+)%?$/.test(text) ? text.replace(/,/g, '') : null
  return plain != null && parseNumber(plain) ? plain : cell
}

// 1,234 is read as 1.234; the first such cell, to say so.
export const unclearNumber = rows => rows.slice(1).flat().find(cell => /^[+-]?[1-9]\d{0,2},\d{3}$/.test(cell.trim())) ?? null

// Cells copied from a spreadsheet or CSV (with tabs, semicolons or commas), all
// rows equally long, or null for text that belongs in one cell. `copied`: the
// text is a spreadsheet's own copy, in which only tabs part the cells.
export function pastedCells(text, { copied = false } = {}) {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^sep=.\n/i, '').replace(/^\n+|\n+$/g, '')
  if (!/[\t\n]/.test(source)) return null
  const read = separator => recordsOf(source, separator).records
  let cells = source.includes('\t') || copied ? read('\t') : null
  // A column of numbers with decimal commas is not two columns.
  const numbers = source.split('\n').every(line => !line.trim() || parseNumber(line))
  if (!cells && !numbers) cells = [';', ','].map(read).find(rows => rows[0]?.length > 1 && rows.slice(1).some(row => row.slice(1).some(Boolean)))
  cells ??= read('\t')
  if (!cells.length) return null
  const width = Math.max(...cells.map(row => row.length))
  return withoutThousands(cells.map(row => Array.from({ length: width }, (_, column) => row[column] ?? '')))
}

/** Whether pasted cells are a table of their own, with names and rows. */
export const isTable = cells => cells?.length > 1 && cells[0].length > 1

// 1.234 and 1,234 say what they mean beside other numbers of the same table:
// 1.234,50 or 7,5 has a decimal comma, 1,234.50 or 7.5 a decimal point.
export function withoutThousands(cells) {
  const all = cells.slice(1).flat().map(cell => cell.trim())
  const comma = all.some(cell => /^[+-]?(?:\d+,(?:\d{1,2}|\d{4,})|\d{1,3}(?:\.\d{3})+,\d+|\d{1,3}(?:\.\d{3}){2})\s*%?$/.test(cell))
  const point = all.some(cell => /^[+-]?(?:\d+\.(?:\d{1,2}|\d{4,})|\d{1,3}(?:,\d{3})+\.\d+|\d{1,3}(?:,\d{3}){2,})\s*%?$/.test(cell))
  if (comma === point) return cells
  const [thousands, separator] = comma ? [/^[+-]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?\s*%?$/, /\./g] : [/^[+-]?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?\s*%?$/, /,/g]
  return cells.map((row, r) => r ? row.map(cell => thousands.test(cell.trim()) ? cell.replace(separator, '') : cell) : row)
}

// The grid with `cells` put in from row and column on, larger when needed.
export function fillCells(rows, row, column, cells) {
  const width = Math.max(rows[0].length, column + Math.max(...cells.map(line => line.length)))
  const height = Math.max(rows.length, row + cells.length)
  return Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => cells[r - row]?.[c - column] ?? rows[r]?.[c] ?? ''))
}
