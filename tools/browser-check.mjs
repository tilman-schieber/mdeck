// Real-browser regression check, driven over the DevTools protocol by the same
// helper that renders PDFs. Uses a local Chrome; set MDECK_CHROME to override.
//   npm run test:browser
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, copyFileSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'
import { launchChrome } from '../src/build/chrome.js'
import { baseConfig } from '../src/build/config.js'
import { homePlugin } from '../src/build/homePlugin.js'
import { livePlugin } from '../src/live/server.js'
import { createPairing, pairingPlugin } from '../src/build/pairing.js'
import { sessionCode } from '../src/live/code.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { inkPlugin } from '../src/build/inkPlugin.js'
import { resultsPlugin } from '../src/build/resultsPlugin.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const temp = mkdtempSync(resolve(tmpdir(), 'mdeck-browser-check-'))
let browser, dev, pollDev, inkDev, stageDev, videoDev, langDev, clickDev, tablet2
try {
  // Two slides, the first on a layout of its own: the layout is the example's.
  const comparison = resolve(temp, 'comparison/slides.md')
  cpSync(resolve(root, 'tests/fixtures/comparison'), dirname(comparison), { recursive: true })
  cpSync(resolve(root, 'examples/custom-layouts/extensions/comparison'), resolve(dirname(comparison), 'extensions/comparison'), { recursive: true })
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', comparison, '-o', resolve(temp, 'deck.html')], { cwd: root, stdio: 'pipe' })
  browser = await launchChrome({ dir: temp, timeout: 45000 })
  const open = path => browser.open(path)
  async function until(page, expression, { attempts = 150 } = {}) {
    if (!await page.waitFor(expression, { attempts, interval: 50 })) throw new Error(`Condition did not become true: ${expression}`)
  }
  // Drawing starts with the laser on a touch screen and with the pen on a
  // computer; strokes need the pen. `doc` is the document with the stage
  // (the presenter view's frame).
  async function choosePen(page, doc = 'document') {
    // A touch screen starts with the toolbar folded.
    await page.evaluate(`${doc}.querySelector('.ink-expand')?.click()`)
    await until(page, `!!${doc}.querySelector('.ink-btn[title=Pen]')`)
    const touch = await page.evaluate('matchMedia("(pointer: coarse)").matches')
    assert.equal(await page.evaluate(`${doc}.querySelector('deck-stage').inkTool.tool`), touch ? 'laser' : 'pen', 'drawing starts with the laser on a touch screen, the pen on a computer')
    await page.evaluate(`${doc}.querySelector('.ink-btn[title=Pen]').click()`)
    await until(page, `${doc}.querySelector('deck-stage').inkTool.tool === 'pen'`)
  }

  // A hosted reader keeps media separate and removes the notes themselves.
  const hostedDeck = resolve(temp, 'hosted.md')
  writeFileSync(hostedDeck, '---\ntheme: neue\n---\n\n---\nid: first\n---\n# Hosted\n\n![Photo](./reader-photo.svg)\n\n:::notes\nPRIVATE_READER_NOTES\n![Private](./private-notes.svg)\n:::\n')
  writeFileSync(resolve(temp, 'reader-photo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>')
  writeFileSync(resolve(temp, 'private-notes.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><text fill="var(--accent)">PRIVATE_NOTES_SVG_CONTENT</text></svg>')
  writeFileSync(resolve(temp, 'hosted.ink.json'), '{}')
  const hosted = resolve(temp, 'hosted/index.html')
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', hostedDeck, '--reader', '--no-drawings', '-o', hosted], { cwd: root, stdio: 'pipe' })
  assert.ok(!readFileSync(hosted, 'utf8').includes('PRIVATE_READER_NOTES'))
  assert.ok(!readFileSync(hosted, 'utf8').includes('PRIVATE_NOTES_SVG_CONTENT'), 'notes-only themed SVG markup is not bundled into public output')
  assert.ok(existsSync(resolve(temp, 'hosted/reader-photo.svg')))
  assert.equal(existsSync(resolve(temp, 'hosted/private-notes.svg')), false, 'notes-only media is not copied into public output')
  const reader = await open('hosted/index.html')
  await until(reader, "!!document.querySelector('.reader-view')")
  await reader.evaluate("Object.defineProperty(navigator.clipboard, 'writeText', { value: async text => { window.__copied = text } }); [...document.querySelectorAll('.reader-bottom button')].find(b => b.textContent.includes('Copy')).click()")
  await until(reader, '!!window.__copied')
  const copied = await reader.evaluate('window.__copied')
  assert.equal(new URL(copied).searchParams.get('view'), 'reader')
  assert.equal(new URL(copied).hash, '#first')
  const reopened = await open(copied)
  await until(reopened, "!!document.querySelector('.reader-view')")
  const oldAddress = await open('hosted/index.html?v=s&design=neue')
  await until(oldAddress, "!!document.querySelector('[role=alert] a')")
  assert.equal(await oldAddress.evaluate("new URL(document.querySelector('[role=alert] a').href).searchParams.get('view')"), 'reader')
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', hostedDeck, '--reader', '--notes', '--no-drawings', '-o', resolve(temp, 'with-notes.html')], { cwd: root, stdio: 'pipe' })
  assert.ok(readFileSync(resolve(temp, 'with-notes.html'), 'utf8').includes('PRIVATE_READER_NOTES'))
  assert.ok(readFileSync(resolve(temp, 'with-notes.html'), 'utf8').includes('PRIVATE_NOTES_SVG_CONTENT'), '--notes preserves themed SVGs referenced by the notes')

  // Data: a CSV file beside the deck travels in the build; a bar chart builds
  // up series by series; a dark palette colours it; a table follows the
  // theme; the chart is a hotspot; a dataview that does not exist says so.
  const dataDeck = resolve(temp, 'data.md')
  writeFileSync(resolve(temp, 'yields.csv'), 'region;wheat;barley\nAargau;7,1;5,9\nBern;7,8;6,0\n')
  writeFileSync(dataDeck, '---\ntheme: neue\nappearance: dark\nhotspots: auto\n---\n\n---\n# Bars\n\n:::columns\n<data show="bar" src="yields.csv" steps="series" title="Yield" />\n+++\nWheat yields more everywhere.\n:::\n\n---\n# Table\n\n<data highlight="Bern">\nregion, canton, wheat\nAargau, AG, 7.1\nBern, BE, 7.8\n</data>\n\n---\n# Wrong\n\n<data show="pie">\na, b\nx, 1\n</data>\n')
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', dataDeck, '-o', resolve(temp, 'data.html')], { cwd: root, stdio: 'pipe' })
  rmSync(resolve(temp, 'yields.csv'))
  const dataPage = await open('data.html?view=deck')
  await until(dataPage, "document.querySelectorAll('.dataview--bar svg path').length === 4")
  assert.equal(await dataPage.evaluate("[...document.querySelectorAll('.dataview--bar .dataview-legend > span')].map(s => s.textContent).join()"), 'wheat,barley')
  assert.equal(await dataPage.evaluate("document.querySelectorAll('.dataview--bar [data-step]').length"), 4, 'every bar is part of its series\' step')
  assert.equal(await dataPage.evaluate("document.querySelectorAll('.dataview--bar [data-step-visible]').length"), 0)
  await dataPage.evaluate("document.querySelector('deck-stage').next()")
  await until(dataPage, "document.querySelectorAll('.dataview--bar [data-step-visible]').length === 2")
  assert.equal(await dataPage.evaluate("document.querySelector('.dataview--bar [data-step-visible] path').getAttribute('fill')"), 'var(--dataview-1)', 'the first series comes first')
  // Dark: the first series is the palette's accent, drawn on the dark slide.
  const [accent, fill] = await dataPage.evaluate("(() => { const path = document.querySelector('.dataview--bar path'); return [getComputedStyle(path.closest('.slide')).getPropertyValue('--accent').trim(), getComputedStyle(path).fill] })()")
  assert.ok(accent && fill !== 'rgb(0, 0, 0)', `the bars take the palette's colour (${fill})`)
  // A chart as wide as the slide gains nothing from a zoom; in a column it does.
  assert.ok(await dataPage.evaluate("document.querySelector('deck-stage')._hotspots.some(spot => spot.element.querySelector('.dataview') || spot.element.closest('.dataview'))"), 'the chart is a hotspot')
  assert.match(await dataPage.evaluate("document.querySelector('.dataview--bar .dataview-sr').textContent"), /Aargau.*7\.1.*5\.9/, 'a table for screen readers, numbers in the deck\'s language (a semicolon file with decimal commas, an English deck)')
  await dataPage.evaluate("document.querySelector('deck-stage').goTo(1)")
  await until(dataPage, "!!document.querySelector('[data-deck-active] .dataview-table tr.is-highlight')")
  assert.equal(await dataPage.evaluate("document.querySelector('[data-deck-active] .dataview-table tr.is-highlight th').textContent"), 'Bern')
  assert.equal(await dataPage.evaluate("[...document.querySelectorAll('[data-deck-active] .dataview-table thead th')].map(th => th.textContent).join()"), 'region,canton,wheat', 'a table shows its text columns too')
  assert.match(await dataPage.evaluate("document.querySelectorAll('.dataview-problem')[0]?.textContent ?? ''"), /No dataview "pie".*Available: bar/)
  await dataPage.close()

  // Saved ink from <deck>.drawings.json is bundled and drawn in the deck and in Read mode.
  const inkDeck = resolve(temp, 'ink.md')
  writeFileSync(inkDeck, '---\ntheme: neue\n---\n\n---\nid: marked\n---\n# Marked up\n\n---\n# Second\n')
  writeFileSync(resolve(temp, 'ink.drawings.json'), JSON.stringify({ version: 1, width: 1920, height: 1080, slides: { marked: [{ id: 'check:1', tool: 'pen', color: '#e11d48', size: 8, points: [[200, 300, 0.4], [600, 320, 0.8], [900, 280, 0.6]] }] } }))
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', inkDeck, '-o', resolve(temp, 'ink.html')], { cwd: root, stdio: 'pipe' })
  const inked = await open('ink.html?view=deck')
  await until(inked, "document.querySelectorAll('.slide-ink path').length === 1")
  // Drawing: D starts ink mode, a pen stroke becomes saved ink on the same
  // slide, and undo takes it back.
  await inked.evaluate("document.querySelector('deck-stage').inking = true")
  await until(inked, "!!document.querySelector('.ink-toolbar')")
  await choosePen(inked)
  const rect = await inked.evaluate("(() => { const r = document.querySelector('deck-stage').getBoundingClientRect(); return [r.left, r.top, r.width, r.height] })()")
  const at = f => [rect[0] + rect[2] * f[0], rect[1] + rect[3] * f[1]]
  const pen = { button: 'left', pointerType: 'pen', force: 0.6 }
  await inked.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at([0.2, 0.6])[0], y: at([0.2, 0.6])[1], clickCount: 1, buttons: 1, ...pen })
  for (let i = 1; i <= 10; i++) { const [x, y] = at([0.2 + 0.07 * i, 0.6]); await inked.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 1, ...pen }) }
  await inked.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at([0.9, 0.6])[0], y: at([0.9, 0.6])[1], clickCount: 1, buttons: 0, ...pen })
  await until(inked, "document.querySelectorAll('.slide-ink path').length === 2")
  assert.equal(await inked.evaluate("document.querySelector('deck-stage').index"), 0, 'drawing does not change slides')
  await inked.evaluate("document.querySelector('.ink-btn[title=Undo]').click()")
  await until(inked, "document.querySelectorAll('.slide-ink path').length === 1")
  // Room to write. Expand shows the slide small in the top left corner, the
  // room's ink on the stage's own layer; the button again shows it whole.
  const inkButton = title => `[...document.querySelectorAll('.ink-btn')].find(b => b.title.startsWith(${JSON.stringify(title)})).click()`
  await inked.evaluate(inkButton('Expand'))
  await until(inked, "document.querySelector('deck-stage').expanded && document.querySelectorAll('.deck-room-ink path').length === 1")
  // It moves there; then the slide is at two thirds of its size.
  await until(inked, "(() => { const s = document.querySelector('deck-stage'), c = s._canvas.getBoundingClientRect(), r = s.getBoundingClientRect(); return Math.round(c.width / Math.min(r.width, r.height * 16 / 9) * 100) === 67 })()")
  // The overview shows the slide as it is on the stage: small, with its room.
  const ov = "document.querySelector('deck-stage')"
  const drawAgain = async () => { await inked.evaluate(`${ov}.inking = true`); await until(inked, "!!document.querySelector('.ink-toolbar')") }
  await inked.evaluate(`${ov}.overview = true`)
  await until(inked, `${ov}.shadowRoot.querySelectorAll('.ov-cell').length === 2 && !!document.querySelector('section[data-room-page][data-ov-shown]')`)
  assert.equal(await inked.evaluate("(() => { const page = document.querySelector('section[data-room-page]'), copy = page.querySelector('.room-copy'), slide = document.querySelector('section[data-slide-id=marked]'); return [getComputedStyle(slide).visibility, Math.round(copy.getBoundingClientRect().width / page.getBoundingClientRect().width * 100), page.querySelectorAll(':scope > .slide-ink path').length].join() })()"), 'hidden,67,1')
  await inked.evaluate(`${ov}.overview = false`)
  await until(inked, "!document.querySelector('[data-ov-shown], [data-ov-hidden]')")
  await drawAgain()
  await inked.evaluate(inkButton('Show the slide whole'))
  await until(inked, "!document.querySelector('deck-stage').expanded && !document.querySelector('deck-stage').hasAttribute('data-room')")
  // A blank page follows the slide as its last step and has ink of its own; undo takes it away.
  await inked.evaluate(inkButton('Blank page'))
  await until(inked, "!!document.querySelector('deck-stage').pageShown")
  assert.match(await inked.evaluate("document.querySelector('deck-stage')._inkSlideId()"), /^marked#p[a-z0-9]+$/)
  assert.equal(await inked.evaluate("document.querySelector('deck-stage').index"), 0, 'a blank page belongs to its slide')
  // In the overview the page has a cell of its own after its slide, which
  // shows itself; a click on either goes there.
  await inked.evaluate(`${ov}.overview = true`)
  await until(inked, `${ov}.shadowRoot.querySelectorAll('.ov-cell').length === 3`)
  assert.equal(await inked.evaluate(`[...${ov}.shadowRoot.querySelectorAll('.ov-cell')].map(c => c.textContent.trim() + (c.hasAttribute('data-current') ? '*' : '')).join('|')`), '1  Marked up|1.1*|2  Second')
  assert.equal(await inked.evaluate("(() => { const cover = document.querySelector('[data-slide-id=marked] > .slide-page'), page = document.querySelector('section[data-extra-page][data-page]'), slide = document.querySelector('section[data-slide-id=marked]'); return [getComputedStyle(cover).display, getComputedStyle(page).display, page.getBoundingClientRect().left > slide.getBoundingClientRect().right].join() })()"), 'none,flex,true')
  await inked.evaluate(`${ov}.shadowRoot.querySelectorAll('.ov-cell')[0].click()`)
  await until(inked, `!${ov}.overview && !${ov}.pageShown && ${ov}.index === 0`)
  await inked.evaluate(`${ov}.goTo(1)`)
  await inked.evaluate(`${ov}.overview = true`)
  await until(inked, `${ov}.shadowRoot.querySelectorAll('.ov-cell').length === 3`)
  await inked.evaluate(`${ov}.shadowRoot.querySelectorAll('.ov-cell')[1].click()`)
  await until(inked, `!${ov}.overview && !!${ov}.pageShown && ${ov}.index === 0`)
  await drawAgain()
  await until(inked, "document.querySelector('.ink-btn[title=Undo]')?.disabled === false")
  await inked.evaluate("document.querySelector('.ink-btn[title=Undo]').click()")
  await until(inked, "!document.querySelector('deck-stage').pageShown && !document.querySelector('[data-deck-active] > .slide-page')")
  const inkRead = await open('ink.html?view=reader')
  await until(inkRead, "[...document.querySelectorAll('.reader-btn')].some(b => b.textContent.includes('Read'))")
  await inkRead.evaluate("[...document.querySelectorAll('.reader-btn')].find(b => b.textContent.includes('Read')).click()")
  await until(inkRead, "document.querySelectorAll('.reader-read .slide-ink path').length === 1")

  // Drawing in the presenter view: Draw turns on the main frame's ink mode,
  // and the audience window shows the stroke while it is drawn and after.
  const inkPresenter = await open('ink.html?view=presenter')
  const inkFrame = "document.querySelector('iframe')?.contentWindow?.document"
  await until(inkPresenter, `${inkFrame}?.querySelectorAll('.slide-ink path').length === 1`)
  await delay(200)
  const inkSession = await inkPresenter.evaluate("new URL(location.href).searchParams.get('session')")
  const inkAudience = await open('ink.html?view=audience&session=' + inkSession)
  await until(inkAudience, "document.querySelectorAll('.slide-ink path').length === 1")
  await inkPresenter.evaluate("document.querySelector('.presenter-draw').click()")
  await until(inkPresenter, "document.querySelector('.presenter-draw').getAttribute('aria-pressed') === 'true'")
  await choosePen(inkPresenter, inkFrame)
  const frameBox = await inkPresenter.evaluate(`(() => { const f = document.querySelector('iframe').getBoundingClientRect(), r = ${inkFrame}.querySelector('deck-stage').getBoundingClientRect(); return [f.left + r.left, f.top + r.top, r.width, r.height] })()`)
  const inFrame = ([fx, fy]) => ({ x: frameBox[0] + frameBox[2] * fx, y: frameBox[1] + frameBox[3] * fy })
  await inkPresenter.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...inFrame([0.2, 0.3]), clickCount: 1, buttons: 1, ...pen })
  for (let i = 1; i <= 6; i++) await inkPresenter.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...inFrame([0.2 + 0.05 * i, 0.3]), buttons: 1, ...pen })
  await until(inkAudience, "document.querySelector('deck-stage').shadowRoot.querySelectorAll('.ink-live path').length === 1")
  await inkPresenter.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...inFrame([0.5, 0.3]), clickCount: 1, buttons: 0, ...pen })
  await until(inkAudience, "document.querySelectorAll('.slide-ink path').length === 2 && document.querySelector('deck-stage').shadowRoot.querySelectorAll('.ink-live path').length === 0")

  // On a touch screen (an iPad): a deck window does not draw until asked, and
  // a tap on the right or left third moves the slides. While drawing, fingers
  // still operate the deck (a swipe moves the slides, a tap selects a stroke)
  // and draw only when switched on; the presenter view opens with the slide
  // filling the screen and drawing on.
  const tablet = await open('ink.html?view=deck')
  await tablet.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await until(tablet, "document.querySelectorAll('.slide-ink path').length === 2")
  assert.equal(await tablet.evaluate("document.querySelector('deck-stage').inking"), false, 'a touch screen deck window does not start drawing')
  {
    const width = await tablet.evaluate('innerWidth')
    const tap = async x => { await tablet.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: 300, radiusX: 4, radiusY: 4, force: 0.5, id: 1 }] }); await tablet.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
    await tap(width - 40)
    await until(tablet, "document.querySelector('deck-stage').index === 1")
    await tap(40)
    await until(tablet, "document.querySelector('deck-stage').index === 0")
    // The pencil touching the deck turns drawing on, without moving the slides.
    const middle = { x: width / 2, y: 300, clickCount: 1, ...pen }
    await tablet.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...middle, buttons: 1 })
    await tablet.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...middle, buttons: 0 })
    await until(tablet, "document.querySelector('deck-stage').inking === true")
    assert.equal(await tablet.evaluate("document.querySelector('deck-stage').index"), 0, 'the first pencil touch does not change slides')
  }
  await until(tablet, "!!document.querySelector('.ink-toolbar')")
  await choosePen(tablet)
  const tabletStage = "document.querySelector('deck-stage')"
  const finger = (type, x, y) => tablet.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 4, radiusY: 4, force: 0.5, id: 1 }] })
  const fingerStroke = async () => {
    await finger('touchStart', 300, 300)
    for (let i = 1; i < 8; i++) await finger('touchMove', 300 + i * 30, 300 + i * 8)
    await finger('touchEnd')
  }
  await fingerStroke()
  await delay(200)
  assert.equal(await tablet.evaluate("document.querySelectorAll('.slide-ink path').length"), 2, 'a finger does not draw')
  assert.equal(await tablet.evaluate(`${tabletStage}.index`), 0, 'a finger stroke does not change slides')
  const swipe = async (from, to) => {
    await finger('touchStart', from, 300)
    for (let i = 1; i <= 4; i++) await finger('touchMove', from + (to - from) * i / 4, 300)
    await finger('touchEnd'); await delay(100)
  }
  await swipe(500, 300)
  await until(tablet, `${tabletStage}.index === 1`)
  await swipe(300, 500)
  await until(tablet, `${tabletStage}.index === 0`)
  assert.equal(await tablet.evaluate(`${tabletStage}.inking`), true, 'swiping through slides keeps drawing on')
  const width = await tablet.evaluate('innerWidth')
  // On the slide's right third, above the toolbar.
  await finger('touchStart', width - 40, 300); await finger('touchEnd'); await delay(200)
  assert.equal(await tablet.evaluate(`${tabletStage}.index`), 0, 'a tap while drawing does not change slides')
  await tablet.evaluate(`${tabletStage}.inkFinger = true`)
  await fingerStroke()
  await until(tablet, "document.querySelectorAll('.slide-ink path').length === 3")
  assert.equal(await tablet.evaluate(`${tabletStage}.index`), 0, 'a drawing finger does not change slides')
  await tablet.evaluate(`${tabletStage}.inkFinger = false`)

  // Select and move: a pen lasso around the finger's stroke selects it,
  // dragging moves it, undo puts it back.
  const pathBox = "(() => { const b = [...document.querySelectorAll('.slide-ink path')].at(-1).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top)] })()"
  const before = await tablet.evaluate(pathBox)
  const tabletPen = async (type, x, y) => tablet.send('Input.dispatchMouseEvent', { type, x, y, clickCount: 1, buttons: type === 'mouseReleased' ? 0 : 1, ...pen })

  // Holding the pen still at the end straightens a wobbly stroke.
  const lastPathHeight = "Math.round([...document.querySelectorAll('.slide-ink path')].at(-1).getBoundingClientRect().height)"
  await tabletPen('mousePressed', 300, 120)
  for (let i = 1; i <= 12; i++) await tabletPen('mouseMoved', 300 + i * 20, 120 + (i % 2 ? 30 : -30))
  await delay(800)
  // Released 3.6° below horizontal: the line snaps to 0°, a 15° step.
  await tabletPen('mouseReleased', 540, 135)
  await until(tablet, "document.querySelectorAll('.slide-ink path').length === 4")
  assert.ok(await tablet.evaluate(lastPathHeight) < 10, 'the held stroke became a straight, horizontal line')
  // A finger's tap selects the straight line; the pen moves one of its ends.
  const lastPathBox = "(() => { const b = [...document.querySelectorAll('.slide-ink path')].at(-1).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round) })()"
  await finger('touchStart', 420, 120); await finger('touchEnd'); await delay(200)
  await until(tablet, "!!document.querySelector('.ink-btn[title^=\"Delete selection\"]:not(:disabled)') && document.querySelector('deck-stage').shadowRoot.querySelectorAll('.ink-handle').length === 2")
  const [, , right] = await tablet.evaluate(lastPathBox)
  await tabletPen('mousePressed', right - 4, 120)
  for (let i = 1; i <= 6; i++) await tabletPen('mouseMoved', right - 4, 120 + i * 25)
  await tabletPen('mouseReleased', right - 4, 270)
  await until(tablet, `(${lastPathBox})[3] > 250`)
  assert.equal(await tablet.evaluate("document.querySelectorAll('.slide-ink path').length"), 4, 'moving an end point draws nothing new')
  await tablet.evaluate("document.querySelector('.ink-btn[title=Undo]').click()")
  await until(tablet, `(${lastPathBox})[3] < 200`)
  await tablet.evaluate("document.querySelector('.ink-btn[title=Undo]').click()")
  await until(tablet, "document.querySelectorAll('.slide-ink path').length === 3")
  await tablet.evaluate("document.querySelector('.ink-btn[title=\"Select and move\"]').click()")
  await until(tablet, `${tabletStage}.inkTool.tool === 'select'`)
  const lasso = [[270, 260], [560, 260], [560, 380], [270, 380], [270, 262]]
  await tabletPen('mousePressed', ...lasso[0])
  for (const [x, y] of lasso.slice(1)) await tabletPen('mouseMoved', x, y)
  await tabletPen('mouseReleased', ...lasso.at(-1))
  await until(tablet, "!!document.querySelector('.ink-btn[title^=\"Delete selection\"]:not(:disabled)')")
  // Up, away from the toolbar at the bottom of the window.
  await tabletPen('mousePressed', 400, 330)
  for (let i = 1; i <= 5; i++) await tabletPen('mouseMoved', 400, 330 - i * 20)
  await tabletPen('mouseReleased', 400, 230)
  await until(tablet, `(${pathBox})[1] <= ${before[1] - 90}`)
  await tablet.evaluate("document.querySelector('.ink-btn[title=Undo]').click()")
  await until(tablet, `(${pathBox})[1] === ${before[1]}`)
  // Beside the selection a button deletes it (here a straight line's: off its middle).
  const selectionDelete = `${tabletStage}.shadowRoot.querySelector('.ink-selection-delete')`
  await until(tablet, `!!${selectionDelete}.hasAttribute('data-shown')`)
  const [deleteX, deleteY] = await tablet.evaluate(`(() => { const b = ${selectionDelete}.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] })()`)
  const selectionBox = await tablet.evaluate(`(() => { const b = ${tabletStage}.shadowRoot.querySelector('.ink-selection').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom] })()`)
  assert.ok(deleteX > selectionBox[0] - 50 && deleteX < selectionBox[2] + 50 && deleteY > selectionBox[1] - 50 && deleteY < selectionBox[3] + 50, 'the delete button sits at the selection')
  const before3 = await tablet.evaluate("document.querySelectorAll('.slide-ink path').length")
  await tablet.evaluate(`${selectionDelete}.click()`)
  await until(tablet, `document.querySelectorAll('.slide-ink path').length < ${before3} && !${selectionDelete}.hasAttribute('data-shown')`)
  await tablet.evaluate("document.querySelector('.ink-btn[title=Undo]').click()")
  await until(tablet, `document.querySelectorAll('.slide-ink path').length === ${before3}`)

  // The laser: a trail on its own layer that stays while the pen is down and
  // fades as a whole once it is lifted, never saved. Frames only run in the visible tab.
  await tablet.send('Page.bringToFront')
  await tablet.evaluate("document.querySelector('.ink-btn[title=\"Laser pointer\"]').click()")
  await until(tablet, `${tabletStage}.inkTool.tool === 'laser'`)
  const laserPixels = `(() => { const c = ${tabletStage}.shadowRoot.querySelector('.ink-laser'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n })()`
  await tabletPen('mousePressed', 300, 200)
  for (let i = 1; i <= 8; i++) await tabletPen('mouseMoved', 300 + i * 30, 200)
  await until(tablet, `${laserPixels} > 0`)
  await delay(1600)
  assert.ok(await tablet.evaluate(`${laserPixels} > 0`), 'the laser trail stays while the pen is down')
  const laserShape = `(() => { const c = ${tabletStage}.shadowRoot.querySelector('.ink-laser'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let left = c.width, right = 0, peak = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] < 8) continue; const x = ((i - 3) / 4) % c.width; left = Math.min(left, x); right = Math.max(right, x); peak = Math.max(peak, d[i]) } return { extent: right - left, peak } })()`
  const held = await tablet.evaluate(laserShape)
  await tabletPen('mouseReleased', 540, 200)
  await delay(900)
  const fading = await tablet.evaluate(laserShape)
  assert.ok(fading.extent > held.extent * 0.85, `the lifted laser trail keeps its length (${fading.extent} of ${held.extent})`)
  assert.ok(fading.peak < 220, `the lifted laser trail fades (peak alpha ${fading.peak})`)
  await until(tablet, `${laserPixels} === 0`)
  assert.equal(await tablet.evaluate("document.querySelectorAll('.slide-ink path').length"), 3, 'the laser is not saved')
  // Two trails one after the other, the second begun while the first still
  // waits: they fade together, and no line ever joins them.
  const laserJump = `Math.max(0, ...[...${tabletStage}._lasers.values()].flatMap(e => e.points.map((p, i, a) => i && !p[3] ? Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0)))`
  for (const x of [200, 600]) {
    await tabletPen('mousePressed', x, 300)
    for (let i = 1; i <= 8; i++) await tabletPen('mouseMoved', x + i * 15, 300 + (i % 2) * 10)
    await tabletPen('mouseReleased', x + 120, 300)
    await delay(150)
  }
  assert.equal(await tablet.evaluate(`new Set([...${tabletStage}._lasers.values()].flatMap(e => e.points.map(p => p[2]))).size`), 1, 'two laser trails drawn in quick succession fade together')
  for (let i = 0; i < 5; i++) { assert.ok(await tablet.evaluate(`${laserJump} < 60`), 'no line from one laser trail to the next'); await delay(150) }
  await until(tablet, `${laserPixels} === 0`)

  // Zoom: two fingers enlarge the slide itself, not the toolbar; one finger
  // moves the zoomed slide; the audience window shows the same part; the
  // reset button shows the whole slide again.
  const toolbarWidth = "Math.round(document.querySelector('.ink-toolbar').getBoundingClientRect().width)"
  const barBefore = await tablet.evaluate(toolbarWidth)
  const touches = (type, points) => tablet.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 0.5 })) })
  await touches('touchStart', [[300, 220], [400, 220]])
  for (let i = 1; i <= 6; i++) await touches('touchMove', [[300 - i * 15, 220], [400 + i * 15, 220]])
  await touches('touchEnd', [])
  await until(tablet, `${tabletStage}.zoom.scale > 1.8`)
  assert.equal(await tablet.evaluate(toolbarWidth), barBefore, 'the toolbar keeps its size')
  assert.equal(await tablet.evaluate(`${tabletStage}.index`), 0, 'a pinch does not change slides')
  await until(inkAudience, `document.querySelector('deck-stage').zoom.scale > 1.8`)
  const zoomX = await tablet.evaluate(`${tabletStage}.zoom.x`)
  await finger('touchStart', 400, 220)
  for (let i = 1; i <= 5; i++) await finger('touchMove', 400 - i * 20, 220)
  await finger('touchEnd')
  await until(tablet, `${tabletStage}.zoom.x > ${zoomX + 10}`)
  assert.equal(await tablet.evaluate(`${tabletStage}.index`), 0, 'moving a zoomed slide does not change slides')
  await tablet.evaluate(`${tabletStage}.shadowRoot.querySelector('.zoom-reset').click()`)
  await until(tablet, `${tabletStage}.zoom.scale === 1`)
  await until(inkAudience, `document.querySelector('deck-stage').zoom.scale === 1`)

  // The toolbar folds into one button in the corner; the pen keeps drawing.
  await tablet.evaluate("document.querySelector('.ink-btn[title=\"Fold the toolbar\"]').click()")
  await until(tablet, "document.querySelectorAll('.ink-toolbar button').length === 1 && document.querySelector('.ink-toolbar.is-collapsed')")
  await tablet.evaluate("document.querySelector('.ink-expand').click()")
  await until(tablet, "!!document.querySelector('.ink-btn[title=\"Fold the toolbar\"]')")
  const tabletPresenter = await open('about:blank')
  await tabletPresenter.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await tabletPresenter.send('Page.navigate', { url: new URL('ink.html?view=presenter', await tablet.evaluate('location.href')).href })
  await until(tabletPresenter, "!!document.querySelector('.presenter--slide .presenter-pill') && getComputedStyle(document.querySelector('.presenter-aside')).display === 'none'")
  // In the presenter view on a touch screen drawing is on from the start: the laser, the toolbar open.
  const tabletFrame = "document.querySelector('iframe')?.contentWindow?.document"
  await until(tabletPresenter, `${tabletFrame}?.querySelector('deck-stage')?.inking === true && !!${tabletFrame}.querySelector('.ink-toolbar.is-compact:not(.is-collapsed)')`)
  assert.equal(await tabletPresenter.evaluate(`${tabletFrame}.querySelector('deck-stage').inkTool.tool`), 'laser')
  await until(tabletPresenter, "document.querySelector('.presenter-draw').getAttribute('aria-pressed') === 'true'")
  // Neither bar covers the slide: it starts below the presenter's bar, and
  // the open drawing toolbar has a strip of its own below it.
  const tabletCanvas = `(() => { const frame = document.querySelector('iframe').getBoundingClientRect(); const c = ${tabletFrame}.querySelector('deck-stage').shadowRoot.querySelector('.canvas').getBoundingClientRect(); return [frame.top + c.top, frame.top + c.bottom] })()`
  const pillBottom = await tabletPresenter.evaluate("document.querySelector('.presenter-pill').getBoundingClientRect().bottom")
  assert.ok((await tabletPresenter.evaluate(tabletCanvas))[0] >= pillBottom, 'the slide starts below the bar')
  await until(tabletPresenter, `(${tabletCanvas})[1] <= document.querySelector('iframe').getBoundingClientRect().top + ${tabletFrame}.querySelector('.ink-toolbar').getBoundingClientRect().top`)
  await tabletPresenter.evaluate(`${tabletFrame}.querySelector('.ink-btn[title="Fold the toolbar"]').click()`)
  await until(tabletPresenter, `!${tabletFrame}.querySelector('deck-stage').style.bottom`)
  await tabletPresenter.evaluate(`${tabletFrame}.querySelector('.ink-expand').click()`)
  await tabletPresenter.evaluate("document.querySelector('.presenter-notes').click()")
  await until(tabletPresenter, "getComputedStyle(document.querySelector('.presenter-aside')).display === 'flex'")

  // Timing: with times in the deck the presenter view counts down each
  // slide; a rehearsal ends in a summary whose times move in 15 s steps.
  // A built deck cannot save them into the file.
  const timedDeck = resolve(temp, 'timed.md')
  writeFileSync(timedDeck, '---\ntheme: neue\ntime: 3m\n---\n\n---\n:::meta\ntime: 1m\n:::\n# One\n\n---\n# Two\n')
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', timedDeck, '--single-file', '-o', resolve(temp, 'timed.html')], { cwd: root, stdio: 'pipe' })
  const timed = await open('timed.html?view=presenter&rehearse=1')
  const timedStage = "document.querySelector('iframe')?.contentWindow?.document.querySelector('deck-stage')"
  await until(timed, `${timedStage}?.length === 2`)
  await delay(200)
  await until(timed, "!!document.querySelector('.presenter-aside .presenter-rehearsing') && /left/.test(document.querySelector('.presenter-schedule .presenter-slide-time').textContent)")
  assert.equal(await timed.evaluate("new URL(location.href).searchParams.has('rehearse')"), false, 'a reload does not start another rehearsal')
  assert.equal(await timed.evaluate("!!document.querySelector('.presenter-home')"), false, 'a built deck has no launch page to go back to')
  assert.match(await timed.evaluate("document.querySelector('.presenter-schedule').textContent"), /of 1:00/)
  // A slide counts as rehearsed after a second on it.
  await delay(1100)
  await timed.evaluate(`${timedStage}.goTo(1)`)
  await until(timed, "/of 2:00/.test(document.querySelector('.presenter-schedule').textContent)")
  await delay(1100)
  await timed.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))")
  await until(timed, "!!document.querySelector('.rehearsal-summary')")
  const newTimes = "[...document.querySelectorAll('.rehearsal-time')].map(e => e.textContent).join(',')"
  assert.equal(await timed.evaluate(newTimes), '15s,15s', 'times start at the rehearsal, rounded up to 15 s')
  await timed.evaluate("document.querySelectorAll('.rehearsal-row')[1].querySelector('[aria-label=\"15 seconds more\"]').click()")
  await until(timed, `${newTimes} === '15s,30s'`)
  await timed.evaluate("document.querySelectorAll('.rehearsal-row')[0].querySelector('[aria-label=\"Keep the planned time\"]').click()")
  await until(timed, `${newTimes} === '1m,30s'`)
  await until(timed, "document.querySelector('.rehearsal-save').disabled && /copy the times/.test(document.querySelector('.rehearsal-summary [role=status]').textContent)")

  // A deck component's shared state (mdeck/component): one value on every
  // slide and in every window; a window opened later gets it; previews only read.
  const sharedDir = resolve(temp, 'shared')
  mkdirSync(resolve(sharedDir, 'components'), { recursive: true })
  writeFileSync(resolve(sharedDir, 'components', 'Counter.jsx'), "import { h } from 'preact'\nimport { useShared, useView } from 'mdeck/component'\nexport default function Counter() {\n  const [n, setN] = useShared('count', 0)\n  return <button class=\"shared-counter\" data-view={useView()} onClick={() => setN(c => c + 1)}>{n}</button>\n}\n")
  writeFileSync(resolve(sharedDir, 'slides.md'), '---\ntheme: neue\n---\n\n---\n# One\n\n<counter />\n\n---\n# Two\n\n<counter />\n')
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', resolve(sharedDir, 'slides.md'), '--single-file', '-o', resolve(temp, 'shared.html')], { cwd: root, stdio: 'pipe' })
  const sharedPresenter = await open('shared.html?view=presenter')
  const sharedFrame = "document.querySelector('iframe')?.contentWindow?.document"
  await until(sharedPresenter, `${sharedFrame}?.querySelectorAll('.shared-counter').length === 2`)
  const sharedSession = await sharedPresenter.evaluate("new URL(location.href).searchParams.get('session')")
  const sharedAudience = await open('shared.html?view=audience&session=' + sharedSession)
  await until(sharedAudience, "document.querySelectorAll('.shared-counter').length === 2")
  assert.equal(await sharedPresenter.evaluate(`${sharedFrame}.querySelector('.shared-counter').dataset.view`), 'presenter')
  assert.equal(await sharedAudience.evaluate("document.querySelector('.shared-counter').dataset.view"), 'audience')
  await delay(300)
  await sharedPresenter.evaluate(`${sharedFrame}.querySelector('.shared-counter').click(); ${sharedFrame}.querySelector('.shared-counter').click()`)
  await until(sharedAudience, "[...document.querySelectorAll('.shared-counter')].every(b => b.textContent === '2')")
  assert.equal(await sharedPresenter.evaluate(`[...${sharedFrame}.querySelectorAll('.shared-counter')].map(b => b.textContent).join()`), '2,2', 'the same value on every slide')
  const lateDeck = await open('shared.html?view=deck&session=' + sharedSession)
  await until(lateDeck, "[...document.querySelectorAll('.shared-counter')].every(b => b.textContent === '2')")
  const preview = "document.querySelectorAll('iframe')[1]?.contentWindow?.document"
  await until(sharedPresenter, `${preview}?.querySelector('.shared-counter')?.dataset.view === 'preview' && ${preview}.querySelector('.shared-counter').textContent === '2'`)
  await sharedPresenter.evaluate(`${preview}.querySelector('.shared-counter').click()`)
  await delay(300)
  assert.equal(await sharedAudience.evaluate("document.querySelector('.shared-counter').textContent"), '2', 'a preview does not change it')
  await Promise.all([sharedPresenter.close(), sharedAudience.close(), lateDeck.close()])

  // The phone clicker (?layout=remote): nothing to draw with, and the slide's
  // own controls as big buttons: a poll's right answer, a video, hotspots.
  // What it presses reaches the audience window.
  const clickDir = resolve(temp, 'clicker')
  mkdirSync(clickDir, { recursive: true })
  copyFileSync(resolve(root, 'tests/fixtures/video/clip.webm'), resolve(clickDir, 'clip.webm'))
  writeFileSync(resolve(clickDir, 'slides.md'), '---\ntheme: neue\nhotspots: auto\n---\n\n---\n# Vote\n\n<poll room="q" options="Yes|No" answer="Yes" />\n\n---\n# Parts\n\n:::columns\n\n```js\nconst a = 1\n```\n\n+++\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n:::\n\n---\n# Clip\n\n<videoplayer src="./clip.webm" />\n')
  // As mdeck run serves it: a poll's controls need the live server.
  const clickConfig = baseConfig(resolve(clickDir, 'slides.md'))
  clickDev = await createServer({ ...clickConfig, publicDir: clickDir, plugins: [...clickConfig.plugins, livePlugin()], server: { ...clickConfig.server, port: 0, host: '127.0.0.1' }, logLevel: 'silent' })
  await clickDev.listen()
  const clickBase = clickDev.resolvedUrls.local[0]
  const clicker = await open(new URL('?view=presenter&layout=remote&session=clicker-check', clickBase).href)
  const clickFrame = "document.querySelector('iframe')?.contentWindow?.document"
  await until(clicker, `!!document.querySelector('.presenter--remote') && ${clickFrame}?.querySelector('deck-stage')?.length === 3`)
  const clickAudience = await open(new URL('?view=audience&session=clicker-check', clickBase).href)
  await until(clickAudience, "document.querySelector('deck-stage')?.length === 3")
  await delay(400)
  assert.equal(await clicker.evaluate(`!!${clickFrame}.querySelector('.ink-toolbar-host') || ${clickFrame}.querySelector('deck-stage').hasAttribute('data-hotspot-badges')`), false, 'nothing to draw with on the clicker')
  // The join code over the slide, from the clicker, on the projector too.
  await until(clicker, "!!document.querySelector('.presenter-join')")
  await clicker.evaluate("document.querySelector('.presenter-join').click()")
  // Without --network the overlay says phones cannot reach this computer instead of a code.
  await until(clickAudience, "!!document.querySelector('.join-overlay .poll-join-slide')")
  await clicker.evaluate("document.querySelector('.presenter-join').click()")
  await until(clickAudience, "!document.querySelector('.join-overlay')")
  const clickButton = label => `[...document.querySelectorAll('.presenter-slide-control')].find(b => b.getAttribute('aria-label')?.includes(${JSON.stringify(label)}))`
  await until(clicker, `!!${clickButton('Show the right answer')}`)
  await clicker.evaluate(`${clickButton('Show the right answer')}.click()`)
  await until(clickAudience, "!!document.querySelector('[data-deck-active] .poll-row.is-correct')")
  await until(clicker, `${clickButton('Hide the right answer')}?.getAttribute('aria-pressed') === 'true'`)
  // Hotspots are found in an animation frame: the phone's page is in front.
  await clicker.send('Page.bringToFront')
  await clicker.evaluate("document.querySelector('.presenter-remote-next').click()")
  await until(clicker, "document.querySelectorAll('.presenter-slide-hotspot').length >= 2")
  await clicker.evaluate("document.querySelector('.presenter-slide-hotspot').click()")
  await until(clickAudience, "document.querySelector('deck-stage').zoom?.scale > 1")
  await until(clicker, "document.querySelector('.presenter-slide-hotspot')?.getAttribute('aria-pressed') === 'true' && !!document.querySelector('.presenter-slide-whole')")
  await clicker.evaluate("document.querySelector('.presenter-slide-whole').click()")
  await until(clickAudience, "document.querySelector('deck-stage').zoom?.scale === 1")
  await clicker.evaluate("document.querySelector('.presenter-remote-next').click()")
  await until(clicker, `!!${clickButton('Play the video')}`)
  await clicker.evaluate(`${clickButton('Play the video')}.click()`)
  await until(clickAudience, "document.querySelector('[data-deck-active] video')?.paused === false")
  await until(clicker, `!!${clickButton('Pause the video')}`)
  await clicker.evaluate(`${clickButton('Pause the video')}.click()`)
  await until(clickAudience, "document.querySelector('[data-deck-active] video')?.paused === true")
  await Promise.all([clicker.close(), clickAudience.close()])
  await clickDev.close()

  const presenter = await open('deck.html?view=presenter')
  const stage = "document.querySelector('iframe')?.contentWindow?.document.querySelector('deck-stage')"
  await until(presenter, `${stage}?.length === 2`)
  // Let Preact install the presenter's event listeners.
  await delay(200)
  const session = await presenter.evaluate("new URL(location.href).searchParams.get('session')")
  assert.ok(session)
  const audience = await open('deck.html?view=audience&session=' + session)
  const other = await open('deck.html?view=audience&session=another-session')
  const audienceStage = "document.querySelector('deck-stage')"
  await until(audience, `${audienceStage}?.length === 2`)
  await until(other, `${audienceStage}?.length === 2`)
  assert.equal(await audience.evaluate("document.querySelector('.slide--comparison [data-region=left]')?.textContent.includes('Directory bundle')"), true)
  await presenter.evaluate(`${stage}.goTo(1); ${stage}.next()`)
  await until(audience, `${audienceStage}.state.index === 1 && ${audienceStage}.state.step === 0`)
  assert.equal(await audience.evaluate("document.querySelectorAll('[data-step-visible]').length"), 1)
  assert.equal(await other.evaluate(`${audienceStage}.state.index`), 0)
  await presenter.evaluate(`${stage}.prev()`)
  await until(audience, `${audienceStage}.state.step === -1`)
  await presenter.evaluate(`${stage}.reset()`)
  await until(audience, `${audienceStage}.state.index === 0`)
  await audience.evaluate(`${audienceStage}.goTo(1); ${audienceStage}.next()`)
  await until(presenter, `${stage}.state.index === 1 && ${stage}.state.step === 0`)
  await audience.evaluate(`${audienceStage}.prev()`)
  await until(presenter, `${stage}.state.step === -1`)
  // Both directions, quickly and many times: a message that arrives late
  // must never take a window back (src/runtime/syncOrder.js). One round
  // alone missed such a race most of the time.
  const position = async page => JSON.stringify(await page.evaluate(`${page === presenter ? stage : audienceStage}.state`))
  for (let round = 0; round < 15; round++) {
    for (const [from, act, to, expected] of [
      [presenter, `${stage}.goTo(1); ${stage}.next()`, audience, `${audienceStage}.state.index === 1 && ${audienceStage}.state.step === 0`],
      [presenter, `${stage}.reset()`, audience, `${audienceStage}.state.index === 0`],
      [audience, `${audienceStage}.goTo(1); ${audienceStage}.next()`, presenter, `${stage}.state.index === 1 && ${stage}.state.step === 0`],
      [audience, `${audienceStage}.prev()`, presenter, `${stage}.state.step === -1`],
      [audience, `${audienceStage}.reset()`, presenter, `${stage}.state.index === 0`],
    ]) {
      await from.evaluate(act)
      if (!await to.waitFor(expected, { attempts: 150, interval: 50 })) throw new Error(`Round ${round + 1}: after ${act} on one side the other did not follow; presenter ${await position(presenter)}, audience ${await position(audience)}`)
    }
  }
  // The slide number is a field: a number and Enter jump there, the audience
  // follows; numbers out of range go to the first or last slide; Escape keeps
  // the slide.
  const jump = (text, key = 'Enter') => presenter.evaluate(`(() => {
    const input = document.querySelector('.presenter-jump input')
    input.focus()
    input.value = ${JSON.stringify(text)}
    input.dispatchEvent(new Event('input', { bubbles: true }))
    if (${JSON.stringify(key)} === 'Enter') input.form.requestSubmit()
    else input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })()`)
  await until(presenter, `${stage}.state.index === 0`)
  await jump('2')
  await until(audience, `${audienceStage}.state.index === 1`)
  await until(presenter, "document.querySelector('.presenter-jump input').value === '02' && document.activeElement?.name !== 'slide'")
  await jump('0')
  await until(audience, `${audienceStage}.state.index === 0`)
  await jump('99')
  await until(audience, `${audienceStage}.state.index === 1`)
  await jump('1', 'Escape')
  await delay(300)
  assert.equal(await audience.evaluate(`${audienceStage}.state.index`), 1, 'Escape keeps the slide')
  assert.equal(await presenter.evaluate("document.querySelector('.presenter-jump input').value"), '02', 'Escape shows the current number again')
  await presenter.evaluate(`${stage}.reset()`)
  await until(audience, `${audienceStage}.state.index === 0`)

  // B: the audience window goes black and the presenter's slide is only
  // veiled; the next press shows the slide again without moving on.
  const press = key => presenter.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true }))`)
  await press('b')
  await until(audience, `${audienceStage}.blank === true`)
  await until(presenter, "!!document.querySelector('.presenter-blank-note')")
  assert.equal(await other.evaluate(`${audienceStage}.blank`), false, 'another presenter session stays as it is')
  await press('ArrowRight')
  await until(audience, `${audienceStage}.blank === false`)
  assert.equal(await audience.evaluate(`${audienceStage}.state.index`), 0, 'showing the slide again does not move on')
  // Z: the audience window keeps its slide while the presenter goes on, and
  // follows again when it is pressed once more.
  await press('z')
  await until(audience, `${audienceStage}.freeze?.index === 0`)
  await until(presenter, "!!document.querySelector('.presenter-freeze-note')")
  await presenter.evaluate(`${stage}.goTo(1)`)
  await until(presenter, "document.querySelector('.presenter-freeze-note')?.textContent.includes('slide 1')")
  await delay(300)
  assert.equal(await audience.evaluate(`${audienceStage}.state.index`), 0, 'the frozen audience window keeps its slide')
  // An audience window opened now opens at the frozen slide, never the one
  // the presenter is on (it may be the solution).
  const opened = await presenter.evaluate("(() => { const open = window.open; let url = null; window.open = u => { url = u; return null }; document.querySelector('.presenter-audience').click(); window.open = open; return url })()")
  assert.equal(new URL(opened).hash, '#1', 'the audience window opens at the frozen slide')
  await press('z')
  await until(audience, `${audienceStage}.freeze === null && ${audienceStage}.state.index === 1`)
  assert.equal(await presenter.evaluate("!!document.querySelector('.presenter-freeze-note')"), false)
  await presenter.evaluate(`${stage}.reset()`)
  await until(audience, `${audienceStage}.state.index === 0`)
  // O: every slide in a grid in the presenter's frame only; Enter goes to
  // the slide under the cursor, and the audience follows there.
  await press('o')
  await until(presenter, `${stage}.overview === true && ${stage}.shadowRoot.querySelectorAll('.ov-cell').length === 2`)
  assert.equal(await audience.evaluate(`${audienceStage}.overview`), false, 'the audience never sees the overview')
  await press('ArrowRight')
  await press('Enter')
  await until(audience, `${audienceStage}.state.index === 1`)
  assert.equal(await presenter.evaluate(`${stage}.overview`), false)
  await presenter.evaluate(`${stage}.reset()`)
  await until(audience, `${audienceStage}.state.index === 0`)

  // Back to where the checks below start: the second slide, nothing revealed.
  await presenter.evaluate(`${stage}.goTo(1)`)
  await until(audience, `${audienceStage}.state.index === 1 && ${audienceStage}.state.step === -1`)
  await presenter.evaluate(`${stage}.next()`)
  await until(audience, `${audienceStage}.state.step === 0`)
  assert.equal(await other.evaluate(`${audienceStage}.state.index`), 0, 'audience navigation stays in its presenter session')

  // Saving in dev: the first stroke gives the slide an id from its heading and
  // writes <deck>.drawings.json, without reloading the open windows.
  const saveDeck = resolve(temp, 'save.md')
  writeFileSync(saveDeck, '---\ntheme: neue\n---\n\n---\n# The important part\n\n---\n# Second\n')
  const saveConfig = baseConfig(saveDeck)
  inkDev = await createServer({ ...saveConfig, plugins: [...saveConfig.plugins, livePlugin(), inkPlugin(saveDeck)], server: { ...saveConfig.server, port: 0, host: '127.0.0.1' }, logLevel: 'silent' })
  await inkDev.listen()
  const drawing = await open(new URL('?view=deck', inkDev.resolvedUrls.local[0]).href)
  await until(drawing, "document.querySelector('deck-stage')?.length === 2")
  await delay(500)
  await drawing.evaluate('window.__sameDocument = true; document.querySelector("deck-stage").inking = true')
  await choosePen(drawing)
  const box = await drawing.evaluate("(() => { const r = document.querySelector('deck-stage').getBoundingClientRect(); return [r.left, r.top, r.width, r.height] })()")
  const on = ([fx, fy]) => ({ x: box[0] + box[2] * fx, y: box[1] + box[3] * fy })
  await drawing.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...on([0.2, 0.5]), clickCount: 1, buttons: 1, ...pen })
  for (let i = 1; i <= 10; i++) await drawing.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...on([0.2 + 0.05 * i, 0.5]), buttons: 1, ...pen })
  await drawing.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...on([0.7, 0.5]), clickCount: 1, buttons: 0, ...pen })
  await until(drawing, "document.querySelector('[data-deck-active]')?.dataset.slideId === 'the-important-part'")
  await delay(800)
  assert.match(readFileSync(saveDeck, 'utf8'), /id: the-important-part/)
  assert.ok(existsSync(resolve(temp, 'save.drawings.json')), 'the ink file is written')
  assert.equal(await drawing.evaluate('window.__sameDocument === true'), true, 'saving does not reload the page')
  await drawing.evaluate('location.reload()')
  await until(drawing, "document.querySelectorAll('[data-deck-active] .slide-ink path').length === 1")

  // Following on another device (?view=follow): it goes with the presenter,
  // never past what the presenter has shown, pages back on its own and comes
  // back with "Back to live".
  const followStage = "document.querySelector('deck-stage')"
  const follower = await open(new URL('?view=follow', inkDev.resolvedUrls.local[0]).href)
  await until(follower, `${followStage}?.length === 2`)
  await drawing.evaluate(`${followStage}.goTo(0)`)
  await until(follower, `${followStage}.state.index === 0 && document.querySelector('.follow-bar')?.textContent === 'Live'`)
  await follower.evaluate(`${followStage}.next('keyboard')`)
  await delay(300)
  assert.equal(await follower.evaluate(`${followStage}.state.index`), 0, 'a follower cannot go past the presenter')
  await drawing.evaluate(`${followStage}.goTo(1)`)
  await until(follower, `${followStage}.state.index === 1`)
  await follower.evaluate(`${followStage}.prev('keyboard')`)
  await until(follower, `${followStage}.state.index === 0 && !!document.querySelector('button.follow-bar')`)
  await follower.evaluate("document.querySelector('button.follow-bar').click()")
  await until(follower, `${followStage}.state.index === 1 && document.querySelector('.follow-bar').textContent === 'Live'`)

  // Two devices through the stage room: a presenter view in another browser
  // (the iPad) moves and draws; this browser's audience window follows.
  tablet2 = await launchChrome({ dir: temp, timeout: 45000 })
  const inkBase = inkDev.resolvedUrls.local[0]
  const projector2 = await open(new URL('?view=audience&session=room-check', inkBase).href)
  await until(projector2, "document.querySelector('deck-stage')?.length === 2")
  const ipad = await tablet2.open(new URL('?view=presenter', inkBase).href)
  const ipadFrame = "document.querySelector('iframe')?.contentWindow?.document"
  await until(ipad, `${ipadFrame}?.querySelector('deck-stage')?.length === 2`)
  await delay(500)
  await ipad.evaluate(`${ipadFrame}.querySelector('deck-stage').next()`)
  await until(projector2, "document.querySelector('deck-stage').index === 1")
  // The join code (J) shown on the iPad shows on the projector too, and goes again.
  await ipad.evaluate(`${ipadFrame}.querySelector('deck-stage').setJoin(true, 'keyboard')`)
  await until(projector2, "document.querySelector('deck-stage').join === true")
  await ipad.evaluate(`${ipadFrame}.querySelector('deck-stage').setJoin(false, 'keyboard')`)
  await until(projector2, "document.querySelector('deck-stage').join === false")
  // Frozen on the iPad (Z), the projector keeps its slide through the stage room.
  await ipad.evaluate("document.querySelector('.presenter-freeze').click()")
  await until(projector2, "document.querySelector('deck-stage').freeze?.index === 1")
  await ipad.evaluate(`${ipadFrame}.querySelector('deck-stage').prev()`)
  await until(ipad, `${ipadFrame}.querySelector('deck-stage').index === 0`)
  await delay(500)
  assert.equal(await projector2.evaluate("document.querySelector('deck-stage').index"), 1, 'the frozen projector keeps its slide')
  await ipad.evaluate("document.querySelector('.presenter-freeze').click()")
  await until(projector2, "document.querySelector('deck-stage').freeze === null && document.querySelector('deck-stage').index === 0")
  await ipad.evaluate(`${ipadFrame}.querySelector('deck-stage').next()`)
  await until(projector2, "document.querySelector('deck-stage').index === 1")
  await ipad.evaluate("document.querySelector('.presenter-draw').click()")
  await until(ipad, "document.querySelector('.presenter-draw').getAttribute('aria-pressed') === 'true'")
  await choosePen(ipad, ipadFrame)
  const ipadBox = await ipad.evaluate(`(() => { const f = document.querySelector('iframe').getBoundingClientRect(), r = ${ipadFrame}.querySelector('deck-stage').getBoundingClientRect(); return [f.left + r.left, f.top + r.top, r.width, r.height] })()`)
  const onIpad = ([fx, fy]) => ({ x: ipadBox[0] + ipadBox[2] * fx, y: ipadBox[1] + ipadBox[3] * fy })
  await ipad.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...onIpad([0.2, 0.6]), clickCount: 1, buttons: 1, ...pen })
  for (let i = 1; i <= 8; i++) { await ipad.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...onIpad([0.2 + 0.05 * i, 0.6]), buttons: 1, ...pen }); await delay(30) }
  await until(projector2, "document.querySelector('deck-stage').shadowRoot.querySelectorAll('.ink-live path').length === 1")
  await ipad.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...onIpad([0.6, 0.6]), clickCount: 1, buttons: 0, ...pen })
  await until(projector2, "document.querySelectorAll('[data-deck-active] .slide-ink path').length === 1 && document.querySelector('deck-stage').shadowRoot.querySelectorAll('.ink-live path').length === 0")
  // More strokes, the laser and the zoom follow too, not only the first stroke.
  const ipadStroke = async y => {
    await ipad.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...onIpad([0.2, y]), clickCount: 1, buttons: 1, ...pen })
    for (let i = 1; i <= 8; i++) { await ipad.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...onIpad([0.2 + 0.05 * i, y]), buttons: 1, ...pen }); await delay(30) }
    await ipad.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...onIpad([0.6, y]), clickCount: 1, buttons: 0, ...pen })
  }
  await delay(300)
  await ipadStroke(0.45)
  await until(projector2, "document.querySelectorAll('[data-deck-active] .slide-ink path').length === 2")
  await delay(300)
  await ipadStroke(0.5)
  await until(projector2, "document.querySelectorAll('[data-deck-active] .slide-ink path').length === 3")
  await ipad.evaluate(`${ipadFrame}.querySelector('.ink-btn[title="Laser pointer"]').click()`)
  await until(ipad, `${ipadFrame}.querySelector('deck-stage').inkTool.tool === 'laser'`)
  await ipad.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...onIpad([0.3, 0.4]), clickCount: 1, buttons: 1, ...pen })
  for (let i = 1; i <= 8; i++) { await ipad.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...onIpad([0.3 + 0.03 * i, 0.4]), buttons: 1, ...pen }); await delay(30) }
  await until(projector2, "document.querySelector('deck-stage')._lasers.size > 0")
  await delay(1600)
  assert.ok(await projector2.evaluate("[...document.querySelector('deck-stage')._lasers.values()].some(entry => entry.points.length > 1)"), 'the projector keeps the trail while the iPad pen is down')
  await ipad.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...onIpad([0.54, 0.4]), clickCount: 1, buttons: 0, ...pen })
  await until(projector2, "document.querySelector('deck-stage')._lasers.size === 0")
  await ipad.evaluate(`${ipadFrame}.querySelector('deck-stage').setZoom({ scale: 2, x: 600, y: 400 })`)
  await until(projector2, "document.querySelector('deck-stage').zoom.scale === 2")

  // A video file played, paused or moved on the iPad does the same on the
  // projector, which plays it (silently, with a sound button, if nobody has
  // clicked it yet); the iPad's own copy goes silent while the projector
  // shows the deck.
  const videoDeck = resolve(temp, 'video.md')
  copyFileSync(resolve(root, 'tests/fixtures/video/clip.webm'), resolve(temp, 'clip.webm'))
  writeFileSync(videoDeck, '---\ntheme: neue\n---\n\n---\n# A clip\n\n<videoplayer src="./clip.webm" />\n')
  const videoConfig = baseConfig(videoDeck)
  // The deck's own files, as mdeck run serves them.
  videoDev = await createServer({ ...videoConfig, publicDir: temp, plugins: [...videoConfig.plugins, livePlugin(), inkPlugin(videoDeck)], server: { ...videoConfig.server, port: 0, host: '127.0.0.1' }, logLevel: 'silent' })
  await videoDev.listen()
  const videoBase = videoDev.resolvedUrls.local[0]
  const videoScreen = await open(new URL('?view=audience&session=video-check', videoBase).href)
  await until(videoScreen, "document.querySelector('[data-deck-active] video')?.readyState >= 1")
  const videoIpad = await tablet2.open(new URL('?view=presenter', videoBase).href)
  const videoOnIpad = `${ipadFrame}?.querySelector('[data-deck-active] video')`
  await until(videoIpad, `${videoOnIpad}?.readyState >= 1`)
  await until(videoIpad, `${ipadFrame}.querySelector('deck-stage').hasAttribute('data-others-watching')`)
  const projectorVideo = "document.querySelector('[data-deck-active] video')"
  await videoIpad.evaluate(`(() => { const video = ${videoOnIpad}; video.muted = true; video.currentTime = 4; return video.play().then(() => true) })()`)
  await until(videoScreen, `!${projectorVideo}.paused && Math.abs(${projectorVideo}.currentTime - 4) < 1.5`)
  assert.equal(await videoScreen.evaluate(`${projectorVideo}.muted === !!document.querySelector('.video-player-sound')`), true, 'a projector that may not start sound plays silently and offers it')
  await videoIpad.evaluate(`${videoOnIpad}.pause()`)
  await until(videoScreen, `${projectorVideo}.paused`)
  await videoIpad.evaluate(`(${videoOnIpad}).currentTime = 9`)
  await until(videoScreen, `${projectorVideo}.paused && Math.abs(${projectorVideo}.currentTime - 9) < 0.5`)
  // Without a server (a built folder), the presenter view learns from the
  // audience window in the same browser that it is there: its own copy is
  // silent, and the audience window plays.
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', videoDeck, '-o', resolve(temp, 'video-built/index.html')], { cwd: root, stdio: 'pipe' })
  const builtAudience = await open('video-built/index.html?view=audience')
  await until(builtAudience, `${projectorVideo}?.readyState >= 1`)
  const builtPresenter = await open('video-built/index.html?view=presenter')
  const builtFrame = "document.querySelector('iframe')?.contentWindow?.document"
  await until(builtPresenter, `${builtFrame}?.querySelector('[data-deck-active] video')?.readyState >= 1`)
  await until(builtPresenter, `${builtFrame}.querySelector('deck-stage').hasAttribute('data-others-watching')`)
  // A click in each window, as before a talk: a page may start sound only after one.
  await builtAudience.send('Runtime.evaluate', { expression: 'document.body.click()', userGesture: true })
  await builtPresenter.send('Runtime.evaluate', { expression: `${builtFrame}.querySelector('[data-deck-active] video').play()`, userGesture: true, awaitPromise: true })
  await until(builtAudience, `!${projectorVideo}.paused`)
  assert.equal(await builtPresenter.evaluate(`${builtFrame}.querySelector('[data-deck-active] video').muted`), true, 'the presenter view plays silently while the audience window shows the deck')
  assert.equal(await builtAudience.evaluate(`${projectorVideo}.muted`), false, 'the audience window plays the sound')
  await builtAudience.close()
  await until(builtPresenter, `!${builtFrame}.querySelector('deck-stage').hasAttribute('data-others-watching')`)

  // With a standalone server for the polls (controls passed on with its
  // key), the stage room stays on mdeck run: here the server cannot be
  // reached at all, and the projector still follows the iPad's slide and
  // strokes.
  const stageDeck = resolve(temp, 'stage.md')
  writeFileSync(stageDeck, '---\ntheme: neue\nserver: http://127.0.0.1:9/live\n---\n\n---\nid: one\n---\n# One\n\n---\nid: two\n---\n# Two\n')
  const stageConfig = baseConfig(stageDeck, { proxyControls: true })
  const stageSession = sessionCode(parseSlides(readFileSync(stageDeck, 'utf8')).deckConfig)
  stageDev = await createServer({ ...stageConfig, plugins: [...stageConfig.plugins, livePlugin({ upstream: 'http://127.0.0.1:9/live', key: 'check-key', session: () => stageSession })], server: { ...stageConfig.server, port: 0, host: '127.0.0.1' }, logLevel: 'silent' })
  await stageDev.listen()
  const stageBase = stageDev.resolvedUrls.local[0]
  const projector3 = await open(new URL('?view=audience&session=stage-check', stageBase).href)
  await until(projector3, "document.querySelector('deck-stage')?.length === 2")
  const ipad3 = await tablet2.open(new URL('?view=presenter', stageBase).href)
  await until(ipad3, `${ipadFrame}?.querySelector('deck-stage')?.length === 2`)
  await delay(500)
  await ipad3.evaluate(`${ipadFrame}.querySelector('deck-stage').next()`)
  await until(projector3, "document.querySelector('deck-stage').index === 1")
  await ipad3.evaluate("document.querySelector('.presenter-draw').click()")
  await until(ipad3, "document.querySelector('.presenter-draw').getAttribute('aria-pressed') === 'true'")
  await choosePen(ipad3, ipadFrame)
  const box3 = await ipad3.evaluate(`(() => { const f = document.querySelector('iframe').getBoundingClientRect(), r = ${ipadFrame}.querySelector('deck-stage').getBoundingClientRect(); return [f.left + r.left, f.top + r.top, r.width, r.height] })()`)
  const on3 = ([fx, fy]) => ({ x: box3[0] + box3[2] * fx, y: box3[1] + box3[3] * fy })
  await ipad3.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...on3([0.2, 0.4]), clickCount: 1, buttons: 1, ...pen })
  for (let i = 1; i <= 8; i++) { await ipad3.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...on3([0.2 + 0.05 * i, 0.4]), buttons: 1, ...pen }); await delay(30) }
  await ipad3.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...on3([0.6, 0.4]), clickCount: 1, buttons: 0, ...pen })
  await until(projector3, "document.querySelectorAll('[data-deck-active] .slide-ink path').length === 1")

  // The launch page `mdeck run` opens renders the deck's details from its API.
  const slides = comparison
  const config = baseConfig(slides)
  dev = await createServer({ ...config, plugins: [...config.plugins, homePlugin(slides, { services: {} })], server: { ...config.server, port: 0, host: '127.0.0.1' }, logLevel: 'silent' })
  await dev.listen()
  const home = await open(new URL('home.html', dev.resolvedUrls.local[0]).href)
  await until(home, "document.querySelectorAll('.home-tile').length === 7 && [...document.querySelectorAll('.home-tile')].some(tile => tile.textContent.includes('Theme editor')) && !!document.querySelector('.home-header h1')?.textContent")
  assert.deepEqual(await home.evaluate("[...document.querySelectorAll('.home-tile strong')].slice(0, 4).map(e => e.textContent)"), ['Presenter view', 'Rehearse', 'Audience window', 'Reader view'])
  assert.equal(await home.evaluate("new URL(document.querySelector('.home-preview-open').href).searchParams.get('view')"), 'audience')
  assert.deepEqual(await home.evaluate("[...document.querySelectorAll('.home-output strong')].map(e => e.textContent)"), ['Folder to host', 'One file to send', 'PDF', 'One file to edit'])
  assert.equal(await home.evaluate("!!document.querySelector('.home-preview iframe') && !document.querySelector('.home-live')"), true, 'preview, and no polls section without a server setting')

  // Relay mode: the projector announces the poll on screen, the phone opens the
  // server's own answer page at /<code>, and its vote reaches the slide.
  const pollDeck = resolve(temp, 'poll.md')
  writeFileSync(pollDeck, '---\ntheme: neue\nlang: de\nmeta:\n  title: Poll check\nsession:\n  code: 424242\n---\n\n---\n# Lunch?\n\n<poll room="lunch" options="Mensa|Thai" qr />\n\n---\n# Pace?\n\n<scale room="pace" min="1" max="5" qr="false" />\n\n---\n# Anything else?\n\n<question room="ask" qr="false" />\n\n---\n# One word?\n\n<wordcloud room="mood" qr="false" />\n\n---\n# Join\n\n<qrcode join />\n\n---\n# Primes\n\n<poll room="primes" question="Which are prime?" options="2|4|5" answer="2|5" multiple buttons="letters" qr="false" />\n\n---\n# Half\n\n<numeric room="half" question="Half of $x$, for $x > 0$ and $x = 1$?" answer="1/2" qr="false" />\n\n---\n# Derivative\n\n<poll room="deriv" question="$\\frac{d}{dx} x^2$?" qr="false">\n\n- [x] $2x$\n- [ ] `a|b`\n\n</poll>\n\nAfter the poll.\n\n---\n# Spot\n\n<pinpoint room="spot" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22800%22 height=%22400%22%3E%3Crect width=%22800%22 height=%22400%22 fill=%22%23e8f1f8%22/%3E%3C/svg%3E" answer="520 100 70" qr="false" />\n')
  const pollConfig = baseConfig(pollDeck)
  pollDev = await createServer({ ...pollConfig, plugins: [...pollConfig.plugins, livePlugin(), resultsPlugin(pollDeck)], server: { ...pollConfig.server, port: 0, host: '127.0.0.1' }, logLevel: 'silent' })
  await pollDev.listen()
  const pollBase = pollDev.resolvedUrls.local[0]
  const projector = await open(new URL('?view=deck', pollBase).href)
  await until(projector, "!!document.querySelector('.poll-dot.is-live')")
  assert.equal(await projector.evaluate("document.querySelector('.poll-join--local a')?.href"), new URL('__mdeck/live/424242', pollBase).href, 'on this computer only, a link to try the answer page')
  const phone = await open(new URL('__mdeck/live/424242', pollBase).href)
  await until(phone, "document.querySelectorAll('.answer-options button').length === 2 && document.querySelector('.answer h1')?.textContent === 'Lunch?'")
  assert.equal(await phone.evaluate("document.documentElement.lang + ' ' + getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()"), 'de #e30613', "the deck's language and look (neue's default palette, swiss)")
  await phone.evaluate("document.querySelectorAll('.answer-options button')[1].click()")
  await until(projector, "[...document.querySelectorAll('[data-deck-active] .poll-count')].map(e => e.textContent).join() === '0,1'")
  await until(phone, "document.querySelector('.answer-status').textContent.includes('Thai')")
  // The other kinds: a scale and an open question, answered on the same page.
  await projector.evaluate("document.querySelector('deck-stage').goTo(1)")
  await until(phone, "document.querySelectorAll('.answer-scale button').length === 5")
  await phone.evaluate("document.querySelectorAll('.answer-scale button')[3].click()")
  await until(projector, "[...document.querySelectorAll('[data-deck-active] .scale-count')].map(e => e.textContent).join() === '0,0,0,1,0' && document.querySelector('[data-deck-active] .scale-average').textContent.includes('4.0')")
  await projector.evaluate("document.querySelector('deck-stage').goTo(2)")
  await until(phone, "!!document.querySelector('.answer-text textarea')")
  await phone.evaluate("document.querySelector('.answer-text textarea').value = 'Does it work offline?'; document.querySelector('.answer-text button').click()")
  await until(projector, "document.querySelector('[data-deck-active] .question-cards li')?.textContent === 'Does it work offline?' && !document.querySelector('[data-deck-active] .poll-join')")
  await projector.evaluate("document.querySelector('deck-stage').goTo(3)")
  await until(phone, "!!document.querySelector('.answer-text textarea') && document.querySelector('.answer h1')?.textContent === 'One word?'")
  await phone.evaluate("document.querySelector('.answer-text textarea').value = 'fun'; document.querySelector('.answer-text button').click()")
  await until(projector, "[...document.querySelectorAll('[data-deck-active] .word-cloud text')].map(e => e.textContent).join() === 'fun'")
  await projector.evaluate("document.querySelector('deck-stage').goTo(4)")
  await until(projector, "!!document.querySelector('[data-deck-active] .poll-join-slide .poll-join')")
  // Several answers, with keys on the phone; closing and showing the answer
  // reach the phone, and a vote after closing does not count.
  await projector.evaluate("document.querySelector('deck-stage').goTo(5)")
  await until(phone, "[...document.querySelectorAll('.answer-keys button')].map(b => b.textContent).join() === 'A,B,C'")
  await phone.evaluate("document.querySelectorAll('.answer-keys button')[0].click()")
  await until(phone, "document.querySelectorAll('.answer-keys button.is-picked').length === 1")
  await phone.evaluate("document.querySelectorAll('.answer-keys button')[2].click()")
  await until(projector, "[...document.querySelectorAll('[data-deck-active] .poll-count')].map(e => e.textContent).join() === '1,0,1'")
  await until(projector, "document.querySelector('[data-deck-active] .poll-total').textContent.includes('1 von 1')")
  assert.equal(await projector.evaluate("[...document.querySelectorAll('[data-deck-active] .poll-key')].map(e => e.textContent).join()"), 'A,B,C', 'the keys before the options')
  await projector.evaluate("document.querySelector('[data-deck-active] .poll-close').click()")
  await until(phone, "document.querySelector('.answer-keys button').disabled && document.querySelector('.answer-status').textContent.includes('Geschlossen')")
  await phone.evaluate("fetch('rooms/424242.primes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'late', data: { value: ['4'] } }) })")
  await delay(400)
  assert.equal(await projector.evaluate("[...document.querySelectorAll('[data-deck-active] .poll-count')].map(e => e.textContent).join()"), '1,0,1', 'a vote after closing does not count')
  await projector.evaluate("document.querySelector('[data-deck-active] .poll-solve').click()")
  await until(phone, "document.querySelector('.answer-verdict')?.classList.contains('is-right')")
  // A number, typed: 0,5 counts as 1/2; words are refused on the phone.
  await projector.evaluate("document.querySelector('deck-stage').goTo(6)")
  await until(phone, "!!document.querySelector('.answer-number input') && !!document.querySelector('.answer h1 math')")
  await phone.evaluate("document.querySelector('.answer-number input').value = 'half'; document.querySelector('.answer-number button').click()")
  await until(phone, "document.querySelector('.answer-status').textContent.includes('Zahl')")
  await phone.evaluate("document.querySelector('.answer-number input').value = '0,5'; document.querySelector('.answer-number button').click()")
  await until(projector, "document.querySelector('[data-deck-active] .poll-label')?.textContent === '0,5' && document.querySelector('[data-deck-active] .poll-count').textContent === '1'")
  assert.equal(await projector.evaluate("!!document.querySelector('[data-deck-active] .numeric-answer')"), false, 'the answer stays hidden until it is shown')
  await projector.evaluate("document.querySelector('[data-deck-active] .poll-solve').click()")
  await until(projector, "document.querySelector('[data-deck-active] .numeric-answer')?.textContent.includes('1 richtig') && !!document.querySelector('[data-deck-active] .poll-row.is-correct')")
  await until(phone, "document.querySelector('.answer-verdict')?.classList.contains('is-right')")
  // Options written as a list in the tag: maths and a bar in code are one
  // option each, [x] is the right one, and what follows the tag stays.
  await projector.evaluate("document.querySelector('deck-stage').goTo(7)")
  await until(phone, "document.querySelectorAll('.answer-options button').length === 2 && !!document.querySelector('.answer-options button math')")
  assert.equal(await projector.evaluate("[...document.querySelectorAll('[data-deck-active] .poll-label')].length + ' ' + document.querySelector('[data-deck-active]').textContent.includes('After the poll.')"), '2 true', 'two options, and the text after the poll')
  await phone.evaluate("document.querySelectorAll('.answer-options button')[0].click()")
  await until(projector, "[...document.querySelectorAll('[data-deck-active] .poll-count')].map(e => e.textContent).join() === '1,0'")
  await projector.evaluate("document.querySelector('[data-deck-active] .poll-solve').click()")
  await until(projector, "document.querySelector('[data-deck-active] .poll-row.is-correct .poll-label')?.textContent.includes('2x')")
  await until(phone, "document.querySelector('.answer-verdict')?.classList.contains('is-right')")
  // A tap on a picture: the screen sends the phones the picture, smaller and
  // never as SVG; the tap shows as a dot on the slide, and the circle (in
  // pixels of an 800 × 400 picture) counts it and tells the phone.
  await projector.evaluate("document.querySelector('deck-stage').goTo(8)")
  await until(phone, "document.querySelector('.answer-picture img')?.naturalWidth > 0 && document.querySelector('.answer-send').disabled")
  assert.deepEqual(await phone.evaluate("fetch(document.querySelector('.answer-picture img').src).then(r => [r.status, r.headers.get('content-type')])"), [200, 'image/webp'])
  await phone.evaluate("(() => { const box = document.querySelector('.answer-picture img').getBoundingClientRect(); document.querySelector('.answer-picture').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: box.left + 0.66 * box.width, clientY: box.top + 0.24 * box.height })) })()")
  await until(phone, "!!document.querySelector('.answer-pin.is-draft') && !document.querySelector('.answer-send').disabled")
  await phone.evaluate("document.querySelector('.answer-send').click()")
  await until(projector, "document.querySelectorAll('[data-deck-active] .pinpoint-dot').length === 1")
  await projector.evaluate("document.querySelector('[data-deck-active] .poll-solve').click()")
  await until(projector, "document.querySelector('[data-deck-active] .numeric-answer')?.textContent.includes('1 von 1') && !!document.querySelector('[data-deck-active] .pinpoint-dot.is-in')")
  await until(phone, "document.querySelector('.answer-verdict')?.classList.contains('is-right') && !!document.querySelector('.answer-pin-target')")
  // The answers are kept beside the deck, with the phones numbered and the
  // late vote left out, and a build shows them without a server.
  const resultsFile = resolve(temp, 'poll.results.json')
  const kept = () => { try { return JSON.parse(readFileSync(resultsFile, 'utf8')).rooms } catch { return {} } }
  for (let i = 0; i < 100 && !kept().spot?.solution; i++) await delay(50)
  const rooms = kept()
  assert.deepEqual(rooms.lunch.answers.map(answer => [answer.phone, answer.value]), [[1, 'Thai']], 'the poll kept')
  assert.deepEqual(rooms.primes.answers.map(answer => answer.value), [['2'], ['2', '5']], 'several picks kept, the late vote left out')
  assert.equal(rooms.primes.closed, true)
  assert.deepEqual(rooms.half.answers.map(answer => answer.value), ['0,5'], 'the number kept')
  assert.deepEqual(rooms.deriv.answers.map(answer => answer.value), ['$2x$'], 'a list option kept as written')
  assert.ok(rooms.spot.answers.length === 1 && Math.abs(rooms.spot.answers[0].value.x - 0.66) < 0.01 && Math.abs(rooms.spot.answers[0].value.y - 0.24) < 0.01, 'the tap kept')
  assert.deepEqual(rooms.spot.solution, { type: 'circle', x: 0.65, y: 0.25, r: 0.0875, ratio: 0.5 }, 'with the circle measured on the picture')
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', pollDeck, '-o', resolve(temp, 'poll-built.html')], { cwd: root, stdio: 'pipe' })
  const record = await open('poll-built.html')
  await until(record, "document.querySelectorAll('[data-deck-active] .poll-count').length === 2")
  await until(record, "[...document.querySelectorAll('[data-deck-active] .poll-count')].map(e => e.textContent).join() === '0,1' && !document.querySelector('[data-deck-active] .poll-dot')")
  // A page left open in front would keep the later checks' pages in the background.
  await record.close()

  // A deck in three languages (talk.en.md, talk.de.md, talk.fa.md): the presenter switches
  // every window in place, at the same slide; the notes, mdeck's own words and
  // a follower in the room switch too. One language shows no switch.
  const langDeck = resolve(temp, 'talk.en.md')
  writeFileSync(langDeck, '---\ntheme: neue\n---\n# Enzyme kinetics\n\n---\n\n# Rate\n\n:::notes\nENGLISH_NOTES\n:::\n\n---\n\n::: tip\nMeasure early.\n:::\n')
  writeFileSync(resolve(temp, 'talk.de.md'), '---\ntheme: neue\n---\n# Enzymkinetik\n\n---\n\n# Geschwindigkeit\n\n:::notes\nDEUTSCHE_NOTIZEN\n:::\n\n---\n\n::: tip\nFrüh messen.\n:::\n')
  writeFileSync(resolve(temp, 'talk.fa.md'), '---\ntheme: neue\n---\n# سینتیک آنزیم\n\n---\n\n# سرعت\n\n:::notes\nیادداشت_فارسی\n:::\n\n---\n\n```python\nrate = 2\n```\n')
  const langConfig = baseConfig(langDeck)
  const langPairing = createPairing()
  langDev = await createServer({ ...langConfig, plugins: [...langConfig.plugins, livePlugin(), pairingPlugin(langPairing)], server: { ...langConfig.server, port: 0, host: '127.0.0.1' }, logLevel: 'silent' })
  await langDev.listen()
  const langBase = langDev.resolvedUrls.local[0]
  const langPresenter = await open(new URL('?view=presenter', langBase).href)
  const langFrame = "document.querySelector('iframe').contentDocument.querySelector('deck-stage')"
  await until(langPresenter, `!!document.querySelector('.presenter-language') && ${langFrame}?.length === 3`)
  const langSession = new URL(await langPresenter.evaluate('location.href')).searchParams.get('session')
  const langAudience = await open(new URL(`?view=audience&session=${langSession}`, langBase).href)
  const langFollower = await open(new URL('?view=follow', langBase).href)
  await until(langAudience, "document.querySelector('deck-stage')?.length === 3")
  await until(langFollower, "document.querySelector('deck-stage')?.length === 3")
  await delay(500)
  await langPresenter.evaluate(`${langFrame}.next()`)
  await until(langAudience, "document.querySelector('deck-stage').index === 1")
  await until(langPresenter, "document.querySelector('.notes-md').textContent.includes('ENGLISH_NOTES')")
  await langPresenter.evaluate("[...document.querySelectorAll('.presenter-language button')].find(b => b.textContent === 'DE').click()")
  for (const page of [langAudience, langFollower]) await until(page, "document.querySelector('deck-stage').textContent.includes('Geschwindigkeit') && document.documentElement.lang === 'de'")
  await until(langPresenter, `${langFrame}.textContent.includes('Geschwindigkeit') && document.querySelector('.notes-md').textContent.includes('DEUTSCHE_NOTIZEN')`)
  assert.equal(await langAudience.evaluate("document.querySelector('deck-stage').index"), 1, 'the audience stays on its slide')
  assert.equal(new URL(await langPresenter.evaluate('location.href')).searchParams.get('lang'), 'de', 'a reload keeps the language')
  await langPresenter.evaluate(`${langFrame}.next()`)
  await until(langAudience, "document.querySelector('deck-stage').index === 2 && document.querySelector('deck-stage').textContent.includes('Tipp')")
  // L goes round the languages: German, Farsi, English.
  await langPresenter.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' }))")
  await until(langAudience, "document.querySelector('deck-stage').textContent.includes('rate = 2') && document.querySelector('deck-stage').index === 2")
  await langPresenter.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' }))")
  await until(langAudience, "document.querySelector('deck-stage').textContent.includes('Measure early') && document.querySelector('deck-stage').index === 2")
  // A second presenter view (a paired iPad) follows a switch made in the first, notes and all.
  const langIpad = await open(new URL('?view=presenter', langBase).href)
  await until(langIpad, "!!document.querySelector('.presenter-language') && !!document.querySelector('iframe')?.contentDocument?.querySelector('deck-stage')?.textContent.includes('Measure early')")
  await langPresenter.evaluate("[...document.querySelectorAll('.presenter-language button')].find(b => b.textContent === 'DE').click()")
  await until(langIpad, `${langFrame}.textContent.includes('Früh messen') && document.querySelector('.presenter-language button[aria-pressed=true]').textContent === 'DE'`)
  // Farsi runs from right to left: the slides and the notes, not the code
  // or mdeck's controls around them.
  await langPresenter.evaluate("[...document.querySelectorAll('.presenter-language button')].find(b => b.textContent === 'FA').click()")
  await until(langAudience, "document.querySelector('deck-stage').textContent.includes('rate = 2') && document.querySelector('section.slide[dir=rtl] pre') !== null")
  assert.equal(await langAudience.evaluate("getComputedStyle(document.querySelector('section.slide pre')).direction"), 'ltr', 'code reads from left to right')
  assert.equal(await langAudience.evaluate("getComputedStyle(document.querySelector('deck-stage')).direction"), 'ltr', "mdeck's controls keep their direction")
  await langPresenter.evaluate(`${langFrame}.prev()`)
  await until(langPresenter, "document.querySelector('.notes-md[dir=rtl]')?.textContent.includes('یادداشت_فارسی')")
  // The next-slide preview goes away on the last slide; back from there it
  // opens again in the language shown, not the file's.
  await langPresenter.evaluate(`${langFrame}.next()`)
  await until(langPresenter, "!document.querySelector('iframe[title=\"Next slide preview\"]')")
  await langPresenter.evaluate(`${langFrame}.prev()`)
  await until(langPresenter, "document.querySelector('iframe[title=\"Next slide preview\"]')?.contentDocument?.querySelector('deck-stage')?.textContent.includes('rate = 2') && document.querySelector('iframe[title=\"Next slide preview\"]').contentDocument.documentElement.lang === 'fa'")
  // Two switches one right after the other, the second before the first's
  // slides were done (the code block not yet mounted): the second one shows.
  const langQuick = await open(new URL('?embedded=1&lang=de#3', langBase).href)
  await until(langQuick, "document.querySelector('deck-stage')?.length === 3 && document.querySelector('deck-stage').textContent.includes('Früh messen')")
  await langQuick.evaluate("for (const value of ['fa', 'en']) window.postMessage({ deckControl: { command: 'setLanguage', value } }, location.origin)")
  await until(langQuick, "document.documentElement.lang === 'en' && document.querySelector('deck-stage').textContent.includes('Measure early') && !document.querySelector('deck-stage').textContent.includes('rate = 2')")
  await langQuick.close()
  // An iPad the computer no longer knows (mdeck run restarted) says so; paired again, it does not.
  const pairKey = "'mdeck-pair:' + location.origin + '/'"
  await langIpad.evaluate(`localStorage.setItem(${pairKey}, 'from-before-the-restart')`)
  const langStale = await open(new URL('?view=presenter', langBase).href)
  await until(langStale, "!!document.querySelector('.presenter-unpaired') && /No longer paired/.test(document.querySelector('.presenter-unpaired').textContent)")
  await langIpad.evaluate(`localStorage.setItem(${pairKey}, ${JSON.stringify(langPairing.claim(langPairing.offer()))})`)
  const langPaired = await open(new URL('?view=presenter', langBase).href)
  await until(langPaired, "!!document.querySelector('.presenter-language')")
  await delay(500)
  assert.equal(await langPaired.evaluate("!!document.querySelector('.presenter-unpaired')"), false, 'a paired iPad shows no warning')
  await langIpad.evaluate(`localStorage.removeItem(${pairKey})`)
  await langStale.close()
  await langPaired.close()
  await langIpad.close()
  await langAudience.close()
  await langFollower.close()
  await langPresenter.close()
  const oneLanguage = await open(new URL('?view=presenter', inkDev.resolvedUrls.local[0]).href)
  await until(oneLanguage, "!!document.querySelector('.presenter-look')")
  assert.equal(await oneLanguage.evaluate("!!document.querySelector('.presenter-language')"), false, 'one language shows no switch')
  await oneLanguage.close()
  // Hotspots: the presenter's slide shows a key on the picture, the code
  // and the table, the audience none; 2 flies to the code in both windows,
  // 2 again back out; a slide with hotspots: false has none, and its digits
  // stay off the slides.
  const spotDeck = resolve(temp, 'spots.md')
  writeFileSync(resolve(temp, 'spot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#4a7"/></svg>')
  writeFileSync(spotDeck, '---\nhotspots: auto\n---\n# Spots\n\n:::columns\n\n![Picture](./spot.svg)\n\n+++\n\n```js\nconst answer = 42\n```\n\n+++\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n:::\n\n---\nhotspots: false\n---\n# None\n\n![Picture](./spot.svg)\n')
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', spotDeck, '-o', resolve(temp, 'spots.html')], { cwd: root, stdio: 'pipe' })
  const spotPresenter = await open('spots.html?view=presenter')
  const spotFrame = "document.querySelector('iframe')?.contentWindow?.document.querySelector('deck-stage')"
  await until(spotPresenter, `${spotFrame}?.shadowRoot.querySelectorAll('.hotspot').length === 3`)
  const spotSession = await spotPresenter.evaluate("new URL(location.href).searchParams.get('session')")
  const spotAudience = await open('spots.html?view=audience&session=' + spotSession)
  await until(spotAudience, "!!document.querySelector('deck-stage')?.shadowRoot")
  await delay(300)
  assert.equal(await spotAudience.evaluate("getComputedStyle(document.querySelector('deck-stage').shadowRoot.querySelector('.hotspots')).display"), 'none', 'the audience sees no keys')
  // ? lists the keys that work now, here with the number keys; Escape closes
  // it and does nothing else; ? in the slide's frame opens it too.
  const helpText = "(document.querySelector('.key-help')?.textContent ?? '')"
  const typeKey = (page, key, where = 'document.body') => page.evaluate(`${where}.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true }))`)
  await typeKey(spotPresenter, '?')
  await until(spotPresenter, `${helpText}.includes('Zoom to a part of the slide') && ${helpText}.includes('Start or pause the timer')`)
  await typeKey(spotPresenter, 'Escape')
  await until(spotPresenter, "!document.querySelector('.key-help')")
  await typeKey(spotPresenter, '?', "document.querySelector('iframe').contentWindow.document.body")
  await until(spotPresenter, "!!document.querySelector('.key-help')")
  await typeKey(spotPresenter, '?')
  await until(spotPresenter, "!document.querySelector('.key-help')")
  const codeSpot = await spotPresenter.evaluate(`${spotFrame}.hotspots[1].zoom`)
  await spotPresenter.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }))")
  await until(spotPresenter, `${spotFrame}.hotspot === 2 && ${spotFrame}.zoom.scale > 1.5 && !${spotFrame}.hasAttribute('data-zoom-flying')`)
  assert.ok(Math.abs(await spotPresenter.evaluate(`${spotFrame}.zoom.scale`) - Math.min(6, codeSpot.scale)) < 0.01, 'the frame lands on the code')
  await until(spotAudience, `Math.abs(document.querySelector('deck-stage').zoom.scale - ${codeSpot.scale}) < 0.01`)
  assert.equal(await spotPresenter.evaluate(`${spotFrame}.index`), 0, 'a digit does not jump to a slide')
  await spotPresenter.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }))")
  await until(spotPresenter, `${spotFrame}.zoom.scale === 1 && ${spotFrame}.hotspot === null`)
  await until(spotAudience, "document.querySelector('deck-stage').zoom.scale === 1")
  // A badge is a button too; the next slide leaves the hotspot at once.
  await spotPresenter.evaluate(`${spotFrame}.shadowRoot.querySelector('.hotspot[data-n="1"]').click()`)
  await until(spotPresenter, `${spotFrame}.hotspot === 1`)
  await spotPresenter.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))")
  await until(spotPresenter, `${spotFrame}.index === 1 && ${spotFrame}.zoom.scale === 1 && ${spotFrame}.hotspot === null`)
  await until(spotAudience, "document.querySelector('deck-stage').index === 1 && document.querySelector('deck-stage').zoom.scale === 1")
  // Slow on a busy machine (CI): the keys go once the slide has settled.
  await until(spotPresenter, `${spotFrame}.hotspotMode === 'off' && ${spotFrame}.shadowRoot.querySelectorAll('.hotspot').length === 0`, { attempts: 400 })
  // H switches them on for this talk; the slide's own false still wins.
  await spotPresenter.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }))")
  await until(spotPresenter, "document.querySelector('.presenter-hotspots').getAttribute('aria-pressed') === 'false'")
  // Without hotspots on the slide, the help leaves out 1–9.
  await typeKey(spotPresenter, '?')
  await until(spotPresenter, `${helpText}.includes('Turn hotspots on') && !${helpText}.includes('1–9')`)
  await spotAudience.close()
  // A deck window has its own help, with its own keys.
  const spotWindow = await open('spots.html')
  await until(spotWindow, "document.querySelector('deck-stage')?.hotspotMode === 'auto'")
  await typeKey(spotWindow, '?')
  await until(spotWindow, `${helpText}.includes('Last slide') && ${helpText}.includes('1–9') && !${helpText}.includes('timer')`)
  await typeKey(spotWindow, 'Escape')
  await until(spotWindow, "!document.querySelector('.key-help')")
  await spotWindow.close()
  await spotPresenter.close()
  // A drawing builds up in the order its parts are numbered, parts with the
  // same number together; a marked part is a hotspot once it is shown.
  writeFileSync(resolve(temp, 'flow.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 300" width="900" height="300">'
    + '<g data-hotspot data-step="2"><rect x="250" y="140" width="80" height="20" fill="var(--accent, #00f)"/></g>'
    + '<g data-step="1"><rect x="10" y="80" width="240" height="140" fill="var(--surface, #eee)"/></g>'
    + '<g data-step="1" data-hotspot><rect x="330" y="80" width="240" height="140" fill="url(#flow-fill)"/></g>'
    + '<defs><linearGradient id="flow-fill"><stop stop-color="var(--accent, #00f)"/></linearGradient></defs></svg>')
  const flowDeck = resolve(temp, 'flow.md')
  writeFileSync(flowDeck, '---\nhotspots: marked\n---\n# Flow\n\n![Flow](./flow.svg)\n\n---\n# Again\n\n![Flow](./flow.svg)\n')
  execFileSync(process.execPath, ['bin/mdeck.js', 'build', flowDeck, '-o', resolve(temp, 'flow.html')], { cwd: root, stdio: 'pipe' })
  const flow = await open('flow.html')
  const flowStage = "document.querySelector('deck-stage')"
  await until(flow, `${flowStage}?.length === 2 && document.querySelectorAll('.themed-picture svg[data-own-ids]').length === 2`)
  // The same drawing on two slides: each copy has ids of its own and finds its own gradient.
  const [[id1, fill1], [id2, fill2]] = JSON.parse(await flow.evaluate("JSON.stringify([...document.querySelectorAll('.themed-picture svg')].map(svg => [svg.querySelector('linearGradient').id, svg.querySelector('g:nth-of-type(3) rect').getAttribute('fill')]))"))
  assert.notEqual(id1, id2)
  assert.deepEqual([fill1, fill2], [`url(#${id1})`, `url(#${id2})`])
  const shown = "[...document.querySelector('section.slide svg').querySelectorAll('g')].map(g => g.hasAttribute('data-step-visible') ? 1 : 0).join('')"
  assert.equal(await flow.evaluate(shown), '000')
  await flow.evaluate(`${flowStage}.next()`)
  await until(flow, `${shown} === '011'`)
  await until(flow, `${flowStage}.hotspots.length === 1`)
  await flow.evaluate(`${flowStage}.next()`)
  await until(flow, `${shown} === '111' && ${flowStage}.hotspots.length === 2`)
  assert.equal(await flow.evaluate(`${flowStage}.state.step`), 1, 'two presses show the whole drawing')
  await flow.close()

  console.log('Browser checks passed: custom layout rendering, data from a CSV file as a chart that builds up and a table, slide times and a rehearsal, the phone clicker with the slide\'s controls and the join code over the slide, shared state of deck components, reveal/undo/reset synchronization, jumping to a slide by its number, a black screen, a frozen audience window and the overview of all slides, session isolation, launch page, poll relay, scale, open questions, word cloud and join code, several answers with keys, closing and the right answer on the phones, options as a list, numbers, a tap on a picture, results kept beside the deck and shown in a build, saved ink, drawing, room to write (expanding a slide, a blank page, both in the overview), drawing in the presenter view, touch (fingers swipe through slides), straight lines (snapping to 15° steps) and their end points, select and move, laser (kept while the pen is down, trails in quick succession fading together, never joined by a line), zoom, saving ink in dev, following on another device, a second device through the stage room (also the join code and freezing the projector), video played on the iPad playing on the projector, a deck in three languages (the switch, the audience and a follower, right to left), and in one browser without a server (also with a standalone server for the polls), hotspots (keys on the presenter slide, flights the audience follows, leaving them), the keys that work now (?), and a drawing that builds up in numbered steps with parts to zoom to, with ids of its own on each slide.')
} finally {
  await browser?.close()
  await tablet2?.close()
  await dev?.close()
  await pollDev?.close()
  await inkDev?.close()
  await stageDev?.close()
  await videoDev?.close()
  await clickDev?.close()
  await langDev?.close()
  rmSync(temp, { recursive: true, force: true })
}
