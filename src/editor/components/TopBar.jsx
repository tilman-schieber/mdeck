import { h } from 'preact'
import { useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { STATUS } from '../state.js'
import { MenuButton } from './Menu.jsx'
import { ChooseFiles } from './Pictures.jsx'
import { askItems, insertItems } from './insertItems.jsx'
import { DATA_ACCEPT } from '../dataImport.js'
import { shownKeys } from '../keys.js'
import markUrl from '../../../assets/logo/mark.svg'

// The talk's title, or its file's name while it has none; a press on it changes it.
function TalkTitle({ title, path, onRename }) {
  const [draft, setDraft] = useState(null)
  const done = () => { const next = draft?.trim(); if (next && next !== title) onRename(next); setDraft(null) }
  const keys = event => { if (event.key === 'Enter') done(); else if (event.key === 'Escape') setDraft(null) }
  return <h1 title={path}>{draft === null
    ? <button type="button" class="talk-title" title={`Change the title · ${path}`} onClick={() => setDraft(title)}>{title}</button>
    : <input type="text" class="talk-title" aria-label="Title of the talk" maxlength="200" value={draft} ref={field => { if (field && document.activeElement !== field) { field.focus(); field.select() } }} onInput={event => setDraft(event.currentTarget.value)} onBlur={done} onKeyDown={keys} />}</h1>
}

// The whole width of the window: the talk on the left, what can be put on the
// slide in the middle, and what is done with the finished talk on the right.
// `parts` are the names of the deck's own components.
export function TopBar({ state, onRename, onInsert, onPictures, onData, onUndo, onRedo, onRetry, menu, languages, present, presentMenu, onShare, parts, onPolls }) {
  const chooser = useRef(null), dataChooser = useRef(null)
  const insert = what => { if (what === 'picture') chooser.current.click(); else if (what === 'datafile') dataChooser.current.click(); else onInsert(what) }
  const tool = (what, icon, label, title) => <button type="button" class="btn is-quiet" title={title} onClick={() => insert(what)}><Icon name={icon} size={16} /><span>{label}</span></button>
  return <header class="editor-topbar">
    <div class="bar-part">
      <MenuButton items={menu} label="Menu: open, download, details of the talk" title="Open, download, details of the talk" class="btn is-quiet talk-menu"><img src={markUrl} alt="" width="20" height="20" /><Icon name="dropdown" size={13} /></MenuButton>
      <TalkTitle title={String(state.deck.deckConfig.meta?.title || state.name)} path={state.path} onRename={onRename} />
      {languages}
      <span class={`editor-status is-${state.status}`} role="status">{STATUS[state.status]}{state.error ? `: ${state.error}` : ''}</span>
      {state.status === 'error' && <button class="btn is-small" onClick={onRetry}>Try again</button>}
      <button type="button" class="btn is-quiet is-icon" onClick={onUndo} disabled={!state.history.past.length} title={`Undo (${shownKeys('⌘Z')})`} aria-label="Undo"><Icon name="undo" size={16} /></button>
      <button type="button" class="btn is-quiet is-icon" onClick={onRedo} disabled={!state.history.future.length} title={`Redo (${shownKeys('⇧⌘Z')} or ${shownKeys('⌘Y')})`} aria-label="Redo"><Icon name="redo" size={16} /></button>
    </div>
    <div class="bar-part insert-tools" role="toolbar" aria-label="Add to the slide">
      {tool('text', 'text', 'Text', 'Add a text')}
      {tool('picture', 'picture', 'Picture', 'Add a picture')}
      {tool('chart', 'chart', 'Chart', 'Add a chart; its numbers are on the right')}
      {tool('textTable', 'table', 'Table', 'Add a table to write in')}
      {tool('codeRun', 'code', 'Code', 'Add code that can be changed and run on the slide')}
      <MenuButton tiles items={() => [...askItems(insert), { title: 'So that people can answer' }, { icon: 'phone', label: 'Set up polls…', hint: 'step by step', run: onPolls }]} title="Ask the audience, who answer on their phones"><Icon name="people" size={16} /><span>Poll</span><Icon name="dropdown" size={13} /></MenuButton>
      <MenuButton tiles items={() => insertItems(insert, parts)} title="More to add"><Icon name="add" size={16} /><span>More</span><Icon name="dropdown" size={13} /></MenuButton>
      <ChooseFiles multiple inputRef={chooser} onFiles={onPictures} />
      <ChooseFiles inputRef={dataChooser} accept={DATA_ACCEPT} onFiles={files => onData(files[0])} />
    </div>
    <div class="bar-part is-end">
      {onShare && <button type="button" class="btn is-quiet" onClick={onShare} title="Send the talk as one file, save a PDF or publish it"><Icon name="external" size={16} /><span>Share</span></button>}
      <span class="split-button"><button type="button" class="btn is-primary" onClick={present} title="Show the talk full screen, from this slide; Escape comes back"><Icon name="play" size={15} />Present</button>
        <MenuButton right class="btn is-primary is-icon" label="More ways to present" items={presentMenu}><Icon name="dropdown" size={14} /></MenuButton></span>
    </div>
  </header>
}
