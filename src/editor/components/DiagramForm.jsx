import { h } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { asKind, DEFAULT_RATIO, named, readDiagram, withBox, withoutBox, writeDiagram } from '../../core/diagram.js'
import { Field, Fold, TextArea } from './Field.jsx'
import { Check, Choices } from './Choices.jsx'
import { pictures } from './choicePictures.jsx'

// The form of a diagram: its kind, its points, and the look of the one that is
// selected on the slide (`part`), or the arrow (`arrow`). What is written here
// can be written on the slide just as well.

const KINDS = [
  { id: 'process', title: 'Steps', picture: pictures.process }, { id: 'timeline', title: 'Timeline', picture: pictures.timeline }, { id: 'cycle', title: 'Cycle', picture: pictures.cycle },
  { id: 'tree', title: 'Tree', picture: pictures.tree }, { id: 'boxes', title: 'Boxes and arrows', picture: pictures.boxes },
]
const NAMES = { process: ['Step', 'Text below it'], timeline: ['Date', 'What happened'], cycle: ['Step', 'Text below it'], tree: ['Box', ''], boxes: ['Box', ''] }
const COLORS = [['', 'Plain'], ['accent', 'Filled'], ['accent-2', 'Second'], ['accent-3', 'Third']]
const SHAPES = [['box', 'Box', 'shapeBox'], ['round', 'Round', 'shapeRound'], ['ellipse', 'Ellipse', 'shapeEllipse'], ['diamond', 'Diamond', 'shapeDiamond'], ['text', 'Only text', 'shapeText']]
const RATIOS = [[3.4, 'Low'], [DEFAULT_RATIO, 'Normal'], [1.8, 'Tall']]

export function DiagramForm({ text, write, part, arrow, page }) {
  const diagram = readDiagram(text)
  if (!diagram) return <p class="hint-text">This diagram is not complete. Look at it under Slide as Markdown.</p>
  const put = (next, group) => write(writeDiagram({ ...diagram, ...next }), group)
  const Parts = diagram.kind === 'boxes' ? BoxesForm : diagram.kind === 'tree' ? TreeForm : PointsForm
  const selected = diagram.items[part]
  return <>
    <Choices label="Kind" options={KINDS} value={diagram.kind} onChange={kind => write(writeDiagram(asKind(diagram, kind)))} />
    {diagram.kind !== 'boxes' && <Parts diagram={diagram} put={put} />}
    {selected && !['tree', 'boxes'].includes(diagram.kind) && <Look diagram={diagram} index={part} put={put} page={page} />}
    {diagram.kind === 'boxes' && <Parts diagram={diagram} put={put} part={part} arrow={arrow} write={write} page={page} />}
    <Check label="One at a time while presenting" checked={diagram.steps} onChange={steps => put({ steps })} />
  </>
}

const changed = (items, index, change) => items.map((item, i) => i === index ? { ...item, ...change } : item)

// The colors a box can have on this slide, mixed as in components/diagram.css.
function useColors(page) {
  const [colors, setColors] = useState({})
  useEffect(() => {
    const slide = page?.querySelector('[data-deck-active]')
    if (!slide) return
    const style = page.defaultView.getComputedStyle(slide), of = name => style.getPropertyValue(name).trim()
    const paper = of('--surface') || of('--bg')
    setColors({ '': [`color-mix(in oklab, ${of('--accent')} 9%, ${paper})`, `color-mix(in oklab, ${of('--accent')} 45%, ${paper})`], accent: [of('--accent'), of('--accent')],
      ...Object.fromEntries(['accent-2', 'accent-3'].map(name => [name, [`color-mix(in oklab, ${of(`--${name}`)} 20%, ${paper})`, of(`--${name}`)]])) })
  }, [page])
  return colors
}

function Look({ diagram, index, put, page }) {
  const colors = useColors(page)
  const item = diagram.items[index], set = change => put({ items: changed(diagram.items, index, change) })
  const name = NAMES[diagram.kind][0]
  return <>
    {diagram.kind === 'boxes' && <Choices label="Shape of the selected box" value={item.shape ?? 'box'} onChange={shape => set({ shape })} options={SHAPES.map(([id, title, picture]) => ({ id, title, picture: pictures[picture] }))} />}
    <Choices label={`Color of the selected ${name.toLowerCase()}`} columns={4} value={item.color ?? ''} onChange={color => set({ color: color || undefined })} options={COLORS.map(([id, title]) => ({ id, title, picture: colors[id] && <span class="choice-color" style={{ background: colors[id][0], borderColor: colors[id][1] }} aria-hidden="true" /> }))} />
  </>
}

