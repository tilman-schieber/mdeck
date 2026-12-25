import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'

// A dialog that asks for something and puts it into the deck.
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
