import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { cleanAddress, savedConnection, shownConnection, withConnection } from '../src/ai/connections.js'
import { pickModel, roleOf, workOf, writingModels } from '../src/ai/models.js'
import { complete, listModels, roomFor } from '../src/ai/providers.js'
import { requestChanges, tryModel } from '../src/ai/request.js'
import { Review } from '../src/ai/review.js'
import { answerSchema } from '../src/ai/schema.js'
import { aiMiddleware, createConnectionStore, deckParts, savePart } from '../src/build/aiPlugin.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { loadRegistry, manifestsOf } from '../src/extensions/discover.js'

const KEY = 'sk-test-0123456789'
async function serve(t, answer) {
  const requests = []
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const got = { method: request.method, path: request.url, headers: request.headers, body: body ? JSON.parse(body) : null }
    requests.push(got)
    await answer(got, response)
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  t.after(() => { server.closeAllConnections(); server.close() })
  return { address: `http://127.0.0.1:${server.address().port}`, requests }
}
const json = (response, value, status = 200) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(value)) }
const events = (response, list, named = false) => { response.writeHead(200, { 'Content-Type': 'text/event-stream' }); for (const event of list) response.write(`${named ? `event: ${event.type}\n` : ''}data: ${typeof event === 'string' ? event : JSON.stringify(event)}\n\n`); response.end() }
const pieces = text => text.match(/[\s\S]{1,9}/g)
const connect = given => savedConnection(given, null, { newId: () => 'one' })
const openaiAnswer = (response, text, finish = 'stop') => events(response, [...pieces(text).map(content => ({ model: 'served', choices: [{ delta: { content } }] })), { choices: [{ delta: {}, finish_reason: finish }] }, '[DONE]'])

test('a key belongs to its address', () => {
  const saved = connect({ preset: 'openai', key: ` ${KEY} ` })
  assert.equal(saved.address, 'https://api.openai.com/v1')
  assert.equal(saved.key, KEY)
  assert.equal(savedConnection({ name: 'Work' }, saved).key, KEY)
  assert.equal(savedConnection({ address: 'https://elsewhere.example/v1' }, saved).key, undefined)
  assert.equal(savedConnection({ kind: 'anthropic' }, saved).key, undefined)
  assert.deepEqual([shownConnection(saved).key, shownConnection(saved).hasKey], [undefined, true])
  assert.throws(() => connect({ address: 'http://somewhere.example/v1', key: KEY }), /only sent over https/)
  assert.throws(() => connect({ address: 'https://me:secret@x.example' }), /own field/)
  assert.throws(() => withConnection([], { id: 'gone' }), /no longer there/)
})

test('addresses are read as people paste them', () => {
  assert.equal(cleanAddress('api.example.org/v1/'), 'https://api.example.org/v1')
  assert.equal(cleanAddress('localhost:11434'), 'http://localhost:11434')
  assert.equal(cleanAddress('https://api.openai.com/v1/chat/completions'), 'https://api.openai.com/v1')
  assert.throws(() => cleanAddress('ftp://x'), /https/)
  assert.throws(() => cleanAddress(' '), /Enter/)
})

test('small work goes to a quick model, the rest to a strong one', () => {
  const ids = list => list.map(id => ({ id }))
  const pick = (list, role, connection = {}) => { const { model, ask, none } = pickModel(connection, list, role); return model?.id ?? (ask ? 'ask' : none ? 'none' : null) }
  const claude = ids(['claude-fable-5-2', 'claude-opus-5-6', 'claude-opus-5-5', 'claude-sonnet-5-6', 'claude-haiku-4-5-20251001', 'claude-haiku-5-5'])
  assert.equal(pick(claude, 'strong'), 'claude-opus-5-6')
  assert.equal(pick(claude, 'quick'), 'claude-haiku-5-5')
  const gpt = ids(['gpt-4o', 'gpt-5.2', 'gpt-5.10', 'gpt-5.2-mini', 'gpt-5-nano', 'gpt-5.2-pro', 'text-embedding-3-large', 'whisper-1', 'gpt-image-1', 'gpt-4o-audio-preview'])
  assert.equal(pick(gpt, 'strong'), 'gpt-5.10')
  assert.equal(pick(gpt, 'quick'), 'gpt-5.2-mini')
  assert.deepEqual(gpt.filter(model => roleOf(model) === 'none').length, 4)
  const local = [{ id: 'gemma3:4b', size: 4.3 }, { id: 'qwen3:32b', size: 32.8 }, { id: 'nomic-embed-text', size: 0.1, writes: false }]
  assert.equal(pick(local, 'strong'), 'qwen3:32b')
  assert.equal(pick(local, 'quick'), 'gemma3:4b')
  assert.equal(pick(local.slice(0, 1), 'strong'), 'gemma3:4b')
  assert.equal(pick(ids(['alpha', 'beta-x']), 'strong'), 'ask')
  assert.equal(pick(ids(['alpha', 'beta-x']), 'strong', { learned: { 'beta-x': { role: 'strong' } } }), 'beta-x')
  assert.equal(pick(ids(['alpha']), 'quick'), 'alpha')
  assert.equal(pick([], 'quick'), 'none')
  assert.equal(pick(claude, 'strong', { models: { strong: 'claude-sonnet-5-6' } }), 'claude-sonnet-5-6')
  assert.deepEqual(writingModels({}, claude).slice(0, 2).map(model => model.id).sort(), ['claude-haiku-5-5', 'claude-opus-5-6'])
})

