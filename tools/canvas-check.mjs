// Edits a deck on its slides, in the editor of `mdeck edit`, the way a person
// does: with the mouse and the keyboard, in a real Chrome. What ends up in the
// slide file is what counts.
//   npm run test:canvas [-- screenshot-folder]
// Another browser, through its WebDriver server, as for browser-editor-check.mjs:
//   MDECK_WEBDRIVER=http://127.0.0.1:4444 npm run test:canvas
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parse } from 'smol-toml'
import { launchChrome } from '../src/build/chrome.js'
import { connectWebDriver } from './webdriver.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pictures = process.argv[2] && resolve(process.argv[2])
if (pictures) mkdirSync(pictures, { recursive: true })
const folder = mkdtempSync(resolve(tmpdir(), 'mdeck-canvas-'))
const file = resolve(folder, 'slides.md')
const deck = `---
theme: neue
---

---
:::meta
layout: title
:::
# The garden

---
# What we learned

- Tomatoes need sun
- Beans grow fast
- Tools go missing

Come and *dig* with us.

---
:::meta
layout: split
:::
# Two sides

:::slot left
- One
- Two
:::

:::slot right
- Three
:::

---
# Figures

<data show="bar">
month, kg
Jun, 35
Jul, 80
</data>

| Bed | Crop |
|---|---|
| 1 | Beans |

---
# A picture

![Dots](./dots.svg)

---
# In order

1. Dig
2. Sow

\`\`\`python
if sun
\`\`\`

---
# Plans

---
# No room

${Array.from({ length: 8 }, (_, i) => `- Reason ${i + 1}`).join('\n')}
`
writeFileSync(resolve(folder, 'dots.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400" viewBox="0 0 800 400"><circle cx="400" cy="200" r="150" fill="#1f3fd1"/></svg>')
writeFileSync(file, deck)
const source = () => readFileSync(file, 'utf8')

const port = await new Promise(done => { const probe = createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => done(port)) }) })
const server = spawn(process.execPath, [resolve(root, 'bin/mdeck.js'), 'edit', file, '--port', String(port), '--no-open'], { cwd: folder, stdio: ['ignore', 'pipe', 'pipe'] })
let log = ''
for (const stream of [server.stdout, server.stderr]) stream.on('data', data => { log += data })

const CODES = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46 }
const HELD = { Alt: 1, Control: 2, Shift: 8 }
async function chrome() {
  const browser = await launchChrome({ dir: folder, timeout: 45000 })
  const open = async url => {
    const page = await browser.open(url)
    const { screenshot } = page
    const mouse = (type, [x, y]) => page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 })
    return Object.assign(page, {
      async drag(points) {
        await mouse('mousePressed', points[0])
        for (const point of points.slice(1)) await mouse('mouseMoved', point)
        await mouse('mouseReleased', points.at(-1))
      },
      async type(text) { for (const char of text) await page.send('Input.dispatchKeyEvent', { type: 'char', text: char }) },
      async press(key, held = []) {
        const modifiers = held.reduce((sum, name) => sum + HELD[name], 0)
        const code = CODES[key] ?? key.toUpperCase().charCodeAt(0)
        for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code: CODES[key] ? key : `Key${key.toUpperCase()}`, windowsVirtualKeyCode: code, modifiers, ...(type === 'rawKeyDown' && MOVES[key] && !modifiers ? { commands: [MOVES[key]] } : {}) })
      },
      resize: (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }),
      screenshot: () => screenshot({ width: 1440, height: 860, scale: 2 }),
    })
  }
  return { name: 'Chrome', open, close: browser.close }
}
const MOVES = { Backspace: 'DeleteBackward', End: 'MoveToEndOfLine', Home: 'MoveToBeginningOfLine' }

const browser = process.env.MDECK_WEBDRIVER
  ? await connectWebDriver(process.env.MDECK_WEBDRIVER, JSON.parse(process.env.MDECK_WEBDRIVER_OPTIONS ?? '{}'))
  : await chrome()
