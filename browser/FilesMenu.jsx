// The files beside the slides, which `mdeck edit` leaves to the computer's
// folders: added, changed, replaced and taken out here. Also the
// packages from npm its own code uses.
import { useRef, useState } from 'preact/hooks'
import { deck, store, base, openCache, putFiles, readAgain } from './deck.js'
import { settle } from './folderSync.js'
import { files } from './node/fs.js'
import { deckRoot } from './paths.js'
import { keptFiles, PACKAGES } from './store.js'
import { cleanPath } from '../src/core/deckFiles.js'
import { importedPackages } from './imports.js'
import { useDialog } from '../src/editor/useDialog.js'
import { Table } from './Table.jsx'
import { csvOf, tableOf } from '../src/core/tableText.js'
import { collectLocalAssetRefs, cleanAssetRef } from '../src/build/assetRefs.js'
import { resolve } from './node/path.js'

const TEXT = /\.(md|csv|tsv|txt|json|toml|ya?ml|bib|bibtex|csl|svg|jsx?|css|html?)$/i
const DATA = /\.(csv|tsv)$/i
// Where a file of this kind goes; the slides then name it by that path.
const FOLDERS = [[/\.(png|jpe?g|gif|webp|avif|svg)$/i, 'img/'], [/\.(mp4|m4v|mov|webm|ogv)$/i, 'video/'], [/\.(mp3|m4a|ogg|wav)$/i, 'audio/'], [/\.(csv|tsv)$/i, 'data/'], [/\.jsx$/i, 'components/'], [/\.(woff2?|ttf|otf)$/i, 'fonts/']]
const placeFor = name => (FOLDERS.find(([kind]) => kind.test(name))?.[1] ?? '') + name
const bytes = text => new TextEncoder().encode(text)
const sizeOf = count => count < 1000 ? `${count} bytes` : count < 1e6 ? `${Math.round(count / 1000)} KB` : `${(count / 1e6).toFixed(1)} MB`
const inDeck = path => `${deckRoot}/${path}`
const isJsx = path => /\.jsx$/.test(path)

// What the dialog shows, read anew each time.
async function look() {
  const now = await readAgain()
  const kept = await keptFiles(await openCache(), { base })
  const list = (await Promise.all(kept.map(async ([path, response]) => ({ path, size: (await response.blob()).size })))).filter(({ path }) => path !== now.file && path !== PACKAGES).sort((a, b) => a.path.localeCompare(b.path))
  const paths = new Set(list.map(({ path }) => path))
  const missing = [...new Set(collectLocalAssetRefs(now.source).map(ref => resolve(deckRoot, cleanAssetRef(ref))).filter(file => file.startsWith(`${deckRoot}/`)).map(file => file.slice(deckRoot.length + 1)))].filter(path => !paths.has(path.normalize('NFC')))
  const code = Object.fromEntries(list.filter(({ path }) => /\.jsx?$/.test(path)).map(({ path }) => [path, files.get(inDeck(path)) ?? '']))
  const packages = list.some(({ path }) => isJsx(path)) ? importedPackages(code) : []
  let got = null
  try { got = JSON.parse(files.get(inDeck(PACKAGES)) ?? 'null') } catch {}
  return {
    now, list, missing, packages, versions: got?.versions ?? {}, lacking: packages.filter(ref => !got?.roots?.[ref]),
    waits: !now.trusted && list.some(({ path }) => isJsx(path)),
  }
}

