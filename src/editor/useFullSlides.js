// Which slides hold more than fits. The preview has every slide laid out, so
// they are measured there, a moment after each drawing.
import { useEffect, useState } from 'preact/hooks'
import { COMPACT_SIZES } from '../core/compact.js'
import { fitSlide } from '../runtime/fit.js'

const WAIT = 350 // ms after the last drawing
const SLIDES = ':scope > section[data-slide-id]:not([data-extra-page])'
const BOXES = '.slide-body, .split-left, .split-right, .text-pane'
const pause = time => new Promise(done => setTimeout(done, time))

// Text has its real size once the fonts are there, and pictures theirs.
async function settled(page) {
  const sheets = [...page.querySelectorAll('link[rel="stylesheet"]')].filter(link => !link.sheet).map(link => new Promise(done => { link.addEventListener('load', done, { once: true }); link.addEventListener('error', done, { once: true }) }))
  const fonts = async () => {
    await Promise.all(sheets)
    const faces = new Set([...page.querySelectorAll('deck-stage > section :is(h1, h2, h3, p, li, strong, em)')].map(element => { const { fontStyle, fontWeight, fontFamily } = page.defaultView.getComputedStyle(element); return `${fontStyle} ${fontWeight} 32px ${fontFamily}` }))
    await Promise.all([...faces].map(face => page.fonts.load(face).catch(() => null)))
    await page.fonts.ready
  }
  await Promise.race([Promise.all([fonts(), ...[...page.images].map(image => image.decode().catch(() => {}))]), pause(6000)])
}

const fillOf = section => Math.max(1, ...[...section.querySelectorAll(BOXES)].filter(box => box.clientHeight).map(box => box.scrollHeight / box.clientHeight))

// The largest smaller size at which it all fits, or null.
function sizeFor(section) {
  const before = { compact: section.getAttribute('data-compact'), size: section.style.getPropertyValue('--compact') }
  const now = Number(before.compact) || 100
  let found = null
  for (const size of COMPACT_SIZES) {
    if (size >= now) continue
    section.setAttribute('data-compact', size)
    section.style.setProperty('--compact', String(size / 100))
    if (!fitSlide(section)) { found = size; break }
  }
  if (before.compact === null) section.removeAttribute('data-compact'); else section.setAttribute('data-compact', before.compact)
  if (before.size) section.style.setProperty('--compact', before.size); else section.style.removeProperty('--compact')
  if (!section.getAttribute('style')) section.removeAttribute('style')
  fitSlide(section)
  return found
}

// A picture gives way to the text around it instead of running off the slide,
// down to the size of a stamp. One with a width of its own is meant to be small.
const isTight = section => [...section.querySelectorAll('.slide-body p.pictures > :is(img, .themed-picture)')].some(picture => {
  const height = picture.offsetHeight, place = picture.closest('.slide-body').clientHeight
  return height > 0 && height < place / 4 && !picture.style.width && !picture.hasAttribute('width') && !(picture.naturalHeight < height * 2)
})

function measure(page) {
  const full = {}, tight = {}
  page.querySelector('deck-stage')?.querySelectorAll(SLIDES).forEach((section, index) => {
    if (section.offsetHeight && fitSlide(section)) full[index] = { fill: Math.round(fillOf(section) * 100) / 100, size: sizeFor(section) }
    else if (section.offsetHeight && isTight(section)) tight[index] = true
  })
  return { full, tight }
}

/**
 * `page` is the preview's document once it has drawn the deck, `drawn` changes
 * with each drawing, `count` is how many slides the deck has. Gives
 * { full, tight, known }: `full` { index: { fill, size } } of the slides that are too
 * full, how much so and the compact size that would do, if any; `tight`
 * { index: true } of those that leave a picture hardly any room; `known`
 * whether they have been measured.
 */
export function useFullSlides({ page, drawn, count }) {
  const [found, setFound] = useState({ full: {}, tight: {}, known: false })
  useEffect(() => {
    if (!page) return
    let stopped = false
    const look = async () => {
      await settled(page)
      if (stopped || !page.defaultView || page.querySelector('deck-stage')?.querySelectorAll(SLIDES).length !== count) return
      const next = measure(page)
      setFound(now => now.known && JSON.stringify([now.full, now.tight]) === JSON.stringify([next.full, next.tight]) ? now : { ...next, known: true })
    }
    const timer = setTimeout(look, WAIT)
    return () => { stopped = true; clearTimeout(timer) }
  }, [page, drawn, count])
  return found
}
