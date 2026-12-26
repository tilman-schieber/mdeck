// Diagrams: how they are written (core/diagram.js), drawn, checked and edited.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { marked } from 'marked'
import preact from '../src/build/preact.js'
import { asKind, diagramProblems, letterSize, placed, readArrow, readDiagram, routes, withBox, withoutBox, writeDiagram } from '../src/core/diagram.js'

const server = await createServer({ configFile: false, plugins: [preact()], server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom', logLevel: 'silent' })
after(() => server.close())
await server.ssrLoadModule('/src/runtime/markedSetup.js')
const { EMPTY, readBlocks, withMarks } = await server.ssrLoadModule('/src/editor/canvas/source.js')
const edits = await server.ssrLoadModule('/src/editor/canvas/edits.js')

const PLAN = ':::diagram process\n- Idea\n  - What it is about\n  - And for whom\n- Draft {accent}\n- Talk\n:::'
const GARDEN = ':::diagram boxes steps ratio=3\n- Sun {#sun at=5,20 size=22,50 ellipse accent}\n- Leaf {#leaf at=40,20 size=22,50}\n- 6 CO~2~ {#sugar at=75,20 size=22,50 round}\n\nsun -> leaf: light\nleaf <-> sugar {dashed elbow}\n:::'
const texts = html => [...html.matchAll(/class="diagram-label">(.*?)<\/div>/g)].map(([, text]) => text)

test('a diagram is read and written back as it was', () => {
  for (const text of [PLAN, GARDEN, ':::diagram tree\n- A\n  - B\n    - C {accent-2}\n:::', ':::diagram boxes\n- {#a at=1,2 size=10,20}\n- B {#b at=50.5,2 size=10,20 text}\n\na -- b\na <- b\n:::']) assert.equal(writeDiagram(readDiagram(text)), text)
  const plan = readDiagram(PLAN)
  assert.deepEqual([plan.kind, plan.steps, plan.items.length, plan.items[0].items.map(item => item.text), plan.items[1].color], ['process', false, 3, ['What it is about', 'And for whom'], 'accent'])
  // Other bullets, a text over two lines, and braces that are no settings.
  assert.equal(writeDiagram(readDiagram(':::diagram cycle\n1. One {not this}\n2. Two\n   more {accent}\n:::')), ':::diagram cycle\n- One {not this}\n- Two more {accent}\n:::')
  assert.equal(readDiagram(':::diagram\n- A\n:::'), null)
})

test('arrows: their ends, heads, words and lines', () => {
  assert.deepEqual(readArrow('sun -> green leaf: light: much {dashed}'), { from: 'sun', to: 'green leaf', start: false, end: true, label: 'light: much', dashed: true, elbow: false })
  for (const line of ['- a -> b', 'a->b', 'a -> b {blue}', 'plain words']) assert.equal(readArrow(line), null, line)
  const lines = routes({ ratio: 2, items: [{ text: 'A', items: [], id: 'a', at: [0, 0], size: [20, 40] }, { text: 'Bean', items: [], at: [60, 0], size: [20, 40] }], arrows: ['a -> bean', 'a -- 50,90', 'a -> nobody'].map(readArrow) })
  assert.equal(lines.length, 2)
  // From one edge to the other, a little apart from both.
  assert.deepEqual(lines[0].points, [[205, 100], [595, 100]])
  assert.deepEqual(lines[1].points[1], [500, 450])
})

test('boxes: a place for those without one, one more beside, one less with its arrows', () => {
  const rows = placed(Array.from({ length: 7 }, (_, i) => ({ text: `${i}`, items: [] })))
  for (const [i, a] of rows.entries()) for (const b of rows.slice(i + 1)) assert.ok(a.at[0] + a.size[0] <= b.at[0] || b.at[0] + b.size[0] <= a.at[0] || a.at[1] + a.size[1] <= b.at[1] || b.at[1] + b.size[1] <= a.at[1])
  const garden = readDiagram(GARDEN), more = withBox({ ...garden, items: garden.items.slice(0, 1), arrows: [] }, {}, 0)
  assert.equal(more.items.length, 2)
  assert.ok(more.items[1].at[0] >= 5 + 22 && more.items[1].id !== 'sun')
  assert.equal(withBox(garden, {}, 0).items.length, 4)
  const less = withoutBox(garden, 0)
  assert.deepEqual([less.items.length, less.arrows.map(({ from, to }) => [from, to])], [2, [['leaf', 'sugar']]])
  assert.ok(letterSize({ ratio: 2.4, items: [{ text: 'A word', items: [], size: [30, 40] }] }) > letterSize({ ratio: 2.4, items: [{ text: 'A very long text that goes on and on in a very small box', items: [], size: [12, 20] }] }))
})

test('another kind keeps the words and the order', () => {
  const plan = readDiagram(PLAN), boxes = asKind(plan, 'boxes')
  assert.deepEqual(boxes.items.map(item => item.text), ['Idea<br>What it is about<br>And for whom', 'Draft', 'Talk'])
  assert.deepEqual(boxes.arrows.map(({ from, to }) => `${from}${to}`), ['ab', 'bc'])
  assert.equal(boxes.items[1].color, 'accent')
  assert.equal(asKind(readDiagram(PLAN.replace('process', 'cycle')), 'boxes').arrows.length, 3)
  const tree = asKind(readDiagram(PLAN.replace('process', 'tree')), 'boxes')
  assert.deepEqual([tree.items.length, tree.arrows.map(({ from, to, end }) => `${from}${to}${end}`)], [5, ['abfalse', 'acfalse']])
  assert.ok(!/at=|#/.test(writeDiagram(asKind(boxes, 'process'))))
  assert.equal(asKind(plan, 'timeline').items[0].items.length, 2)
})

test('it is drawn with its texts, inline Markdown and all, and nothing of its settings', () => {
  const html = marked.parse(PLAN.replace('Talk', '**Talk** {now} `x`'))
  assert.match(html, /^<div class="diagram diagram-process">/)
  assert.deepEqual(texts(html), ['Idea', 'What it is about', 'And for whom', 'Draft', '<strong>Talk</strong> {now} <code>x</code>'])
  assert.match(html, /diagram-item is-accent/)
  const garden = marked.parse(GARDEN.replace('light', '<b>light</b>'))
  assert.equal([...garden.matchAll(/<g data-arrow=/g)].length, 2)
  assert.match(garden, /&lt;b&gt;light&lt;\/b&gt;/)
  assert.match(garden, /aria-label="Sun → Leaf: /)
  // One at a time: an arrow comes with the later of its boxes.
  assert.deepEqual([...garden.matchAll(/data-arrow="\d"[^>]*data-step="(\d)"/g)].map(([, step]) => step).slice(0, 2), ['2', '3'])
  for (const kind of ['timeline', 'cycle', 'tree']) assert.equal(texts(marked.parse(PLAN.replace('process', kind))).length, 5)
  assert.match(marked.parse(':::diagram\nText\n:::'), /callout/)
})

test('the check names what is wrong', () => {
  assert.deepEqual(diagramProblems('boxes', '- A\n- B\n\nA -> B'), [])
  assert.match(diagramProblems('flow', '- A')[0], /Unknown kind of diagram "flow"/)
  assert.match(diagramProblems('process', '')[0], /empty/)
  assert.match(diagramProblems('boxes', '- A {#a at=1,1}\n- B {#a at=50,1}\n\na -> c').join('\n'), /called #a[\s\S]*"c"/)
})

test('in the editor each text has its place, without its settings, and edits keep them', () => {
  const content = `# T\n\n${PLAN}\n\nAfter`, doc = readBlocks(content)
  assert.deepEqual(doc.blocks.map(block => block.kind), ['heading', 'diagram', 'item', 'item', 'item', 'item', 'item', 'paragraph'])
  const leaf = words => doc.leaves.find(leaf => leaf.text === words), draft = leaf('Draft')
  assert.equal(draft.tail, ' {accent}')
  assert.equal(content.slice(draft.start, draft.end), 'Draft')
  assert.equal(marked.parse(withMarks(content, doc, 'body')).replace(/<\/?mdeck-t\b[^>]*>| data-diagram-i="[^"]*"/g, ''), marked.parse(content))
  // Enter: the text is split, and the color stays with the first.
  assert.match(edits.splitBlock(content, doc, draft, 'Dra', 'ft').content, /- Dra \{accent\}\n- ft\n- Talk/)
  const added = edits.splitBlock(content, doc, draft, 'Draft', '').content
  assert.ok(added.includes(`- ${EMPTY}\n`))
  assert.equal(edits.withoutEmpty(added, readBlocks), content)
  // A new step comes after what is under this one, too.
  const under = ':::diagram process\n- First {accent}\n  - Below\n- Last\n:::', whole = readBlocks(under)
  assert.equal(edits.splitBlock(under, whole, whole.leaves.find(leaf => leaf.text === 'First'), 'First one', '').content, `:::diagram process\n- First one {accent}\n  - Below\n- ${EMPTY}\n- Last\n:::`)
  const diagram = doc.blocks[1], stepped = edits.toggleSteps(content, doc, doc.blocks[3]).content
  assert.equal(stepped, content.replace('process', 'process steps'))
  assert.ok(edits.isStepped(stepped, readBlocks(stepped), readBlocks(stepped).blocks[1]))
  assert.equal(edits.unwrap(content, diagram).content, '# T\n\n- Idea\n  - What it is about\n  - And for whom\n- Draft\n- Talk\n\nAfter')
  const garden = readBlocks(GARDEN)
  assert.deepEqual(garden.leaves.map(leaf => leaf.text), ['Sun', 'Leaf', '6 CO~2~'])
})
