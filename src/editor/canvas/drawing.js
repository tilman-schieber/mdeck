// Boxes and arrows on the slide (`:::diagram boxes`), as they are moved, sized
// and connected with the pointer. Each drag is { to(event), stop(keep) }, like
// those of resize.js: `to` shows the new state and may say it in words, `stop`
// hands the changed diagram to `write` or puts the old one back. The diagram
// itself is changed as text, in core/diagram.js.
import { freeId, named, readDiagram } from '../../core/diagram.js'
import { drawArrows } from '../../components/diagram.js'

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const round = value => Math.round(value * 10) / 10

/** The boxes of a drawing as they stand on the slide, in order. */
export const boxElements = element => [...element.querySelectorAll('.diagram-area > .diagram-item')]

/** The drags of one drawing: its text, its element, and `write(diagram, { item, arrow })`. */
export function drawingDrags(element, text, write) {
  const area = element.querySelector('.diagram-area'), diagram = named(readDiagram(text)), elements = boxElements(element)
  const box = area.getBoundingClientRect()
  const at = event => [clamp((event.clientX - box.left) / box.width * 100, 0, 100), clamp((event.clientY - box.top) / box.height * 100, 0, 100)]
  const show = next => {
    area.querySelector('.diagram-arrows').outerHTML = drawArrows(next)
    next.items.forEach(({ at: [x, y], size: [w, h] }, i) => Object.assign(elements[i].style, { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }))
  }
  const withItem = (index, change) => ({ ...diagram, items: diagram.items.map((item, i) => i === index ? { ...item, ...change } : item) })
  const drag = (change, done) => {
    let next = null
    return {
      to(event) { const result = change(event); next = result.diagram; show(next); return result.said ?? null },
      stop(keep) { if (keep && next) done(next); else show(diagram) },
    }
  }
  // The edges and middles of the other boxes, which a moved one keeps to when it is near.
  const lines = (index, axis) => [0, 50, 100, ...diagram.items.flatMap((item, i) => i === index ? [] : [item.at[axis], item.at[axis] + item.size[axis] / 2, item.at[axis] + item.size[axis]])]
  const near = (value, stops, within) => stops.map(stop => stop - value).filter(by => Math.abs(by) <= within).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
  const within = [0.9, 0.9 * box.width / box.height]
  const boxAt = ([x, y], but) => diagram.items.findLastIndex((item, i) => i !== but && x >= item.at[0] && y >= item.at[1] && x <= item.at[0] + item.size[0] && y <= item.at[1] + item.size[1])

  return {
    diagram,
    move(index, down) {
      const { at: from, size } = diagram.items[index], start = [down.clientX, down.clientY]
      return drag(event => {
        const place = [0, 1].map(axis => {
          const moved = from[axis] + ([event.clientX, event.clientY][axis] - start[axis]) / [box.width, box.height][axis] * 100
          const by = event.altKey ? undefined : [0, size[axis] / 2, size[axis]].map(part => near(moved + part, lines(index, axis), within[axis])).filter(value => value != null).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
          return round(clamp(moved + (by ?? 0), 0, 100 - size[axis]))
        })
        return { diagram: withItem(index, { at: place }) }
      }, next => write(next, { item: index }))
    },
    size(index) {
      const { at: from } = diagram.items[index]
      return drag(event => {
        const size = at(event).map((edge, axis) => round(clamp(edge + (near(edge, lines(index, axis), within[axis]) ?? 0) - from[axis], 5, 100 - from[axis])))
        return { diagram: withItem(index, { size }), said: size.map(Math.round).join(' × ') }
      }, next => write(next, { item: index }))
    },
    // From a box to another, or to a free place, where a new box begins.
    connect(index) {
      const { id, size } = diagram.items[index]
      const arrow = to => ({ from: id, to, start: false, end: true, label: '', dashed: false, elbow: false })
      let goal = null, place = null
      return {
        to(event) {
          place = at(event)
          goal = boxAt(place, index)
          elements.forEach((element, i) => element.toggleAttribute('data-goal', i === goal))
          show({ ...diagram, arrows: [...diagram.arrows, arrow(goal >= 0 ? diagram.items[goal].id : place.map(round).join(','))] })
          return goal >= 0 ? 'Arrow to this box' : 'Arrow to a new box'
        },
        stop(keep) {
          elements.forEach(element => element.removeAttribute('data-goal'))
          if (!keep || !place || boxAt(place, -1) === index) return show(diagram)
          if (goal >= 0) return write(connected(diagram, index, goal), { arrow: connected(diagram, index, goal).arrows.length - 1 })
          const added = { text: 'Text', items: [], id: freeId(diagram.items.map(item => item.id)), size, at: place.map((value, axis) => round(clamp(value - size[axis] / 2, 0, 100 - size[axis]))) }
          write({ ...diagram, items: [...diagram.items, added], arrows: [...diagram.arrows, arrow(added.id)] }, { item: diagram.items.length, edit: true })
        },
      }
    },
  }
}

/** The drawing with an arrow from one box to another. */
export function connected(diagram, from, to) {
  const all = named(diagram)
  return { ...all, arrows: [...all.arrows, { from: all.items[from].id, to: all.items[to].id, start: false, end: true, label: '', dashed: false, elbow: false }] }
}
