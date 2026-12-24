// The edges on the slide that can be dragged: between two columns, and at a
// picture, chart, code to scan or video. An edge is { x, y, axis, length,
// title, start }: `start()` begins a drag and gives { to, stop }, where
// `to(event)` shows the new size and says it in words, and `stop(keep)` writes
// it or puts the old one back. `reset`, if any, goes back to the default.
import { sharesOf } from '../../core/sizes.js'
import * as objects from '../objects.js'

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const snap = (value, stops, within = 1.3) => stops.find(stop => Math.abs(stop - value) <= within) ?? Math.round(value)
const isRtl = element => getComputedStyle(element).direction === 'rtl'
// Screen pixels for one of the slide's.
const scaleOf = element => element.getBoundingClientRect().width / element.offsetWidth || 1

// Styles changed while dragging, and the way back.
function styling() {
  const before = new Map()
  return {
    set(element, name, value) {
      if (!before.has(element)) before.set(element, element.getAttribute('style'))
      element.style.setProperty(name, value)
    },
    undo() { for (const [element, style] of before) { if (style == null) element.removeAttribute('style'); else element.setAttribute('style', style) } },
  }
}

/** The edges between elements that share a line; `write` gets their shares of 100, or null. */
export function betweenColumns(elements, { title = 'Drag to change the widths; double-click for the default', write }) {
  const [first] = elements
  if (elements.length < 2 || !first.offsetWidth) return []
  const boxes = elements.map(element => element.getBoundingClientRect())
  // Below each other, as in a theme for a narrow slide: nothing to drag.
  if (boxes.some((box, i) => i && Math.abs(box.top + box.height / 2 - boxes[0].top - boxes[0].height / 2) > Math.max(box.height, boxes[0].height))) return []
  const rtl = isRtl(first.parentElement)
  return elements.slice(1).map((_, i) => {
    const [left, right] = rtl ? [boxes[i + 1], boxes[i]] : [boxes[i], boxes[i + 1]]
    const top = Math.min(left.top, right.top), bottom = Math.max(left.bottom, right.bottom)
    return {
      x: (left.right + right.left) / 2, y: (top + bottom) / 2, axis: 'x', length: Math.min(64, (bottom - top) * 0.6), title,
      reset: () => write(null),
      start() {
        const styles = styling(), scale = scaleOf(first)
        // What is shared is the width without the columns' own padding.
        const paddings = elements.map(element => { const style = getComputedStyle(element); return (parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)) * scale })
        const widths = boxes.map((box, k) => Math.max(1, box.width - paddings[k]))
        const all = widths.reduce((sum, width) => sum + width, 0)
        const both = widths[i] + widths[i + 1], share = both / all * 100
        const gap = right.left - left.right
        let shares = null
        return {
          to(event) {
            const edge = rtl ? boxes[i].right - event.clientX : event.clientX - boxes[i].left
            const own = clamp((edge - gap / 2 - paddings[i]) / both * 100, 10, 90)
            const part = snap(own, [25, 33, 50, 67, 75])
            shares = elements.length === 2 ? sharesOf(part) : widths.map((width, k) => Math.max(1, Math.round(k === i ? part / 100 * share : k === i + 1 ? (100 - part) / 100 * share : width / all * 100)))
            elements.forEach((element, k) => styles.set(element, 'flex', String(shares[k])))
            return `${part} : ${100 - part}`
          },
          stop(keep) { if (keep && shares) write(shares); else styles.undo() },
        }
      },
    }
  })
}

