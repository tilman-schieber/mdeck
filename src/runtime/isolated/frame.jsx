// What runs inside the frame of an isolated part (IsolatedPart.jsx): code of
// a deck, or code an AI wrote, in a page of its own that has no address, no
// storage, no network, and no way to the page around it but the port that page
// handed over. Built into one script by build/partScript.js.
import { h, render, Component } from 'preact'
import * as preact from 'preact'
import * as hooks from 'preact/hooks'
import * as jsxRuntime from 'preact/jsx-runtime'
import '../preactCompat.js'
import '../markedSetup.js'
import * as component from '../component.js'
import * as dataview from '../../dataviews/api.js'
import { connectShared, receiveShared, setView } from '../shared.js'
import { setDeckLanguage } from '../../core/labels.js'
import * as layout from './layoutParts.jsx'
import * as live from './liveParts.js'

const asImport = module => ({ ...module, default: module.default ?? module, __esModule: true })
const HOST = Object.fromEntries(Object.entries({
  preact, 'preact/hooks': hooks, 'preact/jsx-runtime': jsxRuntime, 'react/jsx-runtime': jsxRuntime,
  'mdeck/component': component, 'mdeck/dataview': dataview, 'mdeck/layout': layout, 'mdeck/live': live,
}).map(([name, module]) => [name, asImport(module)]))
// Only for a part that asks for React: it changes how every element is drawn,
// and in `mdeck run` it is not there for the others either.
const REACT = ['preact/compat', 'react', 'react-dom']
async function withReact(bundle) {
  if (HOST.react || !Object.values(bundle).some(({ code }) => code && REACT.some(name => code.includes(`'${name}'`) || code.includes(`"${name}"`)))) return
  const compat = asImport(await import('preact/compat'))
  for (const name of REACT) HOST[name] = compat
}

let port = null
const tell = (message, transfer) => port?.postMessage(message, transfer)
const said = error => String(error?.message ?? error).slice(0, 500)

// ─── The code ─────────────────────────────────────────────────────────────

// The modules came along whole (partBundle.js): each with what its imports are.
let modules = {}
const loaded = new Map()
const addedStyles = []
function addStyle(text) { addedStyles.push(text); document.head.append(Object.assign(document.createElement('style'), { textContent: text })) }
function load(id) {
  if (loaded.has(id)) return loaded.get(id).exports
  const own = modules[id]
  const module = { exports: {} }
  loaded.set(id, module)
  if (own.value !== undefined) module.exports = own.wrapped ? { __esModule: true, default: own.value } : own.value
  if (own.css) addStyle(own.css)
  if (own.code) {
    const find = name => {
      const target = own.imports?.[name]
      if (target === 'none') return {}
      if (target) return load(target)
      if (Object.hasOwn(HOST, name)) return HOST[name]
      throw new Error(`"${name}" is not there for this part`)
    }
    try { new Function('require', 'module', 'exports', 'global', own.code)(find, module, module.exports, globalThis) } catch (error) { loaded.delete(id); throw error }
  }
  return module.exports
}
function componentOf(entry, styles = []) {
  const { default: Part } = load(entry)
  if (typeof Part !== 'function') throw new Error('The file has no component as its default export')
  styles.forEach(load)
  return Part
}

class Guard extends Component {
  componentDidCatch(error) { tell({ problem: said(error) }); this.setState({ failed: true }) }
  render({ children }, { failed }) { return failed ? null : children }
}

// ─── Its place on the slide ───────────────────────────────────────────────

