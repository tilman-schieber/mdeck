import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, rmSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { buildDocs } from '../docs/site/build.js'
import { buildHomepage } from '../homepage/build.js'
import { launchChrome } from '../src/build/chrome.js'
import { parseSlides } from '../src/core/parseSlides.js'

const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-docs-check-'))
let browser
try {
  // As at https://mdeck.tilmans.ch: the homepage, and the guides in docs/.
  const docs = resolve(dir, 'docs')
  await Promise.all([buildDocs({ outDir: docs }), buildHomepage(dir)])
  const pages = [resolve(dir, 'index.html'), ...readdirSync(docs).filter(name => name.endsWith('.html')).map(name => resolve(docs, name))]
  for (const file of pages) {
    for (const [, link] of readFileSync(file, 'utf8').matchAll(/(?:href|src)="([^"]+)"/g)) {
      const [path, anchor] = link.replace(/&amp;/g, '&').split('#')
      // The gallery comes from its own repository.
      if (/^[a-z]+:|^themes\//.test(path) || !(path || anchor)) continue
      let target = path.split('?')[0] ? resolve(file, '..', path.split('?')[0]) : file
      if (/(^|\/)$/.test(path.split('?')[0]) && path) target = resolve(target, 'index.html')
      assert.ok(existsSync(target), `${file.slice(dir.length + 1)} links to ${link}, which is not there`)
      if (anchor && target.endsWith('.html') && !target.includes('/examples/')) assert.ok(readFileSync(target, 'utf8').includes(`id="${anchor}"`), `${file.slice(dir.length + 1)} links to ${link}, which has no such place`)
    }
  }
  browser = await launchChrome({ dir, timeout: 45000 })
  const page = await browser.open('docs/reusable-layouts.html')
  assert.ok(await page.waitFor("!!document.querySelector('[data-preview] [data-theme]')"))
  const theme = parseSlides(readFileSync('docs/site/examples/custom-layouts/slides.md', 'utf8')).deckConfig.theme
  assert.equal(await page.evaluate("document.querySelector('[data-preview] [data-theme][aria-checked=true]').dataset.theme"), theme, 'picker starts on the deck theme')
  assert.ok(await page.evaluate("document.querySelectorAll('[data-preview] [data-theme] img').length >= 6"), 'every built-in theme shows as a picture')
  await page.evaluate("document.querySelector('[data-preview] iframe').scrollIntoView()")
  assert.ok(await page.waitFor("!!document.querySelector('[data-preview] iframe')?.contentDocument?.getElementById('deck-theme')"))
  const before = await page.evaluate("document.querySelector('[data-preview] iframe').contentDocument.getElementById('deck-theme').textContent")
  await page.evaluate("document.querySelector('[data-preview] [data-theme=academic]').click()")
  // Academic starts light with its default palette, nordic.
  assert.ok(await page.waitFor("document.querySelector('[data-preview] iframe')?.contentDocument?.getElementById('deck-palette')?.textContent?.includes('#1f6f9f')"))
  const after = await page.evaluate("document.querySelector('[data-preview] iframe').contentDocument.getElementById('deck-theme').textContent")
  assert.notEqual(after, before, 'picker actually changes the iframe theme')
  const address = new URL(await page.evaluate("document.querySelector('[data-preview] iframe').src"))
  assert.equal(address.searchParams.get('theme'), 'academic')
  assert.equal(address.searchParams.has('design'), false)
  // Light or dark, on the same theme.
  await page.evaluate("document.querySelector('[data-preview] [data-set-appearance=dark]').click()")
  const dark = new URL(await page.evaluate("document.querySelector('[data-preview] iframe').src"))
  assert.deepEqual([dark.searchParams.get('theme'), dark.searchParams.get('appearance')], ['academic', 'dark'])
  assert.equal(await page.evaluate("document.querySelector('[data-preview] [data-set-appearance=dark]').getAttribute('aria-checked')"), 'true')
  const home = await browser.open('index.html')
  assert.ok(await home.waitFor("!!document.querySelector('[data-preview] [data-theme]')"), 'the homepage opens')
  await home.evaluate("document.querySelector('[data-preview] iframe').scrollIntoView()")
  assert.ok(await home.waitFor("!!document.querySelector('[data-preview] iframe')?.contentDocument?.querySelector('deck-stage')?.length"), 'the homepage shows its example talk')
  await home.evaluate("document.querySelector('[data-preview] [data-theme=glass]').click()")
  assert.equal(new URL(await home.evaluate("document.querySelector('[data-preview] iframe').src")).searchParams.get('theme'), 'glass')
  console.log('Documentation checks passed: links lead somewhere, the homepage shows its talk, site builds, initial theme matches the deck, theme pictures and light or dark change the preview.')
} finally { await browser?.close(); rmSync(dir, { recursive: true, force: true }) }
