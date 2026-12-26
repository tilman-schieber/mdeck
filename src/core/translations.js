// Which slides of a deck's languages belong together, and which of them still
// say the same: `talk.languages.json` beside talk.de.md, talk.en.md …
//
//   { version: 1, wishes: { de: 'Address the audience with Sie' },
//     details: { en: [print, 2], de: [print, 1] },
//     slides: [{ en: [print, 2], de: [print, 1] }, …] }
//
// Each row is one slide in every language it is in. The number counts the
// versions of what it says: here English was changed once since, and German
// is one behind. 0 is a copy nobody has translated yet, and null instead of
// the pair a slide that a language leaves out on purpose. The print is what
// the slide's text was then, as a short mark for each line, so that a slide is
// found again after it was edited or moved in whatever program. No language is
// the first: a change may be made in any of them. `details` is the same for
// the deck's settings (title, footer, look). Nothing else depends on the file;
// without it the languages count as not compared.
import { sharedName } from './languages.js'

export const RECORD_VERSION = 1
export const recordFileFor = file => `${sharedName(file)}.languages.json`

// ─── Prints ───────────────────────────────────────────────────────────────

const MARK = 4
function mark(line) {
  let hash = 0x811c9dc5
  for (let i = 0; i < line.length; i++) hash = Math.imul(hash ^ line.charCodeAt(i), 0x01000193)
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b)
  return ((hash ^ (hash >>> 13)) >>> 0).toString(36).padStart(MARK, '0').slice(-MARK)
}
const linesOf = text => text.split('\n').map(line => line.trim()).filter(Boolean)
/** The marks of a text's lines, one after the other; '-' for an empty one. */
export const printOf = text => linesOf(text).map(mark).join('') || '-'
const marksIn = print => print.match(/.{4}/g) ?? []
/** The lines of `text` that were not there at `print`. */
export function newLines(text, print) {
  const known = new Set(marksIn(print))
  return linesOf(text).filter(line => !known.has(mark(line)))
}
// How much two prints share, 0 to 1.
function likeness(a, b) {
  const x = marksIn(a), y = [...marksIn(b)]
  let same = 0
  for (const one of x) { const at = y.indexOf(one); if (at >= 0) { same++; y.splice(at, 1) } }
  return same / Math.max(1, x.length, marksIn(b).length)
}

/** The deck's settings as lines, all but the language itself. */
export const detailLines = (config = {}) => Object.entries(config ?? {}).filter(([key]) => key !== 'lang')
  .flatMap(([key, value]) => value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).map(([name, inner]) => `${key}.${name}: ${JSON.stringify(inner)}`) : [`${key}: ${JSON.stringify(value)}`]).join('\n')

// ─── The file ─────────────────────────────────────────────────────────────

export const emptyRecord = () => ({ version: RECORD_VERSION, wishes: {}, details: {}, slides: [] })
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const cleanRow = row => Object.fromEntries(Object.entries(isObject(row) ? row : {}).filter(([, value]) => value === null || (Array.isArray(value) && typeof value[0] === 'string' && Number.isInteger(value[1]) && value[1] >= 0)))

/** The record in a file's text; an empty one when there is none, or none that can be read. */
export function readRecord(text) {
  let given
  try { given = JSON.parse(text) } catch {}
  if (!isObject(given) || !Array.isArray(given.slides)) return emptyRecord()
  return {
    version: RECORD_VERSION, wishes: Object.fromEntries(Object.entries(isObject(given.wishes) ? given.wishes : {}).filter(([, wish]) => typeof wish === 'string' && wish.trim())),
    details: cleanRow(given.details), slides: given.slides.map(cleanRow).filter(row => Object.keys(row).length),
  }
}
/** One slide on a line, so that Git shows which ones changed. */
export function writeRecord({ wishes, details, slides }) {
  return `{\n  "version": ${RECORD_VERSION},\n  "wishes": ${JSON.stringify(wishes)},\n  "details": ${JSON.stringify(details)},\n  "slides": [${slides.length ? `\n${slides.map(row => `    ${JSON.stringify(row)}`).join(',\n')}\n  ` : ''}]\n}\n`
}

