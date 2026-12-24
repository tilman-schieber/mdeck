// virtual:slides: the kept deck, and its other languages (talk.en.md beside
// talk.de.md).
import { deck, deckPath, expanded } from '../deck.js'
import { deckRoot } from '../paths.js'
import { readdirSync, readFileSync } from '../node/fs.js'
import { languageOfFile, languageFiles } from '../../src/core/languages.js'

export const language = languageOfFile(deck.file)?.lang ?? null
const source = expanded(deckPath, deck.source)
export default source
const others = language ? languageFiles(deck.file, readdirSync(deckRoot)).filter(({ file }) => file !== deck.file) : []
export const languages = others.length
  ? { [language]: source, ...Object.fromEntries(others.map(({ lang, file }) => [lang, expanded(`${deckRoot}/${file}`, readFileSync(`${deckRoot}/${file}`))])) }
  : {}
