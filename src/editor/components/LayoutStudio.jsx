// The layout page, over the editor: the deck's own layouts, made by placing
// areas on a slide, as a slide master. Everything here is a draft until Done,
// which saves the layouts and changes the slides that use them.
import { h } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { orderLayouts } from '../../core/layoutOrder.js'
import { slideSourceText } from '../../core/editDeck.js'
import { parseSlides } from '../../core/parseSlides.js'
import { slideTitle } from '../../core/outline.js'
import { changeLayout, starterDeck } from '../model.js'
import * as layouts from '../layouts.js'
import { saveExtension, deleteExtension } from '../api.js'
import { AreaOverlay, AreaSketch } from './AreaOverlay.jsx'
import { AreaForm, LayoutForm } from './AreaForm.jsx'
import { SlidePicture } from './SlidePicture.jsx'
import { shownKeys } from '../keys.js'

const ADD = [['title', 'heading', 'Title'], ['text', 'text', 'Text'], ['slot', 'columns', 'Another text'], ['picture', 'picture', 'Picture']]
const ADD_FIXED = [['words', 'text', 'Words'], ['image', 'picture', 'Picture'], ['box', 'box', 'Box']]
const EDITABLE = 'input:not([type="checkbox"]), textarea, select'

// What the page starts with: the layout `open`, or a copy of it to change when
// it is not one made of areas; without `open` a new one.
function startWith({ open, manifests, deck, slide, margins }) {
  const own = Object.values(manifests.layouts).filter(manifest => manifest.source === 'local' && manifest.areas).map(layouts.draftOf)
  const state = { drafts: Object.fromEntries(own.map(draft => [draft.id, draft])), take: {}, current: null }
  if (open && state.drafts[open]) return { ...state, current: open }
  return withNew(state, manifests.layouts[open] ?? null, { manifests, deck, slide, on: open ? 'slide' : 'new', margins })
}
const titlesOf = (state, manifests) => new Set([...Object.values(manifests.layouts), ...Object.values(state.drafts)].map(item => item.title))
function withNew(state, from, { manifests, deck, slide, on = 'new', margins }) {
  const titles = titlesOf(state, manifests)
  const base = from && from.id !== 'blank' ? `My ${from.title.toLowerCase()}` : 'My layout'
  let title = base, n = 2
  while (titles.has(title)) title = `${base} ${n++}`
  const draft = layouts.draftFrom(from, { margins, title, taken: new Set([...Object.keys(manifests.layouts), ...Object.keys(manifests.themes), ...Object.keys(manifests.palettes), ...Object.keys(state.drafts)]) })
  const take = { from: from?.id ?? null, title: from?.title ?? null, count: from ? layouts.usesOf(deck, from.id) : 0, slide, on: on === 'slide' && !deck.slides[slide] ? 'new' : on }
  return { drafts: { ...state.drafts, [draft.id]: draft }, take: { ...state.take, [draft.id]: take }, current: draft.id }
}

