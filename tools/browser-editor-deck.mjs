// A deck that uses everything a deck folder can hold, as a zip, for
// tools/browser-editor-check.mjs.
import { zipSync, strToU8 } from 'fflate'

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
  'components/counter.css': '.counter { outline: 3px solid rgb(1, 2, 3); }\n',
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
