import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { countWork, emptyRecord, matchSlides, printOf, readRecord, settle, settleAll, startLanguage, versionOf, workFor, writeRecord } from '../src/core/translations.js'
import { languageFiles } from '../src/core/languages.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { createLanguageFiles } from '../src/build/editorPlugin.js'
import { loadRegistry, manifestsOf } from '../src/extensions/discover.js'
import { deckLanguages } from '../src/build/slidesPlugin.js'
import { Review, slideTexts } from '../src/ai/review.js'
import { requestTranslation, traitsOf } from '../src/ai/translate.js'

const EN = ['# Garden\n\n- Sun\n- Rain', '# Beans\n\n- Fast\n- High', '# Tools\n\n- Rake\n- Spade', '# End\n\nThanks']
const DE = ['# Garten\n\n- Sonne\n- Regen', '# Bohnen\n\n- Schnell\n- Hoch', '# Werkzeug\n\n- Rechen\n- Spaten', '# Ende\n\nDanke']
const v = (lang, texts, config = {}) => versionOf(lang, texts, config)
const work = (record, from, to) => { const { items, moves, details } = workFor(record, from, to); return { items: items.map(({ kind, from, to }) => [kind, from, to]), moves, details: details?.kind ?? null } }
const NOTHING = { items: [], moves: [], details: null }
const together = settleAll(emptyRecord(), v('en', EN), v('de', DE))

test('two languages nobody compared, and once they match', () => {
  assert.deepEqual(work(emptyRecord(), v('en', EN), v('de', DE)).items.map(([kind]) => kind), ['compare', 'compare', 'compare', 'compare'])
  assert.deepEqual(work(together, v('en', EN), v('de', DE)), NOTHING)
  assert.deepEqual(work(together, v('de', DE), v('en', EN)), NOTHING)
  assert.deepEqual(readRecord(writeRecord(together)), together)
  assert.deepEqual(readRecord('{ broken'), emptyRecord())
})

test('a slide is found again after it was changed, moved or written anew', () => {
  const then = EN.map(printOf)
  assert.deepEqual(matchSlides(then, [EN[2], EN[0].replace('Rain', 'Snow'), '# New', EN[3]].map(printOf)), [2, 0, 1, 3], 'one gone and one new at the same place is a slide written anew')
  assert.deepEqual(matchSlides(then, [EN[0], 'All different', EN[2], EN[3]].map(printOf)), [0, 1, 2, 3])
})

test('changes, new, removed and moved slides are told by who made them', () => {
  const en = [EN[0], EN[2], '# Bees\n\n- Buzz', EN[3].replace('Thanks', 'Bye now')]
  const there = v('de', DE), here = v('en', en)
  assert.deepEqual(work(together, here, there), { items: [['new', 2, -1], ['update', 3, 3], ['remove', -1, 1]], moves: [], details: null })
  assert.deepEqual(work(together, there, here), NOTHING, 'nothing changed in German')
  const moved = v('en', [EN[3], EN[0], EN[1], EN[2]])
  assert.deepEqual(work(together, moved, there).moves, [{ to: 3, after: 0 }])
  assert.deepEqual(work(together, there, moved).moves, [])
})

test('a change brought into one language still waits for the third', () => {
  const three = settleAll(together, v('en', EN), v('fr', ['# Jardin', '# Haricots', '# Outils', '# Fin']))
  const fr = v('fr', ['# Jardin', '# Haricots', '# Outils', '# Fin'])
  const en = v('en', EN.with(1, '# Beans\n\n- Fast\n- Low')), de = v('de', DE.with(1, '# Bohnen\n\n- Schnell\n- Tief'))
  const todo = workFor(three, en, v('de', DE))
  const next = settle(three, en, 'de', todo, { done: [{ item: todo.items[0], print: de.prints[1] }], ordered: true })
  assert.deepEqual(work(next, en, de), NOTHING)
  assert.deepEqual(work(next, en, fr).items, [['update', 1, 1]])
  assert.deepEqual(work(next, de, fr).items, [['update', 1, 1]])
})

test('a copy waits to be translated, by an AI or by hand', () => {
  const en = v('en', EN), record = startLanguage(emptyRecord(), en, 'de', en)
  assert.equal(countWork(workFor(record, en, v('de', EN))).first, 4)
  assert.deepEqual(work(record, v('de', EN), en), NOTHING)
  assert.deepEqual(work(record, en, v('de', [DE[0], ...EN.slice(1)])).items.map(([, from]) => from), [1, 2, 3])
})

test('what one language leaves out on purpose is not asked for again', () => {
  const de = v('de', DE.slice(0, 3)), en = v('en', EN)
  assert.deepEqual(work(settleAll(together, en, de), en, de), NOTHING)
  assert.deepEqual(work(settleAll(together, en, de), de, en), NOTHING)
})

