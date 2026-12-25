// Pictures of slides without a screenshot: a slide's elements and every style
// go into an SVG picture, which the browser draws onto a canvas. Such a
// picture may load nothing itself, so its pictures and fonts are set into it.
import { sharedDeck } from './share.js'

const dataUrl = blob => new Promise((done, fail) => { const reader = new FileReader(); reader.onload = () => done(reader.result); reader.onerror = () => fail(reader.error); reader.readAsDataURL(blob) })
const pause = ms => new Promise(done => setTimeout(done, ms))
const escaped = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const URLS = /url\(\s*(["']?)(.*?)\1\s*\)/g

/**
 * Opens the deck out of sight, as readers get it, with every step shown, for
 * `use({ page, slides, width, height })`: the window, its slides (and the
 * blank pages drawn on, as a PDF has them) and the size of a slide.
 */
export async function withSlides(options, use, { appearance = '', extraPages = false } = {}) {
  const shared = await sharedDeck(options)
  const frame = Object.assign(document.createElement('iframe'), { tabIndex: -1, title: 'Slides being drawn' })
  frame.style.cssText = 'position: fixed; left: -20000px; top: 0; width: 1920px; height: 1080px; border: 0;'
  window.mdeckPictures = shared
  frame.src = `./?view=deck&embedded=1&pictures=1${appearance ? `&appearance=${appearance}` : ''}`
  try {
    await new Promise(done => { frame.onload = done; document.body.append(frame) })
    const page = frame.contentWindow
    const stage = () => page.document.querySelector('deck-stage')
    const ready = () => stage()?.length > 0 && page.document.fonts.status === 'loaded' && [...page.document.images].every(image => image.complete) && page.mdeckParts?.ready()
    for (let tries = 0; tries < 600 && !ready(); tries++) await pause(50)
    if (!(stage()?.length > 0)) throw new Error(page.document.body.innerText.trim().slice(0, 300) || 'The slides did not open')
    const width = stage().designWidth, height = stage().designHeight
    Object.assign(frame.style, { width: `${width}px`, height: `${height}px` })
    stage().printing = true
    // Charts and the like draw their finished state, and code finds its size.
    await pause(400)
    for (let tries = 0; tries < 100 && !ready(); tries++) await pause(50)
    await page.mdeckParts.freeze()
    const slides = [...stage().querySelectorAll(':scope > section')].filter(slide => !slide.hasAttribute('data-extra-page') || (extraPages && !slide.hasAttribute('data-stage-only') && !slide.slot))
    // Each on its own at the stage's place, whichever is on screen.
    for (const slide of slides) slide.style.setProperty('visibility', 'visible', 'important')
    return await use({ page, slides, width, height })
  } finally { frame.remove(); delete window.mdeckPictures }
}

// Every address is fetched once; what cannot be had is left out.
function fetcher(missing) {
  const got = new Map()
  return url => {
    if (url.startsWith('data:')) return Promise.resolve(url)
    if (!got.has(url)) {
      got.set(url, fetch(url).then(async answer => {
        if (!answer.ok) throw new Error(`answered ${answer.status}`)
        return dataUrl(await answer.blob())
      }).catch(() => { missing.add(url); return null }))
    }
    return got.get(url)
  }
}

async function replaceUrls(text, from, get) {
  const urls = new Set([...text.matchAll(URLS)].map(([, , url]) => url).filter(url => url && !/^(data:|#)/.test(url)))
  const set = new Map()
  for (const url of urls) { try { set.set(url, await get(new URL(url, from).href)) } catch {} }
  return text.replace(URLS, (all, _, url) => set.has(url) ? `url("${set.get(url) ?? 'data:,'}")` : all)
}

async function sheetRules(page, sheet) {
  try { return [...sheet.cssRules] } catch {
    // Another site's stylesheet, a font service's: only its text can be read.
    const answer = await fetch(sheet.href)
    const own = new page.CSSStyleSheet()
    own.replaceSync(answer.ok ? await answer.text() : '')
    return [...own.cssRules]
  }
}

const plain = value => String(value).replace(/["']/g, '').trim().toLowerCase()
const weights = value => plain(value).replace('normal', '400').replace('bold', '700').split(/\s+/).join(' ')

// The page's styles as one text, with the fonts that are in use.
async function styleText(page, get) {
  const used = [...page.document.fonts].filter(face => face.status === 'loaded')
  const inUse = ({ style }) => used.some(face => plain(face.family) === plain(style.getPropertyValue('font-family'))
    && weights(face.weight) === weights(style.getPropertyValue('font-weight') || '400')
    && plain(face.style) === plain(style.getPropertyValue('font-style') || 'normal')
    && (!style.getPropertyValue('unicode-range') || plain(face.unicodeRange).replace(/\s/g, '') === plain(style.getPropertyValue('unicode-range')).replace(/\s/g, '')))
  const texts = []
  const read = async (sheet, href) => {
    let rules
    try { rules = await sheetRules(page, sheet) } catch { return }
    const from = sheet.href ?? href
    for (const rule of rules) {
      if (rule.styleSheet) { await read(rule.styleSheet, from); continue }
      if (rule.constructor.name === 'CSSFontFaceRule' || /^@font-face/.test(rule.cssText)) {
        if (!inUse(rule)) continue
        // One file is enough: the first, which is the smallest where there are several.
        const [first] = rule.style.getPropertyValue('src').matchAll(URLS)
        const file = first && await get(new URL(first[2], from).href)
        if (file) texts.push(rule.cssText.replace(/src:\s*(?:url\((?:"[^"]*"|'[^']*'|[^)]*)\)|[^;])*;/, () => `src: url("${file}");`))
        continue
      }
      texts.push(await replaceUrls(rule.cssText, from, get))
    }
  }
  for (const sheet of [...page.document.styleSheets, ...page.document.adoptedStyleSheets ?? []]) if (!sheet.disabled) await read(sheet, page.document.baseURI)
  // Inside the picture the SVG stands where <html> does.
  return `${texts.join('\n').replace(/(^|[\s,{}>])html(?=[\s,{.[:#>])/g, '$1:root')}
*, *::before, *::after { animation-delay: -1000s !important; animation-play-state: paused !important; transition: none !important; caret-color: transparent !important; }`
}

const SAFARI = /^((?!chrome|android).)*applewebkit/i.test(navigator.userAgent)
const SVG = 'http://www.w3.org/2000/svg'

// What an element shows that its markup does not say.
async function settle(from, to, page, get) {
  const pairs = [[from, to]]
  const originals = from.querySelectorAll('*'), copies = to.querySelectorAll('*')
  originals.forEach((element, i) => pairs.push([element, copies[i]]))
  const replaced = []
  for (const [original, copy] of pairs) {
    for (const { name } of [...copy.attributes]) if (!/^[A-Za-z_][\w.-]*$/.test(name) && !(copy.namespaceURI === SVG && /^(xlink|xml|xmlns):[a-z]+$/.test(name))) copy.removeAttribute(name)
    if (copy.getAttribute('style')?.includes('url(')) copy.setAttribute('style', await replaceUrls(copy.getAttribute('style'), page.document.baseURI, get))
    const tag = original.localName
    if (tag === 'script') replaced.push([copy, null])
    else if (tag === 'img') {
      copy.removeAttribute('srcset'); copy.removeAttribute('loading')
      copy.setAttribute('src', (original.currentSrc && await get(original.currentSrc)) || 'data:,')
    } else if (tag === 'source') replaced.push([copy, null])
    else if (tag === 'image' && original.namespaceURI === SVG) {
      const at = original.href?.baseVal
      if (at && !at.startsWith('#')) { copy.removeAttribute('xlink:href'); copy.setAttribute('href', await get(new URL(at, page.document.baseURI).href) ?? 'data:,') }
    } else if (tag === 'input') { if (original.checked) copy.setAttribute('checked', ''); if (!/^(file|password)$/.test(original.type)) copy.setAttribute('value', original.value) }
    else if (tag === 'textarea') copy.textContent = original.value
    else if (tag === 'canvas' || tag === 'video' || tag === 'iframe') {
      // A video shows its first picture, a page from elsewhere an empty box.
      const box = page.document.createElement(tag === 'iframe' ? 'div' : 'img')
      for (const { name, value } of copy.attributes) if (['class', 'style', 'width', 'height', 'id'].includes(name)) box.setAttribute(name, value)
      const drawn = page.getComputedStyle(original)
      box.style.width = drawn.width; box.style.height = drawn.height
      if (tag !== 'iframe') {
        box.style.objectFit = tag === 'video' ? drawn.objectFit : 'fill'
        box.setAttribute('src', stillOf(original, page) ?? (original.poster && await get(original.poster)) ?? 'data:,')
      }
      replaced.push([copy, box])
    }
  }
  // A comment may hold what XML does not allow.
  const comments = page.document.createTreeWalker(to, page.NodeFilter.SHOW_COMMENT), found = []
  while (comments.nextNode()) found.push(comments.currentNode)
  for (const comment of found) comment.remove()
  for (const [copy, box] of replaced) if (box) copy.replaceWith(box); else copy.remove()
}

function stillOf(element, page) {
  try {
    if (element.localName === 'canvas') return element.width && element.height ? element.toDataURL() : null
    if (!element.videoWidth || element.readyState < 2) return null
    const still = Object.assign(page.document.createElement('canvas'), { width: element.videoWidth, height: element.videoHeight })
    still.getContext('2d').drawImage(element, 0, 0)
    return still.toDataURL()
  } catch { return null }
}

const attributes = (element, but = []) => [...element.attributes].filter(({ name }) => /^[A-Za-z_][\w.-]*$/.test(name) && !['xmlns', ...but].includes(name)).map(({ name, value }) => ` ${name}="${escaped(value).replace(/"/g, '&quot;')}"`).join('')

/**
 * Draws slides of a page `withSlides` opened. Returns `draw(slide, scale)`,
 * which answers a canvas, and `missing`, the addresses that could not be read.
 */
export async function pictures({ page, width, height }) {
  const missing = new Set()
  const get = fetcher(missing)
  const { documentElement: root, body } = page.document
  const styles = escaped(await styleText(page, get))
  async function draw(slide, scale = 1) {
    const copy = slide.cloneNode(true)
    await settle(slide, copy, page, get)
    copy.style.cssText += '; position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; box-sizing: border-box !important; overflow: hidden; opacity: 1; visibility: visible !important; margin: 0;'
    // The elements around a slide, for styles that ask for them.
    let inside = new XMLSerializer().serializeToString(copy)
    for (let around = slide.parentElement; around && around !== root; around = around.parentElement) {
      const place = around === body ? 'margin: 0;' : around.localName === 'deck-stage' ? 'display: block; background: #fff;' : ''
      inside = `<${around.localName} xmlns="http://www.w3.org/1999/xhtml"${attributes(around, ['style'])} style="${escaped(around.getAttribute('style') ?? '').replace(/"/g, '&quot;')};${place} position: relative; width: ${width}px; height: ${height}px; overflow: hidden;">${inside}</${around.localName}>`
    }
    // Safari does not scale what stands in a foreignObject with the picture
    // around it; there, the elements are scaled themselves.
    if (SAFARI) inside = `<div xmlns="http://www.w3.org/1999/xhtml" style="width: ${width}px; height: ${height}px; transform: scale(${scale}); transform-origin: 0 0;">${inside}</div>`
    const [across, down] = SAFARI ? [width * scale, height * scale] : [width, height]
    // XML knows no control characters.
    const svg = `<svg xmlns="${SVG}"${attributes(root, ['width', 'height', 'viewBox'])} width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="0 0 ${across} ${down}"><style>${styles}</style><foreignObject x="0" y="0" width="${across}" height="${down}">${inside}</foreignObject></svg>`.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    const image = new Image()
    // A blob's address would lock the canvas in Chrome.
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    try { await image.decode() } catch {
      const said = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')?.textContent.trim().split('\n')[0]
      throw new Error(`A slide could not be drawn${said ? ` (${said.slice(0, 160)})` : ''}`)
    }
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width * scale), height: Math.round(height * scale) })
    const context = canvas.getContext('2d', { alpha: false })
    const paint = () => { context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height) }
    paint()
    // Safari draws before the fonts and pictures inside are ready.
    if (SAFARI) for (let again = 0; again < 3; again++) { await pause(80); paint() }
    return canvas
  }
  return { draw, missing }
}

export const blobOf = (canvas, type, quality) => new Promise((done, fail) => canvas.toBlob(blob => blob ? done(blob) : fail(new Error('The browser did not make a picture of the slide')), type, quality))

/** The words of a slide with their places, and its links, for a PDF. */
export function wordsOf(slide, page) {
  const frame = slide.getBoundingClientRect()
  const place = ({ left, top, width, height }) => ({ x: left - frame.left, y: top - frame.top, width, height })
  const inside = ({ x, y, width, height }) => width > 0 && height > 0 && x + width > 0 && y + height > 0 && x < frame.width && y < frame.height
  const words = [], links = []
  const walker = page.document.createTreeWalker(slide, page.NodeFilter.SHOW_TEXT)
  const range = page.document.createRange()
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const element = text.parentElement
    if (!text.data.trim() || element.closest('.katex-mathml, script, style, .dataview-sr, [data-slide-copy]')) continue
    const style = page.getComputedStyle(element)
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue
    for (const found of text.data.matchAll(/\S+/g)) {
      range.setStart(text, found.index); range.setEnd(text, found.index + found[0].length)
      const box = place(range.getClientRects()[0] ?? { width: 0 })
      if (inside(box)) words.push({ text: found[0], ...box })
    }
  }
  for (const link of slide.querySelectorAll('a[href]')) {
    if (!/^(https?|mailto):/.test(link.href) || link.getAttribute('href').startsWith('#')) continue
    for (const rect of link.getClientRects()) { const box = place(rect); if (inside(box)) links.push({ url: link.href, ...box }) }
  }
  return { words, links }
}