/** The outer edge of a picture or video whose width is a share of its line. */
function widthEdge(element, line, { write, title, prepare = () => {}, centred = false, proportions = null }) {
  const box = element.getBoundingClientRect(), rtl = isRtl(line)
  if (!box.width) return []
  return [{
    x: rtl ? box.left : box.right, y: box.top + box.height / 2, axis: 'x', length: Math.min(48, box.height * 0.6), title,
    reset: () => write(null),
    start() {
      const styles = styling()
      prepare(styles)
      const style = getComputedStyle(line)
      const room = (line.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) * scaleOf(line)
      const middle = centred || /center/.test(style.justifyContent)
      const from = element.getBoundingClientRect()
      let percent = null
      return {
        to(event) {
          const width = middle ? 2 * Math.abs(event.clientX - from.left - from.width / 2) : rtl ? from.right - event.clientX : event.clientX - from.left
          percent = snap(clamp(width / room * 100, 5, 100), [25, 33, 50, 67, 75, 100])
          styles.set(element, 'width', `${percent}%`)
          // No wider than its height leaves room for.
          const now = element.getBoundingClientRect()
          if (proportions && now.width > now.height * proportions * 1.01) {
            percent = clamp(Math.floor(now.height * proportions / room * 100), 5, 100)
            styles.set(element, 'width', `${percent}%`)
          }
          return `${percent} %`
        },
        stop(keep) { if (keep && percent) write(percent); else styles.undo() },
      }
    },
  }]
}

/** An edge that sets a number of slide pixels: a height at the bottom, or a width at the side. */
function pixelEdge(element, { axis, title, least, most, show, write }) {
  const box = element.getBoundingClientRect()
  if (!box.width || !box.height) return []
  const down = axis === 'y'
  const rtl = isRtl(element)
  return [{
    x: down ? box.left + box.width / 2 : rtl ? box.left : box.right, y: down ? box.bottom : box.top + box.height / 2, axis, length: Math.min(48, (down ? box.width : box.height) * 0.6), title,
    reset: () => write(null),
    start() {
      const styles = styling(), scale = element.closest('section').getBoundingClientRect().width / element.closest('section').offsetWidth
      let size = null
      return {
        to(event) {
          const now = down ? event.clientY - box.top : rtl ? box.right - event.clientX : event.clientX - box.left
          size = clamp(Math.round(now / scale / 10) * 10, least, most)
          show(styles, size)
          return String(size)
        },
        stop(keep) { if (keep && size) write(size); else styles.undo() },
      }
    },
  }]
}

const BACK = 'Drag to change the size; double-click for its own size'

/** The edges of a paragraph of pictures; `write` gets its new text. */
export function pictureEdges(paragraph, text, write) {
  const line = paragraph.closest('p') ?? paragraph
  const elements = [...line.querySelectorAll('img, .themed-picture--inline > svg')]
  if (elements.length !== objects.picturesIn(text).length) return []
  return elements.flatMap((element, i) => {
    const drawing = element.viewBox?.baseVal
    const proportions = element.naturalWidth ? element.naturalWidth / element.naturalHeight : drawing?.width ? drawing.width / drawing.height : null
    return widthEdge(element, line, { title: BACK, proportions, prepare: styles => styles.set(line, 'width', '100%'), write: width => write(objects.setPicture(text, i, { width })) })
  })
}

/** The edges of a component that has a size, such as a chart. */
export function componentEdges(element, name, text, write) {
  const find = selector => element.matches(selector) ? element : element.querySelector(selector)
  const set = (attribute, unit = '') => value => write(objects.setAttribute(text, attribute, value && `${value}${unit}`))
  const height = (part, show) => part ? pixelEdge(part, { axis: 'y', title: BACK, least: 100, most: 1000, write: set('height'), show: (styles, size) => show(styles, size) }) : []
  if (name === 'data') { const body = find('.dataview-body--fixed'); return height(body, (styles, size) => styles.set(body, 'height', `${size}px`)) }
  if (name === 'pinpoint') { const picture = find('.pinpoint-picture'); return height(picture?.querySelector('img'), (styles, size) => styles.set(picture, '--pinpoint-height', `${size}px`)) }
  if (name === 'wordcloud') { const cloud = find('.word-cloud'); return height(cloud, (styles, size) => styles.set(cloud, 'height', `${size}px`)) }
  if (name === 'qrcode') {
    const code = find('svg.qrcode')
    return code ? pixelEdge(code, { axis: 'x', title: BACK, least: 80, most: 900, write: set('size'), show: (styles, size) => { styles.set(code, 'width', `${size}px`); styles.set(code, 'height', `${size}px`) } }) : []
  }
  if (name === 'videoplayer') { const player = find('.video-player-container'); return player ? widthEdge(player, player.parentElement, { title: BACK, centred: /auto/.test(player.style.margin), write: set('width', '%') }) : [] }
  return []
}
