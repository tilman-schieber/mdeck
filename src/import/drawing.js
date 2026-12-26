// Drawings made of shapes and arrows in a PowerPoint slide, as diagrams
// (core/diagram.js). A row of steps becomes one of steps; anything else keeps
// its places as boxes and arrows. Colors and lines are the design's.
import { DIAGRAM_KINDS, readTail, writeDiagram } from '../core/diagram.js'
import { plainText } from '../core/slideMarkdown.js'

const LINES = /^(?:line|(?:straight|bent|curved)Connector\d)$/
// The way a block arrow points before it is turned: [dx, dy, heads at both ends].
const BLOCK_ARROWS = { rightArrow: [1, 0], notchedRightArrow: [1, 0], stripedRightArrow: [1, 0], leftArrow: [-1, 0], upArrow: [0, -1], downArrow: [0, 1], leftRightArrow: [1, 0, true], upDownArrow: [0, 1, true] }
const SHAPES = { ellipse: 'ellipse', flowChartConnector: 'ellipse', cloud: 'ellipse', diamond: 'diamond', flowChartDecision: 'diamond', roundRect: 'round', flowChartAlternateProcess: 'round', flowChartTerminator: 'round' }

const middle = ({ x, y, w, h }) => [x + w / 2, y + h / 2]
const isTrue = value => value === '1' || value === 'true'
const hasHead = end => !!end && (end.attrs.type ?? 'none') !== 'none'
export const geometryOf = shape => shape.child('spPr', 'prstGeom')?.attrs.prst ?? ''

/**
 * A line or a block arrow: { a, b, start, end, dashed, elbow, block, from, to },
 * from the place `a` to `b`, with the ids of the shapes it is tied to. Null for
 * any other shape. `box` is its place on the slide.
 */
export function arrowOf(shape, box) {
  const kind = geometryOf(shape), way = shape.name === 'sp' ? BLOCK_ARROWS[kind] : null
  if (!box || (shape.name !== 'cxnSp' && !way && !LINES.test(kind))) return null
  const frame = shape.child('spPr', 'xfrm')?.attrs ?? {}, line = shape.child('spPr', 'ln')
  const turn = (Number(frame.rot) || 0) / 60000 * Math.PI / 180, [cx, cy] = middle(box)
  // In the shape's own directions, then mirrored and turned as it is.
  const place = (x, y) => {
    const dx = x * box.w / 2 * (isTrue(frame.flipH) ? -1 : 1), dy = y * box.h / 2 * (isTrue(frame.flipV) ? -1 : 1)
    return [cx + dx * Math.cos(turn) - dy * Math.sin(turn), cy + dx * Math.sin(turn) + dy * Math.cos(turn)]
  }
  const [dx, dy, both] = way ?? [1, 1]
  const ties = shape.child('nvCxnSpPr', 'cNvCxnSpPr')
  return {
    a: place(-dx, -dy), b: place(dx, dy), start: way ? !!both : hasHead(line?.child('headEnd')), end: !!way || hasHead(line?.child('tailEnd')),
    dashed: !way && /dash|dot/i.test(line?.child('prstDash')?.attrs.val ?? ''), elbow: /^bent/.test(kind), block: !!way,
    from: ties?.child('stCxn')?.attrs.id, to: ties?.child('endCxn')?.attrs.id,
  }
}

/** How a shape with words is drawn: by its outline, or as words alone. */
export function boxShape(shape) {
  const props = shape.child('spPr'), bare = !['solidFill', 'gradFill', 'pattFill', 'blipFill'].some(name => props?.child(name)) && !['solidFill', 'gradFill'].some(name => props?.child('ln', name)) && !shape.child('style')
  return bare && isTrue(shape.child('nvSpPr', 'cNvSpPr')?.attrs.txBox) ? 'text' : SHAPES[geometryOf(shape)] ?? 'box'
}

const distance = ({ x, y, w, h }, [px, py]) => Math.hypot(Math.max(x - px, 0, px - x - w), Math.max(y - py, 0, py - y - h))