// The elements around the part, without a box of their own, so that the
// theme's rules and what they pass down hold here as on the slide.
let chain = [], root = null, lookText = null
const setAttributes = (element, attributes) => {
  for (const { name } of [...element.attributes]) if (!(name in attributes)) element.removeAttribute(name)
  for (const [name, value] of Object.entries(attributes)) if (element.getAttribute(name) !== value) try { element.setAttribute(name, value) } catch {}
}
function setPlace({ html, body, around, look, fontSize, color }) {
  if (look !== undefined && look.css !== lookText) {
    lookText = look.css
    let style = document.getElementById('look')
    if (!style) { style = Object.assign(document.createElement('style'), { id: 'look' }); document.head.prepend(style) }
    style.textContent = look.css
    for (const link of document.querySelectorAll('link')) link.remove()
    for (const href of look.links) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }))
  }
  setAttributes(document.documentElement, html)
  setAttributes(document.body, body)
  document.documentElement.style.cssText += '; margin: 0 !important; padding: 0 !important; overflow: hidden !important; background: transparent !important; height: auto !important; min-height: 0 !important;'
  document.body.style.cssText += '; display: block !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; background: transparent !important; height: auto !important; min-height: 0 !important; position: static !important;'
  if (chain.map(element => element.localName).join() !== around.map(({ tag }) => tag).join()) {
    const next = around.map(({ tag }) => document.createElement(tag))
    next.forEach((element, i) => (next[i - 1] ?? document.body).append(element))
    root ??= document.createElement('div')
    ;(next.at(-1) ?? document.body).append(root)
    chain[0]?.remove()
    chain = next
  }
  around.forEach(({ attributes }, i) => {
    const before = chain[i].hasAttribute('data-deck-static')
    setAttributes(chain[i], attributes)
    chain[i].style.setProperty('display', 'contents', 'important')
    // As the stage says it to parts on the slide (deck-stage.js).
    if (chain[i].localName === 'deck-stage' && before !== chain[i].hasAttribute('data-deck-static')) chain[i].dispatchEvent(new CustomEvent('printchange', { detail: { printing: !before } }))
  })
  // Where a rule counts neighbours, the slide knows better.
  root.style.cssText = 'display: flow-root;'
  const drawn = getComputedStyle(root)
  if (fontSize && drawn.fontSize !== fontSize) root.style.fontSize = fontSize
  if (color && drawn.color !== color) root.style.color = color
}

// ─── What the slide has to know ───────────────────────────────────────────

const stepsIn = () => [...root.querySelectorAll('[data-step]')]
const controlsIn = () => [...root.querySelectorAll('[data-presenter-control]')]
const last = {}
const tellNew = (name, value) => { const text = JSON.stringify(value); if (last[name] !== text) { last[name] = text; tell({ [name]: value }) } }
let shownSteps = []
function applySteps() { stepsIn().forEach((element, i) => element.toggleAttribute('data-step-visible', !!shownSteps[i])) }
function report() {
  if (!root) return
  tellNew('height', Math.ceil(root.getBoundingClientRect().height))
  tellNew('steps', stepsIn().map(element => ({ step: element.getAttribute('data-step'), drawing: !!element.closest('svg') })))
  tellNew('controls', controlsIn().map(element => ({
    label: element.getAttribute('data-presenter-control') || element.getAttribute('aria-label') || element.title || element.textContent.trim(),
    icon: element.getAttribute('data-presenter-icon') || null, pressed: element.getAttribute('aria-pressed'), disabled: !!element.disabled,
  })))
}

// Pictures and films of the deck: this page cannot load them, the slide can.
const asked = new Map()
const OWN = /^(?![a-z][a-z0-9+.-]*:|\/\/|#)/i
function wantFiles(within) {
  for (const element of within.querySelectorAll?.('[src], [poster], image[href]') ?? []) {
    for (const name of ['src', 'poster', 'href']) {
      const ref = element.getAttribute(name)
      if (!ref || !OWN.test(ref) || element.localName === 'script') continue
      if (!asked.has(ref)) { asked.set(ref, null); tell({ file: ref }) } else if (asked.get(ref)) element.setAttribute(name, asked.get(ref))
    }
  }
}
function gotFile({ ref, blob }) {
  asked.set(ref, URL.createObjectURL(blob))
  wantFiles(document)
}

const TYPING = 'input:not([type=button], [type=checkbox], [type=radio], [type=submit]), textarea, select, [contenteditable]'
// Keys the part has no use for steer the talk, as they do on the slide.
window.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.target.closest?.(TYPING) || event.ctrlKey || event.metaKey || event.altKey) return
  if ([' ', 'Enter'].includes(event.key) && event.target.closest?.('button, a, summary, [role=button], input')) return
  tell({ key: { key: event.key, code: event.code, shiftKey: event.shiftKey, repeat: event.repeat } })
})
window.addEventListener('error', event => tell({ problem: said(event.error ?? event.message) }))
window.addEventListener('unhandledrejection', event => tell({ problem: said(event.reason) }))

