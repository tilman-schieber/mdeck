import { h } from 'preact'
import { useEffect, useRef } from 'preact/hooks'

/**
 * One slide of a source in the deck's look, drawn by the deck runtime as the
 * preview is (Preview.jsx), but only to look at. `overrides`: layouts, themes
 * or palettes that are not saved yet.
 */
export function SlidePicture({ source, overrides = null, width, height }) {
  const frame = useRef(null)
  const now = useRef(null)
  now.current = { source, overrides, selection: { index: 0, slideId: null } }
  // In braces for Safari, as in Preview.jsx.
  const show = () => { frame.current?.contentWindow?.postMessage({ deckSource: now.current }, location.origin) }
  useEffect(() => {
    const ready = event => { if (event.source === frame.current?.contentWindow && event.origin === location.origin && event.data?.deckEditorReady) show() }
    window.addEventListener('message', ready)
    return () => window.removeEventListener('message', ready)
  }, [])
  useEffect(show, [source, overrides])
  return <div class="thumb" style={{ aspectRatio: `${width} / ${height}` }}><iframe ref={frame} src="./?editor=1&embedded=1" title="" tabIndex={-1} scrolling="no" onLoad={show} /></div>
}
