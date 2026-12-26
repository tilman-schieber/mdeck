// What the editor knows of the AI: the saved connections, the request that is
// running, and the changes it proposed, until the person has decided on them
// (src/ai/review.js). Nothing here changes the talk but `accept`.
import { useEffect, useReducer, useRef, useState } from 'preact/hooks'
import { Review } from '../ai/review.js'
import { requestChanges, requestOther, tryModel } from '../ai/request.js'
import { requestDrawing } from '../ai/drawing.js'
import { requestTranslation } from '../ai/translate.js'
import { detailLines, printOf, settle, writeRecord } from '../core/translations.js'
import { pickModel, pickSeeing, workOf } from '../ai/models.js'
import { loadConnections, loadModels, loadParts, removeConnection, saveConnection, savePart, sendRequest } from '../ai/client.js'
import { singlePart } from '../runtime/isolated/partBundle.js'
import { loadReferences, saveExtension } from './api.js'
import { pictureForAi } from './pictureForAi.js'
import { createFitCheck } from './fitCheck.js'

const LAST = 'mdeck-editor-ai'
const lastUsed = () => { try { return localStorage.getItem(LAST) } catch { return null } }
// What the talk can cite: null when a reference file could not be read, so
// that nothing is said to be missing.
async function worksOf(deck) {
  if (!deck.deckConfig.bibliography) return []
  try { const files = await loadReferences(); return files.some(({ error }) => error) ? null : files.flatMap(({ works }) => works) } catch { return null }
}
const STOPS = {
  cut: 'The answer was longer than the model may write, so it stops in the middle. What came until then is below.',
  broken: 'The answer broke off. What came until then is below.',
  declined: 'The model declined this request.',
}

/**
 * `select(index)` shows a slide, `addLayouts(registry, ids)` takes in layouts
 * that were saved, `savePicture(file)` keeps a picture. `active`: whether the person sees the changes just now.
 */
