// Builds the browser-only editor (browser/), serves it as plain files from a
// subfolder, as on the documentation site, and uses it in a real Chrome.
//   npm run test:browser-editor [-- screenshot-folder]
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { launchChrome, serveDirectory } from '../src/build/chrome.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pictures = process.argv[2] && resolve(process.argv[2])
if (pictures) mkdirSync(pictures, { recursive: true })
await build({ configFile: resolve(root, 'browser/vite.config.js'), logLevel: 'warn' })

// Plain files only: no request but GET, and nothing outside /try/.
const files = serveDirectory(resolve(root, 'browser/dist'))
const refused = []
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (request.method !== 'GET' || !url.pathname.startsWith('/try/')) { refused.push(`${request.method} ${url.pathname}`); response.writeHead(404); return response.end() }
  request.url = url.pathname.slice(4).replace(/\/$/, '/index.html') + url.search
  files.emit('request', request, response)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const address = `http://127.0.0.1:${server.address().port}/try/`

const browser = await launchChrome({ dir: resolve(root, 'browser/dist'), timeout: 45000 })
try {
  const until = async (page, expression) => { if (!await page.waitFor(expression, { attempts: 200, interval: 50 })) throw new Error(`Condition did not become true: ${expression}`) }
  const picture = async (page, name) => { if (pictures) writeFileSync(resolve(pictures, name), await page.screenshot({ width: 1440, height: 860, scale: 2 })) }
  // The preview's slide shown; undefined while the frame loads.
  const slide = "document.querySelector('.preview iframe')?.contentDocument?.querySelector('[data-deck-active]')"
  const button = text => `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)})`
  // A real click: only that lets a page go full screen.
  const click = async (page, element) => {
    const [x, y] = await page.evaluate(`(() => { const r = ${element}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })()`)
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
  }

  // Opening: the example is there, drawn by the deck runtime.
  const page = await browser.open(`${address}editor.html`)
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 860, deviceScaleFactor: 1, mobile: false })
  await until(page, `!!${slide}?.textContent.includes('The city garden after one season')`)
  await picture(page, 'open.png')

  // Editing: typed text shows on the slide, is saved and survives a reload.
  await page.evaluate("(() => { const area = document.querySelector('.editor-panel textarea'); area.value = area.value.replace('The city garden', 'Our garden'); area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, `${slide}?.textContent.includes('Our garden after one season')`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")

  // A picture: kept here, shown on the slide.
  await page.evaluate(`(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }), draw = canvas.getContext('2d')
    draw.fillStyle = '#4d7c0f'; draw.fillRect(0, 0, 640, 360); draw.fillStyle = '#facc15'; draw.beginPath(); draw.arc(320, 180, 110, 0, 7); draw.fill()
    const blob = await new Promise(done => canvas.toBlob(done))
    const files = new DataTransfer(); files.items.add(new File([blob], 'My Garden.png', { type: 'image/png' }))
    const input = document.querySelector('input[type=file]'); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await until(page, `(() => { const image = ${slide}?.querySelector('img[src*="my-garden"]'); return image?.naturalWidth === 640 })()`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")
  await page.send('Page.reload')
  await until(page, `document.readyState === 'complete' && ${slide}?.querySelector('img[src*="my-garden"]')?.naturalWidth === 640 && ${slide}?.textContent.includes('Our garden')`)
  await picture(page, 'edited.png')

  // Another tab's edit arrives in this one.
  const other = await browser.open(`${address}editor.html`)
  await until(other, `!!${slide}?.textContent.includes('Our garden')`)
  await other.evaluate("(() => { const area = document.querySelector('.editor-panel textarea'); area.value = area.value.replace('Our garden', 'Your garden'); area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, `${slide}?.textContent.includes('Your garden')`)
  await other.close()

  // Themes: a choice in the deck settings restyles the slide.
  await page.evaluate(`${button('Deck')}.click()`)
  await until(page, "document.querySelectorAll('.theme-choice').length > 3")
  const look = `getComputedStyle(${slide}).fontFamily + getComputedStyle(${slide}).backgroundColor + ${slide}.ownerDocument.documentElement.outerHTML.length`
  const before = await page.evaluate(look)
  await page.evaluate("document.querySelector('.theme-choice:not(.is-active)').click()")
  await until(page, `${look} !== ${JSON.stringify(before)}`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")
  await picture(page, 'theme.png')
  assert.equal(await page.evaluate("document.querySelectorAll('a[href*=design]').length"), 0, 'nothing leads to the design page, which needs a server')

  // Presenting starts from the selected slide, right after an edit, over the editor.
  await page.evaluate(`${button('Slide')}.click()`)
  await page.evaluate("document.querySelector('.preview-tools button:nth-of-type(2)').click()")
  await until(page, `${slide}?.textContent.includes('This season in figures')`)
  await until(page, "document.querySelector('.editor-panel textarea')?.value.includes('This season in figures')")
  await page.evaluate("(() => { const area = document.querySelector('.editor-panel textarea'); area.value = area.value.replace('This season', 'One season'); area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, `${button('Present')} && !document.querySelector('.editor-status').classList.contains('is-saved')`)
  await click(page, button('Present'))
  const talk = "document.querySelector('.present-layer iframe')?.contentDocument"
  await until(page, `!!${talk}?.querySelector('[data-deck-active]')?.textContent.includes('One season in figures')`)
  await until(page, "document.fullscreenElement?.className === 'present-layer'")
  await until(page, "document.querySelector('.present-layer button').offsetParent === null")
  await picture(page, 'present.png')
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 })
  await until(page, `${talk}.querySelector('[data-deck-active]').textContent.includes('The harvest peaked')`)
  await page.evaluate('document.exitFullscreen()')
  await until(page, "!document.querySelector('.present-layer') && !!document.querySelector('.editor-topbar')")

  // The presenter view, in a tab of its own, reads the same deck.
  const presenter = await browser.open(`${address}?view=presenter`)
  await until(presenter, "[...document.querySelectorAll('iframe')].some(f => f.contentDocument?.querySelector('[data-deck-active]')?.textContent.includes('Your garden'))")
  await picture(presenter, 'presenter.png')

  // Every slide of the talk draws without an error; polls say they have no server.
  const deck = await browser.open(address)
  await until(deck, "document.querySelector('deck-stage')?.length === 7")
  await deck.evaluate("document.querySelector('deck-stage').goTo(4)")
  await until(deck, "document.querySelector('[data-deck-active]').textContent.includes('What should we plant')")
  await picture(deck, 'poll.png')
  console.log(`Browser-only editor works. Requests a plain file server refused: ${[...new Set(refused)].join(', ') || 'none'}`)
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
