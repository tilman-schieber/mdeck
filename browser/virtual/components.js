// virtual:deck-components: the deck's components/ folder and those it lists.
import { componentFiles, componentFolders } from '../../src/build/components.js'
import { deck, deckPath, expanded } from '../deck.js'
import { deckComponent } from '../code.jsx'

const found = componentFiles(deckPath, componentFolders(deckPath, expanded(deckPath, deck.source)))
export default Object.fromEntries(found.map(({ tag, file }) => [tag, deckComponent(file)]))
