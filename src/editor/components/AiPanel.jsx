import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { writingModels } from '../../ai/models.js'
import { ConnectionForm } from './AiConnection.jsx'
import { ChangeCard } from './ChangeCard.jsx'
import { Field } from './Field.jsx'
import { TranslationBox } from './Languages.jsx'
import { RedrawBox } from './RedrawPicture.jsx'
import { spotForNew } from '../../ai/placeDrawing.js'

const TASKS = {
  spelling: { label: 'Fix spelling', icon: 'check', now: true, title: 'Spelling, grammar and punctuation of the slides chosen below' },
  shorten: { label: 'Shorten', icon: 'remove', now: true, title: 'Fewer words on the slides chosen below; your words go into the notes' },
  layout: { label: 'Other layouts', icon: 'columns', now: true, title: 'Three other arrangements of this slide' },
  new: { label: 'New slides', icon: 'add', placeholder: 'What are the new slides about? For example: two slides on how a vaccine works, for pupils of 14' },
  drawing: { label: 'Drawing', icon: 'pen', placeholder: 'What should the drawing show? For example: the water cycle, with sea, clouds, rain and river' },
  interactive: { label: 'Interactive part', icon: 'finger', placeholder: 'What should one be able to try? For example: a curve of growth, with a slider for the rate' },
}
const STEPS = {
  start: () => 'Starting…', try: ({ model }) => `Trying how ${model} answers. This happens once…`,
  ask: ({ model }) => `${model} is working on it…`,
  redraw: ({ model }) => `${model} is redrawing the picture…`, draw: ({ model }) => `${model} is drawing…`,
  translate: ({ part, parts, language }) => `Writing ${language}${parts > 1 ? `, part ${part} of ${parts}` : ''}…`,
  check: () => 'Checking that it works and fits…', repair: ({ count }) => `Having ${count === 1 ? 'one change' : `${count} changes`} corrected…`, other: () => 'Making another version…',
}

// Asking the AI, and deciding on what it proposes. `wanted` is the task the
// person came for from elsewhere in the editor: { task }, or { redraw } with
// the picture to redraw; `onWanted(null)` when that is done. `translation`
// is the language they are bringing this one up to date with, if they are.
export function AiPanel({ ai, state, picked, wanted, onWanted, translation }) {
  const { connect } = ai
  const [form, setForm] = useState(null) // the connection to change, or 'new'
  // Stays until the first connection works.
  useEffect(() => { if (connect.list && !connect.current) setForm('new') }, [connect.list])
  if (!connect.list) return <p class="empty">Loading…</p>
  if (form || !connect.current) return <ConnectionForm key={form?.id ?? 'new'} connection={form === 'new' ? null : form} first={!connect.list.length} onSave={connect.save} onDone={() => setForm(null)}
    onCancel={connect.list.length ? () => setForm(null) : null} onRemove={async id => { await connect.remove(id); setForm(null) }} />
  return <div class="form ai-panel">
    {wanted?.redraw ? <RedrawBox key={wanted.redraw.src} ai={ai} state={state} redraw={wanted.redraw} onConnection={setForm} onClose={() => onWanted(null)} />
      : translation?.wanted && translation.languages.ready ? <TranslationBox key={translation.wanted.from} ai={ai} {...translation} onConnection={setForm} /> : <RequestBox ai={ai} state={state} picked={picked} wanted={wanted} onConnection={setForm} />}
    <Changes ai={ai} state={state} />
  </div>
}

function RequestBox({ ai, state, picked, wanted, onConnection }) {
  const { connect, run, said } = ai
  const { deck, selectedIndex, range } = state
  const [text, setText] = useState('')
  const [task, setTask] = useState('free')
  const [scope, setScope] = useState('slide')
  const [notes, setNotes] = useState(false)
  const [about, setAbout] = useState(true)
  const box = useRef(null)
  const several = range.length > 1
  useEffect(() => { setScope(now => several ? 'range' : now === 'range' ? 'slide' : now) }, [several])
  const start = next => { setTask(next); box.current?.focus() }
  useEffect(() => { if (wanted?.task) start(wanted.task) }, [wanted])

  const any = deck.slides.length > 0
  const { model, chosen, ask, none, role } = ai.picked(task, text)
  const indexes = !any ? [] : scope === 'talk' ? deck.slides.map((_, index) => index) : scope === 'range' ? range : [selectedIndex]
  const selected = about && scope === 'slide' && picked?.text ? picked.text : ''
  const send = (which, words = '') => which === 'drawing' ? ai.draw({ spot: spotForNew(deck, selectedIndex, picked, state.manifests), wish: words }) : ai.ask({ task: which, text: words, scope: which === 'layout' ? [selectedIndex] : indexes, notes, selected: which === 'free' ? selected : '' })
  const submit = event => { event?.preventDefault(); if (!text.trim() || run || !model) return; send(task, text); setText(''); setTask('free') }
  const chip = which => {
    const { label, icon, now, title } = TASKS[which]
    return <button key={which} type="button" class={`btn is-small${task === which ? ' is-primary' : ''}`} title={now && model ? `${title}, by ${ai.picked(which).model?.id}` : title} disabled={!!run || !model || ((now || which === 'drawing') && !any)} aria-pressed={now ? undefined : task === which}
      onClick={() => now ? send(which) : task === which ? setTask('free') : start(which)}><Icon name={icon} size={13} />{label}</button>
  }
  const scopes = [['slide', 'This slide'], several && ['range', `${range.length} slides`], ['talk', 'Whole talk']].filter(Boolean)
  return <form class="ai-request" onSubmit={submit}>
    <textarea ref={box} rows={4} aria-label="What should change?" value={text} placeholder={TASKS[task]?.placeholder ?? 'What should change? For example: make this shorter, or explain the second point with a chart'}
      onInput={event => setText(event.currentTarget.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit() } }} />
    <div class="ai-chips">{Object.keys(TASKS).map(chip)}</div>
    {any && task !== 'drawing' && <span class="segmented" role="group" aria-label="Which slides">{scopes.map(([id, label]) => <button key={id} type="button" class={scope === id ? 'is-active' : ''} aria-pressed={scope === id} onClick={() => setScope(id)}>{label}</button>)}</span>}
    {picked?.text && scope === 'slide' && task !== 'drawing' && <label class="insert-check"><input type="checkbox" checked={about} onChange={event => setAbout(event.currentTarget.checked)} />About what is selected on the slide</label>}
    {task !== 'drawing' && <label class="insert-check"><input type="checkbox" checked={notes} onChange={event => setNotes(event.currentTarget.checked)} />Send my notes, too</label>}
    <ModelChoice connect={connect} role={role} model={model} chosen={chosen} ask={ask} none={none} onConnection={onConnection} />
    <div class="row">
      {run ? <button type="button" class="btn" onClick={ai.stop}>Stop</button> : <button type="submit" class="btn is-primary" disabled={!text.trim() || !model}><Icon name="ai" size={14} />Ask</button>}
      <Said run={run} />
    </div>
    <Said said={run ? null : said} />
    {!ai.items.length && !run && task === 'drawing' && <p class="hint-text">It comes onto the slide you see, in the colors of your theme. {connect.current.name} gets what you write and the text of this slide.</p>}
    {!ai.items.length && !run && task !== 'drawing' && <p class="hint-text">{connect.current.name} gets the text of your whole talk and the titles of your sources, so that what it writes fits in. Nothing changes in your talk until you accept it.</p>}
  </form>
}

