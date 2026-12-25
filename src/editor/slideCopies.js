// Small pictures of the slides for the slide list: copies of what the preview
// has drawn, in one page of their own that lies behind the list. No slide is
// drawn a second time, so also a long deck is quick; only a slide that changed
// is copied again.
const WAIT = 120 // ms without a change before a slide is copied, …
const LONGEST = 600 // … or this long after the first, for one that never rests

const PAGE = `
html, body { margin: 0 !important; padding: 0 !important; background: none !important; overflow: hidden !important; }
.slide-copy-place { position: absolute; overflow: hidden; border-radius: 4px; contain: strict; content-visibility: auto; background: #fff; }
.slide-copy-place > deck-stage { display: block; position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.slide-copy-place > deck-stage > section { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; box-sizing: border-box !important; overflow: hidden; }
.slide-copy-place [data-step] { opacity: 1 !important; }
.slide-copy-place *, .slide-copy-place *::before, .slide-copy-place *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition: none !important; }
`
const SLIDES = ':scope > section[data-slide-id]:not([data-extra-page])'

// A copy only to look at: nothing in it plays, loads another page or can be edited.
function copyOf(section, doc) {
  const copy = doc.importNode(section, true)
  copy.setAttribute('data-deck-active', '')
  const canvases = section.querySelectorAll('canvas')
  copy.querySelectorAll('canvas').forEach((canvas, i) => { try { canvas.getContext('2d').drawImage(canvases[i], 0, 0) } catch {} })
  for (const media of copy.querySelectorAll('video, audio')) { media.removeAttribute('autoplay'); media.preload = 'metadata' }
  for (const page of copy.querySelectorAll('iframe, object, embed')) {
    const box = doc.createElement('div')
    box.className = page.className
    // A film is dark; a component's own page gets a faint place on the slide.
    const background = page.closest('.isolated-part') ? 'color-mix(in srgb, currentColor 12%, transparent)' : '#1c1c1e'
    box.style.cssText = `${page.getAttribute('style') ?? ''};background:${background};width:${page.offsetWidth || '100%'}`
    page.replaceWith(box)
  }
  for (const edited of copy.querySelectorAll('[contenteditable]')) edited.removeAttribute('contenteditable')
  return copy
}

/** `view`: the document the copies go into. `onCopied(count)` is told when they are up to date. */
export function createSlideCopies(view, { onCopied = () => {} } = {}) {
  const look = view.createElement('style')
  look.textContent = PAGE
  let page = null, stage = null, places = []
  const copies = new Map() // section → its copy, on a stage of its own
  const changed = new Set()
  const watcher = new MutationObserver(found), styles = new MutationObserver(() => { restyle = true; soon() })
  let restyle = true, timer = null, since = 0

  function found(records) {
    for (const { target, type, attributeName } of records) {
      // Which slide shows, and what the editor marks on it, is no change of it.
      if (type === 'attributes' && /^data-(?:deck-active|step-visible|mdeck-|ov-|hotspot)/.test(attributeName)) continue
      const element = target.nodeType === 1 ? target : target.parentElement
      const section = element?.closest('deck-stage > section')
      if (section) changed.add(section)
    }
    soon()
  }
  function soon() {
    const now = Date.now()
    if (timer) clearTimeout(timer); else since = now
    timer = setTimeout(draw, Math.max(0, Math.min(WAIT, since + LONGEST - now)))
  }

  function dress() {
    restyle = false
    for (const { name, value } of page.documentElement.attributes) view.documentElement.setAttribute(name, value)
    view.body.className = page.body.className
    const sheets = [...page.querySelectorAll('head style, head link[rel=stylesheet]')].map(sheet => {
      const copy = view.importNode(sheet, true)
      if (copy.href) copy.href = sheet.href
      return copy
    })
    view.head.replaceChildren(...sheets, look)
    // The page itself is as the editor around it, or it would not be see-through.
    view.documentElement.style.colorScheme = 'dark'
  }

  function draw() {
    timer = null
    // Nothing to copy, or the preview is just loading another page.
    if (!stage?.isConnected || !page.defaultView) return
    if (restyle) dress()
    const width = Number(stage.getAttribute('width')), height = Number(stage.getAttribute('height'))
    const scheme = page.defaultView.getComputedStyle(page.documentElement).colorScheme
    const sections = [...stage.querySelectorAll(SLIDES)]
    for (const [section, { place }] of copies) if (!sections.includes(section)) { place.remove(); copies.delete(section) }
    places = sections.map(section => {
      let entry = copies.get(section)
      if (!entry) {
        const place = view.createElement('div'), own = view.createElement('deck-stage')
        place.className = 'slide-copy-place'
        own.setAttribute('data-deck-static', '')
        own.inert = true
        place.append(own)
        view.body.append(place)
        copies.set(section, entry = { place, own })
        changed.add(section)
      }
      entry.own.style.cssText = `width:${width}px;height:${height}px;color-scheme:${scheme};--deck-design-w:${width}px;--deck-design-h:${height}px;`
      entry.width = width
      if (changed.has(section)) entry.own.replaceChildren(copyOf(section, view))
      return entry
    })
    changed.clear()
    arrange(boxes)
    onCopied(sections.length)
  }

  // Where each picture goes: [{ left, top, width, height }] in the view.
  let boxes = []
  function arrange(next) {
    boxes = next
    places.forEach(({ place, own, width }, i) => {
      const box = boxes[i]
      place.hidden = !box
      if (!box) return
      Object.assign(place.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })
      own.style.transform = `scale(${box.width / width})`
    })
  }

  return {
    arrange,
    /** The preview's document, when it has drawn the deck. */
    follow(next) {
      const found = next?.querySelector('deck-stage')
      if (!found || found === stage) return
      watcher.disconnect(); styles.disconnect()
      page = next; stage = found; restyle = true
      watcher.observe(stage, { subtree: true, childList: true, characterData: true, attributes: true })
      styles.observe(page.head, { subtree: true, childList: true, characterData: true, attributes: true })
      styles.observe(page.documentElement, { attributes: true })
      soon()
    },
    stop() { watcher.disconnect(); styles.disconnect(); clearTimeout(timer) },
  }
}
