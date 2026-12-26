// Where a drawing an AI made goes on its slide. A `spot` is one of
//   { slide, prop }                              in place of the layout's picture
//   { slide, region, start, end, text, picture } in place of the picture with that number in a paragraph
//   { slide, region, caret } or { slide }        a new one: below what is selected, or where the layout has its picture
// with `slide` from 0. `diagram` says whether an mdeck diagram can stand there.
import { parseSlides } from '../core/parseSlides.js'
import { insertBlock } from '../editor/markdownText.js'
import { isPicked, isPictureProp, placePictures, replacePicked, setSlideProp } from '../editor/model.js'
import { picturesIn, setPicture } from '../editor/objects.js'
import { setRegion } from '../core/editDeck.js'

const GONE = 'The picture is no longer there'
const layoutOf = (slide, manifests) => manifests.layouts?.[slide.meta.layout ?? 'generic']
const settingOf = (slide, name) => slide.meta.props?.[name] ?? slide.meta[name]

/** The spot for the picture with the number `picture` of a selected paragraph. */
export const spotOfPicture = ({ slide, region, start, end, text }, picture) => ({ slide, region, start, end, text, picture, diagram: isAlone(text) })
const isAlone = text => picturesIn(text).length === 1 && !setPicture(text, 0, null)

/** The spot for a new drawing on a slide, `picked` being what is selected there. */
export function spotForNew(deck, index, picked, manifests) {
  const slide = deck.slides[index]
  if (picked?.region && picked.slide === index) return { slide: index, region: picked.region, caret: picked.end, diagram: true }
  const manifest = layoutOf(slide, manifests)
  const [prop] = Object.entries(manifest?.properties ?? {}).find(([name, schema]) => isPictureProp(name, schema)) ?? []
  // The layout's own picture stays, if it has one.
  if (prop) return settingOf(slide, prop) ? { slide: index, region: 'body', caret: Infinity, diagram: true } : { slide: index, prop, diagram: false }
  return { slide: index, diagram: true }
}

/** Whether the picture that is to be replaced still stands there. */
export const isThere = (deck, spot, src) => {
  const slide = deck.slides[spot.slide]
  if (!slide) return false
  return spot.prop ? settingOf(slide, spot.prop) === src : isPicked(deck, spot) && picturesIn(spot.text)[spot.picture]?.src === src
}

/** The deck's text with the drawing of `item` in its place, `path` being its picture's. */
export function placeDrawing(deck, index, { change, drawing, spot }, path, manifests) {
  const slide = deck.slides[index]
  const alt = change.alt.replace(/\s+/g, ' ').trim()
  const manifest = layoutOf(slide, manifests)
  if (spot.prop) {
    const next = parseSlides(setSlideProp(deck, slide.id, spot.prop, path))
    return manifest?.properties?.alt && alt && !settingOf(slide, 'alt') ? setSlideProp(next, next.slides[index].id, 'alt', alt) : next.source
  }
  if (spot.text !== undefined) {
    const old = picturesIn(spot.text)[spot.picture]
    if (!old) throw new Error(GONE)
    const text = drawing.diagram ?? setPicture(spot.text, spot.picture, { src: path, alt: old.alt || alt })
    const source = replacePicked(deck, { ...spot, slide: index }, text)
    if (source === null) throw new Error(GONE)
    return source
  }
  if (drawing.diagram || spot.region) {
    const region = spot.region ?? 'body'
    const content = (slide.regions[region]?.content ?? '').replace(/\r\n?/g, '\n')
    return setRegion(deck, slide.id, region, insertBlock(content, spot.caret ?? Infinity, drawing.diagram ?? setPicture('![](x)', 0, { src: path, alt })).text)
  }
  // Into the layout's area for a picture, else below the text.
  const next = parseSlides(placePictures(deck, slide.id, [path], manifest))
  const { start, end } = next.slides[index].source
  return next.source.slice(0, start) + next.source.slice(start, end).replace(`![](${path})`, () => setPicture('![](x)', 0, { src: path, alt })) + next.source.slice(end)
}
