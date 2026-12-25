// What runs when someone presses Run on a code block: a page of its own in a
// sandboxed frame, without this page's address, storage or slides. A deck can
// come from someone else, and a page may have keys and other decks in reach.
// All blocks share one frame, so that Python loads once and names defined in
// one block are there in the next.

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js'

// A text and not a file, so that it works in a built deck, too. The
// browser-only editor allows exactly this script by its hash (browser/vite.config.js).
export const FRAME_SCRIPT = `
'use strict'
const said = (lines, values) => lines.push(values.map(value => { try { return typeof value === 'object' ? JSON.stringify(value) : String(value) } catch { return String(value) } }).join(' '))
async function js(code) {
  const lines = []
  const console = Object.fromEntries(['log', 'info', 'warn', 'error', 'debug'].map(name => [name, (...values) => said(lines, name === 'error' || name === 'warn' ? values.map(String) : values)]))
  const result = await new Function('console', 'return (async()=>{\\n' + code + '\\n})()')(console)
  if (result !== undefined && !lines.length) lines.push(String(result))
  return lines.join('\\n')
}
let loading = null
const python = () => loading ??= new Promise((done, failed) => {
  document.head.append(Object.assign(document.createElement('script'), { src: '${PYODIDE}', onload: done, onerror: () => failed(new Error('Python could not be loaded. It comes from the internet: is there a connection?')) }))
}).then(() => loadPyodide()).catch(error => { loading = null; throw error })
async function py(code) {
  const engine = await python()
  let out = ''
  const add = { batched: text => { out += text + '\\n' } }
  engine.setStdout(add); engine.setStderr(add)
  // Packages the code imports (numpy, pandas …) come from the same place.
  await engine.loadPackagesFromImports(code)
  const result = await engine.runPythonAsync(code)
  return (result != null && !out.trim() ? String(result) : out).trim()
}
addEventListener('message', ({ ports: [port] }) => {
  port.onmessage = async ({ data: { id, language, code } }) => {
    try { port.postMessage({ id, output: await (language === 'python' ? py : js)(code) }) } catch (error) { port.postMessage({ id, error: String(error?.message ?? error) }) }
  }
}, { once: true })
`

let running = null
function open() {
  const frame = Object.assign(document.createElement('iframe'), { title: 'Runs the code on the slides', tabIndex: -1 })
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none'
  frame.srcdoc = `<!DOCTYPE html><meta charset="utf-8"><script>${FRAME_SCRIPT}</script>`
  const { port1, port2 } = new MessageChannel()
  const waiting = new Map()
  let loaded = false, count = 0
  port1.onmessage = ({ data }) => { waiting.get(data?.id)?.(data); waiting.delete(data?.id) }
  const ready = new Promise(done => {
    frame.addEventListener('load', () => {
      if (!loaded) { loaded = true; frame.contentWindow.postMessage('port', '*', [port2]); return done() }
      // The code opened another page in it: the next run gets a new frame.
      running = null
      frame.remove()
      for (const answer of waiting.values()) answer({ error: 'The code left its page' })
    })
  })
  document.body.append(frame)
  return { run: (language, code) => ready.then(() => new Promise(done => { const id = ++count; waiting.set(id, done); port1.postMessage({ id, language, code }) })) }
}

/** Runs `code` ('javascript' or 'python'); resolves to { output } or { error }, both texts. */
export async function runCode(language, code) {
  running ??= open()
  const { output, error } = await running.run(language, code)
  return error === undefined ? { output: String(output) } : { error: String(error) }
}
