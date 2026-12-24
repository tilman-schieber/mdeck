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

export function PollsMenu({ flush }) {
  const [form, setForm] = useState(null)
  const show = async () => {
    await flush()
    const own = ownServer()
    setForm({ own, address: own ?? pollServer() ?? '', key: '' })
  }
  const change = name => event => setForm({ ...form, [name]: event.currentTarget.value, error: null })
  const submit = async event => {
    event.preventDefault()
    setForm({ ...form, busy: true, error: null })
    try {
      const server = await connect(form.address, form.key)
      if (!form.own) keepServer(server)
      // The preview and its polls start again with the server.
      location.reload()
    } catch (error) { setForm({ ...form, busy: false, error: error.message }) }
  }
  const forget = () => { forgetKey(form.address); setForm({ ...form }) }
  const connected = form && form.address && hasKey(form.address)

  return <>
    <button class="btn is-small" onClick={show} title="Let the audience answer polls on their phones">Polls</button>
    {form && <div class="modal-scrim">
      <form class="modal polls-form" role="dialog" aria-modal="true" aria-label="Polls" onSubmit={submit}>
        <h2>Polls</h2>
        {connected
          ? <p class="hint-text">Polls run through {form.address.replace(/^https?:\/\//, '')}. In the presenter view, press J to show the join code.</p>
          : <>
            <p class="hint-text">Phones answer through an MDeck server. Ask whoever runs it for its server code. It is kept in this browser and never goes into the deck.</p>
            {form.error && <p class="online-error" role="alert">{form.error}</p>}
            <label class="hint-text">Server address
              <input type="text" name="address" value={form.address} readOnly={!!form.own} required placeholder="https://slides.example.org" autocomplete="off" autocapitalize="off" spellcheck={false} onInput={change('address')} />
            </label>
            {form.own && <p class="hint-text">The deck names this server in its settings.</p>}
            <label class="hint-text">Server code
              <input name="key" type="password" value={form.key} required autocomplete="off" onInput={change('key')} />
            </label>
          </>}
        <div class="polls-actions">
          {connected ? <button type="button" class="btn is-small" onClick={forget}>Forget the code</button> : <button class="btn is-small" disabled={form.busy}>{form.busy ? 'Connecting…' : 'Connect'}</button>}
          <button type="button" class="btn is-small" onClick={() => setForm(null)}>{connected ? 'Close' : 'Cancel'}</button>
        </div>
      </form>
    </div>}
  </>
}
