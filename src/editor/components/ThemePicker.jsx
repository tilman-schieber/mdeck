import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'
import { LookThumbnail } from './LookThumbnail.jsx'
import { useDropdown } from './PalettePicker.jsx'

/** The themes there are, each as a small slide in it. */
export function ThemePicker({ themes, selected, title, disabled = false, onChoose }) {
  const { ref, open, setOpen } = useDropdown()
  return <div class="palette-picker theme-picker" ref={ref}>
    <button type="button" class="palette-current" aria-haspopup="listbox" aria-expanded={open} aria-label={`Theme: ${title}`} disabled={disabled} onClick={() => setOpen(!open)}>
      <span class="palette-name">{title}</span><Icon name="dropdown" size={14} />
    </button>
    {open && <div class="palette-list theme-grid" role="listbox" aria-label="Theme">
      {Object.values(themes).map(theme => <button type="button" key={theme.id} role="option" aria-selected={theme.id === selected} title={theme.description} class={`theme-choice${theme.id === selected ? ' is-active' : ''}`}
        onClick={() => { setOpen(false); onChoose(theme.id) }}><LookThumbnail theme={theme.id} sample /><span class="theme-choice-name">{theme.title}</span></button>)}
    </div>}
  </div>
}