// The part as it looks now, as text: for pictures and the PDF of the slides.
function snapshot() {
  const copy = root.cloneNode(true)
  const now = root.querySelectorAll('*'), then = copy.querySelectorAll('*')
  now.forEach((element, i) => {
    if (element.localName === 'canvas') { const image = document.createElement('img'); for (const { name, value } of element.attributes) image.setAttribute(name, value); try { image.src = element.toDataURL() } catch {} ; image.style.width ||= `${element.clientWidth}px`; then[i].replaceWith(image) } else if (element.localName === 'input') { then[i].setAttribute('value', element.value); then[i].toggleAttribute('checked', element.checked) } else if (element.localName === 'textarea') then[i].textContent = element.value
    else if (element.localName === 'option') then[i].toggleAttribute('selected', element.selected)
  })
  for (const [ref, url] of asked) if (url) for (const element of copy.querySelectorAll('[src], [poster], image[href]')) for (const name of ['src', 'poster', 'href']) if (element.getAttribute(name) === url) element.setAttribute(name, ref)
  return { html: copy.innerHTML, css: addedStyles.join('\n') }
}

// ─── Layouts: drawn here, shown on the slide ──────────────────────────────

const pause = () => new Promise(done => setTimeout(done, 0))
async function drawLayout({ id, entry, styles, bundle, context }) {
  const place = document.createElement('div')
  try {
    await withReact(bundle)
    Object.assign(modules, bundle)
    const before = addedStyles.length
    const Layout = componentOf(entry, styles)
    let problem = null
    class Catch extends Component { componentDidCatch(error) { problem = error; this.setState({ failed: true }) } render({ children }, { failed }) { return failed ? null : children } }
    render(<Catch><Layout {...context} /></Catch>, place)
    await pause()
    if (problem) throw problem
    tell({ layout: { id, html: place.innerHTML, css: addedStyles.slice(before).join('\n') } })
  } catch (error) { tell({ layout: { id, problem: said(error) } }) } finally { render(null, place) }
}

// ─── From the page around it ──────────────────────────────────────────────

let current = null
function draw() {
  const { Part, props } = current
  render(<Guard><Part {...props} /></Guard>, root)
}
async function start({ entry, styles, bundle, props, place, view, changes, language }) {
  await withReact(bundle)
  setView(view, { changes })
  setDeckLanguage(language)
  modules = bundle
  setPlace(place)
  try { current = { Part: componentOf(entry, styles), props } } catch (error) { tell({ problem: said(error) }); return }
  draw()
  new ResizeObserver(report).observe(root)
  new MutationObserver(() => { applySteps(); wantFiles(root); report() }).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'poster', 'href', 'data-step', 'aria-pressed', 'aria-label', 'disabled', 'data-presenter-control', 'data-presenter-icon'] })
  wantFiles(root); applySteps(); report()
  const drawn = () => { report(); tell({ drawn: true }) }
  // Not only a frame: a window in the background draws none.
  Promise.race([document.fonts.ready, new Promise(done => setTimeout(done, 1500))]).then(() => setTimeout(drawn, 30))
}

const HANDLERS = {
  start, place: setPlace, drawLayout,
  props(props) { if (current) { current.props = props; draw() } },
  steps(steps) { shownSteps = steps; if (root) applySteps() },
  press(index) { controlsIn()[index]?.click() },
  shared: receiveShared, file: gotFile, live: live.receive,
  snapshot(id) { tell({ snapshot: { id, ...snapshot() } }) },
}
window.addEventListener('message', event => {
  if (port || event.source !== window.parent || !event.ports[0]) return
  port = event.ports[0]
  connectShared(message => tell({ shared: message }))
  live.connect(message => tell({ live: message }))
  port.onmessage = ({ data }) => { for (const [name, value] of Object.entries(data)) HANDLERS[name]?.(value) }
})
window.parent.postMessage({ mdeckPart: 'ready' }, '*')
