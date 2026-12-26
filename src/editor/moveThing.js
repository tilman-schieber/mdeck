// Something put on a slide that has no room for it: what it is, and the deck
// with it on a slide of its own, or beside the slide's text.
import { insertSlide, setRegion, setSlideMeta } from '../core/editDeck.js'
import { parseSlides } from '../core/parseSlides.js'
import { scanTags } from '../core/tags.js'
import { readBlocks } from './canvas/source.js'
import { nameOf } from './objects.js'

const VOID = new Set(['br', 'img', 'hr', 'input', 'source', 'wbr', 'col'])
const STAYS = new Set(['heading', 'footnote', 'hr'])
// Their heading is the talk's or a chapter's, not that of what comes next.
const OPENERS = new Set(['title', 'chapter'])
const WORDS = { paragraph: 'text', list: 'list', table: 'table', code: 'code', quote: 'quote', callout: 'box', columns: 'columns', diagram: 'diagram', blockKatex: 'formula', steps: 'list' }

const unix = text => String(text ?? '').replace(/\r\n?/g, '\n').trim()
const regionsOf = slide => Object.entries(slide?.regions ?? {}).map(([name, { content }]) => [name, unix(content)])
// Every tag that starts a line is one block, with all that is in it.
function topBlocks(text) {
  const opaque = new Set(scanTags(text).filter(tag => !VOID.has(tag.name) && !text.slice(text.lastIndexOf('\n', tag.index - 1) + 1, tag.index).trim()).map(tag => tag.name))
  return readBlocks(text, { opaque }).blocks.filter(block => block.group === '' || block.kind === 'footnote')
}
const joined = (...parts) => parts.map(part => part.trim()).filter(Boolean).join('\n\n')

/**
 * What a change has put on a slide, as { region, head, tail }: the text before
 * and after it, so that it is still found once its settings have changed. Null
 * when nothing new stands there.
 */
export function addedTo(before, after) {
  if (!before || !after) return null
  const old = new Map(regionsOf(before)), now = regionsOf(after)
  // Text that has gone to another place on the slide is not new.
  if (now.filter(([name, text]) => (old.get(name) ?? '') !== text).length + [...old].filter(([name]) => !after.regions[name]).length > 1) return null
  for (const [region, text] of now) {
    const was = old.get(region) ?? ''
    if (was === text) continue
    const [a, b] = [was, text].map(source => topBlocks(source).map(({ start, end }) => ({ start, end, text: source.slice(start, end) })))
    let first = 0, last = 0
    while (first < a.length && first < b.length && a[first].text === b[first].text) first++
    while (last < a.length - first && last < b.length - first && a[a.length - 1 - last].text === b[b.length - 1 - last].text) last++
    if (first + last < a.length || b.length <= a.length) continue
    return { region, head: text.slice(0, b[first].start).trimEnd(), tail: text.slice(b[b.length - 1 - last].end).trimStart() }
  }
  return null
}

function described(region, text, blocks) {
  if (!blocks.length || blocks.some(block => STAYS.has(block.kind))) return null
  const { start } = blocks[0], { end } = blocks.at(-1), [{ kind, name }] = blocks, own = text.slice(start, end)
  // A tag that is closed further down cannot be taken out here.
  const open = scanTags(own).reduce((sum, tag) => sum + (tag.selfClosing || VOID.has(tag.name) ? 0 : tag.closing ? -1 : 1), 0)
  if (open) return null
  const called = name === 'pinpoint' ? 'question' : kind === 'component' ? nameOf(name, own).replace(/^\p{Lu}(?!\p{Lu})/u, letter => letter.toLowerCase()) : WORDS[kind]
  return { region, start, end, text: own, word: blocks.every(block => isPicture(text.slice(block.start, block.end))) ? blocks.length > 1 ? 'pictures' : 'picture' : blocks.length > 1 ? null : called ?? null }
}
const isPicture = text => /^(?:\s*!\[[^\]]*\]\([^)\n]*\)(?:\{[^}\n]*\})?)+\s*$/.test(text)

