// A deck that uses everything a deck folder can hold, as a zip, for
// tools/browser-editor-check.mjs.
import { zipSync, strToU8 } from 'fflate'
import { registryEntry } from './tarball.mjs'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

export const files = {
  'slides.md': `---
theme: neue
bibliography: refs.bib
meta:
  title: Übung
---

---
id: start
---
# Opened from a zip

![Photo](./bilder/schön.png)

<img src="none" onerror="window.__inlineRan = true">

---
id: data
---
# Data

<data show="bar" src="data/yields.csv" />

---
id: cite
---
# Sources

Slides help [@doe2020].

<bibliography />

---
id: drawing
layout: image-text
image: ./themed.svg
---
# Drawing

---
id: widget
---
# Widget

<counter label="Clicks" />

---
id: layout
layout: banner
---
# Own layout

---

:::include ./part/more.md
`,
  'bilder/schön.png': PNG,
  'data/yields.csv': 'region,wheat\nAargau,7.1\nBern,7.8\n',
  'refs.bib': '@book{doe2020, author = {Doe, Jane}, title = {On Slides}, year = {2020}, publisher = {Press}}\n',
  'themed.svg': '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect id="themed" width="10" height="10" fill="var(--accent)"/></svg>',
  'components/Counter.jsx': `import { useShared } from 'mdeck/component'
import { words } from '../lib/words.js'
import settings from '../lib/settings.json'
import './counter.css'
export default function Counter({ label }) {
  const [count, setCount] = useShared('count', settings.start)
  return <><button class="counter" onClick={() => setCount(n => n + 1)}>{label}: {words(count)}</button></>
}
`,
  'components/counter.css': '.counter { width: 100%; outline: 3px solid rgb(1, 2, 3); }\n',
  'lib/words.js': 'export const words = n => `${n} times`\n',
  'lib/settings.json': '{ "start": 4 }\n',
  'extensions/banner/extension.toml': 'schema = 1\nkind = "layout"\nid = "banner"\ntitle = "Banner"\n[files]\nlayout = "layout.jsx"\n[regions.body]\ndescription = "Text"\n',
  'extensions/banner/layout.jsx': "import { h } from 'preact'\nimport { MarkdownRegion } from 'mdeck/layout'\nexport default function Banner({ regions }) { return <div class=\"own-banner\"><MarkdownRegion region={regions.body} /></div> }\n",
  'part/more.md': '# From another file\n\n![](./dot.png)\n',
  'part/dot.png': PNG,
  'slides.drawings.json': JSON.stringify({ version: 1, width: 1920, height: 1080, slides: { start: [{ id: 'a:1', tool: 'pen', color: '#e11d48', size: 8, points: [[200, 300, 0.4], [600, 320, 0.8]] }] } }),
}

export function deckZip() {
  const entries = Object.entries(files).map(([path, data]) => [`Übung/${path}`.normalize('NFD'), typeof data === 'string' ? strToU8(data) : new Uint8Array(data)])
  return Buffer.from(zipSync({ ...Object.fromEntries(entries), '__MACOSX/Übung/._slides.md': strToU8('x'), 'Übung/.DS_Store': strToU8('x') }))
}

// A small PowerPoint file, with a picture of a kind that stays behind, and two
// slides with more text than fits: one fits when it is compact.
const links = list => `<Relationships>${Object.entries(list).map(([id, [type, target]]) => `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/>`).join('')}</Relationships>`
const text = (kind, words) => `<p:sp><p:nvSpPr><p:cNvPr id="1" name="x"/><p:cNvSpPr/><p:nvPr><p:ph type="${kind}"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>${words}</a:t></a:r></a:p></p:txBody></p:sp>`
const image = id => `<p:pic><p:nvPicPr><p:cNvPr id="2" name="Picture"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="200"/><a:ext cx="500" cy="400"/></a:xfrm></p:spPr></p:pic>`
const lines = count => `<p:sp><p:nvSpPr><p:cNvPr id="3" name="y"/><p:cNvSpPr/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/>${Array.from({ length: count }, (_, i) => `<a:p><a:pPr><a:buChar char="•"/></a:pPr><a:r><a:t>Point ${i + 1} of what one has to know about beans before one plants them</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`
export const pptx = Buffer.from(zipSync(Object.fromEntries(Object.entries({
  '_rels/.rels': links({ r1: ['officeDocument', 'ppt/presentation.xml'] }),
  'ppt/presentation.xml': '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="s1"/><p:sldId id="257" r:id="s2"/><p:sldId id="258" r:id="s3"/></p:sldIdLst><p:sldSz cx="1000" cy="750"/></p:presentation>',
  'ppt/_rels/presentation.xml.rels': links({ s1: ['slide', 'slides/slide1.xml'], s2: ['slide', 'slides/slide2.xml'], s3: ['slide', 'slides/slide3.xml'] }),
  'ppt/slides/slide1.xml': `<p:sld><p:cSld><p:spTree>${text('title', 'Our Plan')}${image('a')}${image('b')}</p:spTree></p:cSld></p:sld>`,
  'ppt/slides/slide2.xml': `<p:sld><p:cSld><p:spTree>${text('title', 'Beans')}${lines(19)}</p:spTree></p:cSld></p:sld>`,
  'ppt/slides/slide3.xml': `<p:sld><p:cSld><p:spTree>${text('title', 'More beans')}${lines(40)}</p:spTree></p:cSld></p:sld>`,
  'ppt/slides/_rels/slide1.xml.rels': links({ a: ['image', '../media/one.png'], b: ['image', '../media/two.emf'] }),
  'ppt/media/one.png': PNG,
}).map(([path, data]) => [path, typeof data === 'string' ? strToU8(data) : new Uint8Array(data)]))))

export const smallSums = (({ list, tarballs }) => ({ list, tarball: Object.values(tarballs)[0] }))(registryEntry('small-sums', { '1.2.0': {
  'package.json': JSON.stringify({ name: 'small-sums', version: '1.2.0', exports: { import: './lib/index.js' } }),
  'lib/index.js': "export { add as sum } from './add.js'\n", 'lib/add.js': 'export const add = (a, b) => a + b\n',
} }))
