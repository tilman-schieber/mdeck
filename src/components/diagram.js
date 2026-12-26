// Draws a diagram (core/diagram.js) as HTML: boxes that hold ordinary text,
// so that it can be selected, read aloud and edited on the slide, with lines
// between them. Everything is worked out from the text alone, without a page.
import { DEFAULT_RATIO, UNITS, letterSize, placed, readTail, routes } from '../core/diagram.js'
import './diagram.css'

const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const number = value => Math.round(value * 100) / 100

/**
 * The parts of a list as the lexer read it: [{ html, text, items, …settings }].
 * `parse` and `inline` draw tokens. The editor's marks may stand around a text.
 */
export function itemsOf(list, { parse, inline }) {
  return list.items.map(item => {
    const [first, ...others] = item.tokens.filter(token => token.type !== 'space' && token.type !== 'checkbox')
    const words = ['text', 'paragraph'].includes(first?.type) ? first : null
    let tokens = words?.tokens ?? [], settings = {}
    const last = tokens.at(-1), tail = last?.type === 'text' ? readTail(last.raw) : null
    if (tail) {
      const kept = last.raw.slice(0, tail.index)
      settings = tail.settings
      tokens = [...tokens.slice(0, -1), ...(kept ? [{ ...last, raw: kept, text: kept }] : [])]
    }
    const below = words ? others : item.tokens
    return {
      ...settings,
      html: words ? inline(tokens) : '',
      text: tokens.filter(token => !/^<\/?mdeck-t\b/.test(token.raw)).map(token => token.raw).join(''),
      items: below.filter(token => token.type === 'list').flatMap(inner => itemsOf(inner, { parse, inline })),
      more: parse(below.filter(token => token.type !== 'list')),
    }
  })
}

const partClass = ({ color, shape }) => `${color ? ` is-${color}` : ''}${shape && shape !== 'box' ? ` is-${shape}` : ''}`
const label = item => `<div class="diagram-label">${item.html}</div>`
// What stands under a part, a line for each.
const details = ({ items, more }) => items.length || more ? `<div class="diagram-more" role="list">${items.map(item => `<div class="diagram-item is-detail${partClass(item)}" role="listitem">${label(item)}${details(item)}</div>`).join('')}${more}</div>` : ''
const step = (steps, at) => steps ? ` data-step="${at + 1}"` : ''

const DRAW = {
  process(items, { steps }) {
    const rows = Math.ceil(items.length / 5), columns = Math.ceil(items.length / rows)
    return `<div class="diagram-parts" role="list" data-columns="${columns}"${rows > 1 ? ' data-rows' : ''} style="--columns: ${columns}">${items.map((item, i) => `<div class="diagram-item${partClass(item)}" role="listitem"${step(steps, i)}><div class="diagram-box">${label(item)}${details(item)}</div></div>`).join('')}</div>`
  },
  timeline(items, { steps }) {
    return `<div class="diagram-parts" role="list" data-columns="${Math.min(9, items.length)}" style="--columns: ${items.length}">${items.map((item, i) => `<div class="diagram-item${partClass(item)}" role="listitem"${step(steps, i)}>${label(item)}<i class="diagram-dot"></i>${details(item) || '<div class="diagram-more"></div>'}</div>`).join('')}</div>`
  },
  cycle(items, { steps }) {
    const count = items.length, W = 1200, H = 640, rx = 440, ry = 246
    const at = turn => [W / 2 + rx * Math.sin(turn), H / 2 - ry * Math.cos(turn)]
    // An arrowhead half-way to the next part, along the ring.
    const heads = count < 2 ? '' : items.map((_, i) => {
      const turn = 2 * Math.PI * (i + 0.5) / count, [x, y] = at(turn)
      const angle = Math.atan2(ry * Math.sin(turn), rx * Math.cos(turn)) * 180 / Math.PI
      return `<path class="diagram-head" d="M-18 -16 20 0 -18 16 -9 0z" transform="translate(${number(x)} ${number(y)}) rotate(${number(angle)})"${step(steps, i)} />`
    }).join('')
    return `<div class="diagram-ring" role="list" data-count="${count}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><ellipse cx="${W / 2}" cy="${H / 2}" rx="${rx}" ry="${ry}" />${heads}</svg>${items.map((item, i) => {
      const [x, y] = at(2 * Math.PI * i / count)
      return `<div class="diagram-item${partClass(item)}" role="listitem" style="left: ${number(x / W * 100)}%; top: ${number(y / H * 100)}%"${step(steps, i)}><div class="diagram-box">${label(item)}${details(item)}</div></div>`
    }).join('')}</div>`
  },
  tree(items, { steps }) {
    const leaves = item => item.items.length ? item.items.reduce((sum, child) => sum + leaves(child), 0) : 1
    const all = items.reduce((sum, item) => sum + leaves(item), 0)
    let count = 0
    const node = (item, depth) => {
      // In a wide tree, the last level stands below its box instead of beside each other.
      const below = depth > 0 && all > 6 && item.items.length > 1 && item.items.every(child => !child.items.length)
      const own = step(steps, count++)
      return `<div class="diagram-item${partClass(item)}" role="listitem"${own}><div class="diagram-box">${label(item)}${item.more}</div>${item.items.length ? `<div class="diagram-branch${below ? ' is-below' : ''}" role="list">${item.items.map(child => node(child, depth + 1)).join('')}</div>` : ''}</div>`
    }
    // How many boxes stand beside each other in the end.
    const wide = item => !item.items.length ? 1 : item.items.every(child => !child.items.length) && all > 6 ? 1 : item.items.reduce((sum, child) => sum + wide(child), 0)
    const width = all > 6 ? items.reduce((sum, item) => sum + (item.items.every(child => !child.items.length) ? Math.max(1, item.items.length) : wide(item)), 0) : all
    return `<div class="diagram-roots" role="list" style="--wide: ${Math.max(1, width)}">${items.map(item => node(item, 0)).join('')}</div>`
  },
  boxes(items, { steps, ratio, arrows }) {
    const boxes = placed(items), order = new Map(boxes.map((box, i) => [box.id, i]))
    const size = letterSize({ items: boxes.map(box => ({ ...box, text: [box.text, ...box.items.map(({ text }) => text)].join('<br>') })), ratio })
    return `<div class="diagram-area" role="list" style="--letters: ${number(size / UNITS * 100)}cqw">${drawArrows({ items, arrows, ratio }, { steps, order })}${boxes.map((box, i) => `<div class="diagram-item${partClass(box)}" role="listitem" style="left: ${number(box.at[0])}%; top: ${number(box.at[1])}%; width: ${number(box.size[0])}%; height: ${number(box.size[1])}%"${step(steps, i)}><div class="diagram-box">${label(box)}${details(box)}</div></div>`).join('')}</div>`
  },
}

