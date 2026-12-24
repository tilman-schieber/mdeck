// Themes and palettes on the sample deck (src/editor/sampleDeck.js), in a
// real browser: the check behind `npm run test:themes` and `mdeck themes
// build --check`, and the preview pictures of the theme repository. Each
// look is checked light and dark on every slide, and fails when content does
// not fit, text is cut off at the slide's edge, text is hard to read on what
// is behind it, or the page reports an error. Needs Chrome (MDECK_CHROME).
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { launchChrome } from './chrome.js'
import { frameworkRoot } from '../paths.js'
import { sampleDeck, SAMPLE_PICTURE, SAMPLE_REFERENCES, SAMPLE_REFERENCES_FILE } from '../editor/sampleDeck.js'
import { loadRegistry } from '../extensions/discover.js'
import { MEASURE } from './measureSlide.js'

// Runs in the page before the deck: keeps what the page reports.
export const RECORDER = `window.__report = [];
for (const level of ['warn', 'error']) { const original = console[level]; console[level] = (...args) => { window.__report.push(level + ': ' + args.map(String).join(' ')); original.apply(console, args) } }
addEventListener('error', event => window.__report.push('error: ' + event.message))
addEventListener('unhandledrejection', event => window.__report.push('error: ' + (event.reason?.message ?? event.reason)))`

// Builds the sample deck with `extensions` ({ id: folder }) beside it into
// `outDir`, as a folder to host. Installed user extensions are left out, so
// the result depends only on what is given. Returns the registry it used.
export function buildSampleDeck({ extensions = {}, outDir }) {
  const temp = mkdtempSync(resolve(tmpdir(), 'mdeck-sample-'))
  try {
    writeFileSync(resolve(temp, 'slides.md'), sampleDeck())
    writeFileSync(resolve(temp, 'picture.svg'), SAMPLE_PICTURE)
    writeFileSync(resolve(temp, SAMPLE_REFERENCES_FILE), SAMPLE_REFERENCES)
    // Keyed by id, or by "kind:id" to keep a theme and a palette of one name apart.
    for (const [key, dir] of Object.entries(extensions)) cpSync(dir, resolve(temp, 'extensions', ...key.split(':').map((part, i, all) => all.length > 1 && i === 0 ? `${part}s` : part)), { recursive: true })
    mkdirSync(resolve(temp, 'home'))
    execFileSync(process.execPath, [resolve(frameworkRoot, 'bin/mdeck.js'), 'build', resolve(temp, 'slides.md'), '-o', resolve(outDir, 'index.html')],
      { cwd: temp, stdio: 'pipe', env: { ...process.env, MDECK_HOME: resolve(temp, 'home') } })
    return loadRegistry(resolve(temp, 'slides.md'), { userRoot: null })
  } finally { rmSync(temp, { recursive: true, force: true }) }
}

// The sample deck built with `extensions`, opened in Chrome for `use({ open })`.
export async function withSampleDeck({ extensions = {} } = {}, use) {
  const temp = mkdtempSync(resolve(tmpdir(), 'mdeck-sample-'))
  try {
    buildSampleDeck({ extensions, outDir: resolve(temp, 'out') })
    const browser = await launchChrome({ dir: resolve(temp, 'out') })
    try {
      // A page with the deck in a look, recording what it reports.
      const open = async ({ theme, palette = '', appearance = '' }) => {
        const page = await browser.open('about:blank')
        await page.send('Page.enable')
        await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER })
        await page.send('Page.navigate', { url: `${browser.origin}/index.html?embedded=1&theme=${theme}&palette=${palette}&appearance=${appearance}#1` })
        await page.waitFor("location.href.includes('index.html')")
        await page.waitForDeck()
        return page
      }
      return await use({ open })
    } finally { await browser.close() }
  } finally { rmSync(temp, { recursive: true, force: true }) }
}

export const settle = page => page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60))))')

// Every slide of each look ({ theme, palette }), light and dark; returns the
// problems found, one line each.
export function checkLooks(looks, { extensions = {} } = {}) {
  return withSampleDeck({ extensions }, async ({ open }) => {
    const failures = []
    for (const { theme, palette = '' } of looks) {
      for (const appearance of ['light', 'dark']) {
        const label = `${theme}${palette ? ` with ${palette}` : ''} (${appearance})`
        const page = await open({ theme, palette, appearance })
        await page.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false })
        const count = await page.evaluate("document.querySelector('deck-stage').length")
        for (let index = 0; index < count; index++) {
          await page.evaluate(`window.__index = ${index}; document.querySelector('deck-stage').goTo(${index})`)
          // Two frames: the stage shows the slide, then fit.js measures it.
          await settle(page)
          for (const problem of await page.evaluate(MEASURE)) failures.push(`${label}, slide ${index + 1}: ${problem}`)
        }
        for (const line of await page.evaluate('window.__report')) failures.push(`${label}: ${line}`)
        await page.close()
      }
    }
    return failures
  })
}

// The size of a theme's icon in lists, in CSS pixels; drawn at twice that
// for sharp screens.
export const ICON = { width: 96, height: 54, scale: 2 }

// Pictures of looks on the sample deck, as WebP: { file, theme, palette,
// slide, icon } each, slide counting from 1. `icon`, if given, is a second
// file with the same slide at icon size: small enough for a list, and still
// showing the theme's type, colours and shapes.
export function renderPreviews(shots, { extensions = {}, width = 960, height = 540 } = {}) {
  return withSampleDeck({ extensions }, async ({ open }) => {
    for (const { file, theme, palette = '', slide = 1, icon = null } of shots) {
      const page = await open({ theme, palette })
      if (slide > 1) { await page.evaluate(`document.querySelector('deck-stage').goTo(${slide - 1})`); await settle(page) }
      mkdirSync(resolve(file, '..'), { recursive: true })
      writeFileSync(file, await page.screenshot({ width, height, format: 'webp' }))
      if (icon) {
        mkdirSync(resolve(icon, '..'), { recursive: true })
        writeFileSync(icon, await page.screenshot({ ...ICON, format: 'webp' }))
      }
      await page.close()
    }
  })
}
