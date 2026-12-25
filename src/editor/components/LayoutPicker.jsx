import { h } from 'preact'
import { useEffect } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { orderLayouts } from '../../core/layoutOrder.js'
import { LayoutPictures } from './LayoutPictures.jsx'

export function LayoutPicker({ deck, layouts, overrides, onPick, onNewLayout, onOutline, onInclude, onAsk, onClose }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return <div class="modal-scrim" onClick={onClose}>
    <div class="modal is-wide" role="dialog" aria-modal="true" aria-label="New slide" onClick={event => event.stopPropagation()}>
      <div class="picker-head"><h2>New slide</h2><button class="btn is-small" onClick={onAsk} title="Describe the slides, and an AI proposes them"><Icon name="ai" size={14} />Describe them to AI</button><button class="btn is-small" onClick={onOutline}><Icon name="list" size={14} />Paste an outline</button>
        <button class="btn is-small" onClick={onInclude}><Icon name="file-text" size={14} />Slides from another file</button>
        <button class="btn is-small" onClick={onNewLayout} title="Place title, text and pictures where you want them, for as many slides as you like"><Icon name="columns" size={14} />New layout</button>
        <button class="btn is-small is-icon" onClick={onClose} title="Close" aria-label="Close"><Icon name="close" size={14} /></button></div>
      <LayoutPictures deck={deck} layouts={orderLayouts(Object.values(layouts))} overrides={overrides} details onPick={onPick} />
    </div>
  </div>
}
