// Before another deck or language takes the open one's place: drawings not
// saved in their file yet are put there, with `more` files ({ path: bytes }).
// A folder it is kept in gets its last changes.
import { store, putFiles } from './deck.js'
import { settle } from './folderSync.js'
import { drawnInk, forgetInk } from './ink.js'
import { inkFileFor, serializeInk } from '../src/core/ink.js'

export async function leave(more = {}) {
  const now = store.read()
  const entries = { ...more }
  const ink = drawnInk(now)
  if (ink) entries[inkFileFor(now.file)] = new TextEncoder().encode(serializeInk(ink))
  if (Object.keys(entries).length) await putFiles(entries)
  forgetInk()
  await settle()
}
