import { h } from 'preact'
import { useEffect } from 'preact/hooks'

const isMac = /Mac|iP(?:hone|ad)/.test(navigator.platform)
const GROUPS = [
  ['Everywhere', [['⌘Z', 'Undo'], ['⇧⌘Z', 'Redo'], ['⌘↩', 'New slide'], ['⌘/', 'Slide as Markdown']]],
  ['In the slide list', [['↑ ↓', 'Another slide'], ['⇧↑ ⇧↓', 'Select several'], ['⌥↑ ⌥↓', 'Move'], ['⌘D', 'Duplicate'], ['⌘C ⌘X ⌘V', 'Copy, cut, paste'], ['⌫', 'Delete']]],
  ['In a text on the slide', [['⌘B', 'Bold'], ['⌘I', 'Emphasis'], ['⌘E', 'Code'], ['⌘K', 'Link'], ['Tab', 'A list point one level down'], ['Esc', 'Done with the text']]],
]
const shown = keys => isMac ? keys : keys.replace(/⇧⌘/g, 'Ctrl+Shift+').replace(/⌘/g, 'Ctrl+').replace(/⇧/g, 'Shift+').replace(/⌥/g, 'Alt+').replace(/↩/g, 'Enter').replace(/⌫/g, 'Delete')

export function ShortcutsDialog({ onClose }) {
  useEffect(() => {
    const key = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return <div class="modal-scrim" onClick={onClose}>
    <div class="modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={event => event.stopPropagation()}>
      <h2>Keyboard shortcuts</h2>
      {GROUPS.map(([title, rows]) => <div key={title}><p class="section-title">{title}</p><dl class="shortcuts">{rows.map(([keys, what]) => <div key={keys}><dt>{shown(keys)}</dt><dd>{what}</dd></div>)}</dl></div>)}
      <div class="insert-actions"><button type="button" class="btn is-small" autofocus onClick={onClose}>Close</button></div>
    </div>
  </div>
}
