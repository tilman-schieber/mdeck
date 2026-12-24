// Starts the deck's page (src/runtime/main.jsx) once the kept deck is read.
import { store, loadFiles, onDeckChange } from './deck.js'
import { formatReferences } from './references.js'
import { underWorker } from './worker.js'
import { prepareCode } from './code.jsx'
import { liveSession } from './live.js'

start()
async function start() {
  await Promise.all([loadFiles(), navigator.serviceWorker?.getRegistration().then(underWorker).catch(() => {})])
  const [session] = await Promise.all([liveSession(), formatReferences(store.read().source), prepareCode()])
  const { giveSession } = await import('../src/live/client.js')
  giveSession(session)
  await import('./host.js')
  await import('../src/runtime/main.jsx')
  // The editor's preview stays open while the deck is edited.
  if (new URLSearchParams(location.search).get('editor') !== '1') return
  const { setBibliography } = await import('../src/runtime/citations.js')
  onDeckChange({ changed: async ({ source }) => setBibliography(await formatReferences(source)) })
}
