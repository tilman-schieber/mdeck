// A text on the slide while it is edited: cells (inline.js) as elements, and
// the elements read back as cells, with the selection counted in cells.
import { eachRun } from './inline.js'

const TAGS = { strong: 'strong', em: 'em', del: 's', code: 'code', link: 'a' }
const TYPES = { STRONG: ['strong', '**'], B: ['strong', '**'], EM: ['em', '*'], I: ['em', '*'], DEL: ['del', '~~'], S: ['del', '~~'], STRIKE: ['del', '~~'] }

/** `atomHtml(raw)` draws a formula, a citation …. */
export function createRichText({ atomHtml }) {
  // What the elements stand for: their `data-m` and `data-c` count in here.
  const marks = [], cells = []

  function markElement(mark) {
    let element
    if (mark.type === 'tag') {
      const template = document.createElement('template')
      template.innerHTML = mark.key + mark.close
      element = template.content.firstElementChild ?? document.createElement('span')
    } else element = document.createElement(TAGS[mark.type])
    if (mark.type === 'link') element.href = mark.href
    element.dataset.m = marks.push(mark) - 1
    return element
  }
  function atomElement(cell) {
    const element = /^<br\b/i.test(cell.raw) ? document.createElement('br') : document.createElement('span')
    if (element.localName === 'span') {
      element.contentEditable = 'false'
      element.className = 'mdeck-atom'
      element.innerHTML = atomHtml(cell.raw)
    }
    element.dataset.c = cells.push(cell) - 1
    return element
  }

  function draw(list) {
    const fragment = document.createDocumentFragment()
    let into = fragment, text = null
    const put = char => { if (!text) into.append(text = document.createTextNode('')); text.data += char }
    eachRun(list, {
      open(mark) { const element = markElement(mark); into.append(element); into = element; text = null },
      close() { into = into.parentNode; text = null },
      char(cell) {
        if (!cell.raw) return put(cell.char)
        const element = document.createElement('span')
        element.dataset.c = cells.push(cell) - 1
        element.textContent = cell.char
        into.append(element)
        text = null
      },
      atom(cell) { into.append(atomElement(cell)); text = null },
    })
    // A line break at the end shows only with something after it.
    if (list.at(-1)?.atom && /^<br\b/i.test(list.at(-1).raw)) fragment.append(document.createElement('br'))
    return fragment
  }

  function read(root, { hardSpaces = false } = {}) {
    const result = []
    const walk = (node, active) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          for (const char of child.data.split('')) result.push({ char: char === '\u00a0' && !hardSpaces ? ' ' : char, marks: active })
          continue
        }
        if (child.nodeType !== 1) continue
        const kept = child.dataset.c != null && cells[child.dataset.c]
        if (kept && (kept.atom || child.textContent === kept.char)) { result.push({ ...kept, marks: active }); continue }
        if (child.localName === 'br') {
          // The browser's own, which keeps an empty line open.
          if (child.dataset.new != null) result.push({ atom: true, raw: '<br>', marks: active })
          continue
        }
        const mark = child.dataset.m != null ? marks[child.dataset.m] : TYPES[child.tagName] && { type: TYPES[child.tagName][0], key: TYPES[child.tagName][1] }
        walk(child, mark ? [...active, mark] : active)
      }
    }
    walk(root, [])
    return result
  }

  // How many cells stand before a place in the text.
  function offsetOf(root, node, offset) {
    const range = document.createRange()
    range.selectNodeContents(root)
    try { range.setEnd(node, offset) } catch { return 0 }
    return read(range.cloneContents()).length
  }
  function selection(root) {
    const current = document.getSelection()
    if (!current.rangeCount || !root.contains(current.anchorNode)) return null
    const range = current.getRangeAt(0)
    return { from: offsetOf(root, range.startContainer, range.startOffset), to: offsetOf(root, range.endContainer, range.endOffset) }
  }
  function placeOf(root, wanted) {
    let left = wanted
    const walk = node => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) { if (left <= child.length) return [child, left]; left -= child.length; continue }
        if (child.nodeType !== 1) continue
        const kept = child.dataset.c != null && cells[child.dataset.c]
        if (kept?.atom || child.localName === 'br') {
          const at = [...node.childNodes].indexOf(child)
          if (!left) return [node, at]
          if (kept?.atom || child.dataset.new != null) left--
          if (!left && !(child.nextSibling?.nodeType === 3)) return [node, at + 1]
          continue
        }
        const found = walk(child)
        if (found) return found
      }
      return null
    }
    return walk(root) ?? [root, root.childNodes.length]
  }
  function select(root, from, to = from) {
    const range = document.createRange()
    range.setStart(...placeOf(root, from))
    range.setEnd(...placeOf(root, to))
    const current = document.getSelection()
    current.removeAllRanges()
    current.addRange(range)
  }
  const indexOf = (root, element) => offsetOf(root, element.parentNode, [...element.parentNode.childNodes].indexOf(element))
  return { draw, read, selection, select, indexOf }
}
