import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { createDeckFile, editorMiddleware } from '../src/build/editorPlugin.js'
import { createResultsFile } from '../src/build/resultsPlugin.js'
import { createInkFile } from '../src/build/inkPlugin.js'

const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-answers-')), deck = resolve(dir, 'talk.md')
writeFileSync(deck, '---\n---\n:::meta\nid: lunch\n:::\n# Lunch\n\n<poll room="food" options="Thai|Pizza" />\n')
const answer = value => ({ closed: true, answers: [{ phone: 1, at: 't', value }] })
writeFileSync(resolve(dir, 'talk.results.json'), JSON.stringify({ version: 1, rooms: { food: answer('Thai'), old: answer('Yes') } }))
const stroke = { id: 'a:1', tool: 'pen', color: '#e00', size: 4, points: [[10, 10, 0.5], [90, 90, 0.5]] }
writeFileSync(resolve(dir, 'talk.drawings.json'), JSON.stringify({ version: 1, width: 1920, height: 1080, slides: { lunch: [stroke], gone: [stroke] } }))

const handle = editorMiddleware(createDeckFile(deck), { registryFor: () => ({}), resultsFile: createResultsFile(deck), inkFile: createInkFile(deck) })
const server = createServer((request, response) => handle(request, response, () => { response.writeHead(404); response.end() }))
await new Promise(done => server.listen(0, '127.0.0.1', done))
test.after(() => server.close())
const ask = async (path, method = 'GET') => (await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method })).json()
const kept = name => existsSync(resolve(dir, name)) ? JSON.parse(readFileSync(resolve(dir, name), 'utf8')) : {}

test('the editor shows the answers that lie beside the slides, and removes them', async () => {
  const { report } = await ask('/answers')
  assert.deepEqual(report.map(({ room, slide }) => [room, slide ?? null]), [['food', 1], ['old', null]])
  assert.deepEqual(report[0].summary.counts, [{ answer: 'Thai', count: 1 }, { answer: 'Pizza', count: 0 }])
  assert.deepEqual((await ask('/answers?room=old', 'DELETE')).report.map(({ room }) => room), ['food'])
  assert.deepEqual(Object.keys(kept('talk.results.json').rooms), ['food'])
  assert.deepEqual((await ask('/answers', 'DELETE')).report, [])
})

test('the editor shows the drawings slide by slide, and removes them', async () => {
  const { slides } = await ask('/drawings')
  assert.deepEqual(slides.map(({ id, slide, strokes }) => [id, slide, strokes]), [['lunch', 1, 1], ['gone', null, 1]])
  assert.deepEqual((await ask('/drawings?slide=lunch', 'DELETE')).slides.map(({ id }) => id), ['gone'])
  assert.deepEqual((await ask('/drawings', 'DELETE')).slides, [])
  assert.deepEqual(Object.keys(kept('talk.drawings.json').slides ?? {}), [])
})