test('a deck keeps its plain name when it gets a second language', () => {
  const langOf = () => 'en'
  const both = [{ lang: 'de', file: 'talk.de.md' }, { lang: 'en', file: 'talk.md' }]
  assert.deepEqual(languageFiles('talk.md', ['talk.md', 'talk.de.md', 'other.md'], langOf), both)
  assert.deepEqual(languageFiles('talk.de.md', ['talk.md', 'talk.de.md'], langOf), both)
  assert.deepEqual(languageFiles('talk.md', ['talk.md', 'talk.en.md', 'talk.de.md'], langOf), [], 'the file named for the language is the one')
  assert.deepEqual(languageFiles('talk.md', ['talk.md'], langOf), [])
})

test('the editor adds a language beside the deck, and touches nothing else', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-translations-'))
  try {
    writeFileSync(resolve(dir, 'talk.md'), '---\nlang: de\n---\n\n# Eins\n')
    writeFileSync(resolve(dir, 'notes.md'), 'private')
    const languages = createLanguageFiles(resolve(dir, 'talk.md'))
    languages.add('talk.en.md', '# One\n')
    assert.throws(() => languages.add('talk.en.md', 'x'), /already/)
    for (const name of ['notes.md', '../talk.fr.md', 'talk.zz.md', 'other.fr.md', 'talk.md']) assert.throws(() => languages.add(name, 'x'), undefined, name)
    assert.throws(() => languages.path('notes.md'))
    languages.keep(writeRecord(together))
    const read = languages.read()
    assert.deepEqual(Object.keys(read.files), ['talk.en.md', 'talk.md'])
    assert.deepEqual(readRecord(read.record), together)
    assert.deepEqual(deckLanguages(resolve(dir, 'talk.md')).map(({ lang }) => lang), ['de', 'en'])
    assert.equal(readFileSync(resolve(dir, 'notes.md'), 'utf8'), 'private')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// ─── Asking for it ────────────────────────────────────────────────────────

const registry = loadRegistry('examples/showcase/slides.en.md')
const manifests = { layouts: manifestsOf(registry, 'layout'), themes: manifestsOf(registry, 'theme'), palettes: manifestsOf(registry, 'palette') }
const deckOf = (title, texts, look = 'neue') => parseSlides(`---\ntheme: ${look}\nmeta:\n  title: ${title}\n---\n\n---\n${texts.join('\n\n---\n')}\n`)
const versionFor = (lang, deck) => ({ ...versionOf(lang, slideTexts(deck), deck.deckConfig, traitsOf(deck)), deck })
async function translate(from, deck, record, answers) {
  const review = new Review(deck, { manifests }), asked = [], same = []
  const send = async ({ messages }, { onText }) => { asked.push(messages[0].content.join('\n\n')); onText(JSON.stringify({ message: '', changes: answers.shift() })); return { stop: 'done' } }
  const result = await requestTranslation(send, { review, deck, manifests, connection: { id: 'x' }, model: { id: 'm' }, from, to: 'de', work: workFor(record, from, versionFor('de', deck)), onSame: item => same.push(item) })
  return { review, asked, same, ...result, accepted: () => review.accept(deck, review.open()).source }
}
const given = (slide, source, same = false) => ({ kind: 'translation', slide, same, source, why: '' })

test('only what changed is asked for, and the rest is done without the AI', async () => {
  const poll = '# Vote\n\n<poll room="lunch" question="Hungry?" options="Yes|No" />', umfrage = '# Abstimmung\n\n<poll room="lunch" question="Hunger?" options="Ja|Nein" />'
  const before = versionFor('en', deckOf('Garden', [...EN.slice(0, 3), poll])), deck = deckOf('Garten', [...DE.slice(0, 3), umfrage])
  const record = settleAll(emptyRecord(), before, versionFor('de', deck))
  const now = versionFor('en', deckOf('My garden', [EN[0], poll.replace('Hungry?', 'Hungry now?'), EN[2], '# Bees'], 'work'))
  const wrong = umfrage.replace('lunch', 'mittag').replace('Hunger?', 'Jetzt Hunger?')
  const { asked, review, accepted, items } = await translate(now, deck, record, [
    [given(2, wrong), given(4, '# Bienen'), given(0, 'meta.title: Mein Garten')],
    [given(2, umfrage.replace('Hunger?', 'Jetzt Hunger?'))],
  ])
  assert.equal(asked.length, 2)
  assert.match(asked[1], /The room names must stay as they are/)
  assert.ok(items.every(item => review.state(item) === 'open'))
  const result = parseSlides(accepted())
  assert.deepEqual(result.slides.map(({ content }) => /^# (.*)$/m.exec(content)[1]), ['Garten', 'Abstimmung', 'Werkzeug', 'Bienen'])
  assert.match(result.source, /Jetzt Hunger\?/)
  assert.deepEqual([result.deckConfig.theme, result.deckConfig.meta.title], ['work', 'Mein Garten'])
})

test('what the AI leaves out is asked for again and then counted as missing', async () => {
  const deck = deckOf('Garten', DE)
  const { left, same, items } = await translate(versionFor('en', deckOf('Garden', EN)), deck, emptyRecord(), [[given(1, '', true), given(2, `${DE[1]}\n- Grün`)], [given(3, DE[2]), given(0, '', true)]])
  assert.equal(left, 1)
  assert.deepEqual(same.map(item => item.from ?? item), [0, 2, 'details'])
  assert.equal(items.length, 1)
})
