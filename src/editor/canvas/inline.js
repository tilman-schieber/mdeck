// A line of Markdown as cells, one for each character or thing on the slide,
// and back. What someone types on the slide is changed in cells; a cell read
// from the deck remembers how it was written, so that the rest of a text stays
// as it was when one word of it changes.
//
// A cell: { char, raw?, atom?, marks }. `raw` is what stands for it in the
// Markdown when that is not the character itself (`\*`, `&amp;`). An atom is a
// formula, a picture, a citation or a line break: one thing, kept as written.
// A mark: { type, key }, `key` telling how it was written.
import { marked } from 'marked'
import { scanTags } from '../../core/tags.js'
import { INLINE_MATH } from '../../core/katexOptions.js'
import { scanCitations } from '../../core/citations.js'

const WRAPS = new Set(['strong', 'em', 'del'])
const VOID = new Set(['br', 'img', 'wbr', 'hr', 'input'])
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '–', mdash: '—', hellip: '…', shy: '\u00ad', rarr: '→', larr: '←', times: '×', thinsp: '\u2009' }
const decode = entity => {
  const [, dec, hex, name] = /^&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));$/i.exec(entity) ?? []
  try { return dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name] } catch { return undefined }
}
// Pieces of a text that are one thing: a citation, a footnote, an entity.
const PIECES = /(\[[^\][\n]*@[\w][^\][\n]*\]|\[\^[^\]\s]+\])|(&(?:#\d+|#x[0-9a-f]+|[a-z]+);)/gi

const same = (a, b) => a.type === b.type && a.key === b.key
const has = (cell, type) => cell.marks.some(mark => mark.type === type)

// The works `@smith2020` may name in a sentence; other words with an @ are text.
let works = new Set()
export const knowWorks = ids => { works = new Set(ids) }

/** How a citation of one or two works is written; null for one with more to it. */
export function readCitation(raw) {
  const [cited] = scanCitations(raw)
  if (cited?.raw !== raw || cited.items.length > 2 || cited.items.some((item, i) => item.prefix || item.suffix || (i && (item.locator || item.suppressAuthor)))) return null
  const [first, also] = cited.items
  if (also && first.suppressAuthor) return null
  return { id: first.id, page: raw.match(cited.narrative ? /\[(.*)\]$/ : /,\s*([^;\]]*)/)?.[1].trim() ?? '', also: also?.id ?? '', style: cited.narrative ? 'sentence' : first.suppressAuthor ? 'year' : 'brackets' }
}
export function writeCitation({ id, page, also, style }) {
  const where = /^\d/.test(page) ? `p. ${page}` : page
  if (style === 'sentence') return `@${id}${where ? ` [${where}]` : ''}`
  return `[${style === 'year' ? '-' : ''}@${id}${where ? `, ${where}` : ''}${also && style !== 'year' ? `; @${also}` : ''}]`
}

export function readInline(markdown) {
  const cells = []
  let codes = 0
  const chars = (text, marks) => { for (const char of text.split('')) cells.push({ char, marks }) }
  const text = (raw, marks) => {
    let last = 0
    const inSentence = works.size && raw.includes('@') ? scanCitations(raw, { isKey: id => works.has(id) }).filter(cited => cited.narrative).map(cited => Object.assign([cited.raw, cited.raw], { index: cited.start })) : []
    for (const match of [...raw.matchAll(PIECES), ...inSentence].sort((a, b) => a.index - b.index)) {
      if (match.index < last) continue
      chars(raw.slice(last, match.index), marks)
      last = match.index + match[0].length
      const char = match[2] && decode(match[2])
      if (match[2] && !char) chars(match[0], marks)
      else if (char) cells.push({ char, raw: match[0], marks })
      else cells.push({ atom: true, raw: match[0], marks })
    }
    chars(raw.slice(last), marks)
  }
  const walk = (tokens, marks) => {
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      const inner = token.tokens?.map(child => child.raw).join('') ?? ''
      if (token.type === 'text') { if (token.tokens?.length) walk(token.tokens, marks); else text(token.raw, marks) }
      else if (token.type === 'escape') cells.push({ char: token.text, raw: token.raw, marks })
      else if (WRAPS.has(token.type)) walk(token.tokens, [...marks, { type: token.type, key: token.raw.slice(0, token.raw.indexOf(inner)) }])
      else if (token.type === 'codespan') chars(token.text, [...marks, { type: 'code', key: `${codes++}:${token.raw}`, raw: token.raw, text: token.text }])
      else if (token.type === 'link' && token.raw.startsWith('[')) walk(token.tokens, [...marks, { type: 'link', key: token.raw.slice(1 + inner.length), href: token.href }])
      else if (token.type === 'link' && token.raw === token.text) chars(token.raw, marks)
      else if (token.type === 'html') {
        const [tag] = scanTags(token.raw)
        const close = tag && !tag.closing && !tag.selfClosing && !VOID.has(tag.name) ? closing(tokens, i, tag.name) : -1
        if (close < 0) { cells.push({ atom: true, raw: token.raw, marks }); continue }
        walk(tokens.slice(i + 1, close), [...marks, { type: 'tag', key: token.raw, name: tag.name, close: tokens[close].raw }])
        i = close
      } else cells.push({ atom: true, raw: token.raw, marks })
    }
  }
  walk(marked.Lexer.lexInline(markdown, marked.defaults), [])
  return cells
}

