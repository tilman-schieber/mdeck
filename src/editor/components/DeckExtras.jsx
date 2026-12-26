import { h } from 'preact'
import { useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { CALLOUT_LABELS, LABELS, labelSetFor } from '../../core/labels.js'
import { Field } from './Field.jsx'
import { PictureButton } from './Pictures.jsx'

// Parts of the talk's settings (DeckSettings.jsx). `patch(values,
// group)` writes them; `pickFile(file)` keeps a file beside the deck and
// returns its path.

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

/** The words mdeck itself puts on slides, on phones and in the reader view: its own, or others in their place. */
export function Words({ config, patch }) {
  const [query, setQuery] = useState('')
  const language = labelSetFor(config.lang)
  const groups = { callouts: ['Titles of boxes', CALLOUT_LABELS[language]], labels: ['On slides, phones and for readers', { ...LABELS.en, ...LABELS[language] }] }
  const change = (group, key, value) => {
    const next = { ...(config[group] ?? {}) }
    if (value) next[key] = value
    else delete next[key]
    patch({ [group]: Object.keys(next).length ? next : undefined }, `deck:${group}:${key}`)
  }
  const wanted = query.trim().toLowerCase()
  const shown = Object.entries(groups).map(([group, [title, words]]) => [group, title, Object.entries(words).filter(([key, word]) => typeof word === 'string' && (!wanted || `${word} ${config[group]?.[key] ?? ''}`.toLowerCase().includes(wanted)))])
  return <>
    <p class="hint-text">mdeck writes these by itself. Type over the ones you want to say differently.</p>
    <input type="search" aria-label="Look for a word" placeholder="Look for a word" value={query} onInput={event => setQuery(event.currentTarget.value)} />
    {shown.map(([group, title, words]) => words.length > 0 && <Field key={group} label={title}>
      <div class="words">{words.map(([key, word]) => <input type="text" key={key} aria-label={`Instead of ${word}`} title={word} placeholder={word} value={config[group]?.[key] ?? ''} onInput={event => change(group, key, event.currentTarget.value)} />)}</div>
    </Field>)}
  </>
}
