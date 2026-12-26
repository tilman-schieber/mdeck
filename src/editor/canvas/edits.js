// Changes to the blocks of a slide's Markdown. Each takes the text and what
// readBlocks says about it, and returns { content, at, caret? }: the new text
// and where in it the block or text to go on with is. Null: nothing to change.
import { readDiagram, writeDiagram } from '../../core/diagram.js'
import { EMPTY, tableCells } from './source.js'

const siblings = (doc, block) => doc.blocks.filter(other => other.group === block.group)
const lines = text => text.split('\n')
const indentBy = (text, by) => lines(text).map(line => !line.trim() ? line : by >= 0 ? ' '.repeat(by) + line : line.replace(new RegExp(`^ {0,${-by}}`), '')).join('\n')

// Inside a block of blocks, no empty line is needed at its first and last line.
const OPENS = /^(?::::\s*[\w-]|\+\+\+)/, CLOSES = /^(?::::\s*$|\+\+\+)/
function join(before, block, after, tight = [false, false]) {
  const head = before.replace(/\s+$/, ''), tail = after.replace(/^(?:[ \t]*\n)+/, '')
  const above = !head ? '' : OPENS.test(lines(head).at(-1)) || tight[0] ? '\n' : '\n\n'
  const below = !tail ? '' : CLOSES.test(lines(tail)[0]) || tight[1] ? '\n' : '\n\n'
  if (!block) return { content: head && tail ? head + (above === '\n' || below === '\n' ? '\n' : '\n\n') + tail : head + tail, at: head.length }
  return { content: head + above + block + below + tail, at: head.length + above.length }
}

const replaceBlock = (content, block, text, tight) => join(content.slice(0, block.start), text, content.slice(block.end), tight)

/** A text's place taken by another; an empty one is EMPTY. */
export function replaceText(content, leaf, text) {
  return { content: content.slice(0, leaf.start) + (text || EMPTY) + content.slice(leaf.end), at: leaf.start }
}

export function removeBlock(content, doc, block) {
  if (block.kind === 'item') {
    const all = siblings(doc, block)
    if (all.length > 1 || block.parent != null) {
      const tail = content.slice(block.end).replace(/^[ \t]*\n/, ''), head = content.slice(0, block.start)
      const next = all.find(other => other.start > block.start) ?? all.filter(other => other.start < block.start).at(-1)
      return { content: (head + tail).replace(/\n+$/, ''), at: next ? (next.start > block.start ? block.start : next.start) : Math.max(0, block.start - 1) }
    }
  }
  return replaceBlock(content, block, '')
}

/** The text as the deck may have it: without a block or a cell that is still empty. */
export function withoutEmpty(content, read) {
  while (content.includes(EMPTY)) {
    const at = content.indexOf(EMPTY)
    const doc = read(content)
    const leaf = doc.leaves.find(leaf => leaf.start <= at && at < leaf.end)
    const block = leaf?.block != null ? doc.blocks[leaf.block] : null
    const alone = leaf?.text === EMPTY && block && ['heading', 'paragraph'].includes(block.kind)
    // An item with items under it stays, with nothing in front of them.
    const item = leaf?.text === EMPTY && block?.kind === 'item' && block.diagram !== 'boxes' && !content.slice(leaf.end + (leaf.tail?.length ?? 0), block.end).trim()
    content = alone || item ? removeBlock(content, doc, block).content : content.slice(0, at) + content.slice(at + 1)
  }
  return content
}

export function duplicateBlock(content, doc, block) {
  const text = content.slice(block.start, block.end)
  if (block.kind === 'item') return { content: `${content.slice(0, block.end)}\n${text}${content.slice(block.end)}`, at: block.end + 1 }
  return join(content.slice(0, block.end), text, content.slice(block.end))
}

/**
 * Puts a block before or after another one. `to` may be in another text:
 * then { from, to } holds both, and `at` counts in the second.
 */
