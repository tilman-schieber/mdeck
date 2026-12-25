// Stands in for src/ai/client.js where there is no `mdeck edit` server: the
// connections are kept in this browser, with their keys, and the requests go
// from the page to the service. Code of a deck never runs in a page that
// could read them (src/runtime/isolated).
import { shownConnection, withConnection } from '../src/ai/connections.js'
import { complete, listModels } from '../src/ai/providers.js'
import { deckRoot } from './paths.js'
import { files } from './node/fs.js'
import { putFiles, store } from './deck.js'

const KEY = 'mdeck-browser-ai'
export const keyPlace = 'in this browser, on this computer'
export const needsOrigins = true

const read = () => { try { const saved = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(saved) ? saved : [] } catch { return [] } }
const write = list => list.length ? localStorage.setItem(KEY, JSON.stringify(list)) : localStorage.removeItem(KEY)
const find = id => { const found = read().find(connection => connection.id === id); if (!found) throw new Error('This connection is no longer there'); return found }

export const loadConnections = async () => read().map(shownConnection)
export const saveConnection = async given => { const { saved, list } = withConnection(read(), given); write(list); return shownConnection(saved) }
export const removeConnection = async id => write(read().filter(connection => connection.id !== id))
export const loadModels = async (id, { signal } = {}) => listModels(find(id), { signal })
export const sendRequest = async ({ connection, ...request }, options) => complete(find(connection), { ...request, ...options })

const FOLDER = `${deckRoot}/components/`
export const loadParts = async () => Object.fromEntries([...files].filter(([file, text]) => file.startsWith(FOLDER) && /^[^/]+\.jsx$/.test(file.slice(FOLDER.length)) && typeof text === 'string').map(([file, text]) => [file.slice(FOLDER.length, -4), text]))
export async function savePart(name, code, { replaces = false } = {}) {
  const there = Object.keys(await loadParts()).find(other => other.toLowerCase() === name.toLowerCase())
  if (there && (!replaces || there !== name)) throw new Error(`The talk already has a part named ${there}`)
  // The person has just agreed to this code. What came with the deck is another question.
  if (!store.read().trusted) {
    if ([...files.keys()].some(file => file.startsWith(`${deckRoot}/`) && file.endsWith('.jsx'))) throw new Error('This talk came with code that you did not allow to run. Allow it under “Files and languages” in the menu, then accept this part.')
    store.trust()
  }
  await putFiles({ [`components/${name}.jsx`]: new TextEncoder().encode(code) })
}
