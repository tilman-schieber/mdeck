import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSlides } from '../src/core/parseSlides.js'
import { insertSlide, moveSlide, replaceSlideSource } from '../src/core/editDeck.js'
import { loadRegistry, manifestsOf } from '../src/extensions/discover.js'
import { Review, followSlides, wordChanges, hidePictures, showPictures } from '../src/ai/review.js'
import { answerReader } from '../src/ai/schema.js'

const registry = loadRegistry('examples/showcase/slides.en.md')
const manifests = { layouts: manifestsOf(registry, 'layout'), themes: manifestsOf(registry, 'theme'), palettes: manifestsOf(registry, 'palette') }
const source = `---
theme: neue
---

---
# Our gardn

- Tomatoes need sun
- Beans grow fast

:::notes
Say hello.
:::

---
:::meta
id: tools
:::
# Tools go missing

They go misssing, and they go missing again.

---
# The end
`
const start = (text = source, options = {}) => { const deck = parseSlides(text); return { deck, review: new Review(deck, { manifests, ...options }) } }
const text = (slide, find, replace) => ({ kind: 'text', slide, find, replace, why: '' })
const slide = (number, body) => ({ kind: 'slide', slide: number, source: body, why: '' })
const fresh = (after, body) => ({ kind: 'new', after, source: body, why: '' })

test('changes are found in whatever order they are accepted', () => {
  const { deck, review } = start(readFileSync('examples/showcase/slides.en.md', 'utf8'))
  const from = review.begin(deck)
  const first = n => { const words = /^#+ (.+)$/m.exec(review.texts[n - 1])?.[1]; return words }
  const changes = [2, 5, 9].map(n => text(n, first(n), `Heading ${n}`))
    .concat([fresh(0, '# At the start'), fresh(3, '# A'), fresh(3, '# B'), fresh(27, '# Last'), { kind: 'remove', slide: 7, why: '' }, { kind: 'remove', slide: 3, why: '' }, { kind: 'text', slide: 12, find: first(12), replace: 'Twelve', why: '' }])
  const items = changes.map(change => review.add(from, change))
  for (const item of items) assert.deepEqual(item.problems, [], item.kind)
  const results = new Set()
  let seed = 7
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let round = 0; round < 40; round++) {
    const now = start(deck.source)
    const own = changes.map(change => now.review.add(now.review.begin(now.deck), change))
    let at = now.deck
    for (const item of own.map(item => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item)) {
      const { source: next, done } = now.review.accept(at, [item])
      assert.equal(done.length, 1)
      at = parseSlides(next)
    }
    results.add(at.source)
  }
  assert.equal(results.size, 1)
  assert.equal(parseSlides([...results][0]).slides.length, deck.slides.length + 2)
})

