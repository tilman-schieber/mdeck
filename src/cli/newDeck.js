// The text of a new deck, for `mdeck new` and the start page.

// The order starting layouts are offered in; a deck's own layouts follow.
const ORDER = ['title', 'generic', 'image-text', 'focus', 'split', 'chapter', 'full-bleed-image']
// Those a new deck starts with: the first of them.
export const DEFAULT_LAYOUTS = ORDER.slice(0, 4)

export function orderLayouts(manifests) {
  const rank = manifest => ORDER.includes(manifest.id) ? ORDER.indexOf(manifest.id) : ORDER.length
  return [...manifests].sort((a, b) => rank(a) - rank(b))
}

const quoted = value => JSON.stringify(String(value))

// `layouts` are layout manifests, whose starter texts become the slides; the
// title slide says the talk's title. What is left out of `meta` is not written.
export function newDeckText({ theme, palette = '', title, author = '', organization = '', layouts, width = 1920, height = 1080, date = new Date().toISOString().slice(0, 10) }) {
  const slides = layouts.map(({ id, starter }) => id === 'title' ? starter.replace(/^# .*$/m, () => `# ${title}`) : starter)
  return [
    '---',
    `theme: ${theme}`,
    ...(palette ? [`palette: ${palette}`] : []),
    'meta:',
    `  title: ${quoted(title)}`,
    ...(author ? [`  author: ${quoted(author)}`] : []),
    ...(organization ? [`  organization: ${quoted(organization)}`] : []),
    `  date: ${quoted(date)}`,
    '  # logo: ./img/logo.png',
    `width: ${width}`,
    `height: ${height}`,
    '---',
    '',
    ...slides.flatMap(starter => [`---\n${starter.trimEnd()}\n`]),
  ].join('\n')
}
