// The things on a slide that are more than text, as forms see them: read from
// the Markdown they are written in and written back into it. What a form does
// not show stays as it was written.
import { scanTags, closingTagOf } from '../core/tags.js'
import { listChoices } from '../core/pollList.js'
import { parseCsv } from '../core/csv.js'
import { choicesOf } from '../components/inlineText.js'
import { listOf, rowNumbers } from '../core/dataset.js'
import { filledCells } from './insert.js'

const escapeAttribute = text => String(text).replace(/\s*\n\s*/g, ' ').replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/** The first tag of a text: { tag, attrs, body, bodyStart, bodyEnd }; `body` null when it holds nothing. */
export function readTag(text) {
  const tags = scanTags(text)
  const at = tags.findIndex(tag => !tag.closing)
  if (at < 0) return null
  const tag = tags[at], close = closingTagOf(tags, at)
  return { tag, attrs: tag.attrs, body: close ? text.slice(tag.end, close.index) : null, bodyStart: tag.end, bodyEnd: close?.index ?? null }
}

/** The text with one attribute set (`true`: without a value) or, for null, taken away. */
export function setAttribute(text, name, value) {
  const { tag } = readTag(text)
  const { raw } = tag
  const pattern = new RegExp(`\\s+${name.replace(/[^\w-]/g, '')}(?=[\\s=/>])(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>"']+))?`, 'i')
  const written = value == null || value === false ? '' : value === true ? ` ${name}` : ` ${name}="${escapeAttribute(value)}"`
  // Quoted values are hidden, so that a word in one is not taken for the name.
  const masked = raw.replace(/=\s*("[^"]*"|'[^']*')/g, (all, quoted) => all.slice(0, -quoted.length) + quoted[0] + '\u0000'.repeat(quoted.length - 2) + quoted[0])
  const found = Object.hasOwn(tag.attrs, name) && pattern.exec(masked)
  const next = found ? raw.slice(0, found.index) + written + raw.slice(found.index + found[0].length)
    : raw.replace(/\s*(\/?>)$/, (_, end) => written + (end === '/>' ? ' />' : '>'))
  return text.slice(0, tag.index) + next + text.slice(tag.end)
}

const NAMES = { poll: 'Poll', scale: 'Scale question', numeric: 'Number question', wordcloud: 'Word cloud', question: 'Open question', pinpoint: 'Tap on a picture', qrcode: 'QR code', videoplayer: 'Video', bibliography: 'References', svg: 'Drawing' }
/** What a tag is called, by its name and its text. */
export function nameOf(name, text) {
  if (name === 'data') return (readTag(text)?.attrs.show || 'table') === 'table' ? 'Table of numbers' : 'Chart'
  return NAMES[name] ?? asWords(name)
}
/** A name from the Markdown as people write: "start-value" is "Start value". */
export const asWords = name => name.replace(/[-_]+/g, ' ').replace(/^./, first => first.toUpperCase())

// ─── Polls ───────────────────────────────────────────────────────────────

/** A poll's answers, from its list or its attributes: [{ text, right }]. */
export function pollAnswers(text) {
  const { attrs, body } = readTag(text)
  const listed = body && listChoices(body)
  if (listed) return listed
  const right = choicesOf(attrs.answer ?? '')
  return choicesOf(attrs.options ?? '').map(choice => ({ text: choice, right: right.includes(choice) }))
}

/** The poll with these answers, one to a line. */
export function setPollAnswers(text, answers) {
  const filled = answers.map(({ text: answer, right }) => ({ text: answer.replace(/\s*\n\s*/g, ' ').trim(), right })).filter(answer => answer.text)
  const marked = filled.some(answer => answer.right)
  const list = filled.map(answer => `- ${marked ? `[${answer.right ? 'x' : ' '}] ` : ''}${answer.text}`).join('\n')
  const { tag } = readTag(setAttribute(setAttribute(text, 'options', null), 'answer', null))
  return `${tag.raw.replace(/\s*\/?>$/, '>')}\n\n${list}${list ? '\n\n' : ''}</${tag.name}>`
}

// ─── Data ────────────────────────────────────────────────────────────────

/** The cells of a <data> tag, the names of the columns first; null when they are in a file. */
export function dataCells(text) {
  const { attrs, body } = readTag(text)
  if (attrs.src && !body?.trim()) return null
  const { header, rows } = parseCsv(body ?? '')
  return header.length ? [header, ...rows] : [['', ''], ['', '']]
}

const quoted = cell => /[",;\t\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
export function setDataCells(text, cells) {
  const { tag } = readTag(setAttribute(text, 'src', null))
  const csv = filledCells(cells).map(row => row.map(cell => quoted(cell.replace(/\n/g, ' '))).join(', ')).join('\n')
  return `${tag.raw.replace(/\s*\/?>$/, '>')}\n${csv}\n</data>`
}

/** Names as an attribute with commas between them; null for none. */
export const namesText = names => names.map(name => name.includes(',') ? `"${name}"` : name).join(', ') || null

/**
 * The tag with another table in place of its data. Settings that name columns
 * or rows the new table does not have go; `options` are the names of the
 * view's own settings that hold a column.
 */
export const replaceData = (text, cells, options = []) => fitSettings(setDataCells(text, cells), cells, options)

/** The tag with its data in a file, whose table is `cells`, in place of what it had. */
export function linkData(text, src, cells, options = []) {
  const { tag } = readTag(setAttribute(text, 'src', src))
  return fitSettings(tag.raw.replace(/\s*\/?>$/, ' />'), cells, options)
}

export function fitSettings(text, cells, options) {
  const [header, ...rows] = filledCells(cells)
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const inTable = name => header.some(column => same(column, name))
  let next = text
  const { attrs } = readTag(next)
  const keep = (name, value) => { if (attrs[name] != null && value !== attrs[name]) next = setAttribute(next, name, value) }
  for (const name of ['x', ...options]) keep(name, inTable(String(attrs[name])) ? attrs[name] : null)
  keep('sort', inTable(String(attrs.sort).replace(/\s+(?:asc|desc)$/i, '')) ? attrs.sort : null)
  const some = (name, known) => {
    const names = listOf(attrs[name]), left = names.filter(known)
    keep(name, left.length === names.length ? attrs[name] : namesText(left))
  }
  some('y', inTable)
  some('highlight', name => rows.some(row => row.some(cell => same(cell, name))))
  keep('rows', rowNumbers(attrs.rows ?? '')?.every(n => n <= rows.length) ? attrs.rows : null)
  return next
}

// ─── Code ────────────────────────────────────────────────────────────────

// Code in a list item or a quotation has their marks in front of each of its
// lines (`prefix`), and code can be indented instead of fenced.
export function plainCode(text, { prefix = '', fenced = true } = {}) {
  const lines = text.split('\n')
  const lead = fenced ? /^ */.exec(lines[0])[0] : ''
  const without = (line, front) => {
    if (line.startsWith(front)) return line.slice(front.length)
    return front.trim() ? line.replace(front.trimEnd(), '') : line.replace(new RegExp(`^ {0,${front.length}}`), '')
  }
  const own = lines.map((line, i) => without(i ? without(line, prefix) : line, lead))
  return fenced ? own.join('\n') : writeCode({ language: '', flags: [], code: own.map(line => line.replace(/^(?: {4}| {0,3}\t| {1,3}$)/, '')).join('\n') })
}
export const placeCode = (text, prefix = '') => text.split('\n').map((line, i) => i ? (prefix + line).trimEnd() === prefix.trimEnd() ? prefix.trimEnd() : prefix + line : line).join('\n')

/** A fenced code block: { language, flags, code }. */
export function readCode(text) {
  const [first, ...lines] = text.trim().split('\n')
  const info = first.replace(/^(?:`{3,}|~{3,})/, '')
  if (/^\s*(?:`{3,}|~{3,})\s*$/.test(lines.at(-1) ?? '')) lines.pop()
  const [language = '', ...flags] = info.trim().split(/\s+/).filter(Boolean)
  return { language, flags, code: lines.join('\n') }
}
export function writeCode({ language, flags, code }) {
  let fence = '```'
  while (code.includes(fence)) fence += '`'
  return `${fence}${[language || (flags.length ? 'text' : ''), ...flags].filter(Boolean).join(' ')}\n${code}\n${fence}`
}

// ─── Formulas ────────────────────────────────────────────────────────────

export const readFormula = text => text.trim().replace(/^\$\$\s*/, '').replace(/\s*\$\$$/, '')
// An empty line would end the formula, and a backslash at its end, where a
// command is being typed, would take the end of the line with it.
export const writeFormula = tex => `$$\n${tex.replace(/\n\s*\n/g, '\n').trim().replace(/(?<!\\)(?:\\\\)*\\$/, '$& ')}\n$$`

// ─── Boxes and columns ───────────────────────────────────────────────────

/** A box (:::tip Title): { type, title }. */
export function readBox(text) {
  const [, type = 'note', title = ''] = /^:::\s*([\w-]+)([^\n]*)/.exec(text) ?? []
  return { type, title: title.trim() }
}
export const writeBox = (text, { type, title }) => text.replace(/^:::[^\n]*/, `:::${type}${title.trim() ? ` ${title.trim()}` : ''}`)

const COLUMN = /^\+\+\+[ \t]*$/
function columnLines(text) {
  let depth = 0
  const at = []
  text.split('\n').forEach((line, i) => {
    if (/^:::\s*[\w-]+/.test(line)) depth++
    else if (/^:::\s*$/.test(line)) depth--
    else if (depth === 1 && COLUMN.test(line)) at.push(i)
  })
  return at
}
export const columnCount = text => columnLines(text).length + 1
/** The columns' widths as numbers, [1, 1] when they are the same; for null, the same again. */
export function columnShares(text) {
  const count = columnCount(text)
  const shares = (/^:::\s*columns([^\n]*)/.exec(text)?.[1] ?? '').split(/[\s:,]+/).filter(Boolean).map(Number)
  return shares.length === count && shares.every(share => share > 0) ? shares : Array(count).fill(1)
}
export const setColumnShares = (text, shares) => text.replace(/^:::[^\n]*/, `:::columns${shares && new Set(shares).size > 1 ? ` ${shares.join(' ')}` : ''}`)
export const addColumn = text => setColumnShares(text, null).replace(/\n:::[ \t]*$/, '\n+++\nText\n:::')
/** Takes the last column away; what is in it goes into the one before, but not the word a new one starts with. */
export function removeColumn(text) {
  const last = columnLines(text).at(-1)
  if (last != null && /^\s*(?:Text)?\s*:::\s*$/.test(text.split('\n').slice(last + 1).join('\n'))) return setColumnShares(text, null).split('\n').toSpliced(last).concat(':::').join('\n')
  return last == null ? text : setColumnShares(text, null).split('\n').map((line, i) => i === last ? '' : line).join('\n')
}

// ─── Pictures ────────────────────────────────────────────────────────────

const PICTURE = /!\[((?:\\.|[^\]\\])*)\]\((?:<([^>]*)>|([^)\s]*))((?:\s+"[^"]*")?)\)(?:\{\s*width\s*=\s*"?(\d{1,3})%"?\s*\})?/g
/** The pictures of a paragraph: [{ alt, src, width }], `width` in percent or null. */
export const picturesIn = text => [...text.matchAll(PICTURE)].map(([, alt, angled, plain, , width]) => ({ alt: alt.replace(/\\([[\]\\])/g, '$1'), src: angled ?? plain, width: width ? Number(width) : null }))
/** The paragraph with one picture changed or, for null, taken away. */
export function setPicture(text, index, change) {
  let at = -1
  return text.replace(PICTURE, (all, alt, angled, plain, title, width) => {
    if (++at !== index) return all
    if (!change) return ''
    const src = change.src ?? angled ?? plain
    const size = change.width === undefined ? width : change.width
    return `![${change.alt == null ? alt : change.alt.replace(/[[\]\\]/g, '\\$&').replace(/\n/g, ' ')}](${/[\s()]/.test(src) ? `<${src}>` : src}${title})${size ? `{width=${size}%}` : ''}`
  }).trim()
}

// ─── New things ──────────────────────────────────────────────────────────

/** What a new one is written as; `room(name)` finds a free name for a question. */
export const NEW = {
  poll: room => `<poll room="${room('poll')}">\n\n- Yes\n- No\n- Not sure\n\n</poll>`,
  chart: () => '<data show="bar">\nYear, Number\n2024, 12\n2025, 18\n2026, 27\n</data>',
  linechart: () => '<data show="line">\nYear, Number\n2023, 9\n2024, 12\n2025, 18\n2026, 27\n</data>',
  figures: () => '<data show="stat">\nName, Number\nFirst, 84\nSecond, 27\n</data>',
  numbers: () => '<data show="table">\nName, Number\nFirst, 12\nSecond, 18\n</data>',
  scale: room => `<scale room="${room('scale')}" question="How is the pace?" min="1" max="5" low="Too slow" high="Too fast" />`,
  numeric: room => `<numeric room="${room('number')}" question="How many?" />`,
  wordcloud: room => `<wordcloud room="${room('words')}" question="One word about today?" placeholder="One word" />`,
  question: room => `<question room="${room('questions')}" question="What would you like to ask?" placeholder="Your question" />`,
  pinpoint: room => `<pinpoint room="${room('picture')}" question="Where is it?" />`,
  textTable: () => '| Column | Column |\n|---|---|\n| Text | Text |\n| Text | Text |',
  process: () => ':::diagram process\n- First\n- Second\n- Third\n:::',
  timeline: () => ':::diagram timeline\n- 2024\n  - Text\n- 2025\n  - Text\n- 2026\n  - Text\n:::',
  cycle: () => ':::diagram cycle\n- First\n- Second\n- Third\n- Fourth\n:::',
  tree: () => ':::diagram tree\n- Whole\n  - Part\n  - Part\n  - Part\n:::',
  boxes: () => ':::diagram boxes\n- One {#a at=4,33 size=22,34}\n- Two {#b at=39,33 size=22,34}\n- Three {#c at=74,33 size=22,34}\n\na -> b\nb -> c\n:::',
  code: () => '```python\nprint("Hello")\n```',
  codeRun: () => '```python live editable\nfor n in range(3):\n    print("Hello", n)\n```',
  formula: () => '$$\nE = mc^2\n$$',
  quote: () => '> Quote',
  box: () => ':::note\nText\n:::',
  theorem: () => ':::theorem\nText\n:::',
  columns: () => ':::columns\nText\n+++\nText\n:::',
  video: () => '<videoplayer src="" />',
  qrcode: () => '<qrcode url="https://example.org" size="240" />',
  join: () => '<qrcode join />',
  bibliography: () => '<bibliography />',
}
