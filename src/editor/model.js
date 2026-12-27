// Read-only helpers that derive editor views from the parsed deck and the
// extension manifests.
import { marked } from 'marked'
import { findSlide, removeRegion, replaceSlideSource, slideSourceText, setRegion, setSlideMeta, setDeckConfig } from '../core/editDeck.js'
import { mergeText } from '../core/mergeText.js'
import { parseSlides } from '../core/parseSlides.js'
import { insertPictures } from './markdownText.js'
import { readBlocks } from './canvas/source.js'
import { SLIDE_OWN } from '../layouts/layoutProps.js'

// Tags with content that is not Markdown.
const OPAQUE = new Set(['poll', 'data', 'svg', 'style', 'script', 'iframe', 'video', 'audio', 'table'])
export { slideTitle } from '../core/outline.js'

// Where an authored property value lives: under props, as a legacy top-level
// key (built-in layouts accept image:, alt:, fit:, position:, overlay:), or nowhere.
export function propSource(authoredMeta = {}, key) {
  if (authoredMeta.props && Object.hasOwn(authoredMeta.props, key)) return 'props'
  if (Object.hasOwn(authoredMeta, key) && !SLIDE_OWN.has(key)) return 'legacy'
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

// Gives the talk another title, also on its first slide where that says the old one.
export function renameTalk(deck, title) {
  const old = deck.deckConfig.meta?.title
  const next = parseSlides(setDeckConfig(deck, { meta: { ...deck.deckConfig.meta, title } }))
  const first = next.slides[0]
  if (!old || !first || first.include) return next.source
  const lines = slideSourceText(next, first.id).split('\n')
  const at = lines.findIndex(line => /^# /.test(line))
  if (at < 0 || lines[at].slice(2).trim() !== String(old).trim()) return next.source
  lines[at] = `# ${title}`
  return replaceSlideSource(next, first.id, lines.join('\n'))
}

// The areas a layout has besides the slide's own text.
const areasOf = manifest => Object.keys(manifest?.regions ?? {}).filter(name => name !== 'body')
export const missingAreas = (slide, manifest) => areasOf(manifest).filter(name => !slide.regions[name])

/**
 * Gives a slide the areas its layout declares. The slide's text is shared out
 * among them when it has none yet: the heading stays above, the first part
 * goes into the first area and the rest into the next. A layout made of areas
 * says itself where the slide's text stands, so there it stays.
 */
export function addAreas(deck, id, manifest) {
  const slide = findSlide(deck, id)
  const missing = missingAreas(slide, manifest)
  const set = (name, text) => { deck = parseSlides(setRegion(deck, id, name, text)) }
  if (missing.length > 1 && missing.length === areasOf(manifest).length && !manifest.areas) {
    const text = regionText(deck, id, 'body')
    const { blocks } = readBlocks(text, { opaque: OPAQUE })
    const parts = blocks.filter(block => block.group === '')
    const heading = parts[0]?.kind === 'heading' ? parts.shift() : null
    if (parts.length) {
      const notes = blocks.filter(block => block.kind === 'footnote').map(block => text.slice(block.start, block.end)).join('\n')
      const end = parts.at(-1).end
      const rest = parts[1] ? text.slice(parts[1].start, end) : ''
      const first = text.slice(parts[0].start, parts[1]?.start ?? end)
      set('body', [heading ? text.slice(heading.start, heading.end) : '', first.includes(notes) || rest.includes(notes) ? '' : notes].filter(Boolean).join('\n\n'))
      set(missing[0], first.trim())
      set(missing[1], rest)
      missing.splice(0, 2)
    }
  }
  for (const name of missing) set(name, '')
  return deck.source
}

/** Another layout for a slide, which keeps everything that is on it. */
export function changeLayout(deck, id, layout, manifest) {
  if (manifest) deck = movePicture(deck, id, manifest)
  deck = parseSlides(setSlideMeta(deck, id, { layout: layout === 'generic' ? undefined : layout }))
  if (!manifest) return deck.source
  // What stands in an area the new layout does not have goes into one of its
  // empty areas of the same kind, else into the text.
  const homeless = []
  for (const name of Object.keys(findSlide(deck, id).regions).filter(name => name !== 'body' && !areasOf(manifest).includes(name))) {
    const text = regionText(deck, id, name).trim()
    const picture = !!onlyPicture(text)
    const home = manifest.areas && text && areasOf(manifest).find(other => !!manifest.regions[other].picture === picture && !regionText(deck, id, other).trim())
    if (home) deck = parseSlides(setRegion(deck, id, home, text))
    else if (text) homeless.push(text)
    if (findSlide(deck, id).blocks.some(block => block.type === 'slot' && block.name === name)) deck = parseSlides(removeRegion(deck, id, name))
  }
  if (homeless.length) deck = parseSlides(setRegion(deck, id, 'body', [regionText(deck, id, 'body').trim(), ...homeless].filter(Boolean).join('\n\n')))
  return missingAreas(findSlide(deck, id), manifest).length ? addAreas(deck, id, manifest) : deck.source
}

// A text that is one picture and nothing else: { alt, path }.
const onlyPicture = text => { const [, alt, path] = /^!\[([^\]]*)\]\((<[^>]*>|[^)\s]+)\)(?:\{[^}]*\})?$/.exec(text.trim()) ?? []; return path ? { alt, path: path.replace(/^<|>$/g, '') } : null }

