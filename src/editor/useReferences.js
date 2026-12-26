// The works of the talk's reference files, and how they get in there. The
// deck names the files (`bibliography`); what someone types, pastes or looks up
// goes into a BibTeX file beside the slides.
import { useEffect, useRef, useState } from 'preact/hooks'
import { loadReferences, saveReferences } from './api.js'
import { addBibEntry, bibEntries, bibKey, changeBibEntry, removeBibEntry, withFreeKeys } from '../core/bibtex.js'

const OWN_FILE = n => `./references${n > 1 ? `-${n}` : ''}.bib`
export const DOI = /\b10\.\d{4,9}\/[^\s"<>{}]+[^\s"<>{}.,;)]/

/** An entry in BibTeX for a DOI, from the registry that every publisher reports to. */
export async function lookUpDoi(doi) {
  let answer
  try { answer = await fetch(`https://doi.org/${encodeURI(doi)}`, { headers: { Accept: 'application/x-bibtex' }, credentials: 'omit', referrerPolicy: 'no-referrer' }) } catch { throw new Error('doi.org cannot be reached. Are you online?') }
  const text = answer.ok ? await answer.text() : ''
  if (!bibEntries(text).length) throw new Error(`There is no work with the DOI ${doi}`)
  return text
}

export function useReferences({ state, patch }) {
  const { bibliography } = state.deck.deckConfig
  const named = [bibliography ?? []].flat().map(String)
  const key = JSON.stringify(named)
  const [files, setFiles] = useState(null)
  const [failed, setFailed] = useState(null)
  const read = useRef(null)
  const load = async () => {
    try { setFiles(await loadReferences()); setFailed(null) } catch (error) { setFailed(error.message) }
  }
  // What is read is what the saved deck names.
  const saved = state.status === 'saved'
  useEffect(() => { if (saved && read.current !== key) { read.current = key; load() } }, [key, saved])

  const works = (files ?? []).flatMap(({ works: found, file, text }) => found.map(work => ({ ...work, file, editable: text != null })))
    .filter((work, i, all) => all.findIndex(other => other.id === work.id) === i)
  const taken = works.map(work => work.id)
  const write = next => patch({ bibliography: next.length > 1 ? next : next[0], ...(next.length ? {} : { csl: undefined, nocite: undefined }) })
  // Into the first file that can be written; without one, into a new file.
  const change = async (work, file = files?.find(other => other.text != null)) => {
    try {
      if (file) return setFiles(await saveReferences(file.file, work(file.text), file.text))
      for (let n = 1; ; n++) {
        try { await saveReferences(OWN_FILE(n), work(''), null); write([...named, OWN_FILE(n)]); return } catch (error) { if (n > 9 || !/changed elsewhere/.test(error.message)) throw error }
      }
    } catch (error) { if (/changed elsewhere/.test(error.message)) load(); throw error }
  }
  return {
    files, works, failed, named, write,
    addFile: path => write([...named.filter(file => file !== path), path]),
    removeFile: path => write(named.filter(file => file !== path)),
    /** Adds BibTeX as it was pasted; returns the keys of its works. */
    async addText(text) {
      const { text: entries, keys } = withFreeKeys(text, taken)
      if (!keys.length) throw new Error('This is no BibTeX. It starts with @article{ or @book{')
      await change(before => addBibEntry(before, entries))
      return keys
    },
    async addWork({ type, fields }) {
      const id = bibKey({ author: fields.author, title: fields.title, year: fields.year }, taken)
      await change(before => addBibEntry(before, { type, id, fields }))
      return id
    },
    entryOf: work => { const file = files?.find(other => other.file === work.file); return file?.text == null ? null : bibEntries(file.text).find(entry => entry.id === work.id) ?? null },
    changeWork: (work, next) => change(before => changeBibEntry(before, work.id, next), files.find(other => other.file === work.file)),
    removeWork: work => change(before => removeBibEntry(before, work.id), files.find(other => other.file === work.file)),
  }
}
