import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { baseSlideId, inkOrder, inkPaint, strokePath } from '../../core/ink.js'
import { slideTitle } from '../../core/outline.js'
import { dropDrawings, loadDrawings } from '../api.js'
import { Drop } from './Drop.jsx'

/** The drawings on the slides: drawing more, looking through them, dropping them. */
export function DrawingsPanel({ state, onDraw, onSelect, drawn, reloadPreview }) {
  const [found, setFound] = useState(null)
  const [error, setError] = useState(null)
  const take = work => work.then(next => { setFound(next); setError(null) }, problem => setError(problem.message))
  const drop = id => take(dropDrawings(id)).then(reloadPreview)
  useEffect(() => { take(loadDrawings()) }, [drawn])
  const slide = state.deck.slides[state.selectedIndex]
  const { slides = [], ink } = found ?? {}
  return <div class="form">
    <p class="hint-text">Write on a slide with a pen, a finger or the mouse: underline, circle, work something out. Drawings stay on top of the slide and are kept with the talk.</p>
    <button type="button" class="btn is-primary" disabled={!slide || !!slide.include || slide.meta.hidden === true} onClick={() => onDraw(state.selectedIndex)}><Icon name="pen" size={15} />Draw on this slide</button>
    <p class="hint-text">While you present, <kbd>D</kbd> starts and ends drawing. A pen on a tablet draws right away.</p>
    {error && <p class="insert-error" role="alert">{error}</p>}
    {found && <h3 class="panel-title">On your slides</h3>}
    {found && !slides.length && <p class="hint-text">Nothing is drawn yet.</p>}
    {slides.map(({ id, slide: number, title, strokes, pages }) => <section class="drawn" key={id}>
      <button type="button" class="drawn-picture" disabled={!number} title={number ? 'Draw on it' : undefined} aria-label={number ? `Draw on slide ${number}` : 'Drawing without its slide'} onClick={() => onDraw(number - 1)}>
        <svg viewBox={`0 0 ${ink.width} ${ink.height}`} aria-hidden="true">{inkOrder(ink.slides[id] ?? []).map(stroke => <path key={stroke.id} d={strokePath(stroke)} fill={inkPaint(stroke.color)} stroke={inkPaint(stroke.color)} stroke-width="8" opacity={stroke.tool === 'highlighter' ? 0.4 : 1} />)}</svg>
      </button>
      <h4>{number ? <button type="button" class="text-link" onClick={() => onSelect(number - 1)}>Slide {number}</button> : <span class="muted">Its slide is gone</span>} {title}</h4>
      <p class="muted">{[strokes && `${strokes} ${strokes === 1 ? 'stroke' : 'strokes'}`, pages && `${pages} blank ${pages === 1 ? 'page' : 'pages'} beside it`].filter(Boolean).join(', ')}</p>
      <Drop label="Remove" onClick={() => drop(baseSlideId(id))} />
    </section>)}
    {slides.length > 1 && <div><Drop label="Remove all drawings" onClick={() => drop()} /></div>}
  </div>
}

/** The talk over the editor, with the pen in hand. */
export function DrawingLayer({ deck, start, onClose }) {
  const frame = useRef(null)
  const [index, setIndex] = useState(start)
  // The last strokes are still on their way to where they are kept.
  const [closing, setClosing] = useState(false)
  const done = () => { setClosing(true); setTimeout(onClose, 500) }
  const shown = deck.slides.map((slide, i) => [slide, i]).filter(([slide]) => !slide.meta.hidden).map(([, i]) => i)
  const at = shown.indexOf(index)
  const stage = () => frame.current?.contentDocument?.querySelector('deck-stage')
  useEffect(() => {
    // Drawing starts once the slides are there.
    const wait = setInterval(() => { const slides = stage(); if (!slides?.length || !slides.hasAttribute('data-ink-enabled')) return; clearInterval(wait); slides.inking = true; frame.current.contentWindow.focus() }, 80)
    const keys = event => { if (event.key === 'Escape') { event.stopPropagation(); done() } }
    window.addEventListener('keydown', keys, true)
    return () => { clearInterval(wait); window.removeEventListener('keydown', keys, true) }
  }, [])
  const go = next => {
    const slides = stage(), section = slides?.querySelector(`:scope > section[data-slide-id="${CSS.escape(deck.slides[next].id)}"]`)
    if (!section) return
    slides.goTo([...slides.querySelectorAll(':scope > section[data-slide-id]:not([data-extra-page])')].indexOf(section))
    slides.inking = true
    setIndex(next)
  }
  return <div class="drawing-layer" role="dialog" aria-modal="true" aria-label="Draw on the slides" hidden={closing}>
    <div class="drawing-bar"><Icon name="pen" size={15} /><span>Slide {index + 1}: {slideTitle(deck.slides[index], index, null)}</span><span class="spacer" />
      <button type="button" class="btn is-small" disabled={at <= 0} onClick={() => go(shown[at - 1])}><Icon name="prev" size={14} />Previous</button>
      <button type="button" class="btn is-small" disabled={at >= shown.length - 1} onClick={() => go(shown[at + 1])}>Next<Icon name="next" size={14} /></button>
      <button type="button" class="btn is-small is-primary" onClick={done}><Icon name="check" size={14} />Done</button></div>
    <iframe ref={frame} title="Slide to draw on" src={`./?view=deck&embedded=1&draw=1#${encodeURIComponent(deck.slides[start].id)}`} />
  </div>
}
