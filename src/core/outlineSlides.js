// Slides from an outline as people have one: notes with a line per slide and
// points under it, a list copied from Word, or Markdown with headings from an
// assistant. Nothing is added, left out or reworded.
import { headingText, slideText } from './slideMarkdown.js'
import { fenceState } from './source.js'

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/
// List markers: a bullet; a number (1. 1) 1.2); a letter or Roman numeral
// (a. b) II.); the "o" and "§" Word writes for deeper levels, before a tab.
const BULLET = /^([-*+•◦▪‣●○∙–])\s+(?=\S)|^([o§])\t\s*(?=\S)/
const NUMBER = /^(\d{1,2})[.)]\s+(?=\S)/
const LEVELS = /^(\d{1,2}(?:\.\d{1,2})+)[.)]?\s+(?=\S)/
const LETTER = /^([a-z]|[ivx]+)[.)]\s+(?=\S)/i

// Some of these could be words: "2.5 kg", "A. Smith". They are markers when
// the first of their series is there too: 2.1, or a and b.
function markerReader(lines) {
  const starts = lines.map(line => line.trim())
  const numbers = new Set(starts.map(line => line.match(LEVELS)?.[1]).filter(Boolean))
  const letters = new Set(starts.map(line => line.match(LETTER)?.[1].toLowerCase()).filter(Boolean))
  const lettered = letters.has('a') && letters.has('b'), roman = letters.has('i') && letters.has('ii')
  return text => {
    let match = text.match(BULLET)
    if (match) return { mark: match[1] ?? match[2], length: match[0].length }
    match = text.match(LEVELS)
    if (match) return numbers.has(match[1].replace(/\d+$/, '1')) ? { mark: `number ${match[1].split('.').length}`, length: match[0].length } : null
    match = text.match(NUMBER)
    if (match) return { mark: 'number 1', length: match[0].length }
    match = text.match(LETTER)
    if (match && (/^[ivx]+$/i.test(match[1]) && roman)) return { mark: 'roman', length: match[0].length }
    if (match && match[1].length === 1 && lettered) return { mark: 'letter', length: match[0].length }
    return null
  }
}

// Longer than this, a line is a sentence rather than a slide's heading.
const LONGEST_HEADING = 100

const width = space => [...space].reduce((n, char) => n + (char === '\t' ? 4 : 1), 0)

function readLine(raw, markerOf) {
  const [, space, rest] = raw.match(/^([ \t\u00a0]*)(.*?)\s*$/)
  const marker = markerOf(rest)
  return { indent: width(space), text: marker ? rest.slice(marker.length) : rest, mark: marker?.mark ?? null }
}

// Points as a Markdown list. A point is deeper than the one before when it is
// indented further, or, as in text copied from Word, when it has another
// marker at the same indent.
function pointsText(points) {
  const levels = []
  return points.map(({ indent, mark, text }) => {
    while (levels.length && levels.at(-1).indent > indent) levels.pop()
    const known = levels.findIndex(level => level.indent === indent && level.mark === mark)
    if (known >= 0) levels.length = known + 1
    else levels.push({ indent, mark })
    return `${'  '.repeat(levels.length - 1)}- ${plain(text)}`
  }).join('\n')
}

