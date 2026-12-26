import { h } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { slideTitle } from '../../core/outline.js'
import { findText, replaceText } from '../findText.js'
import { Check } from './Choices.jsx'
import { Field } from './Field.jsx'

const MARK = 'mdeck-found'
// Marks the words on the slide that shows, without changing its page. Only
// there: with a place in hidden text, Safari marks other words.
function markIn(document, { text, matchCase }) {
  const { CSS, Highlight, NodeFilter } = document.defaultView
  if (!CSS?.highlights || !Highlight) return
  CSS.highlights.delete(MARK)
  if (!text) return
  if (!document.getElementById(MARK)) document.head.append(Object.assign(document.createElement('style'), { id: MARK, textContent: `::highlight(${MARK}) { background-color: #ffd54a; color: #1b1a17; }` }))
  const wanted = matchCase ? text : text.toLowerCase(), ranges = []
  const walker = document.createTreeWalker(document.querySelector('[data-deck-active]') ?? document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const here = matchCase ? node.data : node.data.toLowerCase()
    // Some letters get longer in lower case; then the places would not fit.
    if (here.length !== node.data.length) continue
    for (let at = here.indexOf(wanted); at >= 0; at = here.indexOf(wanted, at + wanted.length)) { const range = document.createRange(); range.setStart(node, at); range.setEnd(node, at + wanted.length); ranges.push(range) }
  }
  if (ranges.length) CSS.highlights.set(MARK, new Highlight(...ranges))
}

const SHOWN = 200
const WHERE = { notes: 'in your notes', setting: 'in the slide’s settings' }
// Words in the whole talk, and others in their place.
export function FindPanel({ deck, selectedIndex, edit, onSelect, page, drawn }) {
  const [text, setText] = useState('')
  const [next, setNext] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [wholeWords, setWholeWords] = useState(false)
  const [said, setSaid] = useState(null)
  const query = { text, matchCase, wholeWords }
  const found = useMemo(() => findText(deck, query), [deck.source, text, matchCase, wholeWords])
  const field = useRef(null)
  useEffect(() => { field.current.focus(); field.current.select() }, [])
  useEffect(() => {
    if (!page) return
    const mark = value => { try { markIn(page, value) } catch {} }
    const again = () => mark(query)
    const timer = setTimeout(again, 60)
    page.addEventListener('slidechange', again)
    return () => { clearTimeout(timer); page.removeEventListener('slidechange', again); mark({ text: '' }) }
  }, [page, drawn, deck.source, text, matchCase])
  const change = set => value => { setSaid(null); set(value) }
  const times = count => count === 1 ? 'once' : `${count} times`
  // Without a group, so that one undo brings all of them back.
  const replace = only => {
    edit(d => ({ source: replaceText(d, query, next, only), index: only?.slide ?? null }))
    setSaid(only ? null : { source: replaceText(deck, query, next), text: `Replaced ${times(found.length)}. Undo takes it back.` })
  }
  const ahead = by => {
    const slides = [...new Set(found.map(({ slide }) => slide ?? 0))].sort((a, b) => a - b)
    if (!slides.length) return
    onSelect(by > 0 ? slides.find(slide => slide > selectedIndex) ?? slides[0] : slides.findLast(slide => slide < selectedIndex) ?? slides.at(-1))
  }
  const slides = new Set(found.map(({ slide }) => slide ?? 0)).size
  return <div class="form">
    <Field label="Find"><input ref={field} type="text" aria-label="Find" value={text} onInput={event => change(setText)(event.currentTarget.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); ahead(event.shiftKey ? -1 : 1) } }} /></Field>
    <Field label="Replace with"><input type="text" aria-label="Replace with" value={next} onInput={event => change(setNext)(event.currentTarget.value)} /></Field>
    <div class="several"><Check label="Same capitals" checked={matchCase} onChange={change(setMatchCase)} /><Check label="Whole words" checked={wholeWords} onChange={change(setWholeWords)} /></div>
    <div class="find-sum"><span role="status">{said?.source === deck.source ? said.text : (!text ? 'Looks through all slides and your notes.' : found.length ? `Found ${times(found.length)} on ${slides === 1 ? 'one slide' : `${slides} slides`}` : 'Not in this talk')}</span>
      <button type="button" class="btn is-small" disabled={!found.length} onClick={() => replace(null)}>Replace all</button></div>
    <ul class="found">{found.slice(0, SHOWN).map(hit => <li key={`${hit.slide}:${hit.place}:${hit.start}`} class={hit.slide === selectedIndex ? 'is-here' : ''}>
      <button type="button" class="found-place" onClick={() => onSelect(hit.slide ?? 0)}><small>{hit.slide == null ? 'Details of the talk' : `${hit.slide + 1} · ${slideTitle(deck.slides[hit.slide], hit.slide)}`}{WHERE[hit.kind] && `, ${WHERE[hit.kind]}`}</small>
        <span>{hit.before.replace(/^\s*(?:(?:#{1,6}|>|[-*+]|\d+[.)])\s+)*(?:!\[)?/, '')}<mark>{hit.match}</mark>{hit.after}</span></button>
      <button type="button" class="btn is-small" onClick={() => replace(hit)}>Replace</button>
    </li>)}</ul>
    {found.length > SHOWN && <p class="hint-text">These are the first {SHOWN}. “Replace all” changes all of them.</p>}
  </div>
}
