import test from 'node:test'
import assert from 'node:assert/strict'
import { requestDrawing } from '../src/ai/drawing.js'
import { pickSeeing, seesPictures } from '../src/ai/models.js'
import { isThere, spotForNew, spotOfPicture } from '../src/ai/placeDrawing.js'
import { complete } from '../src/ai/providers.js'
import { Review } from '../src/ai/review.js'
import { cleanDrawing, drawingUrl } from '../src/ai/svg.js'
import { svgProblems } from '../src/build/svgCheck.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { looksLikePhoto } from '../src/editor/pictureForAi.js'
import { loadRegistry, manifestsOf } from '../src/extensions/discover.js'

const registry = loadRegistry('examples/showcase/slides.en.md')
const manifests = { layouts: manifestsOf(registry, 'layout'), themes: manifestsOf(registry, 'theme'), palettes: manifestsOf(registry, 'palette') }
const GOOD = '<svg viewBox="0 0 1200 600"><defs><marker id="tip" viewBox="0 0 10 10"><path d="M0 0 10 5 0 10z" fill="var(--ink, #222)"/></marker></defs><rect x="20" y="20" width="300" height="120" fill="var(--accent, #1f3fd1)"/><text x="170" y="90" font-size="30" fill="var(--on-accent, #fff)" text-anchor="middle">Sea &amp; sky</text><path d="M320 80h200" stroke="var(--ink)" stroke-width="4" marker-end="url(#tip)"/></svg>'

