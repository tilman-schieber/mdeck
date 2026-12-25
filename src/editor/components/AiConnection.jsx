import { h } from 'preact'
import { useState } from 'preact/hooks'
import { PRESETS, isLocal, presetOf } from '../../ai/connections.js'
import { keyPlace, needsOrigins } from '../../ai/client.js'
import { Field } from './Field.jsx'

// What a service on the person's computer has to be told before a page from the web may use it.
function OriginsHint({ preset }) {
  if (!needsOrigins || isLocal(location.origin)) return null
  if (preset.id === 'ollama') return <p class="hint-text">Ollama answers this page only once it knows its address. Set <code>OLLAMA_ORIGINS={location.origin}</code> for Ollama and start it again.</p>
  return preset.id === 'lmstudio' ? <p class="hint-text">In LM Studio, turn on the server and “Enable CORS” in its settings.</p> : null
}

/** A new connection, or a saved one to change; `onDone` once it works. */
export function ConnectionForm({ connection = null, first = false, onSave, onDone, onCancel, onRemove }) {
  const [preset, setPreset] = useState(() => presetOf(connection?.preset) ?? PRESETS[0])
  const [address, setAddress] = useState(connection?.address ?? preset.address)
  const [key, setKey] = useState('')
  const [id, setId] = useState(connection?.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const choose = next => { setPreset(next); setAddress(next.address); setKey(''); setError(null) }
  const submit = async event => {
    event.preventDefault()
    setBusy(true); setError(null)
    try {
      const saved = await onSave({ ...(id ? { id } : {}), preset: preset.id, kind: preset.kind, address, name: preset.other ? '' : preset.name, ...(key.trim() ? { key } : {}) }, found => setId(found.id))
      onDone(saved)
    } catch (caught) { setError(caught.message); setBusy(false) }
  }
  const needsKey = !preset.local && !preset.other && !(connection?.hasKey && connection.preset === preset.id)
  return <form class="form ai-connection" onSubmit={submit}>
    {first && <p class="ai-lead">Describe what you want and look at each change before it goes into your talk. For this, mdeck uses an AI service of your choice.</p>}
    <Field label="Service">
      <div class="ai-services" role="group" aria-label="Service">
        {PRESETS.map(item => <button key={item.id} type="button" class={`btn is-small${item === preset ? ' is-primary' : ''}`} aria-pressed={item === preset} onClick={() => choose(item)}>{item.name}</button>)}
      </div>
    </Field>
    {(preset.local || preset.other) && <Field label="Address" hint={preset.other ? 'of any service that speaks OpenAI’s format, such as https://api.example.com/v1' : null}>
      <input type="text" name="address" aria-label="Address" value={address} required spellcheck={false} autocapitalize="off" onInput={event => setAddress(event.currentTarget.value)} />
    </Field>}
    {!preset.local && <Field label="API key" hint={<>{preset.keys && <><a href={preset.keys} target="_blank" rel="noopener">Get a key</a>{preset.id === 'anthropic' ? '. A Claude subscription does not include one. ' : '. '}</>}It is kept {keyPlace} and only sent to this service.</>}>
      <input type="password" name="key" aria-label="API key" value={key} required={needsKey} autocomplete="off" placeholder={connection?.hasKey && !needsKey ? 'saved; leave empty to keep it' : ''} onInput={event => setKey(event.currentTarget.value)} />
    </Field>}
    <OriginsHint preset={preset} />
    {error && <p class="insert-error" role="alert">{error}</p>}
    <div class="row">
      <button type="submit" class="btn is-primary" disabled={busy}>{busy ? 'Trying it…' : 'Connect'}</button>
      {onCancel && <button type="button" class="btn" onClick={onCancel}>Cancel</button>}
      {onRemove && connection && <button type="button" class="btn" onClick={() => onRemove(connection.id)}>Remove</button>}
    </div>
  </form>
}
