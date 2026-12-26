// Shares a slide that is too full out among several: at its smaller headings,
// or lines in bold that stand for one, else between its paragraphs and list
// items. Every word stays; the heading is on each of them.
import { insertSlide, removeRegion, setRegion, setSlideMeta } from '../core/editDeck.js'
import { parseSlides } from '../core/parseSlides.js'
import { scanTags } from '../core/tags.js'
import { compactSize } from '../core/compact.js'
import { readBlocks } from './canvas/source.js'

const OPAQUE = new Set(['poll', 'data', 'svg', 'style', 'script', 'iframe', 'video', 'audio', 'table'])
const VOID = new Set(['br', 'img', 'hr', 'input', 'source', 'wbr', 'col'])
const LINE = 85 // letters that fit side by side, about
const HEADING = 3 // the lines a slide's heading takes, about

const isBold = text => /^(\*\*|__)(?:(?!\1).)+\1:?$/.test(text)
// About how many lines a piece of text takes, with the gap below it.
const linesOf = text => text.split('\n').filter(line => line.trim()).reduce((sum, line) =>
  sum + (/!\[[^\]]*\]\(/.test(line) ? 8 : /^\s*<(?!\/)/.test(line) ? 6 : Math.ceil(line.trim().length / LINE) + 0.6), 0)
// Whether every tag opened in it is closed there too.
function isWhole(text) {
  let open = 0
  for (const { name, closing, selfClosing } of scanTags(text)) if (!selfClosing && !VOID.has(name)) open += closing ? -1 : 1
  return open === 0
}

// The pieces of a slide's text that stay together: { text, lines, section },
// `section` for one that starts with a heading of its own.
function piecesOf(text) {
  const { blocks } = readBlocks(text, { opaque: OPAQUE })
  const top = blocks.filter(block => block.group === '' || block.kind === 'footnote')
  const heading = top[0]?.kind === 'heading' && !text.slice(0, top[0].start).trim() ? top[0] : null
  const notes = top.filter(block => block.kind === 'footnote').flatMap(({ start, end }) => text.slice(start, end).split(/\n(?=\[\^[^\]\n]+\]:)/))
  const cuts = []
  for (const block of top) {
    if (block === heading) continue
    const items = block.kind === 'list' ? blocks.filter(other => other.kind === 'item' && other.outer === '' && other.parent === null && other.start >= block.start && other.end <= block.end) : []
    const section = block.kind === 'heading' || (block.kind === 'paragraph' && isBold(text.slice(block.start, block.end).trim()))
    if (items.length) cuts.push(...items.map(({ start }) => ({ at: start })))
    else cuts.push({ at: block.start, section, drop: block.kind === 'footnote' ? block.end : null })
  }
  if (cuts.length) cuts[0].at = heading?.end ?? 0
  const pieces = []
  let glued = false
  cuts.forEach((cut, i) => {
    const raw = text.slice(cut.drop ?? cut.at, cuts[i + 1]?.at ?? text.length), last = pieces.at(-1)
    // A heading, or a line that ends in a colon, stays with what it is about.
    if (last && (glued || !isWhole(last.text)) && !(cut.section && isWhole(last.text))) last.text += raw
    else if (raw.trim()) pieces.push({ text: raw, section: !!cut.section })
    glued = !!cut.section || (!raw.trim() && glued) || /(?<!:):(?:\*\*|__)?\s*$/.test(raw)
  })
  for (const piece of pieces) piece.lines = linesOf(piece.text)
  return { heading: heading ? text.slice(heading.start, heading.end) : '', pieces, notes }
}

const sum = pieces => pieces.reduce((all, { lines }) => all + lines, 0)

// The pieces put together to slides: `room` lines on each.
function pages(pieces, room) {
  const total = sum(pieces)
  const sections = []
  for (const piece of pieces) if (piece.section || !sections.length) sections.push([piece]); else sections.at(-1).push(piece)
  if (sections.length > 1) {
    // A section that is too long for one slide is cut, too.
    const parts = sections.flatMap(section => sum(section) > room && section.length > 1 ? evenly(section, Math.ceil(sum(section) / room)) : [section])
    const result = []
    for (const part of parts) {
      const last = result.at(-1)
      if (last && sum(last) + sum(part) <= room) last.push(...part); else result.push([...part])
    }
    return result.length > 1 ? result : [sections[0], sections.slice(1).flat()]
  }
  return evenly(pieces, Math.max(2, Math.ceil(total / room)))
}
function evenly(pieces, count) {
  const each = sum(pieces) / count, result = [[]]
  for (const piece of pieces) {
    const last = result.at(-1)
    if (last.length && result.length < count && sum(last) + piece.lines / 2 > each) result.push([piece]); else last.push(piece)
  }
  return result
}

/**
 * The texts of the slides that slide `index` can become, or null when there is
 * no place to split it. `fill` says how full it is: 1.3 for text a third
 * taller than its place.
 */
export function splitTexts(deck, index, fill = 1.2) {
  const slide = deck.slides[index]
  if (!slide || slide.include) return null
  const layout = slide.meta.layout ?? 'generic', named = Object.values(slide.regions).filter(region => region.name !== 'body')
  const text = (slide.regions.body?.content ?? '').replace(/\r\n?/g, '\n')
  const { heading, pieces, notes } = piecesOf(text)
  let bodies
  if (layout === 'split') {
    // Each column on a slide of its own.
    if (pieces.length || !['left', 'right'].every(name => slide.regions[name]?.content.trim()) || named.length !== 2) return null
    bodies = ['left', 'right'].map(name => slide.regions[name].content.replace(/\r\n?/g, '\n').trim())
  } else {
    if (layout !== 'generic' || named.length || pieces.length < 2) return null
    // How full it would be at the normal size, where letters and lines are both larger.
    const full = fill / ((compactSize(slide.meta) ?? 100) / 100) ** 2
    const room = Math.max(3, (sum(pieces) + HEADING) / full - HEADING)
    bodies = pages(pieces, room).map(page => page.map(piece => piece.text).join('').trim())
  }
  return bodies.map(body => {
    const own = notes.filter(note => body.includes(/^\[\^[^\]]+\]/.exec(note)[0]))
    return [heading, body, own.join('\n')].filter(Boolean).join('\n\n')
  })
}

/** The deck with that slide split: { source, index }. Its notes and its settings stay with the first. */
export function splitSlide(deck, index, fill) {
  const texts = splitTexts(deck, index, fill)
  if (!texts) return null
  const { id, meta } = deck.slides[index]
  let next = deck
  for (const name of Object.keys(deck.slides[index].regions)) if (name !== 'body') next = parseSlides(removeRegion(next, next.slides[index].id, name))
  next = parseSlides(setSlideMeta(next, id, { compact: undefined, ...(meta.layout === 'split' ? { layout: undefined, props: undefined } : {}) }))
  next = parseSlides(setRegion(next, next.slides[index].id, 'body', texts[0]))
  texts.slice(1).forEach((text, i) => { next = parseSlides(insertSlide(next, index + 1 + i, `${meta.hidden === true ? ':::meta\nhidden: true\n:::\n' : ''}${text}\n`).source) })
  return { source: next.source, index }
}
