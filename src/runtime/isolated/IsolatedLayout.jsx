// A deck's own layout that is code (layout.jsx), where that code must not
// reach this page. It is drawn out of sight in an isolated frame, once for a
// slide's text; what it drew comes back as text and is put on the slide,
// with mdeck's own parts, the slide's text among them, in their places. So
// the slide can be edited, printed and stepped through as any other.
import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { HtmlContent, MarkdownRegion, Picture } from '../../layouts/layoutApi.jsx'
import { connectFrame, pageFor } from './IsolatedPart.jsx'

const PARTS = { HtmlContent, MarkdownRegion, Picture }
const MARK = 'mdeck-part'

// ─── The frame ────────────────────────────────────────────────────────────

let open = null, waiting = new Map(), count = 0
const queue = []
function start() {
  const frame = Object.assign(document.createElement('iframe'), { title: 'Layouts', tabIndex: -1, srcdoc: pageFor({ links: [] }) })
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position: fixed; left: -4000px; top: 0; width: 1920px; height: 1080px; border: 0; visibility: hidden;'
  connectFrame(frame, {
    receive: ({ layout }) => { if (layout) { waiting.get(layout.id)?.(layout); waiting.delete(layout.id) } },
    onPort: send => { open = send; for (const message of queue.splice(0)) open(message) },
    onLeft: () => { frame.remove(); open = null; start = () => {}; for (const done of waiting.values()) done({ problem: 'It tried to open another page' }) },
  })
  // Not into <body>, which the slides are drawn into.
  document.documentElement.append(frame)
  start = () => {}
}
const drawn = new Map()
function draw(part, context) {
  const text = JSON.stringify(context)
  const key = `${part.entry}\n${text}`
  if (!drawn.has(key)) {
    // What was drawn for texts long gone.
    if (drawn.size > 300) drawn.delete(drawn.keys().next().value)
    drawn.set(key, new Promise(done => {
      start()
      const id = ++count
      const finish = result => { clearTimeout(late); done(result) }
      const late = setTimeout(() => finish({ problem: 'It did not appear' }), 15000)
      waiting.set(id, finish)
      const message = { drawLayout: { id, ...part, context: JSON.parse(text) } }
      if (open) open(message); else queue.push(message)
    }).then(result => { const ready = result.problem ? result : { nodes: vnodesOf(result.html), css: result.css }; drawn.set(key, ready); return ready }))
  }
  return drawn.get(key)
}

// ─── What came back ───────────────────────────────────────────────────────

const NEVER = /^(script|iframe|object|embed|link|meta|base|template)$/
function vnodeOf(node, key) {
  if (node.nodeType === 3) return node.data
  if (node.nodeType !== 1 || NEVER.test(node.localName)) return null
  const children = [...node.childNodes].map(vnodeOf)
  if (node.localName === MARK) {
    const Part = PARTS[node.dataset.name]
    let props = {}
    try { props = JSON.parse(node.dataset.props) } catch {}
    return Part ? h(Part, { ...props, key }, ...children) : null
  }
  const attributes = Object.fromEntries([...node.attributes].filter(({ name, value }) => !/^on/i.test(name) && !/^\s*javascript:/i.test(value)).map(({ name, value }) => [name, value]))
  return h(node.localName, { ...attributes, key }, ...children)
}
const vnodesOf = html => [...new DOMParser().parseFromString(`<body>${html}`, 'text/html').body.childNodes].map(vnodeOf)

const styled = new Set()
function addStyle(css) {
  if (!css || styled.has(css)) return
  styled.add(css)
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }))
}

/** `load()` resolves to { entry, styles, bundle }; the rest is what a layout gets (renderSlide.jsx). */
export function IsolatedLayout({ load, name, pages, ...context }) {
  const [state, setState] = useState(null)
  const text = JSON.stringify(context)
  useEffect(() => {
    let gone = false
    const show = result => { if (gone) return; addStyle(result.css); setState(result) }
    load().then(part => draw(part, context)).then(show, error => show({ problem: error.message }))
    return () => { gone = true }
  }, [text, load])
  if (!state) return <div class="slide-body" data-part-waiting />
  if (state.problem) return <div class="slide-body"><div class="dataview-problem" role="alert"><strong>{name}</strong><ul><li>{state.problem}</li></ul></div></div>
  return state.nodes
}