function closing(tokens, from, name) {
  let depth = 0
  for (let i = from + 1; i < tokens.length; i++) {
    const [tag] = tokens[i].type === 'html' ? scanTags(tokens[i].raw) : []
    if (tag?.name !== name || tag.selfClosing) continue
    if (!tag.closing) depth++
    else if (depth) depth--
    else return i
  }
  return -1
}

/** Goes over the cells and says where marks begin and end: { open, close, text, atom }. */
export function eachRun(cells, on) {
  const stack = []
  const extent = (mark, from) => { let to = from; while (to < cells.length && cells[to].marks.some(m => same(m, mark))) to++; return to }
  for (let i = 0; i < cells.length; i++) {
    const wanted = cells[i].marks
    // Everything above the first mark that ends here ends too, and opens again.
    const keep = stack.findIndex(mark => !wanted.some(m => same(m, mark)))
    if (keep >= 0) while (stack.length > keep) on.close(stack.pop())
    const missing = wanted.filter(mark => !stack.some(m => same(m, mark)))
    // The longest goes outside; code holds nothing else.
    missing.sort((a, b) => (a.type === 'code') - (b.type === 'code') || extent(b, i) - extent(a, i))
    for (const mark of missing) { stack.push(mark); on.open(mark) }
    if (cells[i].atom) on.atom(cells[i])
    else on.char(cells[i])
  }
  while (stack.length) on.close(stack.pop())
}

// Spaces at the ends of bold text go outside: "** a**" is not bold.
function tidy(cells) {
  const result = cells.map(cell => ({ ...cell, marks: [...cell.marks] }))
  const space = cell => !cell.atom && /\s/.test(cell.char)
  for (const type of WRAPS) {
    for (let i = 0; i < result.length;) {
      const mark = result[i].marks.find(m => m.type === type)
      if (!mark) { i++; continue }
      let end = i
      while (end < result.length && result[end].marks.some(m => same(m, mark))) end++
      const drop = cell => { cell.marks = cell.marks.filter(m => !same(m, mark)) }
      let from = i, to = end
      while (from < to && space(result[from])) drop(result[from++])
      while (to > from && space(result[to - 1])) drop(result[--to])
      i = end
    }
  }
  // Two spaces show as one; those after a line's end are its indentation.
  const code = cell => cell.marks.some(mark => mark.type === 'code')
  let indent = false
  return result.filter((cell, i) => {
    if (cell.atom || cell.char !== ' ') { indent = cell.char === '\n'; return true }
    return indent || cell.raw || code(cell) || result[i - 1]?.char !== ' '
  })
}

const LINK = /^\[[^\][\n]*\]\([^)\s]+\)/
// Markdown typed on purpose stays Markdown: **bold**, `code`, $maths$, [a](b).
const TYPED = [/^\*\*[^*\s](?:[^*\n]*[^*\s])?\*\*/, /^`[^`\n]+`/, INLINE_MATH, LINK]

function escapeText(text, { cell }) {
  const paired = new Set(['*', '_', '~'].filter(char => text.split(char).length > 2))
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const rest = text.slice(i), char = text[i]
    const typed = TYPED.map(pattern => pattern.exec(rest)?.[0]).find(Boolean)
    if (typed) { out += cell ? typed.replaceAll('|', '\\|') : typed; i += typed.length - 1; continue }
    const loose = /\s|^$/.test(text[i - 1] ?? '') && /\s|^$/.test(text[i + 1] ?? '')
    const inWord = /\w/.test(text[i - 1] ?? '') && /\w/.test(text[i + 1] ?? '')
    const special = (char === '*' || char === '~') ? paired.has(char) && !loose
      : char === '_' ? paired.has(char) && !loose && !inWord
        : char === '\\' ? /^[!-/:-@[-`{-~]/.test(text[i + 1] ?? '')
          : char === '`' ? rest.slice(1).includes('`')
            : char === '<' ? /^<[a-z/!?]/i.test(rest)
              : char === '&' ? /^&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i.test(rest)
                : char === '|' ? cell : false
    out += special ? `\\${char}` : char
  }
  return out
}

