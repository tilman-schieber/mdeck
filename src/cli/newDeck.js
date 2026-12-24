// The text of a new deck, for `mdeck new` and the start page.

const quoted = value => JSON.stringify(String(value))

// `layouts` are layout manifests, whose starter texts become the slides; the
// title slide says the talk's title. `slides`, each slide's Markdown, follow
// them. What is left out of `meta` is not written.
export function newDeckText({ theme, palette = '', title, author = '', organization = '', layouts, slides: more = [], width = 1920, height = 1080, date = new Date().toISOString().slice(0, 10) }) {
  const slides = [...layouts.map(({ id, starter }) => id === 'title' ? starter.replace(/^# .*$/m, () => `# ${title}`) : starter), ...more]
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
