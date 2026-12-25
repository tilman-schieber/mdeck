// The layouts a deck makes itself, as the layout page edits them: a draft is
// { id, title, description, frame, areas }, written as extension.toml.
import { stringify } from 'smol-toml'
import { isNamed, labelOf, regionsOf, settingFits, areaStarter } from '../layouts/areas.js'
import { insertSlide } from '../core/editDeck.js'
import { parseSlides } from '../core/parseSlides.js'
import { changeLayout } from './model.js'

const round = value => Math.round(value * 100) / 100
export const PLACE = ['x', 'y', 'width', 'height']
export const SMALLEST = 1

/** A place kept on the slide, in percent. */
export function keepOn({ x, y, width, height }) {
  width = Math.min(100, Math.max(SMALLEST, width))
  height = Math.min(100, Math.max(SMALLEST, height))
  return { x: round(Math.min(100 - width, Math.max(0, x))), y: round(Math.min(100 - height, Math.max(0, y))), width: round(width), height: round(height) }
}

// A new area of each kind, as it is put on the slide.
const FRESH = {
  title: { x: 6, y: 10, width: 88, height: 14, valign: 'bottom' },
  text: { x: 6, y: 28, width: 88, height: 58, valign: 'top' },
  slot: { x: 30, y: 35, width: 40, height: 30, valign: 'top' },
  picture: { x: 30, y: 25, width: 40, height: 50, fit: 'cover' },
  words: { x: 6, y: 88, width: 30, height: 6, size: 70, text: 'Your text', valign: 'middle' },
  image: { x: 82, y: 6, width: 12, height: 10, fit: 'contain' },
  box: { x: 25, y: 25, width: 50, height: 50, background: 'surface' },
}