test('a change follows its slide through edits and is outdated once the slide itself changed', () => {
  const { deck, review } = start()
  const from = review.begin(deck)
  const typo = review.add(from, text(1, 'gardn', 'garden'))
  const rewrite = review.add(from, slide(3, '# Goodbye'))
  let now = parseSlides(insertSlide(deck, 0, '# Before').source)
  review.follow(now)
  assert.equal(review.slideOf(typo), 1)
  now = parseSlides(moveSlide(now, now.slides[3].id, 0).source)
  review.follow(now)
  assert.equal(review.slideOf(rewrite), 0)
  assert.equal(review.state(rewrite), 'open')
  now = parseSlides(replaceSlideSource(now, now.slides[0].id, '# The very end'))
  review.follow(now)
  assert.equal(review.state(rewrite), 'outdated')
  assert.equal(review.state(typo), 'open')
  const { source: next } = review.accept(now, [typo, rewrite])
  assert.match(next, /# Our garden\n/)
  assert.match(next, /# The very end/)
})

test('undo brings an accepted change back', () => {
  const { deck, review } = start()
  const item = review.add(review.begin(deck), fresh(1, '# New'))
  const after = parseSlides(review.accept(deck, [item]).source)
  assert.equal(review.state(item), 'accepted')
  review.follow(deck)
  assert.equal(review.state(item), 'open')
  review.follow(after)
  assert.equal(review.state(item), 'accepted')
})

test('what does not work is said, in words the AI can act on', () => {
  const { deck, review } = start()
  const from = review.begin(deck)
  const problems = change => review.add(from, change).problems.join(' ')
  assert.match(problems(text(2, 'go', 'went')), /occurs 3 times/)
  assert.match(problems(text(1, 'nowhere', 'x')), /is not on slide 1/)
  assert.match(problems(text(9, 'a', 'b')), /no slide 9; the talk has 3/)
  assert.match(problems(text(1, 'Tomatoes', 'x\n\n---\ny')), /split the slide/)
  assert.match(problems(slide(1, '# A\n\n---\n# B')), /not one slide/)
  assert.match(problems(fresh(1, '# A\n\n![x](img/none.png)')), /not a picture of this talk/)
  assert.match(problems(fresh(1, ':::meta\nlayout: nothing\n:::\n# A')), /nothing/)
  assert.match(problems({ kind: 'poem' }), /not a kind of change/)
  assert.match(problems({ kind: 'text', slide: 1, find: 'a' }), /"replace" is missing/)
})

test('a rewritten slide keeps its id and the notes the AI left out', () => {
  const { deck, review } = start()
  const from = review.begin(deck, { notes: false })
  assert.doesNotMatch(review.textFor(deck, 0, { notes: false }), /Say hello/)
  const [one, two] = [review.add(from, slide(1, '---\n# Garden\n---')), review.add(from, slide(2, '# Tools'))]
  const next = parseSlides(review.accept(deck, [one, two]).source)
  assert.equal(next.slides.length, 3)
  assert.equal(next.slides[0].meta.notes.trim(), 'Say hello.')
  assert.equal(next.slides[1].id, 'tools')
})

test('of several layouts one is taken, and a new one brings its file', () => {
  const { deck, review } = start()
  const from = review.begin(deck)
  const area = { name: '', align: 'left', valign: 'top', size: 100, background: 'none', text: '' }
  const areas = [{ ...area, kind: 'title', x: 6, y: 10, width: 88, height: 14 }, { ...area, kind: 'text', x: 6, y: 30, width: 40, height: 60 }, { ...area, kind: 'slot', name: 'aside', x: 54, y: 30, width: 40, height: 60 }]
  const layout = (title, body, list = []) => ({ kind: 'layout', slide: 3, title, source: body, areas: list, why: '' })
  const focus = review.add(from, layout('Big', ':::meta\nlayout: focus\n:::\n# The end'))
  const own = review.add(from, layout('Two texts', '# The end\n\nThanks\n\n:::slot aside\nBye\n:::', areas))
  assert.deepEqual([...focus.problems, ...own.problems], [])
  assert.deepEqual(review.filesOf(own).map(({ layout }) => layout), ['two-texts'])
  assert.match(review.filesOf(own)[0].text, /\[\[areas\]\]/)
  const next = parseSlides(review.accept(deck, [own]).source)
  assert.equal(next.slides[2].meta.layout, 'two-texts')
  assert.equal(review.state(focus), 'replaced')
})

test('an interactive part imports only what is there and is used on its slide', () => {
  const { deck, review } = start(source, { parts: ['Curve'] })
  const from = review.begin(deck)
  const part = (name, code, body) => review.add(from, { kind: 'interactive', name, code, slide: 0, after: 1, source: body, why: '' })
  const good = "import { useShared } from 'mdeck/component'\nexport default function Growth() { const [n] = useShared('n', 1); return <b>{n}</b> }"
  assert.deepEqual(part('Growth', good, '# Grow\n\n<growth />').problems, [])
  assert.match(part('Growth', good, '# Grow').problems[0], /does not use <growth \/>/)
  assert.match(part('Growth', `import x from 'd3'\n${good}`, '# Grow\n\n<growth />').problems[0], /imports "d3"/)
  assert.match(part('Growth', `${good}\nimport('http://x')`, '# Grow\n\n<growth />').problems[0], /while it runs/)
  assert.match(part('Table', good, '# Grow\n\n<table />').problems[0], /taken/)
  assert.match(part('Curve', good, '# Grow\n\n<curve />').problems[0], /already has a part/)
})

test('previews leave the review as it is', () => {
  const { deck, review } = start()
  const from = review.begin(deck)
  const items = [review.add(from, fresh(0, '# First')), review.add(from, text(1, 'gardn', 'garden'))]
  const { source: next, index } = review.preview(deck, items)
  assert.equal(parseSlides(next).slides.length, 4)
  assert.equal(index, 1)
  assert.deepEqual(items.map(item => review.state(item)), ['open', 'open'])
  assert.equal(review.keys.length, 3)
})

test('slides are followed by their text', () => {
  let n = 0
  const follow = (before, after) => followSlides(before.map((_, i) => `k${i}`), before, after, () => `new${n++}`)
  assert.deepEqual(follow(['a', 'b', 'c'], ['a', 'x', 'c']), ['k0', 'k1', 'k2'])
  assert.deepEqual(follow(['a', 'b', 'c'], ['c', 'a', 'b']), ['k2', 'k0', 'k1'])
  assert.deepEqual(follow(['a', 'b', 'c'], ['a', 'c']), ['k0', 'k2'])
  assert.deepEqual(follow(['a', 'b'], ['a', 'x', 'b']), ['k0', 'new0', 'k1'])
})

test('pictures in the text travel as short names', () => {
  const url = `data:image/png;base64,${'A'.repeat(400)}`
  const pictures = []
  const hidden = hidePictures(`![a](${url}) and ![b](${url})`, pictures)
  assert.equal(hidden, '![a](data:mdeck-picture-1) and ![b](data:mdeck-picture-1)')
  assert.equal(showPictures(hidden, pictures), `![a](${url}) and ![b](${url})`)
})

test('an answer is read change by change, however it is cut', () => {
  const whole = `Here:\n\`\`\`json\n${JSON.stringify({ message: 'Fixed "changes": [none]', changes: [text(1, 'a "]}', 'b\\'), fresh(1, '# {[')] })}\n\`\`\``
  for (const size of [1, 7, 1000]) {
    const got = []
    const reader = answerReader({ onChange: change => got.push(change) })
    for (let i = 0; i < whole.length; i += size) reader.add(whole.slice(i, i + size))
    assert.deepEqual(got.map(change => change.find ?? change.source), ['a "]}', '# {['])
    assert.deepEqual(reader.end(), { message: 'Fixed "changes": [none]', found: 2, whole: true })
  }
  const cut = answerReader({ onChange() {} })
  cut.add(whole.slice(0, -40))
  assert.equal(cut.end().whole, false)
  const bare = []
  const list = answerReader({ onChange: change => bare.push(change) })
  list.add(JSON.stringify([text(1, 'a', 'b')]))
  assert.equal(list.end().found, 1)
})

test('words that changed are told apart', () => {
  assert.deepEqual(wordChanges('Our gardn is big', 'Our garden is big'), [{ text: 'Our ', side: 'both' }, { text: 'gardn', side: 'old' }, { text: 'garden', side: 'new' }, { text: ' is big', side: 'both' }])
  const runs = wordChanges('one two three four', 'one 2 three 4')
  assert.equal(runs.filter(run => run.side !== 'new').map(run => run.text).join(''), 'one two three four')
  assert.equal(runs.filter(run => run.side !== 'old').map(run => run.text).join(''), 'one 2 three 4')
})

test('a slide that moves is named by the numbers the slides have now', () => {
  const { deck, review } = start()
  const item = review.add(review.begin(deck), { kind: 'move', slide: 3, after: 1, why: '' })
  assert.equal(review.afterOf(item), 1)
  review.follow(parseSlides(insertSlide(deck, 0, '# Before').source))
  assert.equal(review.afterOf(item), 2)
  assert.equal(review.slideOf(item), 3)
})

test('a shortened slide keeps its words as they were in its notes', () => {
  const { deck, review } = start(source.replace('- Tomatoes need', '![](a.png)\n\n- Tomatoes need').replace('# Our gardn', ':::meta\ncompact: 70\n:::\n# Our gardn'))
  const from = Object.assign(review.begin(deck, { notes: false }), { keepWords: true })
  const item = review.add(from, slide(1, ':::meta\ncompact: 70\n:::\n# Our garden\n\n- Sun\n- Beans'))
  assert.deepEqual(item.problems, [])
  const [first] = parseSlides(review.accept(deck, [item]).source).slides
  assert.equal(first.meta.compact, undefined)
  assert.equal(first.content.trim(), '# Our garden\n\n- Sun\n- Beans')
  assert.equal(first.meta.notes.trim(), 'Say hello.\n\n- Tomatoes need sun\n- Beans grow fast')
})
