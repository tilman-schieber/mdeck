// The text of a PowerPoint shape as Markdown: paragraphs, lists with their
// levels, bold, italic and links. Fonts, sizes and colours are the design's.

// Characters that mean something in Markdown or HTML are kept as characters.
// A text can be the piece between two others, so what only means something
// with its neighbours (`<` and a name, `~` twice, `&` and `lt;`) is escaped
// whatever comes next.
export function escapeText(text) {
  return text.replace(/[\\`*[\]$]/g, '\\$&')
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
    .replace(/~/g, '\\~')
    .replace(/&(?=#?\w{0,32}(?:;|$))/g, '&amp;')
    .replace(/</g, '&lt;')
}

// At the start of a line, some more would begin a heading, a list or a block.
export const escapeStart = text => text
  .replace(/^(#{1,6}(?=\s|$)|[-+](?=\s|$)|>|:::|\||\+\+\+|---|===|~~~)/, '\\$1')
  .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2')

const clean = text => text.replace(/_x000[bBdD]_/g, ' ').replace(/[\t\r\n\u2028\u2029]/g, ' ').replace(/[\u0000-\u0008\u000b-\u001f\ufeff\u200b]/g, '')

const isTrue = value => value === '1' || value === 'true'
const isWeb = target => /^(?:https?:\/\/|mailto:)/i.test(target ?? '')

// The pieces of a paragraph: { text, bold, italic, raised, link }, or { br: true }.
function runsOf(paragraph, linkOf) {
  const runs = []
  const add = run => {
    const last = runs.at(-1)
    if (last && !last.br && !run.br && ['bold', 'italic', 'raised', 'link'].every(key => last[key] === run[key])) last.text += run.text
    else runs.push(run)
  }
  for (const part of paragraph.children) {
    if (part.name === 'br') add({ br: true })
    else if (part.name === 'r' || part.name === 'fld') {
      const props = part.child('rPr'), baseline = Number(props?.attrs.baseline ?? 0)
      const link = linkOf(props?.child('hlinkClick')?.attrs['r:id'])
      add({ text: clean(part.child('t')?.text ?? ''), bold: isTrue(props?.attrs.b), italic: isTrue(props?.attrs.i), raised: baseline > 0 ? 'sup' : baseline < 0 ? 'sub' : null, link: isWeb(link) ? link : null })
    } else if (part.name === 'm' || part.name === 'AlternateContent') {
      // A formula inside a sentence: its characters, without its structure.
      const text = [...part.deep('oMath')].map(math => [...math.deep('t')].map(t => t.text).join('')).join(' ')
      if (text) add({ text: clean(text), bold: false, italic: false, raised: null, link: null })
    }
  }
  return runs.filter(run => run.br || run.text)
}

// `*` only works beside a space or a punctuation mark in the right place;
// tags work everywhere.
function wrapped(text, before, after, mark, tag) {
  const beside = (outer, inner) => !outer || /\s/.test(outer) || (/\p{P}/u.test(outer) && /[\p{L}\p{N}]/u.test(inner))
  return beside(before, text[0]) && beside(after, text.at(-1)) ? `${mark}${text}${mark}` : `<${tag}>${text}</${tag}>`
}

// A heading is also a plain title in lists of slides: 10² rather than tags.
const raisedDigits = (text, how) => /^\d+$/.test(text) ? text.replace(/\d/g, digit => (how === 'sup' ? '⁰¹²³⁴⁵⁶⁷⁸⁹' : '₀₁₂₃₄₅₆₇₈₉')[digit]) : text

export function inlineText(paragraph, linkOf, { heading = false } = {}) {
  const runs = runsOf(paragraph, linkOf), isBlank = run => run?.br || (run && !run.text.trim())
  while (isBlank(runs[0])) runs.shift()
  while (isBlank(runs.at(-1))) runs.pop()
  const joined = runs.map((run, i) => {
    if (run.br) return heading ? ' ' : '<br>'
    const core = run.text.trim(), lead = run.text.slice(0, run.text.length - run.text.trimStart().length), trail = run.text.slice(run.text.trimEnd().length)
    if (!core) return run.text
    const before = lead ? ' ' : runs[i - 1]?.br ? '' : runs[i - 1]?.text.at(-1), after = trail ? ' ' : runs[i + 1]?.br ? '' : runs[i + 1]?.text[0]
    let text = escapeText(core)
    if (run.raised && heading) text = raisedDigits(text, run.raised)
    else if (run.raised) text = `<${run.raised}>${text}</${run.raised}>`
    if (run.italic) text = wrapped(text, before, after, '*', 'em')
    // In a heading, bold is a matter of design.
    if (run.bold && !heading) text = wrapped(text, before, after, '**', 'strong')
    if (run.link) text = `[${text}](<${run.link.replace(/[<>\s]/g, encodeURIComponent)}>)`
    return lead + text + trail
  }).join('')
  return joined.replace(/ {2,}/g, ' ').trim()
}

// How a paragraph is marked: '-' or '1.', or null. The first of `styles`, the
// paragraph's own and then those it inherits, that says so decides.
function markOf(styles) {
  for (const style of styles) for (const child of style?.children ?? []) {
    if (child.name === 'buNone') return null
    if (child.name === 'buAutoNum') return { number: Number(child.attrs.startAt) || 1 }
    if (child.name === 'buChar' || child.name === 'buBlip') return { number: null }
  }
  return null
}

// A shape's text as Markdown. `inherited(level)` gives the paragraph styles it
// takes over, nearest first.
export function bodyText(body, { linkOf, inherited }) {
  const blocks = []
  let list = null
  for (const paragraph of body.all('p')) {
    const text = inlineText(paragraph, linkOf)
    if (!text) continue
    const own = paragraph.child('pPr'), level = Number(own?.attrs.lvl) || 0
    const mark = markOf([own, ...inherited(level)])
    if (!mark) { blocks.push(escapeStart(text)); list = null; continue }
    if (!list) { list = { lines: [], levels: [] }; blocks.push(list) }
    const { levels } = list
    while (levels.length && levels.at(-1).level > level) levels.pop()
    const numbered = mark.number != null
    if (levels.at(-1)?.level !== level) levels.push({ level, indent: levels.length ? levels.at(-1).indent + levels.at(-1).width : 0, next: mark.number ?? 1 })
    const at = levels.at(-1), marker = numbered ? `${at.next++}.` : '-'
    at.width = marker.length + 1
    list.lines.push(`${' '.repeat(at.indent)}${marker} ${escapeStart(text)}`)
  }
  return blocks.map(block => block.lines ? block.lines.join('\n') : block).join('\n\n')
}

// Rows of cells as a Markdown table; the first row is its head.
export function tableText(rows) {
  const width = Math.max(...rows.map(row => row.length))
  const line = cells => `| ${Array.from({ length: width }, (_, i) => (cells[i] ?? '').replace(/(?<!\\)\|/g, '\\|') || ' ').join(' | ')} |`
  return [line(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n')
}
