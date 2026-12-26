import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { addBibEntry, bibEntries, bibKey, changeBibEntry, removeBibEntry, withFreeKeys } from '../src/core/bibtex.js'
import { readReferences, writeReferences } from '../src/build/references.js'
import { scanCitations } from '../src/core/citations.js'

const BIB = `% my sources
@article{roe2006,
  author = {M{\\"u}ller, Anna and Roe, B.},
  title  = {{DNA} at 100\\%},
  year   = 2006,
  doi    = {10.1/ab_c}
}

@string{ab = "Annals"}
@book{doe2019, title = "A " # "book", author={Doe, Jo}, year={2019}}
`

test('BibTeX entries are read as someone would type them', () => {
  const [article, book] = bibEntries(BIB)
  assert.equal(bibEntries(BIB).length, 2)
  assert.equal(article.id, 'roe2006')
  assert.equal(article.fields.author.value, 'Müller, Anna and Roe, B.')
  assert.equal(article.fields.title.value, 'DNA at 100%')
  assert.equal(article.fields.year.value, '2006')
  assert.equal(book.type, 'book')
  assert.equal(BIB.slice(book.start, book.end).at(-1), '}')
})

test('changing an entry leaves everything else as it was', () => {
  const changed = changeBibEntry(BIB, 'roe2006', { fields: { title: 'Cost & effect', doi: '', pages: '1--9', year: '2006' } })
  assert.equal(changed.slice(changed.indexOf('@string')), BIB.slice(BIB.indexOf('@string')))
  assert.ok(changed.startsWith('% my sources\n'))
  assert.match(changed, /M\{\\"u\}ller/, 'a field nobody changed keeps its spelling')
  const [entry] = bibEntries(changed)
  assert.deepEqual([entry.fields.title.value, entry.fields.pages.value, 'doi' in entry.fields], ['Cost & effect', '1--9', false])
  assert.equal(changeBibEntry(BIB, 'nobody', { fields: { title: 'x' } }), BIB)
})

test('entries are added with a free key, and removed', () => {
  assert.equal(bibKey({ author: 'Müller, Anna', year: '2006' }, ['muller2006']), 'muller2006b')
  const { text, keys } = withFreeKeys('@article{doe2019, title={Another}}', ['doe2019'])
  assert.deepEqual(keys, ['doe2019-2'])
  const more = addBibEntry(BIB, text)
  assert.deepEqual(bibEntries(more).map(entry => entry.id), ['roe2006', 'doe2019', 'doe2019-2'])
  assert.deepEqual(bibEntries(removeBibEntry(more, 'doe2019')).map(entry => entry.id), ['roe2006', 'doe2019-2'])
})

test('the works of a deck are read, and only its own .bib files are written', async () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-references-')), deck = resolve(dir, 'slides.md'), read = () => readFileSync(resolve(dir, 'refs.bib'), 'utf8')
  writeFileSync(deck, '---\nbibliography: [refs.bib, gone.bib]\n---\n# One\n')
  writeFileSync(resolve(dir, 'refs.bib'), BIB)
  const [refs, gone] = await readReferences(deck)
  assert.equal(refs.text, BIB)
  assert.deepEqual(refs.works.map(work => [work.id, work.year]), [['roe2006', 2006], ['doe2019', 2019]])
  assert.match(gone.error, /not there/)

  const next = addBibEntry(BIB, { type: 'book', id: 'lee2020', fields: { title: 'Beans', year: '2020', author: '' } })
  await writeReferences(deck, { file: 'refs.bib', text: next, base: BIB })
  assert.equal(read(), next)
  await assert.rejects(writeReferences(deck, { file: 'refs.bib', text: BIB, base: BIB }), { status: 409 }, 'changed meanwhile')
  for (const file of ['../other.bib', 'slides.md', '/tmp/x.bib']) await assert.rejects(writeReferences(deck, { file, text: BIB }), { status: 400 })
  assert.equal(read(), next)
})

test('a citation in a sentence ends before the tag after it', () => {
  const [cited] = scanCitations('<b>As @roe2006.</b>', { isKey: id => id === 'roe2006' })
  assert.equal(cited.raw, '@roe2006')
})
