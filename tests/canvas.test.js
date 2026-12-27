// Editing on the slide (src/editor/canvas): where things are in a slide's
// Markdown, and that a change leaves everything else as it was written.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { marked } from 'marked'
import preact from '../src/build/preact.js'
import { slidesPlugin } from '../src/build/slidesPlugin.js'
import { parseSlides } from '../src/core/parseSlides.js'
import * as objects from '../src/editor/objects.js'

// With the Markdown extensions of the slides, which need Vite.
const server = await createServer({ configFile: false, plugins: [preact(), slidesPlugin('docs/site/examples/custom-layouts/slides.md')], server: { middlewareMode: true, hmr: { server: createHttpServer() } }, optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: mkdtempSync(resolve(tmpdir(), 'mdeck-vite-cache-')), appType: 'custom' })
after(() => server.close())
await server.ssrLoadModule('/src/runtime/markedSetup.js')
const [{ EMPTY, readBlocks, withMarks }, inline, edits, model] = await Promise.all(['canvas/source.js', 'canvas/inline.js', 'canvas/edits.js', 'model.js'].map(file => server.ssrLoadModule(`/src/editor/${file}`)))
const { readInline, writeInline, toggleMark, setLink, plainText } = inline
const opaque = new Set(['poll', 'data', 'scale', 'qrcode', 'videoplayer', 'svg', 'table'])
const read = text => readBlocks(text, { opaque })
const kinds = text => read(text).blocks.map(block => block.kind)
const at = (content, words) => {
  const doc = read(content)
  const leaf = doc.leaves.find(leaf => leaf.text.includes(words))
  return { doc, leaf, block: doc.blocks[leaf.block] }
}
const change = (content, words, edit) => { const { doc, leaf, block } = at(content, words); return edit(content, doc, block, leaf)?.content }

const examples = ['examples/blue-sky', 'examples/showcase', 'docs/site/examples/custom-layouts', 'tests/fixtures/project-update', 'tests/fixtures/python'].flatMap(name => {
  const folder = new URL(`../${name}/`, import.meta.url)
  return readdirSync(folder).filter(file => file.endsWith('.md') && file !== 'README.md').map(file => [`${name}/${file}`, readFileSync(new URL(file, folder), 'utf8')])
})
const regions = examples.flatMap(([name, source]) => parseSlides(source).slides.flatMap(slide => Object.entries(slide.regions).map(([region, { content }]) => [`${name} ${slide.id} ${region}`, content.replace(/\r\n?/g, '\n')])))

test('every text of the examples is found where it is and is written as it was', () => {
  assert.ok(regions.length > 30)
  for (const [name, content] of regions) {
    for (const leaf of read(content).leaves) {
      assert.equal(content.slice(leaf.start, leaf.end), leaf.text, name)
      if (leaf.kind !== 'pictures') assert.equal(writeInline(readInline(leaf.text), leaf.kind), leaf.text.trim(), name)
    }
  }
})

test('the marks around texts change nothing of what is drawn', () => {
  for (const [name, content] of regions) {
    const drawn = marked.parse(withMarks(content, read(content), 'body')).replace(/<\/?mdeck-t[^>]*>/g, '').replace(/ data-(?:mdeck|diagram)-i="[^"]*"/g, '')
    assert.equal(drawn, marked.parse(content).replace(/<codeblock lang="">/g, '<codeblock lang="text">'), name)
  }
})

test('blocks: lists, boxes, columns, components, code, footnotes', () => {
  assert.deepEqual(kinds('# A\n\n- one\n  - two\n- three\n\nText[^1]\n\n[^1]: Note'), ['heading', 'list', 'item', 'item', 'item', 'paragraph', 'footnote'])
  assert.deepEqual(kinds(':::tip\nText\n:::\n\n:::columns\nA\n+++\n- B\n:::'), ['callout', 'paragraph', 'columns', 'paragraph', 'list', 'item'])
  assert.deepEqual(kinds('<poll room="a">\n\n- Yes\n- No\n\n</poll>\n\n```js\n# no\n```\n\n$$\nx\n$$'), ['component', 'code', 'blockKatex'])
})

