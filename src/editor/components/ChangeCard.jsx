import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { parseSlides } from '../../core/parseSlides.js'
import { slideTitle } from '../../core/outline.js'
import { wordChanges } from '../../ai/review.js'
import { DrawingCheck } from './RedrawPicture.jsx'

const slideOf = text => text ? parseSlides(`---\ntheme: neue\n---\n\n---\n${text}`).slides[0] : null
const DONE = { accepted: 'Accepted', rejected: 'Rejected', outdated: 'The slide has changed since', broken: 'Cannot be used' }

/** What a change is, in a few words, and the slide it is about: `at` (from 0), and `after` for one that moves (from 1), as they are numbered now. */
export function nameOf(item, at, after = 0) {
  const { change, kind } = item
  const place = at >= 0 ? `Slide ${at + 1}` : 'A slide that is gone'
  if (!change) return 'A change that does not work'
  if (kind === 'details') return 'Title and settings of the talk'
  if (kind === 'drawing') return `${place}: ${item.picture ? 'picture redrawn' : item.drawing?.diagram ? 'new diagram' : 'new drawing'}`
  const title = change.source ? slideTitle(slideOf(change.source), 0) : ''
  return {
    text: `${place}: wording`, slide: `${place}: ${!item.translation ? 'rewritten' : item.translation.first ? 'translated' : 'brought up to date'}`, new: `New slide: ${title}`, layout: `${place}: ${change.title || 'other layout'}`,
    interactive: item.key === null ? `New slide: ${title}` : `${place}: interactive part`, move: `${place} moves ${after ? `after slide ${after}` : 'to the start'}`, remove: `${place} goes away`,
  }[kind]
}

const Words = ({ before, after }) => <p class="ai-words">{wordChanges(before, after).map(({ text, side }, i) => side === 'old' ? <del key={i}>{text}</del> : side === 'new' ? <ins key={i}>{text}</ins> : text)}</p>

/** One proposed change: what it is, why, and what to do with it. */
export function ChangeCard({ ai, item }) {
  const [wish, setWish] = useState(null)
  const card = useRef(null)
  const state = ai.stateOf(item), at = ai.slideOf(item), shown = ai.shown === item
  const { change, problems, misfits = [], kind } = item
  useEffect(() => { if (shown) card.current?.scrollIntoView?.({ block: 'nearest' }) }, [shown])
  const undecided = state === 'open' || state === 'broken'
  const notes = undecided && kind !== 'drawing' && change?.source ? slideOf(change.source)?.meta.notes ?? '' : '', notesBefore = undecided && kind !== 'drawing' ? slideOf(item.was)?.meta.notes ?? '' : ''
  const send = event => { event.preventDefault(); if (wish.trim()) { ai.other(item, wish); setWish(null) } }
  return <li ref={card} class={`ai-change is-${state}${shown ? ' is-shown' : ''}`}>
    <button type="button" class="ai-change-name" aria-pressed={shown} disabled={state !== 'open'} onClick={() => ai.show(item)}>{nameOf(item, at, ai.afterOf(item))}</button>
    {!['open'].includes(state) && <span class="ai-state">{DONE[state]}</span>}
    {kind === 'text' && change && <Words before={change.find} after={change.replace} />}
    {kind === 'details' && change.words.map(({ before, after }, i) => <Words key={i} before={before} after={after} />)}
    {undecided && change?.why && <p>{change.why}</p>}
    {state === 'open' && item.translation?.both && <p class="ai-facts"><Icon name="alert" size={13} />This slide was changed here, too. Check that nothing is lost.</p>}
    {state === 'open' && item.key === null && !item.translation && <p class="ai-facts"><Icon name="alert" size={13} />Check the facts: an AI can be wrong.</p>}
    {misfits.length > 0 && state === 'open' && <p class="ai-facts"><Icon name="alert" size={13} />{kind === 'drawing' ? 'Something in it does not fit or is too small to read.' : 'Something does not fit on the slide.'}</p>}
    {state === 'open' && kind === 'drawing' && <DrawingCheck item={item} />}
    {state === 'broken' && <p class="ai-facts">{problems.join('; ')}</p>}
    {undecided && notes !== notesBefore && <details><summary>Notes for you</summary><Words before={notesBefore} after={notes} /></details>}
    {undecided && item.translation?.original && <details><summary>The slide in {item.translation.name}</summary><pre>{item.translation.original.trim()}</pre></details>}
    {undecided && kind === 'interactive' && change && <details><summary>Its program code</summary><pre>{change.code}</pre></details>}
    {undecided && <div class="row">
      {state === 'open' && <button type="button" class="btn is-small is-primary" onClick={() => ai.accept([item])}>Accept</button>}
      <button type="button" class="btn is-small" onClick={() => ai.reject([item])}>Reject</button>
      {kind !== 'details' && <button type="button" class="btn is-small" disabled={!!ai.run} aria-expanded={wish !== null} onClick={() => setWish(wish === null ? '' : null)}>Change it…</button>}
    </div>}
    {undecided && wish !== null && <form class="row" onSubmit={send}><input type="text" autofocus aria-label="What should be different?" placeholder="Shorter, friendlier, …" value={wish} onInput={event => setWish(event.currentTarget.value)} /><button type="submit" class="btn is-small" disabled={!wish.trim() || !!ai.run}>Ask</button></form>}
    {state === 'rejected' && <button type="button" class="btn is-small" onClick={() => ai.reopen(item)}>Bring back</button>}
  </li>
}
