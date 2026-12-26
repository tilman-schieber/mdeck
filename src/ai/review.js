// The changes an AI proposed for the open deck, until the person has decided
// on them. Slides have no lasting names (ids move when slides do), so a
// review keeps a key for each slide, in the deck's order, and follows the
// deck through every edit: a change finds its slide whatever was accepted,
// typed or undone in between, or is outdated because its slide changed.
import { citedKeys, scanCitations } from '../core/citations.js'
import { parseSlides } from '../core/parseSlides.js'
import { validateDeck } from '../core/validateDeck.js'
import { insertSlide, moveSlide, removeSlide, replaceSlideSource, setDeckConfig, setSlideMeta, setSlideNotes } from '../core/editDeck.js'
import { openTagsIn } from '../core/tags.js'
import { validateAreas } from '../layouts/areas.js'
import { draftManifest, freeId, layoutToml } from '../editor/layouts.js'
import { placeDrawing } from './placeDrawing.js'
import { changeProblem, filledChange } from './schema.js'
import { cleanDrawing, drawingUrl } from './svg.js'
import { readDiagram } from '../core/diagram.js'

export const slideTexts = deck => deck.slides.map(({ source }) => deck.source.slice(source.start, source.end))
// The deck's settings, as they are written before the first slide.
const headOf = source => source.slice(0, parseSlides(source).configSource?.end ?? 0)
const plainEnd = text => text.replace(/\s+$/, '')
const sameText = (a, b) => plainEnd(a) === plainEnd(b)

// ─── Following the slides ─────────────────────────────────────────────────

/**
 * The keys of the slides after one edit, from their texts before and after:
 * what is unchanged at both ends keeps its key; in between, a slide with the
 * same text is the same slide moved, and what is left is the same slide
 * edited, in order, as far as slides went and came. `fresh()` gives a new key.
 */
export function followSlides(keys, before, after, fresh) {
  const next = new Array(after.length).fill(null)
  let head = 0, tail = 0
  while (head < before.length && head < after.length && sameText(before[head], after[head])) next[head] = keys[head++]
  while (tail < before.length - head && tail < after.length - head && sameText(before.at(-1 - tail), after.at(-1 - tail))) { next[after.length - 1 - tail] = keys[before.length - 1 - tail]; tail++ }
  const left = []
  for (let i = head; i < before.length - tail; i++) {
    const at = after.findIndex((text, j) => j >= head && j < after.length - tail && next[j] === null && sameText(text, before[i]))
    if (at >= 0) next[at] = keys[i]; else left.push(keys[i])
  }
  const open = next.flatMap((key, j) => key === null ? [j] : [])
  // One slide in, one out: edited. With different numbers, slides came or
  // went, and only one that is alone on its side can be told.
  if (left.length === open.length) open.forEach((j, n) => { next[j] = left[n] })
  return next.map(key => key ?? fresh())
}

// ─── Pictures in the text ─────────────────────────────────────────────────

