import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { englishName, isLanguageCode, languageName } from '../../core/languages.js'
import { fullName, wordsFor } from '../useLanguages.js'
import { countWork } from '../../core/translations.js'
import { MenuButton } from './Menu.jsx'
import { ModelChoice, Said } from './AiPanel.jsx'
import { useDialog } from '../useDialog.js'

export const CODES = ['ar', 'bg', 'ca', 'cs', 'da', 'de', 'de-CH', 'el', 'en', 'es', 'et', 'fa', 'fi', 'fr', 'he', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'ko', 'lt', 'lv', 'nb', 'nl', 'pl', 'pt', 'pt-BR', 'ro', 'ru', 'sk', 'sl', 'sq', 'sr', 'sv', 'tr', 'uk', 'vi', 'zh']

const slides = count => `${count} ${count === 1 ? 'slide' : 'slides'}`
// How another language stands beside the open one.
function standing({ here, there }, own) {
  if (!there.known) return 'not compared yet'
  if (there.first) return `${slides(there.first)} not translated yet`
  if (here.first) return `${slides(here.first)} of ${own} not translated yet`
  return [there.all && `behind: ${wordsFor(there)} here`, here.all && `ahead: ${wordsFor(here)} there`].filter(Boolean).join('; ') || 'up to date'
}

/**
 * The languages the talk is in, how each stands, and what an AI can do about
 * it. `go(lang, query)` opens one, `update(lang)` brings the open one up to
 * date with `lang`.
 */
export function LanguageMenu({ languages, go, update, onAdd }) {
  const { own, others, list } = languages
  const items = () => {
    const mine = own ? englishName(own) : null
    const all = others.map(({ lang }) => ({ lang, name: englishName(lang), at: languages.compare(lang) }))
    const work = all.flatMap(({ lang, name, at }) => !at.here.known ? [{ icon: 'ai', label: `Compare ${mine} with ${name}…`, hint: `finds what ${mine} says differently`, run: () => update(lang) }] : [
      at.here.all && { icon: 'ai', label: at.here.first ? `Translate ${mine} from ${name}…` : `Update ${mine} from ${name}…`, hint: wordsFor(at.here), run: () => update(lang) },
      at.there.all && { icon: 'ai', label: at.there.first ? `Translate ${name} from ${mine}…` : `Update ${name} from ${mine}…`, hint: `${wordsFor(at.there)}; opens ${name}`, run: () => go(lang, { from: own, ai: '1' }) },
    ].filter(Boolean))
    return [
      { title: 'This talk in' },
      ...(list.length ? list.map(({ lang }) => lang === own ? { icon: 'check', label: fullName(lang), hint: 'open now', run: () => {} } : { label: fullName(lang), hint: standing(all.find(other => other.lang === lang).at, mine), run: () => go(lang) }) : [{ icon: 'check', label: own ? fullName(own) : 'One language', hint: 'the only version so far', run: () => {} }]),
      ...(work.length ? [{ title: 'With AI' }, ...work] : []),
      { title: 'More' },
      { icon: 'add', label: 'Add a language…', hint: 'translated by an AI, or a copy to translate yourself', run: onAdd },
    ]
  }
  return <MenuButton items={items} onOpen={languages.refresh} label={`Languages of the talk${own ? `; this one is ${englishName(own)}` : ''}`} title="The languages of this talk: switch, add one, keep them up to date" class="btn is-quiet language-menu">
    <Icon name="languages" size={16} /><span>{own && list.length ? languageName(own) : 'Language'}</span>{list.length > 1 && <b class="language-count">{list.length}</b>}<Icon name="dropdown" size={13} />
  </MenuButton>
}

function LanguageChoice({ label, name, value, onChange, without = [] }) {
  const [other, setOther] = useState(false)
  return <label class="field-label">{label}
    <select name={name} value={other ? 'other' : value} onChange={event => { const { value: next } = event.currentTarget; setOther(next === 'other'); onChange(next === 'other' ? '' : next) }}>
      <option value="" disabled>Choose…</option>
      {CODES.filter(code => !without.includes(code)).map(code => ({ code, text: fullName(code), by: englishName(code) })).sort((a, b) => a.by.localeCompare(b.by)).map(({ code, text }) => <option key={code} value={code}>{text}</option>)}
      <option value="other">Another language…</option>
    </select>
    {other && <input type="text" name={`${name}-code`} placeholder="Its code, such as eu or fr-CA" value={value} onInput={event => onChange(event.currentTarget.value.trim())} />}
  </label>
}

