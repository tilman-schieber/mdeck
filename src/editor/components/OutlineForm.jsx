import { h } from 'preact'
import { useMemo, useState } from 'preact/hooks'
import { outlineMarkdown, readOutline } from '../../core/outlineSlides.js'
import { InsertForm } from './InsertMenu.jsx'
import { Field } from './Field.jsx'

// Makes slides from a pasted outline and lists them before they are added.
// `onInsert(slides)` gets each slide's Markdown.
export function OutlineForm({ emptyDeck, onInsert, onClose }) {
  const [text, setText] = useState('')
  const outline = useMemo(() => readOutline(text), [text])
  const slides = outlineMarkdown(outline, { titleLayout: emptyDeck ? 'title' : 'chapter' })
  const names = [...(outline.title ? [[outline.title, emptyDeck ? 'title slide' : 'chapter divider']] : []),
    ...outline.slides.map(slide => [slide.title || 'No heading', slide.chapter ? 'chapter divider' : ''])]
  return <InsertForm title="Paste an outline" action={slides.length ? `Add ${slides.length} ${slides.length === 1 ? 'slide' : 'slides'}` : 'Add slides'} onClose={onClose} onInsert={onInsert}
    write={() => slides.length ? { text: slides } : { error: 'Paste or type an outline first.' }}>
    <Field label="Outline" hint="a line for each slide, with its points indented or as a list below it">
      <textarea class="outline-text" aria-label="Outline" rows={12} value={text} placeholder={'Our garden\n\nWhat grew well\n- Beans\n- Courgettes\n\nNext steps\n- Order seeds'} onInput={event => setText(event.currentTarget.value)} />
    </Field>
    {names.length > 0 && <ol class="outline-names" aria-label="Slides">{names.map(([name, kind], i) => <li key={i}>{name}{kind && <span class="muted"> · {kind}</span>}</li>)}</ol>}
  </InsertForm>
}
