// Hands the deck out: one file for readers, a PDF, pictures, a folder to
// host, or a link on an MDeck server.
import { useEffect, useRef, useState } from 'preact/hooks'
import { ago, publish, unpublish } from './publish.js'
import { DECK_NAME_RE, nameFrom } from '../src/core/deckFiles.js'
import { deckServer, keepPublished, keepServer, liveSession, ownServer, pollServer } from './live.js'
import { hasKey } from '../src/editor/pollServer.js'
import { ServerForm } from '../src/editor/components/ServerForm.jsx'
import { deck } from './deck.js'
import { saveFile, saveFiles } from './saveFile.js'
import { Card, LinkPicture, PdfPicture, SendPicture } from './StartPictures.jsx'
import { parseSlideNumbers } from '../src/cli/args.js'

const CHOICES = [
  ['notes', 'Speaker notes', 'Readers can then see them'],
  ['activities', 'Slides with polls'],
  ['answers', 'Answers from the talk'],
  ['drawings', 'Drawings'],
]

const TITLES = { start: 'Share', file: 'Send a file', pdf: 'Save a PDF', publish: 'Publish a link', more: 'Pictures, or a folder for a website' }

export function ShareMenu({ flush, commands }) {
  const dialog = useRef(null)
  const [form, setForm] = useState(null)
  const show = async () => {
    await flush()
    const server = deckServer()
    setForm({ view: 'start', notes: false, activities: true, answers: true, drawings: true, slides: '', pdf: true, launchers: false, appearance: '', name: nameFrom(deck), server: server && hasKey(server) ? server : null })
  }
  const set = patch => setForm(current => current && { ...current, ...patch })
  const run = (label, work) => async () => {
    set({ busy: label, error: null, done: null, warnings: [], taken: null })
    try {
      const { notes, activities, answers, drawings, slides } = form
      const chosen = slides.trim() ? parseSlideNumbers(slides) : null
      if (chosen && !chosen.length) throw new Error('Write the slides as numbers: 1,3-5')
      set({ busy: null, ...await work({ notes, activities, answers, drawings, slides: chosen }) })
    } catch (error) { console.warn(error); set({ busy: null, error: error.message, taken: error.taken ?? null }) }
  }
  const name = nameFrom(deck) || 'talk'
  const drawing = (number, count) => set({ busy: `Drawing slide ${number} of ${count}…` })
  const file = run('Making the file…', async options => {
    const { readerFile } = await import('./share.js')
    const { html, warnings } = await readerFile({ ...options, pdf: form.pdf, onProgress: drawing })
    saveFile(`${name}.html`, new Blob([html], { type: 'text/html' }))
    return { warnings, done: { text: `Made ${name}.html. It opens in any browser, also offline.` } }
  })
  const pdf = run('Making the PDF…', async options => {
    const { deckPdf } = await import('./share.js')
    const { data, warnings } = await deckPdf(options, drawing)
    saveFile(`${name}.pdf`, new Blob([data], { type: 'application/pdf' }))
    return { warnings, done: { text: `Made ${name}.pdf.` } }
  })
  const pictures = sheet => run('Drawing the slides…', async options => {
    const { deckPictures } = await import('./share.js')
    const { files, warnings } = await deckPictures({ ...options, appearance: form.appearance, sheet }, name, drawing)
    return { warnings, done: { text: `Made ${saveFiles(files, `${name}-pictures`)}.` } }
  })
  const folder = run('Making the folder…', async options => {
    const { hostedFolder } = await import('./share.js')
    const { files, warnings } = await hostedFolder({ ...options, launchers: form.launchers })
    return { warnings, done: { text: `Made ${saveFiles(files, `${name}-site`, { zip: true })}. Unpack it on any web server.` } }
  })
  const printed = () => {
    // Opened during the click, so that pop-up blockers allow it.
    const tab = window.open('about:blank', '_blank')
    run('Preparing the slides…', async options => {
      try {
        if (!tab) throw new Error('The browser did not let this page open a tab to print from')
        const { printDeck } = await import('./share.js')
        await printDeck(tab, options)
      } catch (error) { tab?.close(); throw error }
      return { done: { text: 'In the print dialog, turn background graphics on.' } }
    })()
  }
  const put = replace => run('Publishing…', async options => {
    // Whoever follows on a phone needs the slides the talk has.
    const whole = options.activities && !options.slides
    const { readerFile } = await import('./share.js')
    const { html, warnings } = await readerFile({ ...options, languages: true, session: whole ? { server: form.server, code: liveSession().code } : null })
    const url = await publish(form.server, form.name, html, { replace })
    keepPublished(form.server, whole ? url : null)
    return { warnings, done: { text: 'Published. Anyone with this link can open it:', url, follow: whole } }
  })
  const takeDown = run('Taking it down…', async () => { await unpublish(form.server, form.name); keepPublished(); return { done: { text: `${form.name} is no longer on the server.` } } })
  // Polls on the slides start again with a server that is new here.
  const close = () => { if (form.connected) location.reload(); else setForm(null) }
  commands.current.share = show
  const nameFits = form && DECK_NAME_RE.test(form.name)

  useEffect(() => {
    if (!form) return
    const onKey = event => { if (event.key === 'Escape' && !form.busy) close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [form])
  const view = form?.view
  useEffect(() => { if (view) dialog.current.focus() }, [view])
  const go = next => () => set({ view: next, error: null, done: null, warnings: [], taken: null })
  const extras = () => <fieldset disabled={!!form.busy}>
    <legend class="section-title">What goes along</legend>
    {CHOICES.map(([key, label, hint]) => <label key={key} class="share-choice"><input type="checkbox" checked={form[key]} onChange={event => set({ [key]: event.currentTarget.checked })} /> {label}{hint && <span class="hint-text"> {hint}</span>}</label>)}
    {view === 'file' && <label class="share-choice"><input type="checkbox" checked={form.pdf} onChange={event => set({ pdf: event.currentTarget.checked })} /> A PDF inside, to download</label>}
    <label class="share-choice">Only slides <input type="text" class="share-slides" name="slides" value={form.slides} placeholder="all, or 1,3-5" onInput={event => set({ slides: event.currentTarget.value })} /></label>
  </fieldset>
  // Right below the button that was pressed.
  const result = () => <>
    <div role="status">
      {form.busy && <p class="hint-text">{form.busy}</p>}
      {form.done && <p class="share-done">{form.done.text} {form.done.url && <a href={form.done.url} target="_blank" rel="noopener">{form.done.url}</a>}{form.done.follow && ' Phones that join the talk can follow the slides there, too. Publish again after changing the slides.'}</p>}
      {(form.warnings ?? []).map(warning => <p key={warning} class="hint-text">{warning}</p>)}
    </div>
    {form.error && <p class="online-error" role="alert">{form.error}</p>}
  </>

  return <>
    {form && <div class="modal-scrim">
      <div ref={dialog} tabindex="-1" class="modal share-form" role="dialog" aria-modal="true" aria-label="Share">
        <h2>{TITLES[view]}</h2>
        {view === 'start' && <>
          <div class="start-cards is-single">
            <Card picture={<SendPicture />} title="Send a file" text="One file for email or chat. It opens in any browser, also offline." run={go('file')} />
            <Card picture={<PdfPicture />} title="Save a PDF" text="One page per slide, to print or hand in." run={go('pdf')} />
            <Card picture={<LinkPicture />} title="Publish a link" text="Anyone with the link can open the slides. Needs an mdeck server." run={go('publish')} />
          </div>
          <button class="btn is-small" onClick={go('more')}>Pictures, or a folder for a website…</button>
        </>}
        {view === 'file' && <>
          <p class="hint-text">Readers get the slides with an outline, and can present them too.</p>
          {extras()}
          <div class="polls-actions"><button class="btn is-primary" onClick={file} disabled={!!form.busy}>Make the file</button></div>
          {result()}
        </>}
        {view === 'pdf' && <>
          {extras()}
          <div class="polls-actions">
            <button class="btn is-primary" onClick={pdf} disabled={!!form.busy} title="One page per slide; the text can be searched and copied">Make the PDF</button>
            <button class="btn" onClick={printed} disabled={!!form.busy} title="Through the browser's print dialog, which can also save a PDF with sharp text at any size">Print…</button>
          </div>
          {result()}
        </>}
        {view === 'more' && <>
          {extras()}
          <fieldset disabled={!!form.busy}>
            <p class="section-title">Pictures</p>
            <label class="share-choice">Colors <select class="share-look" value={form.appearance} onChange={event => set({ appearance: event.currentTarget.value })}><option value="">As in the talk</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
            <div class="polls-actions">
              <button class="btn" onClick={pictures(false)}>A PNG of each slide</button>
              <button class="btn" onClick={pictures(true)}>All slides in one PNG</button>
            </div>
            <p class="section-title">A folder for a website</p>
            <label class="share-choice"><input type="checkbox" checked={form.launchers} onChange={event => set({ launchers: event.currentTarget.checked })} /> Files that present it from a computer without a network</label>
            <div class="polls-actions"><button class="btn" onClick={folder}>Folder as a zip</button></div>
          </fieldset>
          {result()}
        </>}
        {view === 'publish' && (form.server
          ? <>
            <label class="hint-text">{`${form.server.replace(/^https?:\/\//, '')}/d/`}<input type="text" class="share-name" name="name" value={form.name} onInput={event => set({ name: event.currentTarget.value, taken: null })} /></label>
            {!nameFits && <p class="hint-text">Use lowercase letters, digits and hyphens.</p>}
            {extras()}
            <div class="polls-actions">
              <button class="btn is-primary" onClick={put(false)} disabled={!!form.busy || !nameFits}>Publish</button>
              {form.taken && <button class="btn" onClick={put(true)} disabled={!!form.busy}>Replace the one from {ago(form.taken.updated)}</button>}
              <button class="btn" onClick={takeDown} disabled={!!form.busy || !nameFits}>Take it down</button>
            </div>
            {result()}
          </>
          : <ServerForm own={ownServer()} known={pollServer()} onConnected={server => { if (!ownServer()) keepServer(server); set({ server, connected: true }) }} />)}
        <div class="polls-actions share-leave">
          {view !== 'start' && <button class="btn is-small" onClick={go('start')} disabled={!!form.busy}>Back</button>}
          <button class="btn is-small" onClick={close}>Close</button>
        </div>
      </div>
    </div>}
  </>
}
