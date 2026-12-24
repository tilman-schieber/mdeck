import { h } from 'preact'
import { useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { DEFAULT_REACTIONS, reactionsProblem } from '../../core/reactions.js'
import { CALLOUT_LABELS, LABELS, labelSetFor } from '../../core/labels.js'
import { Field } from './Field.jsx'
import { PictureButton } from './Pictures.jsx'

// The rarer settings of a whole deck, for DeckSettings.jsx. `patch(values,
// group)` writes them; `pickFile(file)` keeps a file beside the deck and
// returns its path.

const Check = ({ label, checked, onChange }) => <label class="insert-check"><input type="checkbox" checked={checked} onChange={event => onChange(event.currentTarget.checked)} /> {label}</label>

/** A file of the deck: chosen, named and taken away. */
export function FileField({ label, hint, accept, choose, value, onChange, pickFile }) {
  const [error, setError] = useState(null)
  return <Field label={label} hint={hint} error={error}>
    <div class="row">
      <PictureButton accept={accept} class="is-small" onFiles={async files => { setError(null); try { onChange(await pickFile(files[0])) } catch (problem) { setError(problem.message) } }}>{value ? 'Replace' : choose}</PictureButton>
      <input type="text" aria-label={`Path of the file: ${label}`} value={value ?? ''} onInput={event => onChange(event.currentTarget.value.trim())} />
      {value && <button type="button" class="btn is-small is-icon" title="Remove" aria-label={`Remove: ${label}`} onClick={() => onChange('')}><Icon name="close" size={14} /></button>}
    </div>
  </Field>
}

const STYLES = [['', 'APA (Smith, 2020)'], ['harvard1', 'Harvard (Smith 2020)'], ['vancouver', 'Vancouver (1)']]
export function References({ config, patch, show, pickFile }) {
  const files = [config.bibliography ?? []].flat()
  const [error, setError] = useState(null)
  const write = next => patch({ bibliography: next.length > 1 ? next : next[0], ...(next.length ? {} : { csl: undefined, nocite: undefined }) })
  const keep = use => async chosen => { setError(null); try { use(await pickFile(chosen[0])) } catch (problem) { setError(problem.message) } }
  const style = config.csl ?? ''
  const all = Array.isArray(config.nocite) && config.nocite.includes('*')
  return <>
    <Field label="Reference files" hint="exported from Zotero or another reference manager: .bib, .json or .yml" error={error}>
      {files.map(file => <div class="row" key={file}><span>{file}</span><button type="button" class="btn is-small is-icon" title="Remove" aria-label={`Remove ${file}`} onClick={() => write(files.filter(other => other !== file))}><Icon name="close" size={14} /></button></div>)}
      <div><PictureButton accept=".bib,.json,.yml,.yaml" class="is-small" onFiles={keep(path => write([...files.filter(file => file !== path), path]))}><Icon name="add" size={13} />Choose a file</PictureButton></div>
    </Field>
    {files.length > 0 && <>
      <Field label="Style of the references">
        <div class="row">
          <select aria-label="Style of the references" value={style === 'apa' ? '' : style} onChange={event => patch({ csl: event.currentTarget.value || undefined })}>
            {STYLES.map(([id, title]) => <option key={id} value={id}>{title}</option>)}{!['apa', ...STYLES.map(([id]) => id)].includes(style) && <option value={style}>{style}</option>}
          </select>
          <PictureButton accept=".csl" class="is-small" onFiles={keep(csl => patch({ csl }))}>Another (.csl)</PictureButton>
        </div>
      </Field>
      <Check label="Full references at the bottom of each slide" checked={config.show?.citations !== false} onChange={on => show('citations', on ? '' : false)} />
      <Check label="List every work of the file, cited or not" checked={all} onChange={on => patch({ nocite: on ? ['*'] : undefined })} />
    </>}
  </>
}

/** For the phones of the audience and for readers. */
export function Audience({ config, patch }) {
  const { reactions } = config
  const written = Array.isArray(reactions) ? reactions.map(String) : DEFAULT_REACTIONS
  const [draft, setDraft] = useState(written.join(' '))
  const problem = reactions ? reactionsProblem(reactions) : null
  const inside = (name, key, value) => {
    const next = { ...(config[name] ?? {}) }
    if (value === undefined || value === '') delete next[key]
    else next[key] = value
    patch({ [name]: Object.keys(next).length ? next : undefined }, `deck:${name}:${key}`)
  }
  return <>
    <Check label="Reactions: people can send you an emoji" checked={!!reactions} onChange={on => patch({ reactions: on ? true : undefined })} />
    {reactions && <Field label="Which ones" hint="up to eight emoji or words, with spaces between" error={problem}>
      <input type="text" aria-label="Which reactions" value={draft} onInput={event => { setDraft(event.currentTarget.value); const list = event.currentTarget.value.split(/\s+/).filter(Boolean); patch({ reactions: !list.length || list.join() === DEFAULT_REACTIONS.join() ? true : list }, 'deck:reactions') }} /></Field>}
    <Field label="Code to join" hint="4 to 8 digits; empty: mdeck picks one"><input type="text" inputMode="numeric" aria-label="Code to join" value={config.session?.code ?? ''} onInput={event => inside('session', 'code', event.currentTarget.value.trim())} /></Field>
    <Field label="Server for the phones" hint="your own, if you run one"><input type="url" aria-label="Server for the phones" value={config.server ?? ''} placeholder="https://" onInput={event => patch({ server: event.currentTarget.value.trim() || undefined }, 'deck:server')} /></Field>
    <Check label="Readers can switch between light and dark" checked={config.reader?.themes !== false} onChange={on => inside('reader', 'themes', on ? undefined : false)} />
    <Check label="Readers see the speaker notes" checked={config.reader?.notes === true} onChange={on => inside('reader', 'notes', on ? true : undefined)} />
  </>
}

/** The words mdeck itself puts on slides, on phones and in the reader view. */
export function Words({ config, patch }) {
  const language = labelSetFor(config.lang)
  const names = { callouts: CALLOUT_LABELS[language], labels: { ...LABELS.en, ...LABELS[language] } }
  const change = (group, key, value) => {
    const next = { ...(config[group] ?? {}) }
    if (value == null) delete next[key]
    else next[key] = value
    patch({ [group]: Object.keys(next).length ? next : undefined }, `deck:${group}:${key}`)
  }
  const [open, setOpen] = useState(() => ['callouts', 'labels'].flatMap(group => Object.keys(config[group] ?? {}).map(key => [group, key])))
  const add = event => {
    const [group, key] = event.currentTarget.value.split('|')
    event.currentTarget.value = ''
    if (key) setOpen([...open, [group, key]])
  }
  const has = (group, key) => open.some(other => other[0] === group && other[1] === key)
  return <Field label="Other words" hint="instead of the ones mdeck puts on slides, phones and in the reader view">
    {open.map(([group, key]) => <div class="word-row" key={`${group}|${key}`}><span class="muted">{names[group][key] ?? key}</span>
      <input type="text" aria-label={`Instead of ${names[group][key] ?? key}`} value={config[group]?.[key] ?? ''} onInput={event => change(group, key, event.currentTarget.value || null)} />
      <button type="button" class="btn is-small is-icon" title="Back to the default" aria-label={`Back to ${names[group][key] ?? key}`} onClick={() => { change(group, key, null); setOpen(open.filter(other => !(other[0] === group && other[1] === key))) }}><Icon name="close" size={14} /></button></div>)}
    <select aria-label="Replace a word" value="" onChange={add}><option value="">Replace a word…</option>
      {Object.entries({ callouts: 'Titles of boxes', labels: 'Everything else' }).map(([group, title]) => <optgroup key={group} label={title}>{Object.entries(names[group]).filter(([key]) => !has(group, key)).map(([key, word]) => <option key={key} value={`${group}|${key}`}>{word}</option>)}</optgroup>)}
    </select>
  </Field>
}
