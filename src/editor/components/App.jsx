import { h } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { useDeckDocument } from '../useDeckDocument.js'
import { installShortcuts } from '../keyboard.js'
// Formulas, boxes and diagrams are read as on the slides, where a slide is taken apart.
import '../../runtime/markedSetup.js'
import { insertSlide, setSlideMeta } from '../../core/editDeck.js'
import { insertSlides, removeSlides, duplicateSlides, moveSlides, hideSlides, slidesText } from '../slides.js'
import { SlideList } from './SlideList.jsx'
import { Preview } from './Preview.jsx'
import { SidePanel } from './SidePanel.jsx'
import { hasPanel } from './ObjectPanel.jsx'
import { NotesBar } from './NotesBar.jsx'
import { TopBar } from './TopBar.jsx'
import { inlineThing, newMarkdown } from './insertItems.jsx'
import { Rail } from './Rail.jsx'
import { DrawingLayer } from './DrawingsPanel.jsx'
import { OutlineForm } from './OutlineForm.jsx'
import { IncludeDialog } from './IncludeForm.jsx'
import { LayoutPicker } from './LayoutPicker.jsx'
import { LayoutStudio } from './LayoutStudio.jsx'
import { ShortcutsDialog } from './ShortcutsDialog.jsx'
import { areaStarter } from '../../layouts/areas.js'
import { ConflictBanner } from './ConflictBanner.jsx'
import { SheetDialog } from './SheetDialog.jsx'
import { PictureDrop } from './Pictures.jsx'
import { mergeText } from '../../core/mergeText.js'
import { placePictures, renameTalk, applyCanvasEdit, setSlideProp, replacePicked, isPicked, pickedNow } from '../model.js'
import { savePictureFile, loadDataFile, loadDrawings, DeckMenu, FolderNotice, folderItem } from '../api.js'
import { readCodeFile } from '../codeFile.js'
import { writeCode } from '../objects.js'
import { dataFileFrom, holdsNumbers, isCancelled, showFor } from '../dataImport.js'
import { tableOf } from '../../core/tableText.js'
import { presentHere } from '../present.js'
import { Resizer } from './Resizer.jsx'
import { usePanel } from '../usePanel.js'
import { useAssistant } from '../useAssistant.js'
import { useLanguages } from '../useLanguages.js'
import { AddLanguage, LanguageMenu, LeaveDialog } from './Languages.jsx'
import { ProposalStage } from './ProposalStage.jsx'
import { nameOf } from './ChangeCard.jsx'
import { FullSlide, ImportNote } from './FullSlide.jsx'
import { useFullSlides } from '../useFullSlides.js'
import { useFullOffer } from '../useFullOffer.js'
import { splitSlide, splitTexts } from '../splitSlide.js'
import { compactSlides } from '../../core/compact.js'
import { roomsIn } from '../../live/roomTag.js'
import { freeSlideId } from '../../core/slideId.js'
import { designUrl, launchPageUrl } from '../designLink.js'
import { shownKeys } from '../keys.js'
import { svgMarkup } from '../../core/svgMarkup.js'

const GUIDES = 'https://mdeck.tilmans.ch/docs/'
// Slides that were copied, also for another talk in another tab.
const COPIED = 'mdeck-copied-slides'
const copied = () => { try { return localStorage.getItem(COPIED) } catch { return null } }

// What the editor of another language was asked to go on with, in the address
// (useLanguages.js): the slide, and the language to bring this one up to date with.
function readArrival() {
  const url = new URL(location.href), query = Object.fromEntries(['slide', 'from', 'ai'].map(name => [name, url.searchParams.get(name)]))
  for (const name of Object.keys(query)) url.searchParams.delete(name)
  if (url.href !== location.href) history.replaceState(null, '', url)
  return query
}

// A talk that was just made from a PowerPoint file opens with ?imported.
function takeImported() {
  const url = new URL(location.href)
  if (!url.searchParams.has('imported')) return false
  url.searchParams.delete('imported')
  history.replaceState(history.state, '', url)
  return true
}

