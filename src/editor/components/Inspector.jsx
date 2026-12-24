import { h } from 'preact'
import { useState } from 'preact/hooks'
import { slideDiagnostics } from '../model.js'
import { roomsIn } from '../../live/roomTag.js'
import { LayoutSelect } from './LayoutSelect.jsx'
import { RegionEditor } from './RegionEditor.jsx'
import { PropsForm } from './PropsForm.jsx'
import { MetaFields } from './MetaFields.jsx'
import { RawSlideEditor } from './RawSlideEditor.jsx'
import { Diagnostics } from './Diagnostics.jsx'
import { ObjectPanel, hasPanel } from './ObjectPanel.jsx'
import { IncludeForm } from './IncludeForm.jsx'

// The slide's text is edited on the slide; whoever wants to see it as
// Markdown opens it here, and finds it open the next time.
const TEXT_KEY = 'mdeck-editor-text'
function SlideText({ children }) {
  const [open] = useState(() => { try { return localStorage.getItem(TEXT_KEY) === 'open' } catch { return false } })
  return <details class="more" open={open} onToggle={event => { try { localStorage.setItem(TEXT_KEY, event.currentTarget.open ? 'open' : 'closed') } catch {} }}>
    <summary>Text as Markdown</summary>
    <div class="form">{children}</div>
  </details>
}

export function Inspector({ state, dispatch, edit, addPictures, picked, writePicked, pickFile, onEditLayout }) {
  const { deck, manifests, selectedIndex, inspectorMode, diagnostics } = state
  const slide = deck.slides[selectedIndex]
  if (!slide) return <div class="form"><p class="empty">Select a slide to edit it.</p></div>
  // Helpers receive the slide as it exists when the edit is applied, so ids
  // shifted by earlier edits never go stale.
  const slideEdit = (fn, options = {}) => edit(d => { const current = d.slides[selectedIndex]; return current ? fn(d, current.id, current) : d.source }, { ...options, group: options.group ? `${options.group}:${selectedIndex}` : undefined })
  const manifest = manifests.layouts[slide.meta.layout ?? 'generic']
  const problems = slideDiagnostics(diagnostics, slide)
  return <>
    <div class="tabs">
      <button class={inspectorMode === 'form' ? 'is-active' : ''} onClick={() => dispatch({ type: 'setInspectorMode', mode: 'form' })}>Fields</button>
      <button class={inspectorMode === 'raw' ? 'is-active' : ''} onClick={() => dispatch({ type: 'setInspectorMode', mode: 'raw' })}>Markdown</button>
    </div>
    <div class="form">
      <Diagnostics items={problems} />
      {inspectorMode === 'raw'
        ? <RawSlideEditor deck={deck} slide={slide} slideEdit={slideEdit} />
        : <>
          {hasPanel(picked) && picked.slide === selectedIndex && <ObjectPanel picked={picked} write={writePicked} registry={state.registry} pickFile={pickFile} bibliography={deck.deckConfig.bibliography} />}
          {slide.include ? <IncludeForm slide={slide} slideEdit={slideEdit} /> : <LayoutSelect slide={slide} manifests={manifests} slideEdit={slideEdit} onEditLayout={onEditLayout} />}
          <SlideText><RegionEditor slide={slide} manifest={manifest} slideEdit={slideEdit} addPictures={addPictures} takenRooms={() => roomsIn(deck.source).map(({ room }) => room)} /></SlideText>
          <PropsForm slide={slide} manifest={manifest} slideEdit={slideEdit} addPictures={addPictures} />
          <MetaFields key={selectedIndex} slide={slide} slideEdit={slideEdit} />
        </>}
    </div>
  </>
}
