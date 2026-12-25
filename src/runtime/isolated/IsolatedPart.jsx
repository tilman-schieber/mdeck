// A part of a slide whose code must not reach this page: a deck's own
// components and dataviews in the browser-only editor, where this page has the
// person's decks and keys, and what an AI wrote, until it is accepted. The
// code runs in a sandboxed frame (frame.jsx) that has neither an address nor
// storage nor a network. The slide around it goes on as with any other part:
// its height, its steps, its presenter's buttons and the values shared between
// windows pass through one port.
import { h } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { currentView, mayChangeShared, setShared, sharedValues, subscribeAllShared } from '../shared.js'
import { deckLanguage } from '../../core/labels.js'
import { SCRIPT, SCRIPT_TEXT } from './scriptAddress.js'
import { useFollowLink, useJoinLink, useRoom } from '../../live/client.js'

const script = () => new URL(SCRIPT, document.baseURI).href

// ─── The look of the page, as every frame gets it ─────────────────────────

let look = null
const lookListeners = new Set()
const TEXT_ONLY = /url\(\s*(["']?)(?!data:|#)[^"')]*\1\s*\)/g
function readLook() {
  const texts = []
  for (const sheet of document.styleSheets) {
    if (sheet.disabled) continue
    // Another site's sheet, a font service's, goes along as a link.
    try { for (const rule of sheet.cssRules) texts.push(rule.cssText) } catch {}
  }
  return { css: texts.join('\n').replace(TEXT_ONLY, 'url("data:,")'), links: [...document.querySelectorAll('link[data-deck-theme-font]')].map(link => link.href) }
}
const currentLook = () => look ??= readLook()
let lookTimer = 0
function watchLook() {
  watchLook = () => {}
  new MutationObserver(() => { clearTimeout(lookTimer); lookTimer = setTimeout(() => { look = null; for (const listener of lookListeners) listener() }, 30) }).observe(document.head, { childList: true, subtree: true, characterData: true })
}

const originOf = href => { try { return new URL(href).origin } catch { return '' } }
export function pageFor({ links }) {
  const fonts = [...new Set([...links.map(originOf), ...(links.some(link => /fonts\.googleapis\.com/.test(link)) ? ['https://fonts.gstatic.com'] : [])])].filter(Boolean).join(' ')
  const scriptAddress = script()
  const policy = `default-src 'none'; script-src ${SCRIPT_TEXT ? "'unsafe-inline'" : scriptAddress} 'unsafe-eval'; style-src 'unsafe-inline' ${fonts}; font-src data: ${fonts}; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'`
  // &#45; is a hyphen: written out, vite-plugin-singlefile takes this for the
  // policy of the page it makes, and warns at every build.
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content&#45;Security-Policy" content="${policy.replace(/"/g, '&quot;')}"></head><body>${SCRIPT_TEXT ? `<script>${SCRIPT_TEXT}</script>` : `<script src="${scriptAddress.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></script>`}</body></html>`
}

/**
 * Opens the port to a frame once its script is there: `receive(message)` gets
 * what comes, `onLeft` is called when the frame went to another page. Only the
 * first page in the frame ever gets the port. Returns what closes it.
 */
export function connectFrame(frame, { onPort, receive, onLeft = () => {} }) {
  const { port1, port2 } = new MessageChannel()
  let given = false, loads = 0
  port1.onmessage = ({ data }) => { if (data && typeof data === 'object') receive(data) }
  const ready = event => {
    if (given || event.source !== frame.contentWindow || event.data?.mdeckPart !== 'ready') return
    given = true
    frame.contentWindow.postMessage('port', '*', [port2])
    onPort(message => port1.postMessage(message))
  }
  const load = () => { if (++loads > 1) { port1.close(); onLeft() } }
  window.addEventListener('message', ready)
  frame.addEventListener('load', load)
  return () => { window.removeEventListener('message', ready); frame.removeEventListener('load', load); port1.close() }
}

// ─── Its place ────────────────────────────────────────────────────────────

const attributesOf = element => Object.fromEntries([...element.attributes].filter(({ name }) => !/^on/i.test(name)).map(({ name, value }) => [name, value]))
function around(element) {
  const list = []
  for (let node = element; node && node !== document.body; node = node.parentElement ?? node.getRootNode().host) list.unshift(node)
  return list
}
function placeOf(element) {
  const drawn = getComputedStyle(element)
  const html = attributesOf(document.documentElement)
  html.style = `${html.style ?? ''}; color-scheme: ${getComputedStyle(document.documentElement).colorScheme}`
  for (const name of ['--deck-design-w', '--deck-design-h']) html.style += `; ${name}: ${drawn.getPropertyValue(name) || 'initial'}`
  return { html, body: attributesOf(document.body), around: around(element).map(node => ({ tag: node.localName, attributes: attributesOf(node) })), fontSize: drawn.fontSize, color: drawn.color }
}

const HOOKS = { useRoom, useJoinLink, useFollowLink }
// A room server's answers for the frame, and its reset and state back.
function LiveBridge({ keyName, hook, room, post, calls }) {
  const { reset, setState, ...state } = HOOKS[hook](room)
  calls.set(keyName, { reset, setState })
  const text = JSON.stringify(state)
  useEffect(() => { post({ live: { key: keyName, state } }) }, [text])
  return null
}

// Only pictures, films, sound and fonts of the deck's own folder.
async function deckFile(ref) {
  const base = new URL('./', document.baseURI).href
  const url = new URL(ref, base)
  if (!url.href.startsWith(base) || /(^|\/)(__mdeck|_mdeck|@)/.test(url.pathname)) return null
  const answer = await fetch(url)
  return answer.ok && /^(image|video|audio|font)\//.test(answer.headers.get('Content-Type') ?? '') ? answer.blob() : null
}

const wholeNumber = (value, most) => Number.isFinite(value) ? Math.max(0, Math.min(most, Math.round(value))) : 0
const text = (value, most = 200) => typeof value === 'string' ? value.slice(0, most) : ''

/** The frames of this page that are being drawn, for pictures of its slides (freezeParts). */
const frames = new Map()

/**
 * `bundle` holds the code (partBundle.js), `entry` the module whose default
 * export is drawn with `props`. `onProblem(message)` and `onDrawn()` tell a
 * page that checks the part.
 */
export function IsolatedPart({ bundle, entry, styles = [], props = {}, title = 'Interactive part', onProblem, onDrawn }) {
  const wrapper = useRef(), frame = useRef(), markers = useRef(), post = useRef(() => {}), calls = useRef(new Map())
  const [height, setHeight] = useState(0)
  const [steps, setSteps] = useState([])
  const [controls, setControls] = useState([])
  const [watched, setWatched] = useState([])
  const [problem, setProblem] = useState(null)
  const page = useRef(null)
  page.current ??= pageFor(currentLook())
  const propsText = JSON.stringify(props)
  const latest = useRef(props)
  latest.current = props

  useLayoutEffect(() => {
    watchLook()
    const snapshots = new Map()
    let open = null, drawn = false, stopShared = null, own = false
    const fail = message => { setProblem(message); onProblem?.(message); state.settled = true }
    const state = { settled: false, ready: () => state.settled, snapshot: () => new Promise(done => { if (!open) return done(null); const id = Math.random().toString(36); snapshots.set(id, done); open({ snapshot: id }); setTimeout(() => done(null), 2000) }) }
    frames.set(wrapper.current, state)
    const RECEIVE = {
      height: value => setHeight(wholeNumber(value, 20000)),
      steps: list => Array.isArray(list) && setSteps(list.slice(0, 200).map(({ step, drawing }) => ({ step: text(step, 20), drawing: !!drawing }))),
      controls: list => Array.isArray(list) && setControls(list.slice(0, 20).map(({ label, icon, pressed, disabled }) => ({ label: text(label) || title, icon: text(icon, 40), pressed: ['true', 'false'].includes(pressed) ? pressed : undefined, disabled: !!disabled }))),
      problem: message => fail(text(message, 500) || 'It stopped working'),
      drawn: () => { drawn = state.settled = true; onDrawn?.() },
      shared: message => {
        if (message?.type !== 'shared' && message?.type !== 'shared-ask') return
        // A part that uses shared values hears of all of them from now on.
        stopShared ??= subscribeAllShared((name, value) => { if (!own) open?.({ shared: { type: 'shared', name, value } }) })
        if (message.type === 'shared-ask') for (const [name, value] of sharedValues()) open({ shared: { type: 'shared', name, value, replay: true } })
        if (message.type === 'shared' && typeof message.name === 'string') { own = true; try { setShared(message.name, message.value) } finally { own = false } }
      },
      live: ({ watch, call }) => {
        if (watch && HOOKS[watch.hook]) setWatched(list => list.some(({ key }) => key === watch.key) || list.length > 20 ? list : [...list, { key: watch.key, hook: watch.hook, room: watch.room == null ? null : String(watch.room) }])
        if (call && ['reset', 'setState'].includes(call.method)) Promise.resolve(calls.current.get(call.key)?.[call.method]?.(call.value)).then(() => open({ live: { answer: { id: call.id } } }), error => open({ live: { answer: { id: call.id, error: error.message } } }))
      },
      file: ref => { if (typeof ref === 'string') deckFile(ref).then(blob => { if (blob) open({ file: { ref, blob } }) }, () => {}) },
      key: ({ key, code, shiftKey, repeat } = {}) => {
        if (new URLSearchParams(location.search).get('editor') === '1') return
        wrapper.current?.dispatchEvent(new KeyboardEvent('keydown', { key: text(key, 20), code: text(code, 20), shiftKey: !!shiftKey, repeat: !!repeat, bubbles: true, cancelable: true }))
      },
      snapshot: ({ id, html, css }) => { snapshots.get(id)?.({ html: String(html), css: String(css) }); snapshots.delete(id) },
    }
    const receive = data => {
      for (const [name, value] of Object.entries(data)) if (Object.hasOwn(RECEIVE, name)) try { RECEIVE[name](value) } catch (error) { console.warn(error) }
    }
    const disconnect = connectFrame(frame.current, {
      receive,
      onLeft: () => { open = null; post.current = () => {}; fail('It tried to open another page') },
      onPort: send => {
        open = post.current = message => { try { send(message) } catch (error) { console.warn(error) } }
        open({ start: { entry, styles, bundle, props: latest.current, place: { ...placeOf(wrapper.current), look: currentLook() }, view: currentView(), changes: mayChangeShared(), language: { lang: deckLanguage() } } })
      },
    })
    const replace = withLook => { if (open && wrapper.current?.isConnected) open({ place: { ...placeOf(wrapper.current), ...(withLook ? { look: currentLook() } : {}) } }) }
    const newLook = () => replace(true)
    lookListeners.add(newLook)
    const observer = new MutationObserver(() => replace(false))
    for (const element of [document.documentElement, ...around(wrapper.current)]) observer.observe(element, { attributes: true })
    const late = setTimeout(() => { if (!drawn) fail('It did not appear') }, 20000)
    return () => { clearTimeout(late); observer.disconnect(); lookListeners.delete(newLook); disconnect(); stopShared?.(); frames.delete(wrapper.current) }
  }, [bundle, entry])

  useEffect(() => { post.current({ props: latest.current }) }, [propsText])

  // The stage shows and hides the marks; the frame does the same with what they stand for.
  useEffect(() => {
    const box = markers.current
    if (!box) return
    const tell = () => post.current({ steps: [...box.querySelectorAll('[data-step]')].map(mark => mark.hasAttribute('data-step-visible')) })
    const observer = new MutationObserver(tell)
    observer.observe(box, { subtree: true, attributes: true, attributeFilter: ['data-step-visible'] })
    // New steps: the stage goes through the slide's again.
    box.closest('deck-stage')?.dispatchEvent(new CustomEvent('stepschange', { bubbles: false }))
    tell()
    return () => observer.disconnect()
  }, [JSON.stringify(steps)])

  // Those of a drawing are numbered, so theirs stand in a drawing too.
  const drawings = steps.some(({ drawing }) => drawing)
  const marks = steps.map(({ step, drawing }, i) => h(drawing ? 'g' : 'span', { key: i, 'data-step': step }))
  return <div ref={wrapper} class="isolated-part" style={{ width: '100%', position: 'relative' }}>
    {problem && <div class="dataview-problem" role="alert"><strong>{title}</strong><ul><li>{problem}</li></ul></div>}
    <iframe ref={frame} title={title} sandbox="allow-scripts" srcdoc={page.current} scrolling="no" style={{ display: problem ? 'none' : 'block', width: '100%', height: `${height}px`, border: 0, background: 'transparent', colorScheme: 'normal' }} />
    <div ref={markers} hidden>
      {drawings ? <svg>{marks}</svg> : marks}
      {controls.map(({ label, icon, pressed, disabled }, i) => <button key={i} type="button" tabIndex={-1} data-presenter-control={label} data-presenter-icon={icon || undefined} aria-pressed={pressed} disabled={disabled} onClick={() => post.current({ press: i })} />)}
    </div>
    {watched.map(({ key, hook, room }) => <LiveBridge key={key} keyName={key} hook={hook} room={room} post={message => post.current(message)} calls={calls.current} />)}
  </div>
}

/** Whether every part on this page has been drawn, or failed. */
export const partsReady = () => [...frames.values()].every(state => state.ready())

/** What the parts within an element show, as `{ html, css }` each. */
export const partPictures = within => Promise.all([...frames].filter(([wrapper]) => within.contains(wrapper)).map(([, state]) => state.snapshot()))

/**
 * Puts what each part shows in the place of its frame, for pictures of the
 * slides: a picture cannot look into a frame. The text came from code that
 * is not trusted, so what could run or load is taken out.
 */
export async function freezeParts() {
  for (const [wrapper, state] of [...frames]) {
    const shot = wrapper.isConnected && await state.snapshot()
    if (!shot) continue
    const { body } = new DOMParser().parseFromString(shot.html, 'text/html')
    for (const element of body.querySelectorAll('*')) {
      if (/^(script|iframe|object|embed|link|meta|base)$/.test(element.localName)) { element.remove(); continue }
      for (const { name, value } of [...element.attributes]) if (/^on/i.test(name) || /^\s*javascript:/i.test(value)) element.removeAttribute(name)
    }
    const still = document.createElement('div')
    if (shot.css) still.append(Object.assign(document.createElement('style'), { textContent: shot.css }))
    still.append(...body.childNodes)
    wrapper.querySelector('iframe')?.replaceWith(still)
  }
}