export function App() {
  // Layouts the layout page has just saved: the preview shows them already.
  const shownLayouts = useRef([])
  const { state, stateRef, dispatch, edit, resolve, loadError, reload, retry, flush, previewKey, reloadPreview } = useDeckDocument({ isLive: file => shownLayouts.current.some(id => String(file).replace(/\\/g, '/').includes(`/${id}/`)) })
  // The layout page: { open: the layout to change, or null for a new one }.
  const [studio, setStudioState] = useState(null)
  const studioRef = useRef(null)
  const setStudio = next => { studioRef.current = next; setStudioState(next) }
  const [picker, setPicker] = useState(false)
  const [outline, setOutline] = useState(false)
  const [include, setInclude] = useState(false)
  const [shortcuts, setShortcuts] = useState(false)
  // On a phone, where the slides are not beside the slide, whether they show.
  const [listed, setListed] = useState(false)
  // The page for themes and palettes, over the editor: its address.
  const [design, setDesign] = useState(null)
  const panel = usePanel()
  // The slide someone draws on, and how often they did.
  const [drawingOn, setDrawingOn] = useState(null)
  const [inked, setInked] = useState(0)
  // What the browser editor has besides (its DeckMenu): decks, download, files, share, talk, polls.
  const more = useRef({})
  const [home] = useState(launchPageUrl)
  const [pictureError, setPictureError] = useState(null)
  // Drawings that follow the theme and were added since the preview was loaded: { path: markup }.
  const [addedDrawings, setAddedDrawings] = useState({})
  const savePicture = async file => {
    const saved = await savePictureFile(file)
    if (/\.svg$/i.test(saved.path)) { const markup = svgMarkup(await file.text()); if (/var\(--/.test(markup)) setAddedDrawings(now => ({ ...now, [saved.path]: markup })) }
    return saved
  }
  // Saves the pictures beside the deck, then puts them on the slide they were
  // given to, also when another one is selected by then.
  const addPictures = async (files, place = {}) => {
    const { deck, selectedIndex, manifests } = stateRef.current
    const slide = deck.slides[selectedIndex]
    if (!slide) return
    setPictureError(null)
    try {
      const paths = []
      for (const file of files) paths.push((await savePicture(file)).path)
      // Its settings come next.
      if (paths.length === 1 && !place.prop && !place.replace && stateRef.current.deck.slides[stateRef.current.selectedIndex]?.id === slide.id) { panel.expect(); canvas.current?.({ pick: `](${paths[0]})` }) }
      edit(d => d.slides.some(s => s.id === slide.id) ? placePictures(d, slide.id, paths, manifests.layouts[slide.meta.layout ?? 'generic'], place) : d.source)
    } catch (error) { setPictureError(error.message) }
  }

  // What someone does on the slide itself, in the preview.
  const canvas = useRef(null)
  // The page in the preview once it has drawn the deck, for the slide list.
  const [drawing, setDrawing] = useState({ page: null, count: 0 })
  const [picked, setPickedState] = useState(null)
  const pickedRef = useRef(null)
  const setPicked = next => { pickedRef.current = next; setPickedState(next) }
  const [parts, setParts] = useState([])
  const onCanvas = ({ canvasEdit, canvasKey, canvasPicture, canvasSelection, canvasParts }) => {
    if (canvasParts) setParts(canvasParts)
    if (canvasEdit) edit(d => applyCanvasEdit(d, canvasEdit), { group: canvasEdit.group ?? undefined, canvasRev: canvasEdit.rev })
    if (canvasKey) actions[canvasKey]?.()
    if (canvasPicture?.files) addPictures(canvasPicture.files, canvasPicture.place)
    if (canvasPicture?.remove) edit(d => setSlideProp(d, d.slides[stateRef.current.selectedIndex].id, 'image', undefined))
    if (canvasSelection !== undefined) {
      // What the frame says may be older than what a form has written since.
      const now = pickedRef.current, { deck } = stateRef.current
      const same = now && canvasSelection && ['slide', 'region', 'kind', 'name', 'start'].every(key => now[key] === canvasSelection[key])
      if (!same || isPicked(deck, canvasSelection) || !isPicked(deck, now)) {
        // With what a form has written in it meanwhile.
        setPicked((same && pickedNow(deck, canvasSelection)) || canvasSelection)
        if (canvasSelection?.kind === 'deck-details') panel.about('talk')
        else if (hasPanel(canvasSelection)) panel.picked()
        else if (canvasSelection) panel.leave()
      } else if (now.part !== canvasSelection.part || now.arrow !== canvasSelection.arrow) {
        // Which part of a diagram is meant is known only there, whatever its text.
        setPicked({ ...now, part: canvasSelection.part, arrow: canvasSelection.arrow })
      }
    }
  }
  // Undone before the frame has drawn what a form wrote, the slide is as it was
  // for the frame, which then has nothing to tell.
  useLayoutEffect(() => {
    const now = pickedRef.current
    const fresh = now?.region && !isPicked(state.deck, now) ? pickedNow(state.deck, now) : null
    if (fresh) setPicked(fresh)
  }, [state.deck])
  // A form's new text for the selected thing. The next one may come before the
  // frame has drawn this one, so its place is known here at once.
  const writePicked = (text, group) => {
    const now = pickedRef.current
    if (!now?.region || text === now.text) return
    edit(d => replacePicked(d, now, text) ?? d.source, { group: group ? `picked:${now.slide}:${now.region}:${now.start}:${group}` : undefined })
    const merged = mergeText(now.text, text, pickedNow(stateRef.current.deck, now)?.text ?? now.text) ?? text
    setPicked({ ...now, text: merged, end: now.start + merged.length })
  }
  // An Excel file with several tables: { file, sheets, pick }.
  const [sheets, setSheets] = useState(null)
  const chooseSheet = (found, file) => new Promise(done => setSheets({ file, sheets: found, pick: sheet => { setSheets(null); done(sheet) } }))
  const pickFile = async file => (await savePicture(holdsNumbers(file) ? await dataFileFrom(file, { chooseSheet }) : file)).path
  // A file of numbers becomes a chart of its own, which stays linked to it.
  const addData = async file => {
    setPictureError(null)
    try {
      const path = await savePictureFile(await dataFileFrom(file, { chooseSheet })).then(saved => saved.path)
      const { rows } = tableOf((await loadDataFile(path)).text)
      panel.expect()
      canvas.current?.({ markdown: `<data src="${path}" show="${showFor(rows)}" />` })
    } catch (error) { if (!isCancelled(error)) setPictureError(error.message) }
  }
  const addCode = async file => {
    setPictureError(null)
    try {
      const read = await readCodeFile(file)
      panel.expect()
      canvas.current?.({ markdown: writeCode({ ...read, flags: [] }) })
    } catch (error) { setPictureError(error.message) }
  }

  const insert = what => {
    // Which work is chosen among the talk's sources.
    if (what === 'drawing') return askAi('drawing')
    if (what === 'citation') return panel.show('sources')
    if (inlineThing(what)) return canvas.current?.({ ask: inlineThing(what) })
    // The settings of the new thing are what comes next.
    panel.expect()
    if (what.part) return canvas.current?.({ markdown: `<${what.part} />` })
    canvas.current?.(['heading', 'text', 'list'].includes(what) ? { insert: what } : { markdown: newMarkdown(what, takenRooms()) })
  }
  const takenRooms = () => roomsIn(stateRef.current.deck.source).map(({ room }) => room)

  const aiRef = useRef(null)
  const select = index => dispatch({ type: 'select', index })
  // A change to all the selected slides.
  const change = work => { const { deck, range } = stateRef.current; const chosen = range.filter(index => deck?.slides[index]); if (chosen.length) edit(d => work(d, chosen) ?? d.source) }
  const after = () => { const { deck, range } = stateRef.current; return deck.slides.length ? Math.max(...range) + 1 : 0 }
  const actions = {
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    // From a slide an AI proposed, back to the one before it.
    prev: () => { const { selectedIndex } = stateRef.current; if (aiRef.current.onNew) aiRef.current.visit(selectedIndex); else select(selectedIndex - 1) },
    next: () => select(stateRef.current.selectedIndex + 1),
    add: () => setPicker(true),
    remove: () => change(removeSlides),
    duplicate: () => change(duplicateSlides),
    markdown: () => panel.toggle('markdown'),
    find: () => { panel.show('find'); setTimeout(() => { const field = document.querySelector('.editor-panel input[aria-label="Find"]'); if (field !== document.activeElement) field?.select() }) },
    // What the slide's own tools leave to a panel.
    sources: () => panel.show('sources'),
    talk: () => panel.show('talk'),
    settings: () => panel.show('slide'),
    // All in one change, so one undo takes them away again.
    insertSlides: text => { const at = after(); edit(d => insertSlides(d, at, text)) },
    pick: layout => { const at = after(); edit(d => insertSlide(d, at, layout.areas ? areaStarter(layout, { empty: true }) : layout.starter)); setPicker(false) },
    resolve,
    editLayout: () => { const { deck, selectedIndex } = stateRef.current; setStudio({ open: deck.slides[selectedIndex]?.meta.layout ?? 'generic' }) },
    paused: () => studioRef.current !== null,
  }
  // For the slide list.
  const act = {
    ...actions,
    select: next => { dispatch({ type: 'select', ...next }); ai.visit(next.index); setListed(false) },
    moveBy: by => change((d, chosen) => moveSlides(d, chosen, by < 0 ? chosen[0] - 1 : chosen.at(-1) + 2)),
    move: (chosen, gap) => edit(d => moveSlides(d, chosen, gap) ?? d.source),
    hide: hidden => change((d, chosen) => hideSlides(d, chosen, hidden)),
    section: (index, name) => edit(d => { const { id, authoredMeta } = d.slides[index]; return setSlideMeta(d, id, { [authoredMeta.layout === 'chapter' && authoredMeta.section == null ? 'part' : 'section']: name ?? undefined }) }),
    copy: () => { const { deck, range } = stateRef.current, text = slidesText(deck, range); try { localStorage.setItem(COPIED, text) } catch {} return text },
    copyOut: () => { navigator.clipboard?.writeText(act.copy()).catch(() => {}) },
    hasCopy: () => !!copied(),
    // Only what was copied here is a slide; other text is left alone.
    paste: text => { const slides = copied(); if (!slides || text.replace(/\r\n?/g, '\n').trim() !== slides.replace(/\r\n?/g, '\n').trim()) return false; actions.insertSlides(slides); return true },
    pasteHere: () => { const slides = copied(); if (slides) actions.insertSlides(slides) },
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
  const overrides = useMemo(() => ({ layouts: Object.fromEntries(Object.entries(ownLayouts).filter(([, manifest]) => manifest.areas)), svgs: addedDrawings }), [ownLayouts, addedDrawings])
  // The AI: the task someone came for from elsewhere, and what it proposed.
  const [wanted, setWanted] = useState(null)
  const askAi = task => { setTranslating(null); setWanted({ task }); panel.show('ai') }
  const askRedraw = redraw => { setTranslating(null); setWanted({ redraw }); panel.show('ai') }
  const reviewing = panel.open && panel.view === 'ai'
  const ai = useAssistant({ state, stateRef, edit, select, savePicture, overrides, active: reviewing, addLayouts: (registry, ids) => { shownLayouts.current = ids; dispatch({ type: 'setRegistry', registry }) } })
  const languages = useLanguages({ state, stateRef, edit, flush })
  const [arrival] = useState(readArrival)
  // { from, start }: the language this one is being brought up to date with.
  const [translating, setTranslating] = useState(() => arrival.from ? { from: arrival.from, start: arrival.ai === '1' } : null)
  const [adding, setAdding] = useState(false)
  // Another language to open once the person has agreed to drop what is undecided.
  const [leaving, setLeaving] = useState(null)
  const [languageError, setLanguageError] = useState(null)
  const leaveFor = work => { const go = () => Promise.resolve(work()).catch(error => setLanguageError(error.message)); if (ai.open.length || ai.run) setLeaving({ go }); else go() }
  const updateFrom = lang => { setTranslating({ from: lang, start: false }); panel.show('ai') }
  useEffect(() => {
    if (!state.loaded) return
    if (Number(arrival.slide) > 0) select(Number(arrival.slide) - 1)
    if (arrival.ai === '1') panel.show('ai')
  }, [state.loaded])
  const translation = { wanted: translating && languages.others.some(({ lang }) => lang === translating.from) ? translating : null, languages, onStarted: () => setTranslating(now => now && { ...now, start: false }), onClose: () => setTranslating(null) }
  aiRef.current = ai
  // Slides with more on them than fits. Those of a talk that was just imported
  // are made compact where that is enough, in one change.
  const { full, tight, known } = useFullSlides({ page: drawing.page, drawn: drawing.count, count: state.deck?.slides.length ?? 0 })
  const tooFull = state.deck?.slides[state.selectedIndex]?.include ? null : full[state.selectedIndex] ?? null
  const shown = hasPanel(picked) && picked.slide === state.selectedIndex ? picked : null
  const offer = useFullOffer({ deck: state.deck, index: state.selectedIndex, tooFull, tight: !!tight[state.selectedIndex], picked: shown?.kind === 'citation' ? null : shown, overrides, previewKey })
  // It stays selected where it goes, with its settings.
  const takeOffer = result => { panel.expect(); canvas.current?.({ pick: offer.thing.text, moved: true }); edit(d => d === state.deck ? result : d.source) }
  const [imported, setImported] = useState(takeImported)
  const [importNote, setImportNote] = useState(false)
  useEffect(() => {
    if (!imported || !known) return
    setImported(false)
    const found = Object.entries(full).map(([index, { size }]) => [Number(index), size])
    const sizes = new Map(found.filter(([, size]) => size))
    if (sizes.size) edit(d => ({ source: compactSlides(d, sizes), index: null }))
    setImportNote(found.length > 0)
  }, [imported, known])
  useEffect(() => installShortcuts(actions), [])
  useEffect(() => panel.leave(), [state.selectedIndex])
  useEffect(() => {
    const said = event => { if (event.origin === location.origin && event.data?.designClosed) setDesign(null) }
    window.addEventListener('message', said)
    return () => window.removeEventListener('message', said)
  }, [])

  if (loadError) return <div class="loading">Could not load the deck: {loadError} <button class="btn is-small" onClick={reload}>Try again</button></div>
  if (!state.loaded) return <div class="loading">Loading…</div>
  const { deck, selectedIndex } = state
  const slide = deck.slides[selectedIndex]
  // The slide as it is when the change is made, so that ids shifted by
  // earlier changes never go stale.
  const slideEdit = (fn, options = {}) => edit(d => { const current = d.slides[selectedIndex]; return current ? fn(d, current.id, current) : d.source }, { ...options, group: options.group ? `${options.group}:${selectedIndex}` : undefined })
  // The presenter view of the `mdeck run` that opened this editor, where its
  // audience window and the phones are; this server's own has neither.
  const talkUrl = query => home ? new URL(`?${query}`, home).href : `./?${query}`
  const present = async from => { await flush(); presentHere(from?.id) }
  // Drawing on a slide, which then needs a name of its own: its place may
  // change. One with drawings under its number keeps that.
  const draw = async index => {
    const { slides: before } = await loadDrawings().catch(() => ({ slides: [] }))
    if (!before.some(({ id }) => id === deck.slides[index]?.id)) edit(d => { const target = d.slides[index]; return target && target.authoredMeta.id == null && !target.include ? setSlideMeta(d, target.id, { id: freeSlideId(d, index) }) : d.source })
    await new Promise(done => setTimeout(done))
    await flush()
    select(index)
    setDrawingOn(index)
  }
  const openDesign = async target => { await flush(); setDesign(`${designUrl(target)}`) }
  const web = !!DeckMenu
  const open = name => () => more.current[name]?.()
  const menu = [
    web && { icon: 'folder-open', label: 'New, open, your talks…', run: open('decks') },
    web && { icon: 'download', label: 'Download', hint: 'one .mdeck file with everything in it', run: open('download') },
    web && { icon: 'folder', label: 'Files…', run: open('files') },
    folderItem?.(open('folder')),
    home && { icon: 'home', label: 'Launch page', href: home, target: '_self' },
    '-',
    { icon: 'code', label: panel.view === 'markdown' && panel.open ? 'Hide the slide’s Markdown' : 'Show the slide as Markdown', keys: shownKeys('⌘/'), run: actions.markdown },
    { icon: 'find', label: 'Find and replace…', keys: shownKeys('⌘F'), run: actions.find },
    '-',
    { icon: 'menu', label: 'Keyboard shortcuts', run: () => setShortcuts(true) },
    { icon: 'guides', label: 'Guides', href: GUIDES },
  ]
  const presentMenu = [
    { icon: 'play', label: 'From this slide', run: () => present(slide) },
    { icon: 'reset', label: 'From the start', run: () => present(deck.slides[0]) }, '-',
    { icon: 'presenter', label: 'Presenter view', hint: 'your notes, the next slide and the time', href: talkUrl('view=presenter') },
    { icon: 'rehearse', label: 'Rehearse', hint: 'measures the time for each slide', href: talkUrl('view=presenter&rehearse=1') },
    { icon: 'reader', label: 'As readers see it', href: talkUrl('view=reader') },
    '-',
    { icon: 'phone', label: 'Set up polls…', hint: 'so that people can answer on their phones', run: () => panel.show('audience') },
    web && { icon: 'check', label: 'Check the talk…', run: open('talk') },
  ]
  const spread = tooFull ? splitTexts(deck, selectedIndex, tooFull.fill)?.length ?? 0 : 0

  if (studio) return <LayoutStudio open={studio.open} deck={deck} manifests={state.manifests} selectedIndex={selectedIndex} onDone={layoutsDone} onClose={() => setStudio(null)} onAsk={() => { setStudio(null); askAi('layout') }} />
  return <div class="editor">
    <TopBar state={state} onRename={title => edit(d => renameTalk(d, title))} parts={parts} onPolls={() => panel.show('audience')} menu={menu} presentMenu={presentMenu} present={() => present(slide)}
      languages={languages.ready && <LanguageMenu languages={languages} go={(lang, query) => leaveFor(() => languages.open(lang, query))} update={updateFrom} onAdd={() => leaveFor(() => setAdding(true))} />}
      onUndo={actions.undo} onRedo={actions.redo} onRetry={retry} onInsert={insert} onShare={web ? open('share') : null}
      onData={addData} onPictures={files => { panel.expect(); addPictures(files, picked?.region ? { region: picked.region, caret: picked.end } : {}) }} />
    {state.status === 'conflict' && <ConflictBanner onReload={() => actions.resolve('reload')} onOverwrite={() => actions.resolve('overwrite')} />}
    {FolderNotice && <FolderNotice saved={state.status === 'saved'} />}
    {state.notice && <div class="banner" role="alert"><span>{state.notice}</span></div>}
    {(languageError ?? languages.error) && <div class="banner" role="alert"><span>The languages of the talk: {languageError ?? languages.error}</span><span class="spacer" /><button class="btn is-small" onClick={() => { setLanguageError(null); languages.refresh() }}>Close</button></div>}
    {importNote && <ImportNote compact={deck.slides.flatMap(({ meta }, index) => meta.compact ? [index] : [])} full={Object.keys(full).map(Number).filter(index => !full[index].size)} onSelect={select} onClose={() => setImportNote(null)} />}
    {pictureError && <div class="banner" role="alert"><span>The file was not added: {pictureError}</span><span class="spacer" /><button class="btn is-small" onClick={() => setPictureError(null)}>Close</button></div>}
    <div class={`editor-main${panel.open ? '' : ' is-closed'}${panel.narrow ? ' is-narrow' : ''}${reviewing && ai.items.length ? ' is-reviewing' : ''}${listed ? ' is-listing' : ''}`} style={{ '--panel-width': `${panel.width}px` }}>
      <SlideList deck={deck} manifests={state.manifests} diagnostics={state.diagnostics} full={full} selectedIndex={selectedIndex} range={state.range} page={drawing.page} drawn={drawing.count} act={act} proposed={ai.open.length ? { ...ai.marks, shown: ai.shown, onNew: ai.onNew, show: item => { panel.show('ai'); ai.show(item) } } : null} />
      <Preview source={state.source} overrides={overrides} selection={{ index: selectedIndex, slideId: slide?.id ?? null }} reloadKey={previewKey} onCanvas={onCanvas} canvasRev={state.canvasRev} commandRef={canvas}
        cover={<>
          {ai.proposal && <ProposalStage proposal={ai.proposal} look={ai.look} onLook={ai.setLook} label={nameOf(ai.shown, ai.slideOf(ai.shown), ai.afterOf(ai.shown))} page={drawing.page} index={ai.shown.key === null ? null : ai.slideOf(ai.shown)}
            width={deck.deckConfig.width ?? 1920} height={deck.deckConfig.height ?? 1080} reloadKey={previewKey}>
            <button type="button" class="btn is-small is-primary" onClick={() => ai.accept([ai.shown])}>Accept</button><button type="button" class="btn is-small" onClick={() => ai.reject([ai.shown])}>Reject</button>
          </ProposalStage>}
          <PictureDrop onFiles={addPictures} onData={addData} onCode={addCode} /></>} width={deck.deckConfig.width ?? 1920} height={deck.deckConfig.height ?? 1080}
        below={ai.onNew ? <p class="notes-bar is-waiting">This slide is not in your talk yet. Accept it to change it or its notes yourself.</p> : <>{(tooFull || offer) && <FullSlide found={tooFull} parts={spread} offer={offer} onMove={() => takeOffer(offer.moved)} onBeside={() => takeOffer(offer.beside)} onCompact={() => slideEdit((d, id) => setSlideMeta(d, id, { compact: tooFull.size }))} onSplit={() => edit(d => splitSlide(d, selectedIndex, tooFull.fill) ?? d.source)} onShorten={() => askAi('shorten')} />}<NotesBar deck={deck} slide={slide} diagnostics={state.diagnostics} warnings={state.warnings} full={full} selectedIndex={selectedIndex} onSelect={select} slideEdit={slideEdit} /></>}
        onState={index => { if (index !== stateRef.current.selectedIndex) select(index) }}
        onRendered={(info, page) => { setDrawing(({ count }) => ({ page, count: count + 1 })); dispatch({ type: 'previewRendered', ...info }) }} />
      {panel.open && <aside class="editor-panel" aria-label="Settings">
        <Resizer onResize={panel.resize} min={260} />
        <SidePanel state={state} view={panel.view} picked={shown} edit={edit} slideEdit={slideEdit} addPictures={addPictures} writePicked={writePicked} pickFile={pickFile} takenRooms={takenRooms}
          onView={panel.show} onClose={panel.close} onEditLayout={id => setStudio({ open: id })} onDesignPage={openDesign} overrides={overrides} ai={ai} wanted={wanted} onWanted={setWanted} translation={translation} onAskAi={askAi} onRedraw={askRedraw}
          command={value => canvas.current?.(value)} onSelect={select} onInsert={insert} present={present} home={home} reloadPreview={reloadPreview} onDraw={draw} drawn={inked} page={drawing.page} rendered={drawing.count}
          onListed={() => edit(d => insertSlide(d, d.slides.length, '# References\n\n<bibliography />'))} />
      </aside>}
      <Rail view={panel.view} open={panel.open} listed={listed} onList={() => setListed(!listed)} onPress={id => { setListed(false); if (id === 'ai' && panel.view !== 'ai' && !ai.run && !ai.open.length) setTranslating(null); panel.press(id) }} counts={{ ai: ai.open.length ? { count: ai.open.length, text: `${ai.open.length} changes to decide on` } : null }} />
    </div>
    {drawingOn !== null && <DrawingLayer deck={deck} start={drawingOn} onClose={() => { setDrawingOn(null); setInked(count => count + 1); reloadPreview() }} />}
    {DeckMenu && <DeckMenu flush={flush} commands={more} />}
    {design && <iframe class="design-layer" title="Themes and palettes" src={design} />}
    {adding && <AddLanguage languages={languages} onClose={() => setAdding(false)} />}
    {leaving && <LeaveDialog count={ai.open.length} onClose={() => setLeaving(null)} onGo={() => { setLeaving(null); ai.stop(); leaving.go() }} />}
    {sheets && <SheetDialog file={sheets.file} sheets={sheets.sheets} onPick={sheets.pick} onClose={() => sheets.pick(null)} />}
    {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} />}
    {picker && <LayoutPicker deck={deck} layouts={state.manifests.layouts} overrides={overrides} onNewLayout={() => { setPicker(false); setStudio({ open: null }) }} onAsk={() => { setPicker(false); askAi('new') }} onPick={actions.pick} onOutline={() => { setPicker(false); setOutline(true) }} onInclude={() => { setPicker(false); setInclude(true) }} onClose={() => setPicker(false)} />}
    {include && <IncludeDialog onInsert={text => { actions.insertSlides(text); setInclude(false) }} onClose={() => setInclude(false)} />}
    {outline && <OutlineForm emptyDeck={!deck.slides.length} onInsert={slides => { actions.insertSlides(slides.join('\n---\n')); setOutline(false) }} onClose={() => setOutline(false)} />}
  </div>
}