test('what is typed shows as it is typed, whatever Markdown would make of it', () => {
  for (const text of ['2 * 3 * 4', 'a*b*c', '<b>', '&amp;', '# no heading', '- no list', '1. no list', 'snake_case_name', 'C:\\*dir', 'a | b', '~~x~~', '> x', ':::note']) {
    const written = writeInline([...text].map(char => ({ char, marks: [] })))
    assert.equal(plainText(readInline(written)), text, written)
    assert.deepEqual(kinds(written), ['paragraph'], written)
  }
  assert.equal(writeInline([...'a | b'].map(char => ({ char, marks: [] })), 'cell'), 'a \\| b')
})

test('bold, emphasis and links go around the words alone', () => {
  const cells = readInline('Bring good boots')
  assert.equal(writeInline(toggleMark(cells, 5, 11, { type: 'strong', key: '**' })), 'Bring **good** boots')
  const bold = readInline('Bring **good** boots')
  assert.equal(writeInline(toggleMark(bold, 6, 10, { type: 'strong', key: '**' })), 'Bring good boots')
  assert.equal(writeInline(setLink(cells, 6, 10, 'https://example.org')), 'Bring [good](https://example.org) boots')
  assert.equal(writeInline(setLink(readInline('A [b](x) c'), 2, 3, '')), 'A b c')
  assert.equal(writeInline(readInline('Cool [@smith2020, p. 3] and $x^2$[^1]')), 'Cool [@smith2020, p. 3] and $x^2$[^1]')
})

test('blocks move, are copied and removed, and the rest stays', () => {
  const list = '# T\n\n- one\n- two\n  - under two\n- three\n\nEnd'
  assert.equal(change(list, 'two', (c, d, b) => edits.moveBlock(c, d, b, -1)), '# T\n\n- two\n  - under two\n- one\n- three\n\nEnd')
  assert.equal(change(list, 'three', (c, d, b) => edits.moveBlock(c, d, b, -1)), '# T\n\n- one\n- three\n- two\n  - under two\n\nEnd')
  assert.equal(change(list, 'End', (c, d, b) => edits.moveBlock(c, d, b, -1)), '# T\n\nEnd\n\n- one\n- two\n  - under two\n- three')
  assert.equal(change(list, 'one', (c, d, b) => edits.removeBlock(c, d, b)), '# T\n\n- two\n  - under two\n- three\n\nEnd')
  assert.equal(change(list, 'one', (c, d, b) => edits.duplicateBlock(c, d, b)), list.replace('- one\n', '- one\n- one\n'))
  assert.equal(change('- only', 'only', (c, d, b) => edits.removeBlock(c, d, b)), '')
})

test('Enter splits a text, Backspace joins it, Tab makes a point of a point', () => {
  assert.equal(change('- one two\n- x', 'one', (c, d, b, l) => edits.splitBlock(c, d, l, 'one', 'two')), '- one\n- two\n- x')
  assert.equal(change('1. a\n2. b', 'b', (c, d, b, l) => edits.splitBlock(c, d, l, 'b', '')), `1. a\n2. b\n3. ${EMPTY}`)
  assert.equal(change('# Title', 'Title', (c, d, b, l) => edits.splitBlock(c, d, l, 'Ti', 'tle')), '# Ti\n\ntle')
  assert.equal(change('One\n\nTwo', 'Two', (c, d, b, l) => edits.joinBlock(c, d, l, 'Two', 3)), 'OneTwo')
  assert.equal(change('- a\n- b', 'b', (c, d, b) => edits.indentItem(c, d, b)), '- a\n  - b')
  assert.equal(change('- a\n  - b', 'b', (c, d, b) => edits.outdentItem(c, d, b)), '- a\n- b')
  assert.equal(edits.withoutEmpty(`# T\n\n- a\n- ${EMPTY}\n\n${EMPTY}`, read), '# T\n\n- a')
})

