// What the editor shows over the slide: outlines, the grip to drag the selected
// thing by and the line where it would land; and in the strip above the slide
// (canvas.css) the bar for the selected thing, which so never covers any of it.
import { iconSvg } from '../../core/icons.js'

const STYLE = `
:host { all: initial; }
* { box-sizing: border-box; font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
.box { position: fixed; pointer-events: none; border-radius: 3px; }
.hover { border: 1.5px solid rgb(59 130 246 / 0.55); }
.selected { border: 2px solid #3b82f6; }
.selected.is-text { border: 1.5px solid #3b82f6; }
.line { position: fixed; pointer-events: none; height: 4px; border-radius: 2px; background: #3b82f6; }
.bar, .hint { position: fixed; top: 6px; left: 6px; right: 6px; margin: 0 auto; width: fit-content; }
.bar { display: flex; align-items: center; gap: 2px; padding: 2px; border-radius: 8px; background: #1c1c1e; color: #eee; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.12); white-space: nowrap; flex-wrap: wrap; justify-content: center; }
.hint { padding: 7px 0; color: #8e8e93; pointer-events: none; }
.bar button { appearance: none; border: 0; border-radius: 5px; background: transparent; color: inherit; height: 28px; min-width: 28px; padding: 0 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; }
.bar button:hover { background: #3a3a3e; }
.bar button[aria-pressed=true] { background: #27436a; }
.bar button:disabled { opacity: 0.35; cursor: default; }
.bar button:focus-visible, .bar input:focus-visible { outline: 2px solid #60a5fa; }
.bar hr { width: 1px; height: 18px; margin: 0 3px; border: 0; background: #48484c; }
.bar .name { padding: 0 8px; color: #b8b8bd; }
.bar .group { display: flex; gap: 1px; }
.bar input { width: 240px; max-width: calc(100vw - 60px); box-sizing: border-box; height: 28px; border: 1px solid #48484c; border-radius: 5px; background: #111; color: #eee; padding: 0 8px; }
.grip { position: fixed; width: 22px; height: 28px; border-radius: 5px; background: #1c1c1e; color: #ccc; display: flex; align-items: center; justify-content: center; cursor: grab; box-shadow: 0 1px 6px rgb(0 0 0 / 0.35); touch-action: none; }
.grip:hover { background: #3a3a3e; }
.edge { position: fixed; width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; touch-action: none; cursor: ew-resize; }
.edge.is-y { cursor: ns-resize; }
.edge i { width: 6px; height: 100%; border-radius: 3px; background: #3b82f6; box-shadow: 0 0 0 1.5px #fff, 0 1px 5px rgb(0 0 0 / 0.4); }
.edge.is-y i { width: 100%; height: 6px; }
.edge.is-xy { cursor: nwse-resize; }
.edge.is-xy i { width: 12px; height: 12px; }
.edge.is-arrow { cursor: crosshair; }
.edge.is-arrow i { width: 16px; height: 16px; border-radius: 50%; }
.edge.is-arrow i::after { content: ''; display: block; width: 6px; height: 6px; margin: 5px 0 0 3.5px; border: solid #fff; border-width: 2px 2px 0 0; rotate: 45deg; }
.edge.is-quiet:not(:hover) i { background: rgb(59 130 246 / 0.45); box-shadow: 0 0 0 1px rgb(255 255 255 / 0.6); }
.size { position: fixed; pointer-events: none; padding: 3px 8px; border-radius: 6px; background: #1c1c1e; color: #eee; white-space: nowrap; transform: translate(14px, 14px); }
/* The prompt in a text that is still empty: in the text's own type, where its first letter will be. */
.prompt { position: fixed; pointer-events: none; opacity: 0.4; white-space: nowrap; }
[hidden] { display: none !important; }
`

const place = (element, { left, top, width, height }, by = 0) => {
  Object.assign(element.style, { left: `${left - by}px`, top: `${top - by}px`, width: `${width + 2 * by}px`, height: `${height + 2 * by}px` })
}

// On a phone the slide is small, and the frame would run through the line above.
const small = matchMedia('(max-width: 700px)')

