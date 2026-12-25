// One request to the AI, from the question to checked changes in the review.
// `send(request, { onText, signal })` reaches the service: through the server
// of `mdeck edit`, or from the page itself (browser/ai.js).
import { answerReader, answerSchema } from './schema.js'
import { askAgain, askForOther, instructions, kindsFor, question, titlesOf } from './instructions.js'
import { FORMS } from './connections.js'

// About how many tokens a text is.
const tokens = text => Math.ceil(text.length / 3.2)

/**
 * Slides in portions a model can take: all at once where it can, one by one
 * for a small model on the person's computer, which loses its way in more.
 */
export function portions(slides, { room = null, small = false, instructionsLength = 0 } = {}) {
  if (small) return slides.map(slide => [slide])
  // Half the room for the slides, the rest for the instructions and the answer.
  const most = Math.max(2000, Math.min(60000, (room ?? 32000) - tokens(' '.repeat(instructionsLength))) / 2)
  const parts = [[]]
  let size = 0
  for (const slide of slides) {
    const own = tokens(slide.source)
    if (size + own > most && parts.at(-1).length) { parts.push([]); size = 0 }
    parts.at(-1).push(slide); size += own
  }
  return parts
}

export const forms = model => model.schema === false ? FORMS.slice(1) : FORMS
// A service that does not know the form says so; any other mistake is one.
const formRefused = error => ['refused', 'missing'].includes(error.code) && [400, 404, 422].includes(error.status) && /response_format|json_schema|schema|format|structured|strict/i.test(error.detail ?? '')

/** Whether and how a model gives back changes, tried on one short slide: a form, or null. */
export async function tryModel(send, { connection, model, signal }) {
  const system = instructions({ deck: { deckConfig: {}, slides: [] }, manifests: {} })
  const ask = question({ task: 'spelling', slides: [{ number: 1, source: '# Our gardn\n\nTomatoes need sun.\n' }], titles: ['Our gardn'] })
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

const partsOf = (deck, indexes, parts) => {
  const text = indexes.map(i => deck.source.slice(deck.slides[i].source.start, deck.slides[i].source.end)).join('\n').toLowerCase()
  return Object.keys(parts).filter(name => new RegExp(`<${name.toLowerCase()}[\\s/>]`).test(text))
}

/**
 * Asks for changes. `scope` lists slides by index; `parts` holds the code of
 * the deck's components by name; `fits(item)` resolves to what does not fit
 * when the change is drawn. `onItem(item)` hears of each change as it comes
 * and again when it was replaced. Resolves to { message, items, stop, model }.
 */
export async function requestChanges(send, { review, deck, manifests, connection, model, form = 'schema', task = 'free', text = '', scope, at = null, selected = '', notes = false, parts = {}, signal, onItem = () => {}, onText = () => {}, onStep = () => {}, fits = async () => [] }) {
  const from = review.begin(deck, { notes })
  from.parts = partsOf(deck, scope, parts)
  const system = instructions({ deck, manifests, parts: Object.keys(parts) })
  const titles = titlesOf(deck)
  const slides = scope.map(index => ({ number: index + 1, source: review.textFor(deck, index, { notes }) }))
  const small = !!model.size && model.size < 15
  const portioned = ['free', 'spelling'].includes(task) ? portions(slides, { room: model.context, small, instructionsLength: system.length }) : [slides]
  const given = Object.fromEntries(from.parts.map(name => [name, parts[name]]))
  const schema = answerSchema(kindsFor(task))
  const effort = task === 'spelling' ? 'low' : task === 'interactive' ? 'high' : 'medium'
  const items = [], messages = []
  let stop = 'done', served = model.id

  for (const [n, portion] of (portioned.length ? portioned : [[]]).entries()) {
    signal?.throwIfAborted()
    onStep({ step: 'ask', part: n + 1, parts: portioned.length })
    const ask = { role: 'user', content: question({ task, text, slides: portion, titles, at: at === null ? null : at + 1, selected: selected && portion.some(slide => slide.number === at + 1) ? selected : '', parts: given }) }
    const fresh = []
    const allowed = kindsFor(task)
    const reader = answerReader({ onChange: change => {
      const item = review.add(from, change)
      if (allowed && item.change && !allowed.includes(item.kind)) item.problems.push(`Only these kinds of change were asked for: ${allowed.join(', ')}`)
      fresh.push(item)
      onItem(item)
    } })
    const result = await send({ connection: connection.id, model, form, system, messages: [ask], schema, effort }, { onText: piece => { reader.add(piece); onText(piece) }, signal })
    const said = reader.end()
    served = result.model ?? served
    if (said.message) messages.push(said.message)
    if (result.stop !== 'done') stop = result.stop
    else if (!said.whole) stop = 'broken'
    items.push(...fresh)

    // What does not work, or does not fit on its slide, goes back once.
    onStep({ step: 'check', part: n + 1, parts: portioned.length })
    for (const item of fresh) if (!item.problems.length && review.state(item) === 'open') { item.misfits = await fits(item); if (item.misfits.length) onItem(item) }
    const wrong = fresh.filter(item => (item.problems.length || item.misfits?.length) && !item.problems.includes('This changes nothing'))
    if (!wrong.length || result.stop === 'declined') continue
    onStep({ step: 'repair', count: wrong.length })
    const better = []
    const again = answerReader({ onChange: change => { better.push(change) } })
    try {
      await send({ connection: connection.id, model, form, system, schema, effort, messages: [{ role: 'user', content: `${ask.content}\n\n${askAgain(wrong.map(item => ({ change: item.given, problem: [...item.problems, ...(item.misfits ?? [])].join('; ') })))}` }] }, { onText: piece => again.add(piece), signal })
      again.end()
    } catch (error) { if (error.code === 'stopped' || signal?.aborted) throw error; continue }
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
  }
  return { message: [...new Set(messages)].join(' '), items, stop, model: served }
}

/** Another version of one change, as the person wishes. */
export async function requestOther(send, { review, deck, manifests, connection, model, form = 'schema', item, wish, parts = {}, signal, onItem = () => {}, fits = async () => [] }) {
  const system = instructions({ deck, manifests, parts: Object.keys(parts) })
  const { from } = item
  const index = item.key === null ? null : review.keys.indexOf(item.key)
  const slides = index === null || index < 0 ? [] : [{ number: item.change.slide, source: item.was }]
  const got = []
  const reader = answerReader({ onChange: change => got.push(change) })
  const content = `${question({ slides, titles: titlesOf(deck) })}\n\n${askForOther(item.given, wish)}`
  const result = await send({ connection: connection.id, model, form, system, messages: [{ role: 'user', content }], schema: answerSchema(item.kind === 'text' ? ['text', 'slide'] : [item.kind]), effort: 'medium' }, { onText: piece => reader.add(piece), signal })
  const { message } = reader.end()
  if (!got.length) return { message: message || 'There is no other version.', item: null, stop: result.stop }
  const place = item.key === null ? { after: item.given.after, slide: 0 } : { slide: item.given.slide }
  const next = review.add(from, { ...got[0], ...(got[0].kind === item.kind ? place : {}) }, { instead: item })
  if (!next.problems.length) next.misfits = await fits(next)
  if (item.kind === 'interactive' && !next.problems.length) next.newKey = item.newKey ?? next.newKey
  onItem(next)
  return { message, item: next, stop: result.stop }
}
