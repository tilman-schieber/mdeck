import { h } from 'preact'
import { useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { fillCells, isTable, pastedCells } from '../insert.js'

// Enter goes to the next field of the same kind instead of sending the form.
export function enterMovesOn(event, selector, step = 1) {
  if (event.key !== 'Enter' || !event.target.matches(selector)) return
  const fields = [...event.currentTarget.querySelectorAll(selector)]
  const next = fields[fields.indexOf(event.target) + step]
  event.preventDefault()
  next?.focus()
}

// Spreadsheets copy their cells as a table in HTML, too.
const cellsIn = data => pastedCells(data.getData('text/plain'), { copied: /<table[\s>]/i.test(data.getData('text/html')) })

// A place to paste a whole table, which goes to `onTable`.
export function TablePaste({ onTable }) {
  const [error, setError] = useState(null)
  return <>
    <textarea class="table-paste" rows={1} value="" aria-label="Paste a table" title="Paste CSV, or cells copied from Excel or Google Sheets. They take the place of all the numbers." placeholder="Paste a table from Excel or CSV here"
      onInput={event => { event.currentTarget.value = '' }}
      onPaste={event => {
        event.preventDefault()
        const cells = cellsIn(event.clipboardData)
        if (!isTable(cells)) return setError('This is not a table. It needs a row with the names of the columns, and rows of values below.')
        setError(null)
        onTable(cells)
      }} />
    {error && <span class="error" role="alert">{error}</span>}
  </>
}

const RemoveButton = ({ label, onClick }) => <button type="button" class="grid-remove" title={label} aria-label={label} onClick={onClick}><Icon name="close" size={12} /></button>

// Cells to type into or paste from a spreadsheet; the first row names the
// columns. A table pasted into the first cell goes to `onTable`. A `fixed`
// one keeps its columns and does not grow. `onRemove(rows)` gets the table
// without a row or column, else `onChange` does.
export function DataGrid({ rows, example = [], fixed = false, onChange, onRemove = onChange, onTable }) {
  const width = rows[0].length
  const set = (r, c, cells) => onChange(fillCells(rows, r, c, cells))
  const paste = (event, r, c) => {
    const cells = cellsIn(event.clipboardData)
    if (!cells) return
    event.preventDefault()
    if (onTable && !r && !c && isTable(cells)) onTable(cells)
    else set(r, c, cells)
  }
  return <>
    <div class="insert-grid" onKeyDown={event => enterMovesOn(event, 'input', width)}>
      <table><tbody>
        {!fixed && width > 2 && <tr class="grid-tools">{rows[0].map((name, c) => <td key={c}><RemoveButton label={`Delete the column ${name || c + 1}`} onClick={() => onRemove(rows.map(row => row.filter((_, i) => i !== c)))} /></td>)}<td /></tr>}
        {rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}>
          <input type="text" class={r ? '' : 'is-name'} aria-label={r ? `Row ${r}, column ${c + 1}` : `Name of column ${c + 1}`} placeholder={example[r]?.[c] ?? ''} value={cell}
            onInput={event => set(r, c, [[event.currentTarget.value]])} onPaste={event => paste(event, r, c)} />
        </td>)}<td class="grid-tools">{r > 0 && rows.length > 2 && <RemoveButton label={`Delete the row ${row[0] || r}`} onClick={() => onRemove(rows.filter((_, i) => i !== r))} />}</td></tr>)}
      </tbody></table>
    </div>
    {!fixed && <div class="row insert-more">
      <button type="button" class="btn is-small" onClick={() => onChange([...rows, rows[0].map(() => '')])}><Icon name="add" size={13} />Row</button>
      <button type="button" class="btn is-small" onClick={() => onChange(rows.map(row => [...row, '']))}><Icon name="add" size={13} />Column</button>
    </div>}
  </>
}