export function createTools({ onGrip, onEdge }) {
  const host = document.createElement('div')
  host.className = 'mdeck-canvas-tools'
  host.setAttribute('data-no-tap', '')
  Object.assign(host.style, { position: 'fixed', zIndex: 2147483000, left: 0, top: 0 })
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>${STYLE}</style><div class="box hover" hidden></div><div class="box selected" hidden></div><div class="line" hidden></div><div class="prompt" hidden></div><div class="grip" title="Drag to move" hidden>${iconSvg('grip')}</div><div class="edges"></div><div class="size" hidden></div><div class="hint">Click a text to write in it, or anything else to change it</div><div class="bar" role="toolbar" aria-label="Selected part of the slide" hidden></div>`
  const [hover, selected, line, grip, bar, edges, size, prompt, hint] = ['.hover', '.selected', '.line', '.grip', '.bar', '.edges', '.size', '.prompt', '.hint'].map(name => root.querySelector(name))
  document.documentElement.append(host)
  // A press on a button must not take the selection from the text.
  bar.addEventListener('pointerdown', event => event.stopPropagation())
  bar.addEventListener('mousedown', event => { if (!event.target.closest('select, input')) event.preventDefault() })
  grip.addEventListener('pointerdown', event => { event.preventDefault(); event.stopPropagation(); onGrip(event) })

  // The edges that can be dragged, by their place in the list last shown.
  let dragged = []
  const edgeAt = target => { const index = [...edges.children].indexOf(target.closest('.edge')); return dragged[index] }
  edges.addEventListener('pointerdown', event => { const edge = edgeAt(event.target); event.preventDefault(); event.stopPropagation(); if (edge && !event.button) onEdge(edge, event) })
  edges.addEventListener('dblclick', event => edgeAt(event.target)?.reset?.())

  // The buttons stay while only what they work on changes.
  let shown = '', live = [], answer = null
  return {
    host, bar,
    hover(rect) { hover.hidden = !rect; if (rect) place(hover, rect, small.matches ? 2 : 4) },
    placeholder(at) {
      prompt.hidden = !at
      if (!at) return
      const { text, left, top, height, size, family, weight, color, align, rtl } = at
      if (prompt.textContent !== text) prompt.textContent = text
      const before = align === 'center' ? -50 : (rtl ? align !== 'left' && align !== 'end' : align === 'right' || align === 'end') ? -100 : 0
      Object.assign(prompt.style, { left: `${left}px`, top: `${top}px`, fontSize: `${size}px`, lineHeight: `${height}px`, fontFamily: family, fontWeight: weight, color, transform: `translateX(${before}%)` })
    },
    // `items`: [{ icon | text, title, run, pressed, disabled }], a list to choose from
    // ({ options, value, run }), '-' for a gap, or a name.
    select(rect, items, { text = false, movable = false } = {}) {
      selected.hidden = bar.hidden = !rect
      hint.hidden = !!rect
      grip.hidden = !rect || !movable
      if (!rect) { shown = ''; return }
      selected.classList.toggle('is-text', text)
      place(selected, rect, small.matches ? 3 : 6)
      live = items
      const described = JSON.stringify(items)
      if (described !== shown) {
        shown = described
        bar.replaceChildren(...items.map((item, index) => {
          if (item === '-') return document.createElement('hr')
          if (typeof item === 'string') return Object.assign(document.createElement('span'), { className: 'name', textContent: item })
          if (item.options) {
            const group = Object.assign(document.createElement('div'), { className: 'group' })
            group.setAttribute('role', 'group')
            group.setAttribute('aria-label', item.title)
            group.append(...item.options.map(([value, title, { icon, size, text }]) => {
              const button = Object.assign(document.createElement('button'), { type: 'button', title, innerHTML: icon ? iconSvg(icon, size) : '' })
              if (text) button.append(text)
              button.setAttribute('aria-label', title)
              button.setAttribute('aria-pressed', String(value === item.value))
              button.addEventListener('click', () => { if (value !== item.value) live[index].run(value) })
              return button
            }))
            return group
          }
          const button = Object.assign(document.createElement('button'), { type: 'button', title: item.title, disabled: !!item.disabled })
          button.innerHTML = item.icon ? iconSvg(item.icon) : ''
          if (item.text) button.append(item.text)
          button.setAttribute('aria-label', item.title)
          if (item.pressed != null) button.setAttribute('aria-pressed', String(item.pressed))
          button.addEventListener('click', () => live[index].run())
          return button
        }))
      }
      Object.assign(grip.style, { left: `${Math.max(2, rect.left - 36)}px`, top: `${rect.top + Math.min(rect.height, 44) / 2 - 14}px` })
    },
    // Asks for something in the bar, such as a link's address. `fields`:
    // [{ label, value, size? }]; `done` gets their values, or null.
    ask({ fields, done }) {
      shown = ''
      let open = true
      const inputs = fields.map(({ label, value = '', size }) => {
        const input = Object.assign(document.createElement('input'), { value, placeholder: label })
        if (size) input.style.width = `${size}px`
        input.title = label
        input.setAttribute('aria-label', label)
        return input
      })
      const finish = given => {
        if (!open) return
        open = false
        answer = null
        done(given ? inputs.map(input => input.value.trim()) : null)
      }
      answer = () => finish(true)
      const ok = Object.assign(document.createElement('button'), { type: 'button', title: 'Done', innerHTML: iconSvg('check') })
      ok.setAttribute('aria-label', 'Done')
      ok.addEventListener('click', () => finish(true))
      for (const input of inputs) {
        input.addEventListener('keydown', event => {
          event.stopPropagation()
          if (event.key === 'Enter') { event.preventDefault(); finish(true) }
          if (event.key === 'Escape') finish(false)
        })
        // Elsewhere on the slide or in the editor: what is written counts.
        input.addEventListener('blur', event => { if (!bar.contains(event.relatedTarget)) finish(true) })
      }
      bar.hidden = false
      hint.hidden = true
      bar.replaceChildren(...inputs, ok)
      inputs[0].focus()
      inputs[0].select()
    },
    /** What is written in the bar counts, as with Enter. */
    answer: () => answer?.(),
    // `list`: see resize.js; a quiet one belongs to something that is not selected.
    edges(list) {
      dragged = list
      while (edges.children.length > list.length) edges.lastChild.remove()
      while (edges.children.length < list.length) edges.append(Object.assign(document.createElement('div'), { innerHTML: '<i></i>' }))
      list.forEach((edge, index) => {
        const element = edges.children[index]
        const long = Math.max(18, edge.length), [width, height] = edge.axis === 'x' ? [18, long] : edge.axis === 'y' ? [long, 18] : [edge.length, edge.length]
        element.className = `edge${edge.axis === 'x' ? '' : ` is-${edge.axis}`}${edge.quiet ? ' is-quiet' : ''}`
        element.title = edge.title
        place(element, { left: edge.x - width / 2, top: edge.y - height / 2, width, height })
      })
    },
    size(text, x, y) { size.hidden = text == null; if (text != null) { size.textContent = text; Object.assign(size.style, { left: `${x}px`, top: `${y}px` }) } },
    line(rect) { line.hidden = !rect; if (rect) place(line, rect) },
  }
}