// ─── Finding the slides again ─────────────────────────────────────────────

/** For each of `now` the place in `then` of the slide it was, or -1. Both are prints. */
export function matchSlides(then, now) {
  const found = new Array(now.length).fill(-1), taken = new Set()
  const take = (j, i) => { found[j] = i; taken.add(i) }
  now.forEach((print, j) => { const i = then.findIndex((old, i) => old === print && !taken.has(i)); if (i >= 0) take(j, i) })
  const alike = []
  now.forEach((print, j) => { if (found[j] < 0) then.forEach((old, i) => { if (!taken.has(i)) { const like = likeness(old, print); if (like >= 0.34) alike.push({ i, j, like }) } }) })
  alike.sort((a, b) => b.like - a.like || Math.abs(a.i - a.j) - Math.abs(b.i - b.j))
  for (const { i, j } of alike) if (found[j] < 0 && !taken.has(i)) take(j, i)
  // As many slides between the same neighbours: rewritten ones.
  runs(found, then.length, i => !taken.has(i), take)
  return found
}
// Pairs what is left between two neighbours that are known, when both sides
// have the same number there.
function runs(found, count, isFree, take) {
  for (let start = 0; start < found.length; start++) {
    if (found[start] !== -1) continue
    let end = start
    while (end + 1 < found.length && found[end + 1] === -1) end++
    const known = place => place >= 0
    const before = found.slice(0, start).findLast(known) ?? -1, after = found.slice(end + 1).find(known) ?? count
    const free = []
    for (let i = before + 1; i < after; i++) if (isFree(i)) free.push(i)
    if (free.length === end - start + 1) free.forEach((i, n) => take(start + n, i))
    start = end
  }
}

// Two languages nobody compared: by place when they have the same number of
// slides, as presenting takes them; else by what does not change with the
// language (`traits`: a list of words for each slide).
function firstPairs(from, to) {
  if (from.prints.length === to.prints.length) return from.prints.map((_, i) => i)
  const worth = (i, j) => {
    const a = new Set(from.traits?.[i] ?? []), b = new Set(to.traits?.[j] ?? [])
    return 1 + 3 * [...a].filter(trait => b.has(trait)).length - [...a, ...b].filter(trait => !(a.has(trait) && b.has(trait))).length
  }
  const n = from.prints.length, m = to.prints.length
  const best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], best[i + 1][j + 1] + worth(i, j))
  const pairs = new Array(n).fill(-1)
  for (let i = 0, j = 0; i < n && j < m;) {
    if (best[i][j] === best[i + 1][j + 1] + worth(i, j)) pairs[i++] = j++
    else if (best[i][j] === best[i + 1][j]) i++
    else j++
  }
  return pairs
}

// The longest run of rising numbers in a list: the places of those in it.
function rising(list) {
  const length = list.map(() => 1), before = list.map(() => -1)
  let end = -1
  list.forEach((value, k) => {
    for (let p = 0; p < k; p++) if (list[p] < value && length[p] + 1 > length[k]) { length[k] = length[p] + 1; before[k] = p }
    if (end < 0 || length[k] > length[end]) end = k
  })
  const kept = new Set()
  for (; end >= 0; end = before[end]) kept.add(end)
  return kept
}
const isRising = list => list.every((value, k) => !k || list[k - 1] < value)

// ─── What there is to do ──────────────────────────────────────────────────

/** A language as `workFor` takes it. `traits` as in firstPairs. */
export const versionOf = (lang, texts, config, traits = null) => ({ lang, prints: texts.map(printOf), details: printOf(detailLines(config)), traits })

const placed = (record, version) => {
  const rows = record.slides.flatMap((row, i) => row[version.lang] ? [i] : [])
  return matchSlides(rows.map(i => record.slides[i][version.lang][0]), version.prints).map(at => at < 0 ? -1 : rows[at])
}

