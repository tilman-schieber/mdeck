// Works in a BibTeX file as the editor's forms read, add and change them. The
// file is only touched where something changes; how references are formatted
// is the business of build/bibliography.js.

// The entries: [{ type, id, start, end, fields: { name: { value, start, end } } }],
// `start` and `end` in the text, a field's those of its value with its braces.
export function bibEntries(text) {
  const entries = []
  const head = /@\s*([a-z]+)\s*[{(]\s*([^\s,{}()]+)\s*,/giy
  let at = 0
  while ((at = text.indexOf('@', at)) >= 0) {
    head.lastIndex = at
    const found = head.exec(text)
    if (!found || /^(?:comment|string|preamble)$/i.test(found[1])) { at++; continue }
    const fields = {}
    let i = head.lastIndex
    for (;;) {
      const name = /[\s,]*([a-z][\w-]*)\s*=\s*/iy
      name.lastIndex = i
      const field = name.exec(text)
      if (!field) break
      const start = name.lastIndex, end = valueEnd(text, start)
      fields[field[1].toLowerCase()] = { value: plain(text.slice(start, end)), start, end }
      i = end
    }
    const close = text.slice(i).search(/[})]/)
    const end = close < 0 ? text.length : i + close + 1
    entries.push({ type: found[1].toLowerCase(), id: found[2], start: at, end, fields })
    at = end
  }
  return entries
}

function valueEnd(text, start) {
  let i = start
  for (;;) {
    if (text[i] === '{') {
      let depth = 0
      do { if (text[i] === '\\') i++; else if (text[i] === '{') depth++; else if (text[i] === '}') depth--; i++ } while (depth && i < text.length)
    } else if (text[i] === '"') {
      let depth = 0
      for (i++; i < text.length && (depth || text[i] !== '"'); i++) { if (text[i] === '\\') i++; else if (text[i] === '{') depth++; else if (text[i] === '}') depth-- }
      i++
    } else while (i < text.length && !/[\s,})#]/.test(text[i])) i++
    // Pieces joined with #.
    const more = /^\s*#\s*/.exec(text.slice(i, i + 40))
    if (!more) return Math.min(i, text.length)
    i += more[0].length
  }
}

const ACCENTS = { '"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303', c: '\u0327', v: '\u030c', '=': '\u0304', '.': '\u0307', u: '\u0306', H: '\u030b' }
const LETTERS = { ss: 'ß', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı' }
// A value as someone would type it.
const plain = value => value.trim().replace(/^[{"]|[}"]$/g, '')
  .replace(/\{?\\(["'`^~=.]|[cvuH](?![a-z]))\s*\{?\\?([a-z])\}?\}?/gi, (_, accent, letter) => (letter + ACCENTS[accent]).normalize('NFC'))
  .replace(/\{?\\(ss|o|O|ae|AE|oe|OE|aa|AA|l|L|i)(?![a-z])\s*(?:\{\})?\}?/g, (_, name) => LETTERS[name])
  .replace(/\\([&%$#_])/g, '$1').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim()
const written = value => `{${value.replace(/\s+/g, ' ').trim().replace(/[{}\\]/g, '').replace(/[&%$#_]/g, '\\$&')}}`
// Addresses stay as they are.
const fieldText = (name, value) => /^(?:url|doi)$/.test(name) ? `{${value.trim().replace(/[{}\s]/g, '')}}` : written(value)

/** A new entry; empty fields are left out. */
export const bibEntry = ({ type, id, fields }) => `@${type}{${id},\n${Object.entries(fields).filter(([, value]) => value?.trim()).map(([name, value]) => `  ${name} = ${fieldText(name, value)}`).join(',\n')}\n}\n`

export const addBibEntry = (text, entry) => `${text.trimEnd()}${text.trim() ? '\n\n' : ''}${typeof entry === 'string' ? `${entry.trim()}\n` : bibEntry(entry)}`

/** The text without an entry. */
export function removeBibEntry(text, id) {
  const entry = bibEntries(text).find(other => other.id === id)
  return entry ? `${text.slice(0, entry.start).trimEnd()}\n\n${text.slice(entry.end).trimStart()}`.trim() + '\n' : text
}

/** The text with other values for some fields of an entry; an empty one goes. */
export function changeBibEntry(text, id, { type = null, fields = {} }) {
  const entry = bibEntries(text).find(other => other.id === id)
  if (!entry) return text
  let own = text.slice(entry.start, entry.end)
  const known = Object.entries(entry.fields).sort(([, a], [, b]) => b.start - a.start)
  for (const [name, { value, start, end }] of known) {
    if (!(name in fields) || fields[name] === value) continue
    const [from, to] = [start - entry.start, end - entry.start]
    if (fields[name]?.trim()) { own = own.slice(0, from) + fieldText(name, fields[name]) + own.slice(to); continue }
    const lead = own.slice(0, from).replace(/[ \t]*\n?[ \t]*[\w-]+\s*=\s*$/, '')
    own = lead + own.slice(to).replace(/^\s*,/, '')
  }
  const added = Object.entries(fields).filter(([name, value]) => !entry.fields[name] && value?.trim())
  if (added.length) own = `${own.slice(0, -1).trimEnd().replace(/,$/, '')},\n${added.map(([name, value]) => `  ${name} = ${fieldText(name, value)}`).join(',\n')}\n}`
  if (type && type !== entry.type) own = own.replace(/^@\s*[a-z]+/i, `@${type}`)
  return text.slice(0, entry.start) + own + text.slice(entry.end)
}

/** A key such as smith2020 that no other work has. */
export function bibKey({ author = '', title = '', year = '' }, taken = []) {
  const first = author.split(/\s+and\s+/i)[0].trim()
  const name = first.includes(',') ? first.split(',')[0] : first.split(/\s+/).at(-1)
  const ascii = text => (text ?? '').replace(/ß/g, 'ss').normalize('NFKD').replace(/[^a-z0-9]/gi, '').toLowerCase()
  const base = `${ascii(name) || ascii(title.split(/\s+/).find(word => word.length > 3) ?? title) || 'work'}${/\d{4}/.exec(year)?.[0] ?? ''}`
  if (!taken.includes(base)) return base
  for (let n = 0; ; n++) { const key = base + (n < 26 ? String.fromCharCode(98 + n) : n); if (!taken.includes(key)) return key }
}

/** Entries with keys that none of `taken` has, as one text, and their keys. */
export function withFreeKeys(text, taken = []) {
  const keys = [], used = [...taken]
  const entries = bibEntries(text).map(entry => {
    const own = text.slice(entry.start, entry.end)
    // What services give as a key may be no key for a citation.
    const wanted = /^\w(?:[\w:.-]*\w)?$/.test(entry.id) ? entry.id : bibKey({ author: entry.fields.author?.value, title: entry.fields.title?.value, year: (entry.fields.year ?? entry.fields.date)?.value })
    let id = wanted
    for (let n = 2; used.includes(id); n++) id = `${wanted}-${n}`
    used.push(id)
    keys.push(id)
    return own.replace(/^(@\s*[a-z]+\s*[{(]\s*)[^\s,{}()]+/i, (_, lead) => lead + id)
  })
  return { text: entries.join('\n\n'), keys }
}
