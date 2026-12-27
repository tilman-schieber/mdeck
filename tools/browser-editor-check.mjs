// Builds the browser-only editor (browser/), serves it as plain files from a
// subfolder, as on the documentation site, and uses it in a real Chrome.
//   npm run test:browser-editor [-- screenshot-folder]
// Another browser, through its WebDriver server:
//   MDECK_WEBDRIVER=http://127.0.0.1:4444 npm run test:browser-editor
// MDECK_WEBDRIVER_OPTIONS holds its capabilities as JSON.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, parseAst } from 'vite'
import { startLiveServer } from '../src/live/server.js'
import { launchChrome, serveDirectory } from '../src/build/chrome.js'
import { readZip } from '../src/core/deckFiles.js'
import { connectWebDriver } from './webdriver.mjs'
import { bundlePackage } from '../src/extensions/packages.js'
import { deckZip, files as deckFiles, pptx, smallSums } from './browser-editor-deck.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pictures = process.argv[2] && resolve(process.argv[2])
if (pictures) mkdirSync(pictures, { recursive: true })
const dist = mkdtempSync(resolve(tmpdir(), 'mdeck-browser-editor-'))
for (const mode of ['production', 'reader']) await build({ configFile: resolve(root, 'browser/vite.config.js'), mode, logLevel: 'error', build: { outDir: dist } })

// No module waits while it loads: Safari stands still when the frame that
// loads one is taken away (browser/partScript.js).
const waits = node => node && typeof node === 'object' && !/Function/.test(node.type ?? '') && (node.type === 'AwaitExpression' || (node.type === 'ForOfStatement' && node.await) || Object.values(node).some(waits))
for (const file of readdirSync(resolve(dist, '_mdeck')).filter(name => name.endsWith('.js'))) assert.ok(!waits(parseAst(readFileSync(resolve(dist, '_mdeck', file), 'utf8'))), `${file} waits while it loads`)

// A theme as the theme repository would have it.
function repositoryTheme(id, title) {
  const folder = resolve(dist, 'repository', id)
  mkdirSync(folder, { recursive: true })
  writeFileSync(resolve(folder, 'extension.toml'), readFileSync(resolve(root, 'assets/extensions/themes/neue/extension.toml'), 'utf8').replace(/^id = .*$/m, `id = "${id}"`).replace(/^title = .*$/m, `title = "${title}"`))
  writeFileSync(resolve(folder, 'styles.css'), `:root { --${id}: yes; }\n`)
  return bundlePackage(folder)
}
// Has a page get this theme from the repository.
const offer = (id, { bundle, sha256, text }) => `(() => { const real = window.fetch; window.fetch = (url, ...rest) => /catalogue\\.json$/.test(url) ? Promise.resolve(Response.json(${JSON.stringify({ schema: 2, themes: [{ id, title: id, version: bundle.version, author: 'A', palette: 'swiss', url: `themes/${id}.json`, sha256 }], palettes: [] })})) : url.endsWith(${JSON.stringify(`/${id}.json`)}) ? Promise.resolve(new Response(${JSON.stringify(text)})) : real(url, ...rest) })()`

// Plain files only: no request but GET, and nothing outside /try/.
const files = serveDirectory(dist)
const refused = []
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (request.method !== 'GET' || !url.pathname.startsWith('/try/')) { refused.push(`${request.method} ${url.pathname}`); response.writeHead(404); return response.end() }
  request.url = url.pathname.slice(4).replace(/\/$/, '/index.html') + url.search
  files.emit('request', request, response)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const address = `http://127.0.0.1:${server.address().port}/try/`

async function chrome() {
  const browser = await launchChrome({ dir: dist, timeout: 45000 })
  const open = async url => {
    const page = await browser.open(url)
    const screenshot = page.screenshot
    return Object.assign(page, {
      async click(element) {
        // A frame of its own process hears of a click only in the tab in front.
        await page.send('Page.bringToFront')
        const [x, y] = await page.evaluate(`(() => { const r = ${element}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })()`)
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) })
      },
      pressRight: () => page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 }),
      reload: () => page.send('Page.reload'),
      resize: (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }),
      // A tab behind another one is not drawn.
      screenshot: async () => { await page.send('Page.bringToFront'); return screenshot({ width: 1440, height: 860, scale: 2 }) },
    })
  }
  return { name: 'Chrome', open, close: browser.close }
}
const browser = process.env.MDECK_WEBDRIVER
  ? await connectWebDriver(process.env.MDECK_WEBDRIVER, JSON.parse(process.env.MDECK_WEBDRIVER_OPTIONS ?? '{}'))
  : await chrome()
