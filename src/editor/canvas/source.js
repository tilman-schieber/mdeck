// Where the parts of a slide's Markdown are: its blocks (a heading, a list
// item, a poll …) and the texts in them that can be edited on the slide.
import { marked } from 'marked'
import { readTail } from '../../core/diagram.js'
import { scanTags } from '../../core/tags.js'
import { placeCode, plainCode } from '../objects.js'

// Stands in the Markdown for a text that is still empty, which Markdown has no
// way to write. It never reaches the deck file.
export const EMPTY = '\uE000'

// Offsets in a text made of pieces of another one, such as a list item
// without its indentation: [{ at, from }], in order. `at` counts in the text.
const absolute = (map, offset) => {
  let piece = map[0]
  for (const next of map) { if (next.at > offset) break; piece = next }
  return piece.from + offset - piece.at
}

// How `text`, the inside of a list item or a quotation, lies in `raw`: each of
// its lines ends a line of `raw`. Null when it does not.
function insideLines(raw, text, map, rawStart) {
  const outer = raw.split('\n'), inner = text.split('\n')
  if (inner.length > outer.length) return null
  const result = []
  let at = 0, from = rawStart
  for (let i = 0; i < inner.length; i++) {
    if (!outer[i].endsWith(inner[i])) return null
    result.push({ at, from: absolute(map, from + outer[i].length - inner[i].length) })
    at += inner[i].length + 1
    from += outer[i].length + 1
  }
  return result
}

// The cells of a table's line, each with its place in it.
export function tableCells(line) {
  const cells = []
  let from = /^\s*\|?/.exec(line)[0].length
  for (const part of line.slice(from).split(/(?<!\\)\|/)) {
    const lead = part.length - part.trimStart().length
    // Of an empty cell, the place between its spaces.
    cells.push({ at: from + (part.trim() ? lead : Math.min(1, part.length)), text: part.trim() })
    from += part.length + 1
  }
  if (cells.length > 1 && /(?<!\\)\|\s*$/.test(line)) cells.pop()
  return cells
}

const FOOTNOTE = /^\[\^[^\]\n]+\]:/
const TEXT_KINDS = new Set(['heading', 'paragraph', 'text'])
const lineStart = (text, offset) => text.lastIndexOf('\n', offset - 1) + 1

/**
 * The blocks and texts of a piece of Markdown.
 *
 * blocks: [{ index, kind, start, end, group, parent, … }]: whole lines, `end`
 * before the line's end. Blocks with the same `group` stand one after the
 * other and can change places. `parent` is the item a nested item belongs to.
 * leaves: [{ index, block, kind, start, end, text }]: a text and its place.
 *
 * `opaque` names the tags whose content is not Markdown to edit here (a poll's
 * answers); such a tag is one block.
 */
