import { h } from 'preact'
import { useDialog } from '../useDialog.js'

// Which sheet of an Excel file a chart takes; each shows how its table begins.
export function SheetDialog({ file, sheets, onPick, onClose }) {
  const dialog = useDialog(onClose)
  return <div class="modal-scrim">
    <div ref={dialog} class="modal" role="dialog" aria-modal="true" aria-label="Choose a sheet">
      <h2>Which sheet of {file}?</h2>
      <div class="sheets">{sheets.map((sheet, i) => <button type="button" class="sheet-choice" key={i} onClick={() => onPick(sheet)}>
        <strong>{sheet.name}</strong><small>{sheet.rows.length - 1} {sheet.rows.length === 2 ? 'row' : 'rows'}</small>
        <table aria-hidden="true"><tbody>{sheet.rows.slice(0, 4).map((row, r) => <tr key={r}>{row.slice(0, 5).map((cell, c) => r ? <td key={c}>{cell}</td> : <th key={c}>{cell}</th>)}</tr>)}</tbody></table>
      </button>)}</div>
      <p class="hint-text">Its numbers are copied. After a change in Excel, choose the file again.</p>
      <div class="modal-actions"><button type="button" class="btn" onClick={onClose}>Cancel</button></div>
    </div>
  </div>
}
