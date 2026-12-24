// What the buttons above a text area do to its text. Each takes the text and
// the selection and returns both as they are afterwards: { text, start, end }.
import { fenceState } from '../core/source.js'
import { closingTagOf, tagsIn } from '../core/tags.js'

const BULLET = /^([ \t]*)[•◦▪‣●○∙][ \t]/
const LISTS = { bullets: /^(\s*)[-*+] (?!\[[ x]\])/, numbers: /^(\s*)\d+[.)] / }
const ANY_LIST = /^(\s*)(?:[-*+]|\d+[.)]) /

// Lines that start with a bullet character, as typed or copied from other
// programs, become list items. Code blocks stay as they are. The length stays
// the same, so the caret does too.
export function bulletsToLists(text) {
  if (!/[•◦▪‣●○∙]/.test(text)) return text
  let fence = null
  return text.split('\n').map(line => {
    const before = fence
    fence = fenceState(line, fence)
    return before || fence ? line : line.replace(BULLET, '$1- ')
  }).join('\n')
}

// Pastes text with bullets over the selection, as a list on lines of its own.
// PowerPoint and Word indent the levels with tabs and end lines in their own
// ways. Null when there are no bullets in it: the browser pastes it as it is.
export function pasteBullets(text, start, end, pasted) {
  const list = pastedList(pasted)
  if (list == null) return null
  const from = text.lastIndexOf('\n', start - 1) + 1
  const line = text.slice(from, start)
  // On an empty line or list item the list takes its place.
  const before = /^\s*(?:[-*+] )?$/.test(line) ? text.slice(0, from) : `${text.slice(0, start)}\n`
  const caret = before.length + list.length
  return { text: before + list + text.slice(end), start: caret, end: caret }
}

function pastedList(text) {
  const lines = text.replace(/\r\n?|\v/g, '\n')
  const converted = bulletsToLists(lines)
  if (converted === lines) return null
  return converted.split('\n').map(line => line.replace(/^\t+(?=- )/, tabs => '  '.repeat(tabs.length))).join('\n')
}

// Puts `mark` around the selection, or takes it away when it is there.
export function toggleMark(text, start, end, mark = '**') {
  // Spaces at the ends of a selection stay outside: "** a**" is not bold.
  while (start < end && /\s/.test(text[start])) start++
  while (end > start && /\s/.test(text[end - 1])) end--
  const size = mark.length
  if (text.slice(start - size, start) === mark && text.slice(end, end + size) === mark && start >= size) {
    return { text: text.slice(0, start - size) + text.slice(start, end) + text.slice(end + size), start: start - size, end: end - size }
  }
  const inner = text.slice(start, end)
  if (inner.length > 2 * size && inner.startsWith(mark) && inner.endsWith(mark)) {
    return { text: text.slice(0, start) + inner.slice(size, -size) + text.slice(end), start, end: end - 2 * size }
  }
  return { text: text.slice(0, start) + mark + inner + mark + text.slice(end), start: start + size, end: end + size }
}

function onLines(text, start, end, change) {
  const from = text.lastIndexOf('\n', start - 1) + 1
  // A selection that ends at the start of a line does not take that line.
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end
  const next = text.indexOf('\n', last)
  const to = next < 0 ? text.length : next
  const lines = text.slice(from, to).split('\n')
  const block = change(lines).join('\n')
  const caret = from + block.length
  return { text: text.slice(0, from) + block + text.slice(to), start: start === end ? caret : from, end: caret }
}

// Makes the lines a heading, or plain text again.
export function toggleHeading(text, start, end) {
  return onLines(text, start, end, lines => {
    const plain = lines.every(line => !line.trim() || /^#{1,6} /.test(line)) && lines.some(line => line.trim())
    return lines.map(line => !line.trim() && lines.length > 1 ? line : plain ? line.replace(/^#{1,6} /, '') : `# ${line.replace(/^#{1,6} /, '').replace(ANY_LIST, '')}`)
  })
}

// Makes the lines a list (`kind`: bullets or numbers), or plain text again.
export function toggleList(text, start, end, kind = 'bullets') {
  return onLines(text, start, end, lines => {
    const filled = lines.filter(line => line.trim())
    const plain = filled.length > 0 && filled.every(line => LISTS[kind].test(line))
    let number = 0
    return lines.map(line => {
      if (!line.trim() && lines.length > 1) return line
      if (plain) return line.replace(LISTS[kind], '$1')
      const [, indent, rest] = line.replace(ANY_LIST, '$1').match(/^(\s*)(.*)$/)
      return `${indent}${kind === 'numbers' ? `${++number}.` : '-'} ${rest}`
    })
  })
}

// Makes the selection a link and selects the address to type over it.
export function insertLink(text, start, end) {
  const selected = text.slice(start, end)
  const isAddress = /^https?:\/\/\S+$/.test(selected)
  const label = isAddress || !selected ? 'link text' : selected
  const address = isAddress ? selected : 'https://'
  const link = `[${label}](${address})`
  const at = isAddress ? start + 1 : start + label.length + 3
  return { text: text.slice(0, start) + link + text.slice(end), start: at, end: at + (isAddress ? label : address).length }
}

// The end of the line the caret is on, or of the code block, the poll or the
// data around it, which a new block must not cut in two.
function blockEnd(text, caret) {
  let at = Math.min(caret, text.length), fence = null, offset = 0
  for (const line of text.split('\n')) {
    const before = fence
    fence = fenceState(line, fence)
    const end = offset + line.length
    if (end >= at) { if (!fence) { at = before || end > at ? end : at; break } at = end + 1 }
    offset = end + 1
  }
  at = Math.min(at, text.length)
  const tags = tagsIn(text)
  tags.forEach((open, index) => {
    const close = closingTagOf(tags, index)
    if (open.start != null && close?.end != null && open.start < at && at < close.end) at = close.end
  })
  const next = text.indexOf('\n', at)
  return next < 0 ? text.length : next
}

// Puts `block` on lines of its own after what the caret is in.
export function insertBlock(text, caret, block) {
  const at = blockEnd(text, caret)
  const before = text.slice(0, at).trimEnd(), after = text.slice(at).replace(/^\s*\n/, '')
  const start = (before.trim() ? before.length + 2 : 0) + block.length
  return { text: [before, block, after].filter(part => part.trim()).join('\n\n'), start, end: start }
}

// Puts pictures there, each on a line of its own.
export const insertPictures = (text, caret, paths) => insertBlock(text, caret, paths.map(path => `![](${path})`).join('\n\n')).text