export function readBlocks(source, { opaque = new Set() } = {}) {
  const blocks = [], leaves = []
  let groups = 0

  const addBlock = (kind, start, end, group, more = {}) => {
    const block = { index: blocks.length, kind, start, end, group, parent: null, ...more }
    blocks.push(block)
    return block
  }
  const addLeaf = (block, kind, start, end, wanted, more = {}) => {
    const text = source.slice(start, end)
    // A text over several lines of a quotation has its marks in between.
    if (text !== wanted && text.replace(/\n[ \t]+/g, '\n') !== wanted.replace(/\n[ \t]+/g, '\n')) return null
    if (!text.trim() || FOOTNOTE.test(text)) return null
    if (scanTags(text).some(tag => opaque.has(tag.name))) return null
    const leaf = { index: leaves.length, block: block?.index ?? null, kind, start, end, text, ...more }
    leaves.push(leaf)
    return leaf
  }

  const readText = (token, at, map, block) => {
    const inner = token.raw.indexOf(token.text)
    if (inner < 0 || !token.text) return
    // The words of a footnote can stand right below the text.
    let own = token.text.replace(/\n\[\^[^\]\n]+\]:[\s\S]*$/, '')
    // A part of a diagram may end in its settings, which are not for typing.
    const tail = block?.diagram ? readTail(own) : null
    if (tail) {
      own = own.slice(0, tail.index)
      const start = absolute(map, at + inner)
      if (!own.trim()) { leaves.push({ index: leaves.length, block: block.index, kind: 'text', start, end: start, text: '', tail: tail.raw }); return }
      return addLeaf(block, 'text', start, start + own.length, own, { tail: tail.raw })
    }
    const start = absolute(map, at + inner), end = absolute(map, at + inner + own.length - 1) + 1
    const pictures = token.tokens?.some(t => t.type === 'image') && token.tokens.every(t => t.type === 'image' || t.type === 'br' || (t.type === 'text' && !t.raw.trim()))
    addLeaf(block, pictures ? 'pictures' : token.type === 'heading' ? 'heading' : 'text', start, end, own)
  }

  const readTable = (token, at, map, block) => {
    const lines = token.raw.replace(/\n+$/, '').split('\n')
    let lineAt = at
    lines.forEach((line, row) => {
      let column = 0
      for (const { at: from, text } of row === 1 ? [] : tableCells(line)) {
        if (column >= token.header.length) break
        const start = absolute(map, lineAt + from), place = { row: row ? row - 1 : 0, column: column++ }
        // A cell with nothing in it is a text too, to type into.
        if (text) addLeaf(block, 'cell', start, start + text.length, text, place)
        else leaves.push({ index: leaves.length, block: block.index, kind: 'cell', start, end: start, text: '', ...place })
      }
      lineAt += line.length + 1
    })
  }

  // `edited`: whether the blocks here can be moved: not inside a list item or
  // a quotation, where only the text can be edited.
  const walk = (tokens, text, map, { group, owner = null, parentItem = null, diagram = null }) => {
    let cursor = 0
    let open = null // a component whose closing tag is in a later token
    for (const token of tokens) {
      const at = text.indexOf(token.raw, cursor)
      if (at < 0) return
      cursor = at + token.raw.length
      const size = token.raw.replace(/\s+$/, '').length
      const start = absolute(map, at), end = absolute(map, at + Math.max(size, 1) - 1) + 1
      const block = (kind, more) => owner ?? addBlock(kind, start, end, group, more)

      if (token.type === 'html') {
        for (const tag of scanTags(token.raw)) {
          if (!opaque.has(tag.name) || tag.selfClosing) {
            if (opaque.has(tag.name) && !open) block('component', { name: tag.name, tagEnd: absolute(map, at + tag.index) + 1 + tag.name.length })
            continue
          }
          if (!tag.closing && !open) open = { name: tag.name, depth: 1, block: block('component', { name: tag.name, tagEnd: absolute(map, at + tag.index) + 1 + tag.name.length }) }
          else if (open && tag.name === open.name) open.depth += tag.closing ? -1 : 1
          if (open && !open.depth) { if (open.block !== owner) open.block.end = end; open = null }
        }
        continue
      }
      if (open || token.type === 'space') continue

      // The words of a footnote (a single one reads as a link's address) stand at the slide's bottom, wherever they are written.
      if (!owner && (token.type === 'def' || (token.type === 'paragraph' && FOOTNOTE.test(token.text)))) addBlock('footnote', start, end, `${group}/notes`)
      else if (TEXT_KINDS.has(token.type)) readText(token, at, map, block(token.type === 'heading' ? 'heading' : 'paragraph', { depth: token.depth }))
      else if (token.type === 'list') {
        const listGroup = `${group}/${groups++}`
        // The list as a whole, which other blocks can move past.
        if (!owner && !diagram) addBlock('list', lineStart(source, start), end, group, { ordered: !!token.ordered })
        let itemAt = at
        for (const item of token.items) {
          const itemStart = absolute(map, itemAt)
          const first = lineStart(source, itemStart)
          const marker = /^[ \t]*((?:[-*+]|\d+[.)])[ \t]*)/.exec(source.slice(first))
          const itemEnd = absolute(map, itemAt + Math.max(item.raw.replace(/\s+$/, '').length, 1) - 1) + 1
          // An item behind another one's bullet ("- - a") has no line of its own.
          const own = !source.slice(first, itemStart).trim() && marker && (!owner || parentItem)
          const entry = own ? addBlock('item', first, itemEnd, listGroup, { parent: parentItem?.index ?? null, ordered: !!token.ordered, task: !!item.task, loose: !!token.loose,
            indent: marker[0].length - marker[1].length, marker: marker[1], outer: group, ...(diagram && { diagram }) }) : owner ?? parentItem
          const inside = insideLines(item.raw, item.text, map, itemAt)
          if (inside) walk(item.tokens.filter(t => t.type !== 'checkbox'), item.text, inside, { group: listGroup, owner: entry, parentItem: own ? entry : null, diagram })
          itemAt += item.raw.length
        }
      } else if (token.type === 'table') readTable(token, at, map, block('table'))
      else if (token.type === 'blockquote') {
        const inside = insideLines(token.raw, token.text, map, at)
        const entry = block('quote')
        if (inside) walk(token.tokens, token.text, inside, { group, owner: entry })
      } else if (token.type === 'diagram') {
        const entry = block('diagram', { diagram: token.kind })
        const inner = token.tokens.map(child => child.raw).join(''), from = token.raw.indexOf('\n') + 1
        const found = inner ? token.raw.indexOf(inner, from) : -1
        if (found >= 0) walk(token.tokens, inner, [{ at: 0, from: absolute(map, at + found) }], { group: `${group}/${groups++}`, owner: owner && entry, diagram: token.kind })
      } else if (token.type === 'columns' || token.tokens?.length && token.raw.startsWith(':::')) {
        // The blocks inside keep their places relative to each other.
        const entry = block(token.type === 'callout' ? 'callout' : token.type)
        let from = token.raw.indexOf('\n') + 1
        for (const children of token.type === 'columns' ? token.columns : [token.tokens]) {
          const childGroup = `${group}/${groups++}`
          const inner = children.map(child => child.raw).join('')
          const found = inner ? token.raw.indexOf(inner, from) : -1
          if (found < 0) continue
          from = found + inner.length
          walk(children, inner, [{ at: 0, from: absolute(map, at + found) }], { group: childGroup, owner: owner && entry })
        }
      } else if (token.type === 'code') {
        // Inside a list item or a quotation it can be edited, but not moved.
        const more = { fenced: /^ {0,3}(?:`{3,}|~{3,})/.test(token.raw), prefix: source.slice(lineStart(source, start), start).replace(/[^\s>]/g, ' ') }
        addBlock('code', start, end, owner ? `${group}/${groups++}` : group, owner ? { ...more, within: true } : more)
      }
      else block(token.type)
    }
  }
  walk(marked.lexer(source), source, [{ at: 0, from: 0 }], { group: '' })
  return { blocks, leaves }
}

const MARK = 'mdeck-t'
/**
 * The Markdown with marks that survive being drawn, whatever a layout does
 * with it: `<mdeck-t data-i>` around each text, and `data-mdeck-i` on each
 * component and code block. `id(kind, index)` gives a mark's value.
 */
export function withMarks(source, { blocks, leaves }, region) {
  const inserts = []
  for (const leaf of leaves) {
    inserts.push([leaf.start, `<${MARK} data-i="${region}:${leaf.index}">`], [leaf.end, `</${MARK}>`])
  }
  for (const block of blocks) {
    if (block.kind === 'diagram') inserts.push([/^:::[^\n]*/.exec(source.slice(block.start))[0].length + block.start, ` mdeck-mark=${region}:${block.index}`])
    if (block.kind === 'component') inserts.push([block.tagEnd, ` data-mdeck-i="${region}:${block.index}"`])
    // Indented code has no place for a mark: it is drawn as fenced code.
    if (block.kind === 'code' && !block.fenced) {
      const fenced = plainCode(source.slice(block.start, block.end), block).replace('\n', `text mdeck-mark=${region}:${block.index}\n`)
      inserts.push([block.start, placeCode(fenced, block.prefix), block.end])
    } else if (block.kind === 'code') {
      const info = /^[ \t]*(?:`+|~+)([^\n]*)/.exec(source.slice(block.start))
      inserts.push([block.start + info[0].length, `${info[1].trim() ? '' : 'text'} mdeck-mark=${region}:${block.index}`])
    }
  }
  let out = '', last = 0
  for (const [at, text, until = at] of inserts.sort((a, b) => a[0] - b[0])) { out += source.slice(last, at) + text; last = until }
  return out + source.slice(last)
}
