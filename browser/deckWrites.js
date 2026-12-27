// Stands in for src/runtime/deckWrites.js: times and answers go into the deck
// kept in this browser.
import { deckPath, embedded, store, openCache, addFile, base, readAgain, changing } from './deck.js'
import { fileUrl, putFile } from './store.js'
import { deckRoot } from './paths.js'
import { timesInto } from '../src/build/times.js'
import { normalizeResults, resultsFileFor, serializeResults, withRoom } from '../src/core/results.js'

const inDeck = file => file.slice(deckRoot.length + 1)
const bytes = text => new TextEncoder().encode(text)
export async function writeFile(file, text) {
  const cache = await openCache()
  await changing([inDeck(file)], () => putFile(cache, inDeck(file), bytes(text), { base }))
  await addFile(inDeck(file), new Response(text))
}

export const canSaveTimes = async () => !embedded

export async function saveTimes(ids, times) {
  const now = await readAgain()
  const { status, error, changed, writes = [] } = timesInto(deckPath, ids, times)
  if (status !== 200) throw new Error(error)
  for (const { file, source } of writes) {
    if (file !== deckPath) await writeFile(file, source)
    else if (!store.write(source, now.hash).ok) throw new Error('The deck was changed in another tab; try again')
  }
  return { changed }
}

const RESULTS = resultsFileFor(deckPath)
export async function readResults() {
  if (!globalThis.caches) return normalizeResults({})
  const kept = await (await openCache()).match(fileUrl(inDeck(RESULTS), base))
  try { return normalizeResults(JSON.parse(await kept?.text() ?? '{}')) } catch { return normalizeResults({}) }
}
export const writeResults = results => writeFile(RESULTS, serializeResults(results))

// The editor's preview only watches; the talk's own windows keep the answers.
export const canKeepAnswers = () => !embedded && !!globalThis.caches && new URLSearchParams(location.search).get('editor') !== '1'

// One room at a time, whichever window it comes from.
export function saveAnswers(room, entry) {
  const save = async () => writeResults(withRoom(await readResults(), room, entry))
  return navigator.locks ? navigator.locks.request('mdeck-browser-answers', save) : save()
}
