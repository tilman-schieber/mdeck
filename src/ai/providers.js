// Speaks to the AI services: which models there are, and one request whose
// answer arrives in pieces. Runs in the server of `mdeck edit` and in the
// page of the browser-only editor. Anthropic's goes through its own SDK;
// Ollama is spoken to in its own way, because in the way of OpenAI it keeps
// to a context of 4,096 tokens, too few for a deck.
import { isLocal } from './connections.js'

/** What went wrong at a service, in words for the person; `code` for the code. */
export class AiError extends Error {
  constructor(code, message, { status = null, detail = '' } = {}) { super(message); this.code = code; this.status = status; this.detail = detail }
}

// A message's content is a text, or a list of texts of which the first stays
// the same. A picture among them is { picture: { type, data } }, in base64.
const partsOf = content => [content].flat()
const textIn = content => partsOf(content).filter(part => typeof part === 'string').join('\n\n')
const picturesIn = content => partsOf(content).flatMap(part => part.picture ?? [])

const secretsOut = (text, key) => key ? String(text).replaceAll(key, '…') : String(text)
function errorFor(connection, status, detail = '') {
  const said = secretsOut(detail, connection.key).slice(0, 400)
  const name = connection.name
  if (status === 401 || (status === 403 && /key|auth|credential/i.test(said))) return new AiError('key', connection.key ? `${name} did not accept the key.` : `${name} needs a key.`, { status, detail: said })
  if (status === 402 || /insufficient_quota|credit balance|billing/i.test(said)) return new AiError('credit', `The account at ${name} has no credit left.`, { status, detail: said })
  if (status === 404) return new AiError('missing', `${name} does not have this model or address.`, { status, detail: said })
  if (status === 429) return new AiError('busy', `${name} is getting too many requests from this account. Try again in a minute.`, { status, detail: said })
  if (status === 413 || /context.{0,12}(length|window)|too long|maximum context/i.test(said)) return new AiError('long', 'The request is too long for this model. Choose a model that can read more.', { status, detail: said })
  if (status >= 500) return new AiError('down', `${name} has a problem at the moment. Try again in a minute.`, { status, detail: said })
  return new AiError('refused', `${name} did not accept the request${said ? `: ${said}` : '.'}`, { status, detail: said })
}
function unreachable(connection, error) {
  if (error?.name === 'AbortError' || error?.name === 'APIUserAbortError') return new AiError('stopped', 'Stopped.')
  if (error instanceof AiError) return error
  const inPage = typeof document !== 'undefined'
  const local = isLocal(connection.address)
  const hint = connection.kind === 'ollama' && inPage && !isLocal(location.origin) ? ` Ollama only answers websites that its setting OLLAMA_ORIGINS names: ${location.origin}` : local ? ' Is it running?' : inPage ? ' The service may not allow requests from a web page.' : ''
  return new AiError('unreachable', `${connection.name} could not be reached at ${connection.address}.${hint}`, { detail: secretsOut(error?.message ?? error, connection.key) })
}

// Chrome asks the person before a page on the web reaches a program on their
// computer, and wants to be told that it does.
const toLocal = (connection, options) => typeof document !== 'undefined' && isLocal(connection.address) && location.protocol === 'https:' ? { ...options, targetAddressSpace: 'loopback' } : options

async function call(connection, path, { body, headers = {}, signal, fetch = globalThis.fetch } = {}) {
  let response
  try {
    response = await fetch(connection.address + path, toLocal(connection, {
      method: body ? 'POST' : 'GET', signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      // A redirect could carry the key to another address.
      redirect: 'error',
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(connection.key ? { Authorization: `Bearer ${connection.key}` } : {}), ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }))
  } catch (error) { throw unreachable(connection, error) }
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    let said = text
    try { const answer = JSON.parse(text); said = answer.error?.message ?? answer.error ?? answer.message ?? text } catch {}
    throw errorFor(connection, response.status, typeof said === 'string' ? said : JSON.stringify(said))
  }
  return response
}
const answer = async (connection, response) => { try { return await response.json() } catch { throw new AiError('refused', `${connection.name} gave an answer that is not from an AI service. Check the address.`) } }

// The lines of a response as they arrive.
async function* linesOf(connection, response) {
  const decoder = new TextDecoder()
  let rest = ''
  try {
    for (const reader = response.body.getReader(); ;) {
      const { value, done } = await reader.read()
      rest += done ? decoder.decode() : decoder.decode(value, { stream: true })
      const lines = rest.split(/\r?\n/)
      rest = done ? '' : lines.pop()
      yield* lines
      if (done) return
    }
  } catch (error) { throw unreachable(connection, error) }
}

// ─── Anthropic ────────────────────────────────────────────────────────────

