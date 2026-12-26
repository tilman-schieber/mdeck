import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { ID_RE } from '../extensions.js'
import { Icon } from '../../components/Icon.jsx'
import { LookThumbnail } from './LookThumbnail.jsx'
import { Field } from './Field.jsx'
import { Swatches } from './PalettePicker.jsx'
import { loadCatalogue } from '../api.js'

const KINDS = [['theme', 'Themes'], ['palette', 'Palettes']]

// The deck's own themes or palettes, to change; those installed for every
// deck; the built-in ones; and those to install from the theme repository.
// A new theme always starts as a copy; a palette can also start from
// readable plain colours. The pictures show the sample deck as `view` says:
// palettes in the preview's theme where it offers them, themes with its
// palette where they offer it, both in its light or dark.
export function ExtensionsPanel({ registry, view = {}, owner = "This deck's", selected, onSelect, onCreate, onInstall }) {
  const [kind, setKind] = useState(selected?.kind ?? 'theme')
  useEffect(() => { if (selected?.kind) setKind(selected.kind) }, [selected?.kind])
  const items = registry?.[`${kind}s`] ?? []
  const own = items.filter(item => item.source === 'local')
  const installed = items.filter(item => item.source === 'user')
  const builtIn = items.filter(item => item.source === 'built-in')
  const name = `${kind}s`
  const row = item => <li key={item.id} class={`extension-item${selected?.kind === kind && selected?.id === item.id ? ' is-selected' : ''}`}
    onClick={() => onSelect(kind, item.id)} tabIndex={0} onKeyDown={event => { if (event.key === 'Enter') onSelect(kind, item.id) }}>
    {kind === 'theme' && <LookThumbnail sample theme={item.id} palette={view.paletteFor?.(item.id) ?? ''} appearance={view.appearance} />}
    {kind === 'palette' && <LookThumbnail sample theme={view.themeFor?.(item.id) ?? ''} palette={item.id} appearance={view.appearance} />}
    <span><span class="title" style={{ display: 'block' }}>{item.title}</span><span class="layout">{item.id}</span></span>
  </li>
  return <aside class="editor-panel">
    <div class="editor-panel-head extensions-tabs">
      <div class="tabs">{KINDS.map(([id, label]) => <button key={id} class={kind === id ? 'is-active' : ''} onClick={() => setKind(id)}>{label}</button>)}</div>
    </div>
    <div class="panel-section-head">
      <p class="section-title">{owner} {name}</p>
      {kind === 'palette' && <button class="btn is-small is-icon" title="New palette" aria-label="New palette" onClick={() => onCreate(kind)}><Icon name="add" size={14} /></button>}
    </div>
    {own.length
      ? <ol class="extension-list">{own.map(row)}</ol>
      : <p class="panel-hint">None yet. Copy one below to start{kind === 'palette' ? ', or with + from plain colours' : ''}.</p>}
    {installed.length > 0 && <>
      <div class="panel-section-head"><p class="section-title">Installed for every deck</p></div>
      <ol class="extension-list">{installed.map(row)}</ol>
    </>}
    <div class="panel-section-head"><p class="section-title">Come with mdeck</p></div>
    <ol class="extension-list">{builtIn.map(row)}</ol>
    <OnlinePackages key="online" kind={kind} onInstall={onInstall} />
  </aside>
}

