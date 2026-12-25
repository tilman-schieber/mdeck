// What the launch page of `mdeck run` has beside presenting: a check of the
// deck, a rehearsal, and the answers and drawings kept with it.
import { useState } from 'preact/hooks'
import { Diagnostics } from '../src/editor/components/Diagnostics.jsx'
import { deck, readAgain, deckPath, expanded } from './deck.js'
import { readResults, writeResults, writeFile } from './deckWrites.js'
import { drawnInk, forgetInk, savedInk } from './ink.js'
import { nameFrom } from '../src/core/deckFiles.js'
import { saveFile } from './saveFile.js'
import { normalizeResults } from '../src/core/results.js'
import { resultsReport, reportAnswersCsv, reportJson, reportSummaryCsv } from '../src/core/resultsReport.js'
import { emptyInk, inkFileFor, serializeInk } from '../src/core/ink.js'
import { parseSlides } from '../src/core/parseSlides.js'

const shownItems = items => items.map(d => ({ ...d, message: d.file ? `${d.file}: ${d.message}` : d.message }))

export function TalkMenu({ flush }) {
  const [talk, setTalk] = useState(null)
  const load = async () => {
    await flush()
    setTalk({ loading: true })
    const now = await readAgain()
    const parsed = parseSlides(expanded(deckPath, now.source))
    const { problems } = await import('./share.js')
    const ink = drawnInk(now) ?? savedInk(now)
    setTalk({
      problems: await problems(),
      report: resultsReport(await readResults(), parsed),
      drawn: Object.values(ink.slides).filter(strokes => strokes.length).length,
      title: parsed.deckConfig?.meta?.title ?? deck.folder,
    })
  }
  const measure = async () => {
    const say = patch => setTalk(current => current && { ...current, ...patch })
    say({ measuring: 'Opening the slides…', measured: null, failed: null })
    try {
      const { shownProblems } = await import('./share.js')
      say({ measured: await shownProblems(), measuring: null })
    } catch (error) { console.warn(error); say({ measuring: null, failed: error.message }) }
  }
  const name = nameFrom(deck) || 'talk'
  // A byte order mark, so that Excel reads the words as UTF-8.
  const csv = (part, text) => saveFile(`${name}-${part}.csv`, new Blob([`\uFEFF${text}`], { type: 'text/csv' }))
  const dropAnswers = async () => { await writeResults(normalizeResults({})); load() }
  const dropDrawings = async () => {
    const now = await readAgain()
    const { width = 1920, height = 1080 } = parseSlides(now.source).deckConfig ?? {}
    forgetInk()
    await writeFile(inkFileFor(deckPath), serializeInk(emptyInk({ width, height })))
    load()
  }

  return <>
    <button class="btn is-small" onClick={load} title="Check the deck, rehearse, and see the answers from the talk">Talk</button>
    {talk && <div class="modal-scrim">
      <div class="modal talk-form" role="dialog" aria-modal="true" aria-label="Talk">
        <h2>Talk</h2>
        <div class="polls-actions">
          <a class="btn is-small" href="./?view=presenter&rehearse=1" target="_blank" rel="noopener" title="Each slide is timed, and the times can be saved into the deck">Rehearse</a>
          <a class="btn is-small" href="./?view=audience" target="_blank" rel="noopener">Audience window</a>
          <a class="btn is-small" href="./?view=reader" target="_blank" rel="noopener">Reader view</a>
        </div>
        {talk.loading ? <p class="hint-text">Checking…</p> : <>
          <h2>Check</h2>
          {talk.problems.length ? <Diagnostics items={shownItems(talk.problems)} /> : <p class="hint-text talk-ok">No mistakes found.</p>}
          <div class="polls-actions"><button class="btn is-small" onClick={measure} disabled={!!talk.measuring} title="Shows every slide, out of sight, and looks for content that does not fit, is cut off or hard to read">Look at every slide</button><span class="hint-text" role="status">{talk.measuring}{talk.measured?.length === 0 && 'Everything fits and can be read.'}</span></div>
          {talk.failed && <p class="online-error" role="alert">{talk.failed}</p>}
          {talk.measured?.length > 0 && <Diagnostics items={shownItems(talk.measured)} />}
          <h2>Answers from the talk</h2>
          {talk.report.length ? <>
            <ul class="talk-answers">{talk.report.map(({ room, slide, question, summary }) => <li key={room}>
              <strong>{slide ? `Slide ${slide}: ` : ''}{question || room}</strong>
              <span class="hint-text"> {summary.phones} {summary.phones === 1 ? 'phone' : 'phones'}{(summary.counts ?? []).slice(0, 3).map(row => ` · ${row.answer} ${row.count}`)}</span>
            </li>)}</ul>
            <div class="polls-actions">
              <button class="btn is-small" onClick={() => csv('answers', reportAnswersCsv(talk.report))}>Answers (CSV)</button>
              <button class="btn is-small" onClick={() => csv('summary', reportSummaryCsv(talk.report))}>Summary (CSV)</button>
              <button class="btn is-small" onClick={() => saveFile(`${name}-answers.json`, new Blob([reportJson(talk.report, { title: talk.title })], { type: 'application/json' }))}>Everything (JSON)</button>
              <Drop label="Drop the answers" onClick={dropAnswers} />
            </div>
          </> : <p class="hint-text">None yet. Answers to polls are kept with the deck while you present.</p>}
          {talk.drawn > 0 && <>
            <h2>Drawings</h2>
            <div class="polls-actions"><span class="hint-text">On {talk.drawn} {talk.drawn === 1 ? 'slide' : 'slides'}.</span><Drop label="Drop the drawings" onClick={dropDrawings} /></div>
          </>}
        </>}
        <div class="polls-actions"><button class="btn is-small" onClick={() => setTalk(null)}>Close</button></div>
      </div>
    </div>}
  </>
}

// Asks first, in its place.
function Drop({ label, onClick }) {
  const [asking, setAsking] = useState(false)
  return asking
    ? <span role="group" aria-label={label}><button class="btn is-small" onClick={() => { setAsking(false); onClick() }}>Yes, drop for good</button> <button class="btn is-small" onClick={() => setAsking(false)}>Keep</button></span>
    : <button class="btn is-small" onClick={() => setAsking(true)}>{label}</button>
}