export function FilesMenu({ flush, commands }) {
  const [view, setView] = useState(null)
  const input = useRef(null), into = useRef(null)
  const show = async (more = {}) => { try { setView({ name: 'list', ...await look(), ...more }) } catch (error) { console.warn(error); setView({ name: 'list', list: [], missing: [], packages: [], now: store.read(), error: error.message }) } }
  const guarded = work => async (...given) => { try { await work(...given) } catch (error) { console.warn(error); await show({ error: error.message }) } }
  const put = guarded(async (entries, said) => { await putFiles(entries); await show({ said }) })
  const choose = path => { into.current = path; input.current.click() }
  const chosen = guarded(async event => {
    const picked = [...event.currentTarget.files], place = into.current
    event.currentTarget.value = ''
    if (!picked.length) return
    const entries = {}
    for (const file of picked) entries[place ?? cleanPath(placeFor(file.name)) ?? placeFor('file')] = new Uint8Array(await file.arrayBuffer())
    const there = place ? [] : Object.keys(entries).filter(path => view.list.some(file => file.path === path) || path === view.now.file)
    if (there.includes(view.now.file)) throw new Error(`${view.now.file} is the slides that are open. Open the other file under “New, open, your talks”.`)
    if (there.length) return setView({ ...view, name: 'replace', entries, there })
    await put(entries, place ? `Replaced ${place}.` : `Added ${Object.keys(entries).join(', ')}.`)
  })
  const edit = path => {
    const text = files.get(inDeck(path)) ?? ''
    setView({ ...view, name: 'edit', path, text, was: text, table: DATA.test(path) ? tableOf(text) : null, error: null })
  }
  const write = guarded(async event => {
    event.preventDefault()
    const path = view.fresh ? cleanPath(new FormData(event.currentTarget).get('path') || '') : view.path
    if (!path) throw new Error('The file needs a name, such as components/Clock.jsx')
    if (view.fresh && (view.list.some(file => file.path === path) || path === view.now.file)) return setView({ ...view, error: `There is a ${path} already` })
    if (view.fresh && !TEXT.test(path)) return setView({ ...view, error: 'The name needs an ending that says what it is, such as .jsx, .csv or .bib' })
    // Git, say, or another window, while the form was open.
    const now = view.fresh ? undefined : files.get(inDeck(path)) ?? ''
    if (!view.fresh && now !== view.was) return setView({ ...view, was: now, error: `${path} was changed elsewhere in the meantime. Save again to replace that version with yours, or go back to keep it.` })
    await put({ [path]: bytes(view.table ? csvOf(view.table) : view.text) }, `Saved ${path}.`)
  })
  const fetchThem = guarded(async (newest = false) => {
    setView({ ...view, busy: 'Asking npm…', error: null })
    const { fetchPackages, withDependencies } = await import('./npm.js')
    const manifest = files.get(inDeck('package.json')) ?? ''
    let ranges = {}
    try { if (!newest) ranges = JSON.parse(manifest).dependencies ?? {} } catch {}
    const got = await fetchPackages(view.packages, ranges, { onProgress: name => setView(current => current && { ...current, busy: `Getting ${name}…` }) })
    if (newest) { try { const kept = JSON.parse(manifest); for (const name of Object.keys(got.versions)) delete kept.dependencies?.[name]; await putFiles({ 'package.json': bytes(withDependencies(JSON.stringify(kept), got.versions)) }) } catch {} }
    else await putFiles({ 'package.json': bytes(withDependencies(manifest, got.versions)) })
    await put({ [PACKAGES]: bytes(JSON.stringify(got)) }, `Got ${Object.entries(got.versions).map(([name, version]) => `${name} ${version}`).join(', ')} from npm.`)
  })
  const close = () => setView(null)
  commands.current.files = async () => { await flush(); show() }

  // What is typed into a file is not lost to a key.
  const dialog = useDialog(view?.name === 'edit' || view?.busy ? null : () => setView(null), !!view)
  return <>
    <input ref={input} type="file" multiple hidden onChange={chosen} />
    {view && <div class="modal-scrim">
      <div ref={dialog} class="modal is-wide files-form" role="dialog" aria-modal="true" aria-label="Files">
        <h2>{view.name === 'edit' ? view.fresh ? 'New file' : view.path : 'Files of this deck'}</h2>
        {view.error && <p class="online-error" role="alert">{view.error}</p>}
        <div role="status">{(view.busy ?? view.said) && <p class="hint-text">{view.busy ?? view.said}</p>}</div>
        {view.name === 'list' && <fieldset disabled={!!view.busy}>
          {view.missing.length > 0 && <><p class="section-title">Named on the slides, but missing</p>
            <ul class="deck-list">{view.missing.map(path => <li key={path}><span>{path}</span><button class="btn is-small" onClick={() => choose(path)}>Choose the file…</button></li>)}</ul></>}
          {view.list.length > 0 ? <ul class="deck-list files-list">{view.list.map(({ path, size }) => <li key={path}>
            <span>{path} <span class="muted">{sizeOf(size)}</span></span>
            {TEXT.test(path) && <button class="btn is-small" aria-label={`Edit ${path}`} onClick={() => edit(path)}>Edit</button>}
            <button class="btn is-small" aria-label={`Replace ${path}`} onClick={() => choose(path)}>Replace…</button>
            <a class="btn is-small" href={`./${path.split('/').map(encodeURIComponent).join('/')}`} download={path.split('/').pop()} aria-label={`Download ${path}`}>Download</a>
            <button class="btn is-small" aria-label={`Delete ${path}`} onClick={() => setView({ ...view, name: 'delete', path })}>Delete</button>
          </li>)}</ul> : <p class="hint-text">None yet. Pictures you put on a slide appear here, too.</p>}
          <div class="polls-actions">
            <button class="btn" onClick={() => choose(null)}>Add files…</button>
            <button class="btn" onClick={() => setView({ ...view, name: 'edit', fresh: true, path: '', text: '', table: null, error: null })}>New file…</button>
          </div>
          {view.waits && <><p class="hint-text">This deck has program code that does not run yet. It runs closed off from your other decks and your keys, but it decides what its slides show and do. Let it run only if you trust where it comes from.</p>
            <div class="polls-actions"><button class="btn is-small" onClick={async () => { await flush(); await settle(); store.trust(); location.reload() }}>Run the deck's code</button></div></>}
          {view.packages.length > 0 && <><h2>Packages from npm</h2>
            <p class="hint-text">{view.packages.map(ref => `${ref}${view.lacking.includes(ref) ? ' (missing)' : ''}`).join(', ')}{view.lacking.length > 0 ? '. They run with the deck\'s code, so get them only if you trust them.' : ''}</p>
            <div class="polls-actions">{view.lacking.length > 0 ? <button class="btn is-small" onClick={() => fetchThem()}>Get them from npm</button> : <button class="btn is-small" onClick={() => fetchThem(true)}>Get the newest versions</button>}</div></>}
          <div class="polls-actions"><button class="btn is-small" type="button" onClick={close}>Close</button></div>
        </fieldset>}
        {view.name === 'edit' && <form onSubmit={write}>
          {view.fresh && <label class="hint-text">Name<input type="text" name="path" autofocus placeholder="data/harvest.csv or components/Clock.jsx" /></label>}
          {view.table ? <Table value={view.table} onChange={table => setView(current => ({ ...current, table }))} />
            : <textarea class="files-text" aria-label="Text of the file" spellcheck={false} value={view.text} onInput={event => { const text = event.currentTarget.value; setView(current => ({ ...current, text })) }} />}
          <div class="polls-actions">
            <button class="btn is-primary">Save</button>
            {view.table && <button class="btn is-small" type="button" onClick={() => setView({ ...view, text: csvOf(view.table), table: null })}>Edit as text</button>}
            <button class="btn is-small" type="button" onClick={() => show()}>Back</button>
          </div>
        </form>}
        {view.name === 'delete' && <>
          <p class="hint-text">{view.path} is taken out of the deck for good.{files.has(inDeck(view.path)) && namedIn(view.now.source, view.path) && ' The slides name it, and it will be missing there.'}</p>
          <div class="polls-actions"><button class="btn" onClick={() => put({ [view.path]: null }, `Deleted ${view.path}.`)}>Delete {view.path}</button><button class="btn is-small" onClick={() => show()}>Back</button></div>
        </>}
        {view.name === 'replace' && <>
          <p class="hint-text">The deck has {view.there.join(', ')} already.</p>
          <div class="polls-actions"><button class="btn" onClick={() => put(view.entries, `Replaced ${view.there.join(', ')}.`)}>Replace</button><button class="btn is-small" onClick={() => show()}>Back</button></div>
        </>}
      </div>
    </div>}
  </>
}

const namedIn = (source, path) => source.includes(path) || source.includes(encodeURI(path))
