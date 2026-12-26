// Brings the open deck up to date with another language of it, or translates
// it as a whole when it is still a copy. What there is to do comes from
// core/translations.js; the AI writes the words, and everything else (which
// slide a text belongs to, what is new, gone or moved, the settings) is
// decided here. All of it goes into the review like any other change.
import { answerReader, translationSchema } from './schema.js'
import { askAgain, instructions, slidesToTranslate, translating, wholeTalk } from './instructions.js'
import { partsOf } from './request.js'
import { hidePictures, slideTexts } from './review.js'
import { roomsIn } from '../live/roomTag.js'
import { readDiagram } from '../core/diagram.js'
import { parseSlides } from '../core/parseSlides.js'
import { openTagsIn } from '../core/tags.js'
import { detailLines, newLines } from '../core/translations.js'
import { englishName } from '../core/languages.js'

// So much at a time: a long answer breaks off with many models.
const LETTERS = 9000, SLIDES = 10

/** What does not change with the language, for pairing two decks nobody compared (translations.js). */
export function traitsOf(deck) {
  return deck.slides.map(({ authoredMeta: meta, source }) => {
    const text = deck.source.slice(source.start, source.end)
    return [meta.id && `id ${meta.id}`, meta.layout && `layout ${meta.layout}`, ...roomsIn(text).map(({ room }) => `room ${room}`), ...openTagsIn(text).map(({ name }) => `tag ${name}`),
      ...[...text.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]{1,200})/g)].map(([, ref]) => `picture ${ref}`), ...[...text.matchAll(/^```(\w+)/gm)].map(([, name]) => `code ${name}`)].filter(Boolean)
  })
}

// ─── The settings ─────────────────────────────────────────────────────────

const WORDS = { meta: ['title', 'author', 'organization', 'date'], labels: null, callouts: null }
/** The texts in a deck's settings that people read: { 'meta.title': 'The garden' }. */
export function detailTexts(config = {}) {
  const found = {}
  for (const [group, names] of Object.entries(WORDS)) for (const [name, value] of Object.entries(config[group] ?? {})) if ((!names || names.includes(name)) && typeof value === 'string' && value.trim()) found[`${group}.${name}`] = value.replace(/\s+/g, ' ').trim()
  if (Array.isArray(config.reactions)) config.reactions.forEach((word, i) => { if (typeof word === 'string' && /\p{L}/u.test(word)) found[`reactions.${i}`] = word })
  return found
}
const asLines = texts => Object.entries(texts).map(([name, text]) => `${name}: ${text}`).join('\n')
function fromLines(source, names) {
  const texts = {}
  for (const line of source.split('\n')) { const name = names.find(name => line.trim().startsWith(`${name}:`)); if (name) texts[name] = line.trim().slice(name.length + 1).trim() }
  return texts
}
// The settings `to` gets: the translated texts, and what `changed` in `from` besides.
function detailsPatch(from, to, texts, changed) {
  const next = structuredClone(to)
  const put = (path, value) => {
    const at = path.indexOf('.'), group = at < 0 ? path : path.slice(0, at), name = path.slice(at + 1)
    if (at < 0) next[group] = value
    else if (group === 'reactions') { next.reactions = Array.isArray(next.reactions) && next.reactions.length === from.reactions.length ? [...next.reactions] : [...from.reactions]; next.reactions[Number(name)] = value } else next[group] = { ...(next[group] ?? {}), [name]: value }
  }
  const words = detailTexts(from), taken = []
  const isNew = config => changed.includes(detailLines(config))
  for (const [group, value] of Object.entries(from)) {
    if (group === 'lang' || (group === 'reactions' && 'reactions.0' in words)) continue
    const nested = value && typeof value === 'object' && !Array.isArray(value)
    for (const [name, one] of nested ? Object.entries(value) : [[null, value]]) {
      const path = nested ? `${group}.${name}` : group, now = nested ? to[group]?.[name] : to[group]
      if (path in words || JSON.stringify(one) === JSON.stringify(now) || !isNew({ [group]: nested ? { [name]: one } : one })) continue
      put(path, one)
      taken.push(name ?? group)
    }
  }
  for (const [path, text] of Object.entries(texts)) if (text) put(path, text)
  const patch = Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(to[key])))
  return { patch, taken }
}

// ─── The slides ───────────────────────────────────────────────────────────

const blocksOf = text => [...text.matchAll(/^:::[ \t]*([a-z]+)(?:[ \t]+(\S+))?/gm)].map(([, name, rest]) => ['slot', 'diagram'].includes(name) ? `${name} ${rest}` : name).filter(name => name !== 'meta').join(', ')
const slideOf = text => parseSlides(`---\ntheme: neue\n---\n\n---\n${text}`).slides[0]
const FRAME = [
  ['The layout', text => slideOf(text)?.authoredMeta.layout ?? 'none'],
  ['The blocks', blocksOf],
  ['The boxes and arrows of a diagram', text => [...text.matchAll(/^:::[ \t]*diagram\b[\s\S]*?^:::[ \t]*$/gm)].map(([block]) => readDiagram(block)).filter(Boolean)
    .map(({ items, arrows }) => `${items.map(({ id, at }) => id ? `#${id}${at ? ` at=${at}` : ''}` : 'a point').join(' ')}${arrows.length ? `, ${arrows.length} arrows` : ''}`).join('; ')],
  ['The room names', text => roomsIn(text).map(({ room }) => room).join(', ')],
  ['The tags', text => openTagsIn(text).map(({ name }) => name).filter(name => !['b', 'i', 'em', 'strong', 'br', 'span', 'sup', 'sub'].includes(name)).join(', ')],
]
/** What a translation changed that has to stay; it may be as in the slide before, too. */
export const frameProblems = (original, before, after) => FRAME.flatMap(([what, of]) => {
  const now = of(after), wanted = of(original)
  return now === wanted || (before != null && now === of(before)) ? [] : [`${what} must stay as they are: "${wanted || 'none'}", not "${now || 'none'}"`]
})

/**
 * Asks for the slides of `work` (translations.js, workFor) and adds them to
 * the review. `from` is { lang, deck }, `deck` the open one, in `to`. As in
 * requestChanges, `onItem(item)` hears of each change; `item.translation`
 * says what it settles: { item, original, name, first, both }. `onSame(item)`
 * hears of what says the same already. Resolves to { message, items, stop, model, left }.
 */
export async function requestTranslation(send, { review, deck, manifests, connection, model, form = 'schema', from, to, work, wish = '', parts = {}, signal, onItem = () => {}, onSame = () => {}, onText = () => {}, onStep = () => {}, fits = async () => [] }) {
  const begun = review.begin(deck, { notes: true })
  begun.parts = partsOf(deck, parts)
  begun.beside = from.deck.source
  const names = { from: englishName(from.lang), to: englishName(to) }
  const originals = slideTexts(from.deck)
  const short = text => hidePictures(text, review.pictures)
  const items = []
  const arrived = item => { items.push(item); onItem(item) }

  // What needs no words.
  for (const item of work.items.filter(({ kind }) => kind === 'remove')) arrived(Object.assign(review.add(begun, { kind: 'remove', slide: item.to + 1, why: `It is no longer in the ${names.from} version.` }), { translation: { item } }))
  for (const { to: at, after } of work.moves) arrived(Object.assign(review.add(begun, { kind: 'move', slide: at + 1, after, why: `It stands there in the ${names.from} version.` }), { translation: { move: true } }))

  const put = (item, { source, why = '' }, instead = null) => {
    const original = originals[item.from]
    const change = item.kind === 'new' ? { kind: 'new', after: item.after, source, why } : { kind: 'slide', slide: item.to + 1, source, why }
    const next = review.add(begun, change, { instead })
    next.translation = { item, original, name: names.from, first: item.first || item.kind === 'new', both: item.both }
    if (next.change && typeof source === 'string' && !next.problems.length) next.problems.push(...frameProblems(original, next.was, next.change.source))
    // An alternative wording of nothing: it says the same already.
    if (next.problems.includes('This changes nothing')) {
      if (instead) review.drop(next, instead); else { review.forget(next); onSame(item) }
      return null
    }
    return next
  }

  const texts = detailTexts(from.deck.deckConfig), here = detailTexts(deck.deckConfig)
  const changed = work.details?.kind === 'update' ? newLines(detailLines(from.deck.deckConfig), work.details.print) : []
  const putDetails = answered => {
    const { patch, taken } = detailsPatch(from.deck.deckConfig, deck.deckConfig, answered, changed)
    if (!Object.keys(patch).length) { onSame('details'); return }
    const words = Object.entries(answered).filter(([name, text]) => text && text !== here[name]).map(([name, after]) => ({ before: here[name] ?? '', after }))
    arrived(Object.assign(review.addDetails(begun, { patch, words, why: taken.length ? `As in the ${names.from} version now: ${taken.join(', ')}.` : '' }), { translation: { details: true } }))
  }

  // Each request gets the slides it is for, and what was translated before.
  const wanted = []
  for (const item of work.items) {
    if (item.kind === 'remove') continue
    // It stands for another file, which has its own languages.
    if (from.deck.slides[item.from].include) { const next = put(item, { source: originals[item.from] }); if (next) arrived(next) } else wanted.push({ slide: item.from + 1, item })
  }
  // Last, so that the first thing to look at is a slide.
  if (work.details) { if (Object.keys(texts).length) wanted.push({ slide: 0 }); else putDetails({}) }
  const batches = []
  let letters = 0
  for (const entry of wanted) {
    const size = entry.item ? short(originals[entry.item.from]).length : 300
    if (!batches.length || batches.at(-1).length >= SLIDES || letters + size > LETTERS) { batches.push([]); letters = 0 }
    batches.at(-1).push(entry)
    letters += size
  }

  const asked = { connection: connection.id, model, form, system: instructions({ deck: from.deck, manifests }), schema: translationSchema(), effort: 'medium' }
  const talk = `The talk in ${names.from}:\n\n${wholeTalk({ slides: originals.map(short) })}`
  const waiting = new Set(work.items.map(item => item.from))
  const done = new Map(work.pairs.flatMap((j, i) => j >= 0 && !waiting.has(i) ? [[i + 1, short(begun.texts[j])]] : []))
  const messages = []
  let stop = 'done', served = model.id, left = 0
  for (const [n, batch] of batches.entries()) {
    const said = `Slides that are in ${names.to} already:\n\n${[...done].sort(([a], [b]) => a - b).map(([slide, text]) => `<slide number="${slide}">\n${text.trimEnd()}\n</slide>`).join('\n') || 'None yet.'}`
    const listed = entries => slidesToTranslate(entries.map(({ slide, item }) => !item ? { slide, details: asLines(texts), now: work.details.first ? null : asLines(here) }
      : { slide, now: item.to >= 0 && !item.first ? short(begun.texts[item.to]) : null, lines: item.kind === 'update' && item.print ? newLines(originals[item.from], item.print).map(short) : [] }), names)
    const ask = [talk, said, translating({ ...names, wish }), `The slides to give in ${names.to}:\n\n${listed(batch)}`]
    const missing = new Map(batch.map(entry => [entry.slide, entry]))
    const mine = []
    const take = change => {
      const entry = missing.get(Number(change?.slide))
      if (!entry || (change.same !== true && typeof change.source !== 'string')) return
      const { slide, item } = entry
      if (!item) { missing.delete(slide); putDetails(change.same === true ? {} : fromLines(change.source, Object.keys(texts))); return }
      if (change.same === true) { if (item.to >= 0 && !item.first) { missing.delete(slide); onSame(item) } return }
      missing.delete(slide)
      const next = put(item, change)
      if (next) { mine.push({ next, entry, change }); arrived(next) }
    }
    const run = async (content, onChange) => {
      const reader = answerReader({ onChange })
      const result = await send({ ...asked, messages: [{ role: 'user', content }] }, { onText: piece => { reader.add(piece); onText(piece) }, signal })
      const end = reader.end()
      served = result.model ?? served
      return { ...end, stop: result.stop === 'done' && !end.whole ? 'broken' : result.stop }
    }
    onStep({ step: 'translate', part: n + 1, parts: batches.length, language: names.to })
    const answer = await run(ask, take)
    if (answer.message) messages.push(answer.message)
    stop = answer.stop
    if (stop === 'declined') { left += missing.size; break }

    // What does not work or fit goes back once, with what was left out.
    onStep({ step: 'check' })
    for (const { next } of mine) if (!next.problems.length && review.state(next) === 'open') { next.misfits = await fits(next); if (next.misfits.length) onItem(next) }
    const wrong = mine.filter(({ next }) => review.state(next) !== 'accepted' && (next.problems.length || next.misfits?.length))
    if (wrong.length || missing.size) {
      onStep({ step: 'repair', count: wrong.length + missing.size })
      const again = [
        wrong.length ? askAgain(wrong.map(({ next, change }) => ({ change, problem: [...next.problems, ...(next.misfits ?? [])].join('; ') }))) : '',
        missing.size ? `Your answer had nothing for these slides. Give them now:\n\n${listed([...missing.values()])}` : '',
      ].filter(Boolean).join('\n\n')
      const before = new Map(wrong.map(one => [one.entry.slide, one]))
      try {
        await run([...ask, again], change => {
          const one = before.get(Number(change?.slide))
          if (!one) return take(change)
          before.delete(one.entry.slide)
          if (change.same === true || typeof change.source !== 'string' || review.state(one.next) === 'accepted') return
          const next = put(one.entry.item, change, one.next)
          if (!next) return
          // No better: the first stays, with what is wrong with it.
          if (next.problems.length && !one.next.problems.length) { review.drop(next, one.next); return }
          items.splice(items.indexOf(one.next), 1, next)
          mine.splice(mine.indexOf(one), 1, { ...one, next, change })
          onItem(next)
        })
      } catch (error) { if (error.code === 'stopped' || signal?.aborted) throw error }
      for (const { next } of mine) if (!next.misfits && !next.problems.length && review.state(next) === 'open') { next.misfits = await fits(next); onItem(next) }
    }
    left += missing.size
    for (const { next, entry } of mine) if (next.change && !next.problems.length) done.set(entry.slide, short(next.change.source))
  }
  return { message: messages.join(' '), items, stop: left && stop === 'done' ? 'broken' : stop, model: served, left }
}