const tagName = { strong: 'strong', em: 'em', del: 'del' }

function write(cells, options, { html = false } = {}) {
  let out = '', plain = '', code = null
  const flush = () => { out += escapeText(plain, options); plain = '' }
  const delimiter = mark => mark.type === 'em' && mark.key === '_' ? '_' : mark.key || { strong: '**', em: '*', del: '~~' }[mark.type]
  eachRun(cells, {
    open(mark) {
      flush()
      if (mark.type === 'code') code = { mark, text: '' }
      else if (mark.type === 'link') out += '['
      else if (mark.type === 'tag') out += mark.key
      else out += html ? `<${tagName[mark.type]}>` : delimiter(mark)
    },
    close(mark) {
      flush()
      if (mark.type === 'code') {
        const fence = code.text.includes('`') ? '``' : '`'
        out += code.text === mark.text ? mark.raw : `${fence}${fence.length > 1 ? ' ' : ''}${code.text}${fence.length > 1 ? ' ' : ''}${fence}`
        code = null
      } else if (mark.type === 'link') out += mark.key
      else if (mark.type === 'tag') out += mark.close
      else out += html ? `</${tagName[mark.type]}>` : delimiter(mark)
    },
    char(cell) {
      if (code) code.text += cell.char
      else if (cell.raw) { flush(); out += cell.raw } else plain += cell.char
    },
    atom(cell) { flush(); if (code) code.text += cell.raw; else out += cell.raw },
  })
  flush()
  return out
}

// What a reader sees: the characters and whether each is bold, and so on.
const seen = cells => cells.filter(cell => cell.atom || !/\s/.test(cell.char)).map(cell => `${cell.atom ? cell.raw : cell.char}${[...new Set(cell.marks.map(mark => mark.type))].sort()}`).join('\u0001')

// Text at the start of a block that Markdown would read as another block, or
// as the end of the slide.
const escapeStart = text => text.replace(/^(\s*):(?=::)/, '$1&#58;').replace(/^(\s*)(?=(?:#{1,6}|[-+*])(?:\s|$)|>|\+\+\+|-{3}|={3}|~{3}|_{3})/, '$1\\').replace(/^(\s*\d+)([.)])(?=\s|$)/, '$1\\$2')

/** The Markdown of cells; `kind` is what they stand in (see readBlocks). */
export function writeInline(cells, kind = 'text') {
  const tidied = tidy(cells)
  const options = { cell: kind === 'cell' }
  let out = write(tidied, options)
  // `a**"b"**c` is not bold in Markdown, but it is with the tags.
  if (tidied.some(cell => cell.marks.some(mark => WRAPS.has(mark.type))) && !TYPED.some(pattern => pattern.test(plainText(tidied))) && seen(readInline(out)) !== seen(tidied)) {
    const tagged = write(tidied, options, { html: true })
    const kinds = readInline(tagged).map(cell => ({ ...cell, marks: cell.marks.map(mark => mark.type === 'tag' && tagName[mark.name] ? { type: mark.name } : mark) }))
    if (seen(kinds) === seen(tidied)) out = tagged
  }
  out = out.trim()
  if (kind === 'heading') return out.replace(/\s*\n\s*/g, ' ').replace(/(^|\s)(#+)$/, '$1\\$2')
  return kind === 'cell' ? out.replace(/\s*\n\s*/g, ' ') : escapeStart(out)
}

export const plainText = cells => cells.map(cell => cell.atom ? '' : cell.char).join('')

/** Whether all of the cells from `from` to `to` carry a mark. */
export function isMarked(cells, from, to, type) {
  const range = cells.slice(from, to).filter(cell => cell.atom || cell.char.trim())
  return range.length > 0 && range.every(cell => has(cell, type) || cell.marks.some(mark => mark.type === 'tag' && mark.name === type))
}

export function toggleMark(cells, from, to, mark) {
  const off = isMarked(cells, from, to, mark.type)
  return cells.map((cell, i) => {
    if (i < from || i >= to) return cell
    const others = cell.marks.filter(m => m.type !== mark.type && !(m.type === 'tag' && m.name === mark.type))
    return { ...cell, marks: off ? others : [...others, mark] }
  })
}

/** Makes the cells a link to `href`, or takes the link away (`href` empty). */
export function setLink(cells, from, to, href) {
  const address = /[\s()]/.test(href) ? `<${href}>` : href
  const mark = { type: 'link', key: `](${address})`, href }
  return cells.map((cell, i) => i < from || i >= to ? cell : { ...cell, marks: [...cell.marks.filter(m => m.type !== 'link'), ...(href ? [mark] : [])] })
}
