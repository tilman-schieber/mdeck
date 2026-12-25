import { h } from 'preact'
import { useState } from 'preact/hooks'
import { setRegion } from '../../core/editDeck.js'
import { Field } from './Field.jsx'
import { InsertForm } from './InsertForm.jsx'

const SLIDES = /^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/

/** The line that stands for the slides of another file. */
export const includeText = ({ file, slides }) => `:::include ${/\s/.test(file) ? `"${file}"` : file}${slides ? ` slides=${slides}` : ''}`

const problem = ({ file, slides }) => !file ? 'Name the file.' : slides && !SLIDES.test(slides) ? 'Write the slides as numbers, such as 3-7 or 1,4-6.' : null

function Fields({ file, slides, onChange }) {
  return <>
    <Field label="File" hint="beside this one, such as ./lectures/02-graphs.md"><input type="text" aria-label="File" value={file} placeholder="./other-talk.md" onInput={event => onChange({ file: event.currentTarget.value.trim().replace(/"/g, ''), slides })} /></Field>
    <Field label="Slides" hint="such as 3-7 or 1,4-6; empty: all of them"><input type="text" aria-label="Slides" value={slides} onInput={event => onChange({ file, slides: event.currentTarget.value.replace(/\s+/g, '') })} /></Field>
  </>
}

// The settings of a slide that stands for another file's slides.
export function IncludeForm({ slide, slideEdit }) {
  const [draft, setDraft] = useState({ file: slide.include.file, slides: slide.include.slides ?? '' })
  const error = problem(draft)
  return <>
    <p class="section-title">Slides from another file</p>
    <Fields {...draft} onChange={next => { setDraft(next); if (!problem(next)) slideEdit((deck, id) => setRegion(deck, id, 'body', includeText(next)), { group: 'include' }) }} />
    {error && <p class="insert-error" role="alert">{error}</p>}
    <p class="hint-text">Change these slides in their own file.</p>
  </>
}

/** Asks for the file of a new one; `onInsert` gets the slide. */
export function IncludeDialog({ onInsert, onClose }) {
  const [draft, setDraft] = useState({ file: '', slides: '' })
  return <InsertForm title="Slides from another file" onInsert={onInsert} onClose={onClose} write={() => problem(draft) ? { error: problem(draft) } : { text: `${includeText(draft)}\n` }}>
    <Fields {...draft} onChange={setDraft} />
    <p class="hint-text">They stay in their file: a change there shows here too.</p>
  </InsertForm>
}
