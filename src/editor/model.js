// Read-only helpers that derive editor views from the parsed deck and the
// extension manifests.
import { marked } from 'marked'
import { findSlide, setRegion, setSlideMeta } from '../core/editDeck.js'
import { parseSlides } from '../core/parseSlides.js'
import { insertPictures } from './markdownText.js'
export { slideTitle } from '../core/outline.js'

// Body first, then the manifest's regions in order, then explicit regions the
// manifest does not know about.
export function regionsFor(slide, manifest) {
  const declared = manifest?.regions ?? { body: {} }
  const names = ['body', ...Object.keys(declared).filter(name => name !== 'body')]
  const known = new Set(names)
  const list = names.map(name => ({
    name, description: declared[name]?.description ?? '', required: Boolean(declared[name]?.required),
    present: Boolean(slide.regions[name]), content: slide.regions[name]?.content ?? '', unknown: false,
  }))
  for (const name of Object.keys(slide.regions)) {
    if (!known.has(name)) list.push({ name, description: '', required: false, present: true, content: slide.regions[name].content, unknown: true })
  }
  return list
}

// Where an authored property value lives: under props, as a legacy top-level
// key (built-in layouts accept image:, alt:, fit:, position:, overlay:), or nowhere.
export function propSource(authoredMeta = {}, key) {
  if (authoredMeta.props && Object.hasOwn(authoredMeta.props, key)) return 'props'
  if (Object.hasOwn(authoredMeta, key) && key !== 'props') return 'legacy'
  return null
}

// Sets a layout property where it is written, else under props; undefined removes it.
export function setSlideProp(deck, id, key, value) {
  const { authoredMeta } = findSlide(deck, id)
  if (propSource(authoredMeta, key) === 'legacy') return setSlideMeta(deck, id, { [key]: value })
  const props = { ...(authoredMeta.props ?? {}) }
  if (value === undefined) delete props[key]
  else props[key] = value
  return setSlideMeta(deck, id, { props: Object.keys(props).length ? props : undefined })
}

// A layout's property that takes the path of a picture.
export const isPictureProp = (name, schema) => name === 'image' && schema?.type === 'string'

// A deck of one slide, the layout's example, with this deck's settings.
export function starterDeck(deck, layout) {
  const config = deck.configSource ? deck.source.slice(deck.configSource.start, deck.configSource.end) : ''
  return `${config.trim() ? `---\n${config.trimEnd()}\n---\n\n` : ''}---\n${layout.starter}`
}

// Puts saved pictures on a slide: into the property or the text area (`region`,
// after the line at `caret`) they were given to; without either, where the
// layout shows its picture, and the rest into the text.
export function placePictures(deck, id, paths, manifest, { prop = null, region = null, caret = Infinity } = {}) {
  let source = deck.source, rest = paths
  if (!region) {
    const target = prop ?? Object.entries(manifest?.properties ?? {}).find(([name, schema]) => isPictureProp(name, schema))?.[0]
    if (target) { source = setSlideProp(deck, id, target, paths[0]); rest = paths.slice(1) }
  }
  if (!rest.length) return source
  const next = source === deck.source ? deck : parseSlides(source)
  const name = region ?? 'body'
  return setRegion(next, id, name, insertPictures(findSlide(next, id).regions[name]?.content ?? '', caret, rest))
}

export function slideDiagnostics(diagnostics, slide) {
  return diagnostics.filter(d => d.offset >= slide.source.start && d.offset < Math.max(slide.source.end, slide.source.start + 1))
}

export function deckDiagnostics(diagnostics, deck) {
  return diagnostics.filter(d => !deck.slides.some(slide => d.offset >= slide.source.start && d.offset < Math.max(slide.source.end, slide.source.start + 1)))
}

export { marked }

// Where a slide dragged from `from` lands when dropped in `gap`, the slot
// before slide `gap` (the slide count: after the last). Null when it stays put.
export function dropTarget(from, gap) {
  const to = gap > from ? gap - 1 : gap
  return to === from ? null : to
}
