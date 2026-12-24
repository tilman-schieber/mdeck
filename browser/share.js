// Hands the kept deck out, as `mdeck send`, `pdf` and `publish` do: one HTML
// file for readers, made from `_mdeck/reader.html`, or the print page.
import { deckPath, embedded, expanded, installedLook, openCache, readAgain, registry, base } from './deck.js'
import { deckRoot } from './paths.js'
import { existsSync, files } from './node/fs.js'
import { resolve } from './node/path.js'
import { fileUrl } from './store.js'
import { format } from './references.js'
import { compile, prepareCode } from './code.jsx'
import { drawnInk, savedInk } from './ink.js'
import { readerHtml } from './readerFile.js'
import { readResults } from './deckWrites.js'
import { cleanAssetRef, collectLocalAssetRefs, dataFiles, themedSvgs } from '../src/build/assetRefs.js'
import { expandDeck } from '../src/build/include.js'
import { inlineFonts } from '../src/build/fontFaces.js'
import { inlineAssets, sharedInk, sharedResults, sharedSource } from '../src/build/shareParts.js'
import { inkFileFor } from '../src/core/ink.js'
import { languageOfFile, languageFiles } from '../src/core/languages.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { resultsFileFor } from '../src/core/results.js'
import { validateDeck } from '../src/core/validateDeck.js'
import { manifestsOf } from '../src/extensions/discover.js'

const inDeck = file => file.slice(deckRoot.length + 1)

const dataUrlOf = blob => new Promise((done, fail) => {
  const reader = new FileReader()
  reader.onload = () => done(reader.result)
  reader.onerror = () => fail(reader.error)
  reader.readAsDataURL(blob)
})

async function keptDataUrl(path) {
  const kept = await (await openCache()).match(fileUrl(path, base))
  return kept ? dataUrlOf(new Blob([await kept.arrayBuffer()], { type: kept.headers.get('Content-Type') })) : null
}

