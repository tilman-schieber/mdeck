import { h } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { useDeckDocument } from '../useDeckDocument.js'
import { installShortcuts } from '../keyboard.js'
import { STATUS } from '../state.js'
import { insertSlide, removeSlide, moveSlide, slideSourceText, setSlideMeta } from '../../core/editDeck.js'
import { Outline } from './Outline.jsx'
import { Preview } from './Preview.jsx'
import { Inspector } from './Inspector.jsx'
import { DeckSettings } from './DeckSettings.jsx'
import { OutlineForm } from './OutlineForm.jsx'
import { IncludeDialog } from './IncludeForm.jsx'
import { LayoutPicker } from './LayoutPicker.jsx'
import { LayoutStudio } from './LayoutStudio.jsx'
import { areaStarter } from '../../layouts/areas.js'
import { ConflictBanner } from './ConflictBanner.jsx'
import { PictureDrop } from './Pictures.jsx'
import { placePictures, applyCanvasEdit, setSlideProp, replacePicked, isPicked } from '../model.js'
import { CanvasBar } from './CanvasBar.jsx'
import { savePictureFile, canDesign, presentHere, DeckMenu } from '../api.js'
import { Resizer, readInspectorWidth, storeInspectorWidth } from './Resizer.jsx'
import { roomsIn } from '../../live/roomTag.js'
import { designUrl, DESIGN_TAB, launchPageUrl } from '../designLink.js'
import markUrl from '../../../assets/logo/mark.svg'

