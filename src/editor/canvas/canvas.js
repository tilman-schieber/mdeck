// Editing on the slide itself, inside the editor's preview frame. The deck's
// Markdown stays the only thing that is kept: every change here is a change to
// the text of one slide's regions, sent to the editor, which applies it like
// any other edit and sends the whole deck back.
//
// In between, the slide shows the change already (`own`), so that nothing
// waits for the way there and back. While a text is being edited the slide is
// not drawn again: its element belongs to the person typing.
import { marked } from 'marked'
import { includeOf } from '../../core/parseSlides.js'
import { currentBibliography, renderCitations } from '../../runtime/citations.js'
import { registry } from '../../runtime/registry.jsx'
import deckComponents from 'virtual:deck-components'
import { bulletsToLists } from '../markdownText.js'
import { EMPTY, readBlocks, withMarks } from './source.js'
import { isMarked, knowWorks, plainText, readInline, setLink, toggleMark, writeInline } from './inline.js'
import * as edits from './edits.js'
import { createRichText } from './richText.js'
import { createTools } from './tools.js'
import { betweenColumns, componentEdges, pictureEdges } from './resize.js'
import { connected, drawingDrags } from './drawing.js'
import { named, readDiagram, withBox, withoutBox, writeDiagram } from '../../core/diagram.js'
import * as objects from '../objects.js'
import { shownKeys } from '../keys.js'
import { hl } from '../../components/highlight.js'
import './canvas.css'

const opaque = new Set([...Object.keys(registry), 'svg', 'style', 'script', 'iframe', 'video', 'audio', 'table'])
const read = content => readBlocks(content, { opaque })
const unix = text => String(text ?? '').replace(/\r\n?/g, '\n')
// Choices in the bar: [value, title, { icon, size } or { text }].
const KINDS = [['h1', 'Heading', { icon: 'heading', size: 19 }], ['h2', 'Subheading', { icon: 'heading', size: 15 }], ['h3', 'Small heading', { icon: 'heading', size: 11 }], ['p', 'Text', { icon: 'text' }], ['ul', 'Bullets', { icon: 'list' }], ['ol', 'Numbers', { icon: 'numbered-list' }]]
const ALIGN = [['left', 'Left', { icon: 'align-left' }], ['center', 'Centered', { icon: 'align-center' }], ['right', 'Right', { icon: 'align-right' }]]
const NAMES = { component: '', table: 'Table', code: 'Code', quote: 'Quote', callout: 'Box', columns: 'Columns', diagram: 'Diagram', steps: 'One by one', list: 'List', blockKatex: 'Formula', hr: 'Line' }
// The talk's details in the header and footer of its slides.
const DETAILS = { author: 'Author', date: 'Date', organization: 'Organization', section: 'Section' }
// What a part of a diagram is called.
const PARTS = { process: 'Step', timeline: 'Date', cycle: 'Step', tree: 'Box', boxes: 'Box' }
const ENDS = [['end', 'One arrowhead', { text: '→' }], ['both', 'An arrowhead at both ends', { text: '↔' }], ['none', 'No arrowhead', { text: '–' }]]
const PLACEHOLDER = { heading: 'Heading', item: 'Point', paragraph: 'Text' }

