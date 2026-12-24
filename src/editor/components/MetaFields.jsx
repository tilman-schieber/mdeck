import { h } from 'preact'
import { useState } from 'preact/hooks'
import { setSlideMeta, setSlideNotes } from '../../core/editDeck.js'
import { Field, TextArea, NumberInput } from './Field.jsx'
import { normalMode } from '../../runtime/hotspots.js'

const MORE = [['title', 'Name in the outline', 'for a slide without a heading'], ['section', 'Section', 'shown in the header, also on the slides after this one'], ['number', 'Chapter number', ''], ['part', 'Part', 'on chapter slides; also the section of the slides after it'], ['label', 'Word for "Chapter"', ''], ['description', 'Chapter description', ''], ['eyebrow', 'Line above the heading', 'on big statements'], ['attribution', 'Who said it', 'on big statements']]

export function MetaFields({ slide, slideEdit }) {
  const meta = slide.authoredMeta
  // Open where something in it is set, as the slide was selected: clearing a field must not close it.
  const [open] = useState(() => ['hotspots', 'time', ...MORE.map(([key]) => key)].some(key => meta[key] != null))
  const set = (key, raw, numeric) => {
    const value = raw === '' ? undefined : numeric && Number.isFinite(Number(raw)) ? Number(raw) : raw
    slideEdit((deck, id) => setSlideMeta(deck, id, { [key]: value }), { group: `meta:${key}` })
  }
  const text = (key, numeric = false) => numeric
    ? <NumberInput value={meta[key] ?? ''} onChange={raw => set(key, raw, true)} />
    : <input type="text" value={meta[key] ?? ''} onInput={event => set(key, event.currentTarget.value, false)} />
  return <>
    <Field label="Speaker notes"><TextArea rows={4} value={slide.meta.notes ?? ''} onInput={value => slideEdit((deck, id) => setSlideNotes(deck, id, value), { group: 'notes' })} /></Field>
    <details class="more" open={open}>
      <summary>More</summary>
      <div class="form">
        <Field label="Slide id" hint="stable anchor and link target">{text('id')}</Field>
        <Field label="Hotspots" hint="number keys zoom in on this slide's parts while presenting; default: the deck's setting">
          <select value={normalMode(meta.hotspots) ?? ''} onChange={event => {
            const value = event.currentTarget.value
            slideEdit((deck, id) => setSlideMeta(deck, id, { hotspots: value === '' ? undefined : value === 'off' ? false : value }), { group: 'meta:hotspots' })
          }}><option value="">the deck's</option>{['auto', 'marked', 'off'].map(o => <option key={o} value={o}>{o}</option>)}</select>
        </Field>
        <Field label="Time" hint="how long to spend on this slide: 90s, 2m or 1m30s; mdeck rehearse measures it">{text('time')}</Field>
        {MORE.map(([key, title, hint]) => <Field key={key} label={title} hint={hint}>{text(key, key === 'number')}</Field>)}
      </div>
    </details>
  </>
}