/** Adding a language: which one, and who translates. */
export function AddLanguage({ languages, onClose }) {
  const { own, named, list } = languages
  const [from, setFrom] = useState(own ?? 'en')
  const [lang, setLang] = useState('')
  const [wish, setWish] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const dialog = useDialog(busy ? null : onClose)
  const right = isLanguageCode(lang) && isLanguageCode(from)
  const add = async ai => {
    setBusy(true)
    setError(null)
    try { await languages.add({ from, lang, wish, ai }) } catch (problem) { setError(problem.message); setBusy(false) }
  }
  return <div class="modal-scrim">
    <form ref={dialog} class="modal language-form" role="dialog" aria-modal="true" aria-label="Add a language" onSubmit={event => { event.preventDefault(); if (right && !busy) add(true) }}>
      <h2>Add a language</h2>
      {!named && <LanguageChoice label="These slides are in" name="own" value={from} onChange={setFrom} />}
      <LanguageChoice label="New language" name="lang" value={lang} onChange={setLang} without={[from, ...list.map(one => one.lang)]} />
      {lang && !isLanguageCode(lang) && <p class="insert-error" role="alert">Write the language as a code, such as eu or fr-CA.</p>}
      <label class="field-label">What an AI should pay attention to
        <textarea name="wish" rows={2} value={wish} onInput={event => setWish(event.currentTarget.value)} placeholder="If anything. For example: address the audience formally; keep “machine learning” in English" /></label>
      <p class="hint-text">The new version starts as a copy of these slides, in a file of its own beside them. An AI's translation is shown slide by slide, and you accept or reject each one. While you present, <b>L</b> switches between the languages.</p>
      {error && <p class="insert-error" role="alert">{error}</p>}
      <div class="modal-actions">
        <button type="submit" class="btn is-primary" disabled={!right || busy}><Icon name="ai" size={14} />Translate with AI</button>
        <button type="button" class="btn" disabled={!right || busy} onClick={() => add(false)}>Translate it myself</button>
        <button type="button" class="btn" disabled={busy} onClick={onClose}>Cancel</button>
      </div>
    </form>
  </div>
}

/** Before the slides of another language take the place of these, with changes nobody decided on. */
export function LeaveDialog({ count, onGo, onClose }) {
  const dialog = useDialog(onClose)
  return <div class="modal-scrim">
    <div ref={dialog} class="modal" role="dialog" aria-modal="true" aria-label="Undecided changes">
      <h2>{count === 1 ? 'One proposed change is' : `${count} proposed changes are`} undecided</h2>
      <p class="hint-text">Opening another language drops what you have not accepted. What you accepted stays.</p>
      <div class="modal-actions"><button type="button" class="btn is-primary" autofocus onClick={onClose}>Stay here</button><button type="button" class="btn" onClick={onGo}>Drop and open</button></div>
    </div>
  </div>
}

/**
 * In the AI's panel: bringing the open language up to date with another one.
 * `wanted`: { from, start }, `start` when the person has asked for it already.
 */
export function TranslationBox({ ai, languages, wanted, onStarted, onClose, onConnection }) {
  const { connect, run, said } = ai
  const { from } = wanted
  const [wish, setWish] = useState(languages.wish)
  const { model, chosen, ask, none, role } = ai.picked('translate', '')
  const source = languages.version(from), work = languages.workFrom(from)
  // What waits below to be decided on is not asked for again.
  const waiting = new Set(ai.open.map(({ translation }) => translation?.item?.from).filter(place => place >= 0))
  const isWaiting = kind => ai.open.some(({ translation }) => translation?.[kind])
  const left = work && { ...work, items: work.items.filter(item => item.kind === 'remove' ? !ai.open.some(({ translation }) => translation?.item?.kind === 'remove' && translation.item.row === item.row) : !waiting.has(item.from)), moves: isWaiting('move') ? [] : work.moves, details: isWaiting('details') ? null : work.details }
  const count = left && countWork(left)
  const start = () => {
    if (wish.trim() !== languages.wish) languages.setWish(wish)
    ai.translate({ from: source, to: languages.own, work: left, record: languages.record, wish, keep: languages.keep })
  }
  const begun = useRef(false)
  useEffect(() => { if (wanted.start && !begun.current && model && count && !run) { begun.current = true; onStarted(); if (count.all) start() } }, [wanted, model, !!count, run])
  if (!count) return <div class="ai-request"><p class="hint-text">Reading {englishName(from)}…</p></div>
  const mine = englishName(languages.own), theirs = englishName(from)
  return <section class="ai-request translation-box" aria-label={`${mine} from ${theirs}`}>
    <h3>{mine} from {theirs}</h3>
    <p class="translation-work">{count.all ? count.known ? `In ${theirs}: ${wordsFor(count)}.` : `Nobody has compared the two yet: ${wordsFor(count)}.` : ai.open.length ? 'The rest is below, for you to decide on.' : `${mine} says what ${theirs} does.`}</p>
    {count.all > 0 && <label class="field-label">What to pay attention to<textarea rows={2} value={wish} disabled={!!run} onInput={event => setWish(event.currentTarget.value)} placeholder="Formal or informal, terms to keep, …" /></label>}
    {count.all > 0 && <ModelChoice connect={connect} role={role} model={model} chosen={chosen} ask={ask} none={none} onConnection={onConnection} />}
    <div class="row">
      {run ? <button type="button" class="btn" onClick={ai.stop}>Stop</button> : count.all > 0 && <button type="button" class="btn is-primary" disabled={!model} onClick={start}><Icon name="ai" size={14} />{!count.known ? 'Compare' : count.first ? 'Translate' : 'Update'}</button>}
      {!run && count.all > 0 && <button type="button" class="btn" title={`Nothing changes; ${mine} and ${theirs} count as the same from now on`} onClick={() => languages.agree(from)}>They match already</button>}
      {!run && <button type="button" class="btn" onClick={onClose}>{count.all ? 'Not now' : 'Done'}</button>}
      <Said run={run} />
    </div>
    <Said said={run ? null : said} />
    {count.all > 0 && !run && !ai.items.length && connect.current && <p class="hint-text">{connect.current.name} gets the text of both versions, with your notes. Nothing changes until you accept it.</p>}
  </section>
}
