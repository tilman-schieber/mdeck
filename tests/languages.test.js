import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createServer as createHttpServer } from 'node:http'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { languageOfFile, languageFiles, textDirection, preferredLanguage, languageName } from '../src/core/languages.js'
import { slidesPlugin, slidesModuleCode } from '../src/build/slidesPlugin.js'

test('a file name names its language with a language code', () => {
  assert.deepEqual(languageOfFile('talk.de.md'), { name: 'talk', lang: 'de' })
  assert.deepEqual(languageOfFile('my.talk.en.md'), { name: 'my.talk', lang: 'en' })
  assert.deepEqual(languageOfFile('talk.de-CH.md'), { name: 'talk', lang: 'de-CH' })
  for (const name of ['talk.md', 'talk.v1.md', 'talk.ok.md', 'talk.xx.md', 'talk.de.txt']) assert.equal(languageOfFile(name), null, name)
})

test('the same deck in other languages: only with a second one', () => {
  const folder = ['talk.en.md', 'talk.de.md', 'talk.md', 'other.fr.md', 'talk.en.drawings.json']
  assert.deepEqual(languageFiles('talk.en.md', folder), [{ lang: 'de', file: 'talk.de.md' }, { lang: 'en', file: 'talk.en.md' }])
  assert.deepEqual(languageFiles('other.fr.md', folder), [])
  assert.deepEqual(languageFiles('talk.md', folder), [])
})

async function slidesModule(deck, options) {
  const server = await createServer({
    configFile: false, root: resolve(deck, '..'), plugins: [slidesPlugin(deck, options)], appType: 'custom',
    cacheDir: resolve(deck, '../cache'), optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: { server: createHttpServer() } }, logLevel: 'silent',
  })
  try { return await server.ssrLoadModule('virtual:slides') } finally { await server.close() }
}

test('mdeck run brings the other languages; a build has one', async () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-languages-'))
  try {
    const deck = resolve(dir, 'talk.en.md')
    writeFileSync(deck, '# Enzyme kinetics\n')
    writeFileSync(resolve(dir, 'talk.de.md'), '# Enzymkinetik\n')
    const run = await slidesModule(deck, { languages: true })
    assert.equal(run.default, '# Enzyme kinetics\n')
    assert.equal(run.language, 'en')
    assert.deepEqual(run.languages, { en: '# Enzyme kinetics\n', de: '# Enzymkinetik\n' })
    const built = await slidesModule(deck, {})
    assert.equal(built.language, 'en')
    assert.deepEqual(built.languages, {})
    rmSync(resolve(dir, 'talk.de.md'))
    assert.deepEqual((await slidesModule(deck, { languages: true })).languages, {}, 'one language shows no switch')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('Farsi, Arabic and Hebrew run from right to left', () => {
  for (const lang of ['fa', 'ar', 'he', 'ur-PK']) assert.equal(textDirection(lang), 'rtl', lang)
  for (const lang of ['en', 'de-CH', 'hi', '', undefined]) assert.equal(textDirection(lang), 'ltr', String(lang))
})

test('a reader gets the language of their browser, else none', () => {
  const deck = ['ar', 'de-CH', 'en']
  assert.equal(preferredLanguage(['de-CH', 'en'], deck), 'de-CH')
  assert.equal(preferredLanguage(['de-AT', 'en'], deck), 'de-CH', 'the same language of another region')
  assert.equal(preferredLanguage(['fr', 'EN-us'], deck), 'en', 'the dearest language the deck has')
  assert.equal(preferredLanguage(['fr', 'hi'], deck), null)
  assert.equal(preferredLanguage(undefined, deck), null)
  assert.equal(languageName('de'), 'Deutsch')
})

const evaluate = code => import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

test('a picture several languages show travels once in the file', async () => {
  const picture = `data:image/png;base64,${'iVBORw0KGgo'.repeat(40)}`
  const own = `data:image/png;base64,${'R0lGODlhAQAB'.repeat(40)}`
  const en = `# Kinetics\n\n![](${picture})\n\n![](${own})\n`, de = `# Kinetik\n\n![](${picture})\n\n![](${picture})\n`
  const code = slidesModuleCode(en, 'en', { en, de })
  assert.equal(code.split(picture).length - 1, 1, 'the shared picture is written once')
  const built = await evaluate(code)
  assert.equal(built.default, en)
  assert.equal(built.language, 'en')
  assert.deepEqual({ ...built.languages }, { en, de })
  const single = await evaluate(slidesModuleCode(en, null))
  assert.equal(single.default, en)
  assert.deepEqual(single.languages, {})
})

test('a language named in the file name formats citations and collects themed SVGs across sibling languages', async () => {
  const { copyFileSync } = await import('node:fs')
  const { resolveBibliography } = await import('../src/build/bibliography.js')
  const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-lang-assets-'))
  try {
    copyFileSync(resolve('tests/fixtures/bibliography/refs.json'), resolve(dir, 'refs.json'))
    writeFileSync(resolve(dir, 'fig-de.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="var(--accent)"/></svg>')
    const en = resolve(dir, 'talk.en.md'), de = resolve(dir, 'talk.de.md')
    writeFileSync(en, '---\nbibliography: refs.json\n---\n# EN\n\nSee [@jones2019, p. 3].\n')
    writeFileSync(de, '---\nbibliography: refs.json\n---\n# DE\n\nSiehe [@jones2019, p. 3].\n\n![](./fig-de.svg)\n')
    const deBib = await resolveBibliography(de, '---\nbibliography: refs.json\n---\n# DE\n\nSiehe [@jones2019, p. 3].\n')
    assert.equal(deBib.clusters['[@jones2019, p. 3]'], '(Jones, 2019, S. 3)', 'German locale inferred from talk.de.md')
    const server = await createServer({
      configFile: false, root: dir, plugins: [slidesPlugin(en, { languages: true })], appType: 'custom',
      cacheDir: resolve(dir, 'cache'), optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, hmr: { server: createHttpServer() } }, logLevel: 'silent',
    })
    try {
      const svgs = await server.ssrLoadModule('virtual:deck-svgs')
      assert.ok(svgs.default['./fig-de.svg'], 'sibling language themed SVG is bundled')
      const bib = await server.ssrLoadModule('virtual:bibliography')
      assert.equal(bib.languages.en.clusters['[@jones2019, p. 3]'], '(Jones, 2019, p. 3)')
      assert.equal(bib.languages.de.clusters['[@jones2019, p. 3]'], '(Jones, 2019, S. 3)')
    } finally { await server.close() }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
