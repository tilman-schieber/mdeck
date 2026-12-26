import { h } from 'preact'
import { useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { setSlideNotes } from '../../core/editDeck.js'
import { slideDiagnostics } from '../model.js'
import { TextArea } from './Field.jsx'
import { Diagnostics } from './Diagnostics.jsx'

const OPEN = 'mdeck-editor-notes'

// Below the slide: what to say, what is wrong in the deck, and where one is.
export function NotesBar({ deck, slide, diagnostics, warnings, full = {}, selectedIndex, onSelect, slideEdit }) {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(OPEN) !== 'closed' } catch { return true } })
  const [showing, setShowing] = useState(false)
  const toggle = () => { setOpen(!open); try { localStorage.setItem(OPEN, open ? 'closed' : 'open') } catch {} }
  const items = [...warnings.map(message => ({ severity: 'warning', message, code: 'extension' })), ...diagnostics]
  const errors = items.filter(item => item.severity === 'error').length
  const slideOf = item => deck.slides.findIndex(other => slideDiagnostics([item], other).length > 0)
  const named = items.map(item => { const index = slideOf(item); return { ...item, index, ...(index >= 0 ? { message: `Slide ${index + 1}: ${item.message}` } : {}) } })
  const crowded = Object.keys(full).map(Number).filter(index => deck.slides[index])
  return <div class="notes-bar">
    {showing && items.length > 0 && <div class="problems-list"><Diagnostics items={named} onPick={item => { if (item.index >= 0) onSelect(item.index) }} /></div>}
    <div class="preview-tools">
      <button type="button" class="notes-toggle" aria-expanded={open} onClick={toggle} title={open ? 'Fold the notes' : 'Show the notes'}><Icon name={open ? 'dropdown' : 'next'} size={14} />Notes for you{!open && slide?.meta.notes ? <span class="muted notes-start">{slide.meta.notes}</span> : null}</button>
      <span class="spacer" />
      {items.length > 0
        ? <button type="button" class={`notes-toggle ${errors ? 'is-error' : 'is-warning'}`} aria-expanded={showing} onClick={() => setShowing(!showing)}><Icon name="alert" size={14} />{items.length === 1 ? '1 problem' : `${items.length} problems`}</button>
        : crowded.length > 0
          ? <button type="button" class="notes-toggle is-warning" title="Go to the next one" onClick={() => onSelect(crowded.find(index => index > selectedIndex) ?? crowded[0])}><Icon name="alert" size={14} />{crowded.length === 1 ? '1 slide is too full' : `${crowded.length} slides are too full`}</button>
          : <span class="muted">No problems</span>}
      <span class="slide-place">{deck.slides.length ? `${selectedIndex + 1} of ${deck.slides.length}` : ''}</span>
    </div>
    {open && slide && <TextArea key={selectedIndex} rows={3} aria-label="Speaker notes" placeholder="What you want to say. Only you see it, in the presenter view." value={slide.meta.notes ?? ''} onInput={value => slideEdit((d, id) => setSlideNotes(d, id, value), { group: 'notes' })} />}
  </div>
}
