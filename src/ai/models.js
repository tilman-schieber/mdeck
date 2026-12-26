// Which model does what. Small corrections go to a quick model, everything
// that needs thought to a strong one; both are picked from what the service
// offers, unless the person chose. The names decide where the service says
// nothing more; a name nobody knows is asked about once.

// Models that do not write text.
const OTHER_WORK = /embed|whisper|\btts\b|speech|transcri|audio|realtime|dall-?e|image|vision-preview|moderation|rerank|guard|\bocr\b|sora|veo|imagen|lyria|similarity|babbage|davinci|instruct-0914|computer-use|deep-research|-search\b|aqa/i
const QUICK = /haiku|mini(?!max)|nano|flash|\bsmall\b|lite\b|instant|\bfast\b|\btiny\b|ministral|[-:]([0-9]|1[0-4])(\.\d+)?b\b/i
const STRONG = /opus|sonnet|fable|gpt-[4-9]|\bo[1-9]\b|\bpro\b|\blarge\b|\bmax\b|\bplus\b|deepseek|reasoner|kimi|glm|minimax|grok|command|qwen|llama|mistral|mixtral|gemma|gemini|gpt-oss|[-:]([2-9]\d|\d{3})b\b/i

/** 'quick', 'strong', 'none' (it writes no text) or 'unknown'. */
export function roleOf(model, learned = {}) {
  if (learned[model.id]?.form === 'none') return 'none'
  if (learned[model.id]?.role) return learned[model.id].role
  if (model.writes === false || (OTHER_WORK.test(model.id) && model.writes !== true)) return 'none'
  // Ollama says how large a model is (billions of parameters).
  if (model.size) return model.size < 15 ? 'quick' : 'strong'
  const name = model.id.split('/').pop()
  if (QUICK.test(name)) return 'quick'
  return STRONG.test(name) ? 'strong' : 'unknown'
}

// claude-opus-5-6 → [5, 6]; a date in a name is not a version.
const versionOf = id => [...id.split('/').pop().replace(/\d{4}-\d{2}-\d{2}|\d{6,}/g, '').matchAll(/(?<![a-z\d])\d+(?:\.\d+)?(?!\d*b\b)|(?<=gpt-|\bo|qwen|gemma|llama|glm-|kimi-k)\d+(?:\.\d+)?/gi)].flatMap(([number]) => number.split('.').map(Number))
const compareVersions = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0); return 0 }

// The families worth more, first; within one, the newest. Not the dearest of
// a service (Fable, "pro"): those are for a person to choose.
const FAMILIES = {
  strong: [/opus/i, /gpt-\d[\d.]*$/i, /gemini.*pro/i, /sonnet/i, /gpt-[5-9]/i, /mistral-large/i, /deepseek/i, /grok/i, /qwen/i, /gpt-oss/i],
  quick: [/haiku/i, /gpt-[\d.]*-?mini/i, /gemini.*flash(?!.*lite)/i, /flash/i, /mini/i],
}
const familyOf = (id, role) => { const at = FAMILIES[role].findIndex(family => family.test(id)); return at < 0 ? 99 : at }
const unfinished = id => /preview|beta|exp\b|experimental|:free|latest$/i.test(id) ? 1 : 0

function best(models, role) {
  return [...models].sort((a, b) => (role === 'strong' && a.size && b.size ? b.size - a.size : 0)
    || familyOf(a.id, role) - familyOf(b.id, role) || unfinished(a.id) - unfinished(b.id)
    || compareVersions(versionOf(b.id), versionOf(a.id)) || (b.created ?? 0) - (a.created ?? 0) || a.id.length - b.id.length)[0] ?? null
}

/**
 * The model for `role` ('quick' or 'strong'): { model, chosen } where the
 * person chose it, { model } where mdeck did, { ask: [models] } where no name
 * says enough, or { none: true }.
 */
export function pickModel(connection, models, role) {
  const wanted = connection.models?.[role]
  // One that turned out to be of no use is no choice any more.
  if (wanted && connection.learned?.[wanted]?.form !== 'none') return { model: models.find(model => model.id === wanted) ?? { id: wanted }, chosen: true }
  const sorted = { quick: [], strong: [], unknown: [], none: [] }
  for (const model of models) sorted[roleOf(model, connection.learned)].push(model)
  const other = role === 'quick' ? 'strong' : 'quick'
  // A strong model can do small work; a quick one stands in when it is all there is.
  if (sorted[role].length) return { model: best(sorted[role], role) }
  if (role === 'strong' && sorted.unknown.length) return sorted.unknown.length === 1 ? { model: sorted.unknown[0] } : { ask: sorted.unknown }
  if (sorted[other].length) return { model: best(sorted[other], other) }
  if (sorted.unknown.length) return sorted.unknown.length === 1 ? { model: sorted.unknown[0] } : { ask: sorted.unknown }
  return { none: true }
}

// Names of models that read only text, where the service does not say.
const BLIND = /gpt-oss|gpt-3\.5|\bo[13]-mini/i
/** Whether a model reads pictures: true, false, or null where only trying tells. */
export const seesPictures = (model, learned = {}) => learned[model.id]?.sees ?? model.sees ?? (BLIND.test(model.id) ? false : null)

/**
 * As pickModel, for a request with a picture: a model that cannot read one is
 * passed over, also the person's own choice, which is `instead` then; `blind`
 * where no model of the service can.
 */
export function pickSeeing(connection, models, role) {
  const usual = pickModel(connection, models, role)
  if (usual.none || (usual.model && seesPictures(usual.model, connection.learned) !== false)) return usual
  const seeing = models.filter(model => seesPictures(model, connection.learned) !== false)
  const next = pickModel({ ...connection, models: {} }, seeing, role)
  if (next.none) return { blind: true }
  return { ...next, ...(usual.chosen ? { instead: usual.model.id } : {}) }
}

/** The models that write text, for a list to choose from: the quick and strong picks first. */
export function writingModels(connection, models) {
  const first = ['strong', 'quick'].map(role => pickModel({ ...connection, models: {} }, models, role).model?.id)
  return models.filter(model => roleOf(model, connection.learned) !== 'none')
    .sort((a, b) => (first.includes(b.id) - first.includes(a.id)) || a.id.localeCompare(b.id, 'en', { numeric: true }))
}

const SMALL_WORK = /\b(spell\w*|typos?|grammar|punctuation|capitali[sz]\w*|hyphen\w*|proofread|rechtschreib\w*|tippfehler\w*|grammatik\w*|kommas?|orthogra\w*|ortografía|fautes?)\b/i
const LARGE_WORK = /\b(new|add|create|layout|slides? (about|on|that)|interactive|rewrite|neue?n?|erstell\w*|interaktiv\w*|umschreib\w*)\b/i
/** Whether a request is small work ('quick') or not, from its task or its words. */
export const workOf = (task, text = '') => task === 'spelling' ? 'quick' : task !== 'free' ? 'strong' : SMALL_WORK.test(text) && !LARGE_WORK.test(text) ? 'quick' : 'strong'
