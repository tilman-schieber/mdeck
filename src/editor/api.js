// Talks to the editing API served by src/build/editorPlugin.js.

// What the page around this API offers. The browser-only editor
// (browser/api.js) also opens, downloads and shares decks: its DeckMenu has
// the dialogs, and puts what opens them into `commands`.
import { launchPageUrl } from './designLink.js'

export const DeckMenu = null
// There, a folder on this computer is chosen, and what is the matter with it is said.
export const FolderNotice = null
export const folderItem = null
// It also remembers a server for the polls of every deck; here a deck names its own.
export const pollServer = () => null
export const keepServer = null

export class ConflictError extends Error {
  constructor({ source, hash }) {
    super('The file changed on disk')
    this.conflict = true
    this.source = source
    this.hash = hash
  }
}

async function failure(response) {
  let message = response.statusText
  try { message = (await response.json()).error ?? message } catch {}
  return Object.assign(new Error(message), { status: response.status })
}

export async function loadDeck() {
  const response = await fetch('/__mdeck/deck', { headers: { Accept: 'application/json' } })
  if (!response.ok) throw await failure(response)
  return response.json()
}

const json = async (path, options) => {
  const response = await fetch(`/__mdeck/${path}`, { headers: { Accept: 'application/json', ...(options?.body && { 'Content-Type': 'application/json' }) }, ...options })
  if (!response.ok) throw await failure(response)
  return response.json()
}
/** The works of the talk's reference files: [{ file, works, text?, error? }] (build/references.js). */
export const loadReferences = async () => (await json('references')).files
/** Writes a .bib file; `base` is the text it had, null for a new one. */
export const saveReferences = async (file, text, base) => (await json('references', { method: 'POST', body: JSON.stringify({ file, text, base }) })).files
/** The files of numbers beside the slides (build/dataTables.js): their names, one as { file, text }, and writing one that had the text `base`. */
export const listDataFiles = async () => (await json('data')).files
export const loadDataFile = file => json(`data?file=${encodeURIComponent(file)}`)
export const saveDataFile = (file, text, base) => { const body = JSON.stringify({ file, text, base }); return json('data', { method: 'POST', body, keepalive: body.length < 20000 }) }
/** What was answered in the talk, question by question (core/resultsReport.js). */
export const loadAnswers = async () => (await json('answers')).report
export const dropAnswers = async (room = null) => (await json(`answers${room == null ? '' : `?room=${encodeURIComponent(room)}`}`, { method: 'DELETE' })).report
/** { slides, ink }: the slides that are drawn on (core/drawnSlides.js), and the strokes. */
export const loadDrawings = () => json('drawings')
export const dropDrawings = (slide = null) => json(`drawings${slide == null ? '' : `?slide=${encodeURIComponent(slide)}`}`, { method: 'DELETE' })

// Saves a picture file beside the deck; returns { path } as the slides name it.
export async function savePictureFile(file) {
  const response = await fetch(`/__mdeck/picture?name=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file })
  if (!response.ok) throw await failure(response)
  return response.json()
}

// `keepalive` lets the request finish after its page has closed.
export async function saveSource(source, base, { keepalive = false } = {}) {
  const response = await fetch('/__mdeck/source', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source, base }), keepalive })
  if (response.status === 409) throw new ConflictError(await response.json())
  if (!response.ok) throw await failure(response)
  return response.json()
}

export function onServerEvent(name, callback) {
  if (!import.meta.hot) return () => {}
  import.meta.hot.on(name, callback)
  return () => import.meta.hot.off?.(name, callback)
}

export async function loadExtension(kind, id) {
  const response = await fetch(`/__mdeck/extension/${kind}/${id}`, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw await failure(response)
  return response.json()
}

// files: { name: text | null }; null removes a file. Returns the new registry.
export async function saveExtension(kind, id, files) {
  const response = await fetch(`/__mdeck/extension/${kind}/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files }) })
  if (!response.ok) throw await failure(response)
  return response.json()
}

export async function deleteExtension(kind, id) {
  const response = await fetch(`/__mdeck/extension/${kind}/${id}`, { method: 'DELETE', headers: { Accept: 'application/json' } })
  if (!response.ok) throw await failure(response)
  return response.json()
}

// Every theme and palette mdeck and the theme repository offer, each marked
// whether it is available to every deck already.
export async function loadCatalogue() {
  const response = await fetch('/__mdeck/themes/catalogue', { headers: { Accept: 'application/json' } })
  if (!response.ok) throw await failure(response)
  return response.json()
}

// Installs a theme (with its default palette) or a palette for every deck.
// Returns the steps and the new registry.
export async function installPackage(kind, id) {
  const response = await fetch('/__mdeck/themes/install', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, id }) })
  if (!response.ok) throw await failure(response)
  return response.json()
}

// Removes a theme or palette for every deck (a built-in one is hidden).
export async function removePackage(kind, id) {
  const response = await fetch('/__mdeck/themes/remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, id }) })
  if (!response.ok) throw await failure(response)
  return response.json()
}

// The deck in its languages: { file, files: { name: text }, record }, the open
// one among them as it is saved.
async function post(path, body, method = 'POST') {
  const response = await fetch(`/__mdeck/${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!response.ok) throw await failure(response)
  return response.json()
}
export async function loadLanguages() {
  const response = await fetch('/__mdeck/languages', { headers: { Accept: 'application/json' } })
  if (!response.ok) throw await failure(response)
  return response.json()
}
export const addLanguageFile = (file, source) => post('languages', { file, source })
export const saveLanguageRecord = record => post('languages', { record }, 'PUT')
/** Goes on in the file of another language; `query` goes along in the address. */
export async function openLanguageFile(file, query = {}) {
  const url = new URL((await post('languages/open', { file })).url)
  // Its server is another one, which does not know the way back.
  const home = launchPageUrl()
  for (const [name, value] of Object.entries({ ...query, ...(home ? { home } : {}) })) url.searchParams.set(name, value)
  location.assign(url)
}