// A line that would start a block of mdeck's own is kept as text.
const plain = text => text.replace(/^(?=:::|```|~~~)/, '\\')

function contentOf(lines) {
  const listed = lines.some(line => line.point)
  const parts = []
  for (const line of lines) {
    // Without any bullets, short lines under a heading are its points.
    const point = line.point || (!listed && !line.code && line.text.length <= LONGEST_HEADING && !line.alone)
    if (point && parts.at(-1)?.points) parts.at(-1).points.push(line)
    else parts.push(point ? { points: [line] } : { text: line.code ? line.text : plain(line.text) })
  }
  return parts.map(part => part.points ? pointsText(part.points) : part.text).join('\n\n')
}

function fromHeadings(lines) {
  const sections = [{ level: 0, title: '', lines: [] }]
  let fence = null
  for (const raw of lines) {
    const before = fence
    fence = fenceState(raw, fence)
    const heading = !before && !fence && raw.match(HEADING)
    if (heading) sections.push({ level: heading[1].length, title: heading[2], lines: [] })
    else if (before || fence || !RULE.test(raw)) sections.at(-1).lines.push(before || fence ? raw : plain(raw))
  }
  // A code block left open would take in the slides that follow.
  if (fence) sections.at(-1).lines.push(fence.char.repeat(fence.length))
  if (!sections[0].lines.some(line => line.trim())) sections.shift()
  const levels = sections.filter(section => section.level).map(section => section.level)
  const top = Math.min(...levels)
  const single = levels.length > 1 && levels[0] === top && levels.filter(level => level === top).length === 1
  const slideLevel = single ? Math.min(...levels.slice(1)) : top
  const slides = []
  for (const { level, title, lines } of sections) {
    const content = lines.join('\n').replace(/^\s*\n|\s+$/g, '')
    // Two levels of headings start slides; deeper ones are part of theirs.
    if (level > slideLevel + 1 && slides.length) slides.at(-1).content = [slides.at(-1).content, `${'#'.repeat(Math.min(6, level - slideLevel + 1))} ${title}`, content].filter(Boolean).join('\n\n')
    else slides.push({ title, content, level })
  }
  // A heading with nothing but slides under it divides the talk.
  slides.forEach((slide, i) => { slide.chapter = slide.level === slideLevel && !slide.content && slides[i + 1]?.level > slideLevel })
  const title = single && sections[0].level === top && !slides[0].content ? slides.shift().title : null
  return { title, slides }
}

// A paragraph of its own rather than a heading.
const isSentence = ({ text, alone }, slides) => text.length > LONGEST_HEADING || (alone && slides.length > 0 && /[.!?…]$/.test(text) && text.split(/\s+/).length > 6)

// The last line of a code block that starts at `start`, or -1.
function codeEnd(lines, start) {
  let fence = fenceState(lines[start], null)
  if (!fence) return -1
  for (let i = start + 1; i < lines.length; i++) if (!(fence = fenceState(lines[i], fence))) return i
  return -1
}

function fromLines(lines) {
  const read = [], markerOf = markerReader(lines)
  let blank = true
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], end = codeEnd(lines, i)
    if (end > i) {
      read.push({ indent: 0, mark: null, first: true, code: true, text: lines.slice(i, end + 1).join('\n') })
      i = end
      blank = true
      continue
    }
    if (!raw.trim() || RULE.test(raw)) { blank = true; continue }
    read.push({ ...readLine(raw, markerOf), first: blank })
    blank = false
  }
  if (!read.length) return { title: null, slides: [] }
  // Text that is indented as a whole starts at its own left edge.
  const texts = read.filter(line => !line.code)
  const edge = Math.min(...texts.map(line => line.indent))
  for (const line of texts) line.indent -= edge
  read.forEach((line, i) => { line.alone = line.first && (read[i + 1]?.first ?? true) })
  const deeper = read.some(line => line.indent > 0)
  const outer = texts.filter(line => !line.indent)
  // Lists all through: the outer items are the slides. The first line may be
  // the talk's title.
  const rest = outer.filter((line, i) => i > 0 || line.mark)
  const marks = new Set(rest.map(line => line.mark))
  // (Numbers and letters have names, bullets are one character: under a plain
  // line, bullets of two kinds are its points.)
  const nested = deeper || (marks.size > 1 && (outer[0].mark ?? rest[0].mark)?.length > 1)
  const outerMark = outer[0]?.mark ?? rest[0]?.mark
  const listed = rest.length > 0 && !marks.has(null) && (nested || outer[0].mark)
  // Without a blank line anywhere, each plain line at the edge is a slide.
  const oneBlock = read.filter(line => line.first).length === 1
  const flat = oneBlock && !deeper && read.every(line => !line.mark && !line.code)

  const slides = []
  let previous = null
  for (const line of read) {
    let heading
    if (line.code) heading = false
    else if (flat) heading = true
    else if (listed) heading = !line.indent && (line.mark === outerMark || line === read[0])
    // Points and paragraphs belong to the heading before them.
    else heading = !line.indent && !line.mark && !isSentence(line, slides) && (oneBlock || line.first || previous.point)
    line.point = !heading && (line.mark != null || line.indent > 0)
    if (heading) slides.push({ title: line.text, lines: [] })
    else {
      if (!slides.length) slides.push({ title: '', lines: [] })
      slides.at(-1).lines.push(line)
    }
    previous = line
  }
  // A first line of its own, before slides that have points, names the talk.
  const named = !flat && slides.length > 1 && slides[0].title && !slides[0].lines.length && !read[0].mark && slides.some(slide => slide.lines.length)
  const title = named ? slides.shift().title : null
  return { title, slides: slides.map(({ title, lines }) => ({ title, content: contentOf(lines), chapter: false })) }
}

/**
 * The slides in an outline: { title, slides: [{ title, content, chapter }] }.
 * `title` is the talk's, when the outline starts with one; `content` is
 * Markdown; `chapter` marks a heading that only divides the talk.
 */
export function readOutline(text) {
  const lines = String(text ?? '').replace(/^\ufeff/, '').replace(/\r\n?|[\v\u2028\u2029]/g, '\n').split('\n')
  let fence = null
  const headings = lines.some(line => { const before = fence; fence = fenceState(line, fence); return !before && !fence && HEADING.test(line) })
  return headings ? fromHeadings(lines) : fromLines(lines)
}

/** Each slide's Markdown. `title` becomes a slide of its own with the layout `titleLayout`. */
export function outlineMarkdown({ title, slides }, { titleLayout = 'title' } = {}) {
  let number = 0
  const withLayout = (settings, heading) => `:::meta\n${settings}\n:::\n# ${headingText(heading)}\n`
  return [
    ...(title ? [withLayout(`layout: ${titleLayout}`, title)] : []),
    ...slides.map(slide => slide.chapter ? withLayout(`layout: chapter\nnumber: ${++number}`, slide.title)
      : slideText([slide.title && `# ${headingText(plain(slide.title))}`, slide.content].filter(Boolean).join('\n\n')) + '\n'),
  ]
}
