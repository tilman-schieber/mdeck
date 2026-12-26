import { baseSlideId } from './ink.js'
import { slideTitle } from './outline.js'

/**
 * The slides of a deck that are drawn on, in its order: [{ id, slide, title,
 * strokes, pages }], then drawings of slides it no longer has (`slide` null).
 */
export function drawnSlides(ink, deck) {
  // A slide's blank pages (intro#p4k2) count as its drawings.
  const counts = new Map()
  for (const [id, strokes] of Object.entries(ink.slides)) counts.set(baseSlideId(id), (counts.get(baseSlideId(id)) ?? 0) + strokes.length)
  for (const id of Object.keys(ink.pages ?? {})) if (!counts.has(id)) counts.set(id, 0)
  const entry = (id, slide, title) => ({ id, slide, title, strokes: counts.get(id), pages: ink.pages?.[id]?.length ?? 0 })
  const shown = deck.slides.flatMap((slide, index) => counts.has(slide.id) ? [entry(slide.id, index + 1, slideTitle(slide, index, null))] : [])
  const known = new Set(shown.map(item => item.id))
  return [...shown, ...[...counts.keys()].filter(id => !known.has(id)).map(id => entry(id, null, null))]
}
