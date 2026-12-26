// Has an AI propose changes in the editor and decides on them, in a real
// Chrome: in `mdeck edit` and in the browser-only editor, at the same time. The
// AI is a stand-in on this computer that speaks OpenAI's format, so the check
// needs no key and costs nothing.
//   npm run test:ai [-- screenshot-folder] [--drawings]
// With --drawings, only what it draws.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { NAVIGATED, launchChrome, serveDirectory } from '../src/build/chrome.js'
import { zipOf } from '../src/core/deckFiles.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [target] = process.argv.slice(2).filter(word => !word.startsWith('--'))
const pictures = target && resolve(target)
if (pictures) mkdirSync(pictures, { recursive: true })
const KEY = 'sk-stand-in-7'

const deck = `---
theme: neue
bibliography: refs.bib
meta:
  title: The garden
---

---
:::meta
layout: title
:::
# The garden

---
# What we learned

- Tomatos need sun
- Beans grow fast
- Tools go mising

---
# Last

\`\`\`js live
let found
try { found = Object.values(localStorage).join() } catch (error) { found = error.name }
console.log(6 * 7, found, await fetch('/__mdeck/ai/connections').then(answer => answer.text(), () => 'no answer'))
\`\`\`
`

const REFERENCES = '@book{doe2019,\n  author = {Doe, Jane},\n  title = {Beans and soil},\n  year = {2019},\n  publisher = {Garden Press}\n}\n'

// ─── The stand-in ─────────────────────────────────────────────────────────

const COUNTER = `import { useShared } from 'mdeck/component'
export default function BedPlanner({ start = '3' }) {
  const [beds, setBeds] = useShared('beds', Number(start))
  let secrets = 'nothing'
  try { secrets = Object.keys(localStorage).join() } catch {}
  return <div style={{ color: 'var(--ink)', fontSize: '40px' }}>
    <button class="more" style={{ width: '100%', height: 60 + 20 * beds, fontSize: '40px' }} onClick={() => setBeds(n => n + 1)}>{beds} beds feed {beds * 2} people</button>
    <p class="found">Found: {secrets}</p>
  </div>
}
`
const list = count => Array.from({ length: count }, (_, i) => `- Point ${i + 1} of what one has to know about beans`).join('\n')
// Words the stand-in knows in German; slide 1 loses its layout the first time.
const GERMAN = [['The garden', 'Der Garten'], ['What we learned', 'Was wir gelernt haben'], ['Beans grow fast', 'Bohnen wachsen schnell'], ['Beans, shorter', 'Bohnen, kurz'], ['They climb high', 'Sie klettern hoch'], ['They climb', 'Sie klettern'], ['How many beds?', 'Wie viele Beete?'], ['Last', 'Zuletzt'], ['Tools', 'Werkzeuge']]
const inGerman = text => GERMAN.reduce((now, [from, to]) => now.replaceAll(from, to), text)
function translated(question) {
  const [talk, listed] = [question, question.slice(question.lastIndexOf('The slides to give in German:'))]
  const again = question.includes('could not be used')
  const slides = new Map([...talk.slice(0, talk.indexOf('</talk>')).matchAll(/<slide number="(\d+)">\n([\s\S]*?)\n<\/slide>/g)].map(([, n, text]) => [Number(n), text]))
  const asked = again ? [1] : [...new Set([...listed.matchAll(/^Slide (\d+)(?: is|:)/gm)].map(([, n]) => Number(n)))]
  const changes = asked.map(n => ({ kind: 'translation', slide: n, same: false, source: `${inGerman(slides.get(n))}\n`.replace(n === 1 && !again && listed.includes('not in German yet') ? 'layout: title' : 'no layout', 'layout: focus'), why: 'Translated' }))
  if (!again && listed.includes('<texts number="0">')) changes.unshift({ kind: 'translation', slide: 0, same: false, source: 'meta.title: Der Garten', why: '' })
  return { message: '', changes }
}
// The water cycle: with a colour of its own and a script at first, which go back to the AI.
const WATER = (sea, field = 'var(--accent, #1f3fd1)') => `<svg viewBox="0 0 1200 600"><defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 10 5 0 10z" fill="var(--ink, #222)"/></marker></defs>
  <rect x="60" y="400" width="420" height="140" rx="16" fill="${field}"/><text x="270" y="482" font-size="36" text-anchor="middle" fill="var(--on-accent, #fff)">${sea}</text>
  <ellipse cx="840" cy="130" rx="240" ry="90" fill="var(--surface, #eef1fb)" stroke="var(--accent, #1f3fd1)" stroke-width="4"/><text x="840" y="142" font-size="36" text-anchor="middle" fill="var(--ink, #222)">Cloud</text>
  <path d="M270 390C300 220 420 140 580 130" fill="none" stroke="var(--ink, #222)" stroke-width="4" marker-end="url(#tip)"/><text x="230" y="220" font-size="30" text-anchor="middle" fill="var(--muted, #667)">evaporates, 90 %</text>
  <path d="M840 230C830 380 700 470 500 470" fill="none" stroke="var(--ink, #222)" stroke-width="4" marker-end="url(#tip)"/><text x="860" y="430" font-size="30" fill="var(--muted, #667)">rain</text></svg>`
