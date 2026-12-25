// Changes to one or several slides of the slide list at once. `indexes` are
// their places in the deck. Each returns { source, index, range }: the new
// source, the slide to show and all that are then selected.
import { insertSlide, removeSlide, setSlideMeta, slideSourceText } from '../core/editDeck.js'
import { parseSlides } from '../core/parseSlides.js'

const ordered = indexes => [...new Set(indexes)].sort((a, b) => a - b)
const from = (start, count) => Array.from({ length: count }, (_, i) => start + i)

/** The slides as text, as they would stand in a file. */
export const slidesText = (deck, indexes) => ordered(indexes).map(index => slideSourceText(deck, deck.slides[index].id).trim()).join('\n\n---\n') + '\n'

export function insertSlides(deck, at, text) {
  const { source, index } = insertSlide(deck, at, text)
  const count = Math.max(1, parseSlides(source).slides.length - deck.slides.length)
  return { source, index, range: from(index, count) }
}

export function removeSlides(deck, indexes) {
  let next = deck
  for (const index of ordered(indexes).reverse()) next = parseSlides(removeSlide(next, next.slides[index].id).source)
  const index = Math.max(0, Math.min(ordered(indexes)[0] ?? 0, next.slides.length - 1))
  return { source: next.source, index, range: [index] }
}

export const duplicateSlides = (deck, indexes) => insertSlides(deck, Math.max(...indexes) + 1, slidesText(deck, indexes))

/** `gap`: the place between two slides, 0 before the first. Null when nothing would move. */
export function moveSlides(deck, indexes, gap) {
  const chosen = ordered(indexes)
  if (!chosen.length || gap < 0 || gap > deck.slides.length) return null
  const to = gap - chosen.filter(index => index < gap).length
  if (chosen.every((index, i) => index === to + i)) return null
  const text = slidesText(deck, chosen)
  return insertSlides(parseSlides(removeSlides(deck, chosen).source), to, text)
}

export function hideSlides(deck, indexes, hidden) {
  let next = deck
  for (const index of ordered(indexes)) next = parseSlides(setSlideMeta(next, next.slides[index].id, { hidden: hidden ? true : undefined }))
  return { source: next.source, index: null, range: ordered(indexes) }
}

/** The slides selected after a click on `index` with Shift or ⌘ (Ctrl) held. */
export function pickSlides({ range, selectedIndex }, index, { shift = false, mod = false } = {}) {
  if (shift) return { index: selectedIndex, range: from(Math.min(selectedIndex, index), Math.abs(selectedIndex - index) + 1) }
  if (!mod) return { index, range: [index] }
  if (!range.includes(index)) return { index, range: ordered([...range, index]) }
  const rest = range.filter(other => other !== index)
  if (!rest.length) return { index, range }
  return { index: index === selectedIndex ? rest.at(-1) : selectedIndex, range: rest }
}