test('numbered lists: Tab and Shift+Tab keep them lists, with their numbers in order', () => {
  const step = (content, words, edit) => { const { doc, leaf, block } = at(content, words); const result = edit(content, doc, block, leaf); return result && edits.renumber(result, read, doc) }
  const tab = (content, words) => step(content, words, edits.indentItem), back = (content, words) => step(content, words, edits.outdentItem)
  // Below a text, only a list that starts at 1 is one.
  const { content, at: place } = tab('1. a\n2. b\n3. c', 'b')
  assert.equal(content, '1. a\n   1. b\n2. c')
  assert.equal(content.slice(place), 'b\n2. c')
  assert.equal(tab(content, 'c').content, '1. a\n   1. b\n   2. c')
  assert.equal(tab('1. a\n   1. b\n   2. c', 'c').content, '1. a\n   1. b\n      1. c')
  assert.equal(tab('1. a\n2. b', 'a'), null)
  assert.equal(back('1. a\n   1. b\n   2. c\n   3. d\n2. e', 'c').content, '1. a\n   1. b\n2. c\n   1. d\n3. e')
  // Under the points that are there, however far those are indented.
  assert.equal(tab('- a\n    - b\n- c\n  more', 'c').content, '- a\n    - b\n    - c\n      more')
  assert.equal(tab('- a\n  1. b\n- c', 'c').content, '- a\n  1. b\n  2. c')
  // A number with two digits takes what is under it along.
  const nine = Array.from({ length: 9 }, (_, i) => `${i + 1}. p${i + 1}`).join('\n')
  const ten = back(`${nine}\n   1. x\n      - y\n   2. z`, 'x')
  assert.equal(ten.content, `${nine}\n10. x\n    - y\n    1. z`)
  assert.equal(ten.content.slice(ten.at), 'x\n    - y\n    1. z')
  assert.equal(step(`${nine}\n   - y`, 'p9', (c, d, b, l) => edits.splitBlock(c, d, l, 'p9', 'q')).content, `${nine}\n10. q\n    - y`)
  // Moved to the front or removed there, the list still starts where it did.
  assert.equal(step('1. a\n2. b\n3. c', 'b', (c, d, b) => edits.moveBlock(c, d, b, -1)).content, '1. b\n2. a\n3. c')
  assert.equal(step('4. a\n5. b\n6. c', 'a', edits.removeBlock).content, '4. b\n5. c')
  assert.equal(step('1. a\n1. b\n1. c\n1. d', 'd', edits.removeBlock).content, '1. a\n1. b\n1. c')
})

test('code can be edited wherever it stands: in a list, a quotation, or indented', () => {
  const codeIn = content => {
    const block = read(content).blocks.find(block => block.kind === 'code')
    const parts = objects.readCode(objects.plainCode(content.slice(block.start, block.end), block))
    const text = objects.placeCode(objects.writeCode({ ...parts, code: `${parts.code}\n\n  z` }), block.prefix)
    return [parts.code, content.slice(0, block.start) + text + content.slice(block.end), !!block.within]
  }
  assert.deepEqual(codeIn('```js\na\n```\n\nx'), ['a', '```js\na\n\n  z\n```\n\nx', false])
  assert.deepEqual(codeIn('- p\n\n  ```js\n  a\n    b\n  ```\n- q'), ['a\n  b', '- p\n\n  ```js\n  a\n    b\n\n    z\n  ```\n- q', true])
  assert.deepEqual(codeIn('> p\n>\n> ~~~\n> a\n>\n> b\n> ~~~'), ['a\n\nb', '> p\n>\n> ```\n> a\n>\n> b\n>\n>   z\n> ```', true])
  assert.deepEqual(codeIn('p\n\n    a\n      b'), ['a\n  b', 'p\n\n```\na\n  b\n\n  z\n```', false])
  const html = marked.parse(withMarks('p\n\n    a < b', read('p\n\n    a < b'), 'body'))
  assert.match(html, /<codeblock lang="text" data-mdeck-i="body:1">a &lt; b/)
})

