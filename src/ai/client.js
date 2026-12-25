// The AI connections as the page of `mdeck edit` reaches them: through its
// server (build/aiPlugin.js), which keeps the keys and sends the requests.
// The browser-only editor has browser/ai.js in its place, with the same calls.
import { AiError } from './providers.js'

const BASE = '/__mdeck/ai'

/** Where the keys are, for the person to read. */
export const keyPlace = 'in your home folder on this computer (.mdeck/ai-connections.json)'
/** Whether a local service needs a setting before this page may use it. */
export const needsOrigins = false

async function ask(path, { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch(`${BASE}/${path}`, { method, signal, headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  } catch (error) {
    if (signal?.aborted) throw new AiError('stopped', 'Stopped.')
    throw new AiError('unreachable', 'mdeck edit is not running any more. Start it again to go on.')
  }
  if (response.ok) return response
  const said = await response.json().catch(() => ({}))
  if (said.ai && response.status === 502) throw new AiError(said.ai.code, said.ai.message, said.ai)
  throw new Error(said.error ?? response.statusText)
}

export const loadConnections = async () => (await (await ask('connections')).json()).connections
export const saveConnection = async connection => (await (await ask('connections', { method: 'POST', body: connection })).json()).connection
export const removeConnection = async id => { await ask(`connections/${encodeURIComponent(id)}`, { method: 'DELETE' }) }
export const loadModels = async (id, { signal } = {}) => (await (await ask(`models/${encodeURIComponent(id)}`, { signal })).json()).models

/** One request (providers.js); `request.connection` is a connection's id. */
export async function sendRequest(request, { onText = () => {}, signal } = {}) {
  const response = await ask('complete', { method: 'POST', body: request, signal })
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      const lines = (rest + value).split('\n')
      rest = lines.pop()
      for (const line of lines) {
        const { text, done: result, error } = JSON.parse(line)
        if (text !== undefined) onText(text)
        if (error) throw new AiError(error.code, error.message, error)
        if (result) return result
      }
    }
  } catch (error) {
    if (signal?.aborted) throw new AiError('stopped', 'Stopped.')
    throw error
  }
  throw new AiError('unreachable', 'The answer broke off.')
}

/** The deck's own interactive parts, { Name: code }, and one that was accepted. */
export const loadParts = async () => (await (await ask('parts')).json()).parts
export const savePart = async (name, code, { replaces = false } = {}) => { await ask(`parts/${encodeURIComponent(name)}`, { method: 'PUT', body: { code, replaces } }) }