export function placeBlock(content, doc, block, target, after, other = null) {
  if (!other && (target === block || (target.start >= block.start && target.end <= block.end))) return null
  let text = content.slice(block.start, block.end)
  if (block.kind === 'item' && target.kind === 'item') text = indentBy(text, target.indent - block.indent)
  else if (block.kind === 'item') text = indentBy(text, -block.indent)
  else if (target.kind === 'item') return null
  const place = (into, goal) => {
    const at = after ? goal.end : goal.start
    if (goal.kind === 'item') return after ? { content: `${into.slice(0, at)}\n${text}${into.slice(at)}`, at: at + 1 } : { content: `${into.slice(0, at)}${text}\n${into.slice(at)}`, at }
    return join(into.slice(0, at), text, into.slice(at))
  }
  if (other) return { from: removeBlock(content, doc, block).content, to: place(other.content, target) }
  // Placed first and removed then, so that a list keeps its last item's place.
  const placed = place(content, target)
  const grown = placed.content.length - content.length
  const moved = target.start < block.start
  const shift = moved ? grown : 0
  const rest = removeBlock(placed.content, { blocks: doc.blocks.map(b => ({ ...b, start: b.start + shift, end: b.end + shift })) }, { ...block, start: block.start + shift, end: block.end + shift })
  const lost = placed.content.length - rest.content.length
  return { content: rest.content, at: moved ? placed.at : placed.at - lost }
}

export function moveBlock(content, doc, block, delta) {
  const all = siblings(doc, block)
  const target = all[all.indexOf(block) + delta]
  return target ? placeBlock(content, doc, block, target, delta > 0) : null
}

const nextMarker = marker => marker.replace(/\d+/, number => Number(number) + 1)

/** Enter: `before` stays, `after` goes on in a new item or paragraph. */
export function splitBlock(content, doc, leaf, before, after) {
  const block = leaf.block == null ? null : doc.blocks[leaf.block]
  if (!block || !['heading', 'paragraph', 'item'].includes(block.kind) || leaf.kind === 'pictures') return null
  if (block.kind === 'item') {
    if (!before && !after) return outdentItem(content, doc, block) ?? setKind(content, doc, { ...leaf, text: EMPTY }, 'p')
    const marker = nextMarker(block.marker)
    const lead = `\n${block.loose ? '\n' : ''}${' '.repeat(block.indent)}${marker}${block.task ? '[ ] ' : ''}`
    // What is under the item goes on under the new one, whose number may be longer.
    // A step of a diagram keeps its settings, such as its color.
    const tail = leaf.tail ?? ''
    const [line, ...under] = lines(content.slice(leaf.end + tail.length, block.end))
    const below = [line, ...(under.length ? [indentBy(under.join('\n'), marker.length - block.marker.length)] : [])].join('\n')
    // Except in a diagram, where a new step comes after the whole of this one.
    if (block.diagram && before && !after) {
      const head = content.slice(0, leaf.start) + before + content.slice(leaf.end, block.end) + lead
      return { content: head + EMPTY + content.slice(block.end), at: head.length, caret: 0 }
    }
    const head = content.slice(0, leaf.start) + (before || EMPTY) + tail + lead
    return { content: head + (after || EMPTY) + below + content.slice(block.end), at: before ? head.length : leaf.start, caret: 0 }
  }
  if (!before && !after) return null
  // At the start of a text, the new paragraph is above it.
  if (!before) return { ...join(content.slice(0, block.start), EMPTY, content.slice(block.start)), caret: 0 }
  const kept = content.slice(0, leaf.start) + before
  const next = join(kept, after || EMPTY, content.slice(block.end))
  return { ...next, caret: 0 }
}

/** Backspace at the start of a text: it goes on from the one before. `size` counts that one's cells. */
export function joinBlock(content, doc, leaf, text, size) {
  const block = leaf.block == null ? null : doc.blocks[leaf.block]
  if (!block || !['heading', 'paragraph', 'item'].includes(block.kind)) return null
  const before = doc.leaves[leaf.index - 1]
  const above = before?.block == null ? null : doc.blocks[before.block]
  const level = other => other.kind === 'item' ? 'item' : 'text'
  const near = above && (block.kind === 'item' ? above.kind === 'item' && (above.group === block.group || above.index === block.parent || above.group.startsWith(block.group)) : level(above) === 'text' && above.group === block.group && above.index === block.index - 1)
  if (!near) return block.kind === 'item' ? setKind(content, doc, { ...leaf, text }, 'p') : null
  if (!['heading', 'paragraph', 'item'].includes(above.kind)) return null
  const joined = `${before.text === EMPTY ? '' : before.text}${text}`
  const children = block.kind === 'item' ? content.slice(leaf.end + (leaf.tail?.length ?? 0), block.end) : ''
  const rest = content.slice(before.end, block.start).replace(/\s+$/, '')
  const tail = content.slice(block.end)
  const kept = content.slice(0, before.start)
  return { content: kept + (joined || EMPTY) + rest + children + (block.kind === 'item' ? tail : tail.replace(/^\s*(?=\n\n)/, '')), at: before.start, caret: size }
}

