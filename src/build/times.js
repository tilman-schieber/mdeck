// A rehearsal's times as changes to the files the slides are written in, for
// `mdeck run` (timingPlugin.js) and the browser-only editor (browser/).
import { readFileSync } from 'node:fs'
import { parseSlides, shownSlides } from '../core/parseSlides.js'
import { setSlideMeta } from '../core/editDeck.js'
import { parseTime, formatTime } from '../core/timing.js'
import { expandDeck } from './include.js'

// The deck as shown, and for each slide the file it is written in.
const shown = abs => {
  const { source, origins } = expandDeck(abs)
  return { deck: shownSlides(parseSlides(source)), origins }
}
export const shownIds = abs => shown(abs).deck.slides.map(slide => slide.id)

/** { status, error } or { status, ok, changed, writes: [{ file, before, source }] }. */
export function timesInto(abs, ids, times) {
  const { deck: whole, origins } = shown(abs)
  const current = whole.slides.map(slide => slide.id)
  if (!Array.isArray(ids) || ids.join('\n') !== current.join('\n')) return { status: 409, error: 'The deck changed since the rehearsal began; rehearse again', ids: current }
  // The new times, by the file the slide is written in and its id there.
  const files = new Map()
  for (const [id, value] of Object.entries(times ?? {})) {
    if (!current.includes(id)) return { status: 400, error: `No slide "${id}" in the deck` }
    const seconds = value == null ? null : parseTime(value)
    if (value != null && seconds == null) return { status: 400, error: `"${value}" is not a time` }
    const time = seconds == null ? undefined : formatTime(seconds)
    if (whole.slides.find(slide => slide.id === id).meta.time === time) continue
    const { file, id: own } = origins?.[id] ?? { file: abs, id }
    if (!files.has(file)) files.set(file, [])
    files.get(file).push([own, time])
  }
  let changed = 0
  const writes = []
  for (const [file, entries] of files) {
    const before = readFileSync(file, 'utf8')
    let source = before, deck = parseSlides(source)
    for (const [id, time] of entries) {
      source = setSlideMeta(deck, id, { time })
      deck = parseSlides(source)
      changed++
    }
    if (source !== before) writes.push({ file, before, source })
  }
  return { status: 200, ok: true, changed, writes }
}