// Points one below the other, each with the lines under it, and an empty one
// at the end that is only here until something is written in it.
function PointsForm({ diagram, put }) {
  const [name, below] = NAMES[diagram.kind]
  const blank = { text: '', items: [] }
  const [rows, setRows] = useState(() => [...diagram.items, blank])
  const key = items => JSON.stringify(items.filter(item => item.text.trim() || item.items.length).map(item => ({ ...item, text: item.text.trim(), items: item.items.filter(({ text }) => text.trim()) })))
  // At once: the next letter may come before an effect.
  useLayoutEffect(() => { if (key(diagram.items) !== key(rows)) setRows([...diagram.items, blank]) }, [key(diagram.items)])
  const change = next => {
    if (next.at(-1)?.text !== '' || next.at(-1).items.length) next = [...next, blank]
    setRows(next)
    put({ items: next.filter(item => item.text.trim() || item.items.length).map(item => ({ ...item, items: item.items.filter(({ text }) => text.trim()) })) }, 'points')
  }
  const move = (from, to) => { const next = [...rows]; next.splice(to, 0, ...next.splice(from, 1)); change(next) }
  const last = rows.length - 1
  return <Field label={`${name}s`}><div class="diagram-points">{rows.map((row, i) => <div class="diagram-point" key={i}>
    <div class="row">
      <input type="text" aria-label={`${name} ${i + 1}`} placeholder={i === last ? `One more ${name.toLowerCase()}` : ''} value={row.text} onInput={event => change(changed(rows, i, { text: event.currentTarget.value }))} />
      {i < last && <>
        <button type="button" class="btn is-small is-icon" title="Earlier" aria-label={`${name} ${i + 1} earlier`} disabled={!i} onClick={() => move(i, i - 1)}><Icon name="up" size={13} /></button>
        <button type="button" class="btn is-small is-icon" title="Later" aria-label={`${name} ${i + 1} later`} disabled={i === last - 1} onClick={() => move(i, i + 1)}><Icon name="down" size={13} /></button>
        <button type="button" class="btn is-small is-icon" title="Remove" aria-label={`Remove ${name.toLowerCase()} ${i + 1}`} disabled={last < 2} onClick={() => change(rows.filter((_, j) => j !== i))}><Icon name="close" size={13} /></button>
      </>}
    </div>
    {i < last && <Lines label={`${below}, ${name.toLowerCase()} ${i + 1}`} placeholder={below} items={row.items} onChange={items => change(changed(rows, i, { items }))} />}
  </div>)}</div></Field>
}
// The lines under a point, one to a line of the field.
const Lines = ({ label, placeholder, items, onChange }) => <TextArea aria-label={label} placeholder={placeholder} rows={1} value={items.map(({ text }) => text).join('\n')}
  onInput={value => onChange(value ? value.split('\n').map((text, i) => ({ items: [], ...items[i], text })) : [])} />

// A tree as its boxes in order, each further in than the one it belongs to.
function TreeForm({ diagram, put }) {
  const list = useRef(null)
  const rows = []
  const flatten = (items, depth) => { for (const item of items) { rows.push({ ...item, items: undefined, depth }); flatten(item.items, depth + 1) } }
  flatten(diagram.items, 0)
  const change = (next, group, focus) => {
    const items = [], open = []
    for (const { depth, ...row } of next) {
      const item = { ...row, items: [] }
      open.length = Math.min(open.length, depth)
      ;(open.at(-1)?.items ?? items).push(item)
      open.push(item)
    }
    put({ items }, group)
    if (focus != null) requestAnimationFrame(() => { const input = list.current?.querySelectorAll('input')[focus]; input?.focus(); input?.select() })
  }
  // With everything below it.
  const shift = (i, by) => { let end = i + 1; while (rows[end]?.depth > rows[i].depth) end++; change(rows.map((row, j) => j >= i && j < end ? { ...row, depth: row.depth + by } : row), undefined, i) }
  const add = i => change(rows.toSpliced(i + 1, 0, { text: 'Text', depth: Math.max(rows[i]?.depth ?? 0, i === 0 && rows.length === 1 ? 1 : 0) }), undefined, i + 1)
  return <Field label="Boxes" hint="Enter adds one; the arrows put a box under the one above it, or further out."><div class="diagram-points" ref={list}>{rows.map((row, i) => <div class="row" key={i} style={{ paddingInlineStart: `${Math.min(5, row.depth) * 14}px` }}>
    <input type="text" aria-label={`Box ${i + 1}`} value={row.text} onInput={event => change(changed(rows, i, { text: event.currentTarget.value }), 'points')} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(i) } }} />
    <button type="button" class="btn is-small is-icon" title="Further out" aria-label={`Box ${i + 1} further out`} disabled={!row.depth} onClick={() => shift(i, -1)}><Icon name="outdent" size={13} /></button>
    <button type="button" class="btn is-small is-icon" title="Under the box above" aria-label={`Box ${i + 1} under the one above`} disabled={!i || row.depth > rows[i - 1].depth} onClick={() => shift(i, 1)}><Icon name="indent" size={13} /></button>
    <button type="button" class="btn is-small is-icon" title="Remove" aria-label={`Remove box ${i + 1}`} disabled={rows.length < 2} onClick={() => change(rows.filter((_, j) => j !== i).map((row, j) => j ? row : { ...row, depth: 0 }))}><Icon name="close" size={13} /></button>
  </div>)}
    <button type="button" class="btn is-small" onClick={() => add(rows.length - 1)}><Icon name="add" size={13} />Add a box</button></div></Field>
}

