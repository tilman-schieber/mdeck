import { h } from 'preact'
import { useState } from 'preact/hooks'
import { connect } from '../pollServer.js'

/**
 * Asks for an MDeck server and its server code; `onConnected(server)` once it
 * answers. `own` is the server that the talk names itself, `known` one to begin with.
 */
export function ServerForm({ own = null, known = null, onConnected, onClose }) {
  const [form, setForm] = useState(() => ({ address: own ?? known ?? '', key: '' }))
  const change = name => event => setForm({ ...form, [name]: event.currentTarget.value, error: null })
  const submit = async event => {
    event.preventDefault()
    setForm({ ...form, busy: true, error: null })
    try { onConnected(await connect(form.address, form.key)); setForm({ ...form, busy: false }) } catch (error) { setForm({ ...form, busy: false, error: error.message }) }
  }
  return <form class="server-form" onSubmit={submit}>
    <p class="hint-text">Ask whoever runs your MDeck server for its server code. It is kept in this browser and never goes into the talk.</p>
    {form.error && <p class="online-error" role="alert">{form.error}</p>}
    <label class="hint-text">Server address
      <input type="text" name="address" value={form.address} readOnly={!!own} required placeholder="https://slides.example.org" autocomplete="off" autocapitalize="off" spellcheck={false} onInput={change('address')} />
    </label>
    {own && <p class="hint-text">The talk names this server in its settings.</p>}
    <label class="hint-text">Server code
      <input name="key" type="password" value={form.key} required autocomplete="off" onInput={change('key')} />
    </label>
    <div class="polls-actions">
      <button class="btn is-small" disabled={form.busy}>{form.busy ? 'Connecting…' : 'Connect'}</button>
      {onClose && <button type="button" class="btn is-small" onClick={onClose}>Cancel</button>}
    </div>
  </form>
}
