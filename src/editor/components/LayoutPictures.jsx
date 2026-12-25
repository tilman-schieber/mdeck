import { h } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { starterDeck } from '../model.js'
import { SlidePictures } from './SlidePictures.jsx'

/**
 * Layouts to choose from, each as a picture of its example in the deck's look.
 * One page out of sight draws them all. `every`: all that may be shown here
 * in time, so that showing more of them needs no new drawing.
 */
export function LayoutPictures({ deck, layouts, every = layouts, overrides, current = null, details = false, onPick }) {
  const frame = useRef(null)
  const [page, setPage] = useState(null)
  const [drawn, setDrawn] = useState(0)
  const config = deck.configSource ? deck.source.slice(deck.configSource.start, deck.configSource.end) : ''
  // One slide for each, without the section it would start for the next ones.
  const source = useMemo(() => every.map((layout, i) => {
    const starter = layout.starter.split(/^---\s*$/m)[0].replace(/^(?:part|section):.*\n/m, '').trim()
    return i ? `---\n${starter}\n` : `${starterDeck(deck, { starter })}\n`
  }).join('\n'), [config, every.map(({ id, starter }) => id + starter).join()])
  const now = useRef(null)
  now.current = { source, overrides, selection: { index: 0, slideId: null } }
  // In braces for Safari, as in Preview.jsx.
  const show = () => { frame.current?.contentWindow?.postMessage({ deckSource: now.current }, location.origin) }
  useEffect(() => {
    const said = event => {
      if (event.source !== frame.current?.contentWindow || event.origin !== location.origin) return
      if (event.data?.deckEditorReady) show()
      if (event.data?.deckRendered?.slideCount) { setPage(frame.current.contentDocument); setDrawn(count => count + 1) }
    }
    window.addEventListener('message', said)
    return () => window.removeEventListener('message', said)
  }, [])
  useEffect(show, [source, overrides])
  const { width = 1920, height = 1080 } = deck.deckConfig
  const choices = [...layouts].sort((a, b) => every.indexOf(a) - every.indexOf(b))
  return <div class={`layout-pictures${details ? ' is-large' : ''}`} role="group" aria-label="Layouts">
    {choices.map(layout => <button type="button" key={layout.id} class={`theme-choice${layout.id === current ? ' is-active' : ''}`} aria-pressed={current == null ? undefined : layout.id === current} title={layout.description} onClick={() => onPick(layout)}>
      <span class="slide-spot" data-place={every.indexOf(layout)} style={{ aspectRatio: `${width} / ${height}` }} />
      <span class="theme-choice-name">{layout.title}</span>
      {details && layout.description && <small>{layout.description}</small>}
    </button>)}
    <SlidePictures page={page} drawn={drawn} />
    <iframe class="off-stage" ref={frame} src="./?editor=1&embedded=1" title="" tabIndex={-1} aria-hidden="true" style={{ width: `${width}px`, height: `${height}px` }} onLoad={show} />
  </div>
}
