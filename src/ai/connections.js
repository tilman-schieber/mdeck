// The connections to AI services a person has saved: where requests go, with
// which key. `mdeck edit` keeps them in a file of the person's home folder
// (build/aiPlugin.js), the browser-only editor in its local storage
// (browser/ai.js); this says what one is, for both.

// `kind` is how a service is spoken to (providers.js); `local` services run
// on the person's own computer and need no key.
export const PRESETS = [
  { id: 'anthropic', kind: 'anthropic', name: 'Anthropic', address: 'https://api.anthropic.com', keys: 'https://platform.claude.com/settings/keys' },
  { id: 'openai', kind: 'openai', name: 'OpenAI', address: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys' },
  { id: 'openrouter', kind: 'openai', name: 'OpenRouter', address: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/settings/keys' },
  { id: 'ollama', kind: 'ollama', name: 'Ollama', address: 'http://localhost:11434', local: true },
  { id: 'lmstudio', kind: 'openai', name: 'LM Studio', address: 'http://localhost:1234/v1', local: true },
  { id: 'other', kind: 'openai', name: 'Another service', address: '', other: true },
]
export const presetOf = id => PRESETS.find(preset => preset.id === id) ?? null
const KINDS = new Set(PRESETS.map(preset => preset.kind))

const LOCAL = /^(localhost|127(\.\d+){3}|\[::1\]|.*\.localhost)$/i
export const isLocal = address => { try { return LOCAL.test(new URL(address).hostname) } catch { return false } }

const fail = message => { throw Object.assign(new Error(message), { status: 400 }) }

/** The address as requests use it: whole, without a slash or a call's own path at the end. */
export function cleanAddress(value) {
  let text = String(value ?? '').trim()
  if (!text) fail('Enter the address of the service')
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `${/^(localhost|127\.|\[::1\])/i.test(text) ? 'http' : 'https'}://${text}`
  let url
  try { url = new URL(text) } catch { fail(`“${value}” is not an address`) }
  if (!['http:', 'https:'].includes(url.protocol)) fail('The address must start with https:// or http://')
  if (url.username || url.password) fail('Put the key in its own field, not in the address')
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '').replace(/\/(chat\/completions|models|v1\/messages|api\/(chat|tags))$/, '')
}

const words = (value, limit) => String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, limit)
// Browsers have randomUUID only on https and localhost.
const randomId = () => globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
const MODEL_ROLES = ['quick', 'strong']

/**
 * A connection as it is saved, from what a person entered and what was saved
 * before. A key belongs to its address: at another address it is dropped, so
 * nothing that can change a connection can have its key sent elsewhere.
 */
export function savedConnection(given, before = null, { newId = randomId } = {}) {
  const preset = presetOf(given.preset ?? before?.preset)
  const kind = given.kind ?? before?.kind ?? preset?.kind ?? 'openai'
  if (!KINDS.has(kind)) fail('This kind of connection is not known')
  const address = cleanAddress(given.address ?? before?.address ?? preset?.address)
  const same = before && before.address === address && before.kind === kind
  const key = typeof given.key === 'string' ? given.key.trim() : same ? before.key ?? '' : ''
  if (/[^\x21-\x7e]/.test(key)) fail('The key has a character that no key has. Copy it again.')
  if (key && address.startsWith('http://') && !isLocal(address)) fail('A key is only sent over https://')
  const models = { ...(same ? before.models : {}), ...(given.models ?? {}) }
  return {
    id: before?.id ?? newId(), preset: preset?.id ?? 'other', kind, address,
    name: words(given.name ?? before?.name, 60) || (preset?.other ? '' : preset?.name) || new URL(address).host,
    ...(key ? { key } : {}),
    // The person's own choice for small and for larger work; none is automatic.
    models: Object.fromEntries(MODEL_ROLES.filter(role => models[role]).map(role => [role, words(models[role], 200)])),
    // How each model was found to answer (models.js), and which are strong where names say nothing, or cannot read pictures.
    learned: { ...(same ? before.learned : {}), ...cleanLearned(given.learned) },
  }
}

export const FORMS = ['schema', 'json', 'plain']
const cleanLearned = learned => Object.fromEntries(Object.entries(learned ?? {}).slice(0, 200).map(([model, { form, role, sees } = {}]) =>
  [words(model, 200), { ...(FORMS.includes(form) || form === 'none' ? { form } : {}), ...(MODEL_ROLES.includes(role) ? { role } : {}), ...(typeof sees === 'boolean' ? { sees } : {}) }]))

/** What the page may know of a connection: that it has a key, not which. */
export function shownConnection({ key, ...connection }) { return { ...connection, hasKey: !!key } }

/** The saved connections with one added or changed. */
export function withConnection(list, given, options) {
  const before = list.find(connection => connection.id === given.id) ?? null
  if (given.id && !before) fail('This connection is no longer there')
  const saved = savedConnection(given, before, options)
  return { saved, list: before ? list.map(connection => connection === before ? saved : connection) : [...list, saved] }
}