export const KINDS = { h1: '# ', h2: '## ', h3: '### ', p: '', ul: '- ', ol: '1. ' }
export const kindOf = block => block.kind === 'heading' ? `h${block.depth}` : block.kind === 'item' ? (block.ordered ? 'ol' : 'ul') : block.kind === 'paragraph' ? 'p' : null

/** Makes a text a heading, a paragraph or a list item; a list changes as a whole. */
export function setKind(content, doc, leaf, kind) {
  const block = leaf.block == null ? null : doc.blocks[leaf.block]
  const now = block && kindOf(block)
  if (!now || now === kind || leaf.kind === 'pictures' || block.diagram) return null
  const text = leaf.text.replace(/\s*\n\s*/g, /^h/.test(kind) ? ' ' : '\n')
  const list = kind === 'ul' || kind === 'ol'
  if (block.kind === 'item' && list) {
    let out = '', last = 0, at = leaf.start, number = 1
    for (const item of siblings(doc, block)) {
      const from = item.start + item.indent, to = from + item.marker.length
      const marker = kind === 'ul' ? '- ' : `${number++}. `
      const grow = marker.length - item.marker.length
      out += content.slice(last, from) + marker + lines(content.slice(to, item.end)).map((line, i) => i && line.trim() ? (grow >= 0 ? ' '.repeat(grow) + line : line.replace(new RegExp(`^ {0,${-grow}}`), '')) : line).join('\n')
      if (item === block) at = out.length - (item.end - to) + (leaf.start - to)
      last = item.end
    }
    return { content: out + content.slice(last), at: Math.max(0, at) }
  }
  if (block.kind === 'item') {
    // Out of the list, which goes on after it. A nested one comes out first.
    if (block.parent != null) return null
    const children = content.slice(leaf.end, block.end).replace(/^\s*\n/, '')
    const own = KINDS[kind] + text
    const result = replaceBlock(content, block, children.trim() ? `${own}\n\n${indentBy(children, -block.marker.length)}` : own)
    return { content: result.content, at: result.at + KINDS[kind].length }
  }
  const all = siblings(doc, block)
  const below = all[all.indexOf(block) + 1]
  const above = lastItemAbove(doc, block, kind)
  const marker = kind === 'ol' && above ? nextMarker(above.marker) : KINDS[kind]
  const result = replaceBlock(content, block, marker + (list ? lines(text).map((line, i) => i ? ' '.repeat(marker.length) + line : line).join('\n') : text), [!!above, list && below?.kind === 'list' && below.ordered === (kind === 'ol')])
  return { content: result.content, at: result.at + marker.length }
}

// The list a new item goes on, if one ends right above the block.
function lastItemAbove(doc, block, kind) {
  if (kind !== 'ul' && kind !== 'ol') return null
  const all = siblings(doc, block)
  const above = all[all.indexOf(block) - 1]
  if (above?.kind !== 'list' || above.ordered !== (kind === 'ol')) return null
  return doc.blocks.filter(other => other.kind === 'item' && other.parent == null && other.start >= above.start && other.end <= above.end).at(-1)
}

// An item's lines with another indentation and marker; what is under it moves along.
function remark(content, item, indent, marker) {
  const [first, ...rest] = lines(content.slice(item.start, item.end))
  const by = indent + marker.length - item.indent - item.marker.length
  const own = ' '.repeat(indent) + marker + first.slice(item.indent + item.marker.length)
  return rest.length ? `${own}\n${indentBy(rest.join('\n'), by)}` : own
}
const numbered = (marker, number) => marker.replace(/\d+/, number)
const numberOf = marker => Number(/\d+/.exec(marker)?.[0])
const childrenOf = (doc, block) => doc.blocks.filter(other => other.kind === 'item' && other.parent === block.index)

/** Tab: the item goes under the one before it, on in the list that is there. */
export function indentItem(content, doc, block) {
  if (block.kind !== 'item') return null
  const before = siblings(doc, block).filter(other => other.start < block.start).at(-1)
  if (!before) return null
  const last = childrenOf(doc, before).at(-1)
  const indent = last ? last.indent : before.indent + before.marker.length
  // Right below a text, Markdown takes only a list that starts at 1 for one.
  const marker = last ? nextMarker(last.marker) : numbered(block.marker, 1)
  return { content: content.slice(0, block.start) + remark(content, block, indent, marker) + content.slice(block.end), at: block.start + indent + marker.length }
}

