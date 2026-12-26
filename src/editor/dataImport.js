// Files of numbers from someone's computer, as charts read them.
import { csvOf, tableOf } from '../core/tableText.js'
import { parseDate, parseNumber } from '../core/csv.js'
import { isDataFile } from '../core/pictureNames.js'
import { isTable, plainNumber, withoutThousands } from './insert.js'

export const DATA_ACCEPT = '.csv,.tsv,.xlsx,.xlsm,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const EXCEL = /\.xls[xm]$/i, SPREADSHEET = /\.(?:xls[xm]?|ods|numbers)$/i
/** Whether a file has numbers for a chart, or is a spreadsheet that has to be saved as CSV first. */
export const holdsNumbers = ({ name }) => isDataFile(name) || SPREADSHEET.test(name)
/** The files of numbers in a drop; a spreadsheet's own too, to say what to do with it. */
export const dataFilesIn = transfer => [...(transfer?.files ?? [])].filter(holdsNumbers)

// Excel's plain “CSV” is not UTF-8 but the alphabet of Windows; its “Unicode Text” is UTF-16.
export function textOf(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}

/** The text a chart can read: without the thousands separators and the `sep=;` that spreadsheets write. */
export function readableData(bytes) {
  const text = textOf(bytes).replace(/^(\uFEFF?)sep=.\r?\n/i, '$1')
  const table = tableOf(text)
  if (!isTable(table.rows)) throw new Error('There is no table in this file. It needs a row with the names of the columns, and rows of values below.')
  const rows = withoutThousands(table.rows).map((row, r) => r ? row.map(plainNumber) : row)
  return JSON.stringify(rows) === JSON.stringify(table.rows) ? text : csvOf({ ...table, rows })
}

/** What a person took back; nobody has to hear of it. */
export const isCancelled = error => error?.name === 'AbortError'

// A sheet of an Excel file as CSV, named after it.
async function sheetOf(file, chooseSheet) {
  const { readXlsx } = await import('../import/xlsx.js')
  const sheets = await readXlsx(new Uint8Array(await file.arrayBuffer()))
  const sheet = sheets.length > 1 ? await chooseSheet(sheets, file.name) : sheets[0]
  if (!sheet) throw Object.assign(new Error('No sheet was chosen'), { name: 'AbortError' })
  const name = file.name.replace(/\.[^.]*$/, '')
  return new File([csvOf({ rows: sheet.rows, separator: ',' })], `${sheets.length > 1 ? `${name} ${sheet.name}` : name}.csv`, { type: 'text/csv' })
}

/**
 * The chosen file, written anew only where a chart could not read it. Of an
 * Excel file with several tables, `chooseSheet(sheets, name)` gives one, or
 * null for none.
 */
export async function dataFileFrom(file, { chooseSheet = sheets => sheets[0] } = {}) {
  if (EXCEL.test(file.name)) return sheetOf(file, chooseSheet)
  if (SPREADSHEET.test(file.name)) throw new Error('Charts read CSV and Excel files. Save the sheet as one of them (.csv or .xlsx) and choose that file.')
  if (!isDataFile(file.name)) throw new Error('Choose a file that ends in .csv, .tsv or .xlsx.')
  const bytes = new Uint8Array(await file.arrayBuffer()), text = readableData(bytes)
  const written = new TextEncoder().encode(text)
  return written.length === bytes.length && written.every((byte, i) => byte === bytes[i]) ? file : new File([written], file.name, { type: 'text/csv' })
}

/** How a table is best shown at first: over time as a line, else as bars, and as a table without numbers. */
export function showFor([, ...rows]) {
  if (!rows.some(row => row.slice(1).some(cell => parseNumber(cell)))) return 'table'
  const overTime = rows.length > 3 && rows.every(([first]) => /^(?:1[5-9]|20|21)\d\d$/.test(first) || parseDate(first) != null)
  return overTime ? 'line' : 'bar'
}
