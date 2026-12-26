// Draws a proposed slide out of sight, at its real size, and says what is
// wrong with how it looks: text that does not fit, an interactive part that
// fails. One page does all of them, one after the other.
import { FITS, MEASURE } from '../build/measureSlide.js'
import { fitSlide } from '../runtime/fit.js'

const pause = time => new Promise(done => setTimeout(done, time))

// The labels of the slide's drawings that run over their edge, where they are cut off.
function cutLabels(document, index) {
  const slide = document.querySelectorAll('deck-stage > section:not([data-extra-page])')[index]
  return [...slide?.querySelectorAll('.themed-picture svg text') ?? []].flatMap(text => {
    const box = text.getBoundingClientRect(), edge = text.ownerSVGElement.getBoundingClientRect()
    return box.width && (box.left < edge.left - 2 || box.right > edge.right + 2 || box.top < edge.top - 2 || box.bottom > edge.bottom + 2) ? [`The label "${text.textContent.replace(/\s+/g, ' ').trim()}" runs over the edge of the drawing`] : []
  })
}

// Whether the columns of a split slide hold what is in them.
function crowded(document, index) {
  const slide = document.querySelectorAll('deck-stage > section:not([data-extra-page])')[index]
  if (!slide) return ['It is not there']
  return [...fitSlide(slide) ? ['The content is taller than its place'] : [],
    ...[...slide.querySelectorAll('.split-left, .split-right')].some(box => box.scrollWidth > box.clientWidth + 2) ? ['The content is wider than its place'] : []]
}

export function createFitCheck({ width, height }) {
  const frame = Object.assign(document.createElement('iframe'), { className: 'off-stage', title: '', tabIndex: -1, src: './?editor=1&embedded=1' })
  frame.setAttribute('aria-hidden', 'true')
  Object.assign(frame.style, { width: `${width}px`, height: `${height}px` })
  const listeners = new Set()
  const hear = event => { if (event.source === frame.contentWindow && event.origin === location.origin) for (const listener of [...listeners]) listener(event.data ?? {}) }
  window.addEventListener('message', hear)
  // A part gives up on its own first (IsolatedPart.jsx), and says why.
  // The first message that `wanted` takes, or null after `time`.
  const next = (wanted, time) => new Promise(done => {
    const listen = data => { if (wanted(data)) finish(data) }
    const finish = data => { listeners.delete(listen); clearTimeout(timer); done(data) }
    const timer = setTimeout(() => finish(null), time)
    listeners.add(listen)
  })
  const ready = next(data => data.deckEditorReady, 30000)
  document.body.append(frame)
  const post = message => frame.contentWindow.postMessage(message, location.origin)

  async function draw({ source, index, overrides, tag, drawing = false, columns = false }) {
    if (!await ready) return { problems: columns ? ['It could not be tried'] : [], failure: null }
    const drawn = next(data => data.deckRendered, 15000)
    const part = tag ? next(data => data.deckPart?.tag === tag, 25000) : null
    post({ deckSource: { source, overrides, selection: { index, slideId: null } } })
    const { deckRendered } = await drawn ?? {}
    if (!deckRendered || deckRendered.error) return { problems: [], failure: deckRendered?.error ?? null }
    post({ deckControl: { command: 'setState', value: { index, step: 999 } } })
    if (part) { const { deckPart } = await part ?? { deckPart: { problem: 'it did not appear' } }; if (deckPart.problem) return { problems: [], failure: deckPart.problem } }
    const page = frame.contentWindow
    await Promise.race([Promise.all([page.document.fonts.ready, ...[...page.document.images].map(image => image.decode().catch(() => {}))]), pause(4000)])
    await pause(120)
    page.__index = index
    return { problems: [...page.eval(MEASURE).filter(problem => FITS.test(problem)), ...(drawing ? cutLabels(page.document, index) : []), ...(columns ? crowded(page.document, index) : [])], failure: null }
  }

  let last = Promise.resolve()
  return {
    /** { problems: [what does not fit], failure: what keeps it from being drawn, or null } */
    check(slide) { const result = last.then(() => draw(slide)); last = result.catch(() => {}); return result },
    stop() { window.removeEventListener('message', hear); frame.remove() },
  }
}
