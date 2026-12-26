// Diagrams, as they are written:
//
//   :::diagram process            :::diagram boxes
//   - Idea                        - Sun {#sun at=5,20 size=22,30 round}
//     - What it is about          - Leaf {#leaf at=50,20 size=22,30 accent}
//   - Draft {accent}
//   :::                           sun -> leaf: light
//                                 :::
//
// The points of a list are its parts, and what stands under a point belongs
// to it. In `boxes`, each has a place and size in percent of the drawing, and
// the lines below the list are arrows. This module reads and writes that text;
// components/diagram.js draws it. It knows nothing of the page.

export const DIAGRAM_KINDS = ['process', 'timeline', 'cycle', 'tree', 'boxes']
export const BOX_SHAPES = ['box', 'round', 'ellipse', 'diamond', 'text']
export const BOX_COLORS = ['accent', 'accent-2', 'accent-3']
/** Width by height of a drawing of boxes, unless it says so itself. */
export const DEFAULT_RATIO = 2.4

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const round = value => Math.round(value * 10) / 10
const pair = text => /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(text)?.slice(1).map(Number) ?? null

/** What stands after `:::diagram`: { kind, steps, ratio }, or null for no diagram. */
export function readHeader(argument) {
  const [kind, ...words] = argument.trim().split(/\s+/)
  if (!DIAGRAM_KINDS.includes(kind)) return null
  const ratio = Number(words.find(word => word.startsWith('ratio='))?.slice(6))
  return { kind, steps: words.includes('steps'), ratio: ratio > 0 ? clamp(ratio, 0.5, 6) : DEFAULT_RATIO }
}
const headerText = ({ kind, steps, ratio }) => `:::diagram ${kind}${steps ? ' steps' : ''}${kind === 'boxes' && round(ratio) !== DEFAULT_RATIO ? ` ratio=${round(ratio)}` : ''}`

// ─── Settings of a part ──────────────────────────────────────────────────

const TAIL = /[ \t]*\{([^{}\n]*)\}[ \t]*$/

/** The settings in braces that end a part's text: { index, raw, settings }, or null when there are none. */
export function readTail(text) {
  const found = TAIL.exec(text)
  if (!found) return null
  const settings = {}
  for (const word of found[1].trim().split(/\s+/).filter(Boolean)) {
    const [, name, value] = /^(at|size)=(.*)$/.exec(word) ?? []
    if (name && pair(value)) settings[name] = pair(value)
    else if (/^#[\p{L}\p{N}_-]+$/u.test(word)) settings.id = word.slice(1)
    else if (BOX_SHAPES.includes(word)) settings.shape = word
    else if (BOX_COLORS.includes(word)) settings.color = word
    else return null // no settings but text in braces
  }
  return Object.keys(settings).length ? { index: found.index, raw: found[0], settings } : null
}
function tailText({ id, at, size, shape, color }) {
  const words = [id && `#${id}`, at && `at=${at.map(round).join(',')}`, size && `size=${size.map(round).join(',')}`, shape && shape !== 'box' && shape, color].filter(Boolean)
  return words.length ? ` {${words.join(' ')}}` : ''
}

// ─── Arrows ──────────────────────────────────────────────────────────────

const ARROW = /^[ \t]*(\S(?:[^{}\n]*?\S)?)[ \t]+(<->|->|<-|--)[ \t]+(\S[^:{}\n]*?)[ \t]*(?::[ \t]*([^{}\n]*?))?[ \t]*(?:\{([^{}\n]*)\})?[ \t]*$/

/** A line such as `sun -> leaf: light {dashed}`: { from, to, start, end, label, dashed, elbow }; `start` and `end` say where it has a head. */
export function readArrow(line) {
  if (/^[ \t]*(?:[-*+]|\d+[.)])[ \t]/.test(line)) return null
  const found = ARROW.exec(line)
  if (!found) return null
  const [, from, mark, to, label = '', flags = ''] = found
  const words = flags.split(/\s+/).filter(Boolean)
  if (words.some(word => !['dashed', 'elbow'].includes(word))) return null
  return { from, to, start: mark.startsWith('<'), end: mark.endsWith('>'), label, dashed: words.includes('dashed'), elbow: words.includes('elbow') }
}
export function arrowText({ from, to, start, end, label, dashed, elbow }) {
  const flags = [dashed && 'dashed', elbow && 'elbow'].filter(Boolean)
  const words = String(label ?? '').replace(/[{}\n]/g, ' ').trim()
  return `${from} ${start ? '<' : ''}-${start || end ? '' : '-'}${end ? '>' : ''} ${to}${words ? `: ${words}` : ''}${flags.length ? ` {${flags.join(' ')}}` : ''}`
}