/** `onDone({ registry, apply })`: what was saved, and the change to the deck (deck → source, or { source, index } to go to a slide). */
export function LayoutStudio({ open, deck, manifests, selectedIndex, onDone, onClose, onAsk }) {
  const { theme: themeId = 'neue' } = deck.deckConfig
  const theme = manifests.themes[themeId]
  const size = { width: deck.deckConfig.width ?? 1920, height: deck.deckConfig.height ?? 1080 }
  const margins = useMemo(() => layouts.marginsOf(theme?.tokens, size), [theme])
  const palette = manifests.palettes[deck.deckConfig.palette ?? theme?.palette]
  const colors = palette?.[deck.deckConfig.appearance ?? theme?.appearance ?? 'light'] ?? palette?.light ?? {}

  // ─── The drafts, with an undo of their own ──────────────────────────────
  const [state, setState] = useState(() => startWith({ open, manifests, deck, slide: selectedIndex, margins }))
  const [first] = useState(state)
  const now = useRef(state)
  const history = useRef({ past: [], future: [], group: null, at: 0 })
  const put = next => { now.current = next; setState(next) }
  // Steps of one group in quick succession, such as typing, are one change.
  const change = (next, group = null) => {
    const { past, group: last, at } = history.current, time = Date.now()
    const same = group && group === last && time - at < 1000
    history.current = { past: same ? past : [...past, now.current], future: [], group, at: time }
    put(next)
  }
  const step = (from, to) => {
    const next = history.current[from].at(-1)
    if (!next) return
    history.current = { ...history.current, [from]: history.current[from].slice(0, -1), [to]: [...history.current[to], now.current], group: null }
    setSelected(null)
    put(next)
  }
  const undo = () => step('past', 'future'), redo = () => step('future', 'past')

  const [selected, setSelected] = useState(null)
  const [example, setExample] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const draft = state.drafts[state.current] ?? null
  const area = draft?.areas[selected] ?? null
  const withDraft = (more, from = now.current) => ({ ...from, drafts: { ...from.drafts, [from.current]: { ...from.drafts[from.current], ...more } } })
  const setDraft = (more, group) => change(withDraft(more), group && `${state.current}:${group}`)
  const editArea = (more, group) => setDraft({ areas: layouts.setArea(draft.areas, selected, more) }, group && `${selected}:${group}`)
  const setAreas = ({ areas, index }) => { setDraft({ areas }); setSelected(index) }
  const show = id => { put({ ...now.current, current: id }); setSelected(null) }
  const add = from => { change(withNew(now.current, from, { manifests, deck, slide: selectedIndex, margins })); setSelected(null) }
  const removeArea = () => { setDraft({ areas: draft.areas.filter((_, index) => index !== selected) }); setSelected(null) }
  // While the pointer moves the place is only shown; letting go is the change.
  const before = useRef(null)
  const place = (index, to, done) => {
    before.current ??= now.current
    const next = withDraft({ areas: layouts.setArea(now.current.drafts[now.current.current].areas, index, to) })
    if (!done) return put(next)
    const start = before.current
    before.current = null
    now.current = start
    if (layouts.PLACE.some(key => start.drafts[start.current].areas[index][key] !== to[key])) change(next); else put(start)
  }

  // ─── Keys ───────────────────────────────────────────────────────────────
  const keys = useRef(null)
  keys.current = event => {
    const mod = event.metaKey || event.ctrlKey, key = event.key.toLowerCase()
    const take = action => { event.preventDefault(); action() }
    if (mod && key === 'z') return take(event.shiftKey ? redo : undo)
    if (mod && key === 'y') return take(redo)
    if (event.target.closest?.(EDITABLE)) return
    if (key === 'escape') return take(() => { setSelected(null); document.activeElement?.blur?.() })
    if (!area) return
    if (key === 'delete' || key === 'backspace') return take(removeArea)
    if (mod && key === 'd') return take(() => setAreas(layouts.copyArea(draft.areas, selected)))
    const by = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key]
    if (!by || mod || event.target.closest?.('button')) return
    const far = event.shiftKey ? 5 : 0.5
    take(() => editArea(layouts.keepOn({ ...area, x: area.x + by[0] * far, y: area.y + by[1] * far }), 'nudge'))
  }
  useEffect(() => {
    const onKey = event => keys.current(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ─── Saving ─────────────────────────────────────────────────────────────
  const isNew = id => !manifests.layouts[id]
  const changed = Object.values(state.drafts).filter(item => isNew(item.id) || layouts.layoutToml(item) !== layouts.layoutToml(layouts.draftOf(manifests.layouts[item.id])))
  const removed = Object.keys(first.drafts).filter(id => !isNew(id) && !state.drafts[id])
  const dirty = changed.length > 0 || removed.length > 0
  const touched = useRef(false)
  touched.current = dirty && state !== first
  useEffect(() => {
    const leaving = event => { if (touched.current) event.preventDefault() }
    window.addEventListener('beforeunload', leaving)
    return () => window.removeEventListener('beforeunload', leaving)
  }, [])

  const done = async () => {
    const nameless = changed.find(item => !item.title.trim())
    if (nameless) { show(nameless.id); return setError('Give the layout a name.') }
    const bare = changed.find(item => !item.areas.length)
    if (bare) { show(bare.id); return setError('Put at least one area on the slide.') }
    setBusy(true)
    setError(null)
    try {
      let registry = null
      const saved = [], taken = new Set([...Object.keys(manifests.layouts), ...Object.keys(manifests.themes), ...Object.keys(manifests.palettes)])
      for (const item of changed) {
        // A new layout gets its id from the name it has in the end.
        const id = isNew(item.id) ? layouts.freeId(item.title, taken) : item.id
        taken.add(id)
        const final = { ...item, id }
        ;({ registry } = await saveExtension('layout', id, { 'extension.toml': layouts.layoutToml(final) }))
        saved.push({ id, manifest: layouts.draftManifest(final), take: state.take[item.id] })
      }
      for (const id of removed) ({ registry } = await deleteExtension('layout', id))
      const apply = deck => {
        let source = deck.source
        const next = (...args) => { source = layouts.changeLayouts(source === deck.source ? deck : parseSlides(source), ...args) }
        for (const { id, manifest, take } of saved) {
          if (!take) next(id, id, manifest)
        }
        // Those for a new slide last, so that the numbers of the others still count.
        const made = saved.filter(item => item.take).sort((a, b) => (a.take.on === 'new') - (b.take.on === 'new'))
        for (const { manifest, take } of made) source = layouts.takeLayout(parseSlides(source), take, manifest)
        for (const id of removed) next(id, 'generic', manifests.layouts.generic)
        // The new slide is the one to go on with.
        return made.some(item => item.take.on === 'new') ? { source, index: Math.min(selectedIndex + 1, parseSlides(source).slides.length - 1) } : source
      }
      touched.current = false
      onDone({ registry, apply, layouts: [...saved.map(item => item.id), ...removed] })
    } catch (caught) { setError(caught.message); setBusy(false) }
  }

  // ─── What the slide in the middle shows ─────────────────────────────────
  const slide = deck.slides[selectedIndex]
  const canShowSlide = slide && !slide.include
  const manifest = useMemo(() => draft && layouts.draftManifest(draft), [draft])
  const overrides = useMemo(() => manifest && { layouts: { [manifest.id]: manifest } }, [manifest])
  // The areas change with every step of a drag; the slide's text only with its areas' names.
  const regions = manifest && Object.keys(manifest.regions).join()
  const source = useMemo(() => {
    if (!manifest) return ''
    if (example || !canShowSlide) return starterDeck(deck, manifest)
    const alone = parseSlides(starterDeck(deck, { starter: slideSourceText(deck, slide.id) }))
    return alone.slides[0] ? changeLayout(alone, alone.slides[0].id, manifest.id, manifest) : starterDeck(deck, manifest)
  }, [manifest?.id, regions, example, deck, slide])

  const inCode = Object.values(manifests.layouts).filter(item => item.source === 'local' && !item.areas)
  const bases = [{ id: 'blank', title: 'Empty slide' }, ...orderLayouts(Object.values(manifests.layouts).filter(item => item.source !== 'local' && !item.areas))]
  const usesNow = id => layouts.usesOf(deck, id)

  return <div class="editor">
    <header class="editor-topbar">
      <Icon name="columns" size={18} />
      <h1>Layouts</h1>
      <span class="muted">Slides that use a layout follow it</span>
      {error && <span class="editor-status is-error" role="alert">{error}</span>}
      <span class="spacer" />
      <button class="btn is-small" onClick={undo} disabled={!history.current.past.length} title={`Undo (${shownKeys('⌘Z')})`}>Undo</button>
      <button class="btn is-small" onClick={redo} disabled={!history.current.future.length} title={`Redo (${shownKeys('⇧⌘Z')} or ${shownKeys('⌘Y')})`}>Redo</button>
      <button class="btn is-small" onClick={onClose} disabled={busy}>{dirty ? 'Cancel' : 'Close'}</button>
      <button class="btn is-small is-primary" onClick={done} disabled={busy || !dirty}>{busy ? 'Saving…' : 'Done'}</button>
    </header>
    <div class="editor-main" style={{ gridTemplateColumns: '220px minmax(0, 1fr) 320px' }}>
      <nav class="editor-panel" aria-label="Layouts">
        <div class="panel-section-head"><h2 class="section-title">Of this deck</h2></div>
        <ul class="studio-layouts">
          {Object.values(state.drafts).map(item => <li key={item.id}><button type="button" class={`theme-choice${item.id === state.current ? ' is-active' : ''}`} aria-pressed={item.id === state.current} onClick={() => show(item.id)}>
            <AreaSketch areas={item.areas} /><strong>{item.title || 'Without a name'}</strong><small>{isNew(item.id) ? 'new' : `${usesNow(item.id)} ${usesNow(item.id) === 1 ? 'slide' : 'slides'}`}</small></button></li>)}
          {inCode.map(item => <li key={item.id} class="hint-text">{item.title}: written in code, so it is changed in its file</li>)}
          {!Object.keys(state.drafts).length && !inCode.length && <li class="hint-text">None yet. Start with one of these:</li>}
        </ul>
        <div class="panel-section-head"><h2 class="section-title">New, starting from</h2></div>
        <ul class="studio-layouts is-small">
          <li><button type="button" class="btn is-small" disabled={busy || dirty} title={dirty ? 'Finish or cancel this layout first' : 'An AI proposes layouts for the slide you came from'} onClick={onAsk}><Icon name="ai" size={14} />Ask AI</button></li>
          {bases.map(item => <li key={item.id}><button type="button" class="theme-choice" title={`A new layout like “${item.title}”`} onClick={() => add(item)}><AreaSketch areas={layouts.presetAreas(item.id, margins)} /><small>{item.title}</small></button></li>)}
        </ul>
      </nav>
      <section class="preview" onPointerDown={event => { if (!event.target.closest('.studio-slide, .preview-bar')) setSelected(null) }}>
        {draft && <>
          <div class="preview-bar studio-add">
            <span class="muted">Each slide’s own:</span>
            {ADD.map(([kind, icon, name]) => <button key={kind} class="btn is-small" title={`Add: ${name.toLowerCase()}`} disabled={['title', 'text'].includes(kind) && draft.areas.some(area => area.kind === kind)} onClick={() => setAreas(layouts.addArea(draft.areas, kind))}><Icon name={icon} size={15} />{name}</button>)}
            <span class="muted">On every slide:</span>
            {ADD_FIXED.map(([kind, icon, name]) => <button key={kind} class="btn is-small" title={`Add the same ${name.toLowerCase()} to every slide`} onClick={() => setAreas(layouts.addArea(draft.areas, kind))}><Icon name={icon} size={15} />{name}</button>)}
          </div>
          <div class="preview-frame">
            <div class="studio-slide" style={{ aspectRatio: `${size.width} / ${size.height}`, '--studio-ratio': size.width / size.height }}>
              <SlidePicture source={source} overrides={overrides} {...size} />
              <AreaOverlay areas={draft.areas} selected={selected} margin={margins} onSelect={setSelected} onPlace={place} />
            </div>
          </div>
          <div class="preview-tools">
            <span class="segmented" role="group" aria-label="What the slide shows">
              <button type="button" class={example ? 'is-active' : ''} aria-pressed={example} onClick={() => setExample(true)}>Example</button>
              <button type="button" class={example ? '' : 'is-active'} aria-pressed={!example} disabled={!canShowSlide} onClick={() => setExample(false)}>Slide {selectedIndex + 1}{canShowSlide && slideTitle(slide) ? `: ${slideTitle(slide).slice(0, 30)}` : ''}</button>
            </span>
            <span class="spacer" />
            <span>Drag an area to move it, its edges to resize it</span>
          </div>
        </>}
        {!draft && <p class="empty">Choose a layout on the left, or start a new one.</p>}
      </section>
      <aside class="editor-panel" aria-label="Settings">
        {area ? <AreaForm key={`${draft.id}:${selected}`} area={area} index={selected} count={draft.areas.length} colors={colors} onChange={editArea} onRemove={removeArea}
          onCopy={() => setAreas(layouts.copyArea(draft.areas, selected))} onMove={to => setAreas(layouts.moveArea(draft.areas, selected, to))} />
          : draft && <LayoutForm key={draft.id} draft={draft} uses={usesNow(draft.id)} areas={draft.areas} take={state.take[draft.id] ?? null} hasSlide={!!slide} onChange={setDraft}
            onTake={on => change({ ...now.current, take: { ...now.current.take, [draft.id]: { ...now.current.take[draft.id], on } } })}
            onSelect={setSelected} onMove={(from, to) => setDraft({ areas: layouts.moveArea(draft.areas, from, to).areas })}
            onRemove={() => { const { [draft.id]: gone, ...drafts } = now.current.drafts; change({ ...now.current, drafts, current: Object.keys(drafts)[0] ?? null }) }} />}
      </aside>
    </div>
  </div>
}
