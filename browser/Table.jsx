// A file of data (.csv, .tsv) as a table to type into.
export function Table({ value: { rows, separator }, onChange }) {
  const change = rows => onChange({ rows, separator })
  const width = rows[0].length
  const set = (at, column, text) => change(rows.map((row, i) => i === at ? row.map((cell, j) => j === column ? text : cell) : row))
  // Cells copied from a spreadsheet arrive separated by tabs.
  const paste = (at, column) => event => {
    const text = event.clipboardData?.getData('text/plain') ?? ''
    if (!/[\t\n]/.test(text.trim())) return
    event.preventDefault()
    const cells = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map(line => line.split('\t'))
    const wide = Math.max(width, ...cells.map(row => column + row.length))
    const next = Array.from({ length: Math.max(rows.length, at + cells.length) }, (_, i) => Array.from({ length: wide }, (_, j) => rows[i]?.[j] ?? ''))
    cells.forEach((row, i) => row.forEach((cell, j) => { next[at + i][column + j] = cell }))
    change(next)
  }
  return <>
    <div class="insert-grid files-table"><table>{rows.map((row, i) => <tr key={i}>
      {row.map((cell, j) => <td key={j}><input type="text" class={i === 0 ? 'is-name' : ''} aria-label={i === 0 ? `Name of column ${j + 1}` : `Row ${i}, ${rows[0][j] || `column ${j + 1}`}`} value={cell} onInput={event => set(i, j, event.currentTarget.value)} onPaste={paste(i, j)} /></td>)}
      <td>{i > 0 && <button type="button" class="btn is-small" aria-label={`Delete row ${i}`} onClick={() => change(rows.filter((_, at) => at !== i))}>×</button>}</td>
    </tr>)}
    <tr>{width > 1 && rows[0].map((name, j) => <td key={j}><button type="button" class="btn is-small" aria-label={`Delete column ${name || j + 1}`} onClick={() => change(rows.map(row => row.filter((_, at) => at !== j)))}>×</button></td>)}</tr></table></div>
    <div class="polls-actions">
      <button type="button" class="btn is-small" onClick={() => change([...rows, rows[0].map(() => '')])}>Add a row</button>
      <button type="button" class="btn is-small" onClick={() => change(rows.map(row => [...row, '']))}>Add a column</button>
      <span class="hint-text">Cells copied from a spreadsheet can be pasted.</span>
    </div>
  </>
}
