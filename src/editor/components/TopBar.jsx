import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'
import { STATUS } from '../state.js'
import { NEW } from '../objects.js'
import { roomFor } from '../insert.js'
import { MenuButton } from './Menu.jsx'
import { PictureButton } from './Pictures.jsx'
import markUrl from '../../../assets/logo/mark.svg'

const TYPED = [['heading', 'Heading', 'heading'], ['list', 'List', 'list']]
const MORE = [
  { title: 'On the slide' }, ...TYPED, ['columns', 'Columns', 'columns'], ['box', 'Box', 'box'], ['quote', 'Quote', 'quote'], ['code', 'Code', 'code'], ['formula', 'Formula', 'formula'], ['numbers', 'Table of numbers', 'table'],
  { title: 'Media' }, ['video', 'Video', 'play'], ['qrcode', 'QR code', 'join'], ['bibliography', 'References', 'reader'],
]
const ASK = [
  ['poll', 'Multiple choice', 'people'], ['scale', 'Scale', 'chart'], ['numeric', 'Number', 'numbered-list'], ['wordcloud', 'Word cloud', 'text'], ['question', 'Open question', 'guides'], ['pinpoint', 'Tap on a picture', 'finger'], ['join', 'Code to join', 'phone'],
]

/** What a new thing is written as; `takenRooms` are the names of the questions there are. */
export const newMarkdown = (what, takenRooms) => ({ heading: '# Heading', list: '- First\n- Second' })[what] ?? NEW[what](wanted => roomFor(wanted, takenRooms))
const items = (list, insert) => list.map(item => item.title ? item : { label: item[1], icon: item[2], run: () => insert(item[0]) })
/** Everything there is no button for beside a slide's text. */
export const insertItems = insert => items([...MORE, { title: 'Ask the audience' }, ...ASK], insert)

// The whole width of the window: the talk on the left, what can be put on the
// slide in the middle, and what is done with the finished talk on the right.
export function TopBar({ state, onInsert, onPictures, onUndo, onRedo, onRetry, menu, languages, present, presentMenu, onShare, view, panelOpen, onDesign, onAi, aiOpen, onPanel }) {
  const tool = (what, icon, label, title) => <button type="button" class="btn is-quiet" title={title} onClick={() => onInsert(what)}><Icon name={icon} size={16} /><span>{label}</span></button>
  return <header class="editor-topbar">
    <div class="bar-part">
      <MenuButton items={menu} label="Menu: open, download, details of the talk" title="Open, download, details of the talk" class="btn is-quiet talk-menu"><img src={markUrl} alt="" width="20" height="20" /><Icon name="dropdown" size={13} /></MenuButton>
      <h1 title={state.path}>{state.name}</h1>
      {languages}
      <span class={`editor-status is-${state.status}`} role="status">{STATUS[state.status]}{state.error ? `: ${state.error}` : ''}</span>
      {state.status === 'error' && <button class="btn is-small" onClick={onRetry}>Try again</button>}
      <button type="button" class="btn is-quiet is-icon" onClick={onUndo} disabled={!state.history.past.length} title="Undo (⌘Z)" aria-label="Undo"><Icon name="undo" size={16} /></button>
      <button type="button" class="btn is-quiet is-icon" onClick={onRedo} disabled={!state.history.future.length} title="Redo (⇧⌘Z or ⌘Y)" aria-label="Redo"><Icon name="redo" size={16} /></button>
    </div>
    <div class="bar-part insert-tools" role="toolbar" aria-label="Add to the slide">
      {tool('text', 'text', 'Text', 'Add a text')}
      <PictureButton multiple class="is-quiet" title="Add a picture" onFiles={onPictures}><Icon name="picture" size={16} /><span>Picture</span></PictureButton>
      {tool('chart', 'chart', 'Chart', 'Add a chart; its numbers are on the right')}
      {tool('textTable', 'table', 'Table', 'Add a table to write in')}
      <MenuButton items={() => items(ASK, onInsert)} title="Ask the audience, who answer on their phones"><Icon name="people" size={16} /><span>Poll</span><Icon name="dropdown" size={13} /></MenuButton>
      <MenuButton columns items={() => items(MORE, onInsert)} title="More to add"><Icon name="add" size={16} /><span>More</span><Icon name="dropdown" size={13} /></MenuButton>
    </div>
    <div class="bar-part is-end">
      <button type="button" class="btn is-quiet" aria-pressed={panelOpen && view === 'design'} onClick={onDesign} title="Theme, colors, header and footer, layouts"><Icon name="look" size={16} /><span>Design</span></button>
      <button type="button" class="btn is-quiet" aria-pressed={panelOpen && view === 'ai'} aria-label={aiOpen ? `Ask AI, ${aiOpen} changes to decide on` : 'Ask AI'} onClick={onAi} title="Have an AI write, correct or rearrange slides; you decide on each change"><Icon name="ai" size={16} /><span>Ask AI</span>{aiOpen > 0 && <b class="ai-count">{aiOpen}</b>}</button>
      <button type="button" class="btn is-quiet is-icon" aria-pressed={panelOpen} onClick={onPanel} title={panelOpen ? 'Close the settings on the right' : 'Settings of the slide or what is selected'} aria-label="Settings"><Icon name="settings" size={16} /></button>
      {onShare && <button type="button" class="btn is-quiet" onClick={onShare} title="Send the talk as one file, save a PDF or publish it"><Icon name="external" size={16} /><span>Share</span></button>}
      <span class="split-button"><button type="button" class="btn is-primary" onClick={present} title="Show the talk full screen, from this slide; Escape comes back"><Icon name="play" size={15} />Present</button>
        <MenuButton right class="btn is-primary is-icon" label="More ways to present" items={presentMenu}><Icon name="dropdown" size={14} /></MenuButton></span>
    </div>
  </header>
}