/** The text without its arrows, and the arrows: { list, arrows }. */
export function splitArrows(body) {
  const arrows = [], list = []
  for (const line of body.split('\n')) { const arrow = readArrow(line); if (arrow) arrows.push(arrow); else list.push(line) }
  return { list: list.join('\n'), arrows }
}

// ─── The whole ───────────────────────────────────────────────────────────

const ITEM = /^([ \t]*)(?:[-*+]|\d+[.)])(?:[ \t]+(.*))?$/

/**
 * A diagram as forms see it: { kind, steps, ratio, items, arrows, rest }, or
 * null. An item is { text, items, …settings }; `rest` are lines that are
 * neither, which are kept below the list.
 */
export function readDiagram(text) {
  const lines = text.replace(/\s+$/, '').split('\n')
  const header = readHeader(/^:::[ \t]*diagram\b(.*)$/.exec(lines[0])?.[1] ?? '')
  if (!header || !/^:::[ \t]*$/.test(lines.at(-1))) return null
  const items = [], arrows = [], rest = [], open = []
  for (const line of lines.slice(1, -1)) {
    if (!line.trim()) continue
    const arrow = header.kind === 'boxes' && readArrow(line)
    if (arrow) { arrows.push(arrow); continue }
    const found = ITEM.exec(line)
    if (found) {
      const indent = found[1].replace(/\t/g, '    ').length
      while (open.length && open.at(-1).indent >= indent) open.pop()
      const own = (found[2] ?? '').trim(), tail = readTail(own)
      const item = { text: tail ? own.slice(0, tail.index) : own, items: [], ...tail?.settings }
      ;(open.at(-1)?.item.items ?? items).push(item)
      open.push({ indent, item })
    } else if (open.length && /^[ \t]/.test(line)) {
      // The text of a point goes on in the next line.
      const { item } = open.at(-1)
      const whole = `${item.text} ${line.trim()}`, tail = readTail(whole)
      item.text = tail ? whole.slice(0, tail.index) : whole
      Object.assign(item, tail?.settings)
    } else rest.push(line)
  }
  return { ...header, items, arrows, rest }
}