const drawn = source => ({ message: '', changes: [{ kind: 'drawing', form: 'svg', name: 'water cycle', alt: 'Water rises from the sea and falls as rain', source, why: 'Drawn in the colors of your theme' }] })
function answerTo(question) {
  if (question.includes('It cannot be used as it is')) return drawn(WATER('Sea'))
  if (question.includes('You drew this')) return drawn(WATER('The sea'))
  if (question.includes('Redraw the picture')) return drawn(WATER('Sea', 'red').replace('</svg>', '<script>window.top.hacked = true</script></svg>'))
  if (question.includes('Draw what the person asks for')) return { message: '', changes: [{ kind: 'drawing', form: 'diagram', name: 'garden', alt: 'From seed to harvest', source: ':::diagram process\n- Seed\n- Plant {accent}\n- Harvest\n:::', why: 'Three steps' }] }
  if (question.includes('keeps this talk in several languages')) return translated(question)
  if (question.includes('Our gardn')) return { message: '', changes: [{ kind: 'text', slide: 1, find: 'gardn', replace: 'garden', why: 'Spelling' }] }
  if (question.includes('You proposed this change')) return { message: '', changes: [{ kind: 'new', after: 2, source: '# Beans, shorter\n\n- They climb\n', why: 'Shorter' }] }
  if (question.includes('Correct every mistake')) return { message: 'Two words were wrong.', changes: [
    { kind: 'text', slide: 2, find: 'Tomatos', replace: 'Tomatoes', why: 'Spelling' }, { kind: 'text', slide: 2, find: 'mising', replace: 'missing', why: 'Spelling' }] }
  if (question.includes('Shorten its text')) return { message: '', changes: [{ kind: 'slide', slide: 2, source: '# What we learned\n\n- Sun, beans, tools\n', why: 'Fewer words' }] }
  if (question.includes('three other arrangements')) return { message: '', changes: [
    { kind: 'layout', slide: 2, title: 'Two columns', source: ':::meta\nlayout: split\n:::\n# What we learned\n\n:::slot left\n- Tomatoes need sun\n- Beans grow fast\n:::\n\n:::slot right\n- Tools go missing\n:::\n', areas: [], why: 'Side by side' },
    { kind: 'layout', slide: 2, title: 'Heading aside', source: '# What we learned\n\n- Tomatoes need sun\n- Beans grow fast\n- Tools go missing\n', why: 'Room for the points', areas: [
      { kind: 'title', name: '', x: 6, y: 12, width: 34, height: 40, align: 'left', valign: 'top', size: 100, background: 'none', text: '' },
      { kind: 'text', name: '', x: 46, y: 12, width: 48, height: 76, align: 'left', valign: 'top', size: 100, background: 'none', text: '' }] }] }
  if (question.includes('interactive part as the person describes')) return { message: 'Try the button.', changes: [{ kind: 'interactive', name: 'BedPlanner', code: COUNTER, slide: 0, after: 3, source: '# How many beds?\n\n<bedplanner start="3" />\n', why: 'To try out' }] }
  // Far too long for one slide at first, then as it should be.
  if (question.includes('could not be used')) return { message: '', changes: [{ kind: 'new', after: 2, source: '# Beans\n\n- They climb\n- They feed the soil [@doe2019]\n', why: 'About beans' }] }
  return { message: 'A slide about beans.', changes: [{ kind: 'new', after: 2, source: `# Beans\n\n${list(24)}\n`, why: 'About beans' }] }
}
// What was asked, by which of the two editors.
const asked = { edit: [], browser: [] }
const service = createServer(async (request, response) => {
  // Only a page of the web asks first whether it may.
  response.setHeader('Access-Control-Allow-Origin', request.headers.origin ?? '*')
  response.setHeader('Access-Control-Allow-Headers', 'authorization, content-type')
  if (request.method === 'OPTIONS') return response.end()
  if (request.headers.authorization !== `Bearer ${KEY}`) { response.writeHead(401, { 'Content-Type': 'application/json' }); return response.end('{"error":{"message":"Wrong key"}}') }
  const [, who, path] = /^\/(edit|browser)\/v1\/(.*)$/.exec(request.url) ?? []
  if (path === 'models') { response.setHeader('Content-Type', 'application/json'); return response.end(JSON.stringify({ data: ['gpt-5.2', 'gpt-5-mini', 'text-embedding-3-small'].map(id => ({ id, object: 'model' })) })) }
  let body = ''
  for await (const piece of request) body += piece
  const { model, messages } = JSON.parse(body)
  const parts = [messages.at(-1).content].flat()
  const question = parts.map(part => part.text ?? (typeof part === 'string' ? part : '')).join('\n\n'), sent = parts.flatMap(part => part.image_url?.url ?? [])
  asked[who].push({ model, question, pictures: sent, origin: request.headers.origin ?? null })
  const text = JSON.stringify(answerTo(question))
  response.writeHead(200, { 'Content-Type': 'text/event-stream' })
  for (let at = 0; at < text.length; at += 200) { response.write(`data: ${JSON.stringify({ model, choices: [{ delta: { content: text.slice(at, at + 200) } }] })}\n\n`); await delay(5) }
  response.end(`data: ${JSON.stringify({ model, choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`)
})
const portOf = async server => { await new Promise(done => server.listen(0, '127.0.0.1', done)); return server.address().port }
const serviceAddress = `http://127.0.0.1:${await portOf(service)}`