// A picture written into the slide itself is long and says nothing to an AI
// that reads text: a short name stands for it.
const DATA = /data:(?!mdeck-)[a-z]+\/[a-z0-9.+-]+[;,][^\s"')<>]{200,}/gi
export function hidePictures(text, pictures) {
  return text.replace(DATA, url => {
    let at = pictures.indexOf(url)
    if (at < 0) at = pictures.push(url) - 1
    return `data:mdeck-picture-${at + 1}`
  })
}
export const showPictures = (text, pictures) => text.replace(/data:mdeck-picture-(\d+)/g, (name, n) => pictures[n - 1] ?? name)

// ─── What a change does to a deck ─────────────────────────────────────────

const slideOf = text => { const deck = parseSlides(`---\ntheme: neue\n---\n\n---\n${plainEnd(text)}\n`); return deck.slides.length === 1 ? { deck, slide: deck.slides[0] } : null }
const NAME = /^[A-Z][A-Za-z0-9]{1,39}$/
const IMPORTS = /\bimport\s*(?:[\w*{}\s,$]+?\bfrom\s*)?(["'])([^"']+)\1|\bimport\s*\(|\brequire\s*\(/g
const ALLOWED = new Set(['preact', 'preact/hooks', 'mdeck/component'])
const TAGS = new Set('a abbr address area article aside audio b base blockquote body br button canvas caption cite code col data del details dialog div dl dt dd em embed fieldset figure figcaption footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img input ins label legend li link main map mark menu meta meter nav object ol option output p picture poll pre progress q s script section select slot small source span strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track u ul var video codeblock qrcode videoplayer question wordcloud scale numeric pinpoint bibliography'.split(' '))

function codeProblem(code) {
  for (const [, , name] of code.matchAll(IMPORTS)) if (!ALLOWED.has(name)) return name ? `The code imports "${name}"; only preact, preact/hooks and mdeck/component are there` : 'The code loads something while it runs; only imports at the top are there'
  return /\bexport\s+default\b/.test(code) ? null : 'The code has no default export'
}
const pictureRefs = text => {
  const found = slideOf(text)
  const refs = [...text.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/g)].map(([, ref]) => ref)
  const image = found?.slide.meta.props?.image ?? found?.slide.meta.image
  if (typeof image === 'string') refs.push(image)
  for (const tag of openTagsIn(text)) if (['img', 'video', 'audio', 'source', 'pinpoint'].includes(tag.name) && tag.attrs.src) refs.push(tag.attrs.src)
  return refs
}

// A slide's text for its notes: without its heading, blocks, pictures and components.
const plainWords = slide => Object.values(slide.regions).map(({ content }) => content).join('\n\n').replace(/^\s*# .*\n?/, '')
  .split('\n').filter(line => !/^\s*(?::::|\+\+\+|<|!\[)/.test(line)).join('\n').replace(/\n{3,}/g, '\n\n').trim()

export class Review {
  // `items` are the changes in the order they came: { id, change, key, was,
  // group, problems, message … }, `state(item)` says where each stands.
  constructor(deck, { manifests, parts = [], newKey } = {}) {
    let n = 0
    this.newKey = newKey ?? (() => `s${++n}`)
    this.manifests = manifests
    // The names of the deck's own components.
    this.parts = parts
    this.items = []
    this.rejected = new Set()
    this.replaced = new Map()
    this.pictures = []
    this.keys = deck.slides.map(() => this.newKey())
    this.texts = slideTexts(deck)
    this.source = deck.source
    this.accepted = new Set()
    // How it stood at each text of the deck, so that undo brings a change back.
    this.seen = new Map()
    this.remember()
    this.count = 0
  }

  remember() { this.seen.set(this.source, { keys: this.keys, accepted: this.accepted }) }

  /** Follows the deck to its present text. */
  follow(deck) {
    if (deck.source === this.source) return
    const texts = slideTexts(deck)
    const before = this.seen.get(deck.source)
    if (before && before.keys.length === texts.length) { this.keys = before.keys; this.accepted = before.accepted } else this.keys = followSlides(this.keys, this.texts, texts, this.newKey)
    this.texts = texts
    this.source = deck.source
    this.remember()
  }

  /** The slides as one request sees them; its changes name them by number. */
  begin(deck, { notes = true } = {}) {
    this.follow(deck)
    return { keys: this.keys, texts: this.texts, notes }
  }
  /** The text of a slide as the AI gets it. */
  textFor(deck, index, { notes = true } = {}) {
    let text = this.texts[index]
    const found = !notes && slideOf(text)
    if (found && found.slide.blocks.some(block => block.type === 'notes')) text = slideTexts(parseSlides(setSlideNotes(found.deck, found.slide.id, '')))[0]
    return hidePictures(text, this.pictures)
  }

  /**
   * Takes in a change that came from the AI. `instead` is the item it is a
   * new version of, `spot` where a drawing goes (placeDrawing.js). Returns the item; its `problems` say what does not work.
   */
  add(from, given, { instead = null, spot = null } = {}) {
    const raw = filledChange(given)
    const item = { id: `c${++this.count}`, given: raw, change: null, kind: raw?.kind, key: null, was: null, problems: [], from, ...(spot ? { spot } : {}) }
    const problem = changeProblem(raw)
    if (problem) item.problems.push(problem)
    else {
      item.change = Object.fromEntries(Object.entries(raw).map(([name, value]) => [name, typeof value === 'string' && name !== 'code' ? showPictures(value, this.pictures) : value]))
      this.place(item)
      if (!item.problems.length) this.prepare(item)
      if (!item.problems.length) this.check(item)
    }
    if (instead) { this.replaced.set(instead.id, item.id); this.items.splice(this.items.indexOf(instead) + 1, 0, item) } else this.items.push(item)
    return item
  }

  /**
   * A change to the deck's settings, which only a translation makes
   * (translate.js): `patch` is for setDeckConfig, `words` are the texts that
   * change, [{ before, after }]. It shows on the first slide.
   */
  addDetails(from, { patch, words, why }) {
    const change = { kind: 'details', patch, words, why }
    const item = { id: `c${++this.count}`, given: change, change, kind: 'details', key: from.keys[0] ?? null, was: headOf(this.source), problems: [], from }
    this.items.push(item)
    return item
  }
  /** Takes out a change that turned out to be none. */
  forget(item) { this.items.splice(this.items.indexOf(item), 1) }

  // Which slide it is about, by key.
  place(item) {
    const { change, from } = item
    if (change.kind === 'drawing') { item.key = from.keys[item.spot.slide]; item.was = from.texts[item.spot.slide]; return }
    const count = from.keys.length
    const isNew = change.kind === 'new' || (change.kind === 'interactive' && !change.slide)
    if (!isNew) {
      if (change.slide < 1 || change.slide > count) { item.problems.push(`There is no slide ${change.slide}; the talk has ${count}`); return }
      item.key = from.keys[change.slide - 1]
      item.was = from.texts[change.slide - 1]
    }
    if (isNew || change.kind === 'move') {
      if (change.after < 0 || change.after > count) { item.problems.push(`There is no slide ${change.after} to follow; the talk has ${count}`); return }
      // The slides before its place, nearest first: it stands after the first of them that is there.
      item.after = from.keys.slice(0, change.after).filter(key => key !== item.key).reverse()
      if (isNew) item.newKey = this.newKey()
    }
    if (change.kind === 'layout') item.group = `${item.key}:layout`
  }

  // Makes the slide's text whole: what the AI does not get or may forget
  // stays as it was, and a new layout gets its name.
  prepare(item) {
    const { change, from } = item
    if (change.kind === 'drawing') { this.prepareDrawing(item); return }
    if (typeof change.source !== 'string') return
    // A model may write the lines between slides all the same.
    change.source = `${change.source.replace(/\r\n/g, '\n').replace(/^\s*---[ \t]*\n/, '').replace(/\n---[ \t]*\s*$/, '\n').trim()}\n`
    if (!change.source.trim()) { item.problems.push('The slide is empty'); return }
    let found = slideOf(change.source)
    if (!found) { item.problems.push('"source" is not one slide: a line of --- starts another one'); return }
    const edit = work => { change.source = slideTexts(parseSlides(work(found)))[0]; found = slideOf(change.source) }
    if (change.kind === 'layout' && change.areas.length) {
      const areas = change.areas.map(({ name, background, text, size, ...area }) => ({
        ...Object.fromEntries(Object.entries(area).filter(([key]) => !['align', 'valign'].includes(key) || ['title', 'text', 'slot', 'words'].includes(area.kind))),
        ...(['slot', 'picture'].includes(area.kind) ? { name } : {}), ...(area.kind === 'words' ? { text } : {}),
        ...(size && size !== 100 && ['title', 'text', 'slot', 'words'].includes(area.kind) ? { size } : {}), ...(background && background !== 'none' ? { background } : {}),
      }))
      try { validateAreas(areas, (message, path) => { throw new Error(`${path}: ${message}`) }) } catch (error) { item.problems.push(error.message); return }
      const taken = new Set([...Object.keys(this.manifests.layouts ?? {}), ...this.items.flatMap(other => other.layout?.id ?? [])])
      const title = change.title.trim() || 'New layout'
      item.layout = draftManifest({ id: freeId(title, taken), title, description: '', frame: 'standard', areas })
      edit(({ deck, slide }) => setSlideMeta(deck, slide.id, { layout: item.layout.id }))
    }
    if (item.was != null) {
      const old = slideOf(item.was)?.slide
      if (old?.authoredMeta.id != null && found.slide.authoredMeta.id !== old.authoredMeta.id) edit(({ deck, slide }) => setSlideMeta(deck, slide.id, { id: old.authoredMeta.id }))
      const notes = old?.blocks.some(block => block.type === 'notes') && old.meta.notes
      // Notes the AI did not see, or left out, are kept.
      if (notes && !found.slide.blocks.some(block => block.type === 'notes')) edit(({ deck, slide }) => setSlideNotes(deck, slide.id, notes))
      // A shortened slide has room for text of the normal size, and its words as they were go into the notes.
      if (from.keepWords && old && change.kind === 'slide') {
        edit(({ deck, slide }) => setSlideMeta(deck, slide.id, { compact: undefined }))
        edit(({ deck, slide }) => setSlideNotes(deck, slide.id, [old.meta.notes, plainWords(old)].filter(Boolean).join('\n\n')))
      }
    } else if (found.slide.authoredMeta.id != null && this.texts.some(text => slideOf(text)?.slide.authoredMeta.id === found.slide.authoredMeta.id)) edit(({ deck, slide }) => setSlideMeta(deck, slide.id, { id: undefined }))
    if (change.kind === 'interactive') {
      if (!NAME.test(change.name)) { item.problems.push(`"${change.name}" cannot be the name of a component: letters and digits, starting with a capital`); return }
      const tag = change.name.toLowerCase()
      item.updates = this.parts.find(name => name.toLowerCase() === tag) ?? null
      if (!item.updates && TAGS.has(tag)) { item.problems.push(`<${tag}> is taken; use another name`); return }
      // Only a part that was given with the request is changed under its name.
      if (item.updates && !from.parts?.includes(item.updates)) { item.problems.push(`The talk already has a part named ${item.updates}; use another name`); return }
      const wrong = codeProblem(change.code)
      if (wrong) { item.problems.push(wrong); return }
      if (!openTagsIn(change.source).some(({ name }) => name === tag)) item.problems.push(`The slide does not use <${tag} />`)
    }
    if (item.was != null && change.kind !== 'interactive' && sameText(change.source, item.was)) item.problems.push('This changes nothing')
  }

  // A drawing is cleaned before anything shows it; a diagram has to be one.
  prepareDrawing(item) {
    const { change, spot } = item
    if (change.form === 'diagram') {
      const text = change.source.replace(/\r\n/g, '\n').replace(/^\s*```\w*\n([\s\S]*)\n```\s*$/, '$1').trim()
      const diagram = readDiagram(text)
      if (!spot.diagram) item.problems.push('A diagram cannot stand in this place: draw an SVG')
      else if (!diagram?.items.length || diagram.rest.length || /<[a-z/!]/i.test(text)) item.problems.push('"source" is not a diagram: a line :::diagram <kind>, a list, for boxes the arrows, and a line :::')
      else item.drawing = { diagram: text, words: [] }
      return
    }
    const { svg, words, problems, remarks } = cleanDrawing(change.source)
    item.problems.push(...problems)
    if (svg) item.drawing = { svg, words, remarks }
  }

  // Tries it on the deck as it was asked about.
  check(item) {
    const deck = parseSlides(this.source)
    const { change } = item
    if (change.kind === 'text') {
      if (!change.find) { item.problems.push('"find" is empty'); return }
      if (change.find === change.replace) { item.problems.push('This changes nothing'); return }
      const times = item.was.split(change.find).length - 1
      if (times !== 1) { item.problems.push(times ? `"${change.find}" occurs ${times} times on slide ${change.slide}: take more of the words around it` : `"${change.find}" is not on slide ${change.slide}`); return }
    }
    if (this.state(item) !== 'open') return
    let after
    try { after = parseSlides(this.apply(deck, item).source) } catch (error) { item.problems.push(error.message); return }
    const expected = deck.slides.length + ({ new: 1, remove: -1 }[change.kind] ?? (item.newKey ? 1 : 0))
    if (after.slides.length !== expected) { item.problems.push('It would split the slide or join two: a line of --- is only for the start of a slide'); return }
    const manifests = item.layout ? { ...this.manifests, layouts: { ...this.manifests.layouts, [item.layout.id]: item.layout } } : this.manifests
    const found = value => validateDeck(value, manifests).map(({ message, severity }) => ({ message, severity }))
    const known = new Map()
    for (const { message } of found(deck)) known.set(message, (known.get(message) ?? 0) + 1)
    for (const { message } of found(after)) if (known.get(message)) known.set(message, known.get(message) - 1); else item.problems.push(message)
    const text = change.kind === 'drawing' ? '' : change.source ?? (change.kind === 'text' ? change.replace : '')
    for (const ref of pictureRefs(text)) if (!this.source.includes(ref) && !item.from.beside?.includes(ref)) item.problems.push(`"${ref}" is not a picture of this talk`)
    // What is cited has to be among the talk's works, or in the talk already.
    // In a sentence, @name can be a handle; with a year it is meant as a key.
    const { works } = item.from
    const cited = source => citedKeys(scanCitations(source).filter(({ narrative, items: [{ id }] }) => !narrative || /[a-z]\d{4}/i.test(id)))
    if (works) { const known = new Set([...works.map(({ id }) => id), ...cited(this.source)]); for (const id of cited(text)) if (!known.has(id)) item.problems.push(`"@${id}" is not one of the talk's sources`) }
  }

  /**
   * open, accepted, rejected, outdated (its slide changed since), replaced
   * (by a new version, or by another alternative that was accepted) or
   * broken (it has problems).
   */
  state(item) {
    if (this.accepted.has(item.id)) return 'accepted'
    if (this.replaced.has(item.id)) return 'replaced'
    if (item.group && this.items.some(other => other.group === item.group && this.accepted.has(other.id))) return 'replaced'
    if (this.rejected.has(item.id)) return 'rejected'
    if (item.problems.length) return 'broken'
    if (item.kind === 'details') return headOf(this.source) === item.was ? 'open' : 'outdated'
    if (item.key === null) return 'open'
    const at = this.keys.indexOf(item.key)
    if (at < 0) return 'outdated'
    if (item.kind === 'text') return this.texts[at].split(item.change.find).length === 2 ? 'open' : 'outdated'
    return item.kind === 'move' || sameText(this.texts[at], item.was) ? 'open' : 'outdated'
  }
  /** The number of the slide it is about now (from 0), or where a new one would stand. */
  slideOf(item) {
    if (item.key !== null) return this.keys.indexOf(item.key)
    const at = this.keys.indexOf(item.newKey)
    return at >= 0 ? at : item.after ? this.positionOf(item) : -1
  }
  /** The number of the slide that a moved one would follow now, 0 for the start. */
  afterOf(item) { return item.after ? this.keys.indexOf(item.after.find(key => this.keys.includes(key))) + 1 : 0 }
  positionOf(item) {
    const anchor = item.after.find(key => this.keys.includes(key))
    let at = anchor === undefined ? 0 : this.keys.indexOf(anchor) + 1
    // After the slides of the same place that were proposed before it.
    const earlier = new Set(this.items.slice(0, this.items.includes(item) ? this.items.indexOf(item) : undefined).filter(other => other.newKey && other.after[0] === item.after[0]).map(other => other.newKey))
    while (earlier.has(this.keys[at])) at++
    return at
  }

  /** The deck with this change: { source, index, keys }. Nothing is kept of it yet. */
  apply(deck, item) {
    const { change } = item
    const keys = [...this.keys]
    if (change.kind === 'details') return { source: setDeckConfig(deck, change.patch), index: Math.max(0, keys.indexOf(item.key)), keys }
    if (item.newKey) {
      const at = this.positionOf(item)
      keys.splice(at, 0, item.newKey)
      return { ...insertSlide(deck, at, change.source), keys }
    }
    const index = keys.indexOf(item.key)
    const slide = deck.slides[index]
    if (!slide) throw new Error('The slide is no longer there')
    // Every edit names its slide by id, and two slides may share one.
    if (deck.slides.find(other => other.id === slide.id) !== slide) throw new Error(`Two slides have the id "${slide.id}". Give one of them another.`)
    if (change.kind === 'remove') { keys.splice(index, 1); return { ...removeSlide(deck, slide.id), keys } }
    if (change.kind === 'move') {
      keys.splice(index, 1)
      const anchor = item.after.find(key => keys.includes(key))
      const at = anchor === undefined ? 0 : keys.indexOf(anchor) + 1
      keys.splice(at, 0, item.key)
      return { ...moveSlide(deck, slide.id, at), keys }
    }
    // Until its file is saved, the drawing stands in the slide itself.
    if (change.kind === 'drawing') return { source: placeDrawing(deck, index, item, item.path ?? (item.drawing.svg && drawingUrl(item.drawing.svg)), this.manifests), index, keys }
    // The function: a "$" in the text is only that.
    const text = change.kind === 'text' ? this.texts[index].replace(change.find, () => change.replace) : change.source
    return { source: replaceSlideSource(deck, slide.id, text), index, keys }
  }

  /** The files that come with a change: a component, a layout, a picture, whose `path` the item needs before it is accepted. */
  filesOf(item) {
    if (item.drawing?.svg) return [{ picture: `${item.change.name.replace(/\.svg$/i, '').trim() || 'drawing'}.svg`, text: item.drawing.svg }]
    if (item.kind === 'interactive') return [{ component: item.updates ?? item.change.name, text: item.change.code }]
    if (item.layout) return [{ layout: item.layout.id, text: layoutToml(item.layout) }]
    return []
  }

  /**
   * Accepts changes one after the other. Returns the new { source, index } and
   * the items that went in; of alternatives, only the first is taken.
   */
  accept(deck, items) {
    this.follow(deck)
    let now = deck, index = null
    const done = []
    for (const item of items) {
      if (this.state(item) !== 'open') continue
      const result = this.apply(now, item)
      now = parseSlides(result.source)
      index = result.index
      this.keys = result.keys
      this.texts = slideTexts(now)
      this.source = now.source
      this.accepted = new Set([...this.accepted, item.id])
      this.remember()
      done.push(item)
    }
    return { source: now.source, index, done }
  }
  reject(items) { for (const item of items) if (['open', 'outdated', 'broken'].includes(this.state(item))) this.rejected.add(item.id) }
  /** Takes a new version back out: the one before it stands again. */
  drop(item, before) { this.replaced.delete(before.id); this.items.splice(this.items.indexOf(item), 1) }
  reopen(item) { this.rejected.delete(item.id) }
  open() { return this.items.filter(item => this.state(item) === 'open') }

  /** The deck as it would be with one change, or with every open one, for its picture. */
  preview(deck, items) {
    const trial = Object.assign(Object.create(Review.prototype), this, { accepted: this.accepted, seen: new Map() })
    const { source, done } = trial.accept(deck, items)
    const last = done.at(-1)
    return { source, index: last ? Math.max(0, trial.slideOf(last)) : 0, keys: trial.keys }
  }
}

// ─── What differs ─────────────────────────────────────────────────────────

const wordsOf = text => text.match(/\s+|[\p{L}\p{N}_'’-]+|[^\s\p{L}\p{N}]/gu) ?? []
/** Two texts as runs of words: [{ text, side: 'both' | 'old' | 'new' }]. */
export function wordChanges(before, after) {
  const a = wordsOf(before), b = wordsOf(after)
  let head = 0, tail = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  while (tail < a.length - head && tail < b.length - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++
  const runs = []
  const put = (text, side) => { if (!text) return; if (runs.at(-1)?.side === side) runs.at(-1).text += text; else runs.push({ text, side }) }
  put(a.slice(0, head).join(''), 'both')
  const x = a.slice(head, a.length - tail), y = b.slice(head, b.length - tail)
  if (x.length * y.length > 4e6) { put(x.join(''), 'old'); put(y.join(''), 'new') } else {
    // The longest common run of words, from the end.
    const width = y.length + 1, best = new Uint16Array((x.length + 1) * width)
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) best[i * width + j] = x[i] === y[j] ? best[(i + 1) * width + j + 1] + 1 : Math.max(best[(i + 1) * width + j], best[i * width + j + 1])
    for (let i = 0, j = 0; i < x.length || j < y.length;) {
      if (i < x.length && j < y.length && x[i] === y[j]) { put(x[i], 'both'); i++; j++ } else if (j >= y.length || (i < x.length && best[(i + 1) * width + j] >= best[i * width + j + 1])) put(x[i++], 'old')
      else put(y[j++], 'new')
    }
  }
  put(a.slice(a.length - tail).join(''), 'both')
  return runs
}
