// One request to the AI, from the question to checked changes in the review.
// `send(request, { onText, signal })` reaches the service: through the server
// of `mdeck edit`, or from the page itself (browser/ai.js).
import { answerReader, answerSchema } from './schema.js'
import { askAgain, askForOther, inOtherLanguage, instructions, kindsFor, question, wholeTalk } from './instructions.js'
import { FORMS } from './connections.js'

export const forms = model => model.schema === false ? FORMS.slice(1) : FORMS
// A service that does not know the form says so; any other mistake is one.
const formRefused = error => ['refused', 'missing'].includes(error.code) && [400, 404, 422].includes(error.status) && /response_format|json_schema|schema|format|structured|strict/i.test(error.detail ?? '')

/** Whether and how a model gives back changes, tried on one short slide: a form, or null. */
export async function tryModel(send, { connection, model, signal }) {
  const system = instructions({ deck: { deckConfig: {}, slides: [] }, manifests: {} })
  const ask = [wholeTalk({ slides: ['# Our gardn\n\nTomatoes need sun.\n'] }), question({ task: 'spelling', scope: [1] })]
  for (const form of forms(model)) {
    const got = []
    const reader = answerReader({ onChange: change => got.push(change) })
    try { await send({ connection: connection.id, model, form, system, messages: [{ role: 'user', content: ask }], schema: answerSchema(['text']), effort: 'low' }, { onText: piece => reader.add(piece), signal }) } catch (error) {
      if (formRefused(error)) continue
      throw error
    }
    reader.end()
    if (got.some(change => change?.kind === 'text' && Number(change.slide) === 1 && typeof change.find === 'string' && '# Our gardn'.includes(change.find) && /garden/i.test(String(change.replace)))) return form
  }
  return null
}

export const partsOf = (deck, parts) => Object.keys(parts).filter(name => new RegExp(`<${name.toLowerCase()}[\\s/>]`, 'i').test(deck.source))
const talkOf = (review, deck, notes, parts, works) => {
  const used = partsOf(deck, parts)
  return wholeTalk({ slides: deck.slides.map((_, index) => review.textFor(deck, index, { notes })), parts: Object.fromEntries(used.map(name => [name, parts[name]])), others: Object.keys(parts).filter(name => !used.includes(name)), works: works ?? [] })
}

/**
 * Asks for changes. The AI reads the whole talk; `scope` lists the slides the
 * request is about, by index; `parts` holds the code of the deck's components
 * by name; `works` the works that can be cited, null when they are not
 * known; `fits(item)` resolves to what does not fit when the change is
 * drawn. `onItem(item)` hears of each change as it comes and again when it was
 * replaced. Resolves to { message, items, stop, model }.
 */
export async function requestChanges(send, { review, deck, manifests, connection, model, form = 'schema', task = 'free', text = '', scope, at = null, selected = '', notes = false, parts = {}, works = null, signal, onItem = () => {}, onText = () => {}, onStep = () => {}, fits = async () => [] }) {
  const from = review.begin(deck, { notes })
  from.parts = partsOf(deck, parts)
  from.works = works
  from.keepWords = task === 'shorten'
  const allowed = kindsFor(task)
  const asked = {
    // The same form for every task: with another one a service reads the talk anew.
    connection: connection.id, model, form, system: instructions({ deck, manifests }), schema: answerSchema(),
    effort: task === 'interactive' ? 'high' : 'medium',
  }
  const ask = [talkOf(review, deck, notes, parts, works), question({ task, text, scope: scope.map(index => index + 1), at: at === null ? null : at + 1, selected })]
  const items = []
  const reader = answerReader({ onChange: change => {
    const item = review.add(from, change)
    if (allowed && item.change && !allowed.includes(item.kind)) item.problems.push(`Only these kinds of change were asked for: ${allowed.join(', ')}`)
    items.push(item)
    onItem(item)
  } })
  onStep({ step: 'ask' })
  const result = await send({ ...asked, messages: [{ role: 'user', content: ask }] }, { onText: piece => { reader.add(piece); onText(piece) }, signal })
  const said = reader.end()
  const answer = { message: said.message, items, stop: result.stop === 'done' && !said.whole ? 'broken' : result.stop, model: result.model ?? model.id }

  // What does not work, or does not fit on its slide, goes back once.
  onStep({ step: 'check' })
  for (const item of items) if (!item.problems.length && review.state(item) === 'open') { item.misfits = await fits(item); if (item.misfits.length) onItem(item) }
  const wrong = items.filter(item => (item.problems.length || item.misfits?.length) && !item.problems.includes('This changes nothing'))
  if (!wrong.length || result.stop === 'declined') return answer
  onStep({ step: 'repair', count: wrong.length })
  const better = []
  const again = answerReader({ onChange: change => { better.push(change) } })
  try {
    await send({ ...asked, messages: [{ role: 'user', content: [...ask, askAgain(wrong.map(item => ({ change: item.given, problem: [...item.problems, ...(item.misfits ?? [])].join('; ') })))] }] }, { onText: piece => again.add(piece), signal })
    again.end()
  } catch (error) { if (error.code === 'stopped' || signal?.aborted) throw error; return answer }
  for (const [i, item] of wrong.entries()) {
    if (!better[i] || review.state(item) === 'accepted') continue
    const next = review.add(from, better[i], { instead: item })
    if (allowed && next.change && !allowed.includes(next.kind)) next.problems.push('Another kind of change was asked for')
    if (!next.problems.length) next.misfits = await fits(next)
    // No better: the first stays, with what is wrong with it.
    if (next.problems.length && !item.problems.length) { review.drop(next, item); continue }
    items.splice(items.indexOf(item), 1, next)
    onItem(next)
  }
  return answer
}

/** Another version of one change, as the person wishes. */
export async function requestOther(send, { review, deck, manifests, connection, model, form = 'schema', item, wish, parts = {}, works = null, signal, onItem = () => {}, fits = async () => [] }) {
  const system = instructions({ deck, manifests })
  const { from } = item
  const index = item.key === null ? null : review.keys.indexOf(item.key)
  const here = index === null || index < 0 ? null : index + 1
  const got = []
  const reader = answerReader({ onChange: change => got.push(change) })
  // Slides may have moved since: the change is told with the number its slide has now.
  const proposed = here && item.given.slide ? { ...item.given, slide: here } : item.given
  const content = [talkOf(review, deck, from.notes, parts, works), question({ scope: here ? [here] : [] }), ...(item.translation ? [inOtherLanguage(item.translation)] : []), askForOther(proposed, wish)]
  const result = await send({ connection: connection.id, model, form, system, messages: [{ role: 'user', content }], schema: answerSchema(), effort: 'medium' }, { onText: piece => reader.add(piece), signal })
  const { message } = reader.end()
  const other = got.find(({ kind }) => kind === item.kind || (item.kind === 'text' && kind === 'slide'))
  if (!other) return { message: message || 'There is no other version.', item: null, stop: result.stop }
  const place = item.key === null ? { after: item.given.after, slide: 0 } : { slide: item.given.slide }
  const next = review.add(from, { ...other, ...(other.kind === item.kind ? place : {}) }, { instead: item })
  if (item.translation) next.translation = item.translation
  if (!next.problems.length) next.misfits = await fits(next)
  if (item.kind === 'interactive' && !next.problems.length) next.newKey = item.newKey ?? next.newKey
  onItem(next)
  return { message, item: next, stop: result.stop }
}
