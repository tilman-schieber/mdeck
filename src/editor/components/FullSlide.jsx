import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'

// Below a slide that holds more than fits: what can be done about it.
export function FullSlide({ found, parts, onCompact, onSplit, onShorten }) {
  return <div class="full-slide" role="status">
    <Icon name="alert" size={15} />
    <span>Too full: this slide has more on it than fits.</span>
    <span class="spacer" />
    {found.size && <button type="button" class="btn is-small" onClick={onCompact} title="Smaller text, heading and gaps, still large enough to read">Make it compact</button>}
    {parts > 1 && <button type="button" class="btn is-small" onClick={onSplit} title="Shares its text out; the heading is on each of them">Split into {parts} slides</button>}
    <button type="button" class="btn is-small" onClick={onShorten} title="An AI proposes a shorter text; your words go into the notes"><Icon name="ai" size={13} />Shorten with AI</button>
  </div>
}

const SHOWN = 8
const Slides = ({ list, onSelect }) => <>{list.slice(0, SHOWN).map((index, i) => <span key={index}>{i > 0 && ', '}<button type="button" class="text-link" onClick={() => onSelect(index)}>{index + 1}</button></span>)}{list.length > SHOWN && ` and ${list.length - SHOWN} more`}</>

// After an import: which slides were made compact and which are still too full, as it is now.
export function ImportNote({ compact, full, onSelect, onClose }) {
  if (!compact.length && !full.length) return null
  const slides = list => list.length === 1 ? 'slide' : 'slides'
  return <div class="banner is-note" role="status">
    <span>
      {compact.length > 0 && <>{compact.length} full {slides(compact)} got smaller text to fit: {slides(compact)} <Slides list={compact} onSelect={onSelect} />. </>}
      {full.length > 0 && <>{full.length} {slides(full)} {full.length === 1 ? 'is' : 'are'} {compact.length ? 'still ' : ''}too full: {slides(full)} <Slides list={full} onSelect={onSelect} />. Below the slide you can split or shorten {full.length === 1 ? 'it' : 'them'}.</>}
    </span>
    <span class="spacer" /><button type="button" class="btn is-small" onClick={onClose}>Close</button>
  </div>
}
