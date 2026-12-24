// virtual:deck-results: the answers kept in <deck>.results.json.
import { files } from '../node/fs.js'
import { deckPath } from '../deck.js'
import { resultsFileFor, normalizeResults } from '../../src/core/results.js'

let saved = {}
try { saved = JSON.parse(files.get(resultsFileFor(deckPath)) ?? '{}') } catch (error) { console.warn(error) }
export default normalizeResults(saved)
