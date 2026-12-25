// Layouts made of areas: every part of the slide has a place of its own,
// anywhere on it, and nothing but data says so ([[areas]] in extension.toml).
// The editor's layout page writes them (editor/components/LayoutStudio.jsx),
// AreaLayout.jsx draws them. Used in Node and in the browser.

// title and text: the slide's own text, its first heading and the rest.
// slot: another text of the slide; picture: the same, filled by its picture.
// words, image and box: the layout's own, the same on every slide.
export const AREA_KINDS = ['title', 'text', 'slot', 'picture', 'words', 'image', 'box']
export const isFixed = area => ['words', 'image', 'box'].includes(area.kind)
export const isNamed = area => ['slot', 'picture'].includes(area.kind)
export const AREA_COLORS = ['bg', 'surface', 'ink', 'ink-soft', 'muted', 'rule', 'accent', 'accent-2', 'accent-3', 'on-accent']

const NAME_RE = /^[a-z][a-z0-9-]*$/
const HOLDS_TEXT = ['title', 'text', 'slot', 'words']
// setting → { kinds it is for, what is wrong with a value }
const oneOf = (...choices) => value => choices.includes(value) ? null : `must be one of: ${choices.join(', ')}`
const between = (low, high) => value => typeof value === 'number' && value >= low && value <= high ? null : `must be a number from ${low} to ${high}`
const text = value => typeof value === 'string' ? null : 'must be text'
const SETTINGS = {
  name: { kinds: ['slot', 'picture'], check: value => typeof value === 'string' && NAME_RE.test(value) && value !== 'body' ? null : 'must use lowercase letters, digits and hyphens, start with a letter, and not be "body"' },
  label: { check: text },
  x: { check: between(0, 100) }, y: { check: between(0, 100) }, width: { check: between(0, 100) }, height: { check: between(0, 100) },
  align: { kinds: HOLDS_TEXT, check: oneOf('left', 'center', 'right') },
  valign: { kinds: HOLDS_TEXT, check: oneOf('top', 'middle', 'bottom') },
  size: { kinds: HOLDS_TEXT, check: between(20, 500) },
  color: { kinds: HOLDS_TEXT, check: oneOf(...AREA_COLORS) },
  background: { check: oneOf(...AREA_COLORS) },
  opacity: { check: between(0, 100) },
  padding: { check: between(0, 400) },
  radius: { check: between(0, 1000) },
  fit: { kinds: ['picture', 'image'], check: oneOf('cover', 'contain') },
  bold: { kinds: ['words'], check: value => typeof value === 'boolean' ? null : 'must be true or false' },
  text: { kinds: ['words'], check: text },
  src: { kinds: ['image'], check: text },
  alt: { kinds: ['image'], check: text },
}
export const settingFits = (key, kind) => key === 'kind' || (Object.hasOwn(SETTINGS, key) && (SETTINGS[key].kinds?.includes(kind) ?? true))

/** The areas of a manifest, checked; `fail(message, path)` throws. */
export function validateAreas(list, fail) {
  if (!Array.isArray(list) || !list.length) fail('must be a list of areas: [[areas]] with kind, x, y, width and height', 'areas')
  const seen = new Set()
  return list.map((area, index) => {
    const path = `areas[${index}]`
    if (area === null || typeof area !== 'object' || Array.isArray(area)) fail('must be a table', path)
    if (!AREA_KINDS.includes(area.kind)) fail(`kind must be one of: ${AREA_KINDS.join(', ')}`, `${path}.kind`)
    const normal = { kind: area.kind }
    for (const [key, value] of Object.entries(area)) {
      if (key === 'kind') continue
      if (!settingFits(key, area.kind)) fail(`not a setting of a ${area.kind} area`, `${path}.${key}`)
      const problem = SETTINGS[key].check(value)
      if (problem) fail(problem, `${path}.${key}`)
      normal[key] = value
    }
    for (const key of ['x', 'y', 'width', 'height']) if (normal[key] === undefined) fail('is required, in percent of the slide', `${path}.${key}`)
    if (isNamed(area) && !normal.name) fail('is required: slides fill the area with :::slot name', `${path}.name`)
    const id = isNamed(area) ? `name ${normal.name}` : isFixed(area) ? null : area.kind
    if (id && seen.has(id)) fail(isNamed(area) ? `"${normal.name}" is the name of another area` : `a layout has one ${area.kind} area`, isNamed(area) ? `${path}.name` : path)
    seen.add(id)
    return normal
  })
}

/** What a slide with these areas can fill, as every layout's regions say it. */
export function regionsOf(areas) {
  const own = areas.filter(area => ['title', 'text'].includes(area.kind)).map(area => area.kind)
  return {
    body: { description: own.length === 2 ? 'Heading and text' : own[0] === 'title' ? 'Heading' : 'Text' },
    ...Object.fromEntries(areas.filter(isNamed).map(area => [area.name, { description: labelOf(area), ...(area.kind === 'picture' ? { picture: true } : {}) }])),
  }
}

const KIND_LABELS = { title: 'Title', text: 'Text', slot: 'Text', picture: 'Picture', words: 'Fixed text', image: 'Fixed picture', box: 'Box' }
export const labelOf = area => area.label?.trim() || (isNamed(area) && area.name ? area.name[0].toUpperCase() + area.name.slice(1).replace(/-/g, ' ') : KIND_LABELS[area.kind])

const SAMPLE_PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice"><rect width="160" height="90" fill="#8fa3b8"/><circle cx="118" cy="26" r="10" fill="#e8edf2"/><path d="M0 90 48 38l30 30 22-20 60 42z" fill="#5d7389"/></svg>').replace(/\(/g, '%28').replace(/\)/g, '%29')}`

/**
 * A slide of this layout: with example text in every area, or (`empty`) with
 * nothing but the areas, which the editor shows as places to fill.
 */
export function areaStarter({ id, areas }, { empty = false } = {}) {
  const has = kind => areas.some(area => area.kind === kind)
  const parts = [`:::meta\nlayout: ${id}\n:::`]
  if (!empty && has('title')) parts.push('# Heading')
  if (!empty && has('text')) parts.push('- First point\n- Second point')
  for (const area of areas.filter(isNamed)) parts.push(`:::slot ${area.name}\n${empty ? '' : `${area.kind === 'picture' ? `![Example picture](${SAMPLE_PICTURE})` : labelOf(area)}\n`}:::`)
  return parts.join('\n\n') + '\n'
}