test('what is small work', () => {
  assert.equal(workOf('spelling'), 'quick')
  assert.equal(workOf('new', 'fix typos'), 'strong')
  assert.equal(workOf('free', 'Fix all spelling errors'), 'quick')
  assert.equal(workOf('free', 'Korrigiere die Rechtschreibung'), 'quick')
  assert.equal(workOf('free', 'Add a slide on grammar'), 'strong')
  assert.equal(workOf('free', 'Make this shorter'), 'strong')
})

test("a request in OpenAI's format", async t => {
  const { address, requests } = await serve(t, ({ path }, response) => path.endsWith('/models') ? json(response, { data: [{ id: 'gpt-5.2', created: 5 }] }) : openaiAnswer(response, '{"message":"Grüße","changes":[]}'))
  const connection = connect({ kind: 'openai', address: `${address}/v1`, key: KEY })
  assert.equal((await listModels(connection))[0].id, 'gpt-5.2')
  let text = ''
  const result = await complete(connection, { model: { id: 'gpt-5.2' }, system: 'S', messages: [{ role: 'user', content: ['Talk', 'Q'] }], schema: answerSchema(), onText: piece => { text += piece } })
  assert.equal(text, '{"message":"Grüße","changes":[]}')
  assert.deepEqual([result.stop, result.model], ['done', 'served'])
  const [, sent] = requests
  assert.equal(sent.headers.authorization, `Bearer ${KEY}`)
  assert.equal(sent.body.response_format.json_schema.strict, true)
  assert.deepEqual(sent.body.messages, [{ role: 'system', content: 'S' }, { role: 'user', content: 'Talk\n\nQ' }])
})

test('what a service refuses is said in words, without the key', async t => {
  let status = 401, message = `Incorrect key ${KEY}`
  const { address } = await serve(t, (_, response) => json(response, { error: { message } }, status))
  const connection = connect({ kind: 'openai', address, key: KEY, name: 'Mine' })
  const fails = async () => { try { await listModels(connection) } catch (error) { assert.ok(!`${error.message}${error.detail}`.includes(KEY)); return error.code } }
  assert.equal(await fails(), 'key')
  status = 429; assert.equal(await fails(), 'busy')
  message = 'insufficient_quota'; assert.equal(await fails(), 'credit')
  status = 400; message = 'maximum context length is 8192'; assert.equal(await fails(), 'long')
  status = 503; message = ''; assert.equal(await fails(), 'down')
  await assert.rejects(listModels(connect({ kind: 'openai', address: 'http://127.0.0.1:9' })), { code: 'unreachable' })
})

test('an answer that broke off is not taken for a whole one', async t => {
  const { address } = await serve(t, (_, response) => events(response, [{ choices: [{ delta: { content: '{"mess' } }] }]))
  assert.equal((await complete(connect({ kind: 'openai', address }), { model: { id: 'x' }, system: '', messages: [] })).stop, 'cut')
})