test('a text becomes another kind', () => {
  assert.equal(change('Text', 'Text', (c, d, b, l) => edits.setKind(c, d, l, 'h2')), '## Text')
  assert.equal(change('- a\n- b', 'a', (c, d, b, l) => edits.setKind(c, d, l, 'ol')), '1. a\n2. b')
  assert.equal(change('- a\n\nb', 'b', (c, d, b, l) => edits.setKind(c, d, l, 'ul')), '- a\n- b')
  assert.equal(change('- a\n- b', 'b', (c, d, b, l) => edits.setKind(c, d, l, 'p')), '- a\n\nb')
})

test('things appear one by one, and boxes come apart', () => {
  const list = 'Intro\n\n- a\n- b\n\nEnd'
  const steps = change(list, 'b', (c, d, b) => edits.toggleSteps(c, d, b))
  assert.equal(steps, 'Intro\n\n:::steps\n- a\n- b\n:::\n\nEnd')
  assert.equal(change(steps, 'a', (c, d, b) => edits.toggleSteps(c, d, b)), list)
  const columns = ':::columns\nA\n+++\n:::tip\nB\n:::\n:::\n\nEnd'
  assert.equal(edits.unwrap(columns, read(columns).blocks[0]).content, 'A\n\n:::tip\nB\n:::\n\nEnd')
})

test('tables: an empty cell can be typed into, rows and columns come and go', () => {
  const table = '| A | B |\n|---|:-:|\n| 1 |  |'
  const doc = read(table)
  const empty = doc.leaves.at(-1)
  assert.deepEqual([empty.text, empty.row, empty.column], ['', 1, 1])
  assert.equal(edits.replaceText(table, empty, 'x').content, '| A | B |\n|---|:-:|\n| 1 | x |')
  assert.equal(edits.changeTable(table, doc.blocks[0], 'add-row', 1).content, '| A | B |\n| --- | :-: |\n| 1 |  |\n|  |  |')
  assert.equal(edits.changeTable(table, doc.blocks[0], 'remove-column', 0).content, '| B |\n| :-: |\n|  |')
  assert.equal(edits.alignOf(table, doc.blocks[0], 1), 'center')
})

test('footnotes are written, found and taken away', () => {
  const one = edits.setFootnote('Text[^1]', '1', 'Note')
  assert.equal(one, 'Text[^1]\n\n[^1]: Note')
  assert.equal(edits.footnoteText(one, '1'), 'Note')
  assert.equal(edits.setFootnote(one, '2', 'More'), `${one}\n[^2]: More`)
  assert.equal(edits.setFootnote(one, '1', null), 'Text[^1]')
  assert.equal(edits.freeFootnote([one, 'x[^2]']), '3')
  assert.equal(at(one, 'Text').leaf.text, 'Text[^1]')
})

test('a change on the slide reaches the deck, unless the text is another by now', () => {
  const deck = parseSlides('---\ntheme: neue\n---\n\n---\n# One\n\nText\n\n:::notes\nKeep\n:::\n\n---\n# Two\n')
  const next = model.applyCanvasEdit(deck, { index: 0, changes: [{ region: 'body', content: '# One\n\nNew', expected: '# One\n\nText' }] })
  assert.equal(next, deck.source.replace('Text', 'New'))
  assert.equal(model.applyCanvasEdit(deck, { index: 0, changes: [{ region: 'body', content: 'x', expected: 'other' }] }), deck.source)
  assert.equal(model.applyCanvasEdit(deck, { index: 9, changes: [] }), deck.source)
  assert.equal(parseSlides(model.applyCanvasEdit(deck, { index: 1, changes: [], meta: { eyebrow: 'Hi' } })).slides[1].meta.eyebrow, 'Hi')
  const picked = { slide: 0, region: 'body', start: 7, end: 11, text: 'Text' }
  assert.equal(model.replacePicked(deck, picked, 'New'), next)
  assert.equal(model.replacePicked(deck, { ...picked, text: 'Tex?' }, 'New'), null)
})

