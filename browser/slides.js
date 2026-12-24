// Stands in for the generated `virtual:slides`: the deck page shows the deck
// kept in this browser instead of one read from a file.
import { example } from 'virtual:browser-deck'
import { createStore } from './store.js'

export default createStore({ example }).read().source
export const language = null
export const languages = {}