let page
const picture = async name => { if (pictures) writeFileSync(resolve(pictures, name), await page.screenshot()) }
try {
  const address = `http://127.0.0.1:${port}/editor.html`
  for (let i = 0; ; i++) {
    if (await fetch(address).then(response => response.ok, () => false)) break
    if (i > 150) throw new Error(`mdeck edit did not start:\n${log}`)
    await delay(200)
  }
  const until = async (what, met) => {
    for (const end = Date.now() + 30000; Date.now() < end;) { if (await met()) return; await delay(50) }
    await picture('failed.png')
    console.error('The tools on the slide:', await page.evaluate(`(() => { const bar = ${tools}.querySelector('.bar'), r = bar.getBoundingClientRect(); return JSON.stringify([bar.hidden, [...bar.children].map(e => e.value ?? e.textContent), [r.left, r.top, r.width].map(Math.round), document.activeElement.tagName, ${inFrame}.activeElement?.className]) })()`).catch(error => error.message))
    throw new Error(`${what} did not happen. The file:\n${source()}`)
  }
  const shows = expression => until(expression, () => page.evaluate(`(() => { try { return !!(${expression}) } catch { return false } })()`)) // the frame may still load
  // The file has what was done; it is saved a moment later.
  const file = (...texts) => until(`The file with ${JSON.stringify(texts)}`, () => texts.every(text => text instanceof RegExp ? text.test(source()) : source().includes(text)))

  const frame = "document.querySelector('.preview iframe')"
  const inFrame = `${frame}.contentDocument`
  const slide = `${inFrame}?.querySelector('[data-deck-active]')`
  const text = words => `[...${slide}.querySelectorAll('h1, h2, h3, p, li, td, th')].findLast(e => e.textContent.trim() === ${JSON.stringify(words)})`
  const tools = `${inFrame}.querySelector('.mdeck-canvas-tools').shadowRoot`
  const tool = title => `[...${tools}.querySelectorAll('.bar button')].find(b => b.title.startsWith(${JSON.stringify(title)}))`
  const button = words => `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(words)} && b.offsetParent)`
  // Something to put on the slide, from the menus with a drawing for each.
  const tile = words => `[...document.querySelectorAll('.is-tile')].find(b => b.querySelector('.menu-label').textContent === ${JSON.stringify(words)})`
  // The middle of an element, or a place by its left edge, in the window.
  const place = async (element, at = 0.5) => {
    await shows(element)
    return page.evaluate(`(() => { const e = ${element}; e.scrollIntoViewIfNeeded ? e.scrollIntoViewIfNeeded() : e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(), f = e.ownerDocument === document ? { left: 0, top: 0 } : ${frame}.getBoundingClientRect(); return [f.left + r.left + r.width * ${at}, f.top + r.top + r.height / 2] })()`)
  }
  const click = async (element, at) => page.drag([await place(element, at)])
  const fill = (label, value) => page.evaluate(`(() => { const e = document.querySelector('.object-panel [aria-label=${JSON.stringify(label)}]'); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  const layout = name => `[...document.querySelectorAll('.layout-pictures button')].find(b => b.textContent.startsWith(${JSON.stringify(name)}))`
  const goTo = async number => { await click(`document.querySelectorAll('.outline-item')[${number - 1}]`); await until(`Slide ${number}`, () => page.evaluate(`document.querySelector('.slide-place').textContent.startsWith('${number} of') && [...${inFrame}.querySelectorAll('deck-stage > section')].indexOf(${slide}) === ${number - 1}`)) }

  page = await browser.open(address)
  await page.resize(1440, 860)
  await shows(`${inFrame}?.querySelector('deck-stage[data-canvas]') && ${slide}?.textContent.includes('The garden')`)

  // A click on a title and typing.
  await click(text('The garden'))
  await page.press('End')
  await page.type(' in spring')
  await file('# The garden in spring')
  await page.press('Escape')

  // A list: a new point, one made a point of another, bold, and moved up.
  await goTo(2)
  await click(text('Beans grow fast'))
  await page.press('End')
  await page.press('Enter')
  await page.type('Water * daily * please')
  await file(/- Beans grow fast\n- Water \*? ?/, '- Tools go missing')
  await page.press('Tab')
  await file(/- Beans grow fast\n {2}- Water/)
  await page.press('Tab', ['Shift'])
  await file(/- Beans grow fast\n- Water/)
  await page.press('ArrowUp', ['Alt'])
  await file(/- Water.*\n- Beans grow fast/)
  await picture('list.png')
  await page.press('Escape')
  await click(text('Tools go missing'))
  await page.press('End')
  await page.press('b', ['Control'])
  await file('- Tools go **missing**')
  await click(tool('Numbers'))
  await file('1. Tomatoes')
  await click(tool('Bullets'))
  await file('- Tomatoes')
  await click(tool('One by one'))
  await file(/:::steps\n- Tomatoes/)
  await click(tool('One by one'))
  await until('All at once again', () => !source().includes(':::steps'))
  // Undo takes the changes back one by one.
  await page.press('Escape')
  await page.press('z', ['Control'])
  await file(/:::steps\n- Tomatoes/)
  await page.press('z', ['Control'])
  await until('Undone', () => !source().includes(':::steps'))

  // The word in the sentence keeps its emphasis when another is changed.
  await click(text('Come and dig with us.'))
  await page.press('End')
  await page.press('Backspace')
  await page.type(' soon!')
  await file('Come and *dig* with us soon!')
  await page.press('Escape')

  // Code: typed where it stands, with its form beside it saying the same.
  // (On the last slide, so that the ones above stay as they are.)
  await goTo(6)
  const code = `${slide}.querySelector('.code-block > code')`
  await click(code, 0.1)
  await shows(`${code}.isContentEditable`)
  await page.press('End')
  await page.type(':')
  await page.press('Enter')
  await page.type('grow()')
  await file('```python\nif sun:\n  grow()\n```')
  await shows(`document.querySelector('.object-panel [aria-label="Code"]').value === 'if sun:\\n  grow()'`)
  await page.press('Escape')

  // A numbered list: the prompt of an empty point is beside its number, and
  // Tab puts it below the point before.
  await click(text('Dig'))
  await page.press('End')
  await page.press('Enter')
  const prompt = `${tools}.querySelector('.prompt')`
  await shows(`!${prompt}.hidden && Math.abs(${prompt}.getBoundingClientRect().left - (() => { const range = ${inFrame}.createRange(); range.selectNodeContents(${text('Sow')}); return range.getBoundingClientRect().left })()) < 3`)
  await picture('numbers.png')
  await page.press('Tab')
  await page.type('Deep')
  await file('1. Dig\n   1. Deep\n2. Sow')
  await shows(`${prompt}.hidden`)
  await page.press('Tab', ['Shift'])
  await file('1. Dig\n2. Deep\n3. Sow')
  await page.press('Escape')

  // A point dragged to the other side of a split slide.
  await goTo(3)
  await click(text('Two'))
  await page.press('Escape')
  const grip = await place(`${tools}.querySelector('.grip')`), goal = await place(text('Three'), 0.02)
  await page.drag([grip, [grip[0] + 20, grip[1] + 10], [goal[0], goal[1] - 10], [goal[0], goal[1] + 40]])
  await file(/:::slot left\n- One\n:::[\s\S]*:::slot right\n- Three\n- Two\n:::/)
  await picture('split.png')

  // The line between the two sides, and a picture's edge.
  const pull = async (dx, dy = 0) => { const edge = `${tools}.querySelector('.edge')`; const [x, y] = await place(edge); await page.drag([[x, y], [x + dx / 2, y + dy / 2], [x + dx, y + dy]]) }
  await pull(-80)
  await file(/ratio: \[\d+, \d+\]\n:::\n# Two sides/)
  const [, less, more] = /ratio: \[(\d+), (\d+)\]/.exec(source()).map(Number)
  if (less >= more) throw new Error(`The left side is not narrower: ${less}, ${more}`)
  await goTo(5)
  await click(`${slide}.querySelector('p.pictures img')`)
  await pull(-60)
  await file(/!\[Dots\]\(\.\/dots\.svg\)\{width=\d+%\}/)
  await picture('size.png')

  // A table: a cell, and Tab at the end adds a row.
  await goTo(4)
  await click(text('Beans'))
  await page.press('End')
  await page.type(' | peas')
  await page.press('Tab')
  await file('| 1 | Beans \\| peas |\n|')
  await page.type('2')
  await file(/\| 2 \| +\|/)
  await page.press('Escape')

  // A chart's form.
  await click(`${slide}.querySelector('[data-mdeck-i]')`)
  await shows("document.querySelector('.object-panel [aria-label=\"Row 2, column 2\"]')")
  await fill('Row 2, column 2', '95')
  await fill('Title', 'Harvest')
  await file(/<data show="bar" title="Harvest">\nmonth, kg\nJun, 35\nJul, 95\n<\/data>/)
  await picture('chart.png')
  // A table pasted in place of the numbers stays inside the panel, and one
  // undo takes it back.
  await page.evaluate(`(() => {
    const data = new DataTransfer()
    data.setData('text/plain', 'Ort;Ernte;Verkauf\\nBern;1.234,5;7,5\\nBasel;2.000;8')
    // Firefox empties what is given to the constructor.
    const paste = Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data })
    document.querySelector('.object-panel [aria-label="Paste a table"]').dispatchEvent(paste)
  })()`)
  await file('<data show="bar" title="Harvest">\nOrt, Ernte, Verkauf\nBern, "1234,5", "7,5"\nBasel, 2000, 8\n</data>')
  await shows("document.querySelector('.object-panel [aria-label=\"Row 2, column 3\"]')")
  await picture('chart-pasted.png')
  assert.ok(await page.evaluate("document.querySelector('.object-panel .insert-grid').getBoundingClientRect().right <= innerWidth"), 'a wide table scrolls inside the panel')
  await click("document.querySelector('[title^=\"Undo\"]')")
  await file(/<data show="bar" title="Harvest">\nmonth, kg\nJun, 35\nJul, 95\n<\/data>/)
  // The order of its rows, from drawings of what each does.
  const choice = words => `[...document.querySelectorAll('.object-panel .choice')].find(b => b.textContent === ${JSON.stringify(words)})`
  await click(choice('Largest first'))
  await file('<data show="bar" title="Harvest" sort="kg desc">')
  await click(choice('As written'))
  await file('<data show="bar" title="Harvest">')

  // Something new from the bar above opens its form.
  await click("document.querySelector('.insert-tools [title=\"More to add\"]')")
  await click(tile('Box'))
  await shows("document.querySelector('.object-panel[aria-label=Box] [aria-label=Title]')") // not the chart's form, which has a title too
  await fill('Title', 'Mind')
  await file(':::note Mind\nText\n:::')
  await click(tool('Remove'))
  await until('The box is gone', () => !source().includes(':::note'))

  // Every kind of question is under Poll.
  await click("document.querySelector('.insert-tools [title^=\"Ask the audience\"]')")
  await shows("[...document.querySelectorAll('.menu .is-tile .menu-label')].map(e => e.textContent).join() === 'Multiple choice,Scale,Number,Word cloud,Open question,Tap on a picture,Code to join'")
  await picture('poll-menu.png')
  await click(tile('Scale'))
  await file('<scale ')
  await shows("document.querySelector('.object-panel[aria-label=\"Scale question\"]')")
  await click(tool('Remove'))
  await until('The scale is gone', () => !source().includes('<scale '))

  // Another layout keeps what is on the slide.
  await goTo(2)
  await click(layout('Split content'))
  await file(/layout: split\n:::\n# What we learned\n\n:::slot left\n- Tomatoes[\s\S]*:::slot right\nCome and \*dig\*/)

  // A layout of one's own from that one: its left side narrower, for both
  // slides that have it.
  const ownFile = resolve(folder, 'extensions/two-uneven-sides/extension.toml')
  const own = () => { try { return parse(readFileSync(ownFile, 'utf8')) } catch { return { areas: [] } } }
  const area = name => own().areas.find(area => area.name === name || area.kind === name)
  const box = (label, at = '') => `[...document.querySelectorAll('.area-box')].find(b => b.getAttribute('aria-label') === ${JSON.stringify(label)})${at}`
  const enter = (label, value) => page.evaluate(`(() => { const e = document.querySelector('[aria-label=${JSON.stringify(label)}]'); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  const by = async (element, dx, dy) => { const [x, y] = await place(element); await page.drag([[x, y], [x + dx / 2, y + dy / 2], [x + dx, y + dy]]) }
  const shown = "document.querySelector('.studio-slide iframe').contentDocument"
  await click(button('Make my own from it'))
  await shows(`${shown}.querySelector('.slide-area--slot')`)
  await enter('Name of the layout', 'Two uneven sides')
  await click("[...document.querySelectorAll('[aria-label=\"Use it on\"] .choice')].find(b => b.textContent.startsWith('Every slide'))")
  await click(box('Left'))
  await by("document.querySelector('.area-handles [data-edge=\"1,0\"]')", -150, 0)
  await page.press('z', ['Control'])
  await page.press('z', ['Control', 'Shift'])
  await picture('layout.png')
  await click(button('Done'))
  await until('The layout is saved', () => area('left')?.width < area('right')?.width - 5 && area('left').x === area('title').x)
  await file(/layout: two-uneven-sides\n:::\n# What we learned\n\n:::slot left\n- Tomatoes/, /layout: two-uneven-sides\n:::\n# Two sides/)

  // Changed again: a picture area and a word on every slide. The slides follow.
  await click(button('Edit this layout'))
  await click("document.querySelector('.studio-add [title=\"Add: picture\"]')")
  await by(box('Picture'), 0, 60)
  await click("document.querySelector('.studio-add [title=\"Add the same words to every slide\"]')")
  await enter('Words', 'Allotment 7')
  await shows(`${shown}.querySelector('.area-words').textContent === 'Allotment 7'`)
  await click(button('Done'))
  await file(/# What we learned[\s\S]*:::slot picture\n:::[\s\S]*# Two sides[\s\S]*:::slot picture\n:::/)
  await shows(`${slide}.querySelector('.area-words').textContent === 'Allotment 7' && ${slide}.querySelector('.slide-area--picture.is-empty')`)
  await picture('own-layout.png')

  // A new slide with it: a press on each empty area starts its text.
  await page.press('Escape')
  await click(button('New slide'))
  await click("[...document.querySelectorAll('.modal .layout-pictures button')].find(b => b.textContent.includes('Two uneven sides'))")
  await shows(`${slide}.querySelectorAll('.slide-area.is-empty').length === 4`)
  const emptyArea = label => `${slide}.querySelector('.slide-area.is-empty[data-prompt=${JSON.stringify(label)}]')`
  await click(emptyArea('Title'))
  await page.type('Fresh')
  await file('# Fresh')
  await page.press('Escape')
  await click(emptyArea('Right'))
  await page.type('To the right')
  await file(/# Fresh[\s\S]*:::slot right\nTo the right\n:::/)
  await page.press('Escape')

  // Deleted, its slides become ordinary ones and keep their text.
  await click(`${slide}.querySelector('.area-words')`)
  await click(tool('Change the layout'))
  await click(button('Delete this layout'))
  await click(button('Done'))
  await until('The layout is gone', () => !existsSync(ownFile))
  await file(/# Fresh\n\nTo the right\n/)
  assert.doesNotMatch(source(), /two-uneven-sides/)

  // A new layout by its own name, which comes with a slide to fill.
  await click(button('New slide'))
  await click(button('New layout'))
  await enter('Name of the layout', 'Größe')
  await click(button('Done'))
  // After the slide that was open: the editor stayed at it while the layout went.
  await file(/# Fresh\n\nTo the right\n+---\n:::meta\nlayout: grosse\n:::/)
  await click(emptyArea('Title'))
  await page.type('Measured')
  await file(/layout: grosse\n:::\n+# Measured/)

  // The talk's details stand in the header and footer: a press writes them.
  await page.press('Escape')
  await goTo(2)
  await shows(`!${slide}.querySelector('[data-deck]')`)
  await click(`${slide}.querySelector('.slide-footer > span:last-child')`)
  await page.type('Ada')
  await page.press('Tab')
  await page.type('2026-05-12')
  await click(tool('Done'))
  await file(/meta:\n {2}author: Ada\n {2}date: "2026-05-12"\n/)
  await goTo(1)
  await click(`${slide}.querySelector('[data-deck="author"]')`)
  await page.press('End')
  await page.type(' Lovelace')
  await file(/author: Ada Lovelace\n {2}date/)
  await picture('details.png')
  await page.press('Escape')
  await click(tool('Remove'))
  await file(/meta:\n {2}date: "2026-05-12"\n---/)
  await click(`${slide}.querySelector('[data-deck="date"]')`)
  await click(tool('Remove'))
  await file(/^---\ntheme: neue\n---\n/)

  // The slide list: a picture of each slide, and several slides at once.
  await page.press('Escape')
  const titles = () => source().split(/^---$/m).map(part => /^# (.*)$/m.exec(part)?.[1]).filter(Boolean)
  const list = (...names) => until(`The slides ${names.join(', ')}`, () => titles().join() === names.join())
  const all = titles()
  const pictured = "document.querySelector('.slide-pictures').contentDocument"
  await shows(`${pictured}.querySelectorAll('.slide-copy-place').length === ${all.length} && ${pictured}.querySelector('.slide-copy-place h1').textContent === 'The garden in spring'`)
  await goTo(1)
  await page.press('ArrowDown', ['Shift'])
  await shows("document.querySelectorAll('.outline-item.is-selected').length === 2")
  await page.press('d', ['Control'])
  await list(...all.slice(0, 2), ...all.slice(0, 2), ...all.slice(2))
  await shows("[...document.querySelectorAll('.outline-item.is-selected')].map(item => item.querySelector('.num').textContent).join() === '3,4'")
  await page.press('ArrowDown', ['Alt'])
  await list(...all.slice(0, 2), all[2], ...all.slice(0, 2), ...all.slice(3))
  await page.press('Delete')
  await list(...all)
  await picture('slide-list.png')

  // What was not touched is as it was.
  assert.ok(source().startsWith('---\ntheme: neue\n---\n\n---\n:::meta\nlayout: title\n:::\n# The garden in spring\n\n---\n'))
  // A work pasted among the sources is cited where the text is open; a click on
  // the citation then changes how it reads.
  const rail = words => `[...document.querySelectorAll('.rail button')].find(b => b.textContent === ${JSON.stringify(words)})`
  const write = (label, value) => page.evaluate(`(() => { const e = document.querySelector('.editor-panel [aria-label=${JSON.stringify(label)}]'); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await goTo(titles().indexOf('What we learned') + 1)
  await click(text('Come and dig with us soon!'))
  await page.press('End')
  await click(rail('Sources'))
  await click("[...document.querySelectorAll('.way')].find(b => b.textContent.startsWith('Paste'))")
  await shows("document.querySelector('.editor-panel [aria-label^=\"A DOI\"]')")
  await write('A DOI, or BibTeX', '@book{lee2024, author = {Lee, Ann}, title = {On beans}, year = {2024}}')
  await click("document.querySelector('.work-form .is-primary')")
  await file('bibliography: ./references.bib')
  assert.match(readFileSync(resolve(folder, 'references.bib'), 'utf8'), /On beans/)
  await click("document.querySelector('[aria-label=\"Cite Lee 2024\"]')")
  await file('[@lee2024]')
  await page.press('Escape')
  await shows(`${slide}.querySelector('cite.citation').textContent === '(Lee, 2024)'`)
  await click(`${slide}.querySelector('cite.citation')`)
  await click("[...document.querySelectorAll('.object-panel[aria-label=Citation] .choice')].find(b => b.textContent.includes('In the sentence'))")
  await file(/ @lee2024\b/)
  await shows(`${slide}.querySelector('cite.citation').textContent === 'Lee (2024)'`)
  await picture('sources.png')

  // Code to try out on the slide, from its picture.
  await click("document.querySelector('.insert-tools [title=\"More to add\"]')")
  await click(tile('Code to run'))
  await file('```python live editable')
  // It runs on the slide, also what was typed right before; the talk stays as it is.
  await click("[...document.querySelectorAll('.object-panel .choice')].find(b => b.textContent === 'JavaScript')")
  await file('```javascript live editable')
  await fill('Code', 'const six = 6')
  await file('live editable\nconst six = 6\n```')
  await click(`${slide}.querySelector('.code-editable-container')`)
  await page.press('End')
  await page.type('; return six * 7')
  await click(`${slide}.querySelector('.code-btn--run')`)
  await shows(`${slide}.querySelector('.code-output').textContent.includes('42')`)
  await file('; return six * 7')
  assert.ok(!source().includes('42'), 'the output is not written into the talk')
  // A file takes the place of the code, in colors in the form too; what does not run is to read.
  await page.evaluate(`(() => { const drop = new DataTransfer(); drop.items.add(new File(['fn main() {}\\n'], 'main.rs')); document.querySelector('.object-panel .drop-place').dispatchEvent(new DragEvent('drop', { dataTransfer: drop, bubbles: true, cancelable: true })) })()`)
  await file('```rust\nfn main() {}\n```')
  await shows("document.querySelector('.object-panel .code-field .token.keyword').textContent === 'fn'")
  await click("[...document.querySelectorAll('.object-panel .choice')].find(b => b.textContent === 'To change and run')")
  await file('```python live editable')
  await click("[...document.querySelectorAll('.object-panel .choice')].find(b => b.textContent === 'To read')")
  await until('The code is only to read', () => !source().includes('live editable'))

  // A diagram: steps written on the slide and in the form beside it, then as
  // boxes that are dragged, sized and connected.
  await goTo(titles().indexOf('Plans') + 1)
  await click("document.querySelector('.insert-tools [title=\"More to add\"]')")
  await click(tile('Steps'))
  await file(':::diagram process\n- First\n- Second\n- Third\n:::')
  await shows("document.querySelector('.object-panel[aria-label=Diagram] [aria-label=\"Step 1\"]')")
  const part = words => `[...${slide}.querySelectorAll('.diagram-label')].find(e => e.textContent.trim() === ${JSON.stringify(words)})`
  await click(part('First'))
  await page.press('End')
  await page.type(' idea')
  await page.press('Enter')
  await page.type('Draft')
  await file('- First idea\n- Draft\n- Second')
  await shows("document.querySelector('.object-panel [aria-label=\"Step 2\"]').value === 'Draft'")
  await page.press('Enter')
  await page.type('On paper')
  await page.press('Tab')
  await file('- Draft\n  - On paper\n- Second')
  await fill('Text below it, step 1', 'What to say')
  await file('- First idea\n  - What to say\n- Draft')
  // The text that was open meanwhile is another one's: the press still opens this one.
  await click(part('Draft'))
  await shows(`${slide}.querySelector('[data-mdeck-editing]').textContent === 'Draft'`)
  await click("[...document.querySelectorAll('.object-panel .choice')].find(b => b.textContent === 'Filled')")
  await file('- Draft {accent}\n  - On paper')
  // The form follows the point whose text is open. One left empty goes, and the
  // press that leaves it opens the text it was meant for.
  const color = words => shows(`document.querySelector('.object-panel [aria-label="Color of the selected step"] [aria-checked=true]').textContent === ${JSON.stringify(words)}`)
  await click(part('First idea'))
  await color('Plain')
  await click(part('Draft'))
  await color('Filled')
  await click(part('First idea'))
  await page.press('End')
  await page.press('Enter')
  await shows(`${slide}.querySelector('[data-mdeck-editing]').hasAttribute('data-mdeck-empty')`)
  await click(part('Third'))
  await shows(`${slide}.querySelector('[data-mdeck-editing]').textContent === 'Third' && !${part('')}`)
  await file('- First idea\n  - What to say\n- Draft {accent}\n')
  await click(part('Draft'))
  await page.press('End')
  await page.type(' one')
  await file('- Draft one {accent}\n  - On paper')
  await click(tool('One by one'))
  await file(':::diagram process steps\n')
  await click(tool('One by one'))
  await file(':::diagram process\n')
  await picture('diagram-steps.png')
  const kind = words => `[...document.querySelectorAll('.object-panel[aria-label=Diagram] .choice')].find(b => b.textContent === ${JSON.stringify(words)})`
  for (const [words, id] of [['Timeline', 'timeline'], ['Cycle', 'cycle'], ['Tree', 'tree']]) { await click(kind(words)); await file(`:::diagram ${id}\n- First idea\n  - What to say\n- Draft one {accent}`); await picture(`diagram-${id}.png`) }
  await click(kind('Steps'))
  await file(':::diagram process\n')
  await click(kind('Boxes and arrows'))
  await file(/- First idea<br>What to say \{#a at=[\d.,]+ size=[\d.,]+\}\n[\s\S]*\n\na -> b\nb -> c\nc -> d\n:::/)

  const boxAt = index => `${slide}.querySelectorAll('.diagram-area > .diagram-item')[${index}]`
  const lineOf = id => source().split('\n').find(line => line.includes(`{#${id} `)), atOf = id => /at=([\d.]+),([\d.]+)/.exec(lineOf(id)).slice(1).map(Number)
  const before = atOf('b')
  await by(boxAt(1), 40, 90)
  await until('The box is moved', () => atOf('b')[1] > before[1] + 8 && atOf('b')[0] > before[0])
  await by(`${tools}.querySelector('.edge.is-xy')`, 30, 20)
  await until('The box is larger', () => Number(/size=([\d.]+)/.exec(lineOf('b'))[1]) > 18)
  // A press on the selected box opens its text; an arrow is drawn from its dot.
  await click(boxAt(1))
  await page.press('End')
  await page.type('!')
  await file(/- Draft one<br>On paper! \{#b /)
  await page.press('Escape')
  const [dotX, dotY] = await place(`${tools}.querySelector('.edge.is-arrow')`), [goalX, goalY] = await place(boxAt(3))
  await page.drag([[dotX, dotY], [dotX + 20, dotY + 30], [goalX - 20, goalY], [goalX, goalY]])
  await file('c -> d\nb -> d\n:::')
  await click(tool('An arrowhead at both ends'))
  await file('b <-> d')
  await click(tool('One arrowhead'))
  await file('b -> d')
  await click(tool('A dashed line'))
  await file('b -> d {dashed}')
  await click(tool('Words at the arrow'))
  await page.type('later')
  await page.press('Enter')
  await file('b -> d: later {dashed}')
  // A click elsewhere on the slide keeps the words, too.
  await click(tool('Words at the arrow'))
  await page.type('much later')
  await click(text('Plans'))
  await file('b -> d: much later {dashed}')
  await page.press('Escape')
  await picture('diagram-boxes.png')
  await click(boxAt(2))
  await click(tool('Then click the box'))
  await click(boxAt(0))
  await file('\nc -> a\n:::')
  // A box goes with its arrows, and one undo brings all of it back.
  await click(boxAt(2))
  await page.press('Delete')
  await until('The box is gone', () => !/^c -> |-> c$/m.test(source()) && !lineOf('c') && source().includes('b -> d: much later'))
  await page.press('z', ['Control'])
  await file('\nc -> a\n:::')

  // A chart on a full slide: it goes beside the text or to a slide of its own,
  // stays selected, and one undo puts it back.
  await goTo(titles().indexOf('No room') + 1)
  await click(button('Chart'))
  await shows("document.querySelector('.full-slide')?.textContent.includes('the chart does not fit on this slide')")
  await shows(button('Place it beside the text'))
  await picture('no-room.png')
  await click(button('Place it beside the text'))
  await file(/layout: split\n:::\n# No room\n\n:::slot left\n- Reason 1\n[^]*- Reason 8\n:::\n\n:::slot right\n<data show="bar">/)
  await shows("!document.querySelector('.full-slide') && document.querySelector('.object-panel')?.getAttribute('aria-label') === 'Chart'")
  await picture('beside.png')
  await click("document.querySelector('button[title^=\"Undo\"]')")
  await until('The chart is below the text again', () => !source().includes(':::slot left\n- Reason 1'))
  await click(button('Move the chart to a new slide'))
  await file(/- Reason 8\n+---\n# No room\n\n<data show="bar">/)
  await shows("document.querySelector('.slide-place').textContent.startsWith('11 of') && !document.querySelector('.full-slide') && document.querySelector('.object-panel')?.getAttribute('aria-label') === 'Chart'")
  await picture('new-slide.png')
  await goTo(titles().indexOf('Plans') + 1)

  // Drawing: the slide opens with the pen in hand, and is listed afterwards.
  await click(rail('Draw'))
  await click(button('Draw on this slide'))
  await shows("document.querySelector('.drawing-layer iframe').contentDocument.querySelector('deck-stage').inking")
  await page.drag([[500, 400], [560, 430], [620, 400]])
  await click(button('Done'))
  await shows("document.querySelector('.drawn')?.textContent.includes('1 stroke')")
  await picture('drawings.png')
  console.log(`Editing on the slide works in ${browser.name}.`)
} finally {
  await browser.close()
  server.kill()
  rmSync(folder, { recursive: true, force: true })
}
