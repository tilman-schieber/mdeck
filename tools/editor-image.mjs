// Renders the picture of the editor on the homepage,
// docs/site/images/features/editor.webp: the example talk's slide with a chart,
// the chart selected and its settings beside it.
//   npm run build:browser-editor && node tools/editor-image.mjs
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { launchChrome, serveDirectory } from '../src/build/chrome.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'docs/site/images/features/editor.webp')
const size = { width: 1360, height: 800 }
const frame = "document.querySelector('.preview iframe')"
const slide = `${frame}?.contentDocument?.querySelector('[data-deck-active]')`
const example = "[...document.querySelectorAll('.start-card')].find(card => card.querySelector('.start-title').textContent === 'Why is the sky blue?')"

// As a website has it: a folder's address shows its index.html.
const files = serveDirectory(resolve(root, 'browser/dist'))
const server = createServer((request, response) => { request.url = request.url.replace(/^\/(?=\?|$)/, '/index.html'); files.emit('request', request, response) })
await new Promise(done => server.listen(0, '127.0.0.1', done))
const browser = await launchChrome()
try {
  const page = await browser.open(`http://127.0.0.1:${server.address().port}/editor.html`)
  const until = async expression => { if (!await page.waitFor(expression)) throw new Error(`Condition did not become true: ${expression}`) }
  await page.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 2, mobile: false })
  await until(`!!${example} && !!${slide}`)
  await page.evaluate(`${example}.click()`)
  await until("!document.querySelector('.modal')")
  for (let i = 0; i < 3; i++) { await page.evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))"); await delay(300) }
  await until(`${slide}?.textContent.includes('Blue is scattered')`)
  const [x, y] = await page.evaluate(`(() => {
    const outer = ${frame}.getBoundingClientRect(), inner = ${slide}.querySelector('svg').getBoundingClientRect()
    const scale = outer.width / ${frame}.contentWindow.innerWidth
    return [outer.left + (inner.left + inner.width / 2) * scale, outer.top + (inner.top + inner.height / 3) * scale]
  })()`)
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) })
  await until("document.querySelector('.panel-scroll')?.textContent.includes('In a file')")
  writeFileSync(out, await page.screenshot({ ...size, scale: 2, format: 'webp' }))
  console.log('wrote', out)
} finally { await browser.close(); server.close() }
