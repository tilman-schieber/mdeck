import { h } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { orderLayouts } from '../../core/layoutOrder.js'
import { starterDeck } from '../model.js'

export function LayoutPicker({ deck, layouts, onPick, onOutline, onInclude, onClose }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return <div class="modal-scrim" onClick={onClose}>
    <div class="modal is-wide" role="dialog" aria-modal="true" aria-label="Add a slide" onClick={event => event.stopPropagation()}>
      <div class="picker-head"><h2>Add a slide</h2><button class="btn is-small" onClick={onOutline}><Icon name="list" size={14} />Paste an outline</button>
        <button class="btn is-small" onClick={onInclude}><Icon name="file-text" size={14} />Slides from another file</button></div>
      <ul class="layout-grid">
        {orderLayouts(Object.values(layouts)).map(item => <li key={item.id}>
          <button class="theme-choice" onClick={() => onPick(item)}>
            <LayoutPicture source={starterDeck(deck, item)} width={deck.deckConfig.width ?? 1920} height={deck.deckConfig.height ?? 1080} />
            <strong>{item.title}</strong>
            {item.description && <small>{item.description}</small>}
          </button>
        </li>)}
      </ul>
    </div>
  </div>
}

// The layout's example slide in the deck's look, drawn by the deck runtime as
// the preview is (Preview.jsx).
function LayoutPicture({ source, width, height }) {
  const frame = useRef(null)
  // In braces for Safari, as in Preview.jsx.
  const show = () => { frame.current?.contentWindow?.postMessage({ deckSource: { source, selection: { index: 0, slideId: null } } }, location.origin) }
  useEffect(() => {
    const ready = event => { if (event.source === frame.current?.contentWindow && event.origin === location.origin && event.data?.deckEditorReady) show() }
    window.addEventListener('message', ready)
    return () => window.removeEventListener('message', ready)
  }, [source])
  return <div class="thumb" style={{ aspectRatio: `${width} / ${height}` }}><iframe ref={frame} src="./?editor=1&embedded=1" title="" tabIndex={-1} scrolling="no" onLoad={show} /></div>
}