/** Ties each arrow to the shapes with words at its ends: `arrow.ends` is [item or null, item or null]. */
export function tieArrows({ items, arrows }, { w }) {
  const shapes = items.filter(item => item.free), byId = new Map()
  // More than anybody draws on a slide.
  if (shapes.length * arrows.length > 40000) { for (const arrow of arrows) arrow.ends = [null, null]; return }
  for (const item of shapes) byId.set(item.id, byId.has(item.id) ? null : item)
  for (const arrow of arrows) {
    const near = (point, not) => {
      const [best] = shapes.filter(item => item !== not).map(item => ({ item, far: distance(item.box, point) })).sort((a, b) => a.far - b.far || a.item.box.w * a.item.box.h - b.item.box.w * b.item.box.h)
      return best?.far <= w * (arrow.block ? 0.06 : 0.03) ? best.item : null
    }
    const first = byId.get(arrow.from) ?? near(arrow.a), second = byId.get(arrow.to) ?? near(arrow.b, first)
    arrow.ends = first === second ? [first, null] : [first, second]
    for (const item of arrow.ends) if (item) item.tied = true
  }
}

// The paragraphs and points of a text, each as one line.
const linesOf = text => text.split(/\n+/).map(line => line.replace(/^\s*(?:-|\d+\.) /, '').trim()).filter(Boolean)
// Words in braces at the end would be read as settings.
const words = text => readTail(text) ? text.replace(/\}(\s*)$/, '\\}$1') : text
const step = ([first = '', ...more]) => ({ text: words(first), items: more.map(line => ({ text: words(line), items: [] })) })
const write = diagram => writeDiagram({ steps: false, ratio: 1, arrows: [], ...diagram })
const boundsOf = boxes => {
  const x = Math.min(...boxes.map(box => box.x)), y = Math.min(...boxes.map(box => box.y))
  return { x, y, w: Math.max(...boxes.map(box => box.x + box.w)) - x, h: Math.max(...boxes.map(box => box.y + box.h)) - y }
}
const inRow = items => items.every((item, i) => !i || (item.box.x >= items[i - 1].box.x + items[i - 1].box.w * 0.7 && Math.abs(middle(item.box)[1] - middle(items[i - 1].box)[1]) < Math.min(item.box.h, items[i - 1].box.h) / 2))
const byPlace = items => [...items].sort((a, b) => a.box.x - b.box.x)

// Shapes in a row, each with an arrow to the next, or null.
function rowOfSteps(shapes, arrows) {
  const row = byPlace(shapes)
  if (row.length < 2 || row.length > 10 || !inRow(row) || arrows.length !== row.length - 1) return null
  const next = arrows.every(({ ends: [from, to], start, end, dashed }) => !dashed && start !== end && row.indexOf(end ? to : from) - row.indexOf(end ? from : to) === 1)
  return next && new Set(arrows.map(({ ends }) => Math.min(...ends.map(item => row.indexOf(item))))).size === arrows.length ? row : null
}

/**
 * Turns the drawing of a slide, if it has one, into a diagram among its items.
 * Gives { made, lost }: whether it did, and how many arrows are in no diagram.
 */