const shortText = text => text.replace(/<br\s*\/?>/gi, ' ').replace(/[*_\\]/g, '').slice(0, 24) || 'No text'
const broken = text => text.replace(/<br\s*\/?>/gi, '\n')
function BoxesForm({ diagram, put, part, arrow, write, page }) {
  const { items, arrows, ratio } = named(diagram)
  const set = (index, change, group) => put({ items, arrows: arrows.map((other, i) => i === index ? { ...other, ...change } : other) }, group)
  const ends = now => <>{items.map(item => <option key={item.id} value={item.id}>{shortText(item.text)}</option>)}{!items.some(item => item.id === now) && <option value={now}>A free place</option>}</>
  const line = (item, i) => <div class={`diagram-arrow${i === arrow ? ' is-selected' : ''}`} key={i}>
    <div class="row">
      <select aria-label={`Arrow ${i + 1} from`} value={item.from} onChange={event => set(i, { from: event.currentTarget.value })}>{ends(item.from)}</select>
      <select aria-label={`Arrow ${i + 1} to`} value={item.to} onChange={event => set(i, { to: event.currentTarget.value })}>{ends(item.to)}</select>
    </div>
    <div class="segmented is-wide" role="group" aria-label={`Ends of arrow ${i + 1}`}>{[[false, true, '→', 'Forwards'], [true, false, '←', 'Backwards'], [true, true, '↔', 'Both ways'], [false, false, '–', 'A line without an arrowhead']].map(([start, end, sign, title]) => <button type="button" key={sign} title={title} aria-label={title} class={!!item.start === start && !!item.end === end ? 'is-active' : ''} aria-pressed={!!item.start === start && !!item.end === end} onClick={() => set(i, { start, end })}>{sign}</button>)}</div>
    <div class="row">
      <input type="text" aria-label={`Words at arrow ${i + 1}`} placeholder="Words at the arrow" value={item.label} onInput={event => set(i, { label: event.currentTarget.value }, `arrow:${i}`)} />
      <button type="button" class="btn is-small is-icon" title="Remove" aria-label={`Remove arrow ${i + 1}`} onClick={() => put({ items, arrows: arrows.filter((_, j) => j !== i) })}><Icon name="close" size={13} /></button>
    </div>
  </div>
  return <>
    {items[part] ? <Field label="Text in the selected box"><TextArea aria-label="Text in the selected box" rows={1} value={broken(items[part].text)} onInput={value => put({ items: changed(items, part, { text: value.trim().split('\n').join('<br>') }), arrows }, `box:${part}`)} /></Field>
      : <p class="hint-text">Click a box on the slide to change it, and drag it to move it. Drag from the dot beside it to another box for an arrow.</p>}
    {items[part] && <Look diagram={diagram} index={part} put={put} page={page} />}
    <div class="row"><button type="button" class="btn is-small" onClick={() => write(writeDiagram(withBox(diagram, {}, part ?? items.length - 1)))}><Icon name="add" size={13} />Add a box</button>
      {items[part] && items.length > 1 && <button type="button" class="btn is-small" onClick={() => write(writeDiagram(withoutBox(diagram, part)))}>Remove this box</button>}
      {items.length > 1 && <button type="button" class="btn is-small" onClick={() => put({ items, arrows: [...arrows, { from: items[part ?? items.length - 2].id, to: items[part == null || part === items.length - 1 ? (part ? part - 1 : items.length - 1) : part + 1].id, start: false, end: true, label: '', dashed: false, elbow: false }] })}><Icon name="add" size={13} />Add an arrow</button>}</div>
    {arrows[arrow] && <Field label="Selected arrow">{line(arrows[arrow], arrow)}</Field>}
    {arrows.length > 0 && arrow == null && <Fold title={`Arrows (${arrows.length})`}><div class="diagram-points">{arrows.map(line)}</div></Fold>}
    <Choices label="Height of the drawing" value={String(RATIOS.find(([value]) => Math.abs(value - ratio) < 0.05)?.[0] ?? '')} onChange={value => put({ items, arrows, ratio: Number(value) })} options={RATIOS.map(([value, title]) => ({ id: String(value), title }))} />
  </>
}