test('Ollama gets the room a deck needs', async t => {
  const { address, requests } = await serve(t, ({ path }, response) => {
    if (path === '/api/tags') return json(response, { models: [{ name: 'qwen3:8b', modified_at: '2026-01-01T00:00:00Z' }, { name: 'embed', modified_at: '' }] })
    if (path === '/api/show') return json(response, { capabilities: requests.at(-1).body.model === 'embed' ? ['embedding'] : ['completion', 'tools'], details: { parameter_size: '8.2B' }, model_info: { 'qwen3.context_length': 40960 } })
    response.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
    for (const content of ['{"mess', 'age":""}']) response.write(`${JSON.stringify({ message: { content }, done: false })}\n`)
    response.end(`${JSON.stringify({ message: { content: '' }, done: true, done_reason: 'stop', prompt_eval_count: 3, eval_count: 4 })}\n`)
  })
  const connection = connect({ kind: 'ollama', address })
  const models = await listModels(connection)
  assert.deepEqual(models.map(({ id, size, context, writes }) => ({ id, size, context, writes })), [{ id: 'qwen3:8b', size: 8.2, context: 40960, writes: true }, { id: 'embed', size: 8.2, context: 40960, writes: false }])
  let text = ''
  const result = await complete(connection, { model: models[0], system: 'x'.repeat(30000), messages: [], schema: { type: 'object' }, onText: piece => { text += piece } })
  assert.deepEqual([text, result.stop], ['{"message":""}', 'done'])
  const { body } = requests.at(-1)
  assert.equal(body.options.num_ctx, 32768)
  assert.deepEqual(body.format, { type: 'object' })
  await assert.rejects(complete(connection, { model: { id: 'x', context: 8192 }, system: 'x'.repeat(60000), messages: [] }), { code: 'long' })
  assert.equal(roomFor(100, 4096), 4096)
})

