import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { slideTitle, slideDiagnostics } from '../model.js'
import { pickSlides } from '../slides.js'
import { Menu } from './Menu.jsx'
import { SlidePictures } from './SlidePictures.jsx'
import { nameOf } from './ChangeCard.jsx'

const VIEW = 'mdeck-editor-slides'
const isMac = /Mac|iP(?:hone|ad)/.test(navigator.platform)
const key = (mac, other) => isMac ? mac : other

// The deck's slides, as pictures or as a list of titles: selected, moved and
// changed here. `act` has what can be done to the selected ones (App.jsx).
export function SlideList({ deck, manifests, diagnostics, full = {}, selectedIndex, range, page, drawn, act, proposed = null }) {
  const count = deck.slides.length
  const [titles, setTitles] = useState(() => { try { return localStorage.getItem(VIEW) === 'titles' } catch { return false } })
  const show = next => { setTitles(next); try { localStorage.setItem(VIEW, next ? 'titles' : 'pictures') } catch {} }
  const [menu, setMenu] = useState(null)
  const [gap, setGap] = useState(null)
  const dragged = useRef(null)
  const list = useRef(null)
  // While a slide that an AI proposed shows, none of the talk's is marked.
  const onNew = !!proposed?.onNew
  const inList = () => list.current?.contains(document.activeElement)
  const { width = 1920, height = 1080 } = deck.deckConfig

  // The slide shown is in view and, when the keys are here, has the focus.
  useEffect(() => {
    const item = list.current?.querySelector(onNew ? '.slide-proposed [aria-pressed=true]' : '.is-shown')
    item?.scrollIntoView?.({ block: 'nearest' })
    if (inList() && !document.activeElement.matches('input')) item?.focus({ preventScroll: true })
  }, [selectedIndex, count, titles, onNew && proposed.shown.id])

  const pick = (index, event = {}) => act.select(pickSlides({ range, selectedIndex }, index, { shift: event.shiftKey, mod: event.metaKey || event.ctrlKey }))
  const keys = event => {
    // What the keys do to a slide is for those of the talk; the arrows go on to them.
    if (event.target.matches('input') || event.target.closest('.slide-proposed')) return
    const mod = event.metaKey || event.ctrlKey, name = event.key.toLowerCase()
    const take = work => { event.preventDefault(); event.stopPropagation(); work() }
    if (name === 'delete' || name === 'backspace') return take(act.remove)
    if (mod && name === 'd') return take(act.duplicate)
    if (mod && name === 'a') return take(() => act.select({ index: selectedIndex, range: deck.slides.map((_, index) => index) }))
    const by = { arrowup: -1, arrowleft: -1, arrowdown: 1, arrowright: 1 }[name]
    if (by && event.altKey) return take(() => act.moveBy(by))
    // With Shift the other end of what is selected moves.
    if (by && event.shiftKey) return take(() => {
      const far = range[0] === selectedIndex ? range.at(-1) : range[0], to = Math.max(0, Math.min(count - 1, far + by))
      act.select(pickSlides({ range, selectedIndex }, to, { shift: true }))
    })
    if (name === 'home') return take(() => act.select({ index: 0 }))
    if (name === 'end') return take(() => act.select({ index: count - 1 }))
  }
  // The browser's own copy and paste, so that they need no permission.
  useEffect(() => {
    const on = work => event => { if (inList() && !document.activeElement.matches('input')) work(event) }
    const copy = on(event => { event.preventDefault(); event.clipboardData.setData('text/plain', now.current.act.copy()); if (event.type === 'cut') now.current.act.remove() })
    const paste = on(event => { if (now.current.act.paste(event.clipboardData.getData('text/plain'))) event.preventDefault() })
    for (const type of ['copy', 'cut']) document.addEventListener(type, copy)
    document.addEventListener('paste', paste)
    return () => { for (const type of ['copy', 'cut']) document.removeEventListener(type, copy); document.removeEventListener('paste', paste) }
  }, [])
  const now = useRef(null)
  now.current = { act }

  const openMenu = (index, at) => {
    if (!range.includes(index)) act.select({ index })
    setMenu({ index, at })
  }
  const menuItems = () => {
    const chosen = range.includes(menu.index) ? range : [menu.index]
    const several = chosen.length > 1, what = several ? `${chosen.length} slides` : 'slide'
    const hidden = chosen.every(index => deck.slides[index]?.meta.hidden === true)
    return [
      { icon: 'add', label: 'New slide after it', keys: key('⌘↩', 'Ctrl+Enter'), run: act.add }, '-',
      { icon: 'copy', label: `Duplicate ${what}`, keys: key('⌘D', 'Ctrl+D'), run: act.duplicate },
      { icon: 'page', label: `Copy ${what}`, keys: key('⌘C', 'Ctrl+C'), run: act.copyOut },
      { icon: 'download', label: 'Paste after it', keys: key('⌘V', 'Ctrl+V'), run: act.pasteHere, disabled: !act.hasCopy() }, '-',
      { icon: 'up', label: 'Move up', keys: key('⌥↑', 'Alt+↑'), run: () => act.moveBy(-1), disabled: chosen[0] === 0 },
      { icon: 'down', label: 'Move down', keys: key('⌥↓', 'Alt+↓'), run: () => act.moveBy(1), disabled: chosen.at(-1) === count - 1 }, '-',
      { icon: hidden ? 'eye' : 'eye-off', label: hidden ? 'Show in the talk' : 'Hide in the talk', run: () => act.hide(!hidden) },
      !several && (sectionOf(deck.slides[menu.index]) == null
        ? { icon: 'fold', label: 'Start a section here', run: () => act.section(menu.index, 'New section') }
        : { icon: 'fold', label: 'Remove the name of the section', run: () => act.section(menu.index, null) }), '-',
      { icon: 'trash', label: `Delete ${what}`, keys: key('⌫', 'Del'), run: act.remove },
    ]
  }

  const over = (event, index) => {
    if (!dragged.current) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const box = event.currentTarget.getBoundingClientRect()
    const next = event.clientY < box.top + box.height / 2 ? index : index + 1
    if (next !== gap) setGap(next)
  }
  const end = () => { dragged.current = null; setGap(null) }
  const drop = event => { event.preventDefault(); const moved = dragged.current, to = gap; end(); if (moved && to != null) act.move(moved, to) }

  // New slides an AI proposed, where they would stand.
  const newAt = place => (proposed?.added ?? []).filter(({ at }) => at === place).map(({ item }) => <li key={item.id} role="presentation" class="slide-proposed">
    <button type="button" aria-pressed={onNew && proposed.shown === item} onClick={() => proposed.show(item)}><Icon name="ai" size={13} /><span>{nameOf(item, place)}</span></button></li>)

  return <nav class="slide-list" aria-label="Slides">
    <div class="slide-list-head">
      <button type="button" class="btn is-small" onClick={act.add} title={`New slide after the selected one (${key('⌘↩', 'Ctrl+Enter')})`}><Icon name="add" size={14} />New slide</button>
      <span class="spacer" />
      <button type="button" class="btn is-small is-icon is-quiet" aria-pressed={titles} title={titles ? 'Show pictures' : 'Show titles'} aria-label={titles ? 'Show pictures' : 'Show titles'} onClick={() => show(!titles)}><Icon name={titles ? 'grid' : 'list'} size={15} /></button>
    </div>
    {count === 0 && <p class="empty">No slides yet. Add one to get started.</p>}
    <div class="slide-scroll">
      <div class={`slide-rows${titles ? ' is-titles' : ''}`}>
        <ol role="listbox" aria-multiselectable="true" aria-label="Slides" ref={list} onKeyDown={keys} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setGap(null) }}>
          {deck.slides.map((slide, index) => {
            const manifest = manifests.layouts[slide.meta.layout ?? 'generic']
            const title = slideTitle(slide, index, manifest)
            const problems = slideDiagnostics(diagnostics, slide)
            const error = problems.some(d => d.severity === 'error')
            const hidden = slide.meta.hidden === true, shown = index === selectedIndex, marked = !onNew, section = sectionOf(slide)
            const classes = ['outline-item', shown && marked && 'is-shown', range.includes(index) && marked && 'is-selected', hidden && 'is-hidden', gap === index && 'is-drop-before', gap === count && index === count - 1 && 'is-drop-after']
            return [
              ...(index === 0 ? newAt(0) : []),
              section != null && <li class="slide-section" role="presentation" key={`s${index}`}><SectionName name={section} onChange={name => act.section(index, name)} /></li>,
              <li key={index} class={classes.filter(Boolean).join(' ')} role="option" aria-selected={range.includes(index) && marked} aria-label={`${index + 1}: ${title}${hidden ? ', hidden' : ''}${full[index] ? ', too full' : ''}${error ? ', has a mistake' : ''}`}
                tabIndex={shown ? 0 : -1} draggable={count > 1}
                onClick={event => { pick(index, event); event.currentTarget.focus({ preventScroll: true }) }}
                onContextMenu={event => { event.preventDefault(); const box = event.currentTarget.getBoundingClientRect(); openMenu(index, event.clientX || event.clientY ? { left: event.clientX, top: event.clientY } : { left: box.left + 40, top: box.top + 20 }) }}
                onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index + 1)); dragged.current = range.includes(index) ? range : [index] }}
                onDragOver={event => over(event, index)} onDrop={drop} onDragEnd={end}>
                <span class="num">{index + 1}</span>
                {titles ? <span class="title">{title}</span> : <span class="slide-spot" style={{ aspectRatio: `${width} / ${height}` }} />}
                <span class="outline-marks">
                  {problems.length > 0 && <span class={`dot${error ? '' : ' is-warning'}`} title={problems[0].message} />}
                  {full[index] && !problems.length && <span class="dot is-warning is-full" title="Too full: more on it than fits" />}
                  {proposed?.changed.has(index) && <span class="ai-mark" title="An AI proposed a change here"><Icon name="ai" size={14} /></span>}
                  {hidden && <span class="slide-off" title="Hidden in the talk"><Icon name="eye-off" size={13} /></span>}
                </span>
                <button type="button" class="slide-more" tabIndex={-1} aria-label={`More for slide ${index + 1}`} title="Duplicate, hide, delete and more"
                  onClick={event => { event.stopPropagation(); const box = event.currentTarget.getBoundingClientRect(); openMenu(index, { left: box.left, top: box.bottom + 4 }) }}>⋯</button>
              </li>,
              ...newAt(index + 1)]
          })}
        </ol>
        {!titles && <SlidePictures page={page} drawn={drawn} />}
      </div>
    </div>
    {menu && <Menu items={menuItems()} at={menu.at} label={`Slide ${menu.index + 1}`} onClose={() => setMenu(null)} />}
  </nav>
}

// The section a slide starts; the slides after it are in it, too.
const sectionOf = slide => { const { section, part, layout } = slide.authoredMeta; const name = section ?? (layout === 'chapter' ? part : null); return name == null ? null : String(name) }

function SectionName({ name, onChange }) {
  const [draft, setDraft] = useState(name)
  useEffect(() => setDraft(name), [name])
  const field = useRef(null)
  // A new one waits for its name.
  useEffect(() => { if (name === 'New section') { field.current.focus(); field.current.select() } }, [])
  return <input type="text" ref={field} aria-label="Name of the section" value={draft} onInput={event => setDraft(event.currentTarget.value)}
    onChange={() => { if (draft !== name) onChange(draft.trim() || null) }} onKeyDown={event => { event.stopPropagation(); if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur() }} />
}