// Themes or palettes not available yet or in a newer version, and
// built-in ones that were removed. Loaded on request, since it needs the
// network. Installing makes one available to every deck; a theme brings its
// default palette along.
function OnlinePackages({ kind, onInstall }) {
  const [state, setState] = useState({ status: 'idle' })
  const [busy, setBusy] = useState(null)
  const load = () => {
    setState(prev => ({ ...prev, status: prev.catalogue ? 'ready' : 'loading' }))
    loadCatalogue().then(catalogue => setState({ status: 'ready', catalogue }), error => setState({ status: 'error', error: error.message }))
  }
  const install = async entry => {
    setBusy(entry.id)
    try { await onInstall(entry.kind, entry.id); load() } catch (error) { setState(prev => ({ ...prev, error: error.message })) }
    setBusy(null)
  }
  const head = <div class="panel-section-head"><p class="section-title">More to install</p></div>
  if (state.status !== 'ready') return <>{head}<div class="panel-hint">
    {state.status === 'loading' ? 'Loading…' : <button class="btn is-small" onClick={load}>Show what you can install</button>}
    {state.error && <p class="online-error">{state.error}</p>}
  </div></>
  const { catalogue } = state
  const entries = catalogue.entries.filter(entry => entry.kind === kind && (!entry.available || entry.installed))
  return <>{head}
    {state.error && <p class="panel-hint online-error">{state.error}</p>}
    {catalogue.offline && <p class="panel-hint">The theme repository could not be reached; showing what comes with mdeck.</p>}
    {!entries.length && <p class="panel-hint">Every {kind} there is, is installed.</p>}
    <ol class="extension-list">{entries.map(entry => <li key={entry.id} class="extension-item online-pack">
      {entry.preview && <div class="thumb"><img src={entry.preview} alt="" loading="lazy" /></div>}
      <span><span class="title" style={{ display: 'block' }}>{entry.title} <span class="muted">{entry.version}</span></span>
        <span class="online-meta">{entry.installed ? `here: ${entry.installed}` : entry.removed ? 'comes with mdeck, removed' : entry.author}{kind === 'theme' ? ` · with ${entry.palette}` : entry.theme ? ` · for ${entry.theme}` : ''}</span></span>
      <button class="btn is-small" disabled={busy === entry.id} onClick={() => install(entry)}>{busy === entry.id ? 'Installing…' : entry.installed ? 'Update' : 'Install'}</button>
    </li>)}</ol>
  </>
}

// What a new theme or palette begins with: a small slide in each theme, or the colors of each palette.
const StartFrom = ({ kind, options, value, onChange }) => <Field label="Start from">{kind === 'theme'
  ? <div class="theme-grid start-from" role="radiogroup" aria-label="Start from">{options.map(({ id, title, description }) => <button type="button" key={id} role="radio" aria-checked={id === value} title={description} class={`theme-choice${id === value ? ' is-active' : ''}`} onClick={() => onChange(id)}>
    <LookThumbnail theme={id} sample /><span class="theme-choice-name">{title}</span></button>)}</div>
  : <div class="palette-choices start-from" role="radiogroup" aria-label="Start from">{[{ id: '', title: 'Plain colors' }, ...options].map(({ id, title, light, dark }) => <button type="button" key={id} role="radio" aria-checked={id === value} onClick={() => onChange(id)}>
    <span class="palette-name">{title}</span><Swatches tokens={light ?? dark ?? {}} /></button>)}</div>}</Field>

export function NewExtensionDialog({ kind, registry, existing, onCreate, onClose, initial = null }) {
  const [id, setId] = useState(initial?.id ?? '')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [from, setFrom] = useState(initial?.from ?? '')
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const taken = existing.has(id)
  const valid = ID_RE.test(id) && !taken && title.trim() && (from || kind !== 'theme')
  const options = registry?.[`${kind}s`] ?? []
  return <div class="modal-scrim" onClick={onClose}>
    <div class="modal" onClick={event => event.stopPropagation()}>
      <h2>New {kind}</h2>
      <div class="form" style={{ padding: 0 }}>
        <div class="field"><label>Title</label><input type="text" value={title} autofocus onInput={e => { setTitle(e.currentTarget.value); if (!initial?.id) setId(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^[^a-z]+/, '')) }} /></div>
        <div class="field"><label>Id <span class="hint">folder name in extensions/</span></label><input type="text" value={id} onInput={e => setId(e.currentTarget.value)} />{id && !ID_RE.test(id) && <span class="error">Use lowercase letters, digits and hyphens, starting with a letter</span>}{taken && <span class="error">That id is already in use</span>}</div>
        <StartFrom kind={kind} options={options} value={from} onChange={setFrom} />
        <div class="row" style={{ display: 'flex', gap: '8px' }}>
          <button class="btn is-primary" disabled={!valid} onClick={() => onCreate({ kind, id, title: title.trim(), from: from || null })}>Create</button>
          <button class="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  </div>
}
