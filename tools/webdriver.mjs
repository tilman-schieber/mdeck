// Another browser than Chrome for browser-editor-check.mjs and canvas-check.mjs, through a
// WebDriver server that is already running (geckodriver, WebKitWebDriver,
// safaridriver). Offers the part of launchChrome (src/build/chrome.js) the
// check uses.
import { setTimeout as delay } from 'node:timers/promises'

const KEYS = { Backspace: '\uE003', Tab: '\uE004', Enter: '\uE007', Shift: '\uE008', Control: '\uE009', Alt: '\uE00A', Escape: '\uE00C', End: '\uE010', Home: '\uE011', ArrowLeft: '\uE012', ArrowUp: '\uE013', ArrowRight: '\uE014', ArrowDown: '\uE015', Delete: '\uE017' }
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf'

export async function connectWebDriver(server, capabilities = {}) {
  const call = async (method, path, body, limit = 60000) => {
    // A browser that stops answering ends the check, and says at which step.
    const signal = AbortSignal.timeout(limit)
    const response = await fetch(`${server}${path}`, { method, signal, ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) } : {}) })
      .catch(error => { throw new Error(`${method} ${path} ${JSON.stringify(body ?? {}).slice(0, 200)}: ${error.message}`) })
    const { value } = await response.json()
    if (!response.ok) throw new Error(`${path}: ${value?.message ?? response.status}`)
    return value
  }
  const { sessionId, capabilities: found } = await call('POST', '/session', { capabilities: { alwaysMatch: capabilities } })
  const session = (method, path, body, limit) => call(method, `/session/${sessionId}${path}`, body, limit)
  await session('POST', '/timeouts', { script: 45000 })
  let fresh = true
  // Windows, not tabs: a tab in the background is not drawn, as Chrome's pages here all are.
  const open = async url => {
    // The window used last may be closed.
    if (!fresh) await session('POST', '/window', { handle: (await session('GET', '/window/handles'))[0] })
    const handle = fresh ? await session('GET', '/window') : (await session('POST', '/window/new', { type: 'window' })).handle
    fresh = false
    const here = () => session('POST', '/window', { handle })
    const actions = async list => { await here(); await session('POST', '/actions', { actions: list }) }
    await here()
    await session('POST', '/url', { url })
    const page = {
      async evaluate(expression, limit) {
        await here()
        const result = await session('POST', '/execute/async', {
          script: "const [source, done] = arguments; (async () => (0, eval)(source))().then(value => done({ value }), error => done({ error: String(error) }))", args: [expression],
        }, limit)
        if (result?.error) throw new Error(result.error)
        return result?.value
      },
      async waitFor(expression, { attempts, interval }) {
        // WebKit never answers what was asked while the page loaded anew: it is asked again.
        for (let i = 0; i < attempts; i++) { if (await page.evaluate(expression, 10000).catch(error => { if (!/due to timeout/.test(error.message)) throw error })) return true; await delay(interval) }
        return false
      },
      async click(expression) {
        await here()
        const element = await session('POST', '/execute/sync', { script: 'return (0, eval)(arguments[0])', args: [expression] })
        await actions([{ type: 'pointer', id: 'mouse', actions: [{ type: 'pointerMove', x: 0, y: 0, origin: { [ELEMENT]: element[ELEMENT] } }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }] }])
      },
      // Points in the window, also inside a frame: [x, y] pressed, moved over and let go at the last.
      drag: points => actions([{ type: 'pointer', id: 'mouse', actions: points.flatMap(([x, y], i) => [{ type: 'pointerMove', duration: i ? 60 : 0, x: Math.round(x), y: Math.round(y) }, ...(i ? [] : [{ type: 'pointerDown', button: 0 }])]).concat({ type: 'pointerUp', button: 0 }) }]),
      type: text => actions([{ type: 'key', id: 'keys', actions: [...text].flatMap(value => [{ type: 'keyDown', value }, { type: 'keyUp', value }]) }]),
      press: (key, held = []) => {
        const value = KEYS[key] ?? key
        return actions([{ type: 'key', id: 'keys', actions: [...held.map(name => ({ type: 'keyDown', value: KEYS[name] })), { type: 'keyDown', value }, { type: 'keyUp', value }, ...held.map(name => ({ type: 'keyUp', value: KEYS[name] }))] }])
      },
      pressRight: () => actions([{ type: 'key', id: 'keys', actions: [{ type: 'keyDown', value: '\uE014' }, { type: 'keyUp', value: '\uE014' }] }]),
      // WebKit may never say that it is done.
      reload: async () => { await here(); await session('POST', '/refresh', {}, 15000).catch(error => { if (!/due to timeout/.test(error.message)) throw error }) },
      resize: async (width, height) => { await here(); await session('POST', '/window/rect', { width, height }) },
      screenshot: async () => { await here(); return Buffer.from(await session('GET', '/screenshot'), 'base64') },
      close: async () => { await here(); await session('DELETE', '/window') },
    }
    return page
  }
  return { name: `${found.browserName} ${found.browserVersion}`, open, close: () => session('DELETE', '') }
}
