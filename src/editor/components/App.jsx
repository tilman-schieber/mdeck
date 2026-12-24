import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { useDeckDocument } from '../useDeckDocument.js'
import { installShortcuts } from '../keyboard.js'
import { STATUS } from '../state.js'
import { insertSlide, removeSlide, moveSlide, slideSourceText, setSlideMeta } from '../../core/editDeck.js'
import { Outline } from './Outline.jsx'
import { Preview } from './Preview.jsx'
import { Inspector } from './Inspector.jsx'
import { DeckSettings } from './DeckSettings.jsx'
import { OutlineForm } from './OutlineForm.jsx'
import { LayoutPicker } from './LayoutPicker.jsx'
import { ConflictBanner } from './ConflictBanner.jsx'
import { PictureDrop } from './Pictures.jsx'
import { placePictures } from '../model.js'
import { savePictureFile, canDesign, presentHere, DeckMenu } from '../api.js'
import { Resizer, readInspectorWidth, storeInspectorWidth } from './Resizer.jsx'
import { designUrl, DESIGN_TAB, launchPageUrl } from '../designLink.js'
import markUrl from '../../../assets/logo/mark.svg'

export function App() {
  const { state, stateRef, dispatch, edit, resolve, loadError, reload, retry, flush, previewKey } = useDeckDocument()
  const [picker, setPicker] = useState(false)
  const [outline, setOutline] = useState(false)
  const [inspectorWidth, setInspectorWidth] = useState(readInspectorWidth)
  const resize = width => { setInspectorWidth(width); storeInspectorWidth(width) }
  const [home] = useState(launchPageUrl)
  const [pictureError, setPictureError] = useState(null)
  // Saves the pictures beside the deck, then puts them on the slide they were
  // given to, also when another one is selected by then.
  const addPictures = async (files, place = {}) => {
    const { deck, selectedIndex, manifests } = stateRef.current
    const slide = deck.slides[selectedIndex]
    if (!slide) return
    setPictureError(null)
    try {
      const paths = []
      for (const file of files) paths.push((await savePictureFile(file)).path)
      edit(d => d.slides.some(s => s.id === slide.id) ? placePictures(d, slide.id, paths, manifests.layouts[slide.meta.layout ?? 'generic'], place) : d.source)
    } catch (error) { setPictureError(error.message) }
  }

  const select = index => dispatch({ type: 'select', index })
  const actions = {
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    prev: () => select(stateRef.current.selectedIndex - 1),
    next: () => select(stateRef.current.selectedIndex + 1),
    add: () => setPicker(true),
    remove: () => { const s = stateRef.current; const slide = s.deck?.slides[s.selectedIndex]; if (slide) edit(d => removeSlide(d, d.slides[s.selectedIndex].id)) },
    duplicate: () => { const s = stateRef.current; if (s.deck?.slides[s.selectedIndex]) edit(d => insertSlide(d, s.selectedIndex + 1, slideSourceText(d, d.slides[s.selectedIndex].id))) },
    move: delta => { const s = stateRef.current; if (s.deck?.slides[s.selectedIndex]) edit(d => moveSlide(d, d.slides[s.selectedIndex].id, s.selectedIndex + delta)) },
    toggleHidden: index => { const slide = stateRef.current.deck?.slides[index]; if (slide) edit(d => setSlideMeta(d, d.slides[index].id, { hidden: slide.meta.hidden === true ? undefined : true })) },
    reorder: (from, to) => { if (stateRef.current.deck?.slides[from]) edit(d => moveSlide(d, d.slides[from].id, to)) },
    pick: layout => { const s = stateRef.current; edit(d => insertSlide(d, s.deck.slides.length ? s.selectedIndex + 1 : 0, layout.starter)); setPicker(false) },
    // All in one change, so one undo takes them away again.
    addSlides: slides => { const s = stateRef.current; edit(d => insertSlide(d, d.slides.length ? s.selectedIndex + 1 : 0, slides.join('\n---\n'))); setOutline(false) },
    resolve,
  }
  useEffect(() => installShortcuts(actions), [])

  if (loadError) return <div class="loading">Could not load the deck: {loadError} <button class="btn is-small" onClick={reload}>Try again</button></div>
  if (!state.loaded) return <div class="loading">Loading…</div>
  const { deck, selectedIndex, tab } = state
  const slide = deck.slides[selectedIndex]
  // The presenter view of the `mdeck run` that opened this editor, where its
  // audience window and the phones are; this server's own has neither.
  const presenterUrl = home ? new URL('?view=presenter', home).href : './?view=presenter'
  const selection = { index: selectedIndex, slideId: slide?.id ?? null }

  return <div class="editor">
    <header class="editor-topbar">
      <img src={markUrl} alt="" width="22" height="22" style={{ borderRadius: '5px' }} />
      <h1 title={state.path}>{state.name}</h1>
      <span class={`editor-status is-${state.status}`}>{STATUS[state.status]}{state.error ? `: ${state.error}` : ''}</span>
      {state.status === 'error' && <button class="btn is-small" onClick={retry}>Try again</button>}
      <span class="spacer" />
      {DeckMenu && <DeckMenu flush={flush} />}
      <button class="btn is-small" onClick={actions.undo} disabled={!state.history.past.length} title="Undo (⌘Z)">Undo</button>
      <button class="btn is-small" onClick={actions.redo} disabled={!state.history.future.length} title="Redo (⇧⌘Z or ⌘Y)">Redo</button>
      {home && <a class="btn is-small" href={home}>Launch page</a>}
      {canDesign && <a class="btn is-small" href={designUrl()} target={DESIGN_TAB} title="Make and change themes, palettes and layouts, on a sample deck">Design themes</a>}
      {presentHere && <button class="btn is-small" onClick={async () => { await flush(); presentHere(slide?.id) }} title="Show the talk full screen, from this slide; Escape comes back">Present</button>}
      <a class="btn is-small" href={presenterUrl} target="_blank" rel="noopener" title={home ? 'Open the presenter view of mdeck run, with its audience window and phones' : 'Open the presenter view on this server; for the audience window and polls, present from mdeck run'}>{presentHere ? 'Presenter view' : 'Present'}</a>
      <a class="btn is-small" href="./" target="_blank" rel="noopener">Open deck</a>
    </header>
    {state.status === 'conflict' && <ConflictBanner onReload={() => actions.resolve('reload')} onOverwrite={() => actions.resolve('overwrite')} />}
    {pictureError && <div class="banner" role="alert"><span>The picture was not added: {pictureError}</span><span class="spacer" /><button class="btn is-small" onClick={() => setPictureError(null)}>Close</button></div>}
    <div class="editor-main" style={{ gridTemplateColumns: `240px minmax(0, 1fr) ${inspectorWidth}px` }}>
      <Outline deck={deck} manifests={state.manifests} diagnostics={state.diagnostics} selectedIndex={selectedIndex}
        onSelect={select} onAdd={actions.add} onDuplicate={actions.duplicate} onRemove={actions.remove} onMove={actions.move} onReorder={actions.reorder} onToggleHidden={actions.toggleHidden} />
      <Preview source={state.source} selection={selection} reloadKey={previewKey} cover={<PictureDrop onFiles={addPictures} />} total={deck.slides.length} width={deck.deckConfig.width ?? 1920} height={deck.deckConfig.height ?? 1080}
        onState={index => { if (index !== stateRef.current.selectedIndex) select(index) }}
        onRendered={info => dispatch({ type: 'previewRendered', ...info })} />
      <aside class="editor-panel">
        <Resizer onResize={resize} />
        <div class="tabs">
          <button class={tab === 'slide' ? 'is-active' : ''} onClick={() => dispatch({ type: 'setTab', tab: 'slide' })}>Slide</button>
          <button class={tab === 'deck' ? 'is-active' : ''} onClick={() => dispatch({ type: 'setTab', tab: 'deck' })}>Deck</button>
        </div>
        {tab === 'deck' ? <DeckSettings state={state} edit={edit} /> : <Inspector state={state} dispatch={dispatch} edit={edit} addPictures={addPictures} />}
      </aside>
    </div>
    {picker && <LayoutPicker deck={deck} layouts={state.manifests.layouts} onPick={actions.pick} onOutline={() => { setPicker(false); setOutline(true) }} onClose={() => setPicker(false)} />}
    {outline && <OutlineForm emptyDeck={!deck.slides.length} onInsert={actions.addSlides} onClose={() => setOutline(false)} />}
  </div>
}