export function App() {
  // Layouts the layout page has just saved: the preview shows them already.
  const shownLayouts = useRef([])
  const { state, stateRef, dispatch, edit, resolve, loadError, reload, retry, flush, previewKey } = useDeckDocument({ isLive: file => shownLayouts.current.some(id => String(file).replace(/\\/g, '/').includes(`/${id}/`)) })
  // The layout page: { open: the layout to change, or null for a new one }.
  const [studio, setStudioState] = useState(null)
  const studioRef = useRef(null)
  const setStudio = next => { studioRef.current = next; setStudioState(next) }
  const [picker, setPicker] = useState(false)
  const [outline, setOutline] = useState(false)
  const [include, setInclude] = useState(false)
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

  // What someone does on the slide itself, in the preview.
  const canvas = useRef(null)
  const [picked, setPickedState] = useState(null)
  const pickedRef = useRef(null)
  const setPicked = next => { pickedRef.current = next; setPickedState(next) }
  const onCanvas = ({ canvasEdit, canvasKey, canvasPicture, canvasSelection }) => {
    if (canvasEdit) edit(d => applyCanvasEdit(d, canvasEdit), { group: canvasEdit.group ?? undefined, canvasRev: canvasEdit.rev })
    if (canvasKey) actions[canvasKey]?.()
    if (canvasPicture?.files) addPictures(canvasPicture.files, canvasPicture.place)
    if (canvasPicture?.remove) edit(d => setSlideProp(d, d.slides[stateRef.current.selectedIndex].id, 'image', undefined))
    if (canvasSelection !== undefined) {
      // What the frame says may be older than what a form has written since.
      const now = pickedRef.current, { deck } = stateRef.current
      const same = now && canvasSelection && ['slide', 'region', 'kind', 'name', 'start'].every(key => now[key] === canvasSelection[key])
      if (!same || isPicked(deck, canvasSelection) || !isPicked(deck, now)) setPicked(canvasSelection)
    }
  }
  // A form's new text for the selected thing. The next one may come before the
  // frame has drawn this one, so its place is known here at once.
  const writePicked = (text, group) => {
    const now = pickedRef.current
    if (!now?.region || text === now.text) return
    edit(d => replacePicked(d, now, text) ?? d.source, { group: group ? `picked:${now.slide}:${now.region}:${now.start}:${group}` : undefined })
    setPicked({ ...now, text, end: now.start + text.length })
  }
  const pickFile = async file => (await savePictureFile(file)).path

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
    pick: layout => { const s = stateRef.current; edit(d => insertSlide(d, s.deck.slides.length ? s.selectedIndex + 1 : 0, layout.areas ? areaStarter(layout, { empty: true }) : layout.starter)); setPicker(false) },
    // All in one change, so one undo takes them away again.
    addSlides: slides => { const s = stateRef.current; edit(d => insertSlide(d, d.slides.length ? s.selectedIndex + 1 : 0, slides.join('\n---\n'))); setOutline(false) },
    include: text => { const s = stateRef.current; edit(d => insertSlide(d, d.slides.length ? s.selectedIndex + 1 : 0, text)); setInclude(false) },
    resolve,
    editLayout: () => { const { deck, selectedIndex } = stateRef.current; setStudio({ open: deck.slides[selectedIndex]?.meta.layout ?? 'generic' }) },
    paused: () => studioRef.current !== null,
  }
  const layoutsDone = ({ registry, apply, layouts }) => {
    shownLayouts.current = layouts
    if (registry) dispatch({ type: 'setRegistry', registry })
    edit(apply)
    setStudio(null)
  }
  // Layouts made of areas go to the preview with the deck, so that one that was
  // just changed shows without loading the page again.
  const { layouts: ownLayouts } = state.manifests
  const overrides = useMemo(() => ({ layouts: Object.fromEntries(Object.entries(ownLayouts).filter(([, manifest]) => manifest.areas)) }), [ownLayouts])
  useEffect(() => installShortcuts(actions), [])

  if (loadError) return <div class="loading">Could not load the deck: {loadError} <button class="btn is-small" onClick={reload}>Try again</button></div>
  if (!state.loaded) return <div class="loading">Loading…</div>
  const { deck, selectedIndex, tab } = state
  const slide = deck.slides[selectedIndex]
  // The presenter view of the `mdeck run` that opened this editor, where its
  // audience window and the phones are; this server's own has neither.
  const presenterUrl = home ? new URL('?view=presenter', home).href : './?view=presenter'
  const selection = { index: selectedIndex, slideId: slide?.id ?? null }

  if (studio) return <LayoutStudio open={studio.open} deck={deck} manifests={state.manifests} selectedIndex={selectedIndex} onDone={layoutsDone} onClose={() => setStudio(null)} />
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
      {canDesign && <a class="btn is-small" href={designUrl()} target={DESIGN_TAB} title="Make and change themes and palettes, on a sample deck">Design themes</a>}
      {presentHere && <button class="btn is-small" onClick={async () => { await flush(); presentHere(slide?.id) }} title="Show the talk full screen, from this slide; Escape comes back">Present</button>}
      <a class="btn is-small" href={presenterUrl} target="_blank" rel="noopener" title={home ? 'Open the presenter view of mdeck run, with its audience window and phones' : 'Open the presenter view on this server; for the audience window and polls, present from mdeck run'}>{presentHere ? 'Presenter view' : 'Present'}</a>
      <a class="btn is-small" href="./" target="_blank" rel="noopener">Open deck</a>
    </header>
    {state.status === 'conflict' && <ConflictBanner onReload={() => actions.resolve('reload')} onOverwrite={() => actions.resolve('overwrite')} />}
    {pictureError && <div class="banner" role="alert"><span>The picture was not added: {pictureError}</span><span class="spacer" /><button class="btn is-small" onClick={() => setPictureError(null)}>Close</button></div>}
    <div class="editor-main" style={{ gridTemplateColumns: `240px minmax(0, 1fr) ${inspectorWidth}px` }}>
      <Outline deck={deck} manifests={state.manifests} diagnostics={state.diagnostics} selectedIndex={selectedIndex}
        onSelect={select} onAdd={actions.add} onDuplicate={actions.duplicate} onRemove={actions.remove} onMove={actions.move} onReorder={actions.reorder} onToggleHidden={actions.toggleHidden} />
      <Preview source={state.source} overrides={overrides} selection={selection} reloadKey={previewKey} onCanvas={onCanvas} canvasRev={state.canvasRev} commandRef={canvas}
        bar={<CanvasBar command={message => canvas.current?.(message)} onPictures={files => addPictures(files, picked?.region ? { region: picked.region, caret: picked.end } : {})} takenRooms={() => roomsIn(deck.source).map(({ room }) => room)} />}
        cover={<PictureDrop onFiles={addPictures} />} total={deck.slides.length} width={deck.deckConfig.width ?? 1920} height={deck.deckConfig.height ?? 1080}
        onState={index => { if (index !== stateRef.current.selectedIndex) select(index) }}
        onRendered={info => dispatch({ type: 'previewRendered', ...info })} />
      <aside class="editor-panel">
        <Resizer onResize={resize} />
        <div class="tabs">
          <button class={tab === 'slide' ? 'is-active' : ''} onClick={() => dispatch({ type: 'setTab', tab: 'slide' })}>Slide</button>
          <button class={tab === 'deck' ? 'is-active' : ''} onClick={() => dispatch({ type: 'setTab', tab: 'deck' })}>Deck</button>
        </div>
        {tab === 'deck' ? <DeckSettings state={state} edit={edit} pickFile={pickFile} /> : <Inspector state={state} dispatch={dispatch} edit={edit} addPictures={addPictures} picked={picked} writePicked={writePicked} pickFile={pickFile} onEditLayout={actions.editLayout} />}
      </aside>
    </div>
    {picker && <LayoutPicker deck={deck} layouts={state.manifests.layouts} overrides={overrides} onNewLayout={() => { setPicker(false); setStudio({ open: null }) }} onPick={actions.pick} onOutline={() => { setPicker(false); setOutline(true) }} onInclude={() => { setPicker(false); setInclude(true) }} onClose={() => setPicker(false)} />}
    {include && <IncludeDialog onInsert={actions.include} onClose={() => setInclude(false)} />}
    {outline && <OutlineForm emptyDeck={!deck.slides.length} onInsert={actions.addSlides} onClose={() => setOutline(false)} />}
  </div>
}