/** The areas with one more of `kind`; a box goes to the back, the rest to the front. */
export function addArea(areas, kind, more = {}) {
  const area = { kind, ...(isNamed({ kind }) ? { name: freeName(areas, kind === 'picture' ? 'picture' : 'text') } : {}), ...FRESH[kind], ...more }
  // Not exactly on top of one that is there.
  while (areas.some(other => PLACE.every(key => other[key] === area[key]))) Object.assign(area, keepOn({ ...area, x: area.x + 3, y: area.y + 3 }))
  return kind === 'box' ? { areas: [area, ...areas], index: 0 } : { areas: [...areas, area], index: areas.length }
}
function freeName(areas, base) {
  const taken = new Set(['body', ...areas.map(area => area.name)])
  if (!taken.has(base) && base !== 'text') return base
  let n = base === 'text' ? 1 : 2
  while (taken.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}
export function copyArea(areas, index) {
  const { kind, name, ...rest } = areas[index]
  // A slide has one title and one text of its own; a copy is another text.
  const next = kind === 'title' || kind === 'text' ? 'slot' : kind
  return addArea(areas, next, { ...rest, ...keepOn({ ...rest, x: rest.x + 3, y: rest.y + 3 }) })
}
/** Changed settings of one area; undefined takes a setting away. */
export const setArea = (areas, index, change) => areas.map((area, i) => i !== index ? area : Object.fromEntries(Object.entries({ ...area, ...change }).filter(([, value]) => value !== undefined)))
export function moveArea(areas, from, to) {
  to = Math.max(0, Math.min(areas.length - 1, to))
  const next = [...areas]
  next.splice(to, 0, ...next.splice(from, 1))
  return { areas: next, index: to }
}

/**
 * Where a moved or resized area lands: near a line of another area, the
 * slide's edges, middle or margins it takes that line. `edges` says what
 * moves: { x: -1 | 0 | 1, y: … } for a left or right edge, or null for the
 * whole area. Returns the place and the lines it met.
 */
export function snap(place, others, { edges = null, margin = { x: 6, y: 8 }, near = { x: 0.8, y: 1.2 } } = {}) {
  const next = { ...place }, lines = []
  for (const [at, size, axis] of [['x', 'width', 'x'], ['y', 'height', 'y']]) {
    const guides = [0, 50, 100, margin[axis], 100 - margin[axis], ...others.flatMap(other => [other[at], other[at] + other[size] / 2, other[at] + other[size]])]
    const moving = !edges ? [0, 0.5, 1] : edges[axis] < 0 ? [0] : edges[axis] > 0 ? [1] : []
    let best = null
    for (const part of moving) {
      const value = place[at] + place[size] * part
      for (const guide of guides) {
        const off = guide - value
        if (Math.abs(off) <= near[axis] && (!best || Math.abs(off) < Math.abs(best.off))) best = { off, guide }
      }
    }
    if (!best) continue
    if (!edges) next[at] = place[at] + best.off
    else if (edges[axis] < 0) { next[at] = place[at] + best.off; next[size] = place[size] - best.off } else next[size] = place[size] + best.off
    lines.push({ axis, at: best.guide })
  }
  return { place: next, lines }
}

/** The place after dragging an edge or corner by dx, dy (percent). */
export function dragEdge(place, edges, dx, dy) {
  const next = { ...place }
  for (const [at, size, by, edge] of [['x', 'width', dx, edges.x], ['y', 'height', dy, edges.y]]) {
    const end = place[at] + place[size]
    if (edge > 0) next[size] = Math.min(100 - place[at], Math.max(SMALLEST, place[size] + by))
    if (edge < 0) { next[at] = Math.min(end - SMALLEST, Math.max(0, place[at] + by)); next[size] = end - next[at] }
  }
  return next
}

// ─── Layouts to start from ────────────────────────────────────────────────

/** The theme's margins in percent of the slide, where its own slides start. */
export function marginsOf(tokens = {}, { width = 1920, height = 1080 } = {}) {
  const px = value => /^([\d.]+)px$/.exec(value ?? '')?.[1]
  return { x: round((px(tokens['--pad-x']) ?? 115) / width * 100), y: round((px(tokens['--pad-y']) ?? 70) / height * 100) }
}

/**
 * Areas that stand where a built-in layout has its parts, with the same names,
 * so that a slide keeps its text when it takes them.
 */
export function presetAreas(id, { x, y }) {
  const wide = 100 - 2 * x, top = y + 7
  const title = { kind: 'title', x, y: top, width: wide, height: 14, valign: 'bottom' }
  const under = { y: top + 18, height: 100 - top - 18 - y - 6 }
  const half = (wide - 4) / 2
  const presets = {
    title: [{ kind: 'title', x, y: 22, width: wide, height: 34, valign: 'bottom', size: 170 }, { kind: 'text', x, y: 60, width: wide, height: 22, valign: 'top', size: 120 }],
    chapter: [{ kind: 'title', x, y: 26, width: wide, height: 32, valign: 'bottom', size: 150 }, { kind: 'text', x, y: 62, width: wide, height: 20, valign: 'top' }],
    split: [title, { kind: 'slot', name: 'left', label: 'Left', x, width: half, valign: 'top', ...under }, { kind: 'slot', name: 'right', label: 'Right', x: x + half + 4, width: half, valign: 'top', ...under }],
    'image-text': [{ kind: 'picture', name: 'picture', x, y: top, width: half, height: 100 - 2 * top, fit: 'cover' }, { kind: 'title', x: x + half + 4, y: top, width: half, height: 26, valign: 'bottom' }, { kind: 'text', x: x + half + 4, y: top + 30, width: half, height: 100 - 2 * top - 30, valign: 'top' }],
    'full-bleed-image': [{ kind: 'picture', name: 'picture', x: 0, y: 0, width: 100, height: 100, fit: 'cover' }, { kind: 'title', x: 0, y: 74, width: 100, height: 26, valign: 'middle', background: 'bg', opacity: 80, padding: 60 }],
    focus: [{ kind: 'text', x, y: 18, width: wide, height: 64, valign: 'middle', align: 'center', size: 170 }],
    blank: [{ ...title }],
  }
  return (presets[id] ?? [title, { kind: 'text', x, width: wide, valign: 'top', ...under }]).map(area => ({ ...area, ...keepOn(area) }))
}
const FRAMES = { title: 'title', chapter: 'chapter', 'full-bleed-image': 'none' }

const slug = title => (title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || 'layout').slice(0, 40).replace(/-+$/, '')
/** An id for a new extension that no other has: the title in small letters. */
export function freeId(title, taken) {
  const base = slug(title)
  let id = base, n = 2
  while (taken.has(id)) id = `${base}-${n++}`
  return id
}

/** A new layout, from one that is there or, without one, a title and a text. */
export function draftFrom(manifest, { margins, taken, title }) {
  const areas = manifest?.areas ? manifest.areas.map(area => ({ ...area })) : presetAreas(manifest?.id, margins)
  return { id: freeId(title, taken), title, description: '', frame: manifest ? FRAMES[manifest.id] ?? manifest.frame ?? 'standard' : 'standard', areas }
}
export const draftOf = ({ id, title, description, frame, areas }) => ({ id, title, description: description ?? '', frame: frame ?? 'standard', areas })

/** The draft as extension.toml. */
export function layoutToml({ id, title, description, frame, areas }) {
  return stringify({ schema: 1, kind: 'layout', id, title: title.trim(), ...(description.trim() ? { description: description.trim() } : {}), ...(frame !== 'standard' ? { frame } : {}),
    areas: areas.map(area => Object.fromEntries(Object.entries(area).filter(([key, value]) => settingFits(key, area.kind) && value !== undefined && value !== ''))) }) + '\n'
}
/** … and as the runtime and the forms of the editor read it. */
export function draftManifest(draft) {
  const manifest = { id: draft.id, title: draft.title, description: draft.description, frame: draft.frame, regions: regionsOf(draft.areas), properties: {}, areas: draft.areas }
  return { ...manifest, starter: areaStarter(manifest) }
}

export const usesOf = (deck, id) => deck.slides.filter(slide => (slide.meta.layout ?? 'generic') === id).length
/** Every slide of the layouts `from` with the layout `to`, keeping what is on it. */
export function changeLayouts(deck, from, to, manifest) {
  let source = deck.source
  for (let index = 0; index < deck.slides.length; index++) {
    const now = source === deck.source ? deck : parseSlides(source)
    const slide = now.slides[index]
    if (!slide || slide.include || (slide.meta.layout ?? 'generic') !== from) continue
    source = changeLayout(now, slide.id, to, manifest)
  }
  return source
}
/** What a new layout is for: `take.on` one slide, all with the layout it came from, a new slide after that one, or none. */
export function takeLayout(deck, { on, slide, from }, manifest) {
  if (on === 'all') return changeLayouts(deck, from, manifest.id, manifest)
  if (on === 'slide' && deck.slides[slide]) return changeLayout(deck, deck.slides[slide].id, manifest.id, manifest)
  if (on === 'new') return insertSlide(deck, deck.slides.length ? Math.min(slide + 1, deck.slides.length) : 0, areaStarter(manifest, { empty: true })).source
  return deck.source
}
export { labelOf }