test('a drawing keeps what it needs and follows the theme', () => {
  const { svg, words, problems, remarks } = cleanDrawing(`\`\`\`svg\n<?xml version="1.0"?>\n<!-- made by an AI -->${GOOD}\n\`\`\``)
  assert.deepEqual([problems, remarks, words], [[], [], ['Sea & sky']])
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1200 600" width="1480" height="740" fill="var\(--ink, #222222\)"/)
  assert.match(svg, /stroke="var\(--ink, #222222\)" stroke-width="4" marker-end="url\(#tip\)"/, 'a missing fallback is added')
  assert.deepEqual(svgProblems(svg), [], 'mdeck check has nothing to say')
  assert.deepEqual(cleanDrawing(svg).svg, svg, 'cleaning it again changes nothing')
  // Styles say the same as attributes.
  assert.match(cleanDrawing('<svg viewBox="0 0 9 9"><path d="M0 0h9" style="stroke: var(--accent, red); fill:none"/></svg>').svg, /<path d="M0 0h9" stroke="var\(--accent, red\)" fill="none"\/>/)
})

test('nothing in a drawing can run or load', () => {
  const inside = body => cleanDrawing(`<svg viewBox="0 0 100 100"><rect width="9" height="9"/>${body}</svg>`)
  for (const body of ['<script>alert(1)</script>', '<foreignObject><img src="x" onerror="alert(1)"/></foreignObject>', '<image href="https://x.example/a.png"/>', '<use href="#a"/>', '<a href="javascript:alert(1)"><text>x</text></a>', '<animate attributeName="href" values="javascript:alert(1)"/>', '<set attributeName="onclick" to="alert(1)"/>',
    '<style>*{background:url(https://x.example)}</style>', '<iframe src="x"/>', '<svg onload="alert(1)"/>', '<img src=x onerror=alert(1)>', '<SCRIPT>alert(1)</SCRIPT>', '<svg:script>alert(1)</svg:script>']) {
    const { svg, problems } = inside(body)
    assert.equal(svg, null, body)
    assert.ok(problems.length, body)
  }
  // What can be left out is.
  for (const [body, gone] of [['<rect width="9" height="9" onclick="alert(1)" class="x"/>', /onclick|class/], ['<rect width="9" height="9" fill-opacity="url(https://x.example)"/>', /example/], ['<rect width="9" height="9" style="background:url(https://x.example);fill:var(--ink)"/>', /example|style/],
    ['<path d="M0 0" clip-path="url(https://x.example#a)"/>', /example/], ['<title>a<rect/></title>', /<title>a<rect/], ['<rect id="a&quot; onload=&quot;alert(1)" width="9" height="9"/>', /onload/]]) {
    const { svg, problems } = inside(body)
    assert.deepEqual(problems, [], body)
    assert.doesNotMatch(svg, gone)
  }
  // Text stays text, also where a page would read it as HTML.
  const { svg } = inside('<title>&lt;img src=x onerror=alert(1)&gt;</title><text>&#60;script&#62;</text>')
  assert.match(svg, /<title>&lt;img src=x onerror=alert\(1\)&gt;<\/title><text>&lt;script&gt;<\/text>/)
  assert.match(cleanDrawing('<!DOCTYPE svg [<!ENTITY a "b">]><svg viewBox="0 0 1 1"><rect/></svg>').problems[0], /not well-formed/)
})

test('what is wrong with a drawing is said', () => {
  const said = text => cleanDrawing(text).problems.join('; ')
  assert.match(said('<svg viewBox="0 0 9 9"><rect fill="#fff" width="9" height="9"/></svg>'), /Fixed colours.*fill="#fff"/)
  assert.match(said('<svg viewBox="0 0 9 9"><rect fill="var(--brand, #fff)" width="9" height="9"/></svg>'), /Fixed colours/)
  assert.match(said('<svg><rect width="9" height="9"/></svg>'), /viewBox/)
  assert.match(said('<svg viewBox="0 0 9 9"></svg>'), /empty/)
  assert.match(said('<svg viewBox="0 0 9 9"><g><rect width="9" height="9"/></svg>'), /<\/svg> closes nothing: <g> is open/)
  assert.match(said('<svg viewBox="0 0 9 9"><path d="M0 0" marker-end="url(#none)"/></svg>'), /url\(#none\)/)
  assert.match(said('Here is your drawing'), /one <svg>/)
  assert.match(said(`<svg viewBox="0 0 9 9">${'<g>'.repeat(60)}`), /too many parts/)
  assert.match(cleanDrawing(GOOD.replace('font-size="30"', 'font-size="9"')).remarks[0], /too small to read/)
})

// ─── Where it goes ────────────────────────────────────────────────────────

const deck = parseSlides(`---
theme: neue
lang: en
---

---
# Water

Some text

![The cycle](./img/cycle.png){width=60%}

:::notes
Secret
:::

---
:::meta
layout: image-text
props:
  image: ./img/old.jpg
:::
# Beside

Words

---
:::meta
layout: image-text
:::
# Empty

Words
`)
const PICTURE = '![The cycle](./img/cycle.png){width=60%}'
const spot = spotOfPicture({ slide: 0, region: 'body', start: deck.slides[0].regions.body.content.trim().indexOf(PICTURE), end: deck.slides[0].regions.body.content.trim().indexOf(PICTURE) + PICTURE.length, text: PICTURE }, 0)
const drawing = (source = GOOD, more = {}) => ({ kind: 'drawing', form: 'svg', name: 'water cycle', alt: 'Sea and sky', source, why: '', ...more })
const begin = () => { const review = new Review(deck, { manifests }); return { review, from: review.begin(deck) } }

test('a drawing takes the place of its picture', () => {
  const { review, from } = begin()
  assert.ok(isThere(deck, spot, './img/cycle.png') && !isThere(deck, spot, './img/other.png'))
  const item = review.add(from, drawing(), { spot })
  assert.deepEqual(item.problems, [])
  assert.ok(review.preview(deck, [item]).source.includes(`![The cycle](${drawingUrl(item.drawing.svg)}){width=60%}`), 'before it is a file it stands in the slide')
  assert.deepEqual(review.filesOf(item), [{ picture: 'water cycle.svg', text: item.drawing.svg }])
  item.path = './img/water-cycle.svg'
  const { source, done } = review.accept(deck, [item])
  assert.equal(done.length, 1)
  assert.equal(source, deck.source.replace('./img/cycle.png', './img/water-cycle.svg'))
  // Undo brings it back.
  review.follow(deck)
  assert.equal(review.state(item), 'open')
})

test('a drawing in a layout, and a new one', () => {
  const put = (slide, spot, change = drawing()) => {
    const { review, from } = begin()
    const item = Object.assign(review.add(from, change, { spot }), { path: './img/w.svg' })
    assert.deepEqual(item.problems, [])
    return parseSlides(review.accept(deck, [item]).source).slides[slide]
  }
  const { image, alt } = put(1, { slide: 1, prop: 'image', diagram: false }).meta.props
  assert.deepEqual([image, alt], ['./img/w.svg', 'Sea and sky'])
  // Into the layout's empty place; where that is taken, into the text.
  assert.deepEqual(spotForNew(deck, 2, null, manifests), { slide: 2, prop: 'image', diagram: false })
  assert.equal(put(2, spotForNew(deck, 2, null, manifests)).meta.props.image, './img/w.svg')
  const beside = put(1, spotForNew(deck, 1, null, manifests))
  assert.equal(beside.meta.props.image, './img/old.jpg')
  assert.match(beside.regions.body.content, /Words\n\n!\[Sea and sky\]\(\.\/img\/w\.svg\)/)
  assert.match(put(0, spotForNew(deck, 0, null, manifests)).regions.body.content, /!\[Sea and sky\]\(\.\/img\/w\.svg\)/)
  assert.match(put(0, spotForNew(deck, 0, { slide: 0, region: 'body', end: 12 }, manifests)).regions.body.content, /Some text\n\n!\[Sea and sky\]\(\.\/img\/w\.svg\)\n\n!\[The cycle\]/)
  // A diagram instead of a picture, where one can stand.
  const diagram = drawing(':::diagram cycle\n- Sea\n- Cloud\n- Rain\n:::', { form: 'diagram' })
  assert.match(put(0, spot, diagram).content, /Some text\n\n:::diagram cycle\n- Sea\n- Cloud\n- Rain\n:::/)
  const { review, from } = begin()
  assert.match(review.add(from, diagram, { spot: { slide: 1, prop: 'image', diagram: false } }).problems[0], /cannot stand/)
  assert.match(review.add(from, drawing(':::diagram cycle\n- <img src=x>\n:::', { form: 'diagram' }), { spot }).problems[0], /not a diagram/)
})

// ─── The request ──────────────────────────────────────────────────────────

const connection = { id: 'one', kind: 'openai', learned: {} }, model = { id: 'gpt-5.2' }
const say = (...changes) => JSON.stringify({ message: '', changes })
function told(answers) {
  const asked = []
  return { asked, send: async (request, { onText }) => { asked.push(request); const next = answers.shift(); if (next instanceof Error) throw next; onText(next); return { stop: 'done', model: 'served' } } }
}
const picture = { type: 'image/png', data: 'AAAA', alt: 'The cycle' }

test('the AI gets the picture and its slide, not the talk or the notes', async () => {
  const { send, asked } = told([say(drawing())])
  const { items: [item] } = await requestDrawing(send, { ...begin(), deck, connection, model, spot, picture, wish: 'in blue' })
  assert.deepEqual(item.problems, [])
  const [first, question] = asked[0].messages[0].content
  assert.deepEqual(first, { picture: { type: 'image/png', data: 'AAAA' } })
  assert.match(question, /# Water[^]*in blue/)
  assert.doesNotMatch(JSON.stringify(asked), /Beside|Secret/)
})

test('a drawing that does not work goes back once, and can be asked for differently', async () => {
  const bad = GOOD.replace('var(--accent, #1f3fd1)', 'red')
  const { send, asked } = told([say(drawing(bad)), say(drawing()), say(drawing(GOOD.replace('Sea', 'Lake')))])
  const { review } = begin()
  const { items: [item] } = await requestDrawing(send, { review, deck, connection, model, spot, picture })
  assert.match(asked[1].messages[0].content.at(-1), /Fixed colours/)
  assert.equal(review.open().length, 1)
  const { items: [other] } = await requestDrawing(send, { review, deck, connection, model, spot: item.spot, picture: item.picture, instead: item, wish: 'call it a lake' })
  assert.deepEqual(other.drawing.words, ['Lake & sky'])
  assert.deepEqual(review.open(), [other])
  assert.equal(asked[2].messages[0].content[0].picture.data, 'AAAA', 'the picture goes along again')
  // One that fails twice stays with what is wrong with it.
  const failed = await requestDrawing(told([say(drawing(bad)), say(drawing(bad))]).send, { ...begin(), deck, connection, model, spot, picture })
  assert.match(failed.items[0].problems[0], /Fixed colours/)
  assert.deepEqual((await requestDrawing(told([JSON.stringify({ message: 'This is a photo.', changes: [] })]).send, { ...begin(), deck, connection, model, spot, picture })).message, 'This is a photo.')
})

test('a model that cannot read pictures is found out and passed over', async () => {
  const refused = Object.assign(new Error('no'), { code: 'missing', status: 404, detail: 'No endpoints found that support image input' })
  await assert.rejects(requestDrawing(told([refused]).send, { ...begin(), deck, connection, model, spot, picture }), error => error.code === 'blind' && /cannot read pictures/.test(error.message))
  const large = Object.assign(new Error('large'), { code: 'refused', status: 400, detail: 'image exceeds 5 MB maximum' })
  await assert.rejects(requestDrawing(told([large]).send, { ...begin(), deck, connection, model, spot, picture }), /large/)
  const models = [{ id: 'gpt-5.2', sees: false }, { id: 'gpt-5.1', sees: true }, { id: 'gpt-oss-120b' }]
  assert.equal(seesPictures(models[2]), false)
  assert.equal(pickSeeing({ models: {} }, models, 'strong').model.id, 'gpt-5.1')
  assert.deepEqual(pickSeeing({ models: { strong: 'gpt-oss-120b' } }, models, 'strong'), { model: models[1], instead: 'gpt-oss-120b' })
  assert.deepEqual(pickSeeing({ models: {} }, [models[0]], 'strong'), { blind: true })
  assert.equal(pickSeeing({ models: {}, learned: { 'gpt-5.1': { sees: false } } }, models, 'strong').blind, true)
})

test('each service gets a picture in its own way', async () => {
  const messages = [{ role: 'user', content: [{ picture: { type: 'image/png', data: 'AAAA' } }, 'What is this?'] }]
  const sent = async (kind, stream) => {
    let body
    const fetch = async (url, options) => { body = JSON.parse(options.body); return new Response(stream, { headers: { 'Content-Type': kind === 'ollama' ? 'application/x-ndjson' : 'text/event-stream' } }) }
    await complete({ kind, name: 'X', address: 'http://localhost:1', key: 'k' }, { model: { id: 'm', output: 100 }, system: 's', messages, schema: {}, form: 'plain', fetch }).catch(() => {})
    return body.messages.at(-1)
  }
  assert.deepEqual((await sent('openai', 'data: [DONE]\n\n')).content, [{ type: 'text', text: 'What is this?' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }])
  const ollama = await sent('ollama', '{"done":true}\n')
  assert.deepEqual([ollama.content, ollama.images], ['What is this?', ['AAAA']])
  assert.deepEqual((await sent('anthropic', '')).content[0], { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } })
})

test('photos are told from drawings', () => {
  const image = paint => { const width = 160, height = 100, data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...paint(x, y), 255], (y * width + x) * 4); return { data, width, height } }
  let seed = 3
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 24 - 12
  assert.equal(looksLikePhoto(image((x, y) => [x * 1.5 + noise(), y * 2 + noise(), 128 + 100 * Math.sin(x / 9 + y / 7) + noise()])), true)
  assert.equal(looksLikePhoto(image((x, y) => x % 40 < 25 && y > 100 - x / 2 ? [30, 90, 200] : [255, 255, 255])), false)
})
