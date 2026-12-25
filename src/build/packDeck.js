// One .mdeck file from a deck's folder: the slides with what they use, to pass
// on or to open in the browser editor. Only what the deck names goes in, since
// other files and talks may lie in the same folder.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, relative, resolve, sep } from 'node:path'
import { cleanPath, deckZip } from '../core/deckFiles.js'
import { inkFileFor } from '../core/ink.js'
import { languageOfFile } from '../core/languages.js'
import { parseSlides } from '../core/parseSlides.js'
import { resultsFileFor } from '../core/results.js'
import { loadRegistry } from '../extensions/discover.js'
import { collectLocalAssetRefs, outsideCodeFences } from './assetRefs.js'
import { bibliographyFiles, styleFile } from './bibliography.js'
import { componentFolders, isFolder } from './components.js'
import { expandDeck } from './include.js'
import { deckLanguages } from './slidesPlugin.js'

const isFile = path => { try { return statSync(path).isFile() } catch { return false } }
const decoded = ref => { try { return decodeURI(ref) } catch { return ref } }

function filesIn(dir) {
  return readdirSync(dir, { withFileTypes: true }).filter(entry => cleanPath(entry.name)).flatMap(entry => {
    const path = resolve(dir, entry.name)
    return isFolder(path) ? (entry.isSymbolicLink() ? [] : filesIn(path)) : isFile(path) ? [path] : []
  })
}

// Paths in quotes, brackets or settings, whatever reads them: a data file of a
// deck's own component is named in no way mdeck knows.
const PATHS = /(?:["'(=]|:[ \t]+)([^\s"'()<>]+\.[a-z0-9]{1,5})(?![\w.])/gi
const pathsIn = text => [...text.matchAll(PATHS)].map(match => match[1])

// The deck's other languages: talk.de.md beside talk.en.md, or beside talk.md.
function translations(abs) {
  const beside = languageOfFile(basename(abs)) ? deckLanguages(abs).map(({ file }) => file)
    : readdirSync(dirname(abs)).filter(name => languageOfFile(name)?.name === basename(abs).replace(/\.md$/i, '')).map(name => resolve(dirname(abs), name))
  return beside.filter(file => file !== abs)
}

// talk.de.md is called talk; slides.md is called as its folder.
export function packName(file) {
  const own = languageOfFile(basename(file))?.name ?? basename(file).replace(/\.md$/i, '')
  return own === 'slides' ? basename(dirname(resolve(file))) || 'talk' : own
}

// The theme and palette of `decks` (the deck and its other languages) when they
// are installed on this computer only: [path in the deck, file].
export function installedLook(abs, decks = [abs, ...translations(abs)]) {
  const { themes, palettes } = loadRegistry(abs)
  const look = new Map()
  for (const deck of decks) {
    const { theme = 'neue', palette } = parseSlides(readFileSync(deck, 'utf8')).deckConfig ?? {}
    for (const record of [themes[theme], palettes[palette], palettes[themes[theme]?.manifest.palette]]) {
      if (record?.source !== 'user') continue
      for (const file of filesIn(record.dir)) look.set(`extensions/${record.kind}s/${record.id}/${relative(record.dir, file).split(sep).join('/')}`, file)
    }
  }
  return look
}

// Returns { data, files, missing }: the file's bytes, the paths in it, and
// what the deck uses from outside its folder, which stays behind.
export function packDeck(deckFile) {
  const abs = resolve(deckFile), root = dirname(abs)
  const taken = new Map(), missing = new Set()
  const take = (path, { asked = true } = {}) => {
    if (path === abs || !isFile(path)) return
    const inside = relative(root, path).split(sep).join('/')
    if (inside.startsWith('../') || resolve(root, inside) !== path) { if (asked) missing.add(inside); return }
    if (cleanPath(inside)) taken.set(cleanPath(inside), path)
  }
  const takeRefs = (refs, dir, options) => {
    for (const ref of refs) for (const path of new Set([ref, decoded(ref)])) take(resolve(dir, path), options)
  }

  const decks = [abs, ...translations(abs)]
  for (const deck of decks) {
    take(deck)
    const { source, files: included } = expandDeck(deck)
    const { deckConfig } = parseSlides(source)
    takeRefs(collectLocalAssetRefs(source), root)
    for (const file of [...bibliographyFiles(deck, deckConfig), styleFile(deck, deckConfig)].filter(Boolean)) take(file)
    for (const file of [deck, ...included]) {
      take(file)
      outsideCodeFences(readFileSync(file, 'utf8'), text => { takeRefs(pathsIn(text), dirname(file), { asked: false }); return text })
    }
    for (const { dir } of componentFolders(deck, source)) if (isFolder(dir)) filesIn(dir).forEach(file => take(file))
    for (const file of [inkFileFor(deck), resultsFileFor(deck)]) take(file)
  }
  const extensions = resolve(root, 'extensions')
  if (isFolder(extensions)) filesIn(extensions).forEach(file => take(file))
  for (const file of [...taken.values()]) {
    if (/\.(jsx?|css)$/i.test(file)) { const paths = pathsIn(readFileSync(file, 'utf8')); takeRefs(paths, dirname(file), { asked: false }); takeRefs(paths, root, { asked: false }) }
  }

  for (const [path, file] of installedLook(abs, decks)) taken.set(path, file)

  const files = Object.fromEntries([...taken].map(([path, file]) => [path, new Uint8Array(readFileSync(file))]))
  const data = deckZip({ file: basename(abs), folder: packName(abs), source: readFileSync(abs, 'utf8'), files })
  return { data, files: [basename(abs), ...taken.keys()], missing: [...missing] }
}

// Where it is written: `given` (a file or a folder), or beside where mdeck runs.
export function packTarget(deckFile, given = null) {
  const name = `${packName(deckFile)}.mdeck`
  if (!given) return resolve(name)
  if (/[/\\]$/.test(given) || (existsSync(given) && isFolder(given))) return resolve(given, name)
  return resolve(/^\.(mdeck|zip)$/i.test(extname(given)) ? given : `${given}.mdeck`)
}
