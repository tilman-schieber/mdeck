// The form in which an AI gives back what it proposes: a list of changes,
// each one of these kinds. Everything is required and nothing may be null,
// which every service that checks an answer against a schema can do; an empty
// text says "none".
import { AREA_KINDS, AREA_COLORS } from '../layouts/areas.js'

const text = description => ({ type: 'string', ...(description ? { description } : {}) })
const whole = description => ({ type: 'integer', description })
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const kind = name => ({ type: 'string', enum: [name] })
const why = text('One short sentence for the person: what changes and why, in their language')

const area = object({
  kind: { type: 'string', enum: AREA_KINDS.filter(kind => kind !== 'image') }, name: text('For slot and picture: a short lowercase name; else empty'),
  x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' },
  align: { type: 'string', enum: ['left', 'center', 'right'] }, valign: { type: 'string', enum: ['top', 'middle', 'bottom'] },
  size: { type: 'number', description: 'Text size in percent, 100 is normal' }, background: { type: 'string', enum: ['none', ...AREA_COLORS] },
  text: text('For words: the text; else empty'),
})

const KINDS = {
  text: object({ kind: kind('text'), slide: whole('Number of the slide'), find: text('The exact text on the slide, with enough words around it to occur only once'), replace: text('What stands there instead'), why }),
  slide: object({ kind: kind('slide'), slide: whole('Number of the slide'), source: text('The whole slide as it should be, in mdeck Markdown, without the --- lines'), why }),
  new: object({ kind: kind('new'), after: whole('Number of the slide it follows; 0 for the start'), source: text('The whole new slide in mdeck Markdown, without the --- lines'), why }),
  layout: object({ kind: kind('layout'), slide: whole('Number of the slide'), title: text('Name of this alternative, two or three words'), source: text('The whole slide in this layout'), areas: { type: 'array', description: 'Empty for a layout that exists. For a new layout its areas, in percent of the slide', items: area }, why }),
  interactive: object({ kind: kind('interactive'), name: text('Name of the component, such as GrowthCurve'), code: text('The whole .jsx file'), slide: whole('Number of the slide that is changed, or 0 for a new slide'), after: whole('For a new slide the number of the slide it follows, else 0'), source: text('The whole slide that uses the component'), why }),
  move: object({ kind: kind('move'), slide: whole('Number of the slide'), after: whole('Number of the slide it should follow; 0 for the start'), why }),
  remove: object({ kind: kind('remove'), slide: whole('Number of the slide'), why }),
}
export const CHANGE_KINDS = Object.keys(KINDS)
// Asked for on its own, with its own instructions (drawing.js).
const DRAWING = object({
  kind: kind('drawing'), form: { type: 'string', enum: ['svg', 'diagram'] }, name: text('A file name of two or three words, such as water-cycle'),
  alt: text('What it shows, for people who cannot see it: one sentence in the language of the slide'),
  source: text('The whole <svg> element, or the whole block from :::diagram to :::'), why,
})
const formOf = name => name === 'drawing' ? DRAWING : Object.hasOwn(KINDS, name) ? KINDS[name] : null

/** The schema of an answer with changes of these kinds. */
export const answerSchema = (kinds = CHANGE_KINDS) => object({
  message: text('One or two sentences to the person: what you did, what you left open. No list of the changes.'),
  changes: { type: 'array', items: kinds.length === 1 ? KINDS[kinds[0]] : { anyOf: kinds.map(name => KINDS[name]) } },
})

/** The schema of an answer with a drawing (drawing.js): none where there is nothing to draw. */
export const drawingSchema = () => object({
  message: text('One or two sentences to the person: what you left out or could not read, or why there is no drawing; else empty.'),
  changes: { type: 'array', items: DRAWING },
})

/** The schema of an answer with slides in another language (translate.js). */
export const translationSchema = () => object({
  message: text('One or two sentences to the person: what you left open or were unsure about; else empty.'),
  changes: { type: 'array', items: object({
    kind: kind('translation'), slide: whole('Number of the slide in the talk it is translated from'),
    same: { type: 'boolean', description: 'True when the version there is says the same already; "source" is empty then' },
    source: text('The whole slide in the other language, without the --- lines'), why,
  }) },
})

/** What is wrong with a change as it came, or null. */
export function changeProblem(change) {
  if (!change || typeof change !== 'object' || Array.isArray(change)) return 'A change is not an object'
  const form = formOf(change.kind)
  if (!form) return `"${change.kind}" is not a kind of change; use one of: ${CHANGE_KINDS.join(', ')}`
  for (const [name, { type }] of Object.entries(form.properties)) {
    const value = change[name]
    if (type === 'integer' ? !Number.isInteger(value) : type === 'array' ? !Array.isArray(value) : typeof value !== 'string') return `"${name}" is missing or not ${type === 'integer' ? 'a whole number' : type === 'array' ? 'a list' : 'a text'}`
  }
  return null
}
// A model that is not held to the schema leaves out what does not apply.
export function filledChange(change) {
  if (!change || typeof change !== 'object' || !formOf(change.kind)) return change
  const next = { ...change }
  if (next.why === undefined) next.why = ''
  if (next.kind === 'layout') { next.areas ??= []; next.title ??= '' }
  if (next.kind === 'interactive') { next.slide ??= 0; next.after ??= 0 }
  if (next.kind === 'drawing') { next.name ??= ''; next.alt ??= ''; next.form ??= /^\s*:::/.test(next.source) ? 'diagram' : 'svg' }
  for (const name of ['slide', 'after']) if (/^\d+$/.test(next[name])) next[name] = Number(next[name])
  return next
}

/**
 * Reads an answer as it arrives: each change is handed to `onChange` once it
 * is complete, not when the answer is. `end()` gives the message and whether
 * the answer was whole.
 */
export function answerReader({ onChange }) {
  let all = '', at = 0, start = -1, depth = 0, inText = false, found = 0, ended = false, listed = false
  const START = /"changes"\s*:\s*\[/g
  const read = () => {
    if (!listed) {
      START.lastIndex = 0
      const match = START.exec(all)
      if (!match) return
      listed = true
      at = match.index + match[0].length
    }
    for (; at < all.length && !ended; at++) {
      const letter = all[at]
      if (inText) {
        if (letter === '\\') { if (at + 1 >= all.length) return; at++ } else if (letter === '"') inText = false
      } else if (letter === '"') inText = true
      else if (letter === '{' || letter === '[') { if (depth++ === 0) start = at } else if (letter === '}' || letter === ']') {
        if (depth === 0) { ended = true; break }
        if (--depth === 0) {
          try { const change = JSON.parse(all.slice(start, at + 1)); found++; onChange(change) } catch { /* the end of the answer says that it was not whole */ }
        }
      }
    }
  }
  return {
    add(piece) { all += piece; read() },
    end() {
      const body = all.replace(/<think>[\s\S]*?<\/think>/g, '')
      // Only the list, or a single change, without the object around it.
      if (!listed) {
        const [open] = /[[{]/.exec(body) ?? []
        if (open) {
          try {
            const value = JSON.parse(body.slice(body.indexOf(open), body.lastIndexOf(open === '[' ? ']' : '}') + 1))
            const list = Array.isArray(value) ? value : value.kind ? [value] : null
            if (list) { ended = true; for (const change of list) { found++; onChange(change) } }
          } catch {}
        }
      }
      const said = /"message"\s*:\s*("(?:[^"\\]|\\[\s\S])*")/.exec(body)
      let message = ''
      try { message = said ? JSON.parse(said[1]) : '' } catch {}
      return { message, found, whole: ended }
    },
  }
}
