// Finds words in the whole talk and puts others in their place: on the
// slides, in their settings and in the notes. What only makes the slides work
// (names of files, addresses, tags, keys of citations) is never touched.
import { parseSlides } from '../core/parseSlides.js'
import { setDeckConfig, setRegion, setSlideMeta, setSlideNotes } from '../core/editDeck.js'
import { tagsIn } from '../core/tags.js'
import { setSlideProp } from './model.js'

// Settings of tags that people read, or that name what is in a table.
const WORDS = new Set(['question', 'title', 'caption', 'alt', 'label', 'low', 'high', 'placeholder', 'options', 'answer', 'unit', 'highlight', 'x', 'y', 'sort'])
const SLIDE_TEXTS = ['title', 'section', 'part', 'label', 'description', 'eyebrow', 'attribution']
const TALK_TEXTS = ['title', 'subtitle', 'author', 'organization', 'event', 'date']
const HIDDEN = [
  /<!--[\s\S]*?(?:-->|$)/g,
  /<(style|script)\b[\s\S]*?<\/\1>/gi,
  /^[ \t]*(?:```|~~~).*$/gm,
  /^[ \t]*:::+[ \t]*(?:(?:diagram|slot|region|area)[ \t]+)?[\w-]*/gm,
  /^[ \t]*[\w-]+[ \t]*(?:<?-+>|--)[ \t]*[\w-]+/gm,
  /\{(?:[#.][\w-]|[\w-]+=)[^}\n]*\}/g,
  /\]\((?:<[^>\n]*>|[^)\s]*)/g,
  /^[ \t]*\[[^\]\n]+\]:[ \t]*\S+/gm,
  /\[\^[^\]\n]+\]/g,
  /https?:\/\/[^\s)>\]"']+/g,
  /(?<![\p{L}\p{N}_])@[\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?~/-]*/gu,
]

// The places in Markdown that are not to be read: [from, to, isAttribute?].
function hiddenIn(text) {
  const hidden = HIDDEN.flatMap(pattern => [...text.matchAll(pattern)].map(match => [match.index, match.index + match[0].length]))
  const attributes = []
  for (const { start, end, spans, closing } of tagsIn(text)) {
    if (start == null) continue
    const open = closing ? [] : Object.entries(spans).filter(([name]) => WORDS.has(name)).map(([, [from, to]]) => [start + from, start + to]).sort((a, b) => a[0] - b[0])
    attributes.push(...open)
    let at = start
    for (const [from, to] of [...open, [end, end]]) { hidden.push([at, from]); at = to }
  }
  return { hidden, attributes }
}

function patternOf({ text, matchCase, wholeWords }) {
  const plain = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(wholeWords ? `(?<![\\p{L}\\p{N}_])${plain}(?![\\p{L}\\p{N}_])` : plain, matchCase ? 'gu' : 'giu')
}

// Where the words stand in a piece of text: [{ start, end,
// attribute }], the last where the value of a tag's setting around them is.
function matches(text, pattern, markdown) {
  const found = [...text.matchAll(pattern)].map(match => ({ start: match.index, end: match.index + match[0].length }))
  if (!markdown || !found.length) return found
  const { hidden, attributes } = hiddenIn(text)
  return found.filter(({ start, end }) => !hidden.some(([from, to]) => start < to && end > from))
    .map(match => ({ ...match, attribute: attributes.find(([from, to]) => match.start >= from && match.end <= to) }))
}

const isPath = value => /^(?:\.{0,2}\/|https?:|#)|\.[a-z0-9]{2,5}$/i.test(value)

// Every text of the talk: { slide, place, kind, text, markdown, set(deck, text) }.
function* textsOf(deck) {
  for (const key of TALK_TEXTS) {
    const text = deck.deckConfig.meta?.[key]
    if (typeof text === 'string') yield { slide: null, place: `meta:${key}`, kind: 'talk', text, set: (d, next) => setDeckConfig(d, { meta: { ...d.deckConfig.meta, [key]: next } }) }
  }
  for (const [slide, { regions, meta, authoredMeta, include }] of deck.slides.entries()) {
    // Those of another file are changed there.
    if (include) continue
    const id = d => d.slides[slide].id
    for (const key of SLIDE_TEXTS) if (typeof authoredMeta[key] === 'string') yield { slide, place: `setting:${key}`, kind: 'setting', text: authoredMeta[key], set: (d, next) => setSlideMeta(d, id(d), { [key]: next }) }
    for (const [key, text] of Object.entries(authoredMeta.props ?? {})) if (typeof text === 'string' && !isPath(text)) yield { slide, place: `prop:${key}`, kind: 'setting', text, set: (d, next) => setSlideProp(d, id(d), key, next) }
    for (const [name, { content }] of Object.entries(regions)) yield { slide, place: `text:${name}`, kind: 'text', markdown: true, text: content.replace(/\r\n?/g, '\n'), set: (d, next) => setRegion(d, id(d), name, next) }
    if (meta.notes) yield { slide, place: 'notes', kind: 'notes', markdown: true, text: String(meta.notes).replace(/\r\n?/g, '\n'), set: (d, next) => setSlideNotes(d, id(d), next) }
  }
}

/**
 * Where `query` ({ text, matchCase, wholeWords }) stands in the talk:
 * [{ slide, place, kind, start, before, match, after }], `slide` null for the
 * talk's own details and `kind` text, setting, notes or talk.
 */
export function findText(deck, query) {
  if (!query.text) return []
  const pattern = patternOf(query), found = []
  for (const { slide, place, kind, text, markdown } of textsOf(deck)) {
    for (const { start, end, attribute } of matches(text, pattern, markdown)) {
      const [from, to] = attribute ?? [text.lastIndexOf('\n', start - 1) + 1, `${text}\n`.indexOf('\n', end)]
      found.push({ slide, place, kind, start, before: text.slice(Math.max(from, start - 30), start), match: text.slice(start, end), after: text.slice(end, Math.min(to, end + 40)) })
    }
  }
  return found
}

const inAttribute = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// A capital at the start stays one, when the words were asked for without.
const likeCase = (match, { text, matchCase }, next) => !matchCase && match[0] !== match[0].toLowerCase() && text[0] === text[0].toLowerCase() ? next.replace(/^./u, first => first.toUpperCase()) : next

/** The talk's source with `next` in place of the words, everywhere or at one of the places that findText gave (`only`). */
export function replaceText(deck, query, next, only = null) {
  if (!query.text) return deck.source
  const pattern = patternOf(query)
  // Each place is looked up again, since a change moves what comes after it.
  const places = [...textsOf(deck)].filter(({ slide, place }) => !only || (only.slide === slide && only.place === place)).map(({ slide, place }) => ({ slide, place }))
  let now = deck
  for (const { slide, place } of places) {
    const one = [...textsOf(now)].find(other => other.slide === slide && other.place === place)
    const here = one ? matches(one.text, pattern, one.markdown).filter(({ start }) => !only || start === only.start) : []
    if (!here.length) continue
    let text = '', at = 0
    for (const { start, end, attribute } of here) { const words = likeCase(one.text.slice(start, end), query, next); text += one.text.slice(at, start) + (attribute ? inAttribute(words) : words); at = end }
    now = parseSlides(one.set(now, text + one.text.slice(at)))
  }
  return now.source
}