// Some layouts take the slide's picture as a setting, those made of areas have
// it in an area: it goes from one place to the other.
function movePicture(deck, id, manifest) {
  const slide = findSlide(deck, id)
  const { image: old, alt: oldAlt, ...props } = slide.authoredMeta.props ?? {}
  const image = old ?? slide.authoredMeta.image, alt = oldAlt ?? slide.authoredMeta.alt ?? ''
  if (manifest.areas) {
    const kept = Object.fromEntries(Object.entries(props).filter(([name]) => Object.hasOwn(manifest.properties, name)))
    const legacy = Object.fromEntries(['image', 'alt', 'fit', 'position', 'overlay'].filter(name => Object.hasOwn(slide.authoredMeta, name)).map(name => [name, undefined]))
    if (slide.authoredMeta.props || Object.keys(legacy).length) deck = parseSlides(setSlideMeta(deck, id, { ...legacy, props: Object.keys(kept).length ? kept : undefined }))
    if (!image) return deck
    const home = areasOf(manifest).find(name => manifest.regions[name].picture && !regionText(deck, id, name).trim()) ?? 'body'
    const path = /[\s()]/.test(image) ? `<${image}>` : image
    return parseSlides(setRegion(deck, id, home, [regionText(deck, id, home).trim(), `![${alt.replace(/[[\]\n]/g, ' ')}](${path})`].filter(Boolean).join('\n\n')))
  }
  const target = Object.entries(manifest.properties ?? {}).find(([name, schema]) => isPictureProp(name, schema))?.[0]
  if (!target || image) return deck
  const name = Object.keys(slide.regions).find(name => name !== 'body' && !areasOf(manifest).includes(name) && onlyPicture(regionText(deck, id, name)))
  if (!name) return deck
  const picture = onlyPicture(regionText(deck, id, name))
  deck = parseSlides(setSlideMeta(deck, id, { props: { ...(slide.authoredMeta.props ?? {}), [target]: picture.path, ...(picture.alt && manifest.properties.alt ? { alt: picture.alt } : {}) } }))
  return parseSlides(removeRegion(deck, id, name))
}

// The slide's text a selected thing is in (canvas/canvas.js says where), and where that begins.
function aroundPicked(deck, { slide, region }) {
  const content = deck.slides[slide] && region ? regionText(deck, deck.slides[slide].id, region) : ''
  return { content, lead: content.length - content.trimStart().length }
}
export const isPicked = (deck, picked) => {
  if (!picked?.region || !deck.slides[picked.slide]) return false
  const { content, lead } = aroundPicked(deck, picked)
  return content.slice(lead + picked.start, lead + picked.end) === picked.text
}

/** The selected thing with its text as it is in the deck now; null when it is not there any more. */
export function pickedNow(deck, picked) {
  if (isPicked(deck, picked)) return picked
  const { content } = aroundPicked(deck, picked), text = content.trim()
  const block = readBlocks(text, { opaque: OPAQUE }).blocks.find(({ start, kind }) => start === picked.start && kind === picked.kind)
  return block ? { ...picked, end: block.end, text: text.slice(block.start, block.end) } : null
}

