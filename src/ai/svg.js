// An SVG drawing that an AI wrote becomes part of the slide's page, where a
// script in it would run. So it is not searched for what is dangerous: it is
// read, and written anew from the elements and attributes a drawing needs.
// What follows the theme is seen to here as well.

/** The colours of a palette a drawing may use, each with what it is where there is no palette. */
export const DRAWING_COLORS = { ink: '#222222', 'ink-soft': '#444444', muted: '#666677', rule: '#c9ccd6', bg: '#ffffff', surface: '#eef1fb', accent: '#1f3fd1', 'accent-2': '#0d9488', 'accent-3': '#d97706', 'on-accent': '#ffffff' }

const ELEMENTS = new Set('svg g defs title desc path rect circle ellipse line polyline polygon text tspan marker linearGradient radialGradient stop clipPath'.split(' '))
const PAINT = new Set(['fill', 'stroke', 'stop-color'])
const LINKS = new Set(['marker-start', 'marker-mid', 'marker-end', 'clip-path'])
const ATTRIBUTES = new Set(`id transform opacity fill-opacity stroke-opacity stop-opacity fill-rule clip-rule stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit
  d x y x1 y1 x2 y2 cx cy r rx ry fx fy dx dy width height points rotate offset gradientUnits gradientTransform spreadMethod clipPathUnits
  viewBox refX refY markerWidth markerHeight markerUnits orient preserveAspectRatio
  font-size font-weight font-style text-anchor dominant-baseline alignment-baseline baseline-shift letter-spacing text-decoration textLength lengthAdjust data-step`.split(/\s+/))
const VALUE = /^[\w\s.,%#()+-]*$/
const LIMIT = 150_000, MOST_PARTS = 3000, DEEPEST = 40

const TAG = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y
const ATTRIBUTE = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }
const point = code => code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : ' '
const decode = text => text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex, number, name) => hex ? point(parseInt(hex, 16)) : number ? point(Number(number)) : NAMED[name] ?? all)
const encode = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// The markup as a tree of { name, attributes, children }, children being
// elements and texts. Throws where it is not well formed.
function read(markup) {
  const top = { name: null, children: [] }, open = [top]
  let at = 0, parts = 0
  while (at < markup.length) {
    const next = markup.indexOf('<', at)
    const text = markup.slice(at, next < 0 ? undefined : next)
    if (text) open.at(-1).children.push(decode(text))
    if (next < 0) break
    if (markup.startsWith('<!--', next)) {
      const end = markup.indexOf('-->', next)
      if (end < 0) throw new Error('A comment has no end')
      at = end + 3
      continue
    }
    TAG.lastIndex = next
    const found = TAG.exec(markup)
    if (!found) throw new Error(`The drawing is not well-formed SVG at: ${markup.slice(next, next + 60)}`)
    at = TAG.lastIndex
    const [, closing, name, given, alone] = found
    if (closing) {
      if (open.length < 2 || open.at(-1).name !== name) throw new Error(`</${name}> closes nothing: ${open.at(-1).name ? `<${open.at(-1).name}> is open` : 'nothing is open'}`)
      open.pop()
      continue
    }
    if (++parts > MOST_PARTS || open.length > DEEPEST) throw new Error('The drawing has too many parts: draw it more simply')
    const attributes = {}
    for (const [, key, double, single] of given.matchAll(ATTRIBUTE)) attributes[key] ??= decode(double ?? single)
    const element = { name, attributes, children: [] }
    open.at(-1).children.push(element)
    if (!alone) open.push(element)
  }
  if (open.length > 1) throw new Error(`<${open.at(-1).name}> is not closed`)
  const drawings = top.children.filter(child => child.name)
  if (drawings.length !== 1 || drawings[0].name !== 'svg') throw new Error('The drawing has to be one <svg> element')
  return drawings[0]
}