test('a change on the slide and one in a form at the same time are both kept', () => {
  const base = '# Plan\n\n:::diagram process\n- First!\n- Second\n:::'
  const deck = parseSlides(`---\n${base.replace('First!', 'First!\n  - Below')}\n`)
  const change = content => model.applyCanvasEdit(deck, { index: 0, changes: [{ region: 'body', content, expected: base }] })
  assert.equal(change(base.replace('First!', 'First')), deck.source.replace('First!', 'First'))
  assert.equal(change(base.replace('Second', 'Second one')), deck.source.replace('Second', 'Second one'))
  // The other way round: a form writes in what has changed on the slide since it was selected.
  const picked = { slide: 0, region: 'body', kind: 'diagram', start: 8, end: 53, text: base.slice(8) }
  assert.equal(model.isPicked(deck, picked), false)
  assert.equal(model.pickedNow(deck, picked).text, deck.source.slice(4).trim().slice(8))
  assert.equal(model.replacePicked(deck, picked, picked.text.replace('Second', 'Second {accent}')), deck.source.replace('Second', 'Second {accent}'))
  // At the same place, or on what is another slide by now, nothing is guessed.
  assert.equal(change(base.replace('First!', 'First!\n  - Other')), deck.source)
  assert.equal(model.applyCanvasEdit(parseSlides('---\n# Else\n'), { index: 0, changes: [{ region: 'body', content: '# Plan and more', expected: '# Plan' }] }), '---\n# Else\n')
})

test('another layout keeps everything on the slide', () => {
  const layouts = { split: { regions: { body: {}, left: {}, right: {} } }, generic: { regions: { body: {} } } }
  const deck = parseSlides('---\n# T\n\n- a\n- b\n\nText\n\n<poll room="p" options="A|B" />\n')
  const split = parseSlides(model.changeLayout(deck, deck.slides[0].id, 'split', layouts.split))
  const { body, left, right } = split.slides[0].regions
  assert.deepEqual([body, left, right].map(region => region.content.trim()), ['# T', '- a\n- b', 'Text\n\n<poll room="p" options="A|B" />'])
  const back = parseSlides(model.changeLayout(split, split.slides[0].id, 'generic', layouts.generic)).slides[0]
  assert.deepEqual(Object.keys(back.regions), ['body'])
  assert.equal(back.content.trim(), deck.slides[0].content.trim())
  const empty = parseSlides('---\n# T\n')
  assert.deepEqual(Object.keys(parseSlides(model.changeLayout(empty, empty.slides[0].id, 'split', layouts.split)).slides[0].regions).sort(), ['body', 'left', 'right'])
})

test('forms read and write tags, and leave the rest of them alone', () => {
  const tag = '<poll room="a" question="Is options=1 > 2?" options="A|B" multiple />'
  assert.equal(objects.setAttribute(tag, 'room', 'b'), tag.replace('"a"', '"b"'))
  assert.equal(objects.setAttribute(tag, 'options', null), tag.replace(' options="A|B"', ''))
  assert.equal(objects.setAttribute(tag, 'qr', true), tag.replace(' />', ' qr />'))
  assert.equal(objects.setAttribute(tag, 'multiple', null), tag.replace(' multiple', ''))
  const quoted = objects.setAttribute(tag, 'question', 'Say "hi" & <b>')
  assert.equal(objects.readTag(quoted).attrs.question, 'Say "hi" & <b>')

  const poll = objects.setPollAnswers(tag, [{ text: 'A', right: false }, { text: ' C ', right: true }, { text: '', right: false }])
  assert.deepEqual(objects.pollAnswers(poll), [{ text: 'A', right: false }, { text: 'C', right: true }])
  assert.equal(objects.readTag(poll).attrs.question, 'Is options=1 > 2?')

  const data = objects.setDataCells('<data src="x.csv" show="bar" />', [['a', 'b'], ['x, y', '1'], ['', '']])
  assert.equal(data, '<data show="bar">\na, b\n"x, y", 1\n</data>')
  assert.deepEqual(objects.dataCells(data), [['a', 'b'], ['x, y', '1']])
  assert.equal(objects.dataCells('<data src="x.csv" />'), null)
})