/** Shift+Tab: the item goes on in its parent's list. */
export function outdentItem(content, doc, block) {
  if (block.kind !== 'item' || block.parent == null) return null
  const parent = doc.blocks[block.parent]
  const marker = nextMarker(parent.marker)
  let out = content.slice(0, block.start) + remark(content, block, parent.indent, marker), last = block.end
  // The items after it become its own, as in other editors.
  const inside = parent.indent + marker.length
  // Below a text or another kind of list, only one that starts at 1 is a list.
  let first = childrenOf(doc, block).at(-1)?.ordered !== block.ordered
  for (const item of siblings(doc, block).filter(other => other.start > block.start)) {
    out += content.slice(last, item.start) + remark(content, item, inside, first ? numbered(item.marker, 1) : item.marker)
    first = false
    last = item.end
  }
  return { content: out + content.slice(last), at: block.start + inside }
}

/**
 * The numbers of the list around `at` in order again after a change. `before`
 * is what readBlocks said about the text before it: a list goes on from the
 * number it had at first. One with the same number everywhere keeps it.
 */
export function renumber({ content, at, ...rest }, read, before) {
  const top = doc => doc.blocks.filter(block => block.kind === 'list')
  const itemsIn = (doc, list) => doc.blocks.filter(block => block.kind === 'item' && block.start >= list.start && block.end <= list.end)
  let doc = read(content)
  const place = top(doc).find(list => list.start <= at && at <= list.end)?.start
  const listNow = () => top(doc).find(list => list.start === place)
  if (!listNow()) return { content, at, ...rest }
  const old = top(before).find(list => list.start === place)
  const was = old?.ordered ? numberOf(itemsIn(before, old)[0]?.marker ?? '') : NaN
  const count = new Set(itemsIn(doc, listNow()).map(item => item.group)).size
  for (let i = 0; i < count; i++) {
    const list = listNow()
    const group = list && [...new Set(itemsIn(doc, list).map(item => item.group))][i]
    const items = doc.blocks.filter(block => block.kind === 'item' && block.group === group)
    if (!items[0]?.ordered) continue
    const numbers = items.map(item => numberOf(item.marker))
    if (items.length > 2 && new Set(numbers).size === 1) continue
    const start = items[0].parent == null && !Number.isNaN(was) ? was : numbers[0]
    if (numbers.every((number, n) => number === start + n)) continue
    let out = '', last = 0, moved = at
    items.forEach((item, n) => {
      const marker = numbered(item.marker, start + n)
      const own = remark(content, item, item.indent, marker)
      if (at >= item.end) moved += own.length - (item.end - item.start)
      else if (at > item.start) {
        // Each line up to the place has moved by as much as the marker grew.
        const grown = marker.length - item.marker.length
        moved += grown * lines(content.slice(item.start, at)).filter((line, i) => !i || line.trim()).length
      }
      out += content.slice(last, item.start) + own
      last = item.end
    })
    content = out + content.slice(last)
    at = Math.max(0, moved)
    doc = read(content)
  }
  return { content, at, ...rest }
}

/** New Markdown after a block, or at the end. */
export function insertBlock(content, block, text) {
  const end = block ? block.end : content.length
  return join(content.slice(0, end), text, content.slice(end))
}
/** … or before everything else. */
export const insertFirst = (content, text) => join('', text, content)

// ─── Tables ──────────────────────────────────────────────────────────────

const cellsOf = line => tableCells(line).map(cell => cell.text)

/**
 * A table with a row or column more or less. `at` is the row (0: the names of
 * the columns) or column to add after or to remove.
 */
export function changeTable(content, block, change, at) {
  const rows = lines(content.slice(block.start, block.end)).map(cellsOf)
  const width = rows[0].length
  for (const row of rows) while (row.length < width) row.push('')
  const line = at === 0 ? 1 : at + 1 // the line of dashes is the second
  if (change === 'add-row') rows.splice(line + 1, 0, Array(width).fill(''))
  else if (change === 'remove-row') { if (at === 0 || rows.length < 4) return null; rows.splice(line, 1) }
  else if (change === 'add-column') rows.forEach((row, i) => row.splice(at + 1, 0, i === 1 ? '---' : ''))
  else if (change === 'remove-column') { if (width < 2) return null; rows.forEach(row => row.splice(at, 1)) }
  else if (['left', 'center', 'right'].includes(change)) rows[1][at] = { left: ':---', center: ':---:', right: '---:' }[change]
  const text = rows.map(row => `| ${row.join(' | ')} |`).join('\n')
  return { content: content.slice(0, block.start) + text + content.slice(block.end), at: block.start }
}