export function createCanvas({ post, mount }) {
  let context = null // what was drawn last: { deck, deckConfig, selection, rev }
  let waiting = null // … what came in while a text was being edited
  let own = null // this frame's newer text: { slide, regions: { name: content } }
  let rev = 0
  let known = {} // the text of the slide's regions, as the editor has it
  let docs = []
  let awaited = null // a text whose block is selected as soon as the slide has it
  let found = null // … and that was selected a moment ago
  let selected = null // { kind: 'block', region, index } | { kind: 'meta', key } | { kind: 'picture' }
  let session = null
  let last = null // where the caret was in the text edited last: { slide, region, at, caret }
  let resume = null
  let hovered = null
  let asking = false
  let connecting = null // the box an arrow is to start from: { region, index }

  const stage = () => document.querySelector('deck-stage')
  const slideIndex = () => stage()?.index ?? 0
  const slideOf = index => context?.deck.slides[index]
  const section = (index = slideIndex()) => { const slide = slideOf(index); return slide && document.querySelector(`deck-stage > section[data-slide-id="${CSS.escape(slide.id)}"]`) }
  const contentOf = (region, index = slideIndex()) => own?.slide === index && own.regions[region] != null ? own.regions[region] : unix(slideOf(index)?.regions[region]?.content)
  const docOf = (region, index = slideIndex()) => docs[index]?.[region]?.doc ?? { blocks: [], leaves: [] }

  const atomHtml = raw => {
    const note = /^\[\^([^\]]+)\]$/.exec(raw)
    if (note) return `<sup>${note[1].replace(/</g, '&lt;')}</sup>`
    return marked.parseInline(renderCitations(raw).markdown)
  }
  const rich = createRichText({ atomHtml })

  // ─── Drawing ────────────────────────────────────────────────────────────

  const cache = new Map()
  const markedUp = (content, region) => {
    const key = `${region}\n${content}`
    let entry = cache.get(key)
    if (!entry) {
      const doc = read(content)
      cache.set(key, entry = { content, doc, marked: withMarks(content, doc, region) })
      if (cache.size > 2000) cache.delete(cache.keys().next().value)
    }
    return entry
  }

  // The deck with marks in its text, and with this frame's own newer text.
  function prepared(deck) {
    docs = []
    return { ...deck, slides: deck.slides.map((slide, index) => {
      if (includeOf(slide.content)) return slide
      docs[index] = {}
      const regions = Object.fromEntries(Object.entries(slide.regions).map(([name, region]) => {
        const entry = docs[index][name] = markedUp(contentOf(name, index), name)
        return [name, { ...region, content: entry.marked }]
      }))
      return { ...slide, regions, content: regions.body?.content ?? '' }
    }) }
  }

  function draw({ selection = null } = {}) {
    knowWorks(currentBibliography()?.ids ?? [])
    mount({ ...context, selection, deck: prepared(context.deck) })
    stage()?.toggleAttribute('data-canvas', true)
    stage()?.toggleAttribute('data-no-tap', true)
    for (let i = 0; i < context.deck.slides.length; i++) collect(section(i))
    settle()
  }

  // The marks' elements leave the slide again, so that themes find what they
  // expect; the texts they stood for are remembered, by slide.
  const texts = new WeakMap() // section → Map(id → { element, nodes })
  function collect(slide) {
    if (!slide) return
    const found = texts.get(slide) ?? new Map()
    texts.set(slide, found)
    for (const [id, entry] of found) if (!(entry.nodes ? entry.nodes[0]?.isConnected : entry.element.isConnected)) found.delete(id)
    for (const mark of slide.querySelectorAll('mdeck-t[data-i]')) {
      const parent = mark.parentElement
      const nodes = [...mark.childNodes]
      const only = [...parent.childNodes].every(node => node === mark || (node.nodeType === 3 && !node.data.trim()))
      // Nothing in it to find the text by later: keep the mark.
      if (!nodes.length && only && parent.matches('td, th')) { mark.remove(); found.set(mark.dataset.i, { element: parent, nodes: null }); continue }
      if (!nodes.length) { found.set(mark.dataset.i, { element: mark, nodes: null }); continue }
      mark.replaceWith(...nodes)
      found.set(mark.dataset.i, only ? { element: parent, nodes: null } : { element: parent, nodes })
    }
  }

  function settle() {
    if (selected?.at != null) {
      const { region, at, kind: wanted } = selected.at
      const doc = docOf(region)
      const inside = doc.blocks.filter(block => block.start <= at && at <= block.end)
      const block = inside.filter(block => !wanted || block.kind === wanted).at(-1) ?? inside.at(-1)
      selected = block ? { kind: 'block', region, index: block.index } : null
    }
    if (selected && !elementOf(selected)) selected = null
    show()
    tell()
  }

  // ─── What is where on the slide ─────────────────────────────────────────

  const blockOf = ref => ref?.kind === 'block' ? docOf(ref.region).blocks[ref.index] : null
  const leavesIn = ref => { const block = blockOf(ref); return block ? docOf(ref.region).leaves.filter(leaf => leaf.start >= block.start && leaf.end <= block.end) : [] }
  const textAt = (region, index) => texts.get(section())?.get(`${region}:${index}`)

  function elementOf(ref) {
    const slide = section()
    if (!ref || !slide) return null
    if (ref.kind === 'meta') return slide.querySelector(`[data-meta="${ref.key}"]`)
    if (ref.kind === 'detail') return slide.querySelector(ref.key === 'section' ? '[data-section]' : `[data-deck="${ref.key}"]`)
    if (ref.kind === 'rail') return slide.querySelector(`:scope > .slide-${ref.part}`)
    if (ref.kind === 'picture') return slide.querySelector('[data-layout-picture]')
    if (ref.kind === 'part') return slide.querySelectorAll('.slide-area')[ref.index] ?? null
    if (ref.kind === 'arrow') return slide.querySelector(`[data-diagram-i="${ref.region}:${ref.index}"] g[data-arrow="${ref.arrow}"]`)
    if (ref.kind === 'citation') return citesIn(ref.region, ref.leaf)[ref.nth] ?? null
    const block = blockOf(ref)
    if (!block) return null
    const direct = slide.querySelector(`[data-mdeck-i="${ref.region}:${ref.index}"], [data-diagram-i="${ref.region}:${ref.index}"]`)
    if (direct) return direct
    if (block.kind === 'blockKatex') {
      const all = docOf(ref.region).blocks.filter(other => other.kind === 'blockKatex')
      // One that is only half written is drawn as its text.
      return [...slide.querySelectorAll('.katex-display, .katex-error')].filter(element => !element.closest('p, li, :is(h1, h2, h3, h4, h5, h6), td, th'))[all.indexOf(block)] ?? null
    }
    const leaf = leavesIn(ref).map(leaf => textAt(ref.region, leaf.index)).find(Boolean)
    const element = session && leavesIn(ref).some(leaf => leaf.index === session.leaf?.index) && session.ref.region === ref.region ? session.host : leaf?.element
    const around = { item: 'li, .diagram-item', list: 'ul, ol', table: 'table', quote: 'blockquote', callout: '.callout', columns: '.columns', steps: '.steps-container' }[block.kind]
    if (!element) return [...slide.querySelectorAll('[data-mdeck-i]')].map(inner => around && leafless(ref, inner) && inner.closest(around)).find(Boolean) ?? null
    return around ? element.closest(around) : element
  }
  // The citations of a text as they are drawn, and as they are written:
  // [{ start, end, raw }] in the text of its region.
  function citesIn(region, leaf) {
    const { element, nodes } = textAt(region, leaf) ?? {}
    return [...element?.querySelectorAll('cite.citation') ?? []].filter(cite => !nodes || nodes.some(node => node.contains(cite)))
  }
  function citationsOf(region, index) {
    const leaf = docOf(region).leaves[index], content = contentOf(region)
    let at = leaf?.start
    return !leaf ? [] : readInline(leaf.text).filter(cell => cell.atom && isCitation(cell.raw)).flatMap(({ raw }) => {
      const start = content.indexOf(raw, at)
      if (start < 0 || start >= leaf.end) return []
      at = start + raw.length
      return [{ start, end: at, raw }]
    })
  }
  // A container whose content is only components.
  const leafless = (ref, inner) => {
    const [region, index] = inner.dataset.mdeckI.split(':')
    const block = blockOf(ref), other = docOf(region).blocks[index]
    return region === ref.region && other && other.start >= block.start && other.end <= block.end
  }

  function rectOf(ref) {
    const element = elementOf(ref)
    if (!element) return null
    const rect = element.getBoundingClientRect()
    // A footer without anything in it is still a place to press.
    if (ref.kind === 'rail') return new DOMRect(rect.left, rect.height < 20 ? rect.top + rect.height / 2 - 12 : rect.top, rect.width, Math.max(rect.height, 24))
    // An element without a box of its own has its content's.
    if (rect.width || rect.height) return rect
    const range = document.createRange()
    range.selectNodeContents(element)
    return range.getBoundingClientRect()
  }

  // The block or text under a place on the slide: { ref, leaf }.
  function under(target, y = null) {
    const slide = section()
    if (!target?.closest || !slide?.contains(target)) return null
    const component = target.closest('[data-mdeck-i]')
    if (component) { const [region, index] = component.dataset.mdeckI.split(':'); return { ref: { kind: 'block', region, index: Number(index) } } }
    const meta = target.closest('[data-meta]')
    if (meta) return { ref: { kind: 'meta', key: meta.dataset.meta }, meta }
    const detail = target.closest('[data-deck], [data-section]')
    if (detail) return { ref: { kind: 'detail', key: detail.dataset.deck ?? 'section' }, detail }
    for (const part of ['footer', 'header']) if (target.closest(`.slide-${part}`)) return { ref: { kind: 'rail', part } }
    const part = partUnder(target)
    if (part && (part.boxes || part.ref.kind === 'arrow')) return part
    let best = null
    for (const [id, { element, nodes }] of texts.get(slide) ?? []) {
      if (!element.contains(target) || (best && !best.element.contains(element))) continue
      // Beside a text with others in the same element, such as a nested list.
      if (nodes && target !== element && !nodes.some(node => node.contains(target))) continue
      best = { id, element }
    }
    if (best) {
      const [region, index] = best.id.split(':')
      const leaf = docOf(region).leaves[index]
      if (leaf?.block != null) return { ref: { kind: 'block', region, index: leaf.block }, leaf }
      return null
    }
    if (part) return part
    if (target.closest('[data-layout-picture]')) return { ref: { kind: 'picture' } }
    // What the layout itself puts on its slides (layouts/AreaLayout.jsx).
    const area = target.closest('.slide-area--words, .slide-area--image')
    if (area) return { ref: { kind: 'part', index: [...slide.querySelectorAll('.slide-area')].indexOf(area) } }
    for (const [region, { doc }] of Object.entries(docs[slideIndex()] ?? {})) {
      for (const block of [...doc.blocks].reverse()) {
        if (!['callout', 'table', 'quote', 'blockKatex', 'steps', 'columns'].includes(block.kind)) continue
        const ref = { kind: 'block', region, index: block.index }
        if (elementOf(ref)?.contains(target)) return { ref }
      }
    }
    // Beside everything else, down where the footer is, or up at the header.
    if (y != null && [null, target].includes(target.closest('[data-region], .slide-area.is-empty')) && !target.matches('.is-empty')) {
      const ref = [{ kind: 'rail', part: 'footer' }, { kind: 'rail', part: 'header' }].find(ref => { const rect = rectOf(ref); return rect && (ref.part === 'footer' ? y >= rect.top : y <= rect.bottom) })
      if (ref) return { ref }
    }
    return slide.querySelector('.slide-bg[data-layout-picture]') ? { ref: { kind: 'picture' } } : null
  }

  // The part of a diagram under a place: one of its points, an arrow, or all
  // of it. `boxes`: in a drawing, where a press takes the box and not its text.
  function partUnder(target) {
    const element = target.closest('[data-diagram-i]')
    if (!element) return null
    const [region, number] = element.dataset.diagramI.split(':'), index = Number(number)
    const arrow = target.closest('[data-arrow]')
    if (arrow) return { ref: { kind: 'arrow', region, index, arrow: Number(arrow.dataset.arrow) } }
    const { blocks } = docOf(region), diagram = blocks[index], item = target.closest('.diagram-item')
    const block = item && blocks.find(other => other.kind === 'item' && other.start >= diagram.start && other.end <= diagram.end && elementOf({ kind: 'block', region, index: other.index }) === item)
    return { ref: { kind: 'block', region, index: block?.index ?? index }, boxes: !!block && diagram.diagram === 'boxes' }
  }
  // The diagram that something selected is, or is in: { region, block, item, arrow },
  // `item` counting its points of the first level.
  function diagramAt(ref) {
    if (ref?.kind === 'arrow') return { region: ref.region, block: docOf(ref.region).blocks[ref.index], item: null, arrow: ref.arrow }
    const doc = docOf(ref?.region), block = edits.diagramOf(doc, blockOf(ref))
    return block && { region: ref.region, block, item: pointsOf(doc, block).findIndex(point => point.start <= blockOf(ref).start && blockOf(ref).end <= point.end), arrow: null }
  }
  const pointsOf = (doc, diagram) => doc.blocks.filter(other => other.kind === 'item' && other.parent == null && other.start >= diagram.start && other.end <= diagram.end)
  const drawingText = ({ region, block }) => contentOf(region).slice(block.start, block.end)
  // Another diagram in its place, with one of its points or arrows selected.
  function writeDrawing({ region, block }, diagram, { item = null, arrow = null, edit = false } = {}) {
    const content = contentOf(region)
    if (!apply(region, { content: content.slice(0, block.start) + writeDiagram(diagram) + content.slice(block.end), at: block.start }, { kind: 'diagram' })) return
    const whole = blockOf(selected)
    if (!whole) return
    if (arrow != null) selected = { kind: 'arrow', region, index: whole.index, arrow }
    else if (item != null) selected = { kind: 'block', region, index: pointsOf(docOf(region), whole)[item].index }
    show()
    tell()
    if (edit) openPart(true)
  }
  // The text of the selected box, to write in it.
  function openPart(all = false) {
    const block = blockOf(selected), leaf = block && docOf(selected.region).leaves.find(leaf => leaf.block === block.index)
    if (leaf && openText({ region: selected.region, leaf }) && all) rich.select(session.host, 0, cellsNow().length)
  }

  // ─── Sending changes ────────────────────────────────────────────────────

  // `config`: settings of the whole talk; `index`: another slide than this one, for `meta`.
  function send(regions, { group = null, meta = null, props = null, config = null, index = slideIndex() } = {}) {
    const changes = Object.entries(regions).map(([region, content]) => {
      const clean = edits.withoutEmpty(content, read).trim()
      const expected = known[region] ?? unix(slideOf(index)?.regions[region]?.content).trim()
      known[region] = clean
      return { region, content: clean, expected }
    }).filter(change => change.content !== change.expected)
    if (!changes.length && !meta && !props && !config) return
    rev++
    post({ canvasEdit: { index, slideId: slideOf(index)?.id, changes, meta, props, config, rev, group: group && `canvas:${index}:${group}` } })
  }

  // A change made on the slide: `result` from edits.js, for one region.
  function apply(region, result, { edit = false, kind = null } = {}) {
    if (!result) return false
    result = edits.renumber(result, read, docOf(region))
    applyAll({ [region]: result.content }, { region, at: result.at }, { edit, caret: result.caret, kind })
    return true
  }
  function applyAll(regions, at, { edit = false, caret, kind = null } = {}) {
    closeText({ redraw: false })
    const index = slideIndex()
    if (own?.slide !== index) own = { slide: index, regions: {} }
    for (const [region, content] of Object.entries(regions)) {
      // The parser reads the text without the empty lines around it.
      const lead = content.length - content.trimStart().length
      if (region === at.region) at = { ...at, at: Math.max(0, at.at - lead) }
      own.regions[region] = content.trim()
    }
    send(regions)
    selected = { kind: 'block', at: { ...at, kind } }
    draw()
    if (edit) {
      const leaf = docOf(at.region).leaves.find(leaf => leaf.start <= at.at && at.at <= leaf.end) ?? docOf(at.region).leaves.find(leaf => leaf.start >= at.at)
      if (leaf) openText({ region: at.region, leaf }, { caret })
    }
  }

  // ─── Editing a text ─────────────────────────────────────────────────────

  function openText({ region, leaf }, { caret = null, focus = true } = {}) {
    closeText()
    // Closing may have drawn the slide again.
    leaf = docOf(region).leaves[leaf.index] ?? leaf
    const entry = textAt(region, leaf.index)
    if (!entry || leaf.kind === 'pictures' || leaf.block == null) return false
    const block = docOf(region).blocks[leaf.block]
    const cells = leaf.text === EMPTY || !leaf.text ? [] : readInline(leaf.text)
    let host = entry.element, restore
    if (entry.nodes) {
      host = document.createElement('mdeck-t')
      entry.nodes[0].before(host)
      const { nodes } = entry
      for (const node of nodes) node.remove()
      restore = () => { host.replaceWith(...nodes) }
    } else {
      const nodes = [...host.childNodes]
      restore = () => { host.replaceChildren(...nodes); for (const name of ['contenteditable', 'data-mdeck-editing', 'data-mdeck-empty', 'spellcheck', 'role']) host.removeAttribute(name) }
    }
    host.replaceChildren(rich.draw(cells))
    begin(host, { ref: { kind: 'block', region, index: block.index }, region, leaf, block, restore, notes: cells.map(cell => labelOf(cell.raw)).filter(Boolean), content: contentOf(region), placeholder: PLACEHOLDER[block.kind] ?? 'Text' })
    if (focus) { host.focus({ preventScroll: true }); rich.select(host, caret ?? cells.length) }
    changed()
    // The form shows the color of this point.
    if (block.diagram) tell()
    return true
  }

  function begin(host, more) {
    host.setAttribute('contenteditable', 'true')
    host.setAttribute('data-mdeck-editing', '')
    host.setAttribute('spellcheck', 'true')
    session = { host, dirty: false, ...more }
    selected = more.ref
    hovered = null
    tools.hover(null)
  }

  // A detail of the talk, in the header or footer of its slides. The section is
  // set on the slide it starts with.
  function sendDetail(key, value, group = null) {
    if (key !== 'section') return send({}, { group, config: { meta: { [key]: value || null } } })
    const from = sectionStart()
    send({}, { group, index: from.index, meta: { [from.key]: value || null } })
  }
  function sectionStart() {
    const here = slideIndex(), chapter = index => slideOf(index).meta.layout === 'chapter'
    // As parseSlides hands it on: a chapter's `part` is the section after it.
    if (chapter(here)) return { index: here, key: 'part' }
    for (let index = here; index >= 0; index--) {
      const meta = slideOf(index).authoredMeta ?? {}
      if (chapter(index) && meta.part) return { index, key: 'part' }
      if (Object.hasOwn(meta, 'section')) return { index, key: 'section' }
    }
    return { index: here, key: 'section' }
  }

  // A press beside the details, or where none are shown yet: they are asked for
  // in the bar. Where each is shown is set on the right (DeckSettings.jsx).
  function askRail(part) {
    closeText()
    const rect = rectOf({ kind: 'rail', part }), meta = context.deck.deckConfig.meta ?? {}
    const fields = (part === 'footer' ? ['author', 'date'] : ['organization', 'section'])
      .map(key => ({ label: DETAILS[key], value: String((key === 'section' ? slideOf(slideIndex()).meta[sectionStart().key] : meta[key]) ?? ''), size: key === 'date' ? 105 : 180, key }))
    selected = null
    show()
    tools.select(rect, [])
    asking = true
    post({ canvasSelection: { slide: slideIndex(), kind: 'deck-details', part } })
    told = undefined
    tools.ask({ fields, done(values) {
      asking = false
      const changed = values ? fields.flatMap(({ key, value }, i) => values[i] === value ? [] : [[key, values[i]]]) : []
      const section = changed.find(([key]) => key === 'section'), details = changed.filter(([key]) => key !== 'section')
      if (section) sendDetail('section', section[1])
      if (details.length) send({}, { config: { meta: Object.fromEntries(details.map(([key, value]) => [key, value || null])) } })
      if (!session) { show(); tell() }
    } })
  }

  function openDetail(key, element, focus) {
    openMeta(key, element, focus, { ref: { kind: 'detail', key }, placeholder: DETAILS[key], detail: true })
    tell()
  }

  // A setting shown as text, such as who said a quote.
  function openMeta(key, element, focus, more = {}) {
    closeText()
    const nodes = [...element.childNodes], text = element.textContent
    element.replaceChildren(text)
    begin(element, { ref: { kind: 'meta', key }, meta: key, text, placeholder: 'Text', ...more,
      restore: () => { element.replaceChildren(...nodes); for (const name of ['contenteditable', 'data-mdeck-editing', 'data-mdeck-empty', 'spellcheck']) element.removeAttribute(name) } })
    if (focus) { element.focus({ preventScroll: true }); rich.select(element, text.length) }
    changed()
  }

  // ─── Editing code ───────────────────────────────────────────────────────

  // The code is drawn in its colors again after each change, so the selection
  // is counted in characters. A line break after the last line, which is not
  // part of the code, lets the caret stand on an empty one.
  const isCode = ref => blockOf(ref)?.kind === 'code'
  const codeNow = () => session.host.textContent.replace(/\n$/, '')
  function drawCode(code, language) {
    session.host.innerHTML = hl(code, language)
    session.host.append('\n')
  }
  function openCode(ref, { focus = true, from = null, to = from } = {}) {
    closeText()
    const block = blockOf(ref), host = elementOf(ref)?.querySelector('pre.code-block > code')
    if (!host) return false
    const content = contentOf(ref.region)
    const code = objects.readCode(objects.plainCode(content.slice(block.start, block.end), block))
    const nodes = [...host.childNodes]
    begin(host, { ref, region: ref.region, block, code, content, placeholder: 'Code',
      restore: () => { host.replaceChildren(...nodes); for (const name of ['contenteditable', 'data-mdeck-editing', 'data-mdeck-empty', 'spellcheck']) host.removeAttribute(name) } })
    // Without support for it, what a browser puts in is still read as text.
    try { host.contentEditable = 'plaintext-only' } catch {}
    host.setAttribute('spellcheck', 'false')
    // Drawn as it is already, it keeps the element that is being pressed.
    if (host.textContent === code.code) host.append('\n')
    else drawCode(code.code, code.language)
    if (focus) { host.focus({ preventScroll: true }); selectCode(from ?? code.code.length, to ?? code.code.length) }
    changed()
    tell()
    return true
  }
  function codeSelection() {
    const current = document.getSelection()
    if (!current.rangeCount || !session.host.contains(current.anchorNode)) return null
    const range = current.getRangeAt(0), before = document.createRange()
    before.selectNodeContents(session.host)
    const count = (node, offset) => { before.setEnd(node, offset); return Math.min(before.toString().length, codeNow().length) }
    return { from: count(range.startContainer, range.startOffset), to: count(range.endContainer, range.endOffset) }
  }
  function selectCode(from, to = from) {
    const place = wanted => {
      const walker = document.createTreeWalker(session.host, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(), left = wanted; node; left -= node.length, node = walker.nextNode()) if (left <= node.length) return [node, left]
      return [session.host, session.host.childNodes.length]
    }
    const range = document.createRange()
    range.setStart(...place(from))
    range.setEnd(...place(to))
    const current = document.getSelection()
    current.removeAllRanges()
    current.addRange(range)
  }
  // `text` in place of the selection, or of what stands from `from` to `to`.
  function putCode(text, { from, to } = codeSelection() ?? { from: codeNow().length, to: codeNow().length }, caret = null) {
    const code = codeNow()
    drawCode(code.slice(0, from) + text + code.slice(to), session.code.language)
    selectCode(...(caret ?? [from + text.length]))
    codeTyped()
  }
  function codeTyped({ composing = false } = {}) {
    session.dirty = true
    const code = codeNow(), { block, region, content } = session
    if (!composing) {
      const at = codeSelection()
      drawCode(code, session.code.language)
      if (at) selectCode(at.from, at.to)
    }
    const text = objects.placeCode(objects.writeCode({ ...session.code, code }), block.prefix)
    session.latest = content.slice(0, block.start) + text + content.slice(block.end)
    send({ [region]: session.latest }, { group: `${region}:${block.start}` })
    // More lines may need the slide fitted again, or the code scrolled.
    session.host.dispatchEvent(new CustomEvent('mdeck:refit', { bubbles: true }))
    followCaret()
    changed()
    tell()
  }
  function followCaret() {
    const pre = session.host.closest('pre'), selection = document.getSelection()
    if (!selection.rangeCount || (pre.scrollHeight <= pre.clientHeight && pre.scrollWidth <= pre.clientWidth)) return
    const caret = selection.getRangeAt(0).getClientRects()[0], box = pre.getBoundingClientRect()
    if (!caret?.height) return
    const scale = box.height / pre.offsetHeight || 1, room = caret.height
    const beyond = (low, high, from, to) => low < from ? low - from : high > to ? high - to : 0
    pre.scrollTop += beyond(caret.top - room, caret.bottom + room, box.top, box.bottom) / scale
    pre.scrollLeft += beyond(caret.left - room, caret.right + room, box.left, box.right) / scale
  }
  function codeKey(event, { mod, name, take }) {
    if (name === 'escape') return take(() => { closeText(); tell() })
    if (mod || event.altKey) return
    if (name === 'enter') return take(newLine)
    if (name !== 'tab') return
    take(() => {
      const code = codeNow(), { from, to } = codeSelection() ?? { from: 0, to: 0 }
      if (from === to && !event.shiftKey) return putCode('  ')
      // The lines of the selection move as a whole.
      const start = code.lastIndexOf('\n', from - 1) + 1
      const lines = code.slice(start, to).split('\n')
      const moved = lines.map(line => event.shiftKey ? line.replace(/^(?: {1,2}|\t)/, '') : line && `  ${line}`)
      const text = moved.join('\n')
      putCode(text, { from: start, to }, [Math.max(start, from + moved[0].length - lines[0].length), start + text.length])
    })
  }
  // The next line starts below this one, a step further after a colon or a bracket.
  function newLine() {
    const { from } = codeSelection() ?? { from: codeNow().length }
    const line = codeNow().slice(0, from).split('\n').at(-1)
    putCode(`\n${/^[ \t]*/.exec(line)[0]}${/[:{[(]\s*$/.test(line) ? '  ' : ''}`)
  }

  const isCitation = raw => /^(?:\[.*)?@/s.test(raw ?? '') && !labelOf(raw)
  const labelOf = raw => /^\[\^([^\]\s]+)\]$/.exec(raw ?? '')?.[1]
  const refersTo = (content, label) => content.split(`[^${label}]`).slice(1).some(after => !after.startsWith(':'))
  const cellsNow = () => rich.read(session.host, { hardSpaces: session.leaf?.text.includes('\u00a0') })
  // The slide's text with what is typed now.
  const typed = (cells = cellsNow()) => {
    const { content, leaf } = session
    const text = writeInline(cells, leaf.kind)
    const result = edits.replaceText(content, leaf, text)
    // A footnote whose number is gone from the text goes too.
    for (const label of session.notes) if (!refersTo(result.content, label)) result.content = edits.setFootnote(result.content, label, null)
    return { ...result, text }
  }

  function typing(event) {
    if (session.code) return codeTyped({ composing: !!event?.isComposing })
    session.dirty = true
    if (session.meta) {
      const text = session.host.textContent.replace(/\s+/g, ' ').trim()
      if (text !== session.text && session.detail) { session.text = text; sendDetail(session.meta, text, `detail:${session.meta}`) }
      else if (text !== session.text) { session.text = text; send({}, { group: `meta:${session.meta}`, meta: { [session.meta]: text === '' ? null : text } }) }
      changed()
      return
    }
    const cells = cellsNow()
    if (shortcut(cells)) return
    const { content } = typed(cells)
    session.latest = content
    send({ [session.region]: content }, { group: `${session.region}:${session.leaf.start}` })
    changed()
    if (session?.block.diagram) tell()
  }

  // "- ", "1. " and "# " typed at the start of a text make it one.
  function shortcut(cells) {
    const { block, leaf, region, content } = session
    if (!['paragraph', 'heading'].includes(block.kind)) return false
    const caret = rich.selection(session.host)
    const [, mark] = /^(#{1,3}|[-*]|1[.)]) $/.exec(plainText(cells.slice(0, caret?.from ?? 0))) ?? []
    if (!mark) return false
    const text = writeInline(cells.slice(mark.length + 1), leaf.kind)
    const replaced = edits.replaceText(content, leaf, text).content
    const doc = read(replaced)
    const next = doc.leaves.find(other => other.start === leaf.start)
    const result = next && edits.setKind(replaced, doc, next, mark[0] === '#' ? `h${mark.length}` : /\d/.test(mark) ? 'ol' : 'ul')
    return result ? apply(region, { ...result, caret: 0 }, { edit: true }) : false
  }

  function changed() {
    if (!session) return show()
    const empty = !session.host.textContent.trim() && !session.host.querySelector('[data-c]')
    session.host.toggleAttribute('data-mdeck-empty', empty)
    // Holds the line open, and says where the text will be.
    if (empty && !session.host.querySelector('br') && !session.code) session.host.append(document.createElement('br'))
    show()
  }

  /** Ends the editing of a text; the block stays selected. */
  function closeText({ redraw = true } = {}) {
    if (!session) return
    const { latest, region, restore, dirty } = session
    if (session.leaf) last = { slide: slideIndex(), region, at: session.leaf.start, caret: session.caret ?? null }
    // The place of the block, which may be gone when nothing was written.
    const at = session.code ? { region, at: session.block.start, kind: 'code' } : session.leaf && { region, at: session.leaf.start }
    const clean = edits.withoutEmpty(latest ?? session.content ?? '', read)
    restore()
    session = null
    if (!redraw) return
    if (at) {
      const hadEmpty = contentOf(at.region).includes(EMPTY)
      if (dirty || hadEmpty) {
        own = { slide: slideIndex(), regions: { ...(own?.slide === slideIndex() ? own.regions : {}), [at.region]: clean } }
        selected = { kind: 'block', at }
        catchUp()
        return draw()
      }
    }
    if (waiting) { catchUp(); return draw() }
    show()
  }

  // The newest deck from the editor takes over, unless a change of this frame
  // is still on its way there.
  function catchUp() {
    if (!waiting) return
    const next = waiting
    waiting = null
    if (next.rev < rev) return
    context = next
    own = null
    known = {}
  }

  // ─── The selected block ─────────────────────────────────────────────────

  function select(ref) {
    closeText()
    connecting = null
    selected = ref
    show()
    tell()
  }
  const run = (change, options) => {
    if (session?.code) closeText()
    if (selected?.kind !== 'block' || blockOf(selected)?.within) return
    // With a text open, work on what is typed so far.
    const { region } = selected
    if (session) {
      const { content } = typed()
      const doc = read(content)
      const leaf = doc.leaves[session.leaf.index]
      const caret = rich.selection(session.host)?.from
      const result = change(content, doc, doc.blocks[session.block.index], leaf)
      return apply(region, result && { caret, ...result }, { edit: true, ...options })
    }
    return apply(region, change(contentOf(region), docOf(region), blockOf(selected), leavesIn(selected)[0]), options)
  }
  const containerOf = ref => {
    const block = blockOf(ref)
    const around = block && docOf(ref.region).blocks.filter(other => other !== block && other.start <= block.start && other.end >= block.end && (other.start < block.start || other.end > block.end || other.index < block.index)).at(-1)
    return around ? { kind: 'block', region: ref.region, index: around.index } : null
  }
  const act = {
    up: () => run((c, d, b) => edits.moveBlock(c, d, b, -1), { edit: false }),
    down: () => run((c, d, b) => edits.moveBlock(c, d, b, 1), { edit: false }),
    copy: () => blockOf(selected)?.kind === 'item' && blockOf(selected).diagram === 'boxes' ? act.addPart(true) : run((c, d, b) => edits.duplicateBlock(c, d, b), { edit: false }),
    remove: () => {
      if (session?.code) closeText()
      if (selected?.kind === 'part') return
      if (selected?.kind === 'picture') return post({ canvasPicture: { remove: true } })
      if (selected?.kind === 'citation') {
        const { region, leaf, nth } = selected, { start, end } = citationsOf(region, leaf)[nth], content = contentOf(region)
        const before = content.slice(0, start).replace(/ $/, '')
        return apply(region, { content: before + content.slice(end), at: docOf(region).leaves[leaf].start })
      }
      if (selected?.kind === 'meta') { const { key } = selected; closeText(); return send({}, { meta: { [key]: null } }) }
      if (selected?.kind === 'detail') { const { key } = selected; closeText(); return sendDetail(key, null) }
      if (selected?.kind === 'arrow') {
        const at = diagramAt(selected), diagram = readDiagram(drawingText(at))
        return writeDrawing(at, { ...diagram, arrows: diagram.arrows.filter((_, i) => i !== at.arrow) })
      }
      const drawing = blockOf(selected)?.kind === 'item' && diagramAt(selected)
      if (drawing) {
        // An empty point goes as soon as nobody writes in it.
        const gone = session && !cellsNow().length && drawing.block.diagram !== 'boxes'
        closeText()
        if (gone) return tell()
        const at = diagramAt(selected), diagram = at && readDiagram(drawingText(at))
        if (!at) return
        // The last part takes the diagram with it, and a box its arrows.
        if (at.item >= 0 && blockOf(selected).parent == null && diagram.items.length < 2) selected = { kind: 'block', region: at.region, index: at.block.index }
        else if (at.block.diagram === 'boxes' && at.item >= 0) return writeDrawing(at, withoutBox(diagram, at.item))
      }
      const { region } = selected
      const block = blockOf(selected), content = session ? typed().content : contentOf(region)
      const doc = read(content)
      const result = edits.removeBlock(content, doc, doc.blocks[block.index])
      closeText({ redraw: false })
      apply(region, result)
      if (!own?.regions[region]) select(null)
    },
    // One more part of a diagram: after the selected one, or beside it.
    addPart(copy = false) {
      closeText()
      const at = diagramAt(selected)
      if (!at) return
      const diagram = readDiagram(drawingText(at)), like = diagram.items[at.item]
      if (diagram.kind === 'boxes') return writeDrawing(at, withBox(diagram, copy ? { text: like.text, shape: like.shape, color: like.color } : {}, at.item >= 0 ? at.item : diagram.items.length - 1), { item: diagram.items.length, edit: !copy })
      const place = at.item >= 0 ? at.item + 1 : diagram.items.length
      writeDrawing(at, { ...diagram, items: diagram.items.toSpliced(place, 0, { text: 'Text', items: [] }) }, { item: place, edit: true })
    },
    arrow(change) {
      const at = diagramAt(selected), diagram = readDiagram(drawingText(at))
      writeDrawing(at, { ...diagram, arrows: diagram.arrows.map((arrow, i) => i === at.arrow ? { ...arrow, ...change(arrow) } : arrow) }, { arrow: at.arrow })
    },
    arrowWords() {
      const at = diagramAt(selected), { label } = readDiagram(drawingText(at)).arrows[at.arrow]
      const arrow = selected
      asking = true
      tools.ask({ fields: [{ label: 'Words at the arrow', value: label, size: 260 }], done(values) {
        asking = false
        if (!values || values[0] === label || !elementOf(arrow)) return show()
        selected = arrow
        act.arrow(() => ({ label: values[0] }))
      } })
    },
    connect() {
      closeText()
      connecting = selected
      show()
    },
    kind: kind => run((c, d, b, leaf) => leaf && edits.setKind(c, d, leaf, kind)),
    indent: () => run((c, d, b) => edits.indentItem(c, d, b)),
    outdent: () => run((c, d, b) => edits.outdentItem(c, d, b)),
    table: change => {
      const { row = 0, column = 0 } = session?.leaf ?? leavesIn(selected).at(-1) ?? {}
      run((c, d, b) => { const result = edits.changeTable(c, b, change, /row/.test(change) ? row : column); return result && { ...result, caret: undefined } }, { edit: false, kind: 'table' })
      // On into the first cell of the new row or column.
      const { region } = selected
      const added = /^add/.test(change) && docOf(region).leaves.find(leaf => leaf.kind === 'cell' && docOf(region).blocks[leaf.block] === blockOf(selected) && leaf.row === (change === 'add-row' ? row + 1 : 0) && leaf.column === (change === 'add-row' ? 0 : column + 1))
      if (added) openText({ region, leaf: added })
    },
    mark(type, key) {
      const range = rich.selection(session.host)
      if (!range) return
      let { from, to } = range
      const cells = cellsNow()
      // Without a selection: the word at the caret.
      if (from === to) {
        const word = cell => cell && !cell.atom && /[\p{L}\p{N}_'’-]/u.test(cell.char)
        while (word(cells[from - 1])) from--
        while (word(cells[to])) to++
      }
      if (from === to) return
      redrawText(toggleMark(cells, from, to, type === 'code' ? { type, key: `new:${Date.now()}`, raw: null, text: null } : { type, key }), range)
    },
    link() {
      const { host } = session
      const range = rich.selection(host)
      if (!range) return
      const cells = cellsNow()
      let { from, to } = range
      const current = cells[from]?.marks.find(mark => mark.type === 'link') ?? cells[from - 1]?.marks.find(mark => mark.type === 'link')
      if (current) {
        const linked = cell => cell?.marks.some(mark => mark.type === 'link' && mark.key === current.key)
        while (linked(cells[from - 1])) from--
        while (linked(cells[to])) to++
      }
      ask([{ label: 'Address, such as https://example.org; empty takes the link away', value: current?.href ?? '' }], range, ([href]) => {
        const address = /^(?:[a-z][a-z0-9+.-]*:|[#./])/i.test(href) || !href ? href : `https://${href}`
        if (from === to && address) {
          const added = address.replace(/^https?:\/\//, '').split('').map(char => ({ char, marks: [] }))
          redrawText(setLink([...cells.slice(0, from), ...added, ...cells.slice(from)], from, from + added.length, address), { from: from + added.length, to: from + added.length })
        } else redrawText(setLink(cells, from, to, address), range)
      })
    },
    // One by one, or all at once again.
    steps: () => run((c, d, b) => edits.toggleSteps(c, d, b), { edit: false }),
    unwrap: () => run((c, d, b) => edits.unwrap(c, b), { edit: false }),
    align: side => { const { column = 0 } = session?.leaf ?? {}; run((c, d, b) => edits.changeTable(c, b, side, column), { edit: false, kind: 'table' }) },
    // A formula or footnote, at the caret or in place of the one at `index`.
    thing(kind, index = null) {
      const range = rich.selection(session.host) ?? { from: 0, to: 0 }
      const cells = cellsNow()
      const from = index ?? range.from, to = index == null ? range.to : index + 1
      const old = index == null ? null : cells[index].raw
      const put = raw => redrawText([...cells.slice(0, from), ...(raw ? [{ atom: true, raw, marks: cells[from - 1]?.marks.filter(mark => mark.type !== 'link' && mark.type !== 'code') ?? [] }] : []), ...cells.slice(to)], { from: from + (raw ? 1 : 0), to: from + (raw ? 1 : 0) })
      if (kind === 'formula') return ask([{ label: 'Formula in LaTeX, such as x^2', value: old?.replace(/^\$+|\$+$/g, '') ?? '' }], range, ([tex]) => put(tex && `$${tex}$`))
      if (kind === 'footnote') {
        const label = labelOf(old) ?? edits.freeFootnote(Object.keys(docs[slideIndex()] ?? {}).map(region => contentOf(region)))
        return ask([{ label: 'Footnote', value: old ? noteText(label) : '', size: 360 }], range, ([text]) => {
          if (!text) return put('')
          if (!old) session.notes.push(label)
          if (Object.keys(docs[slideIndex()]).some(name => name !== session.region && edits.footnoteText(contentOf(name), label) != null)) return writeNote(label, text)
          session.content = edits.setFootnote(session.content, label, text)
          put(`[^${label}]`)
        })
      }
    },
  }

  // Asks in the bar while a text is open; then goes on in the text.
  function ask(fields, range, use) {
    const open = session
    asking = true
    tools.ask({ fields, done(values) {
      asking = false
      if (session !== open) return show()
      open.host.focus({ preventScroll: true })
      if (values) use(values)
      if (session === open) { if (!values) rich.select(open.host, range.from, range.to); changed() }
    } })
  }

  // The words of a footnote, whichever area of the slide has them.
  const noteText = label => Object.keys(docs[slideIndex()] ?? {}).map(region => edits.footnoteText(contentOf(region), label)).find(text => text != null) ?? ''
  function writeNote(label, text) {
    const regions = Object.keys(docs[slideIndex()] ?? {})
    const region = regions.find(name => edits.footnoteText(contentOf(name), label) != null) ?? regions.find(name => refersTo(contentOf(name), label))
    if (region) apply(region, { content: edits.setFootnote(contentOf(region), label, text), at: 0 })
  }
  // A footnote at the slide's bottom, by its place there.
  function askNote(item) {
    closeText()
    const labels = [...new Set(Object.keys(docs[slideIndex()] ?? {}).flatMap(region => [...contentOf(region).matchAll(/\[\^([^\]\n]+)\](?!:)/g)].map(match => match[1])))]
    const label = labels[[...item.parentElement.children].indexOf(item)]
    if (!label) return
    selected = null
    tools.select(item.getBoundingClientRect(), [])
    asking = true
    tools.ask({ fields: [{ label: 'Footnote', value: noteText(label), size: 420 }], done(values) { asking = false; const text = values?.[0]; if (text && text !== noteText(label)) writeNote(label, text); else show() } })
  }

  function redrawText(cells, range) {
    session.host.replaceChildren(rich.draw(cells))
    session.host.focus({ preventScroll: true })
    rich.select(session.host, range.from, range.to)
    typing()
  }

  // ─── The tools over the slide ───────────────────────────────────────────

  const tools = createTools({ onGrip: event => startDrag(event), onEdge: (edge, event) => startResize(edge, event) })

  function barItems() {
    const both = [{ icon: 'copy', title: `Duplicate (${shownKeys('⌘D')})`, run: act.copy }, { icon: 'trash', title: 'Remove', run: act.remove }]
    if (connecting) return ['Click the box the arrow goes to', { icon: 'close', text: 'Cancel', title: 'No arrow', run: () => { connecting = null; show() } }]
    if (selected.kind === 'arrow') {
      const arrow = readDiagram(drawingText(diagramAt(selected))).arrows[selected.arrow]
      return ['Arrow', { title: 'Its ends', options: ENDS, value: arrow.start && arrow.end ? 'both' : arrow.start || arrow.end ? 'end' : 'none', run: value => act.arrow(({ from, to, start, end }) => value === 'end' && start && !end ? {} : { start: value === 'both', end: value !== 'none' }) },
        { text: 'Turn round', title: 'Let it point the other way', run: () => act.arrow(({ from, to }) => ({ from: to, to: from })) },
        { text: 'Words', title: 'Words at the arrow', run: act.arrowWords }, '-',
        { text: 'Dashed', title: 'A dashed line', run: () => act.arrow(({ dashed }) => ({ dashed: !dashed })), pressed: arrow.dashed },
        { text: 'Corners', title: 'With corners instead of straight', run: () => act.arrow(({ elbow }) => ({ elbow: !elbow })), pressed: arrow.elbow }, '-', { icon: 'trash', title: 'Remove', run: act.remove }]
    }
    if (selected.kind === 'part') return ['On every slide with this layout', { text: 'Edit layout', title: 'Change the layout of this slide', run: () => post({ canvasKey: 'editLayout' }) }]
    if (selected.kind === 'detail') {
      return [selected.key === 'section' ? 'Section, up to the next one' : `${DETAILS[selected.key]}, for the whole talk`, { icon: 'settings', text: 'Where it is shown', title: 'Where it is shown', run: () => post({ canvasKey: 'talk' }) },
        { icon: 'trash', title: 'Remove', run: act.remove }]
    }
    if (selected.kind === 'citation') return ['Citation', { icon: 'reader', text: 'Work, page and style', title: 'Its settings on the right', run: () => post({ canvasKey: 'settings' }) }, { icon: 'trash', title: 'Remove', run: act.remove }]
    if (selected.kind === 'meta') return ['Text', { icon: 'trash', title: 'Remove', run: act.remove }]
    if (selected.kind === 'picture') return [{ icon: 'picture', text: 'Choose a picture', title: 'Choose a picture', run: () => choosePictures({ prop: 'image' }) }, { icon: 'trash', title: 'Remove the picture', run: act.remove }]
    const block = blockOf(selected)
    const all = docOf(selected.region).blocks.filter(other => other.group === block.group)
    const at = all.indexOf(block)
    const move = all.length > 1 ? [{ icon: 'up', title: 'Move up (⌥↑)', run: act.up, disabled: at === 0 }, { icon: 'down', title: 'Move down (⌥↓)', run: act.down, disabled: at === all.length - 1 }] : []
    const leaf = session?.leaf ?? (['item', 'heading', 'paragraph'].includes(block.kind) ? leavesIn(selected)[0] : null)
    if (leaf?.kind === 'pictures') return [{ icon: 'picture', text: 'Replace', title: 'Replace the picture', run: () => replacePicture() }, '-', ...move, ...both]
    if (block.within) return [NAMES[block.kind], '-', both[1]]
    const items = []
    const kind = edits.kindOf(block)
    if (block.diagram && block.kind === 'item') items.push(PARTS[block.diagram])
    else if (kind) items.push({ title: 'Kind of text', options: block.depth > 3 ? [...KINDS, [kind, 'Smallest heading', { icon: 'heading', size: 8 }]] : KINDS, value: kind, run: act.kind })
    else items.push(block.kind === 'component' ? objects.nameOf(block.name, contentOf(selected.region).slice(block.start, block.end)) : NAMES[block.kind] ?? 'Block')
    if (session?.leaf) {
      const range = rich.selection(session.host) ?? { from: 0, to: 0 }
      const cells = cellsNow()
      const on = type => isMarked(cells, range.from === range.to ? Math.max(0, range.from - 1) : range.from, Math.max(range.to, range.from), type)
      items.push('-', { icon: 'bold', title: `Bold (${shownKeys('⌘B')})`, run: () => act.mark('strong', '**'), pressed: on('strong') }, { icon: 'italic', title: `Emphasis (${shownKeys('⌘I')})`, run: () => act.mark('em', '*'), pressed: on('em') },
        { icon: 'code', title: `Code (${shownKeys('⌘E')})`, run: () => act.mark('code'), pressed: on('code') }, { icon: 'link', title: `Link (${shownKeys('⌘K')})`, run: act.link, pressed: on('link') },
        '-', { icon: 'formula', title: 'Formula in the text', run: () => act.thing('formula') }, { icon: 'reader', title: 'Citation: cite one of your sources here', run: () => post({ canvasKey: 'sources' }) }, { icon: 'footnote', title: 'Footnote', run: () => act.thing('footnote') })
    }
    if (block.diagram) items.push('-', { icon: 'add', text: PARTS[block.diagram], title: `Add a ${PARTS[block.diagram].toLowerCase()}`, run: () => act.addPart() })
    if (block.diagram === 'boxes' && block.kind === 'item') items.push({ text: 'Arrow to…', title: 'Then click the box it goes to', run: act.connect })
    else if (block.kind === 'item') items.push('-', { icon: 'outdent', title: 'One level up (⇧Tab)', run: act.outdent, disabled: block.parent == null }, { icon: 'indent', title: 'One level down (Tab)', run: act.indent, disabled: at === 0 })
    if (block.kind === 'table') items.push('-', { text: '+ Row', title: 'Add a row below', run: () => act.table('add-row') }, { text: '+ Column', title: 'Add a column to the right', run: () => act.table('add-column') },
      { text: '− Row', title: 'Remove this row', run: () => act.table('remove-row') }, { text: '− Column', title: 'Remove this column', run: () => act.table('remove-column') })
    if (block.kind === 'table' && session?.leaf.column != null) items.push({ title: 'Alignment of this column', options: ALIGN, value: edits.alignOf(session.content, block, session.leaf.column), run: act.align })
    if (['callout', 'columns'].includes(block.kind) || (block.kind === 'diagram' && block.diagram !== 'boxes')) items.push('-', { text: 'Take apart', title: block.kind === 'diagram' ? 'Keep its points as a list' : 'Keep what is in it, without the frame around it', run: act.unwrap })
    if (items.at(-1) !== '-') items.push('-')
    if (!['heading', 'hr'].includes(block.kind)) items.push({ icon: 'steps', title: 'One by one: appears step by step while presenting', run: act.steps, pressed: edits.isStepped(contentOf(selected.region), docOf(selected.region), block) })
    // Boxes stand where they are put, not one after the other.
    return [...items, ...(block.kind === 'item' && block.diagram === 'boxes' ? [] : move), ...both]
  }

  // Where the first letter will stand. The theme may draw a number or a sign in
  // the element's own ::before, so the prompt is not drawn there.
  function emptyPlace() {
    const { host } = session, style = getComputedStyle(host)
    const mark = host.querySelector('br') ?? host
    const box = mark.getBoundingClientRect(), around = host.getBoundingClientRect()
    const rect = box.height ? box : around
    const scale = host.offsetHeight ? around.height / host.offsetHeight : 1
    return { left: rect.left, top: rect.top, height: rect.height, size: parseFloat(style.fontSize) * scale, family: style.fontFamily, weight: style.fontWeight, color: style.color, align: style.textAlign, rtl: style.direction === 'rtl' }
  }

  // A chart, a picture or a component gets its size only some moments after it is drawn.
  const sized = new ResizeObserver(() => requestAnimationFrame(() => show()))
  let watched = null
  function watchSize() {
    const element = (selected && elementOf(selected)) || null
    if (element === watched) return
    sized.disconnect()
    watched = element
    if (element) sized.observe(element)
  }
  function show() {
    watchSize()
    tools.placeholder(null)
    const rect = selected && rectOf(selected)
    if (!resizing) tools.edges(document.documentElement.hasAttribute('data-canvas-dragging') ? [] : edges())
    if (asking) return
    if (!rect || document.documentElement.hasAttribute('data-canvas-dragging')) return tools.select(null)
    tools.placeholder(session?.host.hasAttribute('data-mdeck-empty') ? { text: session.placeholder, ...emptyPlace() } : null)
    const box = selected.kind === 'block' && blockOf(selected).kind === 'item' && blockOf(selected).diagram === 'boxes'
    tools.select(rect, barItems(), { text: !!session, movable: selected.kind === 'block' && !box })
  }

  // What can be made wider, narrower or taller by its edge: the columns of the
  // slide's layout, and the selected thing.
  function edges() {
    const list = []
    for (const box of section()?.querySelectorAll('[data-ratio]') ?? []) {
      list.push(...betweenColumns([...box.children].slice(0, 2), { write: shares => send({}, { props: { [box.dataset.ratio]: shares } }) }).map(edge => ({ ...edge, quiet: true })))
    }
    const block = !session && blockOf(selected), element = block && elementOf(selected)
    if (!element) return list
    const { region } = selected
    const text = contentOf(region).slice(block.start, block.end)
    const write = next => { const content = contentOf(region); apply(region, { content: content.slice(0, block.start) + next + content.slice(block.end), at: block.start }, { kind: block.kind }) }
    if (block.kind === 'item' && block.diagram === 'boxes') {
      const at = diagramAt(selected), rect = element.getBoundingClientRect(), drags = () => drawingDrags(elementOf({ kind: 'block', region, index: at.block.index }), drawingText(at), (diagram, more) => writeDrawing(at, diagram, more))
      list.push({ x: rect.right, y: rect.bottom, axis: 'xy', length: 18, title: 'Drag to change the size', start: () => drags().size(at.item) },
        { x: rect.right + 24, y: rect.top + rect.height / 2, axis: 'arrow', length: 22, title: 'Drag to another box for an arrow to it', start: () => drags().connect(at.item) })
    }
    if (block.kind === 'columns') list.push(...betweenColumns([...element.querySelectorAll(':scope > .column')], { write: shares => write(objects.setColumnShares(text, shares)) }))
    else if (block.kind === 'component') list.push(...componentEdges(element, block.name, text, write))
    else if (block.kind === 'paragraph' && leavesIn(selected)[0]?.kind === 'pictures') list.push(...pictureEdges(element, text, write))
    return list
  }
  let resizing = false
  function startResize(edge, down) {
    if (session) {
      // The edge belongs to the slide as it is drawn after the text is closed.
      closeText()
      edge = edges().find(other => other.axis === edge.axis && Math.hypot(other.x - edge.x, other.y - edge.y) < 40)
      if (!edge) return
    }
    let drag = null
    const move = event => {
      if (!drag) {
        if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < 3) return
        resizing = true
        drag = edge.start()
      }
      tools.size(drag.to(event), event.clientX, event.clientY)
      tools.edges([{ ...edge, ...(edge.axis !== 'y' && { x: event.clientX }), ...(edge.axis !== 'x' && { y: event.clientY }) }])
      show()
    }
    const end = event => {
      for (const [name, listener] of listeners) window.removeEventListener(name, listener, true)
      tools.size(null)
      resizing = false
      if (drag) drag.stop(event.type === 'pointerup')
      else if (event.type === 'pointerup') edge.click?.()
      show()
    }
    const cancel = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); end(event) } }
    const listeners = [['pointermove', move], ['pointerup', end], ['pointercancel', end], ['keydown', cancel]]
    for (const [name, listener] of listeners) window.addEventListener(name, listener, true)
  }

  // The editor shows a form for what is selected.
  let told = null
  function tell() {
    // While code is typed, its form stays there and shows it.
    const content = session?.latest ?? (selected?.region && contentOf(selected.region))
    if (diagramAt(session?.ref ?? selected)) return tellAbout(drawingNow())
    const block = session?.code ? read(content).blocks[session.block.index] : !session && blockOf(selected)
    const about = block ? { slide: slideIndex(), region: selected.region, kind: block.kind, name: block.name ?? null, start: block.start, end: block.end, text: content.slice(block.start, block.end), ...(block.kind === 'code' && { prefix: block.prefix, fenced: block.fenced }), pictures: leavesIn(selected)[0]?.kind === 'pictures' && block.kind !== 'list' }
      : selected?.kind === 'picture' ? { slide: slideIndex(), kind: 'layout-picture' }
      : selected?.kind === 'citation' ? citedNow()
      : selected?.kind === 'detail' ? { slide: slideIndex(), kind: 'deck-details', part: elementOf(selected)?.closest('.slide-header') ? 'header' : 'footer' } : null
    tellAbout(about)
  }
  function tellAbout(about) {
    const described = JSON.stringify(about)
    if (described !== told) { told = described; post({ canvasSelection: about }) }
  }
  // The form of a diagram stays while something in it is selected or written.
  function drawingNow() {
    const at = diagramAt(session?.ref ?? selected), { region } = at
    let content = contentOf(region), { block } = at
    if (session || content.includes(EMPTY)) {
      const which = docOf(region).blocks.filter(other => other.kind === 'diagram').indexOf(block)
      content = edits.withoutEmpty(session?.latest ?? session?.content ?? content, read).trim()
      block = read(content).blocks.filter(other => other.kind === 'diagram')[which]
      if (!block) return null
    }
    return { slide: slideIndex(), region, kind: 'diagram', name: null, start: block.start, end: block.end, text: content.slice(block.start, block.end), part: at.item >= 0 ? at.item : null, arrow: at.arrow }
  }

  function citedNow() {
    const { region, leaf, nth } = selected, cited = citationsOf(region, leaf)[nth]
    return cited ? { slide: slideIndex(), region, kind: 'citation', name: null, start: cited.start, end: cited.end, text: cited.raw } : null
  }

  // ─── Pictures ───────────────────────────────────────────────────────────

  const chooser = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp,image/avif,image/svg+xml', hidden: true })
  let picturePlace = null
  chooser.addEventListener('change', () => { const files = [...chooser.files]; chooser.value = ''; if (files.length) post({ canvasPicture: { files, place: picturePlace } }) })
  tools.host.shadowRoot.append(chooser)
  function choosePictures(place) { picturePlace = place; chooser.click() }
  function replacePicture() {
    const block = blockOf(selected)
    choosePictures({ replace: { region: selected.region, start: block.start, end: block.end, text: contentOf(selected.region).slice(block.start, block.end) } })
  }

  // ─── Dragging ───────────────────────────────────────────────────────────

  function startDrag(down) {
    if (selected?.kind !== 'block') return
    closeText()
    const source = selected, block = blockOf(source)
    if (!block || block.within) return
    const targets = []
    for (const [region, { doc }] of Object.entries(docs[slideIndex()] ?? {})) {
      for (const other of doc.blocks) {
        const within = region === source.region && other.start >= block.start && other.end <= block.end
        if (within || other.within || (block.kind === 'item' && block.diagram !== other.diagram) || (block.kind === 'item') !== (other.kind === 'item')) continue
        const rect = rectOf({ kind: 'block', region, index: other.index })
        if (rect?.height) targets.push({ region, block: other, rect })
      }
    }
    let goal = null
    document.documentElement.setAttribute('data-canvas-dragging', '')
    show()
    const move = event => {
      goal = null
      let best = Infinity
      for (const target of targets) {
        const { rect } = target
        const beside = Math.max(rect.left - event.clientX, 0, event.clientX - rect.right)
        for (const after of [false, true]) {
          const distance = Math.abs(event.clientY - (after ? rect.bottom : rect.top)) + beside * 3
          if (distance < best) { best = distance; goal = { ...target, after } }
        }
      }
      tools.line(goal && { left: goal.rect.left, top: (goal.after ? goal.rect.bottom + 4 : goal.rect.top - 8), width: goal.rect.width, height: 4 })
    }
    const end = event => {
      for (const [name, listener] of listeners) window.removeEventListener(name, listener, true)
      document.documentElement.removeAttribute('data-canvas-dragging')
      tools.line(null)
      if (event.type !== 'pointerup' || !goal) return show()
      const content = contentOf(source.region), doc = docOf(source.region)
      if (goal.region === source.region) { if (!apply(source.region, edits.placeBlock(content, doc, block, goal.block, goal.after), { kind: block.kind })) show(); return }
      const result = edits.placeBlock(content, doc, block, goal.block, goal.after, { content: contentOf(goal.region) })
      if (!result) return show()
      applyAll({ [source.region]: result.from, [goal.region]: result.to.content }, { region: goal.region, at: result.to.at }, { kind: block.kind })
    }
    const cancel = event => { if (event.key === 'Escape') { event.stopPropagation(); end(event) } }
    const listeners = [['pointermove', move], ['pointerup', end], ['pointercancel', end], ['keydown', cancel]]
    for (const [name, listener] of listeners) window.addEventListener(name, listener, true)
    move(down)
  }

  // ─── The pointer ────────────────────────────────────────────────────────

  const ours = event => event.composedPath().includes(tools.host)
  // Run and Copy at a code block do here what they do in the talk.
  const codeButton = event => event.target.closest?.('.code-block-actions button')
  // The text is made editable before the browser acts on the press, so that it
  // sets the caret, and a drag selects words, as in any text.
  document.addEventListener('pointerdown', event => {
    if (ours(event) || event.button) return
    const inside = session?.host.contains(event.target)
    if (inside) {
      event.stopPropagation()
      const atom = event.target.closest('.mdeck-atom')
      const index = atom && rich.indexOf(session.host, atom), raw = atom && cellsNow()[index]?.raw
      if (isCitation(raw)) {
        const nth = cellsNow().slice(0, index).filter(cell => cell.atom && isCitation(cell.raw)).length
        event.preventDefault()
        return select({ kind: 'citation', region: session.region, leaf: session.leaf.index, nth })
      }
      const kind = !raw ? null : labelOf(raw) ? 'footnote' : /^\$/.test(raw) ? 'formula' : null
      if (kind) { event.preventDefault(); act.thing(kind, index) }
      return
    }
    const note = event.target.closest?.('.slide-footnotes li')
    if (note && section()?.contains(note)) { event.preventDefault(); event.stopPropagation(); return askNote(note) }
    if (codeButton(event)) {
      event.stopPropagation()
      if (asking) tools.answer()
      return
    }
    let { target } = event
    const there = () => { if (!target.isConnected) target = document.elementFromPoint(event.clientX, event.clientY) ?? target; return under(target, event.clientY) }
    // What is asked for in the bar belongs to what is still selected.
    if (asking) tools.answer()
    let found = there()
    if (!found && !section()?.contains(target)) return
    event.stopPropagation()
    // Closing the open text may draw the slide again, with what a form has
    // changed meanwhile or without a point left empty. The press is for what
    // is under it then, which may have another number.
    if (session && found?.ref.kind === 'block' && !(found.boxes && session.ref.index === found.ref.index)) {
      closeText()
      found = there()
    }
    if (!found) { addToEmpty(target) || select(null); return }
    if (found.ref.kind === 'rail') { event.preventDefault(); return askRail(found.ref.part) }
    if (found.detail) return openDetail(found.ref.key, found.detail, false)
    if (found.meta) return openMeta(found.ref.key, found.meta, false)
    const cite = found.leaf && target.closest('cite.citation')
    if (cite) {
      const { region } = found.ref, nth = citesIn(region, found.leaf.index).indexOf(cite)
      if (nth >= 0) { event.preventDefault(); return select({ kind: 'citation', region, leaf: found.leaf.index, nth }) }
    }
    if (found.leaf && found.leaf.kind !== 'pictures') {
      const { region } = found.ref
      const { x, y } = { x: event.clientX, y: event.clientY }
      if (openText({ region, leaf: found.leaf }, { focus: false })) {
        // The press went to an element that may be gone by now.
        if (!event.target.isConnected || !session.host.contains(event.target)) focusAt(x, y)
        return
      }
    }
    if (isCode(found.ref) && target.closest('.code-block')) {
      const { clientX: x, clientY: y } = event
      if (openCode(found.ref, { focus: false })) {
        if (!event.target.isConnected || !session.host.contains(event.target)) { event.preventDefault(); focusAt(x, y) }
        return
      }
    }
    // An arrow that was asked for ends here.
    if (connecting) {
      event.preventDefault()
      const from = diagramAt(connecting), to = found.boxes && diagramAt(found.ref)
      connecting = null
      if (!to || to.region !== from.region || to.block !== from.block || to.item === from.item) return show()
      const diagram = connected(readDiagram(drawingText(from)), from.item, to.item)
      return writeDrawing(from, diagram, { arrow: diagram.arrows.length - 1 })
    }
    if (found.boxes) return pressBox(found.ref, event)
    select(found.ref)
    // A thing is dragged by itself; a text has the grip.
    const from = { x: event.clientX, y: event.clientY }
    const move = next => { if (Math.hypot(next.clientX - from.x, next.clientY - from.y) > 6) { stop(); startDrag(next) } }
    const stop = () => { window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', stop, true) }
    if (selected?.kind === 'block') { window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', stop, true) }
  }, true)
  // A box: a drag moves it, and a press on the one that is selected opens its text.
  function pressBox(ref, down) {
    down.preventDefault()
    const again = !session && selected?.kind === 'block' && selected.region === ref.region && selected.index === ref.index
    if (session?.ref.index === ref.index) return
    select(ref)
    startResize({ axis: 'xy', start() {
      const at = diagramAt(selected)
      return drawingDrags(elementOf({ kind: 'block', region: at.region, index: at.block.index }), drawingText(at), (diagram, more) => writeDrawing(at, diagram, more)).move(at.item, down)
    }, click: () => { if (again) openPart() } }, down)
  }
  document.addEventListener('mousedown', event => {
    if (ours(event) || session?.host.contains(event.target) || !section()?.contains(event.target)) return
    event.preventDefault()
    window.focus()
  }, true)
  // Links, polls and players on the slide are things to edit here.
  document.addEventListener('click', event => {
    if (ours(event) || !section()?.contains(event.target)) return
    const button = codeButton(event)
    if (button && !session) return
    event.preventDefault()
    event.stopPropagation()
    if (!button) return
    // What is being typed is drawn first, so that it is what runs. That can
    // put another button in the place of this one.
    const buttons = () => [...section().querySelectorAll('.code-block-actions button')]
    const nth = buttons().indexOf(button)
    closeText()
    buttons()[nth]?.click()
  }, true)
  document.addEventListener('pointermove', event => {
    if (ours(event) || event.buttons || session?.host.contains(event.target)) { hovered = null; return tools.hover(null) }
    const found = under(event.target, event.clientY)
    if (found?.ref.kind === 'picture' && !event.target.closest('[data-layout-picture]')) return tools.hover(null)
    hovered = found?.ref ?? null
    tools.hover(hovered && rectOf(hovered))
  })
  document.addEventListener('pointerleave', () => tools.hover(null))

  // Safari takes the focus away again when what was pressed is gone from the slide.
  function focusAt(x, y) {
    const open = session
    const focus = () => { open.host.focus({ preventScroll: true }); caretAt(x, y) }
    focus()
    setTimeout(() => { if (session === open && !asking && document.activeElement === document.body) focus() }, 0)
  }
  function caretAt(x, y) {
    const position = document.caretPositionFromPoint?.(x, y)
    const range = position ? null : document.caretRangeFromPoint?.(x, y)
    const [node, offset] = position ? [position.offsetNode, position.offset] : range ? [range.startContainer, range.startOffset] : []
    if (node && session.host.contains(node)) document.getSelection().collapse(node, offset)
    else if (session.code) selectCode(codeNow().length)
    else rich.select(session.host, cellsNow().length)
  }

  // A press on an area of the slide without anything in it starts a text there.
  function addToEmpty(target) {
    const area = target.closest('[data-region]')
    const region = area?.dataset.region
    if (area?.classList.contains('is-empty')) {
      if (area.dataset.area === 'picture') { select(null); choosePictures({ region }); return true }
      // The heading and the text of one slide, in areas of their own.
      if (area.dataset.area === 'title') { startTitle(); return true }
      if (area.dataset.area === 'text') { closeText(); apply('body', edits.insertBlock(contentOf('body'), null, EMPTY), { edit: true }); return true }
    }
    const empty = region && docs[slideIndex()]?.[region] && !docOf(region).blocks.length ? region
      : Object.values(docs[slideIndex()] ?? {}).every(({ doc }) => !doc.blocks.length) && docs[slideIndex()]?.body ? 'body' : null
    if (!empty) return false
    applyAll({ [empty]: EMPTY }, { region: empty, at: 0 }, { edit: true })
    return true
  }

  // ─── Keys ───────────────────────────────────────────────────────────────

  const key = name => event => { event.preventDefault(); event.stopPropagation(); post({ canvasKey: name }) }
  document.addEventListener('keydown', event => {
    if (ours(event) || event.isComposing) return
    if (codeButton(event) && (event.key === 'Enter' || event.key === ' ')) return event.stopPropagation()
    const mod = event.metaKey || event.ctrlKey
    // WebKit on Linux has no name for Shift+Tab.
    const name = event.code === 'Tab' ? 'tab' : event.key.toLowerCase()
    const take = action => { event.preventDefault(); event.stopPropagation(); action() }
    if (mod && (name === 'z' || name === 'y')) {
      // Undo is the deck's, also in a text: it takes the last change back.
      resume = session?.code ? { region: session.region, at: session.block.start, code: codeSelection()?.from ?? 0 } : session?.leaf ? { region: session.region, at: session.leaf.start, caret: rich.selection(session.host)?.from } : null
      closeText({ redraw: false })
      return key(name === 'y' || event.shiftKey ? 'redo' : 'undo')(event)
    }
    if (mod && name === '/') return key('markdown')(event)
    if (mod && name === 'f' && !event.shiftKey && !event.altKey) return key('find')(event)
    if (session?.code) { codeKey(event, { mod, name, take }); return event.stopPropagation() }
    if (session && !session.meta) { if (textKey(event, { mod, name, take })) return } else if (session) {
      if (name === 'enter' || name === 'escape') take(() => { closeText(); tell() })
      event.stopPropagation()
      return
    }
    if (session) return event.stopPropagation()
    if (mod && name === 'enter') return key('add')(event)
    if (selected) {
      if (name === 'escape') return take(() => { if (connecting) { connecting = null; show() } else select(selected.kind === 'arrow' ? { kind: 'block', region: selected.region, index: selected.index } : containerOf(selected)) })
      const nudge = blockOf(selected)?.kind === 'item' && blockOf(selected).diagram === 'boxes' && !mod && { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[name]
      if (nudge) return take(() => nudgeBox(nudge, event.shiftKey ? 5 : 1))
      if (name === 'delete' || name === 'backspace') return take(act.remove)
      if (mod && name === 'd') return take(act.copy)
      if (event.altKey && name === 'arrowup') return take(act.up)
      if (event.altKey && name === 'arrowdown') return take(act.down)
      if (!mod && (name === 'arrowup' || name === 'arrowdown')) return take(() => neighbour(name === 'arrowup' ? -1 : 1))
      if (name === 'enter') {
        const leaf = leavesIn(selected)[0]
        return take(() => { if (selected.kind === 'meta') openMeta(selected.key, elementOf(selected), true); else if (selected.kind === 'detail') openDetail(selected.key, elementOf(selected), true); else if (isCode(selected)) openCode(selected); else if (leaf) openText({ region: selected.region, leaf }) })
      }
    }
    if (mod && name === 'backspace') return key('remove')(event)
  }, true)

  function nudgeBox(by, step) {
    const at = diagramAt(selected), diagram = named(readDiagram(drawingText(at)))
    writeDrawing(at, { ...diagram, items: diagram.items.map((item, i) => i === at.item ? { ...item, at: item.at.map((value, axis) => Math.min(100 - item.size[axis], Math.max(0, value + by[axis] * step))) } : item) }, { item: at.item })
  }
  function neighbour(delta) {
    if (selected.kind !== 'block') return
    const all = docOf(selected.region).blocks.filter(block => block.group === blockOf(selected).group)
    const next = all[all.indexOf(blockOf(selected)) + delta]
    if (next) select({ kind: 'block', region: selected.region, index: next.index })
  }

  function textKey(event, { mod, name, take }) {
    const { region, leaf, block } = session
    const at = rich.selection(session.host)
    const go = delta => {
      const { leaves } = docOf(region)
      const next = leaves.slice(delta > 0 ? leaf.index + 1 : 0, delta > 0 ? undefined : leaf.index)
      const goal = (delta > 0 ? next : next.reverse()).find(other => other.kind !== 'pictures' && textAt(region, other.index))
      if (!goal) return false
      take(() => openText({ region, leaf: goal }, { caret: delta > 0 ? 0 : null }))
      return true
    }
    if (name === 'escape') { take(() => { closeText(); tell() }); return true }
    if (mod && name === 'b') { take(() => act.mark('strong', '**')); return true }
    if (mod && name === 'i') { take(() => act.mark('em', '*')); return true }
    if (mod && name === 'e') { take(() => act.mark('code')); return true }
    if (mod && name === 'k') { take(act.link); return true }
    if (event.altKey && (name === 'arrowup' || name === 'arrowdown')) { take(name === 'arrowup' ? act.up : act.down); return true }
    if (name === 'tab') {
      take(() => {
        if (leaf.kind === 'cell') { if (!go(event.shiftKey ? -1 : 1)) act.table('add-row') } else if (block.kind === 'item' && block.diagram !== 'boxes') (event.shiftKey ? act.outdent : act.indent)()
      })
      return true
    }
    if (name === 'enter') {
      take(() => {
        const cells = cellsNow()
        const splits = ['heading', 'paragraph', 'item'].includes(block.kind) && !event.shiftKey && block.diagram !== 'boxes'
        if (!splits) {
          if (leaf.kind === 'cell' && !event.shiftKey) return go(1) || closeText()
          const breakCell = { atom: true, raw: '<br>', marks: [] }
          return redrawText([...cells.slice(0, at.from), breakCell, ...cells.slice(at.to)], { from: at.from + 1, to: at.from + 1 })
        }
        const result = edits.splitBlock(session.content, docOf(region), leaf, writeInline(cells.slice(0, at.from), leaf.kind), writeInline(cells.slice(at.to), leaf.kind))
        apply(region, result, { edit: true })
      })
      return true
    }
    if (name === 'backspace' && at?.from === 0 && at.to === 0) {
      take(() => {
        const cells = cellsNow(), doc = docOf(region)
        const before = doc.leaves[leaf.index - 1]
        const size = before && before.text !== EMPTY ? readInline(before.text).length : 0
        const result = edits.joinBlock(session.content, doc, leaf, writeInline(cells, leaf.kind), size)
        if (result) apply(region, result, { edit: true })
        else if (!cells.length) act.remove()
      })
      return true
    }
    // At the edges of a text the arrows go on into the next one.
    if (at && at.from === at.to && !event.shiftKey && !mod) {
      if (name === 'arrowleft' && at.from === 0 && go(-1)) return true
      if (name === 'arrowright' && at.from === cellsNow().length && go(1)) return true
      if (name === 'arrowup' || name === 'arrowdown') {
        const range = document.getSelection().getRangeAt(0).cloneRange()
        const caret = range.getClientRects()[0] ?? range.getBoundingClientRect()
        const box = session.host.getBoundingClientRect()
        const line = caret.height || 20
        const edge = !caret.height || (name === 'arrowup' ? caret.top - box.top < line * 0.8 : box.bottom - caret.bottom < line * 0.8)
        if (edge && go(name === 'arrowup' ? -1 : 1)) return true
      }
    }
    return false
  }

  document.addEventListener('beforeinput', event => {
    if (!session?.host.contains(event.target)) return
    // The browser's own formatting and line breaks go through ours.
    if (/^(?:format|insertParagraph|insertLineBreak|history)/.test(event.inputType)) event.preventDefault()
    if (session.code && /^insert(?:Paragraph|LineBreak)/.test(event.inputType)) newLine()
  }, true)
  document.addEventListener('input', event => { if (session?.host.contains(event.target)) typing(event) }, true)
  document.addEventListener('compositionend', event => { if (session?.code && session.host.contains(event.target)) codeTyped() }, true)
  document.addEventListener('selectionchange', () => {
    if (!session) return
    if (session.leaf) session.caret = rich.selection(session.host)?.to ?? session.caret
    if (!asking) show()
  })
  document.addEventListener('focusout', () => {
    // Into another window or the editor around the frame: what is typed is
    // sent already, the text only stops being edited.
    const left = session
    setTimeout(() => { if (left && session === left && !asking && !document.hasFocus()) { closeText(); tell() } }, 0)
  })

  // ─── Clipboard ──────────────────────────────────────────────────────────

  const copyBlock = event => {
    if (session || !blockOf(selected)) return
    const block = blockOf(selected)
    event.preventDefault()
    event.clipboardData.setData('text/plain', contentOf(selected.region).slice(block.start, block.end))
    event.clipboardData.setData('text/x-mdeck', '1')
    if (event.type === 'cut') act.remove()
  }
  document.addEventListener('copy', copyBlock)
  document.addEventListener('cut', copyBlock)
  document.addEventListener('paste', event => {
    if (ours(event)) return
    const files = [...event.clipboardData.files].filter(file => file.type.startsWith('image/'))
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?|\v/g, '\n')
    event.preventDefault()
    if (files.length && !text) {
      const place = selected?.kind === 'picture' ? { prop: 'image' } : { region: selected?.region ?? lastRegion(), caret: blockOf(selected)?.end ?? Infinity }
      closeText()
      return post({ canvasPicture: { files, place } })
    }
    if (session?.code) return text && putCode(text)
    if (!text.trim()) return
    if (!session) return insert(bulletsToLists(text.trim()))
    const cells = cellsNow(), at = rich.selection(session.host) ?? { from: cells.length, to: cells.length }
    const lines = text.split('\n').map(line => line.trim()).filter(Boolean)
    const plain = line => line.split('').map(char => ({ char, marks: cells[at.from - 1]?.marks ?? [] }))
    if (session.meta || lines.length < 2 || session.block.diagram === 'boxes' || !['heading', 'paragraph', 'item'].includes(session.block.kind)) {
      const added = plain(lines.join(' ').length === text.trim().length ? text.replace(/\n/g, ' ') : lines.join(' '))
      if (session.meta) { document.execCommand('insertText', false, lines.join(' ')); return }
      return redrawText([...cells.slice(0, at.from), ...added, ...cells.slice(at.to)], { from: at.from + added.length, to: at.from + added.length })
    }
    pasteLines(bulletsToLists(text), lines, cells, at)
  }, true)

  // Several lines: into a list as items, elsewhere as paragraphs or the list they are.
  function pasteLines(text, lines, cells, at) {
    const { region, leaf, block, content } = session
    const before = writeInline(cells.slice(0, at.from), leaf.kind), after = writeInline(cells.slice(at.to), leaf.kind)
    const plain = line => writeInline(line.replace(/^(?:[-*•◦▪‣●○∙–]|\d+[.)])\s+/, '').split('').map(char => ({ char, marks: [] })))
    if (block.kind === 'item') {
      const [first, ...rest] = lines.map(plain)
      const lead = `${' '.repeat(block.indent)}${block.marker}`
      const all = [before + first, ...rest.map(line => lead + line)].join('\n')
      const next = content.slice(0, leaf.start) + all
      return apply(region, { content: next + after + content.slice(leaf.end), at: next.length - (rest.at(-1) ?? '').length }, { edit: true })
    }
    const list = /^\s*(?:[-*+]|\d+[.)]) /m.test(text)
    const added = list ? text.trim().replace(/^\t+(?=[-*\d])/gm, tabs => '  '.repeat(tabs.length)) : lines.map(plain).join('\n\n')
    const kept = edits.replaceText(content, leaf, before || EMPTY).content
    const doc = read(kept)
    const result = edits.insertBlock(kept, doc.blocks[block.index], after ? `${added}\n\n${after}` : added)
    const clean = before ? result.content : edits.withoutEmpty(result.content, read)
    apply(region, { content: clean, at: Math.max(0, result.at - (result.content.length - clean.length)) })
  }

  // ─── Commands from the editor ───────────────────────────────────────────

  const lastRegion = () => Object.keys(docs[slideIndex()] ?? { body: 0 }).at(-1) ?? 'body'

  // Markdown after the selected block, or at the end of the slide. `edit`
  // goes on typing in it.
  function insert(text, { edit = false } = {}) {
    if (!docs[slideIndex()]) return
    const region = selected?.region ?? lastRegion()
    let block = blockOf(selected)
    while (block?.kind === 'item' || block?.within) block = docOf(region).blocks[containerOf({ kind: 'block', region, index: block.index })?.index]
    closeText()
    block = block && docOf(region).blocks.find(other => other.start === block.start && other.kind === block.kind)
    const content = contentOf(region)
    const kind = read(text).blocks[0]?.kind ?? null
    apply(region, edits.insertBlock(content, block, text), { edit, kind })
    if (kind === 'code' && isCode(selected)) openCode(selected, { from: 0, to: Infinity })
  }
  function insertHeading() {
    const slide = docs[slideIndex()]
    if (!slide) return
    const titled = Object.values(slide).some(({ doc }) => doc.blocks.some(block => block.kind === 'heading' && block.depth === 1))
    if (titled) return insert(`## ${EMPTY}`, { edit: true })
    startTitle()
  }
  function startTitle() {
    closeText()
    const region = docs[slideIndex()].body ? 'body' : lastRegion()
    apply(region, edits.insertFirst(contentOf(region), `# ${EMPTY}`), { edit: true })
  }

  // Opens the text the caret was in, or the slide's last one, or a new one.
  function backToText() {
    if (session?.leaf) return true
    const here = last?.slide === slideIndex() ? docOf(last.region).leaves.find(leaf => leaf.start === last.at) : null
    const texts = region => docOf(region).leaves.filter(leaf => leaf.block != null && leaf.kind !== 'pictures' && ['paragraph', 'item'].includes(docOf(region).blocks[leaf.block].kind))
    const region = here ? last.region : [selected?.region, ...Object.keys(docs[slideIndex()] ?? {}).reverse()].find(name => name && texts(name).length)
    const leaf = here ?? (region && ((blockOf(selected) && leavesIn(selected).findLast(leaf => texts(region).includes(leaf))) || texts(region).at(-1)))
    if (leaf && openText({ region, leaf }, { caret: here ? last.caret : null })) return true
    insert(EMPTY, { edit: true })
    return !!session?.leaf
  }

  // `inline` goes into the text at the caret; `ask` asks for something to put
  // there: a formula or a footnote.
  function command({ insert: what, markdown, edit, inline, ask: thing, pick, moved }) {
    // `moved`: the editor puts it elsewhere, also when it is being written in.
    if (pick) { if (moved) closeText(); awaited = pick; return }
    window.focus()
    if (inline || thing) {
      if (!backToText()) return
      if (thing) return act.thing(thing)
      const cells = cellsNow(), to = rich.selection(session.host)?.to ?? cells.length
      // Apart from the words around it.
      const space = cells[to - 1] && (cells[to - 1].atom || !/[\s([]/.test(cells[to - 1].char)) ? [{ char: ' ', marks: [] }] : []
      const after = cells[to] && (cells[to].atom || /[\p{L}\p{N}(]/u.test(cells[to].char)) ? [{ char: ' ', marks: [] }] : []
      const added = [...space, { atom: true, raw: inline, marks: [] }, ...after]
      redrawText([...cells.slice(0, to), ...added, ...cells.slice(to)], { from: to + added.length, to: to + added.length })
      return
    }
    if (what === 'heading') insertHeading()
    else if (what === 'text') insert(EMPTY, { edit: true })
    else if (what === 'list') insert(`- ${EMPTY}`, { edit: true })
    else if (what === 'numbers') insert(`1. ${EMPTY}`, { edit: true })
    else if (markdown) insert(markdown, { edit: !!edit })
  }

  post({ canvasParts: Object.keys(deckComponents) })

  // ─── The frame's part ───────────────────────────────────────────────────

  window.addEventListener('resize', () => requestAnimationFrame(show))
  // The output of code makes its block higher, and the slide is fitted again.
  document.addEventListener('mdeck:refit', () => requestAnimationFrame(() => show()))
  // Pictures and fonts that arrive late move things.
  document.addEventListener('load', () => show(), true)
  document.fonts?.addEventListener('loadingdone', () => show())
  function pickAwaited() {
    if (awaited) for (const region of Object.keys(docs[slideIndex()] ?? {})) {
      const block = docOf(region).blocks.find(block => contentOf(region).trim().slice(block.start, block.end).includes(awaited))
      if (block) { selected = { kind: 'block', at: { region, at: block.start, kind: block.kind } }; found = awaited; awaited = null; setTimeout(() => { found = null }, 500); break }
    }
  }
  document.addEventListener('slidechange', () => {
    if (session) closeText()
    // The other slide's text is the editor's until it is changed here.
    known = {}
    selected = null
    tools.hover(null)
    // It may have been drawn while an older slide still showed, or the stage
    // may only now have come to the slide it is on.
    awaited ??= found
    pickAwaited()
    settle()
  })

  return {
    /** In place of drawing the deck: what the editor sent. */
    mount(next) {
      const incoming = { ...next, rev: next.rev ?? 0 }
      if (session) { waiting = incoming; return }
      if (context && incoming.rev < rev) return
      rev = Math.max(rev, incoming.rev)
      // The block stays selected where it was, also when it has another size now.
      if (selected?.kind === 'block' && selected.at == null) { const block = blockOf(selected); if (block) selected = { kind: 'block', at: { region: selected.region, at: block.start, kind: block.kind } } }
      context = incoming
      own = null
      known = {}
      draw(incoming)
      // What the editor has just put on the slide is selected once it is there.
      pickAwaited()
      if (resume) {
        const { region, at, caret, code } = resume
        resume = null
        const block = code != null && docOf(region).blocks.find(other => other.kind === 'code' && other.start === at)
        if (block) return void openCode({ kind: 'block', region, index: block.index }, { from: code })
        const leaf = docOf(region).leaves.find(leaf => leaf.start === at)
        if (leaf) openText({ region, leaf }, { caret: Math.min(caret ?? Infinity, readInline(leaf.text).length) })
      }
    },
    command,
  }
}
