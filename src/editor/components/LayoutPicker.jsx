import { h } from 'preact'
import { useEffect } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { orderLayouts } from '../../core/layoutOrder.js'
import { starterDeck } from '../model.js'
import { SlidePicture } from './SlidePicture.jsx'

export function LayoutPicker({ deck, layouts, overrides, onPick, onNewLayout, onOutline, onInclude, onClose }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return <div class="modal-scrim" onClick={onClose}>
    <div class="modal is-wide" role="dialog" aria-modal="true" aria-label="Add a slide" onClick={event => event.stopPropagation()}>
      <div class="picker-head"><h2>Add a slide</h2><button class="btn is-small" onClick={onOutline}><Icon name="list" size={14} />Paste an outline</button>
        <button class="btn is-small" onClick={onInclude}><Icon name="file-text" size={14} />Slides from another file</button>
        <button class="btn is-small" onClick={onNewLayout} title="Place title, text and pictures where you want them, for as many slides as you like"><Icon name="columns" size={14} />New layout</button></div>
      <ul class="layout-grid">
        {orderLayouts(Object.values(layouts)).map(item => <li key={item.id}>
          <button class="theme-choice" onClick={() => onPick(item)}>
            <SlidePicture source={starterDeck(deck, item)} width={deck.deckConfig.width ?? 1920} height={deck.deckConfig.height ?? 1080} overrides={overrides} />
            <strong>{item.title}</strong>
            {item.description && <small>{item.description}</small>}
          </button>
        </li>)}
      </ul>
    </div>
  </div>
}
