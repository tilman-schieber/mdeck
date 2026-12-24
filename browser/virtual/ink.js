// virtual:deck-ink: the drawings in <deck>.drawings.json.
import { savedInk } from '../ink.js'
import { inkFileFor } from '../../src/core/ink.js'
import { deck } from '../deck.js'

export default savedInk(deck)
export const inkFileName = inkFileFor(deck.file)
