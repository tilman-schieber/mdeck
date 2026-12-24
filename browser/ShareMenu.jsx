// Hands the deck out: one file for readers, a PDF, or a link on an MDeck server.
import { useState } from 'preact/hooks'
import { ago, publish, unpublish } from './publish.js'
import { DECK_NAME_RE, nameFrom } from './deckFiles.js'
import { hasKey, keepPublished, liveSession } from './live.js'
import { deckServer } from './PollsMenu.jsx'
import { deck } from './deck.js'
import { saveFile } from './saveFile.js'
import { parseSlideNumbers } from '../src/cli/args.js'

const CHOICES = [
  ['notes', 'Speaker notes', 'Readers can then see them'],
  ['activities', 'Slides with polls'],
  ['answers', 'Answers from the talk'],
  ['drawings', 'Drawings'],
]

export function ShareMenu({ flush }) {
  const [form, setForm] = useState(null)
  const show = async () => {
    await flush()
    const server = deckServer()
    setForm({ notes: false, activities: true, answers: true, drawings: true, slides: '', name: nameFrom(deck), server: server && hasKey(server) ? server : null })
  }
  const set = patch => setForm(current => current && { ...current, ...patch })
  const run = (label, work) => async () => {
    set({ busy: label, error: null, done: null, warnings: [], taken: null })
    try {
      const { notes, activities, answers, drawings, slides } = form
      set({ busy: null, ...await work({ notes, activities, answers, drawings, slides: slides.trim() ? parseSlideNumbers(slides) : null }) })
    } catch (error) { console.warn(error); set({ busy: null, error: error.message, taken: error.taken ?? null }) }
  }
  const file = run('Making the file…', async options => {
    const { readerFile } = await import('./share.js')
    const { html, warnings } = await readerFile(options)
    const name = `${nameFrom(deck) || 'talk'}.html`
    saveFile(name, new Blob([html], { type: 'text/html' }))
    return { warnings, done: { text: `Made ${name}. It opens in any browser, also offline.` } }
  })
  const pdf = () => {
    // Opened during the click, so that pop-up blockers allow it.
    const tab = window.open('about:blank', '_blank')
    run('Preparing the PDF…', async options => {
      try {
        if (!tab) throw new Error('The browser did not let this page open a tab for the PDF')
        const { printDeck } = await import('./share.js')
        await printDeck(tab, options)
      } catch (error) { tab?.close(); throw error }
      return { done: { text: 'In the print dialog, choose “Save as PDF”, with background graphics on.' } }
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
  const nameFits = form && DECK_NAME_RE.test(form.name)

  return <>
    <button class="btn is-small" onClick={show} title="Send the deck as one file, save a PDF or publish it">Share</button>
    {form && <div class="modal-scrim">
      <div class="modal share-form" role="dialog" aria-modal="true" aria-label="Share">
        <h2>Share</h2>
        <fieldset disabled={!!form.busy}>
          <legend class="hint-text">Goes along</legend>
          {CHOICES.map(([key, label, hint]) => <label key={key} class="share-choice"><input type="checkbox" checked={form[key]} onChange={event => set({ [key]: event.currentTarget.checked })} /> {label}{hint && <span class="hint-text"> {hint}</span>}</label>)}
          <label class="share-choice">Only slides <input type="text" class="share-slides" name="slides" value={form.slides} placeholder="all, or 1,3-5" onInput={event => set({ slides: event.currentTarget.value })} /></label>
        </fieldset>
        <div class="deck-choices">
          <button class="btn" onClick={file} disabled={!!form.busy}>One file to send or host</button>
          <button class="btn" onClick={pdf} disabled={!!form.busy}>PDF…</button>
        </div>
        <h2>Publish on your MDeck server</h2>
        {form.server
          ? <>
            <label class="hint-text">{`${form.server.replace(/^https?:\/\//, '')}/d/`}<input type="text" class="share-name" name="name" value={form.name} onInput={event => set({ name: event.currentTarget.value, taken: null })} /></label>
            {!nameFits && <p class="hint-text">Use lowercase letters, digits and hyphens.</p>}
            <div class="polls-actions">
              <button class="btn is-small" onClick={put(false)} disabled={!!form.busy || !nameFits}>Publish</button>
              {form.taken && <button class="btn is-small" onClick={put(true)} disabled={!!form.busy}>Replace the one from {ago(form.taken.updated)}</button>}
              <button class="btn is-small" onClick={takeDown} disabled={!!form.busy || !nameFits}>Take it down</button>
            </div>
          </>
          : <p class="hint-text">Enter the server and its code under Polls first.</p>}
        <div role="status">
          {form.busy && <p class="hint-text">{form.busy}</p>}
          {form.done && <p class="share-done">{form.done.text} {form.done.url && <a href={form.done.url} target="_blank" rel="noopener">{form.done.url}</a>}{form.done.follow && ' Phones that join the talk can follow the slides there, too. Publish again after changing the slides.'}</p>}
          {(form.warnings ?? []).map(warning => <p key={warning} class="hint-text">{warning}</p>)}
        </div>
        {form.error && <p class="online-error" role="alert">{form.error}</p>}
        <div class="polls-actions"><button class="btn is-small" onClick={() => setForm(null)}>Close</button></div>
      </div>
    </div>}
  </>
}
