// The deck's formatted references. What formats them is large and is only
// loaded for a deck that has some.
import { deckPath, expanded } from './deck.js'
import { deckRoot } from './paths.js'
import { existsSync, readdirSync, readFileSync } from './node/fs.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { languageOfFile, languageFiles } from '../src/core/languages.js'
import { basename, resolve } from './node/path.js'

export let current = { default: null, languages: {}, sample: null }

// The design page's preview shows the sample deck, which cites works of its own.
const inDesign = () => window.parent !== window && /\/design\.html$/.test(window.parent.location.pathname)
const ofSample = async () => (await import('../src/build/bibliography.js')).sampleBibliography()

export const useReferences = references => { current = references }

// Whether the deck names a file for its references that this page has not read.
export function namesNewFile(source) {
  const { bibliography, csl } = parseSlides(source).deckConfig ?? {}
  return [bibliography, /\.csl$/i.test(csl) ? csl : null].flat().filter(Boolean).some(file => !existsSync(resolve(deckRoot, String(file))))
}

export async function format(path, source) {
  const text = expanded(path, source)
  if (!parseSlides(text).deckConfig?.bibliography) return null
  const { resolveBibliography } = await import('../src/build/bibliography.js')
  const bibliography = await resolveBibliography(path, text)
  for (const { message } of bibliography?.diagnostics ?? []) console.warn(message)
  return bibliography
}

export async function formatReferences(source) {
  const file = basename(deckPath)
  const own = await format(deckPath, source)
  const language = languageOfFile(file)?.lang
  const others = language ? languageFiles(file, readdirSync(deckRoot)).filter(other => other.file !== file) : []
  const languages = {}
  for (const { lang, file: other } of others) languages[lang] = await format(`${deckRoot}/${other}`, readFileSync(`${deckRoot}/${other}`))
  if (others.length) languages[language] = own
  current = { default: own, languages, sample: inDesign() ? await ofSample() : null }
  return current
}
