import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'

// Below a slide that holds more than fits: what can be done about it. `offer`
// is about the thing that was just put there or is selected (useFullOffer.js);
// without `found` the slide is not too full, but leaves a new picture hardly any room.
export function FullSlide({ found, parts, offer, onMove, onBeside, onCompact, onSplit, onShorten }) {
  const { word } = offer?.thing ?? {}, many = ['columns', 'pictures', 'references'].includes(word)
  return <div class="full-slide" role="status">
    <Icon name="alert" size={15} />
    <span>{!found ? `There is hardly any room for the ${word} on this slide.` : offer?.isNew ? `Too full: ${word ? `the ${word} ${many ? 'do' : 'does'} not fit` : 'what you added does not fit'} on this slide.` : 'Too full: this slide has more on it than fits.'}</span>
    <span class="spacer" />
    {offer?.beside && <button type="button" class="btn is-small" onClick={onBeside} title="The text on the left, this on the right">Place {many ? 'them' : 'it'} beside the text</button>}
    {found?.size && <button type="button" class="btn is-small" onClick={onCompact} title="Smaller text, heading and gaps, still large enough to read">Make the slide compact</button>}
    {!offer && parts > 1 && <button type="button" class="btn is-small" onClick={onSplit} title="Shares its text out; the heading is on each of them">Split into {parts} slides</button>}
    {found && <button type="button" class="btn is-small" onClick={onShorten} title="An AI proposes a shorter text; your words go into the notes"><Icon name="ai" size={13} />Shorten with AI</button>}
    {offer && <button type="button" class="btn is-small is-primary" onClick={onMove} title="On the next slide, under the same heading">Move {word ? `the ${word}` : 'it'} to a new slide</button>}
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
