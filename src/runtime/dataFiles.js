// The text of the data files the deck names, as the build bundled them. The
// editor gets new ones as a file, or the deck that names it, changes.
import initial from 'virtual:deck-data'
import { useEffect, useReducer } from 'preact/hooks'

let files = initial
const listeners = new Set()

export function dataFile(src) {
  const ref = String(src ?? '').trim()
  return files[ref] ?? files[ref.replace(/^\.\//, '')] ?? files[`./${ref}`] ?? null
}

export function useDataFile(src) {
  const [, draw] = useReducer(count => count + 1, 0)
  const text = src ? dataFile(src) : null
  // The file may have come between drawing this and listening.
  useEffect(() => { listeners.add(draw); if (src && dataFile(src) !== text) draw(); return () => listeners.delete(draw) }, [])
  return text
}

export function dataChanged(next = files) {
  files = next
  for (const listener of listeners) listener()
}

if (import.meta.hot) import.meta.hot.accept('virtual:deck-data', next => { if (next) dataChanged(next.default) })
