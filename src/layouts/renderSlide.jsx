import { h } from 'preact'
import { layouts } from 'virtual:mdeck-extensions'
import { resolveLayoutProps } from './layoutProps'
import { SlideFrame, prepareSlide } from './layoutApi'
import AreaLayout from './AreaLayout.jsx'
import { includeOf } from '../core/parseSlides.js'
import { PageSteps, ExtraPages } from '../runtime/ink/Room.jsx'

// Every layout — built-in or deck-local — arrives through the same registry.
export { layouts }
export const manifests = Object.fromEntries(Object.entries(layouts).map(([id, t]) => [id, t.manifest]))

// Layouts made of areas are data, so the editor can show changed or new ones
// before they are saved, or before this page has loaded them: { id: manifest }.
let unsaved = {}
export function setLayoutOverrides(next) { unsaved = next ?? {} }
export const currentManifests = () => ({ ...manifests, ...unsaved })
const layoutOf = id => Object.hasOwn(unsaved, id) ? { manifest: unsaved[id] } : Object.hasOwn(layouts, id) ? layouts[id] : layouts.generic

// An include that reaches the page is one the deck was not expanded for: the
// editor works on the file as written (build/include.js). It shows as a card
// naming the file, in the editor's own words.
function includeCard(slide) {
  const include = includeOf(slide.content)
  if (!include) return slide
  const content = `## Slides from \`${include.file}\`\n\n${include.slides ? `Slides ${include.slides} of that file appear` : 'The slides of that file appear'} here when the deck is presented. Edit them in that file.`
  return { ...slide, content, regions: { ...slide.regions, body: { ...slide.regions?.body, name: 'body', content, explicit: false } } }
}

export function SlideRenderer(given) {
  const slide = includeCard(given)
  const entry = layoutOf(slide.meta.layout ?? 'generic')
  const prepared = prepareSlide(slide)
  const props = resolveLayoutProps(entry.manifest, slide.meta)
  // The slide's blank pages, if its ink has any, are its last steps (Room.jsx);
  // `copy` is the slide alone, as its room's page shows it.
  const pages = given.copy || !given.id ? null : <PageSteps id={given.id} />
  const context = { ...prepared, props, manifest: entry.manifest, pages }
  return <SlideFrame {...context}>{h(entry.manifest.areas ? AreaLayout : entry.render, context)}</SlideFrame>
}

/**
 * The pages that follow a slide in print, PDFs and the reader's Read mode:
 * the expanded slide with its room, and its blank pages (Room.jsx).
 */
export function SlideExtraPages({ wrap, ...given }) {
  return <ExtraPages id={given.id} copy={<SlideRenderer {...given} copy />} width={given.deckConfig?.width ?? 1920} height={given.deckConfig?.height ?? 1080} wrap={wrap} />
}
