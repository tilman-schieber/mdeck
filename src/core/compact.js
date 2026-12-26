// `compact: 80` on a slide: its text, headings and gaps at 80 % of the
// theme's sizes (assets/base.css), for a slide that holds more than fits.
import { setSlideMeta } from './editDeck.js'
import { parseSlides } from './parseSlides.js'

export const COMPACT_RANGE = [50, 95]
/** The sizes that are tried for a slide that is too full, the largest first. */
export const COMPACT_SIZES = [90, 80, 70]

/** The size a slide's settings ask for, in percent, or null for the theme's own. */
export const compactSize = ({ compact } = {}) => typeof compact === 'number' && compact >= COMPACT_RANGE[0] && compact <= COMPACT_RANGE[1] ? compact : null

/** The deck's source with other sizes for some slides: `sizes` is a Map from a slide's index to its size, or null for the theme's own. */
export function compactSlides(deck, sizes) {
  let next = deck
  for (const [index, size] of sizes) if (next.slides[index]) next = parseSlides(setSlideMeta(next, next.slides[index].id, { compact: size ?? undefined }))
  return next.source
}
