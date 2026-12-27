// The decks kept in this browser: opens one of them, one from this computer or
// an example, brings a PowerPoint file, starts a new one, and downloads the open one.
import { useEffect, useRef, useState } from 'preact/hooks'
import './menus.css'
import { store, deck, base, openCache, installedLook, registry } from './deck.js'
import { cacheName, keptFiles, putFile } from './store.js'
import { holdFiles } from './worker.js'
import { readZip, slideFiles, deckFrom, deckZip, cleanPath, isDeckFile } from '../src/core/deckFiles.js'
import { drawnInk } from './ink.js'
import { leave } from './leave.js'
import { FilesMenu } from './FilesMenu.jsx'
import { Card, NewPicture, PowerPointPicture, FilePicture, FolderPicture } from './StartPictures.jsx'
import { ShareMenu } from './ShareMenu.jsx'
import { TalkMenu } from './TalkMenu.jsx'
import { FolderDialog } from './FolderMenu.jsx'
import { askAgain, canUseFolders, chooseFolder, deckIn, forgetFolder, lacksChanges, linkDeck, settle } from './folderSync.js'
import { lookInto, readFiles, textOf } from './folder.js'
import { forgetTalk } from './live.js'
import { saveFile } from './saveFile.js'
import { inkFileFor } from '../src/core/ink.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { setDeckConfig } from '../src/core/editDeck.js'
import { ID_RE } from '../src/extensions/manifest.js'
import { EXAMPLES, fileNameFor, newTalk } from '../src/start/newTalk.js'

const bytesOf = async blob => new Uint8Array(await blob.arrayBuffer())

async function download() {
  const now = store.read()
  const kept = await keptFiles(await openCache(), { base })
  const look = Object.entries(installedLook(now.source)).map(([path, text]) => [path, new TextEncoder().encode(text)])
  const files = Object.fromEntries([...look, ...await Promise.all(kept.map(async ([path, response]) => [path, await bytesOf(response)]))])
  const ink = drawnInk(now)
  if (ink) files[inkFileFor(now.file)] = new TextEncoder().encode(JSON.stringify(ink))
  // The text of a language that was opened from among the files is newer in the store.
  delete files[now.file]
  // As application/zip, Safari would unpack it or add .zip to its name.
  saveFile(`${now.folder}.mdeck`, new Blob([deckZip({ ...now, files })], { type: 'application/octet-stream' }))
  store.markKept(now.hash)
}

const full = error => error?.name === 'QuotaExceededError' ? new Error('There is no more room for decks in this browser. Delete one that you have downloaded.') : error

// The new deck's files are in place before the page changes to it.
async function openDeck(next, trusted) {
  const id = crypto.randomUUID()
  try {
    await leave()
    if (globalThis.caches) {
      const cache = await caches.open(cacheName(id))
      for (const [path, data] of Object.entries(next.files)) await putFile(cache, path, data, { base })
      await holdFiles(id)
    }
    if (next.handle) await linkDeck(id, next.handle, next.inFolder)
    store.open({ ...next, trusted, id, disk: next.handle?.name })
  } catch (error) {
    if (next.handle) await forgetFolder(id).catch(() => {})
    await globalThis.caches?.delete(cacheName(id))
    throw full(error)
  }
  // The editor then looks for slides that are too full (App.jsx).
  if (next.imported) history.replaceState(null, '', `${location.pathname}?imported`)
  location.reload()
}
async function takeUp(id) {
  try { await leave(); store.takeUp(id) } catch (error) { throw full(error) }
  location.reload()
}
async function drop(id) {
  store.drop(id)
  forgetTalk(id)
  if (canUseFolders()) await forgetFolder(id)
  await globalThis.caches?.delete(cacheName(id))
}

function about({ source, folder }) {
  try {
    const { deckConfig, slides } = parseSlides(source)
    return { title: String(deckConfig.meta?.title ?? folder), slides: slides.length }
  } catch { return { title: folder, slides: 0 } }
}
const day = time => time ? new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' }) : ''

// The look an address asks for: the theme gallery links to
// editor.html?theme=…&palette=…&appearance=… (its **Use in the editor**).
function askedLook() {
  const query = new URLSearchParams(location.search)
  const id = name => ID_RE.test(query.get(name) ?? '') ? query.get(name) : undefined
  const theme = id('theme')
  return theme && { theme, palette: id('palette'), appearance: ['light', 'dark'].includes(query.get('appearance')) ? query.get('appearance') : undefined }
}
const withLook = (source, look) => setDeckConfig(parseSlides(source), look)
// Installs what is not here yet; a theme brings its own palette.
async function fetchLook({ theme, palette }) {
  const { installPackage } = await import('./api.js')
  if (!registry().themes[theme]) await installPackage('theme', theme)
  if (palette && !registry().palettes[palette]) await installPackage('palette', palette)
}