// Where a part got to that does not show.
const PARTS = `(async () => {
  const shown = document.querySelector('.proposal-slide iframe')?.contentDocument
  const parts = [...shown?.querySelectorAll('.isolated-part') ?? []].map(part => [part.innerText, part.querySelector('iframe')?.style.cssText, !!part.closest('[data-deck-active]')])
  const start = performance.now(), script = await fetch('./__mdeck/ai/part.js').then(async answer => [answer.status, (await answer.text()).length, Math.round(performance.now() - start)], error => error.message)
  return JSON.stringify({ proposal: document.querySelector('.proposal')?.innerText, parts, script })
})()`

// ─── What a person does, the same in both ─────────────────────────────────

async function check(name, page, { address, source, files, secrets, inFile }) {
  // Chrome does not tell a frame of its own process of a sharper screen: those at the scale there is.
  const picture = async (what, scale = 2) => { if (pictures) writeFileSync(resolve(pictures, `${name}-${what}.png`), await page.screenshot({ width: 1440, height: 860, scale })) }
  const until = async (what, met) => {
    for (const end = Date.now() + 25000; Date.now() < end;) { if (await met()) return; await delay(50) }
    await picture('failed')
    throw new Error(`${name}: ${what} did not happen. The slides:\n${await source()}\nThe panel:\n${await page.evaluate("document.querySelector('.editor-panel')?.innerText")}\nOver the slide:\n${await page.evaluate(PARTS)}\nLast asked: ${asked[name].at(-1)?.question.slice(-400)}`)
  }
  // Opening another language loads the page anew.
  const shows = expression => until(expression, () => page.evaluate(`(() => { try { return !!(${expression}) } catch { return false } })()`).catch(error => { if (!NAVIGATED.test(error.message)) throw error }))
  const button = (words, within = 'document') => `[...${within}.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(words)} && b.offsetParent && !b.disabled)`
  const press = async (words, within) => { await shows(button(words, within)); await page.evaluate(`${button(words, within)}.click()`) }
  const type = async (selector, text) => { await shows(`document.querySelector(${JSON.stringify(selector)})`); await page.evaluate(`(() => { const field = document.querySelector(${JSON.stringify(selector)}); field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event('input', { bubbles: true })) })()`); await delay(30) }
  const cards = "[...document.querySelectorAll('.ai-change')]"
  const panel = "document.querySelector('.editor-panel')"
  const proposed = "document.querySelector('.proposal-slide:not([hidden]) iframe')?.contentDocument?.querySelector('[data-deck-active]')"
  const slide = "document.querySelector('.preview iframe[title=\"Slide preview\"]')?.contentDocument?.querySelector('[data-deck-active]')"
  const has = (...texts) => until(`The slides with ${JSON.stringify(texts)}`, async () => { const text = await source(); return texts.every(part => text.includes(part)) })

  const drawings = async () => {
    // A picture that was just added can be redrawn in the theme's colours. The AI
    // gets it only when asked; what it draws is cleaned, shown and then a file.
    // The page may have just loaded another language: a slide chosen before the preview is there shows, too.
    await shows("document.querySelector('.outline-item')")
    await page.evaluate("[...document.querySelectorAll('.outline-item')].at(-1).click()")
    await shows(`${slide}?.textContent.includes('Last')`)
    await page.evaluate("document.querySelector('[aria-label=\"Back to the slide\"]')?.click()")
    const sentBefore = asked[name].length
    await page.evaluate(`(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 300 }), draw = canvas.getContext('2d')
      draw.fillStyle = '#fff'; draw.fillRect(0, 0, 600, 300); draw.fillStyle = '#c33'; draw.fillRect(30, 200, 210, 70); draw.strokeStyle = '#333'; draw.lineWidth = 4; draw.beginPath(); draw.ellipse(420, 65, 120, 45, 0, 0, 7); draw.stroke(); draw.beginPath(); draw.moveTo(135, 195); draw.lineTo(290, 65); draw.moveTo(420, 115); draw.lineTo(250, 235); draw.stroke()
      draw.font = '20px sans-serif'; draw.fillStyle = '#fff'; draw.fillText('Sea', 115, 242); draw.fillStyle = '#333'; draw.fillText('Cloud', 392, 72); draw.fillText('evaporates, 90 %', 20, 110); draw.fillText('rain', 400, 190)
      const files = new DataTransfer(); files.items.add(new File([await new Promise(done => canvas.toBlob(done))], 'Water.png', { type: 'image/png' }))
      const input = document.querySelector('.insert-tools input[type=file]'); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    await has('![](./img/water.png)')
    await shows(button('Redraw with AI', panel))
    await picture('redraw-offer')
    await press('Redraw with AI', panel)
    await shows(button('Redraw', panel))
    assert.equal(asked[name].length, sentBefore, 'the picture is not sent before the person says so')
    await picture('redraw')
    await press('Redraw', panel)
    const drawing = `${proposed}?.querySelector('.themed-picture svg')`
    await shows(`${drawing}?.textContent.includes('evaporates') && ${button('Accept', "document.querySelector('.ai-changes')")} && !${button('Stop')}`)
    assert.match(asked[name].at(-2).pictures[0], /^data:image\/png;base64,/)
    assert.doesNotMatch(asked[name].at(-2).question, /What we learned/, 'the rest of the talk stays here')
    assert.match(asked[name].at(-1).question, /<script> is not possible[^]*Fixed colours/, 'what a drawing may not have goes back')
    assert.equal(await page.evaluate('window.hacked'), undefined)
    assert.ok(!(await source()).includes('<svg') && !(await source()).includes('data:image'), 'nothing changes before it is accepted')
    await shows(`${panel}.textContent.includes('Compare it with your picture') && ${panel}.querySelector('.redraw-original')?.naturalWidth === 600`)
    await picture('redrawn')
    await press('Change it…')
    await type('.ai-change form input', 'Write the sea')
    await press('Ask', "document.querySelector('.ai-change form')")
    await shows(`${drawing}?.textContent.includes('The sea') && !${button('Stop')}`)
    await press('Accept', "document.querySelector('.ai-changes')")
    await has('![Water rises from the sea and falls as rain](./img/water-cycle.svg)')
    assert.match(await inFile('img/water-cycle.svg'), /^<svg [^]*The sea/)
    assert.ok(await inFile('img/water.png'), 'the picture itself stays')
    const accent = "[...document.querySelector('.preview iframe[title=\"Slide preview\"]').contentDocument.querySelectorAll('[data-deck-active] .themed-picture svg rect')].map(rect => getComputedStyle(rect).fill)[0]"
    await shows(`${accent} && !['rgb(31, 63, 209)', 'rgb(255, 0, 0)'].includes(${accent})`)
    await picture('redrawn-accepted')

    // From a description, as a diagram that can be edited.
    await page.evaluate("document.querySelectorAll('.outline-item')[1].click()")
    await page.evaluate("document.querySelector('.insert-tools [title=\"More to add\"]').click()")
    await shows("[...document.querySelectorAll('.menu .is-tile')].some(tile => tile.textContent.includes('Drawing by AI'))")
    await page.evaluate("[...document.querySelectorAll('.menu .is-tile')].find(tile => tile.textContent.includes('Drawing by AI')).click()")
    await type('.ai-request textarea', 'From the seed to the harvest')
    await picture('draw')
    await press('Ask', "document.querySelector('.ai-request')")
    await shows(`${proposed}?.querySelector('.diagram') && ${button('Accept', "document.querySelector('.ai-changes')")} && !${button('Stop')}`)
    assert.deepEqual(asked[name].at(-1).pictures, [])
    await picture('drawn')
    await press('Accept', "document.querySelector('.ai-changes')")
    await has(':::diagram process\n- Seed\n- Plant {accent}\n- Harvest\n:::')
  }

  // A first connection; a wrong key is said at once, and never shown again.
  await shows(`${slide}?.textContent.includes('The garden')`)
  await page.evaluate("document.querySelector('[aria-label=\"Ask AI\"]').click()")
  await press('Another service', panel)
  await type('[name=address]', `${serviceAddress}/${name}/v1/`)
  await type('[name=key]', 'sk-wrong')
  await picture('connect')
  await press('Connect', panel)
  await shows(`${panel}.querySelector('[role=alert]')`)
  await type('[name=key]', KEY)
  await press('Connect', panel)
  await shows("document.querySelector('.ai-model select[aria-label=Model]')?.selectedOptions[0].textContent === 'Automatic: gpt-5.2'")
  assert.ok(!(await page.evaluate('document.documentElement.outerHTML')).includes(KEY), 'the page does not show the key')

  if (process.argv.includes('--drawings')) return drawings()

  // Spelling: one change for each word, by the quick model. One is accepted, one is not.
  await page.evaluate(`document.querySelectorAll('.outline-item')[1].click()`)
  await press('Fix spelling')
  await shows(`${cards}.length === 2 && ${button('Accept all')}`)
  assert.equal(asked[name].at(-1).model, 'gpt-5-mini', 'small work goes to the quick model')
  await shows(`${proposed}?.textContent.includes('Tomatoes need sun')`)
  await shows("document.querySelector('.proposal-slide iframe').contentWindow.CSS.highlights.get('mdeck-new')?.size === 1")
  assert.ok((await source()).includes('Tomatos'), 'nothing changes before it is accepted')
  await picture('spelling')
  await press('Before')
  await shows(`!${proposed} && ${slide}.textContent.includes('Tomatos')`)
  await press('Accept', `${cards}[0]`)
  await has('Tomatoes need sun', 'go mising')
  await shows(`${proposed}?.textContent.includes('go missing')`)
  await press('Reject', `${cards}[0]`)
  await shows(`!document.querySelector('.proposal') && ${panel}.textContent.includes('All decided')`)
  await press('Bring back')
  await press('Accept', "document.querySelector('.ai-changes')")
  await has('go missing')

  // Undo takes an accepted change back, which can then be accepted again.
  await page.evaluate("document.querySelector('[aria-label=Undo]').click()")
  await shows(`${button('Accept', "document.querySelector('.ai-changes')")}`)
  await press('Accept', "document.querySelector('.ai-changes')")
  await has('go missing')

  // Layouts: one of several, one of them new with its file.
  await press('Other layouts')
  await shows(`${panel}.textContent.includes('Pick one of the layouts for slide 2')`)
  await page.evaluate(`${cards}.find(card => card.textContent.includes('Heading aside')).querySelector('.ai-change-name').click()`)
  await shows(`${proposed}?.querySelectorAll('.slide-area').length === 2`)
  await picture('layout')
  await press('Accept', `${cards}.find(card => card.textContent.includes('Heading aside'))`)
  await has('layout: heading-aside')
  await shows(`${slide}?.querySelectorAll('.slide-area').length === 2`)
  await until('The file of the layout', async () => (await files())['extensions/heading-aside/extension.toml']?.includes('title'))

  // The list starts again, and so do the files of what is accepted from then on.
  if (await page.evaluate(`!!${button('Reject all')}`)) await press('Reject all')
  await press('Clear the list')

  // Shorter, with the words as they were in the notes; undone again.
  await press('Shorten')
  await shows(`${proposed}?.textContent.includes('Sun, beans, tools')`)
  await press('Accept', "document.querySelector('.ai-changes')")
  await has('- Sun, beans, tools')
  assert.match(await source(), /:::notes\n[^:]*Tomatoes need sun[^:]*:::/)
  await page.evaluate("document.querySelector('[aria-label=Undo]').click()")
  await until('Undo', async () => !(await source()).includes('Sun, beans, tools'))
  await press('Reject', "document.querySelector('.ai-changes')")
  await press('Clear the list')

  // A new slide that did not fit goes back once; then another version of it.
  await type('.ai-request textarea', 'A slide about beans')
  await press('Ask', "document.querySelector('.ai-request')")
  await shows(`${proposed}?.textContent.includes('They feed the soil')`)
  assert.match(asked[name].at(-1).question, /taller than its place|cut off/, 'what does not fit goes back to the AI')
  assert.match(asked[name].at(-1).question, /<sources>\n@doe2019: Doe\. 2019\. Beans and soil\. Garden Press\n<\/sources>/, 'the AI knows what can be cited')
  await shows(`/Doe,? 2019/.test(${proposed}?.querySelector('cite')?.textContent)`)
  await shows("document.querySelector('.slide-proposed')?.textContent.includes('Beans')")
  await shows(`${panel}.textContent.includes('Check the facts')`)
  await picture('new')
  // It has no number and is not the slide before it, which shows as it is when it is chosen.
  const list = `[...document.querySelectorAll('.outline-item')].map(item => item.querySelector('.num').textContent + (item.classList.contains('is-shown') ? '*' : '')).join(' ')`
  const chosen = "document.querySelector('.slide-proposed [aria-pressed=true]')"
  assert.equal(await page.evaluate(list), '1 2 3')
  await page.evaluate("document.querySelectorAll('.outline-item')[1].click()")
  await shows(`!document.querySelector('.proposal') && !${chosen} && ${list} === '1 2* 3' && ${slide}.textContent.includes('What we learned')`)
  await page.evaluate("document.querySelectorAll('.outline-item')[2].click()")
  await shows(`${list} === '1 2 3*' && ${slide}.textContent.includes('Last')`)
  await page.evaluate("document.querySelectorAll('.outline-item')[1].click()")
  await shows(`!document.querySelector('.proposal') && ${list} === '1 2* 3' && ${slide}.textContent.includes('What we learned')`)
  await page.evaluate("document.querySelector('.slide-proposed button').click()")
  await shows(`${chosen} && ${list} === '1 2 3' && ${proposed}?.textContent.includes('They feed the soil')`)
  // The arrow up goes to the slide before it, not past that.
  await page.evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }))")
  await shows(`!document.querySelector('.proposal') && ${list} === '1 2* 3'`)
  await page.evaluate("document.querySelector('.slide-proposed button').click()")
  await shows(`${proposed}?.textContent.includes('They feed the soil')`)
  await press('Change it…')
  await type('.ai-change form input', 'shorter')
  await press('Ask', "document.querySelector('.ai-change form')")
  await shows(`${proposed}?.textContent.includes('Beans, shorter')`)
  await press('Accept', "document.querySelector('.ai-changes')")
  await has('# Beans, shorter')

  // An interactive part, in a frame that knows nothing of this page until it is accepted.
  await press('Interactive part')
  await type('.ai-request textarea', 'How many beds feed how many people')
  await press('Ask', "document.querySelector('.ai-request')")
  await shows(`${proposed}?.querySelector('.isolated-part iframe')?.offsetHeight > 100`)
  assert.equal(await page.evaluate(`${proposed}.querySelector('.isolated-part iframe').contentDocument`), null, 'the code of a proposal has a page of its own')
  assert.ok(!Object.keys(await files()).some(file => file.startsWith('components/')), 'its file is only written once it is accepted')
  await shows(`${button('Accept', "document.querySelector('.ai-changes')")} && !${button('Stop')}`)
  await picture('interactive', 1)
  // It can be tried out there.
  const height = `${proposed}.querySelector('.isolated-part iframe').offsetHeight`, before = await page.evaluate(height)
  const { x, y } = await page.evaluate(`(() => { const outer = document.querySelector('.proposal-slide iframe'), part = ${proposed}.querySelector('.isolated-part iframe').getBoundingClientRect(), box = outer.getBoundingClientRect(), scale = box.width / outer.offsetWidth; return { x: box.left + (part.left + part.width / 2) * scale, y: box.top + (part.top + 15) * scale } })()`)
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 })
  await shows(`${height} > ${before}`)
  await press('Accept', "document.querySelector('.ai-changes')")
  await has('<bedplanner start="3" />')
  await until('The file of the part', async () => (await files())['components/BedPlanner.jsx']?.includes('useShared'))
  await shows(name === 'edit' ? `${slide}?.querySelector('.more')?.textContent === '3 beds feed 6 people'` : `${slide}?.querySelector('.isolated-part iframe')?.offsetHeight > 100`)
  await picture('accepted', 1)

  // The key is where the person was told, and in no file of the talk.
  assert.ok((await secrets()).includes(KEY), 'the key is kept')
  assert.ok(!JSON.stringify(await files()).includes(KEY), 'the key is in no file of the talk')
  // In a narrow window the slide stays beside the changes.
  await page.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 700, deviceScaleFactor: 1, mobile: false })
  await shows("document.querySelector('.is-narrow.is-closed')")
  await page.evaluate("document.querySelector('[aria-label^=\"Ask AI\"]').click()")
  await shows("document.querySelector('.is-reviewing') && !document.querySelector('.slide-list').offsetParent")

  await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 860, deviceScaleFactor: 1, mobile: false })

  // Another language: a copy that the AI translates slide by slide, as
  // proposals. What has to stay the same goes back to it once.
  const menuItem = words => `[...document.querySelectorAll('.menu [role=menuitem]')].find(item => item.textContent.includes(${JSON.stringify(words)}))`
  const languageMenu = async words => { await shows("document.querySelector('.language-menu')"); await page.evaluate("document.querySelector('.language-menu').click()"); await shows(menuItem(words)) }
  const pick = async words => { await languageMenu(words); await page.evaluate(`${menuItem(words)}.click()`) }
  if (await page.evaluate(`!!${button('Reject all')}`)) await press('Reject all')
  const english = await source()
  await pick('Add a language')
  await page.evaluate("(() => { const field = document.querySelector('.language-form select[name=lang]'); field.value = 'de'; field.dispatchEvent(new Event('change', { bubbles: true })) })()")
  await type('.language-form textarea', 'Say du')
  await picture('add-language')
  await press('Translate with AI')
  const german = "document.querySelector('.language-menu')?.textContent.includes('Deutsch')"
  await shows(`${german} && ${button('Accept all')} && !${button('Stop')}`)
  assert.match(asked[name].at(-1).question, /The layout must stay as they are/, 'a translation that changes the layout goes back')
  assert.match(asked[name].at(-1).question, /Say du/)
  assert.ok((await inFile('slides.de.md')).includes('# The garden'), 'the new language is a copy until its slides are accepted')
  await shows("[...document.querySelectorAll('.ai-change-name')].some(name => name.textContent === 'Slide 1: translated')")
  await picture('translated')
  await press('Accept all')
  await until('The German slides', async () => { const text = await inFile('slides.de.md'); return text.includes('# Der Garten') && text.includes('title: Der Garten') && text.includes('Bohnen wachsen schnell') && text.includes('lang: de') })
  await until('The record', async () => { const { slides } = JSON.parse(await inFile('slides.languages.json')); return slides.every(row => row.de[1] === row.en[1]) })
  assert.equal((await inFile('slides.md')).replace('lang: en\n', ''), english, 'the English slides stay as they are')
  await languageMenu('up to date')
  await picture('languages')

  // A change in one language is brought into the other, and only that.
  await page.evaluate(`${menuItem('English')}.click()`)
  await shows(`document.querySelector('.language-menu')?.textContent.includes('English') && ${slide}`)
  await page.evaluate("[...document.querySelectorAll('.outline-item')].find(item => item.textContent.includes('shorter') || item.innerText.includes('shorter'))?.click() ?? document.querySelectorAll('.outline-item')[2].click()")
  await page.evaluate("if (!document.querySelector('.panel-scroll textarea[aria-label=\"Slide as Markdown\"]')) window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', metaKey: true, ctrlKey: true, bubbles: true }))")
  await shows("document.querySelector('.panel-scroll textarea')?.value.includes('They climb')")
  await page.evaluate("(() => { const area = document.querySelector('.panel-scroll textarea'); area.value = area.value.replace('They climb', 'They climb high'); area.dispatchEvent(new Event('input', { bubbles: true })) })()")
  await shows("document.querySelector('.editor-status').classList.contains('is-saved')")
  await languageMenu('Update German from English')
  assert.match(await page.evaluate(`${menuItem('Deutsch')}.textContent`), /behind: 1 slide changed here/)
  await picture('behind')
  await page.evaluate(`${menuItem('Update German from English')}.click()`)
  await shows(`${german} && ${cards}.length === 1 && ${button('Accept', "document.querySelector('.ai-changes')")} && !${button('Stop')}`)
  assert.match(asked[name].at(-1).question, /<new_lines>\n- They climb high\n<\/new_lines>/)
  await picture('update')
  await press('Accept', "document.querySelector('.ai-changes')")
  await until('The change in German', async () => (await inFile('slides.de.md')).includes('Sie klettern hoch'))
  await languageMenu('up to date')
  await page.evaluate(`${menuItem('English')}.click()`)
  await shows(`document.querySelector('.language-menu')?.textContent.includes('English') && ${slide}`)

  await drawings()

  // Code on a slide runs, but reaches neither the key nor what asks for it.
  await page.send('Page.navigate', { url: new URL('./?view=deck#5', address).href })
  await page.waitFor("!!document.querySelector('[data-deck-active] .code-btn--run')")
  await page.evaluate("document.querySelector('[data-deck-active] .code-btn--run').click()")
  await page.waitFor("!!document.querySelector('[data-deck-active] .code-output')")
  assert.equal(await page.evaluate("document.querySelector('[data-deck-active] .code-output').textContent.trim()"), '42 SecurityError no answer')
}

// ─── Where they do it ─────────────────────────────────────────────────────

const folder = mkdtempSync(resolve(tmpdir(), 'mdeck-ai-'))
const read = dir => name => { const file = resolve(dir, name); return existsSync(file) ? readFileSync(file, 'utf8') : undefined }

async function inEdit(browser) {
  const talk = resolve(folder, 'talk'), home = resolve(folder, 'home')
  mkdirSync(talk); mkdirSync(home)
  writeFileSync(resolve(talk, 'slides.md'), deck)
  writeFileSync(resolve(talk, 'refs.bib'), REFERENCES)
  const probe = createServer(), port = await portOf(probe)
  await new Promise(done => probe.close(done))
  const editor = spawn(process.execPath, [resolve(root, 'bin/mdeck.js'), 'edit', resolve(talk, 'slides.md'), '--port', String(port), '--no-open'], { cwd: talk, env: { ...process.env, NODE_ENV: 'development', MDECK_HOME: home }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  for (const stream of [editor.stdout, editor.stderr]) stream.on('data', data => { log += data })
  try {
    const address = `http://127.0.0.1:${port}/editor.html`
    for (let i = 0; !await fetch(address).then(response => response.ok, () => false); i++) { if (i > 150) throw new Error(`mdeck edit did not start:\n${log}`); await delay(200) }
    const page = await browser.open(address)
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 860, deviceScaleFactor: 1, mobile: false })
    const file = read(talk)
    await check('edit', page, { address, source: async () => file('slides.md'), inFile: async path => file(path) ?? '',
      files: async () => Object.fromEntries(['components/BedPlanner.jsx', 'extensions/heading-aside/extension.toml'].flatMap(path => file(path) === undefined ? [] : [[path, file(path)]])),
      secrets: async () => read(home)('ai-connections.json') ?? '' })
  } catch (error) { console.error(`mdeck edit said:\n${log}`); throw error } finally { editor.kill() }
}

