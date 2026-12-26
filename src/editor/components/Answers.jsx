import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { reportAnswersCsv, reportJson, reportSummaryCsv } from '../../core/resultsReport.js'
import { nameFrom } from '../../core/deckFiles.js'
import { dropAnswers, loadAnswers } from '../api.js'
import { download } from '../download.js'
import { Drop } from './Drop.jsx'

// What was answered while the talk was given, as it is kept with the slides.
function useAnswers() {
  const [report, setReport] = useState(null)
  const [error, setError] = useState(null)
  const take = work => work.then(next => { setReport(next); setError(null) }, problem => setError(problem.message))
  useEffect(() => {
    const load = () => take(loadAnswers())
    load()
    // The talk may have been given in another window meanwhile.
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [])
  return { report, error, drop: room => take(dropAnswers(room)) }
}

const FIRST = 6
const when = date => { try { return new Date(date).toLocaleDateString(undefined, { dateStyle: 'medium' }) } catch { return '' } }

function Result({ entry, onDrop }) {
  const [all, setAll] = useState(false)
  const { summary, kind } = entry, counts = summary.counts ?? []
  const most = Math.max(1, ...counts.map(row => row.count)), total = summary.voted ?? summary.answers
  const about = [`${summary.phones} ${summary.phones === 1 ? 'phone' : 'phones'}`, summary.average != null && `average ${summary.average}`, entry.savedAt && when(entry.savedAt)]
  return <>
    <p class="muted">{about.filter(Boolean).join(' · ')}</p>
    {kind === 'question'
      ? <ul class="result-words">{(all ? counts : counts.slice(0, FIRST)).map(row => <li key={row.answer}>{row.answer}{row.count > 1 && <b> ×{row.count}</b>}</li>)}</ul>
      : <ul class="result-bars">{(all ? counts : counts.slice(0, FIRST)).map(row => <li key={row.answer} style={{ '--share': row.count / most }} title={total ? `${Math.round(row.count / total * 100)} %` : undefined}><span>{row.answer}</span><b>{row.count}</b></li>)}</ul>}
    <div class="result-actions">
      {counts.length > FIRST && <button type="button" class="btn is-small" onClick={() => setAll(!all)}>{all ? 'Fewer' : `All ${counts.length}`}</button>}
      {onDrop && <Drop label="Remove these answers" onClick={onDrop} />}
    </div>
  </>
}

/** All of them, question by question, to look at, save as a file or drop. */
export function Answers({ deck, name, onSelect }) {
  const { report, error, drop } = useAnswers()
  if (error) return <p class="insert-error" role="alert">{error}</p>
  if (!report) return <p class="hint-text">Reading…</p>
  if (!report.length) return <p class="hint-text">None yet. What people answer while you present is kept with your slides and shows up here, also for a talk that you got from someone with its answers.</p>
  const title = deck.deckConfig.meta?.title ?? name
  const file = nameFrom({ file: name, folder: title }) || 'talk'
  return <>
    {report.map(entry => <section class="result" key={entry.room}>
      <h4>{entry.slide ? <button type="button" class="text-link" title="Go to this slide" onClick={() => onSelect(entry.slide - 1)}>Slide {entry.slide}</button> : <span class="muted">No longer in the talk</span>} {entry.question || entry.room}</h4>
      <Result entry={entry} onDrop={() => drop(entry.room)} />
    </section>)}
    <div class="result-actions">
      <button type="button" class="btn is-small" title="Every answer in a row of its own, for Excel" onClick={() => download(`${file}-answers.csv`, reportAnswersCsv(report), 'text/csv')}>Answers (CSV)</button>
      <button type="button" class="btn is-small" title="How often each answer was given, for Excel" onClick={() => download(`${file}-summary.csv`, reportSummaryCsv(report), 'text/csv')}>Summary (CSV)</button>
      <button type="button" class="btn is-small" title="All of it, for other programs" onClick={() => download(`${file}-answers.json`, reportJson(report, { title }), 'application/json')}>Everything (JSON)</button>
      {report.length > 1 && <Drop label="Remove all answers" onClick={() => drop(null)} />}
    </div>
  </>
}

/** Those to one question, below its settings; nothing before there are any. */
export function AnswersTo({ room }) {
  const { report } = useAnswers()
  const entry = report?.find(other => other.room === room)
  return entry ? <section class="result" aria-label="Answers so far"><h4>Answers so far</h4><Result entry={entry} /></section> : null
}