async function anthropicClient(connection, fetch) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  // The key is the person's own, in their own browser: what the SDK's
  // warning about browsers is for does not arise.
  return new Anthropic({ apiKey: connection.key ?? null, authToken: null, baseURL: connection.address, dangerouslyAllowBrowser: true, maxRetries: 2, ...(fetch ? { fetch } : {}) })
}
const fromSdk = (connection, error) => typeof error?.status === 'number' ? errorFor(connection, error.status, error.error?.error?.message ?? error.message) : unreachable(connection, error)

// Where a model declines a request, Anthropic can pass it on to another one.
const PASSES_ON = /^claude-(fable-5(-[12])?|opus-5(-[56])?|sonnet-5-[56])$/

const anthropic = {
  async models(connection, { signal, fetch }) {
    if (!connection.key) throw errorFor(connection, 401)
    try {
      const client = await anthropicClient(connection, fetch)
      const list = []
      for await (const model of client.models.list({ limit: 100 }, { signal })) {
        list.push({
          id: model.id, name: model.display_name, context: model.max_input_tokens ?? null, output: model.max_tokens ?? null, created: Date.parse(model.created_at) || 0, writes: true,
          sees: model.capabilities?.image_input?.supported ?? null, schema: model.capabilities?.structured_outputs?.supported ?? null, effort: model.capabilities?.effort?.supported ?? null,
        })
      }
      return list
    } catch (error) { throw fromSdk(connection, error) }
  },
  async complete(connection, { model, system, messages, schema, form, effort, onText, signal, fetch }) {
    if (!connection.key) throw errorFor(connection, 401)
    const config = { ...(form === 'schema' ? { format: { type: 'json_schema', schema } } : {}), ...(effort && model.effort !== false ? { effort } : {}) }
    try {
      const client = await anthropicClient(connection, fetch)
      const stream = client.beta.messages.stream({
        model: model.id, max_tokens: model.output ?? 64000,
        // The instructions are the same from request to request; read again they cost a twentieth.
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        // So is the talk, the first part of a message, when changes go back or the next request comes.
        messages: messages.map(({ role, content }) => ({ role, content: partsOf(content).map((text, i, all) => text.picture ? { type: 'image', source: { type: 'base64', media_type: text.picture.type, data: text.picture.data } } : ({ type: 'text', text, ...(i === 0 && all.length > 1 ? { cache_control: { type: 'ephemeral' } } : {}) })) })),
        ...(Object.keys(config).length ? { output_config: config } : {}),
        ...(PASSES_ON.test(model.id) && connection.address === 'https://api.anthropic.com' ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
      }, { signal })
      stream.on('text', onText)
      const message = await stream.finalMessage()
      const stop = { end_turn: 'done', stop_sequence: 'done', max_tokens: 'cut', model_context_window_exceeded: 'cut', refusal: 'declined', schema_enforcement_failed: 'broken' }[message.stop_reason] ?? 'done'
      return { stop, model: message.model, tokens: { in: message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0), out: message.usage.output_tokens } }
    } catch (error) { throw fromSdk(connection, error) }
  },
}

// ─── OpenAI's format ──────────────────────────────────────────────────────

const FORMATS = {
  schema: schema => ({ response_format: { type: 'json_schema', json_schema: { name: 'changes', strict: true, schema } } }),
  json: () => ({ response_format: { type: 'json_object' } }),
  plain: () => ({}),
}
const openaiMessage = ({ role, content }) => {
  const pictures = picturesIn(content)
  return { role, content: pictures.length ? [{ type: 'text', text: textIn(content) }, ...pictures.map(({ type, data }) => ({ type: 'image_url', image_url: { url: `data:${type};base64,${data}` } }))] : textIn(content) }
}
const openai = {
  async models(connection, options) {
    const { data, models } = await answer(connection, await call(connection, '/models', options))
    const list = data ?? models
    if (!Array.isArray(list)) throw new AiError('refused', `${connection.name} gave no list of models. Check the address; for many services it ends in /v1.`)
    return list.filter(model => typeof model?.id === 'string').map(model => ({
      id: model.id, name: model.name ?? model.id, created: (model.created ?? 0) * 1000,
      context: model.context_length ?? model.context_window ?? model.max_context_length ?? null, output: model.top_provider?.max_completion_tokens ?? null,
      // OpenRouter says what goes in and out; others only have names.
      writes: model.architecture?.output_modalities ? model.architecture.output_modalities.includes('text') && !model.architecture.output_modalities.includes('image') : null,
      sees: model.architecture?.input_modalities?.includes('image') ?? null,
      schema: model.supported_parameters ? model.supported_parameters.includes('structured_outputs') : null,
    }))
  },
  async complete(connection, { model, system, messages, schema, form, onText, signal, fetch }) {
    const response = await call(connection, '/chat/completions', { signal, fetch, headers: { Accept: 'text/event-stream' }, body: { model: model.id, stream: true, messages: [{ role: 'system', content: system }, ...messages.map(openaiMessage)], ...FORMATS[form](schema) } })
    let stop = null, served = model.id, usage = null
    if (/json/.test(response.headers.get('content-type') ?? '')) {
      // A service that does not send pieces.
      const { choices, usage: used } = await answer(connection, response)
      onText(choices?.[0]?.message?.content ?? '')
      stop = choices?.[0]?.finish_reason ?? 'stop'; usage = used
    } else {
      for await (const line of linesOf(connection, response)) {
        if (!line.startsWith('data:')) continue
        const text = line.slice(5).trim()
        if (text === '[DONE]') { stop ??= 'stop'; break }
        let piece
        try { piece = JSON.parse(text) } catch { continue }
        if (piece.error) throw errorFor(connection, Number(piece.error.code) || 500, piece.error.message)
        const [choice] = piece.choices ?? []
        if (choice?.delta?.content) onText(choice.delta.content)
        if (choice?.delta?.refusal) stop = 'content_filter'
        stop = stop === 'content_filter' ? stop : choice?.finish_reason ?? stop
        served = piece.model ?? served; usage = piece.usage ?? usage
      }
    }
    // Without a last word the connection broke off.
    return { stop: { stop: 'done', length: 'cut', content_filter: 'declined' }[stop] ?? (stop ? 'done' : 'cut'), model: served, tokens: usage ? { in: usage.prompt_tokens, out: usage.completion_tokens } : null }
  },
}

