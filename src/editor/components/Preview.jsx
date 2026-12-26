import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'

const PREVIEW_URL = './?editor=1&embedded=1'
const CANVAS_URL = `${PREVIEW_URL}&canvas=1`

// Hosts the deck runtime in editor mode and keeps it fed with the current
// source. Navigation inside the preview reports back so the outline follows.
// With `onCanvas` the slide can be edited in it: it gets what the frame says
// (canvas/canvas.js), and `commandRef` a function to tell the frame something.
// Its page then fills the whole place, with room for tools around the slide.
export function Preview({ source, selection, config = null, overrides = null, reloadKey = 0, width, height, onState, onRendered, bar = null, cover = null, below = null, total = 0, onCanvas = null, canvasRev = 0, commandRef = null }) {
  const frame = useRef(null)
  // Counts what the frame reported, so that each report gets the source: the
  // page may load before the runtime in it listens. 0 while it loads.
  const [ready, setReady] = useState(0)
  const reportReady = () => setReady(count => count + 1)
  const reported = useRef(null)
  // Safari drops what the frame still loads when the editor around it changes,
  // for example with the window's size, and leaves the page without its code.
  const again = useRef(0)
  const loaded = () => {
    const page = frame.current?.contentWindow
    if (!page || page.mdeckStarted || again.current >= 3) return reportReady()
    again.current++
    page.location.reload()
  }
  // In braces: returning the call would make it a tail call, and Safari then
  // names the frame itself as the message's source, which the runtime ignores.
  const post = message => { frame.current?.contentWindow?.postMessage(message, location.origin) }

  const onCanvasRef = useRef(onCanvas)
  onCanvasRef.current = onCanvas
  if (commandRef) commandRef.current = canvasCommand => { frame.current?.focus(); post({ canvasCommand }) }

  // A slide chosen while the frame was still drawing: what it drew was asked
  // for before that, so it is told again once it is there.
  const wanted = useRef(selection), drawn = useRef(0)
  wanted.current = selection
  const goThere = () => {
    const { index, slideId } = wanted.current
    if (reported.current !== null && reported.current !== index && index < drawn.current) post({ deckControl: { command: 'setState', value: { index, slideId, step: -1 } } })
  }

  useEffect(() => {
    const onMessage = event => {
      if (event.source !== frame.current?.contentWindow || event.origin !== location.origin) return
      const data = event.data ?? {}
      if (data.deckEditorReady) reportReady()
      if (data.canvasEdit || data.canvasKey || data.canvasPicture || data.canvasParts || 'canvasSelection' in data) onCanvasRef.current?.(data)
      if (data.deckRendered) { drawn.current = data.deckRendered.error ? 0 : data.deckRendered.slideCount; onRendered(data.deckRendered, frame.current.contentDocument); goThere() }
      if (data.deckStateChanged) {
        reported.current = data.deckStateChanged.index
        if (!['init', 'sync'].includes(data.reason)) onState(data.deckStateChanged.index); else goThere()
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  // Coalesce bursts of keystrokes into one push per tick. A timer rather than
  // requestAnimationFrame, which stalls in background tabs.
  const overridesKey = useMemo(() => JSON.stringify({ config, overrides }), [config, overrides])
  useEffect(() => {
    if (!ready) return
    const id = setTimeout(() => post({ deckSource: { source, selection: wanted.current, config, overrides, rev: canvasRev } }), 0)
    return () => clearTimeout(id)
  }, [ready, source, overridesKey, canvasRev])

  // Layout code is code inside the preview's module graph: after they
  // change on disk the frame reloads and reports ready again. One that has only
  // begun to load gets the new code anyway; a reload would leave it empty in Safari.
  useEffect(() => {
    const page = frame.current?.contentWindow
    if (!reloadKey || !page || page.location.href === 'about:blank') return
    setReady(0)
    page.location.reload()
  }, [reloadKey])

  useEffect(() => {
    if (ready && reported.current !== selection.index) post({ deckControl: { command: 'setState', value: { index: selection.index, slideId: selection.slideId, step: -1 } } })
  }, [ready, selection.index])

  const control = command => post({ deckControl: { command } })
  return <section class={`preview${onCanvas ? ' is-canvas' : ''}`} data-ready={String(ready > 0)}>
    {bar && <div class="preview-bar">{bar}</div>}
    <div class="preview-frame">
      {/* The runtime's listener exists once the frame has loaded; its own ready
          message may arrive before this component listens, so both count. */}
      <iframe ref={frame} title="Slide preview" src={onCanvas ? CANVAS_URL : PREVIEW_URL} onLoad={loaded} style={onCanvas ? undefined : { aspectRatio: `${width} / ${height}` }} />
      {cover}
    </div>
    {below ?? <div class="preview-tools">
      <button class="btn is-small" onClick={() => control('prev')}><Icon name="prev" size={14} />Previous</button>
      <button class="btn is-small" onClick={() => control('next')}>Next<Icon name="next" size={14} /></button>
      <button class="btn is-small" onClick={() => control('reset')}>Reset</button>
      <span class="spacer" />
      <span>Slide {selection.index + 1}{total ? ` of ${total}` : ''}</span>
    </div>}
  </section>
}
