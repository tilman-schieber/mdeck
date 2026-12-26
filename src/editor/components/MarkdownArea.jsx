import { h } from 'preact'
import { useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { bulletsToLists, pasteBullets, toggleMark, toggleHeading, toggleList, insertBlock, insertLink } from '../markdownText.js'
import { MenuButton } from './Menu.jsx'
import { markdownItems, newMarkdown } from './insertItems.jsx'
import { TextArea } from './Field.jsx'
import { pictureFiles, PictureButton } from './Pictures.jsx'
import { shownKeys } from '../keys.js'

const BUTTONS = [
  ['heading', 'Heading', toggleHeading],
  ['bold', `Bold (${shownKeys('⌘B')})`, toggleMark],
  ['list', 'List', toggleList],
  ['numbered-list', 'Numbered list', (text, start, end) => toggleList(text, start, end, 'numbers')],
  ['link', 'Link', insertLink],
]

// A text area for slide content, with buttons for people who do not write
// Markdown. `onPictures(files, insert)` saves dropped, pasted or chosen
// pictures and gives `insert` what stands for them.
export function MarkdownArea({ label, value, onInput, onPictures, takenRooms, rows }) {
  const area = useRef(null)
  const [over, setOver] = useState(false)
  // Goes through the area's own input event, as if typed.
  const replace = ({ text, start, end }) => {
    const element = area.current
    element.value = text
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.focus()
    element.setSelectionRange(start, end)
  }
  const insert = block => apply((text, start, end) => insertBlock(text, end, block))
  const apply = change => { const { value: text, selectionStart, selectionEnd } = area.current; replace(change(text, selectionStart, selectionEnd)) }
  const typed = text => {
    const lists = bulletsToLists(text)
    if (lists !== text) {
      const { selectionStart, selectionEnd } = area.current
      area.current.value = lists
      area.current.setSelectionRange(selectionStart, selectionEnd)
    }
    onInput(lists)
    return lists
  }
  const paste = event => {
    const files = pictureFiles(event.clipboardData)
    const text = event.clipboardData.getData('text/plain')
    // Copied text can bring a picture of itself along (from Word or Excel).
    if (files.length && !text) { event.preventDefault(); return onPictures(files, insert) }
    const list = pasteBullets(area.current.value, area.current.selectionStart, area.current.selectionEnd, text)
    if (!list) return
    event.preventDefault()
    replace(list)
  }
  const drop = event => {
    setOver(false)
    const files = pictureFiles(event.dataTransfer)
    if (!files.length) return
    event.preventDefault()
    onPictures(files, insert)
  }
  const keys = event => {
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'b') { event.preventDefault(); apply(toggleMark) }
  }
  return <div class={`markdown-area${over ? ' is-over' : ''}`}>
    <div class="text-tools" role="toolbar" aria-label={`Format ${label}`}>
      {/* Pressing a button must not take the selection from the text. */}
      {BUTTONS.map(([icon, title, change]) => <button type="button" key={icon} class="btn is-small is-icon" title={title} aria-label={title}
        onMouseDown={event => event.preventDefault()} onClick={() => apply((...args) => change(...args))}><Icon name={icon} size={15} /></button>)}
      <PictureButton multiple class="is-small" onFiles={files => onPictures(files, insert)}><Icon name="picture" size={15} />Picture</PictureButton>
      <MenuButton right columns class="btn is-small" title="Insert something else" items={() => markdownItems(what => insert(newMarkdown(what, takenRooms())))}><Icon name="add" size={14} />Insert<Icon name="dropdown" size={13} /></MenuButton>
    </div>
    <TextArea inputRef={area} aria-label={label} rows={rows} value={value} onInput={typed} onPaste={paste} onKeyDown={keys}
      onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={drop} />
  </div>
}