/** What addedTo() found, where it is now: { region, start, end, text, word }, `word` what to call it. */
export function findAdded(slide, added) {
  const text = added && unix(slide?.regions[added.region]?.content)
  if (!text || added.head.length + added.tail.length >= text.length || !text.startsWith(added.head) || !text.endsWith(added.tail)) return null
  const until = text.length - added.tail.length
  return described(added.region, text, topBlocks(text).filter(({ start, end }) => start >= added.head.length && end <= until))
}
/** The same for a thing selected on the slide; one inside another goes with that. */
export function findPicked(slide, picked) {
  const text = picked?.region && unix(slide?.regions[picked.region]?.content)
  if (!text || text.slice(picked.start, picked.end) !== picked.text) return null
  return described(picked.region, text, topBlocks(text).filter(({ start, end }) => start <= picked.start && end >= picked.end))
}

const cited = text => new Set([...text.matchAll(/\[\^([^\]\n]+)\](?!:)/g)].map(match => match[1]))
const noteId = note => /^\[\^([^\]\n]+)\]:/.exec(note)?.[1]
function headingOf(slide) {
  const text = unix(slide.regions.body?.content), [first] = topBlocks(text)
  return first?.kind === 'heading' ? text.slice(first.start, first.end) : ''
}
// The slide's region without the thing: { rest, notes }, `notes` the words of
// its footnotes, which leave with it unless others need them too.
function without(slide, { region, start, end, text: own }) {
  const text = unix(slide.regions[region].content), ids = cited(own)
  let rest = joined(text.slice(0, start), text.slice(end))
  if (!ids.size) return { rest, notes: [] }
  const all = topBlocks(rest).filter(block => block.kind === 'footnote'), notes = []
  const words = all.reduceRight((left, block) => left.slice(0, block.start) + left.slice(block.end), rest), needed = cited(words)
  for (const block of all.reverse()) {
    const each = rest.slice(block.start, block.end).split(/\n(?=\[\^[^\]\n]+\]:)/)
    notes.unshift(...each.filter(note => ids.has(noteId(note))))
    rest = joined(rest.slice(0, block.start), each.filter(note => !ids.has(noteId(note)) || needed.has(noteId(note))).join('\n'), rest.slice(block.end))
  }
  return { rest, notes }
}

/** The deck with the thing on a new slide below, under the same heading, or null when nothing would be left behind. */
export function moveToNewSlide(deck, index, thing) {
  const slide = deck.slides[index]
  if (!slide || slide.include || !thing) return null
  const heading = headingOf(slide), { rest, notes } = without(slide, thing)
  if (!regionsOf(slide).some(([name, text]) => { const left = name === thing.region ? rest : text; return left && left !== heading })) return null
  const next = parseSlides(setRegion(deck, slide.id, thing.region, rest))
  const meta = slide.meta.hidden === true ? ':::meta\nhidden: true\n:::\n' : ''
  return insertSlide(next, index + 1, `${meta}${joined(OPENERS.has(slide.meta.layout) ? '' : heading, thing.text, notes.join('\n'))}\n`)
}

/** The deck with the slide's text on the left and the thing on the right, or null for a slide with another layout. */
export function placeBeside(deck, index, thing) {
  const slide = deck.slides[index]
  if (!slide || slide.include || !thing || (slide.meta.layout ?? 'generic') !== 'generic' || Object.keys(slide.regions).some(name => name !== 'body') || cited(thing.text).size) return null
  const heading = headingOf(slide), left = without(slide, thing).rest.slice(heading.length).trim()
  if (!left) return null
  let next = parseSlides(setRegion(deck, slide.id, 'body', heading))
  const change = work => { next = parseSlides(work(next.slides[index].id)) }
  change(id => setSlideMeta(next, id, { layout: 'split' }))
  change(id => setRegion(next, id, 'left', left))
  change(id => setRegion(next, id, 'right', thing.text))
  return { source: next.source, index }
}
