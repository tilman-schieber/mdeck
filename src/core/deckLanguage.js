import { parseSlides } from './parseSlides.js'

/** The language a deck's settings name; English when they name none, as everywhere. */
export function langOfSource(source) {
  let lang
  try { lang = parseSlides(source).deckConfig?.lang } catch {}
  return typeof lang === 'string' && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang) ? lang : 'en'
}
