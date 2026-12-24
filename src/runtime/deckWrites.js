// What a presenter's page saves with the deck: a rehearsal's times and the
// answers to polls. `mdeck run` takes them (src/build/timingPlugin.js,
// resultsPlugin.js); a built deck has nowhere to keep them. The browser-only
// editor has its own (browser/deckWrites.js).
import { devPath } from '../core/devPath.js'
import { pairHeaders } from '../live/pairing.js'

const TIMING = devPath('__mdeck/timing')
const post = (url, body) => fetch(url, { method: 'POST', headers: pairHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) })

export const canSaveTimes = async () => {
  try { return (await fetch(TIMING, { cache: 'no-store', headers: pairHeaders() })).ok } catch { return false }
}

/** Returns { changed }, or throws with what went wrong. */
export async function saveTimes(ids, times) {
  const reply = await post(TIMING, { ids, times })
  const body = await reply.json().catch(() => ({}))
  if (!reply.ok) throw new Error(body.error ?? `The deck was not saved (${reply.status})`)
  return body
}

export const canKeepAnswers = () => !!import.meta.env?.DEV
export const saveAnswers = (room, entry) => post(devPath('__mdeck/results'), { room, ...entry })
