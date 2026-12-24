import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { dataText, fillCells, pastedCells, plainNumber, pollText, roomFor, unclearNumber } from '../insert.js'
import { Field } from './Field.jsx'

const ITEMS = [['poll', 'Poll', 'join'], ['chart', 'Chart', 'chart'], ['table', 'Table', 'table']]

// A menu of things that would otherwise be written as a tag. Each opens a
// form; `onInsert(text)` gets what it wrote. `takenRooms()` are the names of
// the questions the deck has.
export function InsertMenu({ onInsert, takenRooms }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(null)
  const menu = useRef(null)
  useEffect(() => {
    if (!open) return
    const away = event => { if (!menu.current?.contains(event.target)) setOpen(false) }
    const key = event => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key) }
  }, [open])
  const close = () => setForm(null)
  const insert = text => { close(); onInsert(text) }
  return <div class="insert-menu" ref={menu}>
    <button type="button" class="btn is-small" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="add" size={14} />Insert<Icon name="dropdown" size={13} /></button>
    {open && <div class="insert-list" role="menu">
      {ITEMS.map(([id, title, icon]) => <button type="button" role="menuitem" key={id} onClick={() => { setOpen(false); setForm(id) }}><Icon name={icon} size={15} />{title}</button>)}
    </div>}
    {form === 'poll' && <PollForm onClose={close} onInsert={insert} takenRooms={takenRooms} />}
    {form === 'chart' && <DataForm chart onClose={close} onInsert={insert} />}
    {form === 'table' && <DataForm onClose={close} onInsert={insert} />}
  </div>
}

// `write()` returns { text } or { error }. A click beside the form does not
// close it, so that nothing typed is lost.
export function InsertForm({ title, action = 'Insert', write, onInsert, onClose, children }) {
  const [error, setError] = useState(null)
  const form = useRef(null)
  useEffect(() => {
    form.current.querySelector('input, select, textarea')?.focus()
    // Wherever the focus is, also after a click beside the form.
    const key = event => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])
  const submit = event => {
    event.preventDefault()
    const { text, error } = write()
    if (error) setError(error)
    else onInsert(text)
  }
  // Keys stay here: undo is the text field's own, not the deck's.
  return <div class="modal-scrim" onKeyDown={event => event.stopPropagation()}>
    <form class="modal insert-form" role="dialog" aria-modal="true" aria-label={title} ref={form} onSubmit={submit} onInput={() => setError(null)} onPaste={() => setError(null)}>
      <h2>{title}</h2>
      {children}
      {error && <p class="insert-error" role="alert">{error}</p>}
      <div class="insert-actions"><button type="button" class="btn" onClick={onClose}>Cancel</button><button class="btn is-primary">{action}</button></div>
    </form>
  </div>
}

// Enter goes to the next field of the same kind instead of sending the form.
function enterMovesOn(event, selector, step = 1) {
  if (event.key !== 'Enter' || !event.target.matches(selector)) return
  const fields = [...event.currentTarget.querySelectorAll(selector)]
  const next = fields[fields.indexOf(event.target) + step]
  event.preventDefault()
  next?.focus()
}

const EMPTY = { text: '', right: false }

