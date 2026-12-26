import { slideTitle } from './outline.js'
import { slug } from '../live/code.js'

/** A readable id for a slide, from its heading, that no other slide has; ids start with a letter. */
export function freeSlideId(deck, index) {
  const taken = new Set(deck.slides.map(slide => slide.id))
  let base = slug(slideTitle(deck.slides[index], index, null)) || 'slide'
  if (!/^[a-z]/.test(base)) base = `slide-${base}`
  let id = base, n = 2
  while (taken.has(id) || !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(id)) id = `${base}-${n++}`
  return id
}
