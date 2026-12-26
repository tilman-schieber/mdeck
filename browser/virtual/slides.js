// virtual:slides: the kept deck, and its other languages (talk.en.md beside
// talk.de.md).
import { deck, deckLanguages, deckPath, expanded } from '../deck.js'
import { deckRoot } from '../paths.js'
import { readFileSync } from '../node/fs.js'
import { languageOfFile } from '../../src/core/languages.js'

const all = deckLanguages()
export const language = languageOfFile(deck.file)?.lang ?? all.find(({ file }) => file === deck.file)?.lang ?? null
const source = expanded(deckPath, deck.source)
export default source
const others = all.filter(({ file }) => file !== deck.file)
export const languages = others.length
  ? { [language]: source, ...Object.fromEntries(others.map(({ lang, file }) => [lang, expanded(`${deckRoot}/${file}`, readFileSync(`${deckRoot}/${file}`))])) }
  : {}
