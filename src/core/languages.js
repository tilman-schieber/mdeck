// A deck in several languages is one file per language, side by side:
// talk.en.md and talk.de.md. The file name says the language; the part before
// it names the deck, so files with the same name in other languages belong
// together. A language is a two-letter code, with a region if needed (de-CH).
// A deck that began in one language may keep its name: talk.md beside
// talk.de.md is in the language its settings name.

const LANGUAGE_FILE = /^(.+)\.([a-z]{2}(?:-[A-Za-z0-9]{2,8})?)\.md$/i

let names = null
try { names = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }) } catch {}
// `talk.v1.md` or `talk.ok.md` is not a language; Intl knows which codes are.
const isLanguage = code => {
  try { return !names || names.of(code) !== undefined } catch { return false }
}

/** `{ name, lang }` for `talk.de.md`, or null when the file name names no language. */
export function languageOfFile(fileName) {
  const match = LANGUAGE_FILE.exec(fileName)
  if (!match || !isLanguage(match[2])) return null
  return { name: match[1], lang: match[2] }
}

/** The name the languages of a deck share: talk for talk.de.md and for talk.md. */
export const sharedName = fileName => languageOfFile(fileName)?.name ?? fileName.replace(/\.md$/i, '')

/** The file of a deck in another language: talk.fr.md for talk.md and talk.de.md. */
export const fileInLanguage = (fileName, lang) => `${sharedName(fileName)}.${lang}.md`

/**
 * The languages among `fileNames` (one folder's files) that `fileName` is
 * written in, as `[{ lang, file }]` sorted by language, or an empty list when
 * there is no second language. `langOf(file)` gives the language of the file
 * whose name has none (core/deckLanguage.js); without it that file is left out.
 */
export function languageFiles(fileName, fileNames, langOf = () => null) {
  const name = sharedName(fileName)
  const found = fileNames
    .map(file => ({ file, language: languageOfFile(file) }))
    .filter(({ language }) => language && language.name === name)
    .map(({ file, language }) => ({ lang: language.lang, file }))
  const plain = found.length ? fileNames.find(file => file === `${name}.md`) : null
  const lang = plain && langOf(plain)
  // A file named for the language comes before one that only is in it.
  if (lang && !found.some(other => other.lang.toLowerCase() === lang.toLowerCase())) found.push({ lang, file: plain })
  if (found.length < 2 || !found.some(({ file }) => file === fileName)) return []
  return found.sort((a, b) => a.lang.localeCompare(b.lang))
}

/** Whether `code` names a language there is: de, de-CH, pt-BR. */
export const isLanguageCode = code => /^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/.test(code) && isLanguage(code)

/** A language's name in English, for the parts of mdeck that are in English. */
export function englishName(lang) {
  try { return names?.of(lang) ?? lang } catch { return lang }
}

/** A language's name in that language (Deutsch, English), or its code. */
export function languageName(lang) {
  try { return new Intl.DisplayNames([lang], { type: 'language' }).of(lang) ?? lang } catch { return lang }
}

/**
 * The one of `available` a reader who asks for `wanted` (the browser's
 * languages, the dearest first) reads best: the same code, else the same
 * language of another region (de-AT reads de, de reads de-CH); or null.
 */
export function preferredLanguage(wanted, available) {
  const base = code => String(code).toLowerCase().split('-')[0]
  for (const want of wanted ?? []) {
    if (typeof want !== 'string' || !want) continue
    const found = available.find(code => code.toLowerCase() === want.toLowerCase()) ?? available.find(code => base(code) === base(want))
    if (found) return found
  }
  return null
}

// Scripts written from right to left, by language; Intl knows it where the
// browser offers getTextInfo (not Firefox).
const RIGHT_TO_LEFT = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ku', 'nqo', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi'])

/** 'rtl' for a language written from right to left (fa, ar, he …), else 'ltr'. */
export function textDirection(lang) {
  if (typeof lang !== 'string' || !lang.trim()) return 'ltr'
  try {
    const locale = new Intl.Locale(lang.trim())
    const info = locale.getTextInfo?.() ?? locale.textInfo
    if (info?.direction) return info.direction
  } catch {}
  return RIGHT_TO_LEFT.has(lang.trim().toLowerCase().split('-')[0]) ? 'rtl' : 'ltr'
}