// ─── Ollama ───────────────────────────────────────────────────────────────

const billions = text => { const [, number, unit] = /([\d.]+)\s*([BM])/i.exec(text ?? '') ?? []; return number ? Number(number) / (unit.toUpperCase() === 'M' ? 1000 : 1) : null }
// The room for a request, in steps: another size makes Ollama load the model again.
export function roomFor(letters, most) {
  const needed = Math.ceil(letters / 3) + 16000
  return Math.min(most || Infinity, Math.max(8192, Math.ceil(needed / 8192) * 8192))
}
const ollamaMessage = ({ role, content }) => { const pictures = picturesIn(content); return { role, content: textIn(content), ...(pictures.length ? { images: pictures.map(({ data }) => data) } : {}) } }
// What a picture takes of the room, in letters.
const PICTURE_ROOM = 6000
const ollama = {
  async models(connection, options) {
    const { models } = await answer(connection, await call(connection, '/api/tags', options))
    if (!Array.isArray(models)) throw new AiError('refused', `${connection.name} gave no list of models. Check the address.`)
    return Promise.all(models.map(async ({ name, modified_at: at, details }) => {
      let shown = {}
      try { shown = await answer(connection, await call(connection, '/api/show', { ...options, body: { model: name } })) } catch (error) { if (error.code === 'stopped') throw error }
      const context = Object.entries(shown.model_info ?? {}).find(([key]) => key.endsWith('.context_length'))?.[1] ?? null
      return { id: name, name, created: Date.parse(at) || 0, context, output: null, size: billions(shown.details?.parameter_size ?? details?.parameter_size), writes: shown.capabilities ? shown.capabilities.includes('completion') : null, sees: shown.capabilities ? shown.capabilities.includes('vision') : null, schema: true }
    }))
  },
  async complete(connection, { model, system, messages, schema, form, onText, signal, fetch }) {
    const letters = system.length + messages.reduce((sum, message) => sum + textIn(message.content).length + picturesIn(message.content).length * PICTURE_ROOM, 0)
    const room = roomFor(letters, model.context)
    if (letters / 3 > room) throw new AiError('long', 'The request is too long for this model. Choose a model that can read more.')
    const response = await call(connection, '/api/chat', { signal, fetch, body: { model: model.id, stream: true, messages: [{ role: 'system', content: system }, ...messages.map(ollamaMessage)], options: { num_ctx: room }, ...(form === 'schema' ? { format: schema } : form === 'json' ? { format: 'json' } : {}) } })
    let last = null
    for await (const line of linesOf(connection, response)) {
      if (!line.trim()) continue
      let piece
      try { piece = JSON.parse(line) } catch { continue }
      if (piece.error) throw errorFor(connection, 500, piece.error)
      if (piece.message?.content) onText(piece.message.content)
      if (piece.done) last = piece
    }
    return { stop: last && last.done_reason !== 'length' ? 'done' : 'cut', model: model.id, tokens: last ? { in: last.prompt_eval_count ?? 0, out: last.eval_count ?? 0 } : null }
  },
}

const PROVIDERS = { anthropic, openai, ollama }

/** The models of a connection: { id, name, context, output, size, writes, sees, schema … }, null where unknown. */
export const listModels = (connection, options = {}) => PROVIDERS[connection.kind].models(connection, options)

/**
 * One request. `model` is one of listModels, `form` how the answer is asked
 * for ('schema', 'json' or 'plain'), `onText` gets it in pieces. Resolves to
 * { stop, model, tokens }: `stop` is 'done', 'cut' (it ended early),
 * 'declined' or 'broken' (not in the form asked for).
 */
export const complete = (connection, request) => PROVIDERS[connection.kind].complete(connection, { form: 'schema', onText: () => {}, ...request })
