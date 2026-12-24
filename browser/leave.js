// Before another deck or language takes the open one's place: drawings not
// saved in their file yet are put there, with `more` files ({ path: bytes }).
import { store, putFiles } from './deck.js'
import { files } from './node/fs.js'
import { deckRoot } from './paths.js'
import { drawnInk, forgetInk } from './ink.js'
import { inkFileFor } from '../src/core/ink.js'
import { resultsFileFor } from '../src/core/results.js'

// `as` is the slide file's name from now on, when that changes: its drawings
// and answers go along.
export async function leave(more = {}, as = null) {
  const now = store.read()
  const entries = { ...more }
  if (as && as !== now.file) {
    for (const nameFor of [inkFileFor, resultsFileFor]) {
      const text = files.get(`${deckRoot}/${nameFor(now.file)}`)
      if (text) Object.assign(entries, { [nameFor(now.file)]: null, [nameFor(as)]: new TextEncoder().encode(text) })
    }
  }
  const ink = drawnInk(now)
  if (ink) entries[inkFileFor(as ?? now.file)] = new TextEncoder().encode(JSON.stringify(ink))
  if (Object.keys(entries).length) await putFiles(entries)
  forgetInk()
}
