// virtual:deck-data and virtual:deck-svgs: looked up when a slide names a
// file, so that one named while editing shows at once.
import { files } from '../node/fs.js'
import { resolve } from '../node/path.js'
import { deckRoot } from '../paths.js'
import { svgMarkup } from '../../src/build/assetRefs.js'

const textOf = ref => {
  if (typeof ref !== 'string' || !ref) return undefined
  return files.get(resolve(deckRoot, ref).normalize('NFC')) ?? undefined
}
const lookup = read => new Proxy({}, { get: (_, ref) => read(ref) })

export const data = lookup(textOf)
// Only those that use the theme's colours; others are shown as pictures.
export const svgs = lookup(ref => {
  const text = /\.svg$/i.test(String(ref)) ? textOf(ref) : undefined
  return text && /var\(--/.test(text) ? svgMarkup(text) : undefined
})