// A colour as it may stand in a drawing, or null for one that is fixed.
function paintOf(value) {
  const text = value.trim()
  if (/^(none|transparent|currentcolor|inherit|context-fill|context-stroke)$/i.test(text) || /^url\(#[A-Za-z][\w.-]*\)$/.test(text)) return text
  const [, name, fallback] = /^var\(\s*--([\w-]+)\s*(?:,\s*([^()]*?)\s*)?\)$/.exec(text) ?? []
  if (!name || !Object.hasOwn(DRAWING_COLORS, name)) return null
  return `var(--${name}, ${/^(#[\da-f]{3,8}|[a-z]+)$/i.test(fallback ?? '') ? fallback : DRAWING_COLORS[name]})`
}

const numbers = text => (text ?? '').trim().split(/[\s,]+/).map(Number)
const round = value => Math.round(value * 100) / 100
// As large as the drawing may stand on a slide of 1920 by 1080, below its heading.
const ROOM = { width: 1500, height: 740 }
const SMALLEST_TEXT = 18

/**
 * A drawing as it may go on a slide: { svg, words, problems, remarks }.
 * `words` are its labels. With `problems` it cannot be used and `svg` is
 * null; `remarks` say what could be better.
 */
export function cleanDrawing(given) {
  const none = problem => ({ svg: null, words: [], problems: [problem], remarks: [] })
  const markup = String(given ?? '').replace(/^\s*```\w*\s*\n/, '').replace(/\n```\s*$/, '').replace(/^\s*<\?xml[^>]*\?>/, '').replace(/^\s*<!DOCTYPE[^>[]*>/i, '').trim()
  if (markup.length > LIMIT) return none('The drawing is too long: draw it more simply')
  let root
  try { root = read(markup) } catch (error) { return none(error.message) }

  const problems = new Set(), fixed = new Set(), ids = new Set(), links = new Set(), words = []
  let smallest = Infinity
  const cleaned = ({ name, attributes }) => {
    const all = { ...attributes }
    // What a model writes as style="…" says the same as attributes.
    for (const part of (all.style ?? '').split(';')) { const [, key, value] = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(part) ?? []; if (key) all[key] = value }
    const kept = {}
    for (const [key, value] of Object.entries(all)) {
      if (PAINT.has(key)) {
        const paint = paintOf(value)
        if (paint === null) { fixed.add(`${key}="${value.slice(0, 40)}"`); continue }
        kept[key] = paint
      } else if (LINKS.has(key)) { if (/^url\(\s*["']?#[A-Za-z][\w.-]*["']?\s*\)$/.test(value)) kept[key] = value.replace(/[\s"']/g, '') } else if (ATTRIBUTES.has(key) && VALUE.test(value) && !/url\s*\(/i.test(value)) kept[key] = value.trim()
      const [, link] = /^url\(#([\w.-]+)\)$/.exec(kept[key] ?? '') ?? []
      if (link) links.add(link)
    }
    if (kept.id !== undefined) { if (/^[A-Za-z][\w.-]*$/.test(kept.id)) ids.add(kept.id); else delete kept.id }
    if (kept['data-step'] !== undefined && !/^\d{1,2}$/.test(kept['data-step'])) delete kept['data-step']
    if (kept['font-size'] !== undefined) {
      const size = /^([\d.]+)(px)?$/.exec(kept['font-size'])
      if (size) smallest = Math.min(smallest, Number(size[1])); else { problems.add(`font-size="${kept['font-size']}" has to be a number in the drawing's own units`); delete kept['font-size'] }
    }
    return kept
  }
  const write = (element, inText) => {
    const { name, children } = element
    if (!ELEMENTS.has(name) || (name === 'svg' && element !== root)) {
      problems.add(name === 'style' ? 'A <style> is not possible: write the colours and sizes as attributes' : `<${name}> is not possible in a drawing: use only ${[...ELEMENTS].slice(1).join(', ')}`)
      return ''
    }
    const holdsText = ['text', 'tspan', 'title', 'desc'].includes(name)
    if (name === 'text') { const label = labelOf(element); if (label) words.push(label) }
    const attributes = element === root ? {} : cleaned(element)
    const inside = children.map(child => typeof child === 'string' ? (holdsText ? encode(child) : '')
      // Text is all that these two hold: in a page, anything else in them would be HTML.
      : name === 'title' || name === 'desc' ? '' : write(child, inText || name === 'text')).join('')
    const written = Object.entries(attributes).map(([key, value]) => ` ${key}="${encode(value)}"`).join('')
    return element === root ? inside : `<${name}${written}${inside ? `>${inside}</${name}>` : '/>'}`
  }

  const base = cleaned(root)
  let box = numbers(base.viewBox)
  if (box.length !== 4 || !box.every(Number.isFinite)) box = [0, 0, parseFloat(root.attributes.width), parseFloat(root.attributes.height)]
  if (!(box[2] > 0 && box[3] > 0)) problems.add('The <svg> needs a viewBox')
  const inside = write(root)
  if (fixed.size) problems.add(`Fixed colours do not follow the theme (${[...fixed].slice(0, 4).join(', ')}): use var(--ink, #222) and the other colours of the palette, and var(--on-accent, #fff) on a field in an accent colour`)
  for (const link of links) if (!ids.has(link)) problems.add(`url(#${link}) names something that is not in the drawing`)
  if (!/<(path|rect|circle|ellipse|line|polyline|polygon|text)\b/.test(inside)) problems.add('The drawing is empty')
  if (problems.size) return { svg: null, words, problems: [...problems], remarks: [] }

  const scale = Math.min(ROOM.width / box[2], ROOM.height / box[3])
  const small = smallest * scale < SMALLEST_TEXT
  const { viewBox, width, height, id, x, y, fill = 'var(--ink, #222222)', ...rest } = base
  const first = { xmlns: 'http://www.w3.org/2000/svg', viewBox: box.map(round).join(' '), width: Math.round(box[2] * scale), height: Math.round(box[3] * scale), fill, 'font-family': 'var(--font-body, sans-serif)', 'font-size': round(28 / scale), ...rest }
  return {
    svg: `<svg${Object.entries(first).map(([key, value]) => ` ${key}="${encode(String(value))}"`).join('')}>${inside}</svg>\n`,
    words, problems: [],
    remarks: small ? [`Its smallest text, font-size ${smallest}, is too small to read from the back of a room: at least ${Math.ceil(SMALLEST_TEXT / scale)} in this viewBox`] : [],
  }
}
const labelOf = element => element.children.map(child => typeof child === 'string' ? child : labelOf(child)).join(' ').replace(/\s+/g, ' ').trim()

/** The drawing as an address that can stand in a slide before it is a file. */
export const drawingUrl = svg => `data:image/svg+xml,${encodeURIComponent(svg.trim()).replace(/[!'()*]/g, letter => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`)}`
