// A file of numbers while someone changes it in a form. What is typed is
// saved a moment later, also when the form is closed by then.
import { useEffect, useState } from 'preact/hooks'
import { csvOf, tableOf } from '../core/tableText.js'
import { loadDataFile, saveDataFile } from './api.js'

export function createDataFile(file, { load = loadDataFile, save = saveDataFile, wait = 500 } = {}) {
  // `saved` is the text in the file, `first` the one it had before the first change here.
  let state = { file, table: null, error: null, changed: false }
  let saved = null, first = null, timer = null, writing = null
  const listeners = new Set()
  const set = next => { state = { ...state, ...next }; for (const listener of listeners) listener(state) }
  // A column that was emptied goes, as an emptied row does.
  const textNow = () => { const { rows } = state.table; return csvOf({ ...state.table, rows: rows.map(row => row.filter((_, column) => rows.some(other => other[column]?.trim()))) }) }

  async function read() {
    // What waits to be saved is newer than the file.
    if (timer || writing) return
    try {
      const { text } = await load(file)
      if (timer || writing || (text === saved && state.table)) return
      saved = text
      first = null
      set({ table: tableOf(text), error: null, changed: false })
    } catch (error) { if (!timer && !writing) set({ error: error.message, table: error.status === 404 ? null : state.table }) }
  }
  function flush() {
    if (!timer) return writing ?? Promise.resolve()
    clearTimeout(timer)
    timer = null
    const before = writing ?? Promise.resolve()
    const mine = writing = before.then(async () => {
      const text = state.restored ?? textNow()
      if (text === saved) return
      try {
        await save(file, text, saved)
        saved = text
        set({ error: null })
      } catch (error) {
        if (error.status !== 409) return set({ error: error.message })
        // Someone else's numbers are never written over.
        saved = null
        first = null
        const now = await load(file).catch(() => null)
        if (now) { saved = now.text; set({ table: tableOf(now.text), changed: false }) }
        set({ error: 'The file was changed elsewhere in the meantime. Its new numbers are shown here; please repeat your change.' })
      }
    }).finally(() => { if (writing === mine) writing = null })
    return mine
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(flush, wait) }
  return {
    get state() { return state },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    read, flush,
    change(rows) {
      if (saved == null) return
      first ??= saved
      set({ table: { ...state.table, rows }, changed: true, restored: null })
      later()
    },
    /** The file as it was before the first change here, to the letter. */
    restore() {
      if (first == null) return
      set({ table: tableOf(first), changed: false, restored: first })
      first = null
      later()
      flush()
    },
  }
}

const open = new Map()
export function openDataFile(file) {
  if (!open.has(file)) open.set(file, createDataFile(file))
  return open.get(file)
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { for (const one of open.values()) one.flush() })

/** The file as { table, error, changed } with `change` and `restore`; null without a name. */
export function useDataFile(file) {
  const one = file ? openDataFile(file) : null
  const [, draw] = useState(null)
  useEffect(() => {
    if (!one) return
    const off = one.subscribe(draw)
    one.read()
    // Back from the spreadsheet that has saved it.
    window.addEventListener('focus', one.read)
    return () => { off(); window.removeEventListener('focus', one.read); one.flush() }
  }, [one])
  return one && { ...one.state, change: one.change, restore: one.restore }
}