// The text with its pictures and media set into it.
async function withAssets(text) {
  const themed = themedSvgs(deckPath, text)
  const urls = {}
  for (const ref of collectLocalAssetRefs(text)) {
    if (themed[ref]) continue
    const url = await keptDataUrl(inDeck(resolve(deckRoot, ref)))
    if (/^data:(image|video|audio)\//.test(url ?? '')) urls[ref] = url
  }
  return inlineAssets(text, ref => urls[cleanAssetRef(ref)] ?? null)
}

// The deck's components, layouts and dataviews, ready to run, with the files
// they name. Only code that may run here goes along.
async function codeFiles(trusted) {
  const texts = {}, compiled = {}, assets = {}
  const all = [...files.keys()].filter(file => file.startsWith(`${deckRoot}/`))
  const hasCode = trusted && all.some(file => file.endsWith('.jsx'))
  for (const file of all) {
    const path = inDeck(file)
    if (typeof files.get(file) === 'string' && (path.startsWith('extensions/') ? /\.(toml|jsx?|css|json|svg)$/ : hasCode ? /\.(jsx?|css)$|^components\// : /^components\/[^/]*\.jsx$/).test(path)) texts[path] = files.get(file)
  }
  if (hasCode) {
    await prepareCode()
    for (const path of Object.keys(texts)) if (/\.jsx?$/.test(path)) compiled[path] = compile(`${deckRoot}/${path}`)
    // The compiled code is what runs; the file only has to be there.
    for (const path of Object.keys(compiled)) texts[path] = ''
  }
  const code = [...Object.values(compiled), ...Object.values(texts)].join('\n')
  for (const file of all) {
    const path = inDeck(file)
    if (!texts[path] && !compiled[path] && !path.endsWith('.md') && code.includes(path.split('/').pop())) {
      if (typeof files.get(file) === 'string') texts[path] = files.get(file)
      assets[path] = await keptDataUrl(path)
    }
  }
  return { texts, compiled, assets }
}

/**
 * The deck as readers get it. `notes`, `activities` (polls), `drawings` and
 * `answers` say what goes along, `slides` which slides (numbers, or null for
 * all), `languages` whether its other languages do;
 * `session` is where its polls and position are, for devices that follow or steer.
 */
export async function sharedDeck({ notes = false, activities = true, drawings = true, answers = true, slides = null, languages = false, session = null } = {}) {
  const now = await readAgain()
  const parts = { notes, activities, slides }
  const shown = expanded(deckPath, now.source)
  const language = languageOfFile(now.file)?.lang
  const others = languages && language ? languageFiles(now.file, [...files.keys()].filter(file => file.startsWith(`${deckRoot}/`)).map(inDeck).filter(path => !path.includes('/'))).filter(({ file }) => file !== now.file) : []
  const own = sharedSource(shown, parts)
  const texts = { [now.file]: own }
  for (const { file } of others) texts[file] = sharedSource(expanded(`${deckRoot}/${file}`, files.get(`${deckRoot}/${file}`)), parts)

  const code = await codeFiles(now.trusted)
  const look = Object.entries(installedLook(now.source)).filter(([path]) => /\.(toml|css)$/.test(path))
  const out = { ...Object.fromEntries(look), ...code.texts }
  const references = { default: await format(deckPath, own), languages: {} }
  for (const { lang, file } of others) references.languages[lang] = await format(`${deckRoot}/${file}`, texts[file])
  if (others.length) references.languages[language] = references.default
  for (const text of Object.values(texts)) {
    for (const { file, text: data } of Object.values(dataFiles(deckPath, text))) out[inDeck(file)] = data
    for (const { file } of Object.values(themedSvgs(deckPath, text))) out[inDeck(file)] = files.get(file)
  }
  for (const [file, text] of Object.entries(texts)) out[file] = await withAssets(text)
  if (drawings) out[inkFileFor(now.file)] = JSON.stringify(sharedInk(drawnInk(now) ?? savedInk(now), shown, parts))
  if (answers) out[resultsFileFor(now.file)] = JSON.stringify(sharedResults(await readResults(), shown))
  const { source: _, ...record } = now
  return { deck: { ...record, source: out[now.file] }, files: out, references, compiled: code.compiled, assets: code.assets, session }
}

/** What `mdeck check` says about the deck. */
export async function problems() {
  const now = await readAgain()
  const { checkDeck, bibliographyDiagnostics } = await import('../src/build/check.js')
  const { diagnostics } = checkDeck(deckPath, registry(), now.source)
  const named = [...registry().warnings.map(message => ({ severity: 'warning', message })), ...diagnostics, ...await bibliographyDiagnostics(deckPath, now.source)]
  return named.map(d => ({ ...d, message: d.message.replaceAll(`${deckRoot}/`, ''), ...(d.file ? { file: inDeck(d.file) } : {}) }))
}

// Mistakes that would show readers an error instead of the slides stop it, as
// they stop a build; what is only missing is said. Returns what to say.
async function mistakes() {
  const now = await readAgain()
  const manifests = { layouts: manifestsOf(registry(), 'layout'), themes: manifestsOf(registry(), 'theme'), palettes: manifestsOf(registry(), 'palette') }
  const expansion = expandDeck(deckPath, { source: now.source })
  const errors = [...validateDeck(parseSlides(now.source), manifests), ...expansion.diagnostics].filter(d => d.severity === 'error')
  if (errors.length) throw new Error(`The deck has mistakes: ${errors.map(d => `line ${d.line}: ${d.message.replaceAll(`${deckRoot}/`, '')}`).join('; ')}`)
  const missing = collectLocalAssetRefs(expansion.source).filter(ref => !existsSync(resolve(deckRoot, ref)))
  return missing.length ? [`Not in the deck, so missing for readers too: ${missing.join(', ')}`] : []
}

/** One HTML file, and what could not be put into it. */
export async function readerFile(options) {
  const missing = await mistakes()
  const shared = await sharedDeck(options)
  const response = await fetch('./_mdeck/reader.html')
  if (!response.ok) throw new Error('The page for readers is missing on this site')
  const configs = Object.keys(shared.files).filter(path => path.endsWith('.md')).map(path => parseSlides(shared.files[path]).deckConfig ?? {})
  const fonts = [...new Set(configs.flatMap(config => registry().themes[config.theme ?? 'neue']?.manifest.fonts ?? []))]
  const get = async url => { const answer = await fetch(url); if (!answer.ok) throw new Error(`answered ${answer.status}`); return answer }
  const { css, warnings } = await inlineFonts(fonts, {
    textOf: async url => (await get(url)).text(),
    base64Of: async url => (await dataUrlOf(await (await get(url)).blob())).split(',')[1],
  })
  const config = parseSlides(shared.deck.source).deckConfig ?? {}
  const html = readerHtml(await response.text(), { deck: shared, lang: config.lang ?? languageOfFile(shared.deck.file)?.lang, title: config.meta?.title, fontCss: css })
  return { html, warnings: [...missing, ...warnings] }
}

/** Opens the print page in `tab`, which the click opened. */
export async function printDeck(tab, options) {
  await mistakes()
  window.mdeckPrint = await sharedDeck(options)
  tab.location = './?view=deck&print=1'
}

if (embedded) throw new Error('A file for readers does not hand itself out')