/**
 * What is to be done to `to` so that it says what `from` does:
 *   items    { kind, from, to, row, after, first, both } in the order of
 *            `from`: 'update' (it changed there), 'compare' (nobody has yet),
 *            'new' (to follow slide number `after`; 0 is the start) and
 *            'remove' (it is gone there). `first`: it is still a copy; `both`:
 *            it was changed here as well; `print`: what it was in `from`.
 *   moves    [{ to, after }]: slides that stand elsewhere there
 *   details  the same kind of answer for the settings, or null
 *   known    whether the two were ever compared
 *   pairs    for each slide of `from` the one of `to`, or -1
 */
export function workFor(record, from, to) {
  const rowOf = placed(record, from), rowTo = placed(record, to)
  const known = record.slides.some(row => row[from.lang] && row[to.lang])
  const pairs = rowOf.map(row => row < 0 ? -1 : rowTo.indexOf(row))
  if (!known) firstPairs(from, to).forEach((j, i) => { pairs[i] = j })
  else {
    // Written in both by hand, at the same place.
    const settled = pairs.map((j, i) => j >= 0 ? j : rowOf[i] >= 0 && record.slides[rowOf[i]][to.lang] !== undefined ? -2 : -1)
    runs(settled, to.prints.length, j => !pairs.includes(j) && (rowTo[j] < 0 || record.slides[rowTo[j]][from.lang] === undefined), (i, j) => { pairs[i] = j })
  }
  const items = []
  let after = 0
  pairs.forEach((j, i) => {
    const row = rowOf[i] >= 0 ? record.slides[rowOf[i]] : null
    const mine = row?.[from.lang], theirs = row?.[to.lang]
    const item = { from: i, to: j, row: rowOf[i], print: mine?.[0] ?? null, after, first: false, both: false }
    if (j < 0) {
      // Left out there, or taken out since: a decision, not something missing.
      if (theirs === undefined) items.push({ ...item, kind: 'new' })
      return
    }
    after = j + 1
    if (!mine || !theirs || rowTo[j] !== rowOf[i]) { items.push({ ...item, kind: 'compare' }); return }
    const changedHere = to.prints[j] !== theirs[0]
    // A copy that was rewritten has been translated by hand.
    if (theirs[1] === 0 && changedHere && likeness(theirs[0], to.prints[j]) < 0.5) return
    if (from.prints[i] !== mine[0] || mine[1] > theirs[1]) items.push({ ...item, kind: 'update', first: theirs[1] === 0, both: theirs[1] > 0 && changedHere })
  })
  rowTo.forEach((row, j) => { if (row >= 0 && !pairs.includes(j) && record.slides[row][from.lang] && !rowOf.includes(row)) items.push({ kind: 'remove', from: -1, to: j, row, after: 0, first: false, both: to.prints[j] !== record.slides[row][to.lang][0] }) })

  // Another order counts only when it was changed in `from`.
  const common = pairs.flatMap((j, i) => j >= 0 ? [{ i, j }] : [])
  const places = common.map(({ j }) => j)
  const moves = []
  if (!isRising(places) && (!known || !isRising(common.map(({ i }) => rowOf[i]).filter(row => row >= 0)))) {
    const kept = rising(places)
    common.forEach(({ j }, k) => { if (!kept.has(k)) moves.push({ to: j, after: k ? places[k - 1] + 1 : 0 }) })
  }

  const mine = record.details[from.lang], theirs = record.details[to.lang]
  const details = !mine || !theirs ? { kind: 'compare', first: false }
    : from.details !== mine[0] || mine[1] > theirs[1] ? { kind: 'update', first: theirs[1] === 0, print: mine[0] } : null
  return { items, moves, details, known, pairs, rowOf, rowTo }
}

/** How many things `work` has, by kind; `all` of them together. */
export function countWork({ items, moves, details, known }) {
  const count = kind => items.filter(item => item.kind === kind).length
  return { known, first: items.filter(item => item.first).length, update: items.filter(item => item.kind === 'update' && !item.first).length, compare: count('compare'), new: count('new'), remove: count('remove'), moves: moves.length, details: details ? 1 : 0, all: items.length + moves.length + (details ? 1 : 0) }
}

// ─── What was done ────────────────────────────────────────────────────────

