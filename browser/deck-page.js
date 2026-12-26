// Starts the deck's page (src/runtime/main.jsx) once the kept deck is read.
import { store, loadFiles, readAgain, onDeckChange, onFilesChange, embedded } from './deck.js'
import { formatReferences, namesNewFile, useReferences } from './references.js'
import { underWorker } from './worker.js'
import { prepareCode } from './code.jsx'
import { readPartScript } from './partScript.js'
import { liveSession } from './live.js'
import { isDataFile } from '../src/core/pictureNames.js'
import { relayed } from '../src/core/devPath.js'

// Tells the editor that this page's code has come (Preview.jsx).
window.mdeckStarted = true
start()
async function start() {
  if (embedded) return startEmbedded()
  await Promise.all([loadFiles(), navigator.serviceWorker?.getRegistration().then(underWorker).catch(() => {})])
  await Promise.all([formatReferences(store.read().source), prepareCode(), readPartScript()])
  const { giveSession } = await import('../src/live/client.js')
  giveSession(liveSession())
  await import('./host.js')
  await import('../src/runtime/main.jsx')
  keepRest()
  if (window === window.top && new URLSearchParams(location.search).get('view') === 'presenter') (await import('./relay.js')).resume()
  // The editor's preview stays open while the deck is edited.
  // It is loaded again by the editor when a theme changes, a talk's window by
  // itself, and a small picture of a theme or palette when that one changes.
  const query = new URLSearchParams(location.search)
  const shown = ['theme', 'palette'].map(name => query.get(name)).filter(Boolean)
  if (query.get('editor') !== '1') return onFilesChange(changed => { if (!shown.length || changed.some(file => shown.some(id => file.includes(`/${id}/`)))) location.reload() })
  const { setBibliography } = await import('../src/runtime/citations.js')
  onDeckChange({ changed: async ({ source }) => {
    // A reference file the editor has just added.
    if (namesNewFile(source)) await readAgain()
    setBibliography(await formatReferences(source))
  } })
  // The works in a reference file change, or its text.
  const { dataChanged } = await import('../src/runtime/dataFiles.js')
  onFilesChange(async changed => {
    if (changed.some(isDataFile)) dataChanged()
    if (!changed.some(file => /\.(bib|bibtex|json|ya?ml|csl)$/i.test(file))) return
    await readAgain()
    setBibliography(await formatReferences(store.read().source))
  })
}

// Once the slide shows, in a window or in the editor, and nothing more loads,
// the rest is kept for the times without a network. Before, it would take the
// network from the slide. The editor's small pictures of slides are ready first.
async function keepRest() {
  if (window !== window.top && !window.frameElement?.closest('.preview')) return
  let loaded = -1
  for (let tries = 0, quiet = 0; tries < 60 && quiet < 2; tries++) {
    await new Promise(done => setTimeout(done, 500))
    const now = performance.getEntriesByType('resource').length
    quiet = now === loaded && document.querySelector('[data-deck-active]') ? quiet + 1 : 0
    loaded = now
  }
  navigator.serviceWorker?.getRegistration().then(registration => registration?.active?.postMessage('keep')).catch(() => {})
}

async function startEmbedded() {
  // A folder to host opens as slides, a file that is sent for reading.
  globalThis.mdeckDefaultView = embedded.view ?? 'reader'
  await Promise.all([loadFiles(), readPartScript()])
  useReferences(embedded.references)
  // Readers of a published deck see what was answered; who follows the talk
  // or steers it (relay.js) is connected.
  if (embedded.session && (relayed() || new URLSearchParams(location.search).get('view') === 'follow')) {
    const { giveSession } = await import('../src/live/client.js')
    giveSession(embedded.session)
  }
  await import('./host.js')
  await import('../src/runtime/main.jsx')
  if (new URLSearchParams(location.search).has('print')) print()
}

// The browser's own dialog saves the PDF, one page per slide (deck-stage.js).
async function print() {
  const ready = () => document.querySelector('deck-stage')?.length > 0 && document.fonts.status === 'loaded' && [...document.images].every(image => image.complete) && window.mdeckParts.ready()
  for (let tries = 0; tries < 200 && !ready(); tries++) await new Promise(done => setTimeout(done, 50))
  document.querySelector('deck-stage').printing = true
  await new Promise(done => setTimeout(done, 100))
  await window.mdeckParts.freeze()
  setTimeout(() => window.print(), 300)
}