test('another table in a chart drops the settings that no longer fit', () => {
  const chart = '<data show="bar" title="T" x="month" y="kg, eur" sort="eur desc" highlight="Jun, Jul" rows="1-3" label="eur">\nmonth, kg, eur\nJun, 1, 2\n</data>'
  assert.equal(objects.replaceData(chart, [['Month', 'kg'], ['Jul', '7,5'], ['Aug', '2']], ['label']),
    '<data show="bar" title="T" x="month" y="kg" highlight="Jul">\nMonth, kg\nJul, "7,5"\nAug, 2\n</data>')
  assert.equal(objects.replaceData('<data src="x.csv" show="line" />', [['a', 'b'], ['1', '2']]), '<data show="line">\na, b\n1, 2\n</data>')
})

test('forms read and write code, formulas, boxes, columns and pictures', () => {
  const code = '```python live copy\nprint("```")\n```'
  assert.deepEqual(objects.readCode('```python live copy\nprint(1)\n\n```'), { language: 'python', flags: ['live', 'copy'], code: 'print(1)\n' })
  assert.equal(objects.writeCode({ language: 'python', flags: ['live', 'copy'], code: 'print("```")' }), code.replace(/^```/, '````').replace(/```$/, '````'))
  assert.equal(objects.writeFormula(objects.readFormula('$$\nx\n$$')), '$$\nx\n$$')
  assert.equal(objects.writeBox('::: tip Old\nText\n:::', { type: 'note', title: 'New' }), ':::note New\nText\n:::')
  const columns = objects.addColumn(':::columns\nA\n+++\nB\n:::')
  assert.equal(objects.columnCount(columns), 3)
  assert.equal(objects.columnCount(objects.removeColumn(columns)), 2)
  const pictures = '![a \\[b\\]](./a.png) ![](<./b c.png> "Title")'
  assert.deepEqual(objects.picturesIn(pictures), [{ alt: 'a [b]', src: './a.png', width: null }, { alt: '', src: './b c.png', width: null }])
  assert.equal(objects.setPicture(pictures, 0, null), '![](<./b c.png> "Title")')
  assert.equal(objects.setPicture(pictures, 1, { alt: 'x' }), '![a \\[b\\]](./a.png) ![x](<./b c.png> "Title")')
})

test('everything the Insert menu puts on a slide is one thing there', () => {
  for (const [name, make] of Object.entries(objects.NEW)) {
    const { blocks } = readBlocks(make(room => room), { opaque: new Set([...opaque, 'numeric', 'wordcloud', 'question', 'pinpoint', 'bibliography']) })
    assert.equal(blocks.filter(block => block.group === '').length, 1, name)
  }
})

