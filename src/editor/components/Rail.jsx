import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'

// At the right edge of the window: everything that is set beside the slide,
// each in its place. A press opens its panel, another one closes it.
export const PANELS = [
  { id: 'slide', icon: 'settings', label: 'Slide', panel: 'Slide', title: 'Layout and settings of the slide, or of what is selected on it' },
  { id: 'design', icon: 'look', label: 'Design', panel: 'Design of the talk', title: 'Theme, colors and layouts' },
  { id: 'talk', icon: 'presenter', label: 'Talk', panel: 'About this talk', title: 'Title, author, header and footer, format, length' },
  { id: 'sources', icon: 'reader', label: 'Sources', panel: 'Sources', title: 'Import references, cite them and list them' },
  { id: 'audience', icon: 'people', label: 'Audience', panel: 'Audience', title: 'Set up polls, see the answers, and what phones and readers can do' },
  { id: 'drawings', icon: 'pen', label: 'Draw', panel: 'Drawings', title: 'Draw on the slides, and what is drawn on them' },
  { id: 'ai', icon: 'ai', label: 'Ask AI', panel: 'Ask AI', title: 'Have an AI write, correct or rearrange slides; you decide on each change' },
]

/** `counts`: a number on a panel's button, and what it counts. */
export function Rail({ view, open, onPress, counts = {} }) {
  return <nav class="rail" aria-label="Settings">
    {PANELS.map(({ id, icon, label, title }) => <button type="button" key={id} aria-pressed={open && view === id} aria-label={counts[id] ? `${label}, ${counts[id].text}` : label} title={title} onClick={() => onPress(id)}>
      <Icon name={icon} size={18} /><span>{label}</span>{counts[id] && <b class="ai-count">{counts[id].count}</b>}
    </button>)}
  </nav>
}
