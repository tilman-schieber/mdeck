// The deck's works for the editor's Sources panel: what is in each reference
// file, and writing a BibTeX file beside the deck. The browser-only editor
// uses this too, over its own files (browser/node/fs.js).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, resolve } from 'node:path'
import { parseSlides } from '../core/parseSlides.js'
import { parseReferences } from './bibliography.js'

const names = people => (people ?? []).map(person => person.literal ?? [person['non-dropping-particle'], person.family].filter(Boolean).join(' ')).filter(Boolean)
const summary = item => ({
  id: item.id, type: item.type ?? 'document', title: item.title ?? '', authors: names(item.author ?? item.editor),
  year: item.issued?.['date-parts']?.[0]?.[0] ?? null, container: item['container-title'] ?? item.publisher ?? '', url: item.DOI ? `https://doi.org/${item.DOI}` : item.URL ?? null,
})

/** [{ file, works, text?, error? }], `text` of files that can be changed here. */
export async function readReferences(deckPath) {
  const named = parseSlides(readFileSync(deckPath, 'utf8')).deckConfig?.bibliography
  return Promise.all([named ?? []].flat().filter(file => typeof file === 'string' && file).map(async file => {
    const path = resolve(dirname(deckPath), file)
    if (!existsSync(path)) return { file, works: [], error: 'The file is not there' }
    try {
      const text = readFileSync(path, 'utf8'), ext = extname(file)
      return { file, works: (await parseReferences(text, ext)).map(summary), ...(/^\.bib$/i.test(ext) ? { text } : {}) }
    } catch (error) { return { file, works: [], error: error.message } }
  }))
}

const refuse = (status, message) => Object.assign(new Error(message), { status })
const OWN = /^(?:\.\/)?[\w][\w. -]*\.bib$/i

/**
 * Writes a .bib file that the deck names, or a new one right beside it. `base`
 * is the text it had when it was read, null for a new one. Text that is no
 * BibTeX is refused.
 */
export async function writeReferences(deckPath, { file, text, base = null }) {
  if (typeof file !== 'string' || typeof text !== 'string') throw refuse(400, 'Expected { file, text, base }')
  const named = [parseSlides(readFileSync(deckPath, 'utf8')).deckConfig?.bibliography ?? []].flat()
  if (!/\.bib$/i.test(file) || !(named.includes(file) || OWN.test(file))) throw refuse(400, 'Only a .bib file of this talk can be changed')
  const path = resolve(dirname(deckPath), file)
  const now = existsSync(path) ? readFileSync(path, 'utf8') : null
  if (now !== base) throw refuse(409, 'The file was changed elsewhere. It is read again; please repeat the change.')
  try { await parseReferences(text, '.bib') } catch (error) { throw refuse(400, `This cannot be read as BibTeX: ${error.message.split('\n')[0]}`) }
  writeFileSync(path, text)
  return path
}