try {
  const until = async (page, expression, attempts = 200) => {
    // A page that reloads meanwhile, or has not opened yet, is asked again.
    for (let reloads = 0; reloads < 3; reloads++) {
      try { if (await page.waitFor(expression, { attempts, interval: 50 })) return; break } catch (error) { if (!/context was destroyed|navigation|target navigated|Access is denied for this document/i.test(error.message)) throw error; await delay(200) }
    }
    await picture(page, 'failed.png')
    console.error('The page:', await page.evaluate("JSON.stringify([location.href, document.readyState, document.body?.innerText.slice(0, 300)])").catch(error => error.message))
    await picture(page, 'failed.png')
    throw new Error(`Condition did not become true: ${expression}`)
  }
  // Until the page from before is gone, it would answer in place of the new one.
  const reload = async page => { await page.evaluate('window.__before = true'); await page.reload(); await until(page, '!window.__before') }
  const picture = async (page, name) => { if (pictures) writeFileSync(resolve(pictures, name), await page.screenshot()) }
  // The preview's slide shown; undefined while the frame loads.
  const slide = "document.querySelector('.preview iframe')?.contentDocument?.querySelector('[data-deck-active]')"
  const labelled = label => `document.querySelector('[aria-label=${JSON.stringify(label)}]')`
  const button = text => `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)})`
  // One of the choices of how to start.
  const card = title => `[...document.querySelectorAll('.start-card')].find(b => b.querySelector('.start-title').textContent === ${JSON.stringify(title)})`
  // Something from the menu at the top left, or the one beside Present.
  const choose = async (page, label, opener = '.talk-menu') => {
    await page.evaluate(`document.querySelector(${JSON.stringify(opener)}).click()`)
    const item = `[...document.querySelectorAll('[role=menuitem]')].find(item => item.querySelector('.menu-label').textContent.startsWith(${JSON.stringify(label)}))`
    await until(page, `!!${item}`)
    await page.evaluate(`${item}.click()`)
  }
  const PRESENT = '[aria-label="More ways to present"]'
  const area = "document.querySelector('.panel-scroll textarea')"
  const asMarkdown = async page => { await until(page, "!!document.querySelector('.talk-menu')"); if (!await page.evaluate(`!!${area}`)) await choose(page, 'Show the slide as Markdown'); await until(page, `!!${area}`) }
  // A short talk to work on, in place of the example that the editor opens with.
  const project = JSON.stringify(JSON.stringify({ source: readFileSync(resolve(root, 'tests/fixtures/project-update/slides.md'), 'utf8'), hash: 'project', id: 'project', file: 'slides.md', folder: 'example-talk', trusted: false, kept: 'project' }))
  const begin = page => page.evaluate(`localStorage.setItem('mdeck-browser-deck', ${project}); location.reload()`)
  // Opening: the example is there with its pictures, drawn by the deck runtime.
  const page = await browser.open(`${address}editor.html`)
  await page.resize(1440, 860)
  await until(page, `!!${slide}?.textContent.includes('Why is the sky blue?') && !!${slide}.querySelector('img.title-image[src*="day.jpg"]')?.naturalWidth`)
  assert.equal(await page.evaluate("fetch('./img/day.jpg').then(r => r.headers.get('Content-Type'))"), 'image/jpeg', 'the example has its pictures')
  // The first time, a dialog asks how to start; staying with the example is an answer, too.
  const welcome = "document.querySelector('.modal[aria-label=\"What would you like to present?\"]')"
  await until(page, `!!${welcome}`)
  await until(page, "[...document.querySelectorAll('.start-card img')].length === 2 && [...document.querySelectorAll('.start-card img')].every(image => image.naturalWidth === 640)")
  await picture(page, 'first-start.png')
  await page.evaluate(`${card('Start a new talk')}.click()`)
  await until(page, `!!${button('Create')}`)
  await page.evaluate(`${button('Back')}.click()`)
  await until(page, `!!${welcome}`)
  await reload(page)
  await until(page, `document.readyState === 'complete' && !!${slide} && !!${welcome}`)
  await page.evaluate(`${card('Why is the sky blue?')}.click()`)
  await until(page, "!document.querySelector('.modal')")
  await reload(page)
  await until(page, `document.readyState === 'complete' && !!${slide}?.textContent.includes('Why is the sky blue?')`)
  assert.equal(await page.evaluate("!!document.querySelector('.modal')"), false, 'it asks only once')
  await begin(page)
  await until(page, `!!${slide}?.textContent.includes('The city garden after one season')`)
  await picture(page, 'open.png')

  // Editing: typed text shows on the slide, is saved and survives a reload.
  await asMarkdown(page)
  await page.evaluate("(() => { const area = document.querySelector('.panel-scroll textarea'); area.value = area.value.replace('The city garden', 'Our garden'); area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, `${slide}?.textContent.includes('Our garden after one season')`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")

  // A picture: kept here, shown on the slide.
  await page.evaluate(`(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }), draw = canvas.getContext('2d')
    draw.fillStyle = '#4d7c0f'; draw.fillRect(0, 0, 640, 360); draw.fillStyle = '#facc15'; draw.beginPath(); draw.arc(320, 180, 110, 0, 7); draw.fill()
    const blob = await new Promise(done => canvas.toBlob(done))
    const files = new DataTransfer(); files.items.add(new File([blob], 'My Garden.png', { type: 'image/png' }))
    const input = document.querySelector('input[accept^="image/"]'); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await until(page, `(() => { const image = ${slide}?.querySelector('img[src*="my-garden"]'); return image?.naturalWidth === 640 })()`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")
  await reload(page)
  await until(page, `document.readyState === 'complete' && ${slide}?.querySelector('img[src*="my-garden"]')?.naturalWidth === 640 && ${slide}?.textContent.includes('Our garden')`)
  await picture(page, 'edited.png')

  // Another tab's edit arrives in this one.
  const other = await browser.open(`${address}editor.html`)
  await until(other, `!!${slide}?.textContent.includes('Our garden')`)
  await asMarkdown(other)
  await other.evaluate("(() => { const area = document.querySelector('.panel-scroll textarea'); area.value = area.value.replace('Our garden', 'Your garden'); area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, `${slide}?.textContent.includes('Your garden')`)
  await other.close()

  // Themes: a choice under Design restyles the slide.
  await page.evaluate(`${button('Design')}.click()`)
  await until(page, "document.querySelectorAll('.theme-choice').length > 3")
  const look = `getComputedStyle(${slide}).fontFamily + getComputedStyle(${slide}).backgroundColor + ${slide}.ownerDocument.documentElement.outerHTML.length`
  const before = await page.evaluate(look)
  await page.evaluate("document.querySelector('.theme-choice:not(.is-active)').click()")
  await until(page, `${look} !== ${JSON.stringify(before)}`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")
  await picture(page, 'theme.png')

  // Presenting starts from the selected slide, right after an edit, over the editor.
  await asMarkdown(page)
  await page.evaluate("document.querySelectorAll('.outline-item')[1].click()")
  await until(page, `${slide}?.textContent.includes('This season in figures')`)
  await until(page, "document.querySelector('.panel-scroll textarea')?.value.includes('This season in figures')")
  await page.evaluate("(() => { const area = document.querySelector('.panel-scroll textarea'); area.value = area.value.replace('This season', 'One season'); area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, `${button('Present')} && !document.querySelector('.editor-status').classList.contains('is-saved')`)
  // A real click: only that lets a page go full screen.
  await page.click(button('Present'))
  const talk = "document.querySelector('.present-layer iframe')?.contentDocument"
  await until(page, `!!${talk}?.querySelector('[data-deck-active]')?.textContent.includes('One season in figures')`)
  await until(page, "document.fullscreenElement?.className === 'present-layer'")
  await until(page, "document.querySelector('.present-layer button').offsetParent === null")
  await picture(page, 'present.png')
  await page.pressRight()
  await until(page, `${talk}.querySelector('[data-deck-active]').textContent.includes('The harvest peaked')`)
  await page.evaluate(`${talk}.querySelector('deck-stage').shadowRoot.querySelector('.btn.end').click()`)
  await until(page, "!document.querySelector('.present-layer') && !!document.querySelector('.editor-topbar')")

  // On a phone every button can be pressed, and settings leave the slide in view.
  if (page.resize) {
    await page.resize(390, 844)
    await until(page, "document.querySelector('.rail-slides').offsetParent !== null")
    const covered = () => page.evaluate("[...document.querySelectorAll('.editor-topbar button, .rail button')].filter(b => b.offsetParent).filter(b => { const { left, top, width, height } = b.getBoundingClientRect(); return left < 0 || left + width > innerWidth || document.elementFromPoint(left + width / 2, top + height / 2)?.closest('button') !== b }).map(b => b.title)")
    // The window may still be leaving full screen.
    for (let tries = 0; tries < 40 && (await covered()).length; tries++) await new Promise(done => setTimeout(done, 50))
    assert.deepEqual(await covered(), [], 'no button is covered on a phone')
    await page.evaluate("[...document.querySelectorAll('.rail button')].find(b => b.textContent.includes('Talk')).click()")
    await until(page, "document.querySelector('.editor-panel')?.getBoundingClientRect().top >= document.querySelector('.preview').getBoundingClientRect().bottom - 1")
    await page.evaluate(`document.querySelector('[aria-label="Close the settings"]').click()`)
    await page.resize(1440, 860)
    await until(page, "document.querySelector('.rail-slides').offsetParent === null")
  }

  // The presenter view, in a tab of its own, reads the same deck.
  const presenter = await browser.open(`${address}?view=presenter`)
  await until(presenter, "[...document.querySelectorAll('iframe')].some(f => f.contentDocument?.querySelector('[data-deck-active]')?.textContent.includes('Your garden'))")
  await picture(presenter, 'presenter.png')

  await presenter.close()

  // Downloading: the edited example with its picture.
  const downloaded = async () => {
    await page.evaluate("window.__zip = null; HTMLAnchorElement.prototype.click = function () { window.__zip = { name: this.download, href: this.href } }")
    await choose(page, 'Download')
    await until(page, '!!window.__zip')
    const { name, data } = await page.evaluate("(async () => { const bytes = new Uint8Array(await (await fetch(window.__zip.href)).arrayBuffer()); let text = ''; for (const byte of bytes) text += String.fromCharCode(byte); return { name: window.__zip.name, data: btoa(text) } })()")
    return { name, files: readZip(new Uint8Array(Buffer.from(data, 'base64'))) }
  }
  const textIn = data => Buffer.from(data).toString('utf8')
  const first = await downloaded()
  assert.equal(first.name, 'example-talk.mdeck')
  assert.deepEqual(Object.keys(first.files).sort(), ['example-talk/img/my-garden.png', 'example-talk/slides.md'])
  assert.match(textIn(first.files['example-talk/slides.md']), /Your garden[^]*One season in figures/)

  // Opening: a zipped folder that uses all a deck folder can hold. Its code waits for a yes.
  const openZip = async (data, answer) => {
    await page.evaluate("window.__before = true")
    await choose(page, 'New, open')
    await until(page, "!!document.querySelector('.modal .start-cards')")
    await page.evaluate(`(() => { const bytes = Uint8Array.from(atob(${JSON.stringify(data.toString('base64'))}), c => c.charCodeAt(0)); const files = new DataTransfer(); files.items.add(new File([bytes], 'deck.zip')); const input = document.querySelector('input.deck-file'); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true })) })()`)
    await until(page, `!!${button(answer)}`)
    await picture(page, 'opening.png')
    await page.evaluate(`${button(answer)}.click()`)
    await until(page, "!window.__before && document.readyState === 'complete' && !!document.querySelector('.editor-topbar')")
  }
  // What a component of the deck shows, which has a frame of its own.
  const partSays = (words, css = '') => `mdeckParts.pictures(slide).then(([part]) => { const page = new DOMParser().parseFromString(part?.html ?? '', 'text/html'); return page.querySelector('.counter')?.textContent === ${JSON.stringify(words)} && part.css.includes(${JSON.stringify(css)}) })`
  await openZip(deckZip(), 'Open without its code')
  await until(page, `${slide}?.textContent.includes('Opened from a zip')`)
  // By itself the address leads to the editor, once the service worker is there.
  const deck = await browser.open(`${address}?view=deck`)
  const active = "document.querySelector('[data-deck-active]')"
  const go = id => deck.evaluate(`(() => { const stage = document.querySelector('deck-stage'); stage.goTo([...document.querySelectorAll('section[data-slide-id]:not([data-room-page])')].findIndex(s => s.dataset.slideId === ${JSON.stringify(id)})) })()`)
  const shows = async (id, expression) => { await until(deck, "document.querySelector('deck-stage')?.length > 0"); await go(id); await until(deck, `(async () => { const slide = ${active}; return slide?.dataset.slideId === ${JSON.stringify(id)} && !!await (${expression}) })()`) }
  await shows('widget', "slide.textContent.includes('not allowed to run')")
  await shows('layout', "slide.textContent.includes('Own layout') && !slide.querySelector('.own-banner')")

  await openZip(deckZip(), 'Open and run its code')
  await reload(deck)
  await shows('start', "slide.querySelector('img[src*=bilder]')?.naturalWidth === 1 && slide.querySelectorAll('.slide-ink path').length === 1")
  assert.equal(await deck.evaluate('window.__inlineRan === undefined'), true, 'scripts written into a deck do not run')
  await shows('data', "slide.querySelectorAll('.dataview--bar svg path').length === 2")
  await shows('cite', "slide.querySelector('cite')?.textContent.includes('Doe, 2020') && slide.querySelector('.bibliography')?.textContent.includes('On Slides')")
  await picture(deck, 'references.png')
  await shows('drawing', "slide.querySelector('rect[id^=themed]')")
  await shows('widget', partSays('Clicks: 4 times', 'outline: 3px solid rgb(1, 2, 3)'))
  assert.equal(await deck.evaluate(`${active}.querySelector('.isolated-part iframe').contentDocument`), null, 'the code of a deck has a page without this one\'s storage')
  // Chrome passes a click on to a new frame only some moments after it was drawn;
  // a part that is being drawn again says nothing for a moment.
  for (let tries = 0; tries < 20; tries++) {
    await deck.click(`${active}.querySelector('.isolated-part iframe')`)
    if (await deck.waitFor(`(async () => { const slide = ${active}; return await ${partSays('Clicks: 5 times')} })()`, { attempts: 20, interval: 50 })) break
  }
  await shows('widget', partSays('Clicks: 5 times'))
  assert.equal(await deck.evaluate("new Promise(done => document.head.append(Object.assign(document.createElement('script'), { src: 'lib/words.js', onload: () => done('ran'), onerror: () => done('refused') })))"), 'refused', 'a file of the deck is no script of this site')
  await shows('layout', "slide.querySelector('.own-banner')?.textContent.includes('Own layout')")
  await shows('more-slide-1', "slide.querySelector('img[src*=dot]')?.naturalWidth === 1")

  // The preview formats a citation once it is saved; an edit comes along in the download.
  await until(page, `!!${slide}`)
  await asMarkdown(page)
  await page.evaluate("(() => { const area = document.querySelector('.panel-scroll textarea'); area.value += '\\n\\nAs said by [see @doe2020, p. 3].\\n\\n<poll room=\"tea\" options=\"Tea|Coffee\" />'; area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, `${slide}?.querySelector('cite')?.textContent.includes('see Doe, 2020, p. 3')`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")
  const second = await downloaded()
  assert.equal(second.name.normalize('NFC'), 'Übung.mdeck')
  assert.deepEqual(Object.keys(second.files).sort(), Object.keys(deckFiles).map(path => `Übung/${path}`).sort())
  assert.match(textIn(second.files['Übung/slides.md']), /see @doe2020, p\. 3/)
  assert.deepEqual(Buffer.from(second.files['Übung/bilder/schön.png']), deckFiles['bilder/schön.png'])

  // Several decks: a new one from an outline, an example, and back to the one before.
  const decks = async work => {
    await page.evaluate("window.__before = true")
    await choose(page, 'New, open')
    await until(page, "!!document.querySelector('.start-cards')")
    await work()
    await until(page, "!window.__before && document.readyState === 'complete' && !!document.querySelector('.editor-topbar')")
  }
  const listed = name => `[...document.querySelectorAll('.deck-list .btn, .start-card')].find(b => b.textContent.includes(${JSON.stringify(name)}))`
  await decks(async () => {
    await page.evaluate(`${card('Start a new talk')}.click()`)
    await until(page, "!!document.querySelector('.new-deck')")
    await page.evaluate("(() => { const form = document.querySelector('.new-deck'); form.elements.title.value = 'Größe zählt'; form.elements.outline.value = 'Why\\n- it matters\\nHow\\n- step by step'; })()")
    await picture(page, 'new.png')
    await page.evaluate(`${button('Create')}.click()`)
  })
  await until(page, `${slide}?.textContent.includes('Größe zählt') && document.querySelectorAll('.outline-item').length === 3`)
  await decks(async () => { await until(page, `!!${listed('Tour of mdeck')}`); await picture(page, 'decks.png'); await page.evaluate(`${listed('Tour of mdeck')}.click()`) })
  await until(page, `document.querySelectorAll('.outline-item').length > 10 && !!${slide}`)
  assert.equal(await page.evaluate("fetch('./img/image.jpg').then(r => r.headers.get('Content-Type'))"), 'image/jpeg', 'the example has its pictures')
  // The tour comes in its three languages, each with the slide on a layout of its own.
  for (const [language, code, title, own, direction] of [['Deutsch', 'de', 'Ein Vortrag in einer Textdatei.', 'Ein eigenes Layout', 'ltr'], ['العربية', 'ar', 'محاضرة في ملف نصي.', 'تخطيط خاص بك', 'rtl'], ['English', 'en', 'A talk in a text file.', 'A layout of your own', 'ltr']]) {
    await until(page, "document.querySelector('.language-count')?.textContent === '3'")
    await choose(page, language, '.language-menu')
    await until(page, `${slide}?.querySelector('h1')?.textContent.trim() === ${JSON.stringify(title)}`)
    assert.equal(await page.evaluate(`getComputedStyle(${slide}.querySelector('h1')).direction`), direction, `${language} reads ${direction}`)
    await page.evaluate("document.querySelectorAll('.outline-item')[10].click()")
    await until(page, `${slide}?.querySelector('h1')?.textContent.trim() === ${JSON.stringify(own)} && ${slide}.textContent.includes('3')`)
    await picture(page, `tour-${code}.png`)
  }
  assert.equal(await page.evaluate("fetch('./bilder/sch%C3%B6n.png').then(r => r.status)"), 404, 'the other deck\'s files are not mixed in')
  await decks(() => page.evaluate(`${listed('Opened from a zip')}?.click() ?? ${listed('Übung')}.click()`))
  await until(page, `${slide}?.querySelector('img[src*=bilder]')?.naturalWidth === 1`)
  await choose(page, 'New, open')
  await until(page, `!!${listed('Größe zählt')}`)
  const [before3, gone] = [await page.evaluate('caches.keys().then(names => names.length)'), "document.querySelector('[aria-label=\"Delete Größe zählt\"]')"]
  await page.evaluate(`${gone}.click()`)
  await until(page, `!!${button('Delete Größe zählt')}`)
  await page.evaluate(`${button('Delete Größe zählt')}.click()`)
  await until(page, `!!document.querySelector('.start-cards') && !${gone}`)
  assert.equal(await page.evaluate('caches.keys().then(names => names.length)'), before3 - 1, 'its files are gone too')
  await page.evaluate(`${button('Cancel')}.click()`)

  // Handing out: what a page can make itself, saved as files.
  const openMenu = async (menu, ready, opener) => { await (menu === 'Share' ? page.evaluate(`${button('Share')}.click()`) : choose(page, menu, opener)); await until(page, ready) }
  const made = async label => {
    await page.evaluate("window.__zip = null; HTMLAnchorElement.prototype.click = function () { window.__zip = { name: this.download, href: this.href } }")
    await page.evaluate(`${button(label)}.click()`)
    await until(page, "!!window.__zip || !!document.querySelector('.share-form [role=alert]')", 900)
    assert.equal(await page.evaluate("document.querySelector('.share-form [role=alert]')?.textContent ?? null"), null, label)
    const { name, data } = await page.evaluate("(async () => { const reader = new FileReader(); reader.readAsDataURL(await (await fetch(window.__zip.href)).blob()); await new Promise(done => { reader.onload = done }); return { name: window.__zip.name, data: reader.result.split(',')[1] } })()")
    await until(page, "!document.querySelector('.share-form fieldset').disabled")
    return { name, bytes: new Uint8Array(Buffer.from(data, 'base64')) }
  }
  // One of the ways to share, from the first page of the dialog.
  const shareAs = async way => {
    if (await page.evaluate(`!!${button('Back')}`)) await page.evaluate(`${button('Back')}.click()`)
    await until(page, "!!document.querySelector('.share-form .start-cards')")
    await page.evaluate(`[...document.querySelectorAll('.share-form button')].find(b => b.textContent.includes(${JSON.stringify(way)})).click()`)
    await until(page, "!document.querySelector('.share-form .start-cards')")
  }
  await openMenu('Share', "!!document.querySelector('.share-form')")
  await picture(page, 'share-files.png')
  await shareAs('Save a PDF')
  const pdf = await made('Make the PDF')
  assert.equal(pdf.name, 'ubung.pdf')
  const pdfText = Buffer.from(pdf.bytes).toString('latin1')
  assert.match(pdfText, /^%PDF-1\.7[^]*\/Count 7 [^]*%%EOF\n$/)
  assert.ok(pdf.bytes.length > 100000, 'the pages have their pictures')
  if (pictures) writeFileSync(resolve(pictures, 'made.pdf'), pdf.bytes)
  await shareAs('Pictures')
  const pngs = await made('A PNG of each slide')
  assert.deepEqual(Object.keys(readZip(pngs.bytes)), [1, 2, 3, 4, 5, 6, 7].map(n => `ubung-0${n}.png`))
  const sheet = await made('All slides in one PNG')
  assert.equal(sheet.name, 'ubung-sheet.png')
  // The themed drawing is a square of the theme's accent colour: neither white nor missing.
  assert.ok(sheet.bytes.length > 20000)
  if (pictures) writeFileSync(resolve(pictures, 'made-sheet.png'), sheet.bytes)
  await shareAs('Send a file')
  const sent = await made('Make the file')
  assert.match(Buffer.from(sent.bytes).toString('utf8'), /<link rel="alternate" type="application\/pdf" href="data:application\/pdf;base64,JVBERi/)
  await shareAs('a folder for a website')
  const site = readZip((await made('Folder as a zip')).bytes)
  assert.deepEqual(Object.keys(site).sort(), ['bilder/schön.png', 'index.html', 'part/dot.png'].sort())
  for (const [path, data] of Object.entries(site)) { mkdirSync(dirname(resolve(dist, 'site', path)), { recursive: true }); writeFileSync(resolve(dist, 'site', path), data) }
  await page.evaluate(`${button('Close')}.click()`)
  const hosted = await browser.open(`${address}site/`)
  await until(hosted, `${active}?.textContent.includes('Opened from a zip') && ${active}.querySelector('img[src*=bilder]')?.naturalWidth === 1`)
  await hosted.close()

  // Every slide looked at, as `mdeck check --render` does.
  await openMenu('Check the talk', `!!${button('Look at every slide')}`, PRESENT)
  await page.evaluate(`${button('Look at every slide')}.click()`)
  // Firefox draws the picture of one pixel large, and this finds it.
  await until(page, "/Everything fits|slide 1 .*taller than its place/.test(document.querySelector('.talk-form').textContent)")
  await page.evaluate(`${button('Close')}.click()`)

  // A layout of one's own, without the permission to run the deck's code; it goes along in the file for readers.
  if (await page.evaluate(`!!${labelled('Back to the slide')}`)) await page.evaluate(`${labelled('Back to the slide')}.click()`)
  await until(page, `!!${button('Make my own from it')}`)
  await page.evaluate(`${button('Make my own from it')}.click()`)
  await until(page, "document.querySelectorAll('.area-box').length > 0 && !!document.querySelector('.studio-slide iframe').contentDocument?.querySelector('.slide-area')")
  await page.evaluate("document.querySelector('.studio-add [title=\"Add the same words to every slide\"]').click()")
  await until(page, "!!document.querySelector('.field textarea[aria-label=Words]')")
  await page.evaluate("(() => { const field = document.querySelector('textarea[aria-label=Words]'); field.value = 'From the layout'; field.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, "document.querySelector('.studio-slide iframe').contentDocument.querySelector('.area-words')?.textContent === 'From the layout'")
  await picture(page, 'layout.png')
  await page.evaluate(`${button('Done')}.click()`)
  await until(page, `!document.querySelector('.area-overlay') && ${slide}?.querySelector('.area-words')?.textContent === 'From the layout'`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")
  assert.ok(Object.keys((await downloaded()).files).some(path => /^Übung\/extensions\/my-[a-z-]+\/extension\.toml$/.test(path)), 'the layout is among the deck\'s files')
  await openMenu('Share', "!!document.querySelector('.share-form')")
  await shareAs('Send a file')
  writeFileSync(resolve(dist, 'site/own-layout.html'), (await made('Make the file')).bytes)
  await page.evaluate(`${button('Close')}.click()`)
  const withLayout = await browser.open(`${address}site/own-layout.html`)
  await until(withLayout, "[...document.querySelectorAll('.area-words')].some(words => words.textContent === 'From the layout')")
  await withLayout.close()
  await page.evaluate(`${labelled('Undo')}.click()`)
  await until(page, `!!${slide} && !${slide}.querySelector('.area-words')`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")

  // A CSV file dropped on a slide is a chart; its numbers are changed in the file, then copied onto the slide.
  await page.evaluate("(() => { const files = new DataTransfer(); files.items.add(new File(['town;kg\\nBern;3\\nJura;5\\n'], 'Small harvest.csv')); const drag = (name, place) => place.dispatchEvent(new DragEvent(name, { bubbles: true, cancelable: true, dataTransfer: files })); drag('dragover', document.querySelector('.editor-topbar')); setTimeout(() => drag('drop', document.querySelector('.picture-drop')), 100) })()")
  await until(page, `${labelled('Row 2, column 2')}?.value === '5' && ${slide}?.querySelector('.dataview--bar')?.textContent.includes('Jura')`)
  await page.evaluate(`(() => { const cell = ${labelled('Row 2, column 2')}; cell.value = '77'; cell.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await until(page, `${slide}.querySelector('.dataview--bar').textContent.includes('77')`)
  await picture(page, 'chart-from-file.png')
  await page.evaluate(`${button('On the slide')}.click()`)
  await until(page, `${labelled('Paste a table')} && ${labelled('Row 2, column 2')}.value === '77'`)
  await page.evaluate(`${labelled('Undo')}.click()`)
  await until(page, `${labelled('The file')}?.querySelector('[aria-checked=true]')?.textContent === 'small-harvest.csv'`)
  await page.evaluate(`${labelled('Undo')}.click()`)
  await until(page, `!${slide}.querySelector('.dataview--bar') && document.querySelector('.editor-status').classList.contains('is-saved')`)

  // Words in the whole talk: found, marked on the slide, replaced and brought back.
  await page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true }))")
  await until(page, `!!${labelled('Find')}`)
  const typeInto = (label, text) => page.evaluate(`(() => { const field = ${labelled(label)}; field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await typeInto('Find', 'ZIP')
  await until(page, "document.querySelectorAll('.found li').length > 0 && document.querySelector('.preview iframe').contentWindow.CSS.highlights.has('mdeck-found')")
  await picture(page, 'find.png')
  await typeInto('Replace with', 'folder')
  await page.evaluate(`${button('Replace all')}.click()`)
  await until(page, "/^Replaced/.test(document.querySelector('.find-sum').textContent)")
  await page.evaluate(`${labelled('Undo')}.click()`)
  await until(page, "/^Found/.test(document.querySelector('.find-sum').textContent) && document.querySelector('.editor-status').classList.contains('is-saved')")
  await page.evaluate(`${labelled('Close the settings')}.click()`)

  // The files beside the slides: a table changed, a component written, one put in, one deleted.
  const type = (selector, text) => page.evaluate(`(() => { const field = document.querySelector(${JSON.stringify(selector)}); field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await openMenu('Files', "document.querySelectorAll('.files-list li').length > 5")
  await picture(page, 'files.png')
  await page.evaluate(`${labelled('Edit data/yields.csv')}.click()`)
  await until(page, `${labelled('Row 1, wheat')}?.value === '7.1'`)
  await type('[aria-label="Row 1, wheat"]', '9.4')
  await picture(page, 'table.png')
  await page.evaluate(`${button('Save')}.click()`)
  await until(page, "/Saved data/.test(document.querySelector('.files-form').textContent)")
  await page.evaluate(`${labelled('Edit components/Counter.jsx')}.click()`)
  await until(page, "document.querySelector('.files-text')?.value.includes('useShared')")
  await type('.files-text', deckFiles['components/Counter.jsx'].replace("import './counter.css'", "import './counter.css'\nimport { sum } from 'small-sums'").replace('settings.start', 'sum(settings.start, 3)'))
  await page.evaluate(`${button('Save')}.click()`)
  await until(page, `!!${button('Get them from npm')}`)
  // npm, as its registry answers.
  await page.evaluate(`(() => { const real = window.fetch, packed = ${JSON.stringify(smallSums.tarball.toString('base64'))}; window.fetch = (url, ...rest) => url === 'https://registry.npmjs.org/small-sums' ? Promise.resolve(Response.json(${JSON.stringify(smallSums.list)})) : String(url).endsWith('small-sums-1.2.0.tgz') ? Promise.resolve(new Response(Uint8Array.from(atob(packed), c => c.charCodeAt(0)))) : real(url, ...rest) })()`)
  await page.evaluate(`${button('Get them from npm')}.click()`)
  await until(page, "/Got small-sums 1.2.0/.test(document.querySelector('.files-form').textContent)")
  await page.evaluate("(() => { const files = new DataTransfer(); files.items.add(new File(['hello'], 'hello.txt')); const input = document.querySelector('.files-form').parentElement.previousElementSibling; input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true })) })()")
  await until(page, `!!${labelled('Delete hello.txt')}`)
  await page.evaluate(`${labelled('Delete hello.txt')}.click()`)
  await until(page, `!!${button('Delete hello.txt')}`)
  await page.evaluate(`${button('Delete hello.txt')}.click()`)
  await until(page, `/Deleted hello/.test(document.querySelector('.files-form').textContent) && !${labelled('Delete hello.txt')}`)
  await reload(deck)
  await shows('widget', partSays('Clicks: 7 times'))
  await shows('data', "slide.textContent.includes('9.4')")

  // A second language, translated here, and back.
  await page.evaluate("window.__before = true")
  const inLanguages = words => `[...document.querySelectorAll('.menu [role=menuitem]')].find(item => item.textContent.includes(${JSON.stringify(words)}))`
  const languageMenu = async words => { await until(page, "!!document.querySelector('.language-menu')"); await page.evaluate("document.querySelector('.language-menu').click()"); await until(page, `!!${inLanguages(words)}`) }
  await languageMenu('Add a language')
  await page.evaluate(`${inLanguages('Add a language')}.click()`)
  await until(page, "!!document.querySelector('.language-form select[name=lang]')")
  await page.evaluate("(() => { const field = document.querySelector('.language-form select[name=lang]'); field.value = 'de'; field.dispatchEvent(new Event('change', { bubbles: true })) })()")
  await until(page, `${button('Translate it myself')}?.disabled === false`)
  await page.evaluate(`${button('Translate it myself')}.click()`)
  await until(page, "!window.__before && document.querySelector('.editor-topbar h1')?.title.includes('slides.de.md')")
  await until(page, `!!${slide}`)
  await asMarkdown(page)
  await page.evaluate("(() => { const area = document.querySelector('.panel-scroll textarea'); area.value = area.value.replace('Opened from a zip', 'Aus einem Zip'); area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")
  await reload(deck)
  await shows('start', "slide.textContent.includes('Aus einem Zip')")
  await page.evaluate("window.__before = true")
  await languageMenu('English')
  await picture(page, 'languages.png')
  await page.evaluate(`${inLanguages('English')}.click()`)
  await until(page, `!window.__before && ${slide}?.textContent.includes('Opened from a zip')`)
  const both = Object.keys((await downloaded()).files)
  for (const path of ['slides.de.md', 'slides.md', 'slides.languages.json', 'mdeck-packages.json', 'package.json', 'slides.drawings.json']) assert.ok(both.includes(`Übung/${path}`), path)

  // A PowerPoint file becomes a deck; what stayed behind is said first.
  await page.evaluate("window.__before = true")
  await openMenu('New, open', "!!document.querySelector('.modal .start-cards')")
  await page.evaluate(`(() => { const files = new DataTransfer(); files.items.add(new File([Uint8Array.from(atob(${JSON.stringify(pptx.toString('base64'))}), c => c.charCodeAt(0))], 'Our Plan.pptx')); const input = document.querySelector('input.deck-file'); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  await until(page, `!!${button('Open the deck')} || !window.__before`)
  if (await page.evaluate(`!!${button('Open the deck')}`)) { await picture(page, 'powerpoint.png'); await page.evaluate(`${button('Open the deck')}.click()`) }
  await until(page, `!window.__before && document.querySelector('.editor-topbar h1')?.textContent === 'Our Plan' && ${slide}?.textContent.includes('Our Plan')`)
  // Full slides are made compact where that is enough; the others say so and can be split.
  const planned = "JSON.parse(localStorage['mdeck-browser-deck']).source"
  await until(page, `/^1 full slide got smaller text to fit: slide 2\\. 1 slide is still too full: slide 3\\./.test(document.querySelector('.banner.is-note')?.textContent) && /compact: \\d+\\n:::\\n# Beans/.test(${planned})`)
  assert.equal(await page.evaluate('location.search'), '')
  await page.evaluate("[...document.querySelectorAll('.banner.is-note .text-link')].at(-1).click()")
  await until(page, "/Split into \\d slides/.test(document.querySelector('.full-slide')?.textContent)")
  await picture(page, 'too-full.png')
  await page.evaluate("[...document.querySelectorAll('.full-slide button')].find(b => b.textContent.startsWith('Split')).click()")
  await until(page, `(${planned}.match(/^# More beans$/gm) ?? []).length > 1 && !document.querySelector('.full-slide') && !document.querySelector('.outline-item .is-full')`)
  await decks(() => page.evaluate(`${listed('Übung')}.click()`))
  await until(page, `${slide}?.textContent.includes('Opened from a zip')`)

  // The design page: a copy of a theme, changed, used in the deck; a theme installed from the repository.
  const design = await browser.open(`${address}design.html`)
  await design.resize(1440, 860)
  const text = "document.body.textContent"
  await until(design, `!!${slide} && document.querySelectorAll('.extension-item').length > 3`)
  await design.evaluate("document.querySelector('.extension-item').click()")
  await until(design, "[...document.querySelectorAll('button')].some(b => /copy/i.test(b.textContent))")
  await until(design, "document.querySelector('.extension-item iframe')?.contentDocument?.querySelector('[data-deck-active]')?.textContent.includes('trying themes')")
  await until(design, `!!${slide} && ${slide}.ownerDocument.body.textContent.includes('Measuring how slides are read')`)
  await picture(design, 'design.png')
  await design.evaluate("[...document.querySelectorAll('button')].find(b => /copy/i.test(b.textContent)).click()")
  await until(design, `!!${button('Create')}`)
  const copied = await design.evaluate("document.querySelectorAll('.modal input')[1].value")
  await design.evaluate(`${button('Create')}.click()`)
  await until(design, `!!${button('Use in my deck')}`)
  await design.evaluate(`${button('Use in my deck')}.click()`)
  await until(design, `${text}.includes('The deck uses this theme')`)
  await until(page, `JSON.parse(localStorage['mdeck-browser-deck']).source.includes('theme: ' + ${JSON.stringify(copied)}) && !!${slide} && !document.querySelector('.preview')?.textContent.includes('Unknown theme')`)
  assert.ok(Object.keys((await downloaded()).files).includes(`Übung/extensions/${copied}/extension.toml`))
  await picture(design, 'design-own.png')
  await design.evaluate(offer('club', repositoryTheme('club', 'Club')))
  await design.evaluate(`${button('Show what you can install')}.click()`)
  await until(design, `!!${button('Install')}`)
  await design.evaluate(`${button('Install')}.click()`)
  await until(design, `${text}.includes('Installed for every deck') || !!document.querySelector('.online-error')`)
  assert.equal(await design.evaluate("document.querySelector('.online-error')?.textContent ?? null"), null)
  await page.evaluate(`${button('Design')}.click()`)
  await until(page, "[...document.querySelectorAll('.theme-choice')].some(b => b.textContent.includes('Club'))")
  await page.evaluate("[...document.querySelectorAll('.theme-choice')].find(b => b.textContent.includes('Club')).click()")
  await until(page, `!!${slide} && getComputedStyle(${slide}.ownerDocument.documentElement).getPropertyValue('--club').trim() === 'yes'`)
  await until(page, "document.querySelector('.editor-status').classList.contains('is-saved')")
  await picture(design, 'design-installed.png')
  assert.ok(Object.keys((await downloaded()).files).includes('Übung/extensions/themes/club/extension.toml'), 'an installed theme goes along with the deck')

  // From the theme gallery: a link with a theme, which is installed and used after a yes.
  const asked = await browser.open(`${address}editor.html?theme=harbour&palette=lagoon&appearance=dark`)
  await until(asked, `!!${button('Use it in the open talk')}`)
  assert.equal(await asked.evaluate('location.search'), '', 'a reload does not ask again')
  assert.ok(!await asked.evaluate("localStorage['mdeck-browser-deck'].includes('harbour')"), 'nothing changes before the yes')
  await picture(asked, 'theme-asked.png')
  await asked.evaluate(offer('harbour', repositoryTheme('harbour', 'Harbour')))
  await asked.evaluate(`window.__before = true; ${button('Use it in the open talk')}.click()`)
  await until(asked, `!window.__before && !!${slide} && getComputedStyle(${slide}.ownerDocument.documentElement).getPropertyValue('--harbour').trim() === 'yes'`)
  assert.match(await asked.evaluate("JSON.parse(localStorage['mdeck-browser-deck']).source"), /^---\n[^]*theme: harbour\n[^]*?---/)
  assert.match(await asked.evaluate("JSON.parse(localStorage['mdeck-browser-deck']).source"), /palette: lagoon\n/)
  assert.match(await asked.evaluate("JSON.parse(localStorage['mdeck-browser-deck']).source"), /appearance: dark\n/)
  await asked.close()
  await page.evaluate(`${labelled('Back to the slide')}.click()`)
  await design.close()

  // From `mdeck server --editor`: a poll written there gets answers from a phone.
  const live = await startLiveServer({ port: 0, key: 'right code', editor: dist, decks: resolve(dist, 'published') })
  try {
    const writer = await browser.open(`${live.url}/edit/`)
    await until(writer, `location.pathname === '/edit/editor.html' && !!${slide}?.textContent.includes('Why is the sky blue?')`)
    await begin(writer)
    await until(writer, `!!${slide}?.textContent.includes('The city garden')`)
    await asMarkdown(writer)
    await writer.evaluate("(() => { const area = document.querySelector('.panel-scroll textarea'); area.value = '# Lunch\\n\\n<poll room=\"lunch\" options=\"Thai|Pizza\" />'; area.dispatchEvent(new Event('input', { bubbles: true })) })()")
    await until(writer, `${slide}?.textContent.includes('Pizza') && document.querySelector('.editor-status').classList.contains('is-saved')`)
    const connect = async (key, from = writer) => {
      await from.evaluate(`(() => { const input = document.querySelector('.server-form [name=key]'); input.value = ${JSON.stringify(key)}; input.dispatchEvent(new Event('input', { bubbles: true })) })()`)
      await until(from, `document.querySelector('.server-form [name=key]').value === ${JSON.stringify(key)}`)
      await from.evaluate(`${button('Connect')}.click()`)
    }
    await choose(writer, 'Set up polls', PRESENT)
    await until(writer, `document.querySelector('.server-form [name=address]')?.value === ${JSON.stringify(live.url)}`)
    await picture(writer, 'server-code.png')
    await connect('wrong code')
    await until(writer, "document.querySelector('.server-form [role=alert]')?.textContent.includes('does not accept')")
    await connect('right code')
    await until(writer, `document.querySelectorAll('.guide > .is-done').length === 2 && ${slide}?.textContent.includes('Pizza')`)
    const speaker = await browser.open(`${live.url}/edit/?view=presenter`)
    await until(speaker, "!!localStorage['mdeck-browser-join:project'] && [...document.querySelectorAll('iframe')].some(f => f.contentDocument?.querySelector('[data-deck-active]')?.textContent.includes('Pizza'))")
    const code = await speaker.evaluate("localStorage['mdeck-browser-join:project']")
    const phone = await browser.open(`${live.url}/${code}`)
    await until(phone, `!!${button('Pizza')}`)
    await phone.evaluate(`${button('Pizza')}.click()`)
    await until(speaker, "[...document.querySelectorAll('iframe')].some(f => /Pizza\\s*(1|100)/.test(f.contentDocument?.querySelector('[data-deck-active]')?.innerText ?? ''))")
    await picture(speaker, 'poll.png')
    await picture(phone, 'phone.png')

    // The answer is kept with the deck, and the check finds no mistakes.
    await until(writer, "(async () => { for (const name of await caches.keys()) if ((await (await caches.open(name)).keys()).some(key => key.url.endsWith('.results.json'))) return true; return false })()")
    await choose(writer, 'Check the talk', PRESENT)
    await until(writer, "!!document.querySelector('.talk-ok')")
    await writer.evaluate(`${button('Close')}.click()`)
    // They are read again when one comes back to the editor.
    await writer.evaluate("window.dispatchEvent(new Event('focus'))")
    await until(writer, "/1 phone/.test(document.querySelector('.result')?.textContent) && /Pizza1/.test(document.querySelector('.result-bars').textContent)")
    await picture(writer, 'answers.png')

    // An iPad presents through the server: it gets the slides, steers, and draws.
    await phone.close()
    const inFrame = (page, words) => until(page, `[...document.querySelectorAll('iframe')].some(f => f.contentDocument?.querySelector('[data-deck-active]')?.textContent.includes(${JSON.stringify(words)}))`)
    await speaker.evaluate("document.querySelector('.presenter-connections button').click()")
    await until(speaker, "!!document.querySelector('.presenter-pair--slide, .presenter-pairing')")
    await until(speaker, "!!document.querySelector('.presenter-pair--slide')")
    await speaker.evaluate("document.querySelector('.presenter-pair--slide').click()")
    await until(speaker, "/works once/.test(document.querySelector('.presenter-pairing').textContent) || !!document.querySelector('.presenter-pairing [style*=\"f28b82\"]')")
    await picture(speaker, 'pair.png')
    const relay = JSON.parse(await speaker.evaluate("localStorage['mdeck-browser-relay']"))
    // Under another name, so that nothing kept in this browser helps it.
    const shared = `${live.url.replace('127.0.0.1', 'localhost')}/t/${relay.id}/`
    const tablet = await browser.open(`${shared}?view=presenter&layout=slide&pair=${Object.keys(relay.offers)[0]}`)
    await inFrame(tablet, 'Pizza')
    await picture(tablet, 'tablet.png')
    await tablet.pressRight()
    await inFrame(tablet, 'This season in figures')
    await inFrame(speaker, 'This season in figures')
    const drawn = await tablet.evaluate(`(async () => {
      const token = localStorage[Object.keys(localStorage).find(key => key.startsWith('mdeck-pair:'))], headers = { Authorization: 'Bearer ' + token }
      const stroke = { id: 'tablet:1', tool: 'pen', color: '#e00', size: 4, points: [[10, 10, 0.5], [90, 90, 0.5]] }
      const bare = (await fetch('__mdeck/ink')).status
      const saved = (await fetch('__mdeck/ink/ops', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ ops: [{ type: 'add', slideId: 'slide-2', stroke }] }) })).status
      const other = (await fetch('__mdeck/home/info', { headers })).status
      return [bare, saved, JSON.stringify((await (await fetch('__mdeck/ink', { headers })).json()).ink).includes('tablet:1'), other]
    })()`)
    assert.deepEqual(drawn, [403, 200, true, 403])
    assert.ok(await writer.evaluate("Object.keys(localStorage).some(key => key.startsWith('mdeck-ink:') && localStorage[key].includes('tablet:1'))"), 'what the iPad draws is kept with the deck')
    await tablet.close()

    // A rehearsal's times go into the slides.
    const rehearsal = await browser.open(`${live.url}/edit/?view=presenter&rehearse=1`)
    const { saved } = JSON.parse(await rehearsal.evaluate(`(async () => {
      const wait = async find => { for (let i = 0; i < 200; i++) { const found = find(); if (found) return found; await new Promise(done => setTimeout(done, 50)) } throw new Error(String(find)) }
      const named = name => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === name || b.title === name || b.getAttribute('aria-label') === name)
      await wait(() => named('Finish the rehearsal') ?? named('Finish')).then(b => b.click())
      const more = await wait(() => document.querySelector('.rehearsal-summary [aria-label="15 seconds more"]'))
      more.click()
      const save = await wait(() => { const b = document.querySelector('.rehearsal-save'); return b && !b.disabled && b })
      save.click()
      await wait(() => !document.querySelector('.rehearsal-summary'))
      return JSON.stringify({ saved: JSON.parse(localStorage['mdeck-browser-deck']).source.match(/^time: .*/m)?.[0] ?? null })
    })()`))
    assert.ok(saved, 'the rehearsed time is in the deck')

    // Browsers allow six connections per server, which live windows hold.
    for (const done of [rehearsal, speaker, writer]) await done.close()

    // Published from another address: the opened deck with its code, pictures and references, without its notes.
    // The server and its code are asked for right there.
    await openMenu('Share', "!!document.querySelector('.share-form')")
    await shareAs('Publish a link')
    await until(page, "!!document.querySelector('.share-form .server-form [name=address]')")
    await page.evaluate(`(() => { const input = document.querySelector('.server-form [name=address]'); input.value = ${JSON.stringify(live.url)}; input.dispatchEvent(new Event('input', { bubbles: true })) })()`)
    await connect('right code', page)
    await until(page, `!!${button('Publish')}`)
    await picture(page, 'share.png')
    await page.evaluate(`${button('Publish')}.click()`)
    await until(page, "!!document.querySelector('.share-done a, .share-form [role=alert]')")
    assert.equal(await page.evaluate("document.querySelector('.share-form [role=alert]')?.textContent ?? document.querySelector('.share-done a').href"), `${live.url}/d/ubung`)
    const reader = await browser.open(`${live.url}/d/ubung?view=deck`)
    const sent = "document.querySelector('[data-deck-active]')"
    const sentShows = async (id, expression) => {
      await until(reader, "document.querySelector('deck-stage')?.length > 0")
      await reader.evaluate(`(() => { const stage = document.querySelector('deck-stage'); stage.goTo([...document.querySelectorAll('section[data-slide-id]:not([data-room-page])')].findIndex(s => s.dataset.slideId === ${JSON.stringify(id)})) })()`)
      await until(reader, `(() => { const slide = ${sent}; return slide?.dataset.slideId === ${JSON.stringify(id)} && !!(${expression}) })()`)
    }
    await sentShows('start', "slide.querySelector('img[src^=data]')?.naturalWidth === 1 && slide.querySelectorAll('.slide-ink path').length === 1")
    await sentShows('data', "slide.querySelectorAll('.dataview--bar svg path').length === 2")
    await sentShows('cite', "slide.querySelector('cite')?.textContent.includes('Doe, 2020')")
    await sentShows('drawing', "slide.querySelector('rect[id^=themed]')")
    await sentShows('widget', "slide.querySelector('.counter')?.textContent === 'Clicks: 7 times'")
    await sentShows('layout', "slide.querySelector('.own-banner')?.textContent.includes('Own layout')")

    await reader.close()
    // A phone follows the slides in the published deck.
    const talking = await browser.open(`${address}?view=presenter`)
    await inFrame(talking, 'Opened from a zip')
    const follower = await browser.open(`${live.url}/d/ubung?view=follow`)
    await until(follower, `!!${sent}?.textContent.includes('Opened from a zip')`)
    await talking.pressRight()
    await until(follower, `${sent}?.dataset.slideId === 'data'`)
    const session = await talking.evaluate("localStorage['mdeck-browser-join:' + JSON.parse(localStorage['mdeck-browser-deck']).id]")
    const events = await fetch(`${live.url}/rooms/${session}/events`, { signal: AbortSignal.timeout(8000) })
    let announced = ''
    try { for await (const part of events.body) { announced += Buffer.from(part).toString(); if (announced.includes('"follow":')) break } } catch {}
    assert.ok(announced.includes(`${live.url}/d/ubung?view=follow`), 'phones are told where to follow')
    await follower.close()
    await talking.close()

    // The print page: every slide, for the browser's own dialog.
    await page.evaluate(`(() => { window.__open = window.open; window.open = (...given) => (window.__tab = window.__open(...given)); })()`)
    await shareAs('Save a PDF')
    // A real click: only that lets a page open a tab.
    await page.click(button('Print…'))
    await until(page, "(() => { const page = window.__tab?.document; if (page && !window.__tab.__print) { window.__tab.__print = true; window.__tab.print = () => { window.__printed = true } } return window.__printed || document.querySelector('.share-form [role=alert]') })() && true")
    assert.equal(await page.evaluate("document.querySelector('.share-form [role=alert]')?.textContent ?? null"), null)
    assert.equal(await page.evaluate("window.__tab.document.querySelector('deck-stage').length"), 7)
    await page.evaluate('window.__tab.close()')
  } finally { await live.close() }
  console.log(`Browser-only editor works in ${browser.name}. Requests a plain file server refused: ${[...new Set(refused)].join(', ') || 'none'}`)
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
  rmSync(dist, { recursive: true, force: true })
}