export function useAssistant({ state, stateRef, edit, select, addLayouts, savePicture, overrides, active }) {
  const [, redraw] = useReducer(count => count + 1, 0)
  const [connections, setConnections] = useState(null)
  const [used, setUsed] = useState(lastUsed)
  const [models, setModels] = useState({}) // connection id → { list } or { error }
  const [run, setRun] = useState(null) // { step, … } while a request is running
  const [said, setSaid] = useState(null) // { text, error } after it
  const [shownId, setShownId] = useState(null)
  const [look, setLook] = useState('after')
  const own = useRef(null)
  own.current ??= { review: null, bundles: new Map(), saved: new Set(), stop: null, fit: null, translation: null }
  const { bundles } = own.current

  const { review } = own.current
  if (review && state.deck) { review.manifests = state.manifests; review.follow(state.deck) }

  // ─── Connections ────────────────────────────────────────────────────────
  const connection = connections?.find(({ id }) => id === used) ?? connections?.[0] ?? null
  const known = connection && models[connection.id]
  const use = id => { setUsed(id); try { localStorage.setItem(LAST, id) } catch {} }
  const askModels = async id => {
    setModels(now => ({ ...now, [id]: null }))
    try { const list = await loadModels(id); setModels(now => ({ ...now, [id]: { list } })); return list } catch (error) { setModels(now => ({ ...now, [id]: { error: error.message } })); throw error }
  }
  const put = saved => { setConnections(list => list.some(({ id }) => id === saved.id) ? list.map(other => other.id === saved.id ? saved : other) : [...list, saved]); return saved }
  const connect = {
    list: connections, current: connection, models: known?.list ?? null, error: known?.error ?? null, use,
    retry: () => askModels(connection.id).catch(() => {}),
    // Saved first, then asked for its models, which shows whether it works.
    save: async (given, onSaved = () => {}) => { const saved = put(await saveConnection(given)); onSaved(saved); use(saved.id); await askModels(saved.id); return saved },
    remove: async id => { await removeConnection(id); setConnections(list => list.filter(other => other.id !== id)) },
    choose: async (role, model) => put(await saveConnection({ id: connection.id, models: { [role]: model } })),
  }
  useEffect(() => { if (active && !connections) loadConnections().then(setConnections, error => { setConnections([]); setSaid({ text: error.message, error: true }) }) }, [active])
  useEffect(() => { if (active && connection && !(connection.id in models)) askModels(connection.id).catch(() => {}) }, [active, connection?.id])

  // ─── What a change looks like ───────────────────────────────────────────
  const tagOf = item => (item.updates ?? item.change.name).toLowerCase()
  const withItem = item => ({
    ...overrides,
    ...(item.layout ? { layouts: { ...overrides.layouts, [item.layout.id]: item.layout } } : {}),
    ...(bundles.has(item.id) ? { parts: { [tagOf(item)]: { name: item.change.name, ...bundles.get(item.id) } } } : {}),
  })
  const fits = async item => {
    const { review, fit } = own.current
    if (item.kind === 'interactive') try { bundles.set(item.id, await singlePart(item.change.name, item.change.code)) } catch (error) { item.problems.push(error.message); return [] }
    redraw()
    if (!['slide', 'new', 'layout', 'interactive', 'drawing'].includes(item.kind) || review.state(item) !== 'open') return []
    const { deck } = stateRef.current
    const { width = 1920, height = 1080 } = deck.deckConfig
    if (fit?.size !== `${width}x${height}`) { fit?.stop(); own.current.fit = Object.assign(createFitCheck({ width, height }), { size: `${width}x${height}` }) }
    const { source, index } = review.preview(deck, [item])
    const { problems, failure } = await own.current.fit.check({ source, index, overrides: withItem(item), tag: item.kind === 'interactive' ? tagOf(item) : null, drawing: item.kind === 'drawing' })
    if (failure) { item.problems.push(`It cannot be drawn: ${failure}`); redraw(); return [] }
    const before = review.slideOf(item)
    if (!problems.length || item.key === null || before < 0) return problems
    // What did not fit before is not the change's doing.
    const old = await own.current.fit.check({ source: deck.source, index: before, overrides })
    const kinds = new Set(old.problems.map(problem => problem.replace(/\d+/g, '')))
    return problems.filter(problem => !kinds.has(problem.replace(/\d+/g, '')))
  }
  useEffect(() => () => { own.current.fit?.stop(); own.current.stop?.abort() }, [])

  // ─── Going through them ─────────────────────────────────────────────────
  const items = review?.items.filter(item => review.state(item) !== 'replaced') ?? []
  const open = review?.open() ?? []
  // The slide in the talk that a change belongs to; a new one, to the one before it.
  const homeOf = item => { const at = own.current.review.slideOf(item); return item.key === null && at > 0 && !own.current.review.keys.includes(item.newKey) ? at - 1 : at }
  const found = items.find(({ id }) => id === shownId) ?? null
  const shown = found && review.state(found) === 'open' ? found : null
  const show = item => { setShownId(item?.id ?? null); setLook('after'); if (item && homeOf(item) >= 0) select(homeOf(item)) }
  // A slide of the talk shows as it is, or with a change to it. A new slide is
  // another one: it shows only when it is chosen itself.
  const ownChange = index => open.find(item => item.key !== null && review.slideOf(item) === index) ?? null
  const visit = index => {
    own.current.lead = false
    if (shown && shown.key !== null && review.slideOf(shown) === index) return
    setShownId(ownChange(index)?.id ?? null)
    setLook('after')
  }
  useEffect(() => { if (active && !(shown && homeOf(shown) === state.selectedIndex)) visit(state.selectedIndex) }, [state.selectedIndex, active])

  // The first change of a request is shown at once, unless the person went to
  // another slide meanwhile, and a new version in the place of the one before it.
  const seeing = useRef(null)
  seeing.current = shownId
  const arrived = item => {
    const { review } = own.current
    const before = review.items.find(({ id }) => id === seeing.current)
    const here = !before && item.key !== null && review.slideOf(item) === stateRef.current.selectedIndex
    if (review.state(item) === 'open' && (before ? review.replaced.get(before.id) === item.id : own.current.lead || here)) { own.current.lead = false; seeing.current = item.id; show(item) }
    redraw()
  }

  // ─── Requests ───────────────────────────────────────────────────────────
  // `sees`: the request has a picture that the model must be able to read.
  const picked = (task, text, { sees = false } = {}) => { const role = workOf(task, text); return { role, ...(connection && known?.list ? (sees ? pickSeeing : pickModel)(connection, known.list, role) : {}) } }

  // Runs `work` with what every request needs, and says how it ended.
  async function request(task, text, work, options) {
    const { model } = picked(task, text, options)
    if (!model || own.current.stop) return
    const stop = own.current.stop = new AbortController()
    const { signal } = stop
    own.current.lead = true
    setSaid(null)
    const step = now => setRun({ ...now, model: model.id })
    step({ step: 'start' })
    try {
      let form = connection.kind === 'anthropic' ? 'schema' : connection.learned?.[model.id]?.form
      if (!form || form === 'none') {
        step({ step: 'try' })
        form = await tryModel(sendRequest, { connection, model, signal })
        put(await saveConnection({ id: connection.id, learned: { [model.id]: { ...connection.learned?.[model.id], form: form ?? 'none' } } }))
        if (!form) throw new Error(`${model.id} does not give back changes in a form that mdeck can use. Choose another model.`)
      }
      const [parts, works] = await Promise.all([loadParts(), worksOf(stateRef.current.deck)])
      const { deck, manifests } = stateRef.current
      const review = own.current.review ??= new Review(deck, { manifests })
      review.follow(deck)
      review.parts = Object.keys(parts)
      const { message, stop: end, count, model: served } = await work({ review, deck, manifests, connection, model, form, parts, works, signal, fits, onItem: arrived, onStep: step })
      const note = STOPS[end]
      setSaid({ text: [message, note].filter(Boolean).join(' ') || (count ? null : 'There is nothing to change.'), error: !!note, model: served ?? model.id })
    } catch (error) {
      // Remembered, so that the next picture goes to another model.
      if (error.code === 'blind') await saveConnection({ id: connection.id, learned: { [model.id]: { ...connection.learned?.[model.id], sees: false } } }).then(put, () => {})
      setSaid(signal.aborted || error.code === 'stopped' ? { text: 'Stopped. What had come until then is below.' } : { text: error.message, error: true })
    }
    own.current.stop = null
    setRun(null)
    redraw()
  }
  const ask = ({ task, text, scope, notes, selected }) => request(task, text, async given => {
    const result = await requestChanges(sendRequest, { ...given, task, text, scope, notes, selected, at: given.deck.slides.length ? stateRef.current.selectedIndex : null })
    return { ...result, count: result.items.length }
  })
  // A drawing: of the picture at `src`, or as `wish` describes it.
  const draw = ({ spot, src = null, alt = '', wish = '' }) => request('drawing', wish, async given => {
    const picture = src ? { ...await pictureForAi(src), alt } : null
    const result = await requestDrawing(sendRequest, { ...given, spot, picture, wish })
    return { ...result, count: result.items.length }
  }, { sees: !!src })
  // Brings the open language up to date with another one: `from` a version of
  // useLanguages.js, `work` what there is to do. `keep(record)` saves what has
  // been settled.
  const translate = ({ from, to, work, record, wish, keep }) => request('translate', '', async given => {
    const tracked = own.current.translation = { base: record, saved: writeRecord(record), from, to, work, keep, same: [], details: false, keys: given.review.keys }
    const result = await requestTranslation(sendRequest, { ...given, from, to, work, wish, onSame: item => { if (item === 'details') tracked.details = true; else tracked.same.push(item); redraw() } })
    const same = tracked.same.length
    const message = [same && `${same} ${same === 1 ? 'slide says' : 'slides say'} the same already.`, result.message, result.left && `${result.left} ${result.left === 1 ? 'slide is' : 'slides are'} still missing; ask again for the rest.`].filter(Boolean).join(' ')
    return { ...result, message, stop: result.left && result.stop === 'broken' ? 'done' : result.stop, count: result.items.length }
  })
  // What was accepted, or says the same already, is settled between the two
  // languages; undo takes that back as well. Later corrections of an accepted
  // slide belong to its translation.
  useEffect(() => {
    const { translation: tracked, review } = own.current
    if (!tracked || !review || !stateRef.current.deck) return
    const { base, from, to, work, keys, same } = tracked
    const textAt = key => { const at = review.keys.indexOf(key); return at < 0 ? null : printOf(review.texts[at]) }
    const mine = review.items.filter(item => item.translation && item.from.beside === from.deck.source)
    const accepted = mine.filter(item => review.state(item) === 'accepted')
    const done = [
      ...same.map(item => ({ item, print: textAt(keys[item.to]) })),
      ...accepted.filter(({ translation }) => translation.item).map(item => ({ item: item.translation.item, print: item.kind === 'remove' ? null : textAt(item.key ?? item.newKey) })),
    ].filter(({ item, print }) => item.kind === 'remove' || print !== null)
    const details = tracked.details || accepted.some(({ translation }) => translation.details) ? printOf(detailLines(stateRef.current.deck.deckConfig)) : null
    const record = settle(base, from, to, work, { done, details, ordered: mine.filter(({ translation }) => translation.move).every(item => accepted.includes(item)) })
    const text = writeRecord(record)
    if (text === tracked.saved) return
    tracked.saved = text
    tracked.keep(record)
  })
  const other = (item, wish) => request(item.kind === 'text' ? 'spelling' : item.kind, wish, async given => {
    given.onStep({ step: 'other' })
    if (item.kind === 'drawing') { const drawn = await requestDrawing(sendRequest, { ...given, spot: item.spot, picture: item.picture, instead: item, wish }); return { ...drawn, count: drawn.items.length } }
    const result = await requestOther(sendRequest, { ...given, item, wish })
    return { ...result, count: result.item ? 1 : 0 }
  }, { sees: !!item.picture })

  // ─── Deciding ───────────────────────────────────────────────────────────
  const goOn = from => {
    const { review } = own.current
    const left = review.open(), at = review.items.indexOf(from)
    show(left.find(item => review.items.indexOf(item) > at) ?? left[0] ?? null)
  }
  const accept = async chosen => {
    const { review, saved } = own.current
    const wanted = chosen.filter(item => review.state(item) === 'open')
    if (!wanted.length) return
    try {
      // Their files first: the slides need them.
      let registry = null
      const layouts = []
      for (const item of wanted) if (!saved.has(item.id)) {
        for (const { component, layout, picture, text } of review.filesOf(item)) {
          if (component) { await savePart(component, text, { replaces: !!item.updates }); review.parts = [...new Set([...review.parts, component])] }
          if (picture) item.path = (await savePicture(new File([text], picture, { type: 'image/svg+xml' }))).path
          if (layout) { registry = await saveExtension('layout', layout, { 'extension.toml': text }); layouts.push(layout) }
        }
        saved.add(item.id)
      }
      if (registry) addLayouts(registry, layouts)
    } catch (error) { setSaid({ text: error.message, error: true }); return }
    // All in one edit, so that one undo takes them back.
    const { deck, selectedIndex } = stateRef.current
    review.follow(deck)
    const here = review.keys[selectedIndex]
    const { source, index, done } = review.accept(deck, wanted)
    const stay = review.keys.indexOf(here)
    edit(() => ({ source, index: wanted.length > 1 && stay >= 0 ? stay : index }))
    if (done.length) goOn(done.at(-1))
    redraw()
  }
  const reject = chosen => { own.current.review.reject(chosen); goOn(chosen.at(-1)); redraw() }
  // Of several layouts for one slide the person picks one.
  const alternatives = open.filter(item => item.group && open.some(other => other !== item && other.group === item.group))
  const atOnce = open.filter(item => !alternatives.includes(item))

  const proposal = shown && active ? { ...review.preview(state.deck, [shown]), overrides: withItem(shown) } : null
  return {
    connect, run, said, ask, draw, translate, other, picked, stop: () => own.current.stop?.abort(),
    items, open, atOnce, alternatives, stateOf: item => review.state(item), slideOf: item => review.slideOf(item), afterOf: item => review.afterOf(item), visit,
    // Whether what shows over the slide is a slide that the talk does not have yet.
    onNew: active && shown?.key === null && look === 'after',
    shown, show, look, setLook, proposal, accept, reject,
    reopen: item => { review.reopen(item); show(item); redraw() },
    clear: () => { Object.assign(own.current, { review: null, saved: new Set(), translation: null }); bundles.clear(); setShownId(null); setSaid(null); redraw() },
    // For the slide list: how many changes wait on each slide, and where new ones would stand.
    marks: { changed: new Map(open.filter(item => item.key !== null).map(item => [review.slideOf(item), item])), added: open.filter(item => item.key === null).map(item => ({ item, at: review.slideOf(item) })) },
  }
}