export function takeDrawing(slide, { w, h }) {
  const { items, arrows } = slide
  const heads = list => list.filter(({ start, end }) => start || end).length
  const free = items.filter(item => item.free)
  const tied = arrows.filter(({ ends }) => ends[0] && ends[1]), shapes = free.filter(item => tied.some(({ ends }) => ends.includes(item)))
  const replace = (gone, text, box) => { items.splice(0, items.length, ...items.filter(item => !gone.includes(item)), { text, wide: true, box }) }
  const isShort = item => item.text.length <= 60 && !/\n/.test(item.text)

  const chevrons = byPlace(free.filter(item => /^(?:homePlate|chevron)$/.test(item.geometry)))
  const steps = tied.length ? rowOfSteps(shapes, tied) : chevrons.length > 2 && chevrons.length <= 10 && inRow(chevrons) ? chevrons : null
  // Words at an arrow, or a second drawing beside it, need the places.
  const others = free.filter(item => !steps?.includes(item)), bounds = steps && boundsOf(steps.map(item => item.box))
  const inside = item => { const [x, y] = middle(item.box); return x > bounds.x && x < bounds.x + bounds.w && y > bounds.y && y < bounds.y + bounds.h }
  if (steps && !others.some(inside)) {
    // What stands under each step belongs to it, when each has something.
    const under = steps.map(({ box }) => others.filter(item => { const [x] = middle(item.box); return x > box.x && x < box.x + box.w && item.box.y >= box.y + box.h * 0.9 && item.box.w < box.w * 1.4 }))
    const below = under.every(list => list.length === 1) ? under.flat() : []
    replace([...steps, ...below], write({ kind: 'process', items: steps.map((item, i) => step([...linesOf(item.text), ...(below[i] ? linesOf(below[i].text) : [])])) }), boundsOf([...steps, ...below].map(item => item.box)))
    return { made: true, lost: heads(arrows) - heads(tied) }
  }

  const loose = free.filter(isShort)
  if (!tied.length && (loose.length < 6 || items.some(item => item.picture && loose.some(({ box }) => distance(item.box, middle(box)) === 0)))) return { made: false, lost: heads(arrows) }
  const around = boundsOf((tied.length ? shapes : loose).map(item => item.box)), margin = w * 0.03
  const within = ([x, y]) => x > around.x - margin && x < around.x + around.w + margin && y > around.y - margin && y < around.y + around.h + margin
  // The text in the drawing comes along, and so do arrows that point at nothing in particular.
  const members = free.filter(item => shapes.includes(item) || (isShort(item) && within(middle(item.box))))
  const drawn = arrows.filter(({ ends, a, b }) => (members.includes(ends[0]) || within(a)) && (members.includes(ends[1]) || within(b)))
  // Bare words at the middle of an arrow are the arrow's own.
  const labels = new Map()
  for (const item of members.filter(item => item.shape === 'text' && !item.tied)) {
    const [near] = drawn.filter(arrow => !labels.has(arrow)).map(arrow => ({ arrow, far: distance(item.box, [(arrow.a[0] + arrow.b[0]) / 2, (arrow.a[1] + arrow.b[1]) / 2]) })).sort((a, b) => a.far - b.far)
    if (near?.far < w * 0.03 && item.text.length <= 30) labels.set(near.arrow, item)
  }
  const boxes = members.filter(item => ![...labels.values()].includes(item))
  if (boxes.length > 40) return { made: false, lost: heads(arrows) }

  // A very flat or narrow drawing gets some air, so that its parts keep their shape.
  const all = boundsOf(boxes.map(item => item.box)), wide = Math.max(all.w, all.h * 0.5), high = Math.max(all.h, wide / 6), left = all.x - (wide - all.w) / 2, top = all.y - (high - all.h) / 2
  const percent = ([x, y]) => [(x - left) / wide * 100, (y - top) / high * 100]
  const name = item => `b${boxes.indexOf(item) + 1}`
  const end = (item, point) => boxes.includes(item) ? name(item) : percent(point).map(value => Math.round(Math.min(100, Math.max(0, value)) * 10) / 10).join(',')
  replace(members, write({
    kind: 'boxes', ratio: Math.min(6, wide / high),
    items: boxes.map(item => ({ text: linesOf(item.text).join('<br>'), items: [], id: name(item), at: percent([item.box.x, item.box.y]), size: [item.box.w / wide * 100, item.box.h / high * 100], shape: item.shape })),
    arrows: drawn.map(arrow => ({ ...arrow, from: end(arrow.ends[0], arrow.a), to: end(arrow.ends[1], arrow.b), label: labels.has(arrow) ? plainText(labels.get(arrow).text.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '')) : '' })),
  }), all)
  return { made: true, lost: heads(arrows) - heads(drawn) }
}

// ─── SmartArt ────────────────────────────────────────────────────────────

const count = items => items.reduce((sum, item) => sum + 1 + count(item.items), 0)
// The kind of diagram for a SmartArt layout, by the last part of its name.
function kindOf(layout, items) {
  const name = String(layout ?? '').split('/').at(-1), few = items.length > 1 && items.length <= 10
  if (/hierarchy|orgChart|organization/i.test(name)) return count(items) <= 20 ? 'tree' : null
  if (/timeline|^hProcess11$/i.test(name)) return few ? 'timeline' : null
  if (/cycle/i.test(name)) return few && items.length <= 8 ? 'cycle' : null
  return /process|chevron|arrow|step/i.test(name) && few ? 'process' : null
}

/** SmartArt as Markdown: a diagram where there is one like it, else a list. `items` are { text, items }. */
export function smartArt(layout, items) {
  const kind = kindOf(layout, items)
  if (DIAGRAM_KINDS.includes(kind)) {
    const safe = list => list.map(item => ({ text: words(item.text), items: safe(item.items) }))
    return { diagram: true, text: write({ kind, items: safe(items) }) }
  }
  const lines = (list, level) => list.flatMap(item => [`${'  '.repeat(level)}- ${item.text}`, ...lines(item.items, level + 1)])
  return { diagram: false, text: lines(items, 0).join('\n') }
}
