import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { marked } from 'marked'
import { checkDeck } from '../src/build/check.js'
import { newDeckText } from '../src/cli/newDeck.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { loadRegistry } from '../src/extensions/discover.js'
import { importTalk } from '../src/import/importTalk.js'
import { readPptx } from '../src/import/pptx.js'
import { parseXml } from '../src/import/xml.js'
import { startPage } from '../src/start/server.js'

const folder = () => mkdtempSync(resolve(tmpdir(), 'mdeck-import-'))
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

// A ZIP archive of { name: content }.
function zip(files) {
  const locals = [], entries = []
  let at = 0
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content), packed = deflateRawSync(data), local = Buffer.alloc(30), entry = Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26)
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42)
    locals.push(local, Buffer.from(name), packed); entries.push(entry, Buffer.from(name))
    at += 30 + name.length + packed.length
  }
  const directory = Buffer.concat(entries), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(at, 16)
  return Buffer.concat([...locals, directory, end])
}

const rels = links => `<Relationships>${Object.entries(links).map(([id, [type, target, external]]) => `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"${external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`
const run = (text, props = '') => `<a:r><a:rPr ${props}/><a:t>${text}</a:t></a:r>`
const para = (content, props = '') => `<a:p><a:pPr ${props}/>${content.startsWith('<') ? content : run(content)}</a:p>`
const xfrm = ([x, y, w, h]) => `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`
const shape = (ph, paragraphs, box) => `<p:sp><p:nvSpPr><p:cNvPr id="1" name="x"/><p:cNvSpPr/><p:nvPr>${ph ? `<p:ph ${ph}/>` : ''}</p:nvPr></p:nvSpPr><p:spPr>${box ? xfrm(box) : ''}</p:spPr><p:txBody><a:bodyPr/>${paragraphs}</p:txBody></p:sp>`
const picture = (id, box, descr = '', crop = '') => `<p:pic><p:nvPicPr><p:cNvPr id="2" name="Picture" descr="${descr}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/>${crop}</p:blipFill><p:spPr>${xfrm(box)}</p:spPr></p:pic>`
const title = text => shape('type="title"', para(text))
const tree = shapes => `<p:cSld><p:spTree>${shapes}</p:spTree></p:cSld>`

