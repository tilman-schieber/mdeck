// The areas of a layout over a picture of a slide: boxes to select, drag and
// pull by their edges. Places are in percent of the slide.
import { h } from 'preact'
import { useRef, useState } from 'preact/hooks'
import { dragEdge, keepOn, labelOf, snap } from '../layouts.js'

const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]
const CURSOR = (x, y) => !x ? 'ns-resize' : !y ? 'ew-resize' : x === y ? 'nwse-resize' : 'nesw-resize'

/** `onPlace(index, place, done)`: `done` once the pointer is let go. */
export function AreaOverlay({ areas, selected, margin, onSelect, onPlace }) {
  const root = useRef(null)
  const [lines, setLines] = useState([])

  const press = (event, index, edges = null) => {
    if (event.button) return
    event.preventDefault()
    event.stopPropagation()
    onSelect(index)
    root.current.querySelectorAll('.area-box')[index]?.focus({ preventScroll: true })
    const { width, height } = root.current.getBoundingClientRect()
    const from = { x: event.clientX, y: event.clientY }
    const area = areas[index], start = { x: area.x, y: area.y, width: area.width, height: area.height }
    const others = areas.filter((_, i) => i !== index)
    let place = null
    const move = event => {
      if (!place && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 3) return
      const dx = (event.clientX - from.x) / width * 100, dy = (event.clientY - from.y) / height * 100
      let next = edges ? dragEdge(start, edges, dx, dy) : keepOn({ ...start, x: start.x + dx, y: start.y + dy })
      // Shift keeps the proportions, or the direction; Alt lets go of the lines.
      if (event.shiftKey && edges?.x && edges.y) {
        const tall = next.width / start.width * start.height
        next = { ...next, height: tall, y: edges.y < 0 ? start.y + start.height - tall : start.y }
      } else if (event.shiftKey && !edges) next = Math.abs(dx * width) > Math.abs(dy * height) ? { ...next, y: start.y } : { ...next, x: start.x }
      const met = event.altKey || (event.shiftKey && edges) ? { place: next, lines: [] } : snap(next, others, { edges, margin, near: { x: 6 / width * 100, y: 6 / height * 100 } })
      place = keepOn(met.place)
      setLines(met.lines)
      onPlace(index, place, false)
    }
    const end = event => {
      for (const [name, listener] of listeners) window.removeEventListener(name, listener, true)
      setLines([])
      if (place) onPlace(index, event.type === 'pointerup' ? place : start, true)
    }
    const cancel = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); end(event) } }
    const listeners = [['pointermove', move], ['pointerup', end], ['pointercancel', end], ['keydown', cancel]]
    for (const [name, listener] of listeners) window.addEventListener(name, listener, true)
  }
  const placed = ({ x, y, width, height }) => ({ left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` })

  return <div class="area-overlay" ref={root} onPointerDown={event => { if (event.target === root.current) onSelect(null) }}>
    {areas.map((area, index) => <div key={index} class={`area-box is-${area.kind}${index === selected ? ' is-selected' : ''}${area.y < 3 ? ' is-high' : ''}`} style={placed(area)}
      role="button" tabIndex={0} aria-pressed={index === selected} aria-label={labelOf(area)} onFocus={() => onSelect(index)} onPointerDown={event => press(event, index)}>
      <span>{labelOf(area)}</span>
    </div>)}
    {areas[selected] && <div class="area-handles" style={placed(areas[selected])}>
      {HANDLES.map(([x, y]) => <i key={`${x}${y}`} data-edge={`${x},${y}`} style={{ left: `${50 + 50 * x}%`, top: `${50 + 50 * y}%`, cursor: CURSOR(x, y) }} onPointerDown={event => press(event, selected, { x, y })} />)}
    </div>}
    {lines.map(({ axis, at }) => <b key={axis} class={`area-line is-${axis}`} style={{ [axis === 'x' ? 'left' : 'top']: `${at}%` }} />)}
  </div>
}

/** A layout as a drawing of its areas. */
export function AreaSketch({ areas }) {
  return <svg class="area-sketch" viewBox="0 0 160 90" aria-hidden="true">
    {areas.map((area, index) => <rect key={index} class={`is-${area.kind}`} x={area.x * 1.6} y={area.y * 0.9} width={area.width * 1.6} height={area.height * 0.9} rx="1.5" />)}
  </svg>
}
