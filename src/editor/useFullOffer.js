// For a slide that is too full: the thing that was just put on it, or is
// selected there, and whether it would fit beside the text. That is tried out
// of sight (fitCheck.js), so that nothing is offered that does not help.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { createFitCheck } from './fitCheck.js'
import { addedTo, findAdded, findPicked, moveToNewSlide, placeBeside } from './moveThing.js'

const WAIT = 300 // ms after the last change

/** { thing, isNew, moved, beside }, also for a new picture that a `tight` slide leaves hardly any room: `moved` and `beside` are decks as in moveThing.js, or null; `isNew` for what was just put there. */
export function useFullOffer({ deck, index, tooFull, tight, picked, overrides, previewKey }) {
  const slide = deck?.slides[index]
  // What was put on a slide last: { index, region, head, tail }.
  const seen = useRef({ deck: null, index: null, added: null })
  if (seen.current.deck !== deck || seen.current.index !== index) {
    const { deck: before, index: at, added } = seen.current
    const now = before && deck && at === index && before.slides.length === deck.slides.length ? addedTo(before.slides[index], slide) : null
    seen.current = { deck, index, added: now ? { ...now, index } : added }
  }
  const { added } = seen.current
  const offer = useMemo(() => {
    if (!(tooFull || tight) || !slide) return null
    const fresh = added?.index === index ? findAdded(slide, added) : null
    const thing = findPicked(slide, picked) ?? fresh
    const isNew = !!thing && fresh?.region === thing.region && fresh.start === thing.start && fresh.end === thing.end
    if (!tooFull && !(isNew && ['picture', 'pictures'].includes(thing.word))) return null
    const moved = thing && moveToNewSlide(deck, index, thing)
    return moved && { thing, moved, isNew, beside: placeBeside(deck, index, thing) }
  }, [deck, index, !!tooFull, tight, picked, added])

  const { width = 1920, height = 1080 } = deck?.deckConfig ?? {}
  const fit = useRef(null)
  const stop = () => { fit.current?.stop(); fit.current = null }
  useEffect(() => stop, [width, height, previewKey])
  const key = offer?.beside ? `${index}:${offer.thing.region}:${offer.thing.start}` : null
  const [fits, setFits] = useState(null)
  useEffect(() => {
    if (!key) return
    let stopped = false
    const timer = setTimeout(async () => {
      fit.current ??= createFitCheck({ width, height })
      const { problems, failure } = await fit.current.check({ ...offer.beside, overrides, columns: true })
      if (!stopped) setFits(!failure && !problems.length ? key : null)
    }, WAIT)
    return () => { stopped = true; clearTimeout(timer) }
  }, [key, offer?.beside?.source, overrides, width, height, previewKey])
  return offer && { ...offer, beside: fits === key ? offer.beside : null }
}
