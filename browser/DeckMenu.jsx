// Opens a deck from this computer in place of the one kept in the browser,
// and downloads the one kept.
import { useRef, useState } from 'preact/hooks'
import { store, deck, base, openCache } from './deck.js'
import { cacheName, keptFiles, putFile } from './store.js'
import { holdFiles } from './worker.js'
import { readZip, slideFiles, deckFrom, deckZip, cleanPath } from './deckFiles.js'
import { drawnInk, forgetInk } from './ink.js'
import { PollsMenu } from './PollsMenu.jsx'
import { ShareMenu } from './ShareMenu.jsx'
import { TalkMenu } from './TalkMenu.jsx'
import { saveFile } from './saveFile.js'
import { inkFileFor } from '../src/core/ink.js'

const bytesOf = async blob => new Uint8Array(await blob.arrayBuffer())

async function download() {
  const now = store.read()
  const kept = await keptFiles(await openCache(), { base })
  const files = Object.fromEntries(await Promise.all(kept.map(async ([path, response]) => [path, await bytesOf(response)])))
  const ink = drawnInk(now)
  if (ink) files[inkFileFor(now.file)] = new TextEncoder().encode(JSON.stringify(ink))
  saveFile(`${now.folder}.zip`, new Blob([deckZip({ ...now, files })], { type: 'application/zip' }))
  store.markKept(now.hash)
}

// The new deck's files are in place before the page changes to it, and the
// old one's go only then.
async function replaceDeck(next, trusted) {
  const id = crypto.randomUUID()
  try {
    const cache = await caches.open(cacheName(id))
    for (const [path, data] of Object.entries(next.files)) await putFile(cache, path, data, { base })
    await holdFiles(cacheName(id))
    store.open({ ...next, trusted, id })
  } catch (error) {
    await caches.delete(cacheName(id))
    throw error?.name === 'QuotaExceededError' ? new Error('This deck is larger than this browser lets a page keep') : error
  }
  forgetInk()
  for (const name of await caches.keys()) if (name.startsWith(cacheName('')) && name !== cacheName(id)) await caches.delete(name)
  location.reload()
}

export function DeckMenu({ flush }) {
  const [step, setStep] = useState(null)
  const zip = useRef(null), folder = useRef(null)
  const guarded = work => async (...given) => {
    try { await work(...given) } catch (error) { console.warn(error); setStep({ name: 'choose', error: error.message }) }
  }
  const save = guarded(async () => { await flush(); await download(); setStep(current => current && { ...current }) })
  const open = guarded(async (next, trusted) => { setStep({ name: 'busy' }); await replaceDeck(next, trusted) })
  const take = guarded(async (files, path, name) => {
    const next = deckFrom(files, path, { name })
    if (next.code || next.outside) setStep({ name: 'check', next })
    else await open(next, false)
  })
  const read = guarded(async (files, name) => {
    const found = slideFiles(files)
    if (!found.length) throw new Error('There is no slides file (.md) in it')
    if (found.length === 1) await take(files, found[0], name)
    else setStep({ name: 'pick', files, found, from: name })
  })
  const chosen = guarded(async list => {
    if (!list.length) return
    setStep({ name: 'busy' })
    const [first] = list
    if (list.length === 1 && !first.webkitRelativePath && /\.zip$/i.test(first.name)) return read(readZip(await bytesOf(first)), first.name)
    const paths = list.map(file => [cleanPath(file.webkitRelativePath || file.name), file]).filter(([path]) => path)
    await read(Object.fromEntries(await Promise.all(paths.map(async ([path, file]) => [path, await bytesOf(file)]))), first.name)
  })
  const picked = event => { const list = [...event.currentTarget.files]; event.currentTarget.value = ''; chosen(list) }
  const now = store.read()

  return <>
    <button class="btn is-small" onClick={async () => { await flush(); setStep({ name: 'choose' }) }} title="Open a deck from this computer">Open…</button>
    <button class="btn is-small" onClick={save} title="Download the deck with its pictures as a zip file">Download</button>
    <ShareMenu flush={flush} />
    <TalkMenu flush={flush} />
    <PollsMenu flush={flush} />
    <input ref={zip} type="file" accept=".zip,.md,application/zip,text/markdown" hidden onChange={picked} />
    <input ref={folder} type="file" webkitdirectory hidden onChange={picked} />
    {step && <div class="modal-scrim">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Open a deck">
        <h2>Open a deck</h2>
        {step.name === 'busy' && <p class="hint-text">Opening…</p>}
        {step.name === 'choose' && <>
          {step.error && <p class="online-error" role="alert">{step.error}</p>}
          {now.hash !== now.kept && <div class="banner"><span>Your changes to {deck.folder} are only in this browser. Another deck takes its place.</span><button class="btn is-small" onClick={save}>Download it first</button></div>}
          <p class="hint-text">The deck stays on this computer. Nothing is uploaded.</p>
          <div class="deck-choices">
            <button class="btn" onClick={() => zip.current.click()}>Zip or slides file…</button>
            <button class="btn" onClick={() => folder.current.click()}>Folder…</button>
          </div>
        </>}
        {step.name === 'pick' && <>
          <p class="hint-text">Which file has the slides?</p>
          <div class="deck-choices">{step.found.map(path => <button key={path} class="btn" onClick={() => take(step.files, path, step.from)}>{path}</button>)}</div>
        </>}
        {step.name === 'check' && <>
          {step.next.outside && <p class="hint-text">The slides name files outside their folder ({step.next.folder}). Those will be missing.</p>}
          {step.next.code
            ? <>
              <p class="hint-text">This deck brings its own program code. Let it run only if you trust where the deck comes from: it can read what this browser keeps for this page, also a server code.</p>
              <div class="deck-choices">
                <button class="btn" onClick={() => open(step.next, false)}>Open without its code</button>
                <button class="btn" onClick={() => open(step.next, true)}>Open and run its code</button>
              </div>
            </>
            : <div class="deck-choices"><button class="btn" onClick={() => open(step.next, false)}>Open anyway</button></div>}
        </>}
        {step.name !== 'busy' && <button class="btn is-small" onClick={() => setStep(null)}>Cancel</button>}
      </div>
    </div>}
  </>
}