const HEAD = 13
/** The lines of a drawing of boxes, with their words; the editor draws them again while a box is dragged. */
export function drawArrows(drawing, { steps = false, order = null } = {}) {
  const tall = UNITS / drawing.ratio, lines = routes(drawing)
  const boxes = placed(drawing.items), nameOf = end => boxes.find(box => box.id === end)?.text || end
  // An arrow shows with the later one of its boxes.
  const later = ({ from, to }) => Math.max(...[from, to].map(name => order?.get(name) ?? order?.get(boxes.find(box => box.text === name)?.id) ?? 0))
  const drawn = lines.map(line => {
    const { points } = line
    const tip = (at, before) => { const angle = Math.atan2(at[1] - before[1], at[0] - before[0]); return { angle, at, back: [at[0] - Math.cos(angle) * HEAD * 0.8, at[1] - Math.sin(angle) * HEAD * 0.8] } }
    const last = line.end && tip(points.at(-1), points.at(-2)), first = line.start && tip(points[0], points[1])
    const path = points.map((point, i) => (last && i === points.length - 1 ? last.back : first && !i ? first.back : point).map(number).join(' '))
    const head = ({ angle, at }) => `<path class="diagram-head" d="M0 0 -${HEAD} -${HEAD * 0.52} -${HEAD} ${HEAD * 0.52}z" transform="translate(${at.map(number).join(' ')}) rotate(${number(angle * 180 / Math.PI)})" />`
    return `<g data-arrow="${line.index}"${step(steps, steps ? later(line) : 0)}><path class="diagram-press" d="M${path.join('L')}" /><path class="diagram-line${line.dashed ? ' is-dashed' : ''}" d="M${path.join('L')}" />${last ? head(last) : ''}${first ? head(first) : ''}</g>`
  }).join('')
  const words = lines.filter(line => line.label).map(line => `<div class="diagram-word" data-arrow="${line.index}" style="left: ${number(line.middle[0] / UNITS * 100)}%; top: ${number(line.middle[1] / tall * 100)}%"${step(steps, steps ? later(line) : 0)}>${escape(line.label)}</div>`).join('')
  const said = lines.map(line => `${nameOf(line.from)} ${line.start && line.end ? '↔' : line.start ? '←' : line.end ? '→' : '–'} ${nameOf(line.to)}${line.label ? `: ${line.label}` : ''}`).join('; ').replace(/<br\s*\/?>/gi, ' ')
  return `<div class="diagram-arrows"><svg viewBox="0 0 ${UNITS} ${number(tall)}"${said ? ` role="img" aria-label="${escape(said)}"` : ' aria-hidden="true"'}>${drawn}</svg>${words}</div>`
}

/** A diagram as HTML; `items` from itemsOf, `rest` what else stands in it. */
export function drawDiagram({ kind, mark, steps = false, ratio = DEFAULT_RATIO, items, arrows = [], rest = '' }) {
  const inside = items.length ? DRAW[kind](items, { steps, ratio, arrows }) : '<div class="diagram-empty"></div>'
  return `<div class="diagram diagram-${kind}"${mark ? ` data-diagram-i="${escape(mark)}"` : ''}${kind === 'boxes' ? ` style="--ratio: ${number(ratio)}; aspect-ratio: ${number(ratio)}"` : ''}>${inside}</div>\n${rest}`
}