function PollForm({ onInsert, onClose, takenRooms }) {
  const [question, setQuestion] = useState('')
  const [answers, setAnswers] = useState([EMPTY, EMPTY, EMPTY])
  const [multiple, setMultiple] = useState(false)
  const change = (index, patch) => {
    const next = answers.map((answer, i) => i === index ? { ...answer, ...patch } : answer)
    // There is always an empty line for one more answer.
    setAnswers(next.at(-1).text ? [...next, EMPTY] : next)
  }
  return <InsertForm title="Insert a poll" onInsert={onInsert} onClose={onClose} write={() => pollText({ question, answers, multiple, room: roomFor(question, takenRooms()) })}>
    <Field label="Question" hint="leave empty to use the slide's heading"><input type="text" aria-label="Question" value={question} onInput={event => setQuestion(event.currentTarget.value)} /></Field>
    <Field label="Answers" hint="tick the right ones, if there are any">
      <div class="insert-answers" onKeyDown={event => enterMovesOn(event, 'input[type=text]')}>
        {answers.map((answer, i) => <div class="row" key={i}>
          <input type="text" aria-label={`Answer ${i + 1}`} value={answer.text} onInput={event => change(i, { text: event.currentTarget.value })} />
          <input type="checkbox" aria-label={`Answer ${i + 1} is right`} title="This answer is right" checked={answer.right} onChange={event => change(i, { right: event.currentTarget.checked })} />
        </div>)}
      </div>
    </Field>
    <label class="insert-check"><input type="checkbox" checked={multiple} onChange={event => setMultiple(event.currentTarget.checked)} /> People may pick several answers</label>
    <p class="hint-text">People answer on their phones. For that, start the talk with <code>mdeck run --network</code>.</p>
  </InsertForm>
}

const CHARTS = [['bar', 'Bars, to compare amounts'], ['line', 'Lines, for change over time'], ['stat', 'Key figures, up to four large numbers']]
const EXAMPLES = { chart: [['Year', 'Students'], ['2025', '148'], ['2026', '203']], table: [['Name', 'Room'], ['Anna', '12'], ['Ben', '14']] }

function DataForm({ chart = false, onInsert, onClose }) {
  const [show, setShow] = useState(chart ? 'bar' : 'table')
  const [title, setTitle] = useState('')
  const [rows, setRows] = useState(() => Array.from({ length: 4 }, () => ['', '']))
  const width = rows[0].length
  const example = EXAMPLES[chart ? 'chart' : 'table']
  const set = (r, c, cells) => setRows(fillCells(rows, r, c, cells))
  const written = rows.map((row, r) => r ? row.map(plainNumber) : row)
  const unclear = unclearNumber(written)
  const paste = (event, r, c) => {
    const cells = pastedCells(event.clipboardData.getData('text/plain'))
    if (cells) { event.preventDefault(); set(r, c, cells) }
  }
  return <InsertForm title={chart ? 'Insert a chart' : 'Insert a table'} onInsert={onInsert} onClose={onClose} write={() => dataText({ show, title, rows: written })}>
    {chart && <Field label="Show as"><select aria-label="Show as" value={show} onChange={event => setShow(event.currentTarget.value)}>{CHARTS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></Field>}
    <Field label="Title" hint="optional"><input type="text" aria-label="Title" value={title} onInput={event => setTitle(event.currentTarget.value)} /></Field>
    <Field label={chart ? 'Numbers' : 'Cells'} hint="the first row names the columns; you can paste cells from a spreadsheet">
      <div class="insert-grid" onKeyDown={event => enterMovesOn(event, 'input', width)}>
        <table>
          {rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}>
            <input type="text" class={r ? '' : 'is-name'} aria-label={r ? `Row ${r}, column ${c + 1}` : `Name of column ${c + 1}`} placeholder={example[r]?.[c] ?? ''} value={cell}
              onInput={event => set(r, c, [[event.currentTarget.value]])} onPaste={event => paste(event, r, c)} />
          </td>)}</tr>)}
        </table>
      </div>
    </Field>
    <div class="row insert-more">
      <button type="button" class="btn is-small" onClick={() => setRows([...rows, rows[0].map(() => '')])}><Icon name="add" size={13} />Row</button>
      <button type="button" class="btn is-small" onClick={() => setRows(rows.map(row => [...row, '']))}><Icon name="add" size={13} />Column</button>
    </div>
    {chart && unclear && <p class="note">{unclear} is read as {unclear.replace(',', '.')}, with a decimal comma. If you mean thousands, write {unclear.replace(',', '')}.</p>}
  </InsertForm>
}