const claudeEvents = (text, stop = 'end_turn') => [
  { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  ...pieces(text).map(piece => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: piece } })),
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 20 } },
  { type: 'message_stop' },
]
test('a request to Anthropic', async t => {
  let stop = 'end_turn'
  const { address, requests } = await serve(t, ({ path }, response) => path.startsWith('/v1/models')
    ? json(response, { data: [{ type: 'model', id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6', created_at: '2026-10-01T00:00:00Z', max_input_tokens: 1000000, max_tokens: 128000, capabilities: { structured_outputs: { supported: true }, effort: { supported: true } } }], has_more: false, first_id: 'a', last_id: 'a' })
    : events(response, claudeEvents('{"message":"Hi","changes":[]}', stop), true))
  const connection = connect({ kind: 'anthropic', address, key: KEY })
  const [model] = await listModels(connection)
  assert.deepEqual([model.name, model.context, model.schema, model.effort], ['Claude Opus 5.6', 1000000, true, true])
  let text = ''
  const request = { model, system: 'S', messages: [{ role: 'user', content: 'Q' }], schema: answerSchema(['text']), effort: 'low', onText: piece => { text += piece } }
  assert.equal((await complete(connection, request)).stop, 'done')
  assert.equal(text, '{"message":"Hi","changes":[]}')
  const { headers, body } = requests.at(-1)
  assert.equal(headers.authorization, `Bearer ${KEY}`)
  assert.equal(body.output_config.effort, 'low')
  assert.equal(body.output_config.format.type, 'json_schema')
  assert.equal(body.system[0].cache_control.type, 'ephemeral')
  assert.deepEqual([body.max_tokens, body.messages], [128000, [{ role: 'user', content: [{ type: 'text', text: 'Q' }] }]])
  await complete(connection, { ...request, messages: [{ role: 'user', content: ['Talk', 'Q'] }] })
  assert.deepEqual(requests.at(-1).body.messages[0].content.map(part => part.cache_control?.type), ['ephemeral', undefined])
  for (const [reason, said] of [['refusal', 'declined'], ['max_tokens', 'cut'], ['schema_enforcement_failed', 'broken']]) { stop = reason; assert.equal((await complete(connection, request)).stop, said) }
  await assert.rejects(complete(connect({ kind: 'anthropic', address }), request), { code: 'key' })
})

const registry = loadRegistry('examples/showcase/slides.en.md')
const manifests = { layouts: manifestsOf(registry, 'layout'), themes: manifestsOf(registry, 'theme'), palettes: manifestsOf(registry, 'palette') }
const deck = parseSlides('---\ntheme: neue\n---\n\n---\n# Our gardn\n\nThe gardn is big. The gardn is green.\n\n---\n# Two\n')
const say = changes => JSON.stringify({ message: 'Done.', changes })
const fix = (find, replace, slide = 1) => ({ kind: 'text', slide, find, replace, why: '' })
// Answers in turn, as a service would, and keeps the requests.
const told = answers => { const asked = []; const send = async (request, { onText }) => { asked.push(request); const answer = answers.shift(); if (answer instanceof Error) throw answer; for (const piece of pieces(answer)) onText(piece); return { stop: 'done', model: 'm' } }; return { send, asked } }
const options = { deck, manifests, connection: { id: 'one' }, model: { id: 'm' }, scope: [0, 1], at: 0 }

test('what does not work goes back to the AI once', async () => {
  const { send, asked } = told([say([fix('# Our gardn', '# Our garden'), fix('gardn', 'garden')]), say([fix('The gardn is big', 'The garden is big')])])
  const review = new Review(deck, { manifests })
  const seen = []
  const { items, message } = await requestChanges(send, { ...options, review, task: 'spelling', onItem: item => seen.push(item) })
  assert.equal(message, 'Done.')
  assert.equal(asked.length, 2)
  assert.match(asked[1].messages[0].content.join('\n'), /occurs 3 times/)
  assert.deepEqual(items.map(item => review.state(item)), ['open', 'open'])
  assert.equal(seen.length, 3)
  assert.match(review.accept(deck, items).source, /# Our garden\n\nThe garden is big\. The gardn is green/)
})

test('what does not fit its slide goes back too', async () => {
  const slide = source => ({ kind: 'slide', slide: 2, source, why: '' })
  const { send, asked } = told([say([slide('# Long')]), say([slide('# Short')])])
  const review = new Review(deck, { manifests })
  const { items } = await requestChanges(send, { ...options, review, text: 'x', fits: async item => /Long/.test(item.change.source) ? ['the content is 90px taller than its place'] : [] })
  assert.match(asked[1].messages[0].content.join('\n'), /90px taller/)
  assert.equal(items[0].change.source, '# Short\n')
})

test('a model is tried in each form until one works', async () => {
  const works = say([fix('gardn', 'garden')])
  const refused = Object.assign(new Error('no'), { code: 'refused', status: 400, detail: 'response_format is not supported' })
  const first = told([refused, 'Sure! I fixed it.', works])
  assert.equal(await tryModel(first.send, options), 'plain')
  assert.deepEqual(first.asked.map(request => request.form), ['schema', 'json', 'plain'])
  assert.equal(await tryModel(told(['no', 'no', 'no']).send, options), null)
  await assert.rejects(tryModel(told([Object.assign(new Error('key'), { code: 'key', status: 401 })]).send, options), /key/)
})

test('the AI reads the whole talk, however small the request', async () => {
  const { send, asked } = told([say([]), say([])])
  const review = new Review(deck, { manifests })
  await requestChanges(send, { ...options, review, scope: [1], at: 1, text: 'shorter' })
  const [talk, question] = asked[0].messages[0].content
  assert.match(talk, /<slide number="1">\n# Our gardn[^]*<slide number="2">\n# Two/)
  assert.match(question, /about slide 2\./)
  // The same talk again, so that the service can keep it.
  await requestChanges(send, { ...options, review, scope: [0], at: 0, text: 'longer' })
  assert.equal(asked[1].messages[0].content[0], talk)
})

test('the server of mdeck edit uses keys and never shows one', async t => {
  const service = await serve(t, ({ path }, response) => path.endsWith('/models') ? json(response, { data: [{ id: 'm' }] }) : openaiAnswer(response, 'Hello'))
  const folder = mkdtempSync(resolve(tmpdir(), 'mdeck-ai-'))
  const store = createConnectionStore(resolve(folder, 'home/ai-connections.json'))
  writeFileSync(resolve(folder, 'slides.md'), '# A')
  const middleware = aiMiddleware(resolve(folder, 'slides.md'), { store })
  const server = createServer((request, response) => middleware(request, response, () => { response.statusCode = 404; response.end() }))
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  t.after(() => { server.closeAllConnections(); server.close() })
  const base = `http://127.0.0.1:${server.address().port}`
  const said = []
  const ask = async (path, { method = 'GET', body, headers = {} } = {}) => { const response = await fetch(`${base}/${path}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) }); const text = await response.text(); said.push(text); return { status: response.status, text } }
  const { connection } = JSON.parse((await ask('connections', { method: 'POST', body: { kind: 'openai', address: service.address, key: KEY } })).text)
  assert.equal(connection.hasKey, true)
  if (process.platform !== 'win32') assert.equal(statSync(store.file).mode & 0o777, 0o600)
  assert.match(readFileSync(store.file, 'utf8'), new RegExp(KEY))
  assert.deepEqual(JSON.parse((await ask(`models/${connection.id}`)).text).models.map(model => model.id), ['m'])
  const lines = (await ask('complete', { method: 'POST', body: { connection: connection.id, model: { id: 'm' }, form: 'plain', system: 's', messages: [] } })).text.trim().split('\n').map(JSON.parse)
  assert.equal(lines.map(line => line.text ?? '').join(''), 'Hello')
  assert.equal(lines.at(-1).done.stop, 'done')
  await ask('connections')
  assert.ok(!said.join('').includes(KEY))
  // Another site, and another address for the same key.
  assert.equal((await ask('connections', { headers: { Origin: 'https://evil.example' } })).status, 403)
  // A frame without an origin gets the script it runs, and nothing else.
  assert.equal((await ask('part.js', { headers: { Origin: 'null' } })).status, 200)
  assert.equal((await ask('connections', { headers: { Origin: 'null' } })).status, 403)
  await ask('connections', { method: 'POST', body: { id: connection.id, address: 'http://127.0.0.1:9' } })
  assert.equal(store.find(connection.id).key, undefined)
  assert.equal((await ask('parts/Curve', { method: 'PUT', body: { code: 'export default () => null' } })).status, 200)
  assert.equal((await ask('parts/Curve', { method: 'PUT', body: { code: 'export default () => 1' } })).status, 409)
  assert.equal((await ask('parts/..%2Fslides', { method: 'PUT', body: { code: 'x' } })).status, 400)
  assert.deepEqual(Object.keys(deckParts(resolve(folder, 'slides.md'))), ['Curve'])
  savePart(resolve(folder, 'slides.md'), 'Curve', { code: 'export default () => 1', replaces: true })
  await ask(`connections/${connection.id}`, { method: 'DELETE' })
  assert.deepEqual(store.read(), [])
})

test('the AI gets the works of the talk and can cite no others', async () => {
  const works = [{ id: 'doe2019', authors: ['Doe'], year: 2019, title: 'Beans  and soil', container: 'Garden Press' }, { id: 'smith2020', authors: ['Smith', 'Li', 'Roy', 'Kim'], year: 2020, title: 'Shade', container: '' }]
  const cited = parseSlides(`${deck.source}\nAs shown [@smith2020; @gone].\n`)
  const slide = source => ({ kind: 'slide', slide: 2, source, why: '' })
  const { send, asked } = told([say([slide('# Two\n\nBeans help [@doe2018], says @roe2017.')]), say([slide('# Two\n\nBeans help [@doe2019], see @garden and [@gone].')])])
  const review = new Review(cited, { manifests })
  const { items } = await requestChanges(send, { ...options, deck: cited, review, works, text: 'cite' })
  assert.match(asked[0].messages[0].content[0], /<sources>\n@smith2020: Smith et al\. 2020\. Shade\n@doe2019: Doe\. 2019\. Beans and soil\. Garden Press\n<\/sources>/)
  assert.match(asked[1].messages[0].content.join('\n'), /"@doe2018" is not one of the talk's sources/)
  assert.match(asked[1].messages[0].content.join('\n'), /"@roe2017" is not one/)
  assert.deepEqual(items[0].problems, [])
  // Unread reference files: nothing is said about them, and nothing refused.
  const other = told([say([slide('# Two\n\nBeans [@doe2018].')])])
  const { items: [item] } = await requestChanges(other.send, { ...options, review: new Review(deck, { manifests }), text: 'cite' })
  assert.deepEqual(item.problems, [])
  assert.doesNotMatch(other.asked[0].messages[0].content[0], /<sources>/)
})

test('what the AI is told to write is valid in a talk', async () => {
  const { instructions } = await import('../src/ai/instructions.js')
  const told = instructions({ deck, manifests })
  for (const tag of ['poll', 'scale', 'numeric', 'wordcloud', 'question', 'pinpoint']) assert.match(told, new RegExp(`<${tag} room=`), tag)
  const examples = [...told.matchAll(/<(?:poll|scale|numeric|wordcloud|question|pinpoint) [^<>]*\/>/g)].map(([tag]) => tag)
  const review = new Review(deck, { manifests })
  const from = review.begin(deck)
  for (const tag of examples.filter(tag => !tag.startsWith('<pinpoint'))) assert.deepEqual(review.add(from, { kind: 'new', after: 2, source: `# Q\n\n${tag}`, why: '' }).problems, [], tag)
  assert.deepEqual(review.add(from, { kind: 'new', after: 2, source: '# Run\n\n```python live editable\nprint(1)\n```', why: '' }).problems, [])
})