/** How a table's column is aligned. */
export const alignOf = (content, block, column) => {
  const dashes = cellsOf(lines(content.slice(block.start, block.end))[1] ?? '')[column] ?? ''
  return /^:-*:$/.test(dashes) ? 'center' : /-:$/.test(dashes) ? 'right' : 'left'
}

// ─── Blocks around blocks ────────────────────────────────────────────────

const around = (block, inner) => block.start <= inner.start && block.end >= inner.end
/** The `:::steps` a block is in, if any. */
export const stepsOf = (doc, block) => doc.blocks.filter(other => other.kind === 'steps' && around(other, block)).at(-1) ?? null

/** The diagram a block is, or is in. */
export const diagramOf = (doc, block) => block ? doc.blocks.filter(other => other.kind === 'diagram' && around(other, block)).at(-1) ?? null : null
/** Whether a block appears step by step. */
export const isStepped = (content, doc, block) => {
  const drawing = diagramOf(doc, block)
  return drawing ? !!readDiagram(content.slice(drawing.start, drawing.end))?.steps : !!stepsOf(doc, block)
}

/** One by one: the block, or the whole list an item is in, appears step by step; or all at once again. */
export function toggleSteps(content, doc, block) {
  const drawing = diagramOf(doc, block)
  if (drawing) {
    const text = content.slice(drawing.start, drawing.end), diagram = readDiagram(text)
    const [first] = lines(writeDiagram({ ...diagram, steps: !diagram.steps })), before = lines(text)[0]
    return { content: content.slice(0, drawing.start) + first + content.slice(drawing.start + before.length), at: block === drawing ? block.start : block.start + first.length - before.length }
  }
  const steps = stepsOf(doc, block)
  if (steps) return unwrap(content, steps)
  const whole = block.kind === 'item' ? doc.blocks.find(other => other.kind === 'list' && around(other, block)) : block
  if (!whole) return null
  const result = replaceBlock(content, whole, `:::steps\n${content.slice(whole.start, whole.end)}\n:::`)
  return { content: result.content, at: result.at + 10 + Math.max(0, block.start - whole.start) }
}

/** What is in a box, in columns or in steps, without them. */
export function unwrap(content, block) {
  if (block.kind === 'diagram') {
    // Its points as a list, without what only a diagram has.
    const list = items => items.map(({ text, items: below }) => ({ text, items: list(below) }))
    const diagram = readDiagram(content.slice(block.start, block.end))
    return replaceBlock(content, block, lines(writeDiagram({ ...diagram, items: list(diagram.items), arrows: [] })).slice(1, -1).join('\n'))
  }
  let depth = 0
  const inner = lines(content.slice(block.start, block.end)).slice(1, -1).map(line => {
    if (/^:::\s*[\w-]+/.test(line)) depth++
    else if (/^:::\s*$/.test(line)) depth--
    return block.kind === 'columns' && !depth && /^\+\+\+[ \t]*$/.test(line) ? '' : line
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return replaceBlock(content, block, inner)
}

// ─── Footnotes ───────────────────────────────────────────────────────────

const noteLine = label => new RegExp(`^\\[\\^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]:[ \\t]*(.*)$`, 'm')
/** The words of a footnote, or null when the text does not have them. */
export const footnoteText = (content, label) => noteLine(label).exec(content)?.[1].trim() ?? null
/** … written, below everything when they are new, or taken away (null). */
export function setFootnote(content, label, text) {
  const found = noteLine(label).exec(content)
  if (text == null) return found ? (content.slice(0, found.index).replace(/\n+$/, '\n') + content.slice(found.index + found[0].length)).replace(/^\n+|\n+$/g, '') : content
  const line = `[^${label}]: ${text}`
  if (found) return content.slice(0, found.index) + line + content.slice(found.index + found[0].length)
  const tail = content.replace(/\s+$/, '')
  return `${tail}${/(?:^|\n)\[\^[^\]\n]+\]:[^\n]*$/.test(tail) ? '\n' : '\n\n'}${line}`
}
/** A name no footnote of these texts has. */
export function freeFootnote(contents) {
  let number = 1
  while (contents.some(content => content.includes(`[^${number}]`))) number++
  return String(number)
}
