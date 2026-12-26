import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { wordChanges } from '../../ai/review.js'

const SLIDES = 'deck-stage > section:not([data-extra-page])'
const slideIn = (page, index) => page?.querySelectorAll(SLIDES)[index] ?? null
function wordsOn(slide) {
  const walker = slide.ownerDocument.createTreeWalker(slide, NodeFilter.SHOW_TEXT), nodes = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.data.trim() && !node.parentElement.closest('style, script, .katex-mathml, .isolated-part, .themed-picture')) nodes.push(node)
  return nodes
}
// Marks the words that are new on the slide, without touching it.
function markNew(before, after) {
  const { Highlight, CSS } = after.ownerDocument.defaultView
  if (!Highlight || !CSS?.highlights) return
  const nodes = wordsOn(after), ranges = []
  const runs = wordChanges(wordsOn(before).map(node => node.data).join('\n'), nodes.map(node => node.data).join('\n'))
  let at = 0
  const starts = nodes.map(node => { const start = at; at += node.data.length + 1; return start })
  let place = 0
  for (const { text, side } of runs) {
    if (side === 'old') continue
    if (side === 'new' && text.trim()) nodes.forEach((node, i) => {
      const from = Math.max(place, starts[i]) - starts[i], to = Math.min(place + text.length, starts[i] + node.data.length) - starts[i]
      if (from < to) { const range = node.ownerDocument.createRange(); range.setStart(node, from); range.setEnd(node, to); ranges.push(range) }
    })
    place += text.length
  }
  CSS.highlights.set('mdeck-new', new Highlight(...ranges))
}

/**
 * The slide as a proposed change would make it, over the slide being edited,
 * with the switch between the two above it. `proposal`: { source, index,
 * overrides }; `page` and `index` are where the slide is now, for the words
 * that differ (null for a new slide).
 */
export function ProposalStage({ proposal, look, onLook, label, page, index, width, height, reloadKey, children }) {
  const frame = useRef(null)
  const [ready, setReady] = useState(0)
  const [problem, setProblem] = useState(null)
  const now = useRef(null)
  now.current = { page, index, at: proposal?.index }
  const { source, index: at } = proposal
  const overrides = JSON.stringify(proposal.overrides)
  useEffect(() => {
    const said = event => {
      if (event.source !== frame.current?.contentWindow || event.origin !== location.origin) return
      const data = event.data ?? {}
      if (data.deckEditorReady) setReady(count => count + 1)
      if (data.deckPart?.problem) setProblem(data.deckPart.problem)
      if (data.deckRendered) {
        const after = slideIn(frame.current.contentDocument, now.current.at), before = now.current.index === null ? null : slideIn(now.current.page, now.current.index)
        if (after && before) markNew(before, after); else frame.current.contentWindow.CSS?.highlights?.delete('mdeck-new')
      }
    }
    window.addEventListener('message', said)
    return () => window.removeEventListener('message', said)
  }, [])
  // In braces for Safari, as in Preview.jsx.
  const post = message => { frame.current?.contentWindow?.postMessage(message, location.origin) }
  useEffect(() => { setProblem(null); if (ready) post({ deckSource: { source, overrides: JSON.parse(overrides), selection: { index: at, slideId: null } } }) }, [ready, source, overrides])
  useEffect(() => { if (ready) post({ deckControl: { command: 'setState', value: { index: at, step: 999 } } }) }, [ready, source, at])
  const loaded = () => {
    const { contentDocument: inside } = frame.current
    inside.head.append(Object.assign(inside.createElement('style'), { textContent: '::highlight(mdeck-new) { background-color: rgb(250 204 21 / 0.55); color: #111; }' }))
    setReady(count => count + 1)
  }
  const after = look === 'after'
  return <div class={`proposal${after ? ' is-after' : ''}`}>
    <div class="proposal-bar">
      <span class="segmented" role="group" aria-label="What the slide shows">
        <button type="button" class={after ? '' : 'is-active'} aria-pressed={!after} onClick={() => onLook('before')}>Before</button>
        <button type="button" class={after ? 'is-active' : ''} aria-pressed={after} onClick={() => onLook('after')}>After</button>
      </span>
      {after && <><span class="proposal-label">{label}</span>{children}</>}
    </div>
    <div class="proposal-slide" hidden={!after}>
      <iframe key={reloadKey} ref={frame} title="The slide as proposed" src="./?editor=1&embedded=1" onLoad={loaded} style={{ aspectRatio: `${width} / ${height}` }} />
      {problem && <p class="proposal-problem" role="alert">The interactive part stopped: {problem}</p>}
    </div>
  </div>
}
