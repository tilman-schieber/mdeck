// virtual:deck-ink: the drawings in <deck>.drawings.json.
import { drawnInk, savedInk } from '../ink.js'
import { inkFileFor } from '../../src/core/ink.js'
import { deck } from '../deck.js'

// The editor's preview does not draw: what was drawn since is in it already.
const inEditor = new URLSearchParams(location.search).get('editor') === '1'
export default (inEditor && drawnInk(deck)) || savedInk(deck)
export const inkFileName = inkFileFor(deck.file)