/** What the AI is doing (`run`), or how it ended (`said`). */
export function Said({ run, said }) {
  if (run !== undefined) return <span class="ai-said" role="status">{run ? <><Icon name="loading" size={14} class="icon is-turning" />{STEPS[run.step]?.(run)}</> : null}</span>
  return said?.text ? <p class={said.error ? 'insert-error' : 'note'} role={said.error ? 'alert' : 'status'}>{said.text}{said.model && <small>{said.model}</small>}</p> : null
}

export function ModelChoice({ connect, role, model, chosen, ask, none, onConnection }) {
  const { current, list, models, error } = connect
  const choices = models ? writingModels(current, models) : []
  return <div class="ai-model">
    {list.length > 1 && <div class="chips" role="group" aria-label="Service">{list.map(({ id, name }) => <button type="button" key={id} class="chip" aria-pressed={id === current.id} onClick={() => connect.use(id)}>{name}</button>)}</div>}
    <div class="row">
      {models && !none && <select aria-label="Model" value={chosen ? model.id : ''} onChange={event => connect.choose(role, event.currentTarget.value)} title={role === 'quick' ? 'The model for small corrections' : 'The model for everything but small corrections'}>
        <option value="">{ask ? 'Choose a model' : `Automatic: ${chosen ? 'mdeck chooses' : model.id}`}</option>
        {choices.map(({ id, name }) => <option key={id} value={id}>{name && name !== id ? `${name} (${id})` : id}</option>)}
      </select>}
      <button type="button" class="btn is-small is-icon" title={`Change the connection to ${current.name}`} aria-label="Change this connection" onClick={() => onConnection(current)}><Icon name="settings" size={14} /></button>
      <button type="button" class="btn is-small is-icon" title="Another service" aria-label="Another service" onClick={() => onConnection('new')}><Icon name="add" size={14} /></button>
    </div>
    {!models && !error && <p class="hint-text">Asking {current.name} for its models…</p>}
    {ask && <p class="hint-text">mdeck does not know these models. Choose the one that writes best; it is remembered.</p>}
    {none && models && <p class="insert-error" role="alert">{current.name} offers no model that writes text{current.kind === 'ollama' ? '. Get one first, for example with “ollama pull qwen3”' : ''}.</p>}
    {error && <p class="insert-error" role="alert">{error} <button type="button" class="btn is-small" onClick={connect.retry}>Try again</button></p>}
  </div>
}

function Changes({ ai, state }) {
  const { items, open, atOnce, alternatives, run } = ai
  if (!items.length) return null
  const done = item => ['open', 'broken'].includes(ai.stateOf(item)) ? 0 : 1
  const waiting = [...new Set(alternatives.map(item => ai.slideOf(item) + 1))]
  return <section class="ai-changes" aria-label="Proposed changes">
    <div class="ai-changes-head">
      <h3>{open.length ? `${open.length} ${open.length === 1 ? 'change' : 'changes'} to decide on` : 'All decided'}</h3>
      {!open.length && !run && <button type="button" class="btn is-small" onClick={ai.clear}>Clear the list</button>}
      {atOnce.length > 1 && <button type="button" class="btn is-small is-primary" onClick={() => ai.accept(atOnce)} title="In one step, which one undo takes back">Accept all</button>}
      {open.length > 1 && <button type="button" class="btn is-small" onClick={() => ai.reject(open)}>Reject all</button>}
    </div>
    {waiting.length > 0 && <p class="hint-text">Pick one of the layouts for slide {waiting.join(', ')}.{atOnce.length > 1 ? ' “Accept all” leaves them to you.' : ''}</p>}
    {/* What is decided goes below what waits. */}
    <ol>{[...items].sort((a, b) => done(a) - done(b)).map(item => <ChangeCard key={item.id} ai={ai} item={item} deck={state.deck} />)}</ol>
  </section>
}