async function inBrowser(browser) {
  const dist = resolve(folder, 'dist')
  await build({ configFile: resolve(root, 'browser/vite.config.js'), mode: 'production', logLevel: 'error', build: { outDir: dist } })
  const files = serveDirectory(dist)
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost')
    request.url = url.pathname.replace(/\/$/, '/index.html') + url.search
    files.emit('request', request, response)
  })
  const address = `http://127.0.0.1:${await portOf(server)}/`
  try {
    const page = await browser.open(`${address}editor.html`)
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 860, deviceScaleFactor: 1, mobile: false })
    await page.waitFor("!!document.querySelector('.talk-menu') && !!document.querySelector('input.deck-file')")
    const zip = Buffer.from(zipOf({ 'talk/slides.md': new TextEncoder().encode(deck), 'talk/refs.bib': new TextEncoder().encode(REFERENCES) })).toString('base64')
    await page.evaluate(`(() => { window.__before = true; const bytes = Uint8Array.from(atob(${JSON.stringify(zip)}), c => c.charCodeAt(0)); const files = new DataTransfer(); files.items.add(new File([bytes], 'talk.zip')); const input = document.querySelector('input.deck-file'); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true })) })()`)
    await page.waitFor("!window.__before && !!document.querySelector('.editor-topbar')")
    const kept = "JSON.stringify(localStorage)"
    await check('browser', page, { address,
      source: () => page.evaluate("JSON.parse(localStorage.getItem('mdeck-browser-deck')).source"),
      inFile: path => page.evaluate(`(async () => { const deck = JSON.parse(localStorage.getItem('mdeck-browser-deck')); if (deck.file === ${JSON.stringify(path)}) return deck.source; return (await (await caches.open('mdeck-browser-files:' + deck.id)).match(new URL(${JSON.stringify(path)}, document.baseURI)))?.text() ?? '' })()`),
      files: () => page.evaluate("(async () => { const found = {}; for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) { const path = decodeURIComponent(new URL(request.url).pathname).slice(1); if (/^(components|extensions)/.test(path)) found[path] = await (await (await caches.open(name)).match(request)).text() } return found })()"),
      secrets: () => page.evaluate(kept) })
  } finally { server.close() }
}

const browsers = await Promise.all([launchChrome({ dir: folder, timeout: 45000 }), launchChrome({ dir: folder, timeout: 45000 })])
try {
  const ended = await Promise.allSettled([inEdit(browsers[0]), inBrowser(browsers[1])])
  const failed = ended.filter(({ status }) => status === 'rejected')
  for (const { reason } of failed) console.error(reason)
  if (failed.length) process.exitCode = 1
  else console.log('Changes by an AI are proposed, looked at and decided on, in mdeck edit and in the browser-only editor.')
} finally {
  await Promise.all(browsers.map(browser => browser.close()))
  service.close()
  rmSync(folder, { recursive: true, force: true })
}