// The dialogs of the browser editor. What opens them stands in the bar above the
// slides (App.jsx): `commands` gets decks, download, files, share, talk and polls.
export function DeckMenu({ flush, commands }) {
  const [step, setStep] = useState(null)
  // The first time, the dialog is there by itself and asks how to start.
  const [welcome, setWelcome] = useState(false)
  const dialog = useRef(null), zip = useRef(null), folder = useRef(null)
  const guarded = work => async (...given) => {
    try { await work(...given) } catch (error) { console.warn(error); setStep({ name: 'choose', error: error.message }) }
  }
  const save = guarded(async () => { await flush(); await download(); setStep(current => current && { ...current }) })
  const open = guarded(async (next, trusted) => { setStep({ name: 'busy' }); await openDeck(next, trusted) })
  const take = guarded(async (files, path, name) => {
    const next = deckFrom(files, path, { name })
    if (next.code || next.outside) setStep({ name: 'check', next })
    else await open(next, false)
  })
  const read = guarded(async (files, name) => {
    const found = slideFiles(files, name)
    if (!found.length) throw new Error('There is no slides file (.md) in it')
    if (found.length === 1) await take(files, found[0], name)
    else setStep({ name: 'pick', files, found, from: name })
  })
  const bring = async file => {
    const { pptxTalk } = await import('../src/import/pptxTalk.js')
    const name = file.name.replace(/\.[^.]+$/, '').trim()
    const { text, slides, pictures, left } = await pptxTalk(name, await bytesOf(file))
    const next = { source: text, file: `${fileNameFor(name)}.md`, folder: fileNameFor(name), files: Object.fromEntries(pictures.map(({ path, data }) => [path, data])), imported: true }
    // The page is loaded anew with the deck, so what stayed behind is said first.
    if (left.length) setStep({ name: 'brought', next, slides, left })
    else await open(next, false)
  }
  const chosen = guarded(async list => {
    if (!list.length) return
    setStep({ name: 'busy' })
    const [first] = list
    if (list.length === 1 && /\.(pptx?|ppsx|potx)$/i.test(first.name)) return await bring(first)
    if (list.length === 1 && !first.webkitRelativePath && isDeckFile(first.name)) return read(readZip(await bytesOf(first)), first.name)
    const paths = list.map(file => [cleanPath(file.webkitRelativePath || file.name), file]).filter(([path]) => path)
    await read(Object.fromEntries(await Promise.all(paths.map(async ([path, file]) => [path, await bytesOf(file)]))), first.name)
  })
  // A folder to work in: its talk opens and every change is saved there.
  const work = guarded(async () => {
    const handle = await chooseFolder()
    if (!handle) return
    setStep({ name: 'busy' })
    const there = await lookInto(handle)
    const found = slideFiles(Object.fromEntries([...there.files.keys()].map(path => [path, null])))
    if (!there.files.size) return setStep({ name: 'new', handle })
    if (!found.length) throw new Error(`There is no slides file (.md) in the folder “${handle.name}”. To put a talk there, open or start it, then choose “Keep in a folder” in the menu.`)
    if (found.length === 1) await workOn(there, found[0])
    else setStep({ name: 'pick', found, pick: path => workOn(there, path) })
  })
  const workOn = guarded(async (there, path) => {
    setStep({ name: 'busy' })
    const at = path.slice(0, path.lastIndexOf('/') + 1), handle = there.folders.get(at.slice(0, -1))
    const before = await deckIn(handle, path.slice(at.length))
    if (before?.id === store.read().id) { await settle(); return setStep(null) }
    if (before) return await takeUp(before.id)
    const files = await readFiles(there, at)
    textOf(files[path])
    const inFolder = Object.fromEntries(Object.entries(files).map(([name, data]) => [name.slice(at.length), data]))
    const next = { ...deckFrom(files, path, { name: handle.name }), handle, inFolder }
    next.folder = handle.name
    if (next.code || next.outside) setStep({ name: 'check', next })
    else await open(next, false)
  })
  const example = guarded(async ({ id, file }) => {
    setStep({ name: 'busy' })
    const response = await fetch(`./_mdeck/examples/${id}.zip`)
    if (!response.ok) throw new Error('The example is missing on this site')
    await openDeck(deckFrom(readZip(new Uint8Array(await response.arrayBuffer())), `${id}/${file}`), false)
  })
  const create = guarded(async event => {
    event.preventDefault()
    const { title, text } = newTalk(Object.fromEntries(new FormData(event.currentTarget)), registry())
    const name = fileNameFor(title)
    if (step.look) await fetchLook(step.look)
    await open({ source: step.look ? withLook(text, step.look) : text, file: `${name}.md`, folder: step.handle?.name ?? name, files: {}, handle: step.handle }, false)
  })
  const back = guarded(async kept => {
    setStep({ name: 'busy' })
    if (kept.disk && canUseFolders()) await askAgain(kept.id)
    await takeUp(kept.id)
  })
  const remove = guarded(async id => { await drop(id); setStep({ name: 'choose' }) })
  // The slides stay as they are; undoing it is choosing the look from before, under Design.
  const dress = guarded(async look => {
    setStep({ name: 'busy' })
    await flush()
    await fetchLook(look)
    const { saveSource } = await import('./api.js')
    const now = store.read()
    await saveSource(withLook(now.source, look), now.hash)
    await leave()
    location.reload()
  })
  useEffect(() => {
    const look = askedLook()
    if (!look) {
      if (store.isNew()) { setWelcome(true); setStep({ name: 'choose' }) }
      return
    }
    history.replaceState(null, '', location.pathname)
    setStep({ name: 'look', look })
  }, [])
  const close = () => {
    // What was begun from the first choice leads back to it.
    if (welcome && step.name !== 'choose') return setStep({ name: 'choose' })
    if (welcome) { store.begin(); setWelcome(false) }
    setStep(null)
  }
  useEffect(() => {
    if (step?.name !== 'choose') return
    dialog.current.focus()
    const onKey = event => { if (event.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, welcome])
  // The talk that is open the first time is an example already.
  const start = item => welcome && store.read().id === `example-${item.id}` ? close() : example(item)
  const title = step?.name === 'new' ? 'New talk' : welcome && step?.name === 'choose' ? 'What would you like to present?' : 'Your talks'
  const picked = event => { const list = [...event.currentTarget.files]; event.currentTarget.value = ''; chosen(list) }
  commands.current.decks = async () => { await flush(); setStep({ name: 'choose' }) }
  commands.current.download = save
  const shelf = step?.name === 'choose' ? store.shelf() : []
  const row = kept => {
    const { title, slides } = about(kept)
    const text = [`${slides} ${slides === 1 ? 'slide' : 'slides'}`, day(kept.changed), kept.disk && `folder “${kept.disk}”`].filter(Boolean).join(' · ')
    return <li key={kept.id}>
      <button class="btn" onClick={() => back(kept)}><span>{title}</span> <span class="muted">{text}</span></button>
      <button class="btn is-small" aria-label={`Delete ${title}`} onClick={guarded(async () => setStep({ name: 'delete', deck: kept, title, lacks: !!kept.disk && (!canUseFolders() || await lacksChanges(kept)) }))}>Delete</button>
    </li>
  }

  const leaveButton = step && <button type="button" class={`btn${step.name === 'new' ? '' : ' is-small'}`} onClick={close}>{!welcome ? 'Cancel' : step.name === 'choose' ? 'Just look around first' : 'Back'}</button>

  return <>
    <FilesMenu flush={flush} commands={commands} />
    <ShareMenu flush={flush} commands={commands} />
    <TalkMenu flush={flush} commands={commands} />
    <FolderDialog flush={flush} commands={commands} />
    {/* No `accept`: phones and tablets do not know .mdeck and would grey it out. */}
    <input ref={zip} class="deck-file" type="file" hidden onChange={picked} />
    <input ref={folder} type="file" webkitdirectory hidden onChange={picked} />
    {step && <div class="modal-scrim">
      <div ref={dialog} tabindex="-1" class={`modal${step.name === 'choose' ? ' is-start' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {step.name === 'busy' && <p class="hint-text">Opening…</p>}
        {step.name === 'choose' && <>
          {step.error && <p class="online-error" role="alert">{step.error}</p>}
          <p class="hint-text">{welcome ? 'Make slides right here, without an account. Your talks stay in this browser; nothing is uploaded.' : 'Your talks stay in this browser; nothing is uploaded. Download the ones you want to keep.'}</p>
          <div class="start-cards">
            <Card picture={<NewPicture />} title="Start a new talk" text="Begin with a title, or paste an outline." run={() => setStep({ name: 'new' })} />
            <Card picture={<FilePicture />} title="Open an mdeck file" text="Go on with a talk you downloaded here or got from someone." run={() => zip.current.click()} />
          </div>
          {shelf.length > 0 && <><p class="section-title">Your other talks</p><ul class="deck-list">{shelf.map(row)}</ul></>}
          <p class="section-title">{canUseFolders() ? 'Import, or work in a folder' : 'Import'}</p>
          <div class="start-cards">
            <Card picture={<PowerPointPicture />} title="A PowerPoint file" text="Its text, pictures and notes become slides in a new design." run={() => zip.current.click()} />
            {canUseFolders()
              ? <Card picture={<FolderPicture />} title="Work in a folder" text="Opens the talk in it, or starts one. Every change is saved there, ready for Git." run={work} />
              : <Card picture={<FolderPicture />} title="An mdeck folder" text="Only if you use mdeck on the command line: the folder with your slides.md." run={() => folder.current.click()} />}
          </div>
          <p class="section-title">Or start from an example and make it yours</p>
          <div class="start-cards is-examples">{EXAMPLES.map(item => <Card key={item.id} picture={<img src={`./_mdeck/examples/${item.id}.webp`} alt="" width="640" height="360" />} title={item.title} text={item.description} run={() => start(item)} />)}</div>
          <p class="hint-text deck-help"><a href="https://mdeck.tilmans.ch/docs/" target="_blank" rel="noopener">Guides</a>{!welcome && <> · <a href="./_mdeck/write-slides.md" download="SKILL.md" title="Instructions with which an AI assistant writes slides for mdeck">Slide-writing skill for AI assistants</a></>}</p>
        </>}
        {step.name === 'look' && <>
          <p class="hint-text">Use the theme “{step.look.theme}”{step.look.palette && ` with the palette “${step.look.palette}”`} in “{about(store.read()).title}”, or start a new talk with it? Your slides keep their content.</p>
          <div class="deck-choices">
            <button class="btn is-primary" onClick={() => setStep({ name: 'new', look: step.look })}>New talk with it…</button>
            <button class="btn" onClick={() => dress(step.look)}>Use it in the open talk</button>
          </div>
        </>}
        {step.name === 'new' && <form class="new-deck" onSubmit={create}>
          <label class="hint-text">Title<input type="text" name="title" maxlength="200" autofocus placeholder="Our spring garden" /></label>
          <label class="hint-text">Your name<input type="text" name="author" maxlength="200" autocomplete="name" placeholder="Optional" /></label>
          <label class="hint-text">Outline, if you have one<textarea name="outline" rows="5" placeholder="A line for each slide, with its points indented or as a list below it" /></label>
          <div class="polls-actions"><button class="btn is-primary">Create</button>{leaveButton}</div>
        </form>}
        {step.name === 'delete' && <>
          {step.deck.disk
            ? <p class="hint-text">{step.title} is taken off this list. Its files stay in the folder “{step.deck.disk}”.{step.lacks && ' Its last changes were not saved there yet and are lost. Open it first to save them.'}</p>
            : <p class="hint-text">{step.title} is deleted from this browser for good.{step.deck.hash !== step.deck.kept && ' Its last changes were not downloaded.'}</p>}
          <div class="deck-choices">
            <button class="btn" onClick={() => remove(step.deck.id)}>Delete {step.title}</button>
          </div>
        </>}
        {step.name === 'pick' && <>
          <p class="hint-text">Which file has the slides?</p>
          <div class="deck-choices">{step.found.map(path => <button key={path} class="btn" onClick={() => step.pick ? step.pick(path) : take(step.files, path, step.from)}>{path}</button>)}</div>
        </>}
        {step.name === 'brought' && <>
          <p class="hint-text">{step.slides === 1 ? 'One slide is' : `${step.slides} slides are`} ready, with a theme of mdeck in place of the design. This stayed behind:</p>
          <ul class="deck-left">{step.left.map(line => <li key={line}>{line}</li>)}</ul>
          <div class="deck-choices"><button class="btn is-primary" onClick={() => open(step.next, false)}>Open the deck</button></div>
        </>}
        {step.name === 'check' && <>
          {step.next.outside && <p class="hint-text">The slides name files outside their folder ({step.next.folder}). Those will be missing.</p>}
          {step.next.code
            ? <>
              <p class="hint-text">This deck brings its own program code. It runs closed off from your other decks and your keys, but it decides what its slides show and do. Let it run only if you trust where the deck comes from.</p>
              <div class="deck-choices">
                <button class="btn" onClick={() => open(step.next, false)}>Open without its code</button>
                <button class="btn" onClick={() => open(step.next, true)}>Open and run its code</button>
              </div>
            </>
            : <div class="deck-choices"><button class="btn" onClick={() => open(step.next, false)}>Open anyway</button></div>}
        </>}
        {!['busy', 'new'].includes(step.name) && leaveButton}
      </div>
    </div>}
  </>
}
