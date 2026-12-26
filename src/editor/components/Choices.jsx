import { h } from 'preact'
import { useRef } from 'preact/hooks'
import { Field } from './Field.jsx'

// One of a few things, each shown as what it does: a drawing (choicePictures.jsx)
// over its name. `options`: [{ id, title, picture?, text?, hint? }]; without a
// drawing, `text` stands large in its place, or the name is all there is.
export function Choices({ label, hint, error, options, value, onChange, columns = 3 }) {
  const list = useRef(null)
  const now = options.find(option => option.id === value)
  const keys = event => {
    const at = options.indexOf(now)
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1 }[event.key]
    if (to == null) return
    event.preventDefault()
    const next = (to + options.length) % options.length
    onChange(options[next].id)
    list.current.children[next].focus()
  }
  return <Field label={label} hint={now?.hint ?? hint} error={error}>
    <div class="choices" role="radiogroup" aria-label={label} ref={list} style={{ '--choice-columns': columns }} onKeyDown={keys}>
      {options.map((option, i) => <button type="button" role="radio" key={option.id} aria-checked={option === now} tabIndex={option === now || (!now && !i) ? 0 : -1} title={option.hint}
        class={`choice${option.picture || option.text ? '' : ' is-word'}`} onClick={() => onChange(option.id)}>
        {option.picture ?? (option.text && <span class="choice-text" aria-hidden="true">{option.text}</span>)}
        <span class="choice-name">{option.title}</span>
      </button>)}
    </div>
  </Field>
}

/** On or off. */
export const Check = ({ label, checked, onChange }) => <label class="insert-check"><input type="checkbox" role="switch" checked={checked} onChange={event => onChange(event.currentTarget.checked)} /> <span>{label}</span></label>