export function writeDiagram(diagram) {
  const lines = (items, depth) => items.flatMap(item => [`${'  '.repeat(depth)}- ${item.text.replace(/\s*\n\s*/g, ' ')}${tailText(item)}`.replace(/- +(?=\{)/, '- '), ...lines(item.items ?? [], depth + 1)])
  return [headerText(diagram), ...lines(diagram.items, 0), ...(diagram.rest?.length ? ['', ...diagram.rest] : []), ...(diagram.kind === 'boxes' && diagram.arrows?.length ? ['', ...diagram.arrows.map(arrowText)] : []), ':::'].join('\n')
}

// ─── Boxes and arrows ────────────────────────────────────────────────────

const plain = text => text.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/[*_`\\]/g, '').replace(/\s+/g, ' ').trim()

/** Every box with a place, a size and an id; those without a place stand in rows. */
export function placed(items) {
  const taken = new Set(items.map(item => item.id).filter(Boolean))
  const columns = items.length > 5 ? Math.ceil(items.length / Math.ceil(items.length / 4)) : Math.max(1, items.length)
  const rows = Math.ceil(items.length / columns)
  return items.map((item, i) => {
    const step = 100 / columns, width = Math.min(26, step * 0.68), tall = Math.min(34, 100 / rows * 0.62)
    const size = (item.size ?? [width, tall]).map(value => clamp(value, 1, 100))
    const at = item.at ?? [(i % columns + 0.5) * step - size[0] / 2, (Math.floor(i / columns) + 0.5) * 100 / rows - size[1] / 2]
    let { id } = item
    if (!id) { id = freeId(taken); taken.add(id) }
    return { ...item, id, named: !!item.id, size, at, shape: item.shape ?? 'box' }
  })
}
/** A short name no box has: a, b, … z, a2, … */
export function freeId(taken) {
  const names = new Set(taken)
  for (let n = 0; ; n++) {
    const id = String.fromCharCode(97 + n % 26) + (n < 26 ? '' : Math.floor(n / 26) + 1)
    if (!names.has(id)) return id
  }
}

/** The box an arrow's end names, by its id or by its words; or a place [x, y]; or null. */
export function endOf(boxes, name) {
  const point = pair(name.replace(/\s/g, ''))
  if (point) return point
  const words = plain(name).toLowerCase()
  return boxes.find(box => box.named && box.id === name) ?? boxes.find(box => plain(box.text).toLowerCase() === words) ?? boxes.find(box => box.id === name) ?? null
}

/**
 * The drawing with ids for all its boxes and arrows that go by them, so that
 * a box can get other words without losing its arrows.
 */
export function named(diagram) {
  if (diagram.kind !== 'boxes') return diagram
  const boxes = placed(diagram.items)
  const goal = name => { const end = endOf(boxes, name); return Array.isArray(end) || !end ? name : end.id }
  return { ...diagram, items: boxes.map(({ named: _, ...box }) => box), arrows: diagram.arrows.map(arrow => ({ ...arrow, from: goal(arrow.from), to: goal(arrow.to) })) }
}

/** The drawing without one of its boxes and the arrows at it. */
export function withoutBox(diagram, index) {
  const all = named(diagram), { id } = all.items[index]
  return { ...all, items: all.items.filter((_, i) => i !== index), arrows: all.arrows.filter(({ from, to }) => from !== id && to !== id) }
}

/** … with one more, where there is room for it: right of, below, left of or above `beside`, else anywhere. */
export function withBox(diagram, box = {}, beside = null) {
  const all = named(diagram), near = all.items[beside]
  const size = box.size ?? near?.size ?? all.items.at(-1)?.size ?? [22, 28]
  const free = ([x, y]) => x >= 0 && y >= 0 && x + size[0] <= 100 && y + size[1] <= 100 && all.items.every(({ at, size: its }) => x + size[0] <= at[0] - 1 || at[0] + its[0] <= x - 1 || y + size[1] <= at[1] - 1 || at[1] + its[1] <= y - 1)
  const tries = near ? [[near.at[0] + near.size[0] + 10, near.at[1]], [near.at[0], near.at[1] + near.size[1] + 14], [near.at[0] - size[0] - 10, near.at[1]], [near.at[0], near.at[1] - size[1] - 14]] : []
  for (let y = 4; y <= 96; y += 8) for (let x = 2; x <= 98; x += 4) tries.push([x, y])
  const at = tries.find(free) ?? [clamp((near?.at[0] ?? 30) + 5, 0, 100 - size[0]), clamp((near?.at[1] ?? 30) + 8, 0, 100 - size[1])]
  const id = freeId(all.items.map(item => item.id))
  return { ...all, items: [...all.items, { text: 'Text', items: [], shape: near?.shape, ...box, id, at, size }] }
}

/** … as another kind. The points stay; the arrows of a drawing only where it is one. */
export function asKind(diagram, kind) {
  if (kind === diagram.kind) return diagram
  const items = kind === 'boxes' ? diagram.items : diagram.items.map(({ at, size, shape, id, ...item }) => item)
  const next = { ...diagram, kind, items, arrows: [], ratio: DEFAULT_RATIO }
  if (kind !== 'boxes') return next
  // Boxes have no points of their own below them: their words come along.
  const flat = []
  const add = (item, parent) => {
    const below = diagram.kind === 'tree' ? [] : item.items
    flat.push({ ...item, text: [item.text, ...below.map(({ text }) => text)].filter(Boolean).join('<br>'), items: [], parent })
    const own = flat.length - 1
    if (diagram.kind === 'tree') for (const child of item.items) add(child, own)
  }
  for (const item of diagram.items) add(item, null)
  // Where they stood: a tree by its levels, a cycle in a ring, else in a row.
  if (diagram.kind === 'tree') treePlaces(diagram.items, flat)
  if (diagram.kind === 'cycle') flat.forEach((item, i) => { const turn = 2 * Math.PI * i / flat.length, size = [22, 22]; Object.assign(item, { size, at: [50 + 38 * Math.sin(turn) - 11, 50 - 38 * Math.cos(turn) - 11] }) })
  const ids = placed(flat).map(({ id }) => id)
  const line = (from, to, more = {}) => ({ from, to, start: false, end: true, label: '', dashed: false, elbow: false, ...more })
  const arrows = diagram.kind === 'tree' ? flat.flatMap((item, i) => item.parent == null ? [] : [line(ids[item.parent], ids[i], { end: false, elbow: true })])
    : ids.slice(1).map((id, i) => line(ids[i], id)).concat(diagram.kind === 'cycle' && ids.length > 2 ? [line(ids.at(-1), ids[0])] : [])
  return named({ ...next, items: flat.map(({ parent, ...item }) => item), arrows })
}
function treePlaces(roots, flat) {
  const leaves = item => item.items.length ? item.items.reduce((sum, child) => sum + leaves(child), 0) : 1
  const depth = item => 1 + Math.max(0, ...item.items.map(depth))
  const all = roots.reduce((sum, root) => sum + leaves(root), 0), levels = Math.max(...roots.map(depth))
  const width = Math.min(24, 100 / all * 0.86), tall = Math.min(26, 100 / levels * 0.6)
  let index = 0
  const put = (item, from, level) => {
    const own = leaves(item)
    Object.assign(flat[index++], { size: [width, tall], at: [(from + own / 2) * 100 / all - width / 2, levels > 1 ? level * (100 - tall) / (levels - 1) : 50 - tall / 2] })
    let at = from
    for (const child of item.items) { put(child, at, level + 1); at += leaves(child) }
  }
  let at = 0
  for (const root of roots) { put(root, at, 0); at += leaves(root) }
}

// ─── Where the lines run ─────────────────────────────────────────────────

/** A drawing is this many units wide; its lines and letters are sized in them. */
export const UNITS = 1000
const GAP = 5

// The box's middle and half its size, in units.
const inUnits = ({ at, size, shape }, tall) => { const w = size[0] * UNITS / 200, h = size[1] * tall / 200; return { x: at[0] * UNITS / 100 + w, y: at[1] * tall / 100 + h, w, h, shape } }

// How far from the middle of a box its edge is in the direction [dx, dy].
function reach({ w, h, shape }, dx, dy) {
  if (shape === 'ellipse') return 1 / Math.hypot(dx / w, dy / h)
  if (shape === 'diamond') return 1 / (Math.abs(dx) / w + Math.abs(dy) / h)
  return Math.min(dx ? w / Math.abs(dx) : Infinity, dy ? h / Math.abs(dy) : Infinity)
}

/**
 * The arrows of a drawing as lines: [{ index, points: [[x, y], …], start, end,
 * dashed, label, middle }], in units. Those whose ends are unknown, or that
 * would be hidden, are left out.
 */
export function routes({ items, arrows, ratio }) {
  const tall = UNITS / ratio, boxes = placed(items)
  const known = arrows.map((arrow, index) => ({ ...arrow, index, a: endOf(boxes, arrow.from), b: endOf(boxes, arrow.to) })).filter(({ a, b }) => a && b && a !== b)
  const twice = ({ a, b }) => known.some(other => other.a === b && other.b === a)
  return known.flatMap(({ a, b, ...arrow }) => {
    const place = end => Array.isArray(end) ? { x: end[0] * UNITS / 100, y: end[1] * tall / 100, point: true } : inUnits(end, tall)
    const from = place(a), to = place(b)
    let points
    if (arrow.elbow) points = elbow(from, to)
    else {
      const length = Math.hypot(to.x - from.x, to.y - from.y)
      if (!length) return []
      const dx = (to.x - from.x) / length, dy = (to.y - from.y) / length
      // Two arrows between the same boxes run beside each other.
      const aside = twice({ a, b }) ? 11 : 0
      const begin = from.point ? 0 : reach(from, dx, dy) + GAP, end = length - (to.point ? 0 : reach(to, dx, dy) + GAP)
      if (end - begin < 6) return []
      points = [begin, end].map(at => [from.x + dx * at - dy * aside, from.y + dy * at + dx * aside])
    }
    return points ? [{ ...arrow, points, middle: middleOf(points) }] : []
  })
}

// Out of one side, across half-way, and into the other box.
function elbow(from, to) {
  const half = end => end.point ? { w: 0, h: 0 } : { w: end.w + GAP, h: end.h + GAP }
  const a = half(from), b = half(to), dx = to.x - from.x, dy = to.y - from.y
  const across = Math.abs(dx) - a.w - b.w, down = Math.abs(dy) - a.h - b.h
  if (across <= 6 && down <= 6) return null
  // Down or up where there is room for it: a line out of the side meets those beside the box.
  if (down * 1.5 >= across || across <= 6) {
    const side = Math.sign(dy), y1 = from.y + side * a.h, y2 = to.y - side * b.h, middle = (y1 + y2) / 2
    return Math.abs(dx) < 1 ? [[from.x, y1], [to.x, y2]] : [[from.x, y1], [from.x, middle], [to.x, middle], [to.x, y2]]
  }
  const side = Math.sign(dx), x1 = from.x + side * a.w, x2 = to.x - side * b.w, middle = (x1 + x2) / 2
  return Math.abs(dy) < 1 ? [[x1, from.y], [x2, to.y]] : [[x1, from.y], [middle, from.y], [middle, to.y], [x2, to.y]]
}
function middleOf(points) {
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]))
  let left = lengths.reduce((sum, length) => sum + length, 0) / 2
  for (const [i, length] of lengths.entries()) {
    if (left <= length) { const share = length ? left / length : 0; return points[i].map((value, k) => value + (points[i + 1][k] - value) * share) }
    left -= length
  }
  return points.at(-1)
}

/** The size of the letters in a drawing, in units: the largest at which every box holds its words. */
export function letterSize({ items, ratio }, { most = 20, least = 9 } = {}) {
  const tall = UNITS / ratio
  const fits = (words, w, h, size) => {
    const inLine = Math.max(1, w / (size * 0.54))
    if (Math.max(...words.flatMap(line => line.split(' ')).map(word => word.length)) > inLine) return false
    let lines = 0
    for (const line of words) { lines++; let at = 0; for (const { length } of line.split(' ')) { if (at && at + 1 + length > inLine) { lines++; at = length } else at += (at ? 1 : 0) + length } }
    return lines * size * 1.25 <= h
  }
  let size = most
  for (const { text, size: [width, height], shape } of placed(items)) {
    const words = text.split(/<br\s*\/?>/i).map(plain).filter(Boolean)
    if (!words.length) continue
    const share = shape === 'ellipse' ? 0.72 : shape === 'diamond' ? 0.56 : 1
    const w = (width * UNITS / 100 - 16) * share, h = (height * tall / 100 - 10) * share
    while (size > least && !fits(words, w, h, size)) size -= 0.5
  }
  return size
}

// ─── What is wrong with one ──────────────────────────────────────────────

/** Problems in what stands between `:::diagram …` and `:::`, for `mdeck check`. */
export function diagramProblems(argument, body) {
  const kind = argument.trim().split(/\s+/)[0]
  if (!DIAGRAM_KINDS.includes(kind)) return [`Unknown kind of diagram${kind ? ` "${kind}"` : ''}; write one of ${DIAGRAM_KINDS.join(', ')} after :::diagram. It shows as a plain callout`]
  const diagram = readDiagram(`:::diagram ${argument.trim()}\n${body.replace(/\r\n?/g, '\n').trimEnd()}\n:::`)
  if (!diagram.items.length) return ['The diagram is empty; write its parts as a list']
  if (kind !== 'boxes') return []
  const boxes = placed(diagram.items), ids = boxes.filter(box => box.named).map(box => box.id)
  return [
    ...[...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].map(id => `Two boxes of the diagram are called #${id}`),
    ...[...new Set(diagram.arrows.flatMap(({ from, to }) => [from, to]).filter(name => !endOf(boxes, name)))].map(name => `An arrow of the diagram names "${name}", but no box has that name or those words`),
  ]
}
