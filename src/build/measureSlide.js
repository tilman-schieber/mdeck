// What a slide on screen shows wrongly: content that does not fit, text cut
// off or hard to read. The theme check, `mdeck check --render` and the
// browser editor (browser/) run it in the deck's page.

// Runs in the page for the slide `window.__index`, which is visible: what is cut off or hard to read.
export const MEASURE = `(() => {
  const slide = document.querySelector('deck-stage').querySelectorAll(':scope > section:not([data-extra-page])')[window.__index]
  const problems = []
  const frame = slide.getBoundingClientRect()
  const scale = frame.width / slide.offsetWidth
  const body = slide.querySelector('.slide-body')
  if (body && body.scrollHeight > body.clientHeight + 2) problems.push('the content is ' + Math.round(body.scrollHeight - body.clientHeight) + 'px taller than its place')
  const parse = value => { const m = value.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r, g, b, a } }
  const lum = ({ r, g, b }) => { const c = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b) }
  const ratio = (x, y) => { const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05) }
  // The colour behind an element, when it is a plain colour; null behind a
  // picture or a gradient, where it cannot be told.
  // The slide's own ::before and ::after fields (duet's chapter colour field),
  // as rectangles in slide coordinates.
  const fields = ['::before', '::after'].map(pseudo => getComputedStyle(slide, pseudo)).filter(drawn => drawn.content !== 'none' && drawn.position === 'absolute'
    && (drawn.backgroundImage !== 'none' || (parse(drawn.backgroundColor)?.a ?? 0) > 0.05))
    .map(drawn => { const left = parseFloat(drawn.left) || 0, top = parseFloat(drawn.top) || 0; return { left, top, right: left + (parseFloat(drawn.width) || slide.offsetWidth), bottom: top + (parseFloat(drawn.height) || slide.offsetHeight) } })
  const behind = (element, box) => {
    if (element.closest('.slide--full-bleed-image')) return null
    const x = (box.left + box.width / 2 - frame.left) / scale, y = (box.top + box.height / 2 - frame.top) / scale
    if (fields.some(field => x >= field.left && x <= field.right && y >= field.top && y <= field.bottom)) return null
    for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node)
      // A field drawn by ::before or ::after (duet's chapter) is behind it too.
      for (const pseudo of ['::before', '::after']) {
        const drawn = getComputedStyle(node, pseudo)
        const painted = drawn.backgroundImage !== 'none' || (parse(drawn.backgroundColor)?.a ?? 0) > 0.05
        const area = (parseFloat(drawn.width) || 0) * (parseFloat(drawn.height) || 0)
        if (node !== slide && drawn.content !== 'none' && painted && area >= 0.25 * node.offsetWidth * node.offsetHeight) return null
      }
      if (style.backgroundImage !== 'none' && !(node === slide && /radial-gradient/.test(style.backgroundImage) && !/linear/.test(style.backgroundImage))) return null
      const colour = parse(style.backgroundColor)
      if (colour && colour.a >= 0.95) return colour
      if (colour && colour.a > 0.05) return null
      if (node === slide) return colour
    }
    return null
  }
  const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT)
  const seen = new Set()
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const element = text.parentElement
    if (!text.textContent.trim() || seen.has(element) || element.closest('.slide-ink, .dataview-sr, .katex-mathml, [aria-hidden="true"], .slide--full-bleed-image .slide-bg')) continue
    seen.add(element)
    const style = getComputedStyle(element)
    if (style.visibility === 'hidden' || Number(style.opacity) === 0 || element.closest('[data-step]:not([data-step-visible])')) continue
    // A range over a text node measures nothing right inside an SVG (a
    // chart's labels): there, the <text> element's own box is the text's.
    const range = document.createRange()
    range.selectNodeContents(text)
    const box = element.closest('svg') ? element.getBoundingClientRect() : range.getBoundingClientRect()
    if (!box.width || !box.height) continue
    const words = text.textContent.trim().slice(0, 40)
    // Text in a box that scrolls (a component's long list) is meant to be out of view.
    const scrolls = node => { for (; node && node !== slide; node = node.parentElement) if (/auto|scroll/.test(getComputedStyle(node).overflowY + getComputedStyle(node).overflowX)) return true; return false }
    if (!scrolls(element) && (box.left < frame.left - 2 * scale || box.right > frame.right + 2 * scale || box.top < frame.top - 2 * scale || box.bottom > frame.bottom + 2 * scale)) problems.push('"' + words + '" is cut off at the edge')
    const colour = parse(style.color), back = behind(element, box)
    if (!colour || !back || colour.a < 0.5 || element.closest('.code-block, .katex')) continue
    const large = parseFloat(style.fontSize) / scale >= 40 || (parseFloat(style.fontSize) / scale >= 30 && Number(style.fontWeight) >= 600)
    const value = ratio(colour, back)
    if (value < (large ? 2.6 : 3.4)) problems.push('"' + words + '" has a contrast of ' + value.toFixed(1) + ':1')
  }
  return problems
})()`

// Those an author can do something about: the theme answers for the colours.
export const FITS = /taller than its place|cut off at the edge/

// A slide's problems as messages. Content that does not fit cuts off line
// after line; the first says which.
export function slideProblems(problems, { number, heading }) {
  const where = `slide ${number}${heading ? ` (“${heading}”)` : ''}`
  const cut = problems.filter(problem => problem.endsWith(' is cut off at the edge'))
  const shown = problems.filter(problem => !cut.includes(problem))
  if (cut.length) shown.push(cut.length === 1 ? cut[0] : `${cut[0].replace(/ is cut off at the edge$/, '')} and ${cut.length - 1} more ${cut.length === 2 ? 'line is' : 'lines are'} cut off at the edge`)
  return shown.map(problem => `${where}: ${problem}`)
}
