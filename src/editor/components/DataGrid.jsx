import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'
import { fillCells, pastedCells } from '../insert.js'

// Enter goes to the next field of the same kind instead of sending the form.
export function enterMovesOn(event, selector, step = 1) {
  if (event.key !== 'Enter' || !event.target.matches(selector)) return
  const fields = [...event.currentTarget.querySelectorAll(selector)]
  const next = fields[fields.indexOf(event.target) + step]
  event.preventDefault()
  next?.focus()
}

// Cells to type into or paste from a spreadsheet; the first row names the columns.
export function DataGrid({ rows, example = [], onChange }) {
  const width = rows[0].length
  const set = (r, c, cells) => onChange(fillCells(rows, r, c, cells))
  const paste = (event, r, c) => {
    const cells = pastedCells(event.clipboardData.getData('text/plain'))
    if (cells) { event.preventDefault(); set(r, c, cells) }
  }
  return <>
    <div class="insert-grid" onKeyDown={event => enterMovesOn(event, 'input', width)}>
      <table><tbody>
        {rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}>
          <input type="text" class={r ? '' : 'is-name'} aria-label={r ? `Row ${r}, column ${c + 1}` : `Name of column ${c + 1}`} placeholder={example[r]?.[c] ?? ''} value={cell}
            onInput={event => set(r, c, [[event.currentTarget.value]])} onPaste={event => paste(event, r, c)} />
        </td>)}</tr>)}
      </tbody></table>
    </div>
    <div class="row insert-more">
      <button type="button" class="btn is-small" onClick={() => onChange([...rows, rows[0].map(() => '')])}><Icon name="add" size={13} />Row</button>
      <button type="button" class="btn is-small" onClick={() => onChange(rows.map(row => [...row, '']))}><Icon name="add" size={13} />Column</button>
    </div>
  </>
}