/**
 * Other Markdown in place of the selected thing's. What was written in it on the slide meanwhile
 * stays; null when it is not there any more, or was changed at the same place.
 */
export function replacePicked(deck, picked, next) {
  const now = pickedNow(deck, picked)
  const text = now && mergeText(picked.text, next, now.text)
  if (text == null) return null
  const { content, lead } = aroundPicked(deck, picked)
  return setRegion(deck, deck.slides[picked.slide].id, picked.region, content.slice(0, lead + now.start) + text + content.slice(lead + now.end))
}

// A layout's property that takes the path of a picture.
export const isPictureProp = (name, schema) => name === 'image' && schema?.type === 'string'

// A deck of one slide, the layout's example, with this deck's settings.
export function starterDeck(deck, layout) {
  const config = deck.configSource ? deck.source.slice(deck.configSource.start, deck.configSource.end) : ''
  return `${config.trim() ? `---\n${config.trimEnd()}\n---\n\n` : ''}---\n${layout.starter}`
}

const regionText = (deck, id, name) => (findSlide(deck, id).regions[name]?.content ?? '').replace(/\r\n?/g, '\n')
// The first picture's path in a piece of Markdown; its description stays.
const replacePicture = (text, path) => text.replace(/(!\[[^\]]*\]\()(?:<[^>]*>|[^)\s]*)/, (_, start) => start + path)

/**
 * A change made on the slide itself (canvas/canvas.js): new text for some of
 * the slide's regions, and settings; `config` has some of the whole talk's,
 * such as { meta: { author } }, where null takes one away. A form may have changed another place
 * of the text meanwhile; both changes are kept. Does nothing when the slide is no longer the one
 * the change was made to.
 */
export function applyCanvasEdit(deck, { index, changes, meta, props, config }) {
  let next = deck
  const slide = () => next.slides[index]
  if (!slide()) return deck.source
  const merged = changes.map(({ region, content, expected }) => ({ region, content: mergeText(expected.trim(), content, regionText(next, slide().id, region).trim()) }))
  if (merged.some(({ content }) => content == null)) return deck.source
  for (const { region, content } of merged) next = parseSlides(setRegion(next, slide().id, region, content))
  if (meta) next = parseSlides(setSlideMeta(next, slide().id, Object.fromEntries(Object.entries(meta).map(([key, value]) => [key, metaValue(key, value)]))))
  for (const [key, value] of Object.entries(props ?? {})) next = parseSlides(setSlideProp(next, slide().id, key, value ?? undefined))
  for (const [group, values] of Object.entries(config ?? {})) {
    const kept = Object.entries({ ...(next.deckConfig[group] ?? {}), ...values }).filter(([, value]) => value != null)
    next = parseSlides(setDeckConfig(next, { [group]: kept.length ? Object.fromEntries(kept) : undefined }))
  }
  return next.source
}
const metaValue = (key, value) => value == null ? undefined : key === 'number' && /^(?:0|[1-9]\d*)$/.test(value) ? Number(value) : value

// Puts saved pictures on a slide: into the property or the text area (`region`,
// after the line at `caret`) they were given to; without either, where the
// layout shows its picture, and the rest into the text.
export function placePictures(deck, id, paths, manifest, { prop = null, region = null, caret = Infinity, replace = null } = {}) {
  // In place of another one: [text] of the slide from `start` on.
  if (replace) {
    const content = regionText(deck, id, replace.region)
    if (content.slice(replace.start, replace.end) !== replace.text) return deck.source
    return setRegion(deck, id, replace.region, content.slice(0, replace.start) + replacePicture(replace.text, paths[0]) + content.slice(replace.end))
  }
  let source = deck.source, rest = paths
  if (!region) {
    const target = prop ?? Object.entries(manifest?.properties ?? {}).find(([name, schema]) => isPictureProp(name, schema))?.[0]
    // … or in the first of its picture areas that is still empty.
    const area = target ? null : areasOf(manifest).find(name => manifest.regions[name].picture && !regionText(deck, id, name).trim())
    if (target) source = setSlideProp(deck, id, target, paths[0])
    else if (area) source = setRegion(deck, id, area, `![](${paths[0]})`)
    if (target || area) rest = paths.slice(1)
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
