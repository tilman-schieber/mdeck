// Renders the pictures of the example talks that the web editor shows where one
// chooses how to start: browser/public/_mdeck/examples/<id>.webp.
//   node tools/example-images.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchChrome } from '../src/build/chrome.js'
import { EXAMPLES } from '../src/start/newTalk.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'browser/public/_mdeck/examples')
// The slide that tells most about a talk, where it is not the first.
const SLIDE = { 'project-update': 3 }
mkdirSync(out, { recursive: true })
for (const { id, file } of EXAMPLES) {
  const temp = mkdtempSync(resolve(tmpdir(), 'mdeck-example-'))
  try {
    execFileSync(process.execPath, [resolve(root, 'bin/mdeck.js'), 'build', resolve(root, 'examples', id, file), '-o', resolve(temp, 'deck.html')], { cwd: root, stdio: 'pipe' })
    const browser = await launchChrome({ dir: temp })
    try {
      const page = await browser.open(`deck.html?embedded=1&palette=&appearance=#${SLIDE[id] ?? 1}`)
      await page.waitForDeck()
      writeFileSync(resolve(out, `${id}.webp`), await page.screenshot({ width: 640, height: 360, format: 'webp' }))
      console.log('wrote', `${id}.webp`)
    } finally { await browser.close() }
  } finally { rmSync(temp, { recursive: true, force: true }) }
}