// What a language says now; a change to it is a new version of the slide.
function touched(row, lang, print) {
  const now = row[lang]
  if (now && now[0] === print) return now
  return [print, now ? Math.max(...Object.values(row).filter(Boolean).map(([, at]) => at)) + 1 : 1]
}
// Two languages say the same from now on.
function agreed(row, from, to, fromPrint, toPrint) {
  const mine = touched(row, from, fromPrint)
  return { ...row, [from]: mine, [to]: [toPrint, mine[1]] }
}
const tidy = slides => slides.filter(row => Object.keys(row).length > 1 && Object.values(row).some(Boolean))

/**
 * The record once `done` is done to `to`: a list of { item, print }, `item`
 * from workFor and `print` what the slide says now in `to` (null when it was
 * taken out). `details` is the print of its settings, once they are settled;
 * `ordered` whether the slides stand in the order of `from` now.
 */
export function settle(record, from, to, work, { done = [], details = null, ordered = false } = {}) {
  const slides = record.slides.map(row => ({ ...row }))
  const rowOf = [...work.rowOf]
  const fresh = []
  for (const { item, print } of done) {
    if (item.kind === 'remove') { delete slides[item.row][to]; continue }
    // Each language had a row of its own for it: one is enough.
    const other = item.to >= 0 ? work.rowTo[item.to] : -1
    if (other >= 0 && other !== item.row) delete slides[other][to]
    const row = item.row >= 0 ? slides[item.row] : {}
    const next = agreed(row, from.lang, to, from.prints[item.from], print)
    if (item.row >= 0) slides[item.row] = next
    else { rowOf[item.from] = slides.length + fresh.length; fresh.push(next) }
  }
  const all = [...slides, ...fresh]
  // New rows stand after the one before them in `from`; with `ordered`, all do.
  const order = []
  const placedRows = new Set(ordered ? rowOf.filter(row => row >= 0) : rowOf.filter(row => row >= slides.length))
  all.forEach((_, i) => { if (!placedRows.has(i)) order.push(i) })
  rowOf.forEach((row, i) => {
    if (!placedRows.has(row)) return
    const before = rowOf.slice(0, i).reverse().find(other => other >= 0)
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, row)
  })
  return {
    ...record, slides: tidy(order.map(i => all[i])),
    details: details === null ? record.details : agreed(record.details, from.lang, to, from.details, details),
  }
}

/** The record once a person said that two languages match as they are. */
export function settleAll(record, from, to) {
  const work = workFor(record, from, to)
  const next = settle(record, from, to.lang, work, {
    done: work.items.filter(({ kind }) => ['update', 'compare'].includes(kind)).map(item => ({ item, print: to.prints[item.to] })),
    details: to.details, ordered: true,
  })
  // What only one of them has stays so.
  const alone = (one, other) => {
    const { items } = workFor(next, one, other)
    for (const item of items) {
      if (item.kind === 'new') { if (item.row >= 0) next.slides[item.row][other.lang] = null; else next.slides.push({ [one.lang]: [one.prints[item.from], 1], [other.lang]: null }) }
      if (item.kind === 'remove') next.slides[item.row][one.lang] = null
    }
  }
  alone(from, to)
  alone(to, from)
  return next
}

/** The record once `to` was started as a copy of `from`, to be translated; `prints` and `details` are the copy's. */
export function startLanguage(record, from, to, { prints, details }) {
  const without = row => { const { [to]: _, ...rest } = row; return rest }
  const clean = { ...record, details: without(record.details), slides: record.slides.map(without).filter(row => Object.keys(row).length) }
  const work = workFor(clean, from, { lang: to, prints: [], details: '' })
  const next = settle(clean, from, to, work, { done: prints.map((print, i) => ({ item: { kind: 'new', from: i, row: work.rowOf[i] }, print })), details, ordered: true })
  const copied = row => row[to] ? { ...row, [from.lang]: [row[from.lang][0], Math.max(1, row[from.lang][1])], [to]: [row[to][0], 0] } : row
  return { ...next, slides: next.slides.map(copied), details: copied(next.details) }
}