test('sizes: a picture, columns and a layout keep the width they were dragged to', () => {
  const pictures = '![a](a.png) ![b](<b c.png> "T")'
  const sized = objects.setPicture(pictures, 1, { width: 40 })
  assert.equal(sized, '![a](a.png) ![b](<b c.png> "T"){width=40%}')
  assert.deepEqual(objects.picturesIn(sized).map(picture => picture.width), [null, 40])
  assert.equal(objects.setPicture(sized, 1, { alt: 'x' }), '![a](a.png) ![x](<b c.png> "T"){width=40%}')
  assert.equal(objects.setPicture(sized, 1, { width: null }), pictures)
  assert.equal(read(sized).leaves[0].kind, 'pictures')
  assert.match(marked.parse(sized), /<p class="pictures is-sized"><img src="a.png" alt="a"> <img style="width: 40%" src="b%20c.png"/)
  assert.match(marked.parse('![a](a.png){.wide}'), /\{\.wide\}/)

  const columns = ':::columns\nA\n+++\nB\n:::'
  const wide = objects.setColumnShares(columns, [2, 1])
  assert.equal(wide, columns.replace('columns', 'columns 2 1'))
  assert.match(marked.parse(wide), /<div class="column" style="flex: 2">[\s\S]*<div class="column" style="flex: 1">/)
  assert.doesNotMatch(marked.parse(':::columns 2 1 1\nA\n+++\nB\n:::'), /style/)
  assert.deepEqual(objects.columnShares(columns), [1, 1])
  assert.equal(objects.setColumnShares(wide, [1, 1]), columns)
  assert.equal(objects.addColumn(wide), ':::columns\nA\n+++\nB\n+++\nText\n:::')

  const deck = parseSlides('---\nlayout: split\n---\n# T\n')
  const changed = model.applyCanvasEdit(deck, { index: 0, changes: [], props: { ratio: [2, 1] } })
  assert.deepEqual(parseSlides(changed).slides[0].meta.props.ratio, [2, 1])
  assert.equal(parseSlides(model.applyCanvasEdit(parseSlides(changed), { index: 0, changes: [], props: { ratio: null } })).slides[0].meta.props, undefined)
})

test('citations: in brackets, in a sentence, of two works', () => {
  for (const raw of ['[@a2020]', '[@a2020, p. 12]', '@a2020', '@a2020 [p. 12]', '[-@a2020]', '[@a2020, p. 3; @b2021]']) assert.equal(inline.writeCitation(inline.readCitation(raw)), raw)
  for (const raw of ['[see @a2020]', '[@a; @b; @c]']) assert.equal(inline.readCitation(raw), null)
  assert.equal(inline.writeCitation({ id: 'a2020', page: '12', also: '', style: 'sentence' }), '@a2020 [p. 12]')
  inline.knowWorks(['a2020'])
  const cells = readInline('As @a2020 [p. 1] says, a@a2020 and @other')
  assert.deepEqual(cells.filter(cell => cell.atom).map(cell => cell.raw), ['@a2020 [p. 1]'])
  assert.equal(writeInline(cells), 'As @a2020 [p. 1] says, a@a2020 and @other')
  inline.knowWorks([])
})

test('the details of the talk are changed from a slide, and nothing else with them', () => {
  const deck = parseSlides('---\ntheme: neue\nmeta:\n  title: Garden\n  author: Ada\n  date: 2026-05-12\n---\n\n# One\n\n---\n:::meta\nsection: Beds\n:::\n# Two\n')
  const config = parts => parseSlides(model.applyCanvasEdit(deck, { index: 1, changes: [], config: parts })).deckConfig
  assert.deepEqual(config({ meta: { author: 'Grace' } }).meta, { title: 'Garden', author: 'Grace', date: '2026-05-12' })
  assert.deepEqual(config({ meta: { author: null }, show: { author: 'all' } }), { theme: 'neue', meta: { title: 'Garden', date: '2026-05-12' }, show: { author: 'all' } })
  // The last setting of a group takes the group with it.
  const shown = parseSlides('---\ntheme: neue\nshow:\n  author: all\n---\n\n# One\n')
  assert.deepEqual(parseSlides(model.applyCanvasEdit(shown, { index: 0, changes: [], config: { show: { author: null } } })).deckConfig, { theme: 'neue' })
  // Digits, a colon and the like stay text.
  assert.equal(config({ meta: { author: '2026: a "talk"' } }).meta.author, '2026: a "talk"')
  assert.equal(parseSlides(model.applyCanvasEdit(deck, { index: 1, changes: [], config: { meta: { date: '2027' } } })).deckConfig.meta.date, '2027')
})

test('a date in the settings is the text that is written', () => {
  const deck = parseSlides('---\ntheme: neue\nmeta:\n  date: 2026-05-12\n---\n\n# One\n')
  assert.equal(deck.deckConfig.meta.date, '2026-05-12')
})