// A PowerPoint file; each slide is { shapes, layout, show, links, notes }.
function pptx(slides, files = {}) {
  const all = {
    '_rels/.rels': rels({ r1: ['officeDocument', 'ppt/presentation.xml'] }),
    'ppt/presentation.xml': `<?xml version="1.0"?><p:presentation><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="s${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="1000" cy="750"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels(Object.fromEntries(slides.map((_, i) => [`s${i + 1}`, ['slide', `slides/slide${i + 1}.xml`]]))),
    'ppt/slideMasters/m.xml': `<p:sldMaster>${tree(shape('type="body" idx="1"', '', [50, 200, 900, 500]))}<p:txStyles><p:bodyStyle><a:lvl1pPr><a:buChar char="•"/></a:lvl1pPr><a:lvl2pPr><a:buChar char="–"/></a:lvl2pPr></p:bodyStyle></p:txStyles></p:sldMaster>`,
    'ppt/media/image1.png': PNG, ...files,
  }
  slides.forEach(({ shapes, layout = 'obj', show, links = {}, notes }, i) => {
    const n = i + 1
    all[`ppt/slideLayouts/${n}.xml`] = `<p:sldLayout type="${layout}">${tree('')}</p:sldLayout>`
    all[`ppt/slideLayouts/_rels/${n}.xml.rels`] = rels({ m: ['slideMaster', '../slideMasters/m.xml'] })
    all[`ppt/slides/slide${n}.xml`] = `<p:sld${show ? ` show="${show}"` : ''}>${tree(shapes)}</p:sld>`
    all[`ppt/slides/_rels/slide${n}.xml.rels`] = rels({ l: ['slideLayout', `../slideLayouts/${n}.xml`], ...(notes ? { n: ['notesSlide', `../notesSlides/${n}.xml`] } : {}), ...links })
    if (notes) all[`ppt/notesSlides/${n}.xml`] = `<p:notes>${tree(shape('type="sldNum"', para('7')) + shape('type="body"', notes))}</p:notes>`
  })
  return zip(all)
}
const read = async (...args) => {
  const talk = await readPptx(pptx(...args))
  return { ...talk, left: talk.left.map(({ text }) => text) }
}
const frame = (box, inner) => `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="3" name="x"/><p:nvPr/></p:nvGraphicFramePr>${xfrm(box).replaceAll('a:xfrm', 'p:xfrm')}<a:graphic>${inner}</a:graphic></p:graphicFrame>`
const chartFrame = '<a:graphicData uri="http://x/chart"><c:chart r:id="c"/></a:graphicData>'
const cache = (kind, values, more = '') => `<c:${kind}Ref><c:${kind}Cache>${more}${values.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:${kind}Cache></c:${kind}Ref>`
const chart = (kind, { names = ['Beans', 'Peas'], format = '0.0%', more = '' } = {}) => `<c:chartSpace><c:chart><c:plotArea><c:${kind}><c:ser><c:tx>${cache('str', ['Harvest'])}</c:tx><c:cat>${cache('str', names)}</c:cat><c:val>${cache('num', ['0.123456', '0.5'], `<c:formatCode>${format}</c:formatCode>${more}`)}</c:val></c:ser></c:${kind}></c:plotArea></c:chart></c:chartSpace>`
const image = { p1: ['image', '../media/image1.png'] }

test('a talk: title slide, points with levels, notes, hidden slides, and it passes the check', async () => {
  const dir = folder()
  const talk = await importTalk(dir, { name: 'C:/x/Our Garden 2026.pptx', data: pptx([
    { layout: 'title', shapes: shape('type="ctrTitle"', para('Our &amp; garden')) + shape('type="subTitle"', para('Spring')) },
    { shapes: title('What grew') + shape('idx="1"', para('Beans') + para('many', 'lvl="1"') + para('') + para('Peas')), notes: para('Say hello') + para('Then *wait*') },
    { shapes: title('Chapter'), layout: 'secHead' },
    { shapes: title('Later') + shape('type="ftr"', para('Footer')), show: '0' },
  ]) })
  assert.equal(talk.file, resolve(dir, 'our-garden-2026/our-garden-2026.md'))
  assert.deepEqual([talk.slides, talk.left], [4, []])
  const source = readFileSync(talk.file, 'utf8'), { slides, deckConfig } = parseSlides(source)
  assert.deepEqual([deckConfig.meta.title, deckConfig.width, deckConfig.height], ['Our & garden', 1920, 1440])
  assert.equal(slides[0].meta.layout, 'title')
  assert.match(slides[0].content, /# Our & garden\n\n## Spring/)
  assert.match(slides[1].content, /# What grew\n\n- Beans\n {2}- many\n- Peas/)
  assert.match(source, /:::notes\nSay hello\n\nThen \\\*wait\\\*\n:::/)
  assert.equal(slides[2].meta.layout, 'chapter')
  assert.equal(slides[3].meta.hidden, true)
  assert.doesNotMatch(source, /Footer/)
  assert.deepEqual(checkDeck(talk.file, loadRegistry(talk.file)).diagnostics, [])
})

test('text keeps its emphasis and links, and nothing in it turns into Markdown or HTML', async () => {
  const { slides: [slide] } = await read([{ shapes: title('T') + shape('', para(run('Go ') + run('now', 'b="1"') + run(', ') + run('un', 'i="1"') + run('do H') + run('2', 'baseline="-25000"') + run('O')) +
    para('# 5 * 3 &lt;script&gt; $x$ [a](b) snake_case') + para('1. :::') + para(':::notes') + para(`<a:r><a:rPr><a:hlinkClick r:id="w"/></a:rPr><a:t>site</a:t></a:r>${run(' ')}<a:r><a:rPr><a:hlinkClick r:id="j"/></a:rPr><a:t>bad</a:t></a:r>`), [0, 300, 900, 200]),
  links: { w: ['hyperlink', 'https://example.org/a b', true], j: ['hyperlink', 'javascript:alert(1)', true] } }])
  assert.equal(slide, `# T

Go **now**, <em>un</em>do H<sub>2</sub>O

\\# 5 \\* 3 &lt;script> \\$x\\$ \\[a\\](b) snake_case

1\\. :::

\\:::notes

[site](<https://example.org/a%20b>) bad
`)
})

test('numbered lists count, also from another start', async () => {
  const numbered = (text, more = '', props = '') => `<a:p><a:pPr ${props}><a:buAutoNum type="arabicPeriod"${more}/></a:pPr>${run(text)}</a:p>`
  const { slides: [slide] } = await read([{ shapes: title('T') + shape('', numbered('a', ' startAt="9"') + numbered('b', ' startAt="9"') + numbered('c', '', 'lvl="1"'), [0, 300, 900, 200]) }])
  assert.match(slide, /9\. a\n10\. b\n {4}1\. c/)
})

test('pictures: beside text, filling the slide, kept once, with what cannot be shown reported', async () => {
  const { slides, pictures, left } = await read([
    { shapes: title('Photo') + shape('idx="1"', para('Words'), [0, 200, 480, 400]) + picture('p1', [520, 200, 480, 400], 'A bed of beans'), links: image },
    { shapes: picture('p1', [0, 0, 1000, 750]), links: image },
    { shapes: title('Old') + picture('w', [0, 200, 500, 400]) + picture('p1', [0, 200, 500, 400], '', '<a:srcRect l="20000"/>'), links: { w: ['image', '../media/x.wmf'], ...image } },
  ], { 'ppt/media/x.wmf': 'x' })
  assert.match(slides[0], /layout: split\n:::\n# Photo\n\n:::slot left\n- Words\n:::\n\n:::slot right\n!\[A bed of beans\]\(\.\/img\/slide-1\.png\)\n:::/)
  assert.match(slides[1], /layout: full-bleed-image\nprops:\n {2}image: "\.\/img\/slide-1\.png"/)
  assert.deepEqual(pictures.map(({ path, data }) => [path, Buffer.from(data).equals(PNG)]), [['./img/slide-1.png', true]])
  assert.equal(left.length, 2)
  assert.match(left[0], /WMF/)
  assert.match(left[1], /cropped/)
})

test('a small picture on most slides is a logo and stays behind', async () => {
  const { slides, pictures, left } = await read([1, 2, 3].map(n => ({ shapes: title(`S${n}`) + picture('p1', [900, 0, 90, 60]), links: image })))
  assert.deepEqual([slides, pictures], [[':::meta\nlayout: title\n:::\n# S1\n', '# S2\n', '# S3\n'], []])
  assert.match(left[0], /logo/)
})

test('tables, and charts from their numbers', async () => {
  const cell = text => `<a:tc><a:txBody>${para(text)}</a:txBody></a:tc>`
  const { slides } = await read([
    { shapes: title('Table') + frame([0, 200, 900, 300], `<a:graphicData uri="http://x/table"><a:tbl><a:tr>${cell('A')}${cell('B|C')}</a:tr><a:tr>${cell('1')}${cell('2')}</a:tr></a:tbl></a:graphicData>`) },
    { shapes: title('Bars') + frame([0, 200, 900, 300], chartFrame), links: { c: ['chart', '/ppt/charts/bar.xml'] } },
    { shapes: title('Pie') + frame([0, 200, 900, 300], chartFrame), links: { c: ['chart', '../charts/pie.xml'] } },
  ], { 'ppt/charts/bar.xml': chart('barChart'), 'ppt/charts/pie.xml': chart('pieChart') })
  assert.match(slides[0], /\| A \| B\\\|C \|\n\| --- \| --- \|\n\| 1 \| 2 \|/)
  assert.match(slides[1], /<data show="bar">\nCategory, Harvest\nBeans, 12\.3%\nPeas, 50%\n<\/data>/)
  assert.match(slides[2], /\| Beans \| 12\.3% \|/)
})

// A shape of a drawing, and a line between two of them.
const drawn = (id, text, box, geometry = 'rect', more = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="x"/><p:cNvSpPr${geometry === 'words' ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr><p:spPr>${more ? xfrm(box).replace('<a:xfrm', `<a:xfrm ${more}`) : xfrm(box)}<a:prstGeom prst="${geometry === 'words' ? 'rect' : geometry}"/></p:spPr><p:txBody><a:bodyPr/>${text ? [text].flat().map(line => para(line)).join('') : '<a:p/>'}</p:txBody></p:sp>`
const connector = (from, to, box, { head = '<a:tailEnd type="triangle"/>', kind = 'straightConnector1', turned = '', dash = '' } = {}) => `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${90 + from}" name="x"/><p:cNvCxnSpPr>${from ? `<a:stCxn id="${from}" idx="3"/><a:endCxn id="${to}" idx="1"/>` : ''}</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr>${xfrm(box).replace('<a:xfrm', `<a:xfrm ${turned}`)}<a:prstGeom prst="${kind}"/><a:ln>${dash}${head}</a:ln></p:spPr></p:cxnSp>`
const DRAWING = 'a drawing made of shapes is now a diagram in the design of the talk'

test('steps in a row with arrows become a diagram of steps, with what stands in and under them', async () => {
  const at = n => [n * 240 - 200, 300, 160, 80]
  const boxes = [1, 2, 3].map(n => drawn(n + 1, n === 2 ? ['Draft', 'On paper'] : `Step ${n} {accent}`, at(n))).join('')
  const expected = '# Plan\n\n:::diagram process\n- Step 1 {accent\\}\n- Draft\n  - On paper\n- Step 3 {accent\\}\n:::\n'
  // Tied to the shapes, only drawn between them, or as block arrows.
  const [tied, near, block, chevrons] = (await read([
    { shapes: title('Plan') + boxes + connector(2, 3, [200, 340, 80, 0]) + connector(3, 4, [440, 340, 80, 0]) },
    { shapes: title('Plan') + boxes + connector(0, 0, [205, 340, 70, 0]) + connector(0, 0, [445, 340, 70, 0], { head: '<a:headEnd type="arrow"/>', turned: 'flipH="1"' }) },
    { shapes: title('Plan') + boxes + drawn(8, '', [210, 320, 60, 40], 'rightArrow') + drawn(9, '', [450, 320, 60, 40], 'leftArrow', 'rot="10800000"') },
    { shapes: title('Plan') + [1, 2, 3].map(n => drawn(n, `Phase ${n}`, at(n), 'chevron') + drawn(n + 5, `What ${n}`, [n * 240 - 200, 420, 160, 60], 'words')).join('') },
  ])).slides
  assert.deepEqual([tied, near, block], [expected, expected, expected])
  assert.equal(chevrons, '# Plan\n\n:::diagram process\n- Phase 1\n  - What 1\n- Phase 2\n  - What 2\n- Phase 3\n  - What 3\n:::\n')
  assert.deepEqual((await read([{ shapes: title('Plan') + boxes + connector(2, 3, [200, 340, 80, 0]) + connector(3, 4, [440, 340, 80, 0]) }])).left, [DRAWING])
})

test('any other drawing keeps its boxes where they are, with their arrows', async () => {
  const { slides: [slide], left } = await read([{ shapes: title('Garden')
    + drawn(2, 'Sun', [100, 200, 200, 100], 'ellipse') + drawn(3, 'Leaf', [700, 200, 200, 100], 'roundRect') + drawn(4, 'Any &lt;b&gt; fruit?', [100, 500, 200, 100], 'diamond')
    + drawn(5, 'light', [450, 225, 80, 20], 'words')
    + connector(2, 3, [300, 250, 400, 0]) + connector(3, 4, [300, 300, 500, 250], { kind: 'bentConnector2', turned: 'flipH="1"', dash: '<a:prstDash val="dash"/>', head: '<a:headEnd type="arrow"/><a:tailEnd type="arrow"/>' }) }])
  assert.equal(slide, '# Garden\n\n:::diagram boxes ratio=2\n- Sun {#b1 at=0,0 size=25,25 ellipse}\n- Leaf {#b2 at=75,0 size=25,25 round}\n- Any &lt;b> fruit? {#b3 at=0,75 size=25,25 diamond}\n\nb1 -> b2: light\nb2 <-> b3 {dashed elbow}\n:::\n')
  assert.deepEqual(left, [DRAWING])
  // One under the other, the first of them not taken for the heading.
  const { slides: [column] } = await read([{ shapes: drawn(2, 'Top', [400, 50, 200, 100]) + drawn(3, 'Below', [400, 300, 200, 100]) + connector(2, 3, [500, 150, 0, 150]) }])
  assert.match(column, /^:::diagram boxes ratio=0\.6\n- Top \{#b1 at=[\d.]+,0 size=[\d.]+,28\.6\}\n- Below .*\n\nb1 -> b2\n:::/)
})

test('a drawing without arrows keeps its places, and arrows that join nothing are reported', async () => {
  const { slides: [slide], left } = await read([{ shapes: shape('', para('How it works', 'algn="ctr"'), [100, 20, 800, 80]) + [1, 2, 3, 4, 5, 6].map(n => drawn(n, `Part ${n}`, [n * 140, 300, 120, 80])).join('') }])
  assert.match(slide, /^# How it works\n\n:::diagram boxes ratio=6\n(?:- Part \d \{#b\d at=[\d.]+,\d+(?:\.\d)? size=[\d.,]+\}\n){6}:::\n$/)
  assert.deepEqual(left, [DRAWING])
  const lone = await read([{ shapes: title('T') + shape('idx="1"', para('Text')) + picture('p1', [600, 300, 300, 300]) + connector(0, 0, [100, 720, 60, 0]), links: image }])
  assert.deepEqual(lone.left, ['arrows that join no texts are left out'])
  // Names on a picture mean nothing without it; they stay words.
  const onPicture = await read([{ shapes: title('T') + picture('p1', [50, 200, 900, 500]) + [1, 2, 3, 4, 5, 6].map(n => drawn(n, `Name ${n}`, [n * 120, 300, 100, 40], 'words')).join(''), links: image }])
  assert.match(onPicture.slides[0], /Name 1 · Name 2/)
})

test('SmartArt becomes the diagram it is like, else a list', async () => {
  const model = '<dgm:dataModel><dgm:ptLst><dgm:pt modelId="0" type="doc"/><dgm:pt modelId="1"><dgm:t><a:p><a:r><a:t>Sow</a:t></a:r></a:p></dgm:t></dgm:pt><dgm:pt modelId="2"><dgm:t><a:p><a:r><a:t>Water</a:t></a:r></a:p></dgm:t></dgm:pt><dgm:pt modelId="3"><dgm:t><a:p><a:r><a:t>daily</a:t></a:r></a:p></dgm:t></dgm:pt></dgm:ptLst><dgm:cxnLst><dgm:cxn srcId="0" destId="1" srcOrd="0"/><dgm:cxn srcId="0" destId="2" srcOrd="1"/><dgm:cxn srcId="2" destId="3" srcOrd="0"/></dgm:cxnLst></dgm:dataModel>'
  const art = async layout => read([{ shapes: title('T') + frame([0, 200, 900, 400], '<a:graphicData uri="http://x/diagram"><dgm:relIds r:dm="d" r:lo="o"/></a:graphicData>'), links: { d: ['diagramData', '../diagrams/data1.xml'], o: ['diagramLayout', '../diagrams/layout1.xml'] } }],
    { 'ppt/diagrams/data1.xml': model, 'ppt/diagrams/layout1.xml': `<dgm:layoutDef uniqueId="urn:microsoft.com/office/officeart/2005/8/layout/${layout}"/>` })
  for (const [layout, kind] of [['process1', 'process'], ['chevron2', 'process'], ['cycle2', 'cycle'], ['hierarchy1', 'tree'], ['orgChart1', 'tree'], ['hProcess11', 'timeline']]) {
    const { slides: [slide], left } = await art(layout)
    assert.equal(slide, `# T\n\n:::diagram ${kind}\n- Sow\n- Water\n  - daily\n:::\n`)
    assert.deepEqual(left, ['a SmartArt drawing is now a diagram in the design of the talk'])
  }
  const list = await art('venn1')
  assert.equal(list.slides[0], '# T\n\n- Sow\n- Water\n  - daily\n')
  assert.deepEqual(list.left, ['a SmartArt drawing is now a list of its words'])
})

test('files that are no .pptx, or damaged, are refused without leaving a folder', async () => {
  const dir = folder(), good = pptx([{ shapes: title('T') }])
  const refused = async (data, message) => assert.rejects(importTalk(dir, { name: 'x.pptx', data }), error => error.status >= 400 && message.test(error.message))
  await refused(Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(99)]), /old \.ppt/)
  await refused(Buffer.from('hello, this is only text'), /not a PowerPoint/)
  await refused(good.subarray(0, good.length - 40), /damaged/)
  await refused(zip({ 'word/document.xml': '<a/>' }), /not a PowerPoint/)
  await refused(pptx([]), /no slides/)
  assert.deepEqual(readdirSync(dir), [])
})

test('no text becomes a tag, however it is split into runs, in titles, text, tables and charts', async () => {
  const split = run('a ') + run('&lt;', 'b="1"') + run('img src=x onerror=alert(1)&gt; ') + run('&lt;', 'baseline="30000"') + run('b&gt; ') + run('&amp;') + run('lt;', 'b="1"') + run('i&gt; ~') + run('~', 'b="1"') + run('gone~~')
  const talk = await read([
    { shapes: shape('type="title"', para(split)) + shape('idx="1"', para(split)), notes: para(split) },
    { shapes: shape('', para(split), [0, 0, 900, 50]) + shape('', para('x'), [0, 300, 900, 50]) },
    { shapes: title('Table') + frame([0, 200, 900, 300], `<a:graphicData uri="http://x/table"><a:tbl><a:tr><a:tc><a:txBody>${para(split)}</a:txBody></a:tc></a:tr></a:tbl></a:graphicData>`) },
  ])
  const ours = /<\/?(?:strong|em|sup|sub|br)>/g
  for (const slide of talk.slides) {
    assert.doesNotMatch(slide.replace(ours, ''), /</)
    const html = marked.parse(slide.replace(/^:::.*$/gm, ''))
    assert.match(html.replace(ours, ''), /a &lt;img src=x onerror=alert\(1\)&gt; &lt;b&gt; &amp;lt;i&gt; ~~gone~~/)
    assert.doesNotMatch(html, /<del>|<img/)
  }
  // The deck's own title is no Markdown: the words as they were.
  assert.equal(talk.title, 'a <img src=x onerror=alert(1)> <b> &lt;i> ~~gone~~')
})

test('text that reads like slide settings, a closing heading mark or a block stays text', async () => {
  const words = async slides => { const talk = await readPptx(pptx(slides)); return parseSlides(newDeckText({ theme: 'neue', title: 'T', layouts: [], slides: talk.slides })).slides }
  const lines = [para('time: 9 to 10') + para('Room 4'), para('#tag') + para('title: x'), para('hidden: true')]
  const slides = await words(lines.map(text => ({ shapes: shape('', text + para('and more, longer than one line'), [0, 300, 900, 200]) })))
  assert.equal(slides.length, 3)
  assert.match(slides[0].content, /time.*9 to 10[\s\S]*Room 4/)
  for (const slide of slides) assert.deepEqual(slide.authoredMeta, {})
  const [heading] = await words([{ shapes: title('Learning C #') }])
  assert.match(marked.parse(heading.content), /Learning C #</)
})

test('a chart with a category like a block does not swallow the next slide', async () => {
  const talk = await readPptx(pptx([{ shapes: title('Chart') + frame([0, 200, 900, 300], chartFrame), links: { c: ['chart', '../charts/x.xml'] } }, { shapes: title('After') }], { 'ppt/charts/x.xml': chart('barChart', { names: [':::notes', '```'] }) }))
  const { slides } = parseSlides(newDeckText({ theme: 'neue', title: 'T', layouts: [], slides: talk.slides }))
  assert.deepEqual(slides.map(slide => slide.content.match(/^# (.*)$/m)[1]), ['Chart', 'After'])
  assert.match(slides[0].content, /:::notes/)
})

test('a slide with nothing on it stays a slide', async () => {
  const talk = await readPptx(pptx([{ shapes: '' }, { shapes: title('After') }]))
  assert.equal(parseSlides(newDeckText({ theme: 'neue', title: 'T', layouts: [], slides: talk.slides })).slides.length, 2)
})

test('odd or hostile files end quickly, with a message or without the odd part', async () => {
  const one = (inner, files) => read([{ shapes: title('T') + inner, links: { c: ['chart', '../charts/x.xml'] } }], files)
  const started = Date.now()
  for (const index of ['100000000', '4294967294']) {
    const { left } = await one(frame([0, 200, 900, 300], chartFrame), { 'ppt/charts/x.xml': chart('barChart', { more: `<c:pt idx="${index}"><c:v>1</c:v></c:pt>` }) })
    assert.deepEqual(left, ['a chart is left out'])
  }
  const { slides } = await one(frame([0, 200, 900, 300], chartFrame), { 'ppt/charts/x.xml': chart('barChart', { format: `0.${'0'.repeat(300)}` }) })
  assert.match(slides[0], /Beans, 0\.12/)
  const group = inner => `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="4" name="g"/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:chOff x="0" y="0"/><a:chExt cx="9" cy="9"/></a:xfrm></p:grpSpPr>${inner}</p:grpSp>`
  assert.match((await one(group(shape('', para('inside'), [1, 1, 5, 5])))).slides[0], /inside/)
  await assert.rejects(one('<p:grpSp>'.repeat(5000) + '</p:grpSp>'.repeat(5000)), { status: 400 })
  for (const piece of ['<!--', '<a ', '<a b="', '<![CDATA[', '<?x', '</', '<a b=\'"']) parseXml(piece.repeat(50000).slice(0, 200000))
  await one(shape('', para(run('x' + '<a:br/>'.repeat(20000) + ' '.repeat(50000) + 'y')), [0, 200, 900, 300]))
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`)
})

test('the XML reader decodes text and expands no entity of the file', () => {
  const root = parseXml('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY e "boo">]><x:a k="1 &gt; 0" y:k=\'2\'><!-- <b/> --><b>&#x41;&#66;&e;</b><![CDATA[<c>]]></x:a>')
  assert.deepEqual([root.name, root.attrs, root.child('b').text, root.text], ['a', { k: '1 > 0', 'y:k': '2' }, 'AB&e;', '<c>'])
})

test('the start page takes a PowerPoint file, from its own page only', async t => {
  const dir = folder(), started = []
  const page = await startPage(dir, async (file, { isNew }) => { started.push([file, isNew]); return 'http://localhost/x' })
  t.after(() => page.close())
  const post = (data, headers = {}) => fetch(`${page.url}import?name=${encodeURIComponent('Grüße 1.pptx')}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...headers }, body: data })
  const good = pptx([{ shapes: title('T') + picture('w', [0, 200, 500, 400]), links: { w: ['image', '../media/x.emf'] } }])
  assert.equal((await post(good, { Origin: 'http://evil.test' })).status, 403)
  assert.equal((await post(good, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post(Buffer.from('nothing'))).status, 415)
  const answer = await (await post(good)).json()
  assert.deepEqual([answer.url, answer.slides], ['http://localhost/x', 1])
  assert.match(answer.left[0], /^Slide 1: a picture is left out; browsers do not show its format \(EMF\)$/)
  assert.deepEqual(started, [[resolve(dir, 'gruße-1/gruße-1.md'), true]])
  assert.ok(existsSync(started[0][0]))
  assert.equal((await post(good)).status, 409)
})
