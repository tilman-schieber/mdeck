// The talk's languages, one file each (core/languages.js), and how far they
// say the same (core/translations.js). The open one is the deck being edited;
// the others are read when the menu opens, as another program or tab may have
// changed them.
import { useEffect, useRef, useState } from 'preact/hooks'
import { parseSlides } from '../core/parseSlides.js'
import { setDeckConfig } from '../core/editDeck.js'
import { langOfSource } from '../core/deckLanguage.js'
import { englishName, fileInLanguage, languageFiles, languageName, languageOfFile } from '../core/languages.js'
import { countWork, readRecord, settleAll, startLanguage, versionOf, workFor, writeRecord } from '../core/translations.js'
import { slideTexts } from '../ai/review.js'
import { traitsOf } from '../ai/translate.js'
import { addLanguageFile, loadLanguages, openLanguageFile, saveLanguageRecord } from './api.js'

/** A language as the menus name it: Deutsch (German). */
export function fullName(lang) {
  const own = languageName(lang), english = englishName(lang)
  return own.toLowerCase() === english.toLowerCase() ? english : `${own} (${english})`
}
const things = (count, one, more = `${one}s`) => `${count} ${count === 1 ? one : more}`

/** What there is to do, in words: "2 slides changed, 1 new". */
export function wordsFor(count) {
  return [
    count.first && `${things(count.first, 'slide')} to translate`, count.update && `${things(count.update, 'slide')} changed`, count.compare && `${things(count.compare, 'slide')} to compare`,
    count.new && `${count.new} new`, count.remove && `${count.remove} taken out`, count.moves && `${count.moves} moved`, count.details && 'title and settings',
  ].filter(Boolean).join(', ')
}

/** `ready` once the deck is there; `flush` saves it. */
export function useLanguages({ state, stateRef, edit, flush }) {
  const [found, setFound] = useState(null) // { file, files, record }
  const [error, setError] = useState(null)
  const read = useRef(new Map())
  const refresh = async () => {
    try { const { file, files, record } = await loadLanguages(); setFound({ file, files, record: readRecord(record) }); setError(null) } catch (problem) { setError(problem.message) }
  }
  const ready = state.loaded && !state.designOnly
  useEffect(() => { if (ready) refresh() }, [ready])

  const { deck } = state
  const named = typeof deck?.deckConfig.lang === 'string' ? deck.deckConfig.lang : null
  const files = found && deck ? { ...found.files, [found.file]: state.source } : {}
  // Which files there are changes seldom; what is in the open one, with every letter.
  const others = found ? languageFiles(found.file, Object.keys(files), name => name === found.file ? named ?? 'en' : langOfSource(files[name])) : []
  const own = found && (others.find(({ file }) => file === found.file)?.lang ?? languageOfFile(found.file)?.lang ?? named)

  const versionIn = (file, lang) => {
    const source = files[file], before = read.current.get(file)
    if (before?.source === source && before.lang === lang) return before
    const parsed = file === found.file ? deck : parseSlides(source)
    const version = { source, lang, file, deck: parsed, ...versionOf(lang, slideTexts(parsed), parsed.deckConfig, traitsOf(parsed)) }
    read.current.set(file, version)
    return version
  }
  const version = lang => { const one = others.find(other => other.lang === lang); return one ? versionIn(one.file, lang) : null }
  const keep = async record => {
    setFound(now => now && { ...now, record })
    try { await saveLanguageRecord(writeRecord(record)) } catch (problem) { setError(problem.message) }
  }

  return {
    ready: !!found, error, refresh, own, named: !!named || !!(found && languageOfFile(found.file)), list: others, record: found?.record ?? null, version, keep,
    others: others.filter(({ file }) => file !== found.file),
    /** What there is to do in the open language so that it says what `lang` does. */
    workFrom: lang => { const from = version(lang), to = version(own); return from && to ? workFor(found.record, from, to) : null },
    /** Both ways, counted: { here, there }. */
    compare: lang => {
      const mine = version(own), other = version(lang)
      return { here: countWork(workFor(found.record, other, mine)), there: countWork(workFor(found.record, mine, other)) }
    },
    agree: lang => keep(settleAll(found.record, version(lang), version(own))),
    wish: found?.record.wishes[own] ?? '',
    setWish: text => { const { [own]: _, ...rest } = found.record.wishes; return keep({ ...found.record, wishes: text.trim() ? { ...rest, [own]: text.trim() } : rest }) },
    open: async (lang, query = {}) => {
      const { file } = others.find(other => other.lang === lang)
      await flush()
      await openLanguageFile(file, { slide: String(stateRef.current.selectedIndex + 1), ...query })
    },
    /** Starts another language as a copy of this one, and opens it. */
    add: async ({ from = own, lang, wish = '', ai = false }) => {
      const file = fileInLanguage(found.file, lang)
      if (found.files[file] !== undefined || lang.toLowerCase() === from.toLowerCase()) throw new Error(`The talk is in ${englishName(lang)} already`)
      // The language of a file that does not say it.
      if (!named && !languageOfFile(found.file)) {
        edit(now => setDeckConfig(now, { lang: from }))
        await new Promise(done => setTimeout(done, 30))
      }
      await flush()
      const { source, deck: now } = stateRef.current
      const mine = versionOf(from, slideTexts(now), now.deckConfig)
      await addLanguageFile(file, now.deckConfig.lang ? setDeckConfig(now, { lang }) : source)
      const record = startLanguage(found.record, mine, lang, mine)
      if (wish.trim()) record.wishes = { ...record.wishes, [lang]: wish.trim() }
      await saveLanguageRecord(writeRecord(record))
      await openLanguageFile(file, { slide: String(stateRef.current.selectedIndex + 1), from, ...(ai ? { ai: '1' } : {}) })
    },
  }
}
