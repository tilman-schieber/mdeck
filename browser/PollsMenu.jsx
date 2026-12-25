// Asks for the MDeck server that polls go through, and its server code.
import { useState } from 'preact/hooks'
import { parseSlides } from '../src/core/parseSlides.js'
import { store } from './deck.js'
import { connect, forgetKey, hasKey, keepServer, pollServer } from './live.js'

export const deckServer = () => ownServer() ?? pollServer()
const ownServer = () => {
  const { server } = parseSlides(store.read().source).deckConfig
  return typeof server === 'string' ? server.replace(/\/+$/, '') : null
}

/** Asks for the server and its code; `onConnected(server)` once it answers. */
export function ServerForm({ onConnected, onClose }) {
  const own = ownServer()
  const [form, setForm] = useState(() => ({ address: own ?? pollServer() ?? '', key: '' }))
  const change = name => event => setForm({ ...form, [name]: event.currentTarget.value, error: null })
  const submit = async event => {
    event.preventDefault()
    setForm({ ...form, busy: true, error: null })
    try {
      const server = await connect(form.address, form.key)
      if (!own) keepServer(server)
      onConnected(server)
    } catch (error) { setForm({ ...form, busy: false, error: error.message }) }
  }
  return <form class="server-form" onSubmit={submit}>
    <p class="hint-text">This needs an MDeck server. Ask whoever runs it for its server code. It is kept in this browser and never goes into the talk.</p>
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

export function PollsMenu({ flush, commands }) {
  const [address, setAddress] = useState(null)
  commands.current.polls = async () => { await flush(); setAddress(deckServer() ?? '') }
  if (address == null) return null
  const close = () => setAddress(null)
  return <div class="modal-scrim">
    <div class="modal polls-form" role="dialog" aria-modal="true" aria-label="Phones and polls">
      <h2>Phones and polls</h2>
      {address && hasKey(address)
        ? <>
          <p class="hint-text">Phones answer through {address.replace(/^https?:\/\//, '')}. In the presenter view, press J to show the join code.</p>
          <div class="polls-actions"><button type="button" class="btn is-small" onClick={() => { forgetKey(address); close() }}>Forget the code</button><button type="button" class="btn is-small" onClick={close}>Close</button></div>
        </>
        // The preview and its polls start again with the server.
        : <ServerForm onConnected={() => location.reload()} onClose={close} />}
    </div>
  </div>
}
