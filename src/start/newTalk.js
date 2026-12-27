// A new talk's text and name, and the example talks that come with mdeck; for
// the start page and the browser editor. Without files.
import { outlineMarkdown, readOutline } from '../core/outlineSlides.js'
import { manifestsOf } from '../extensions/discover.js'
import { DEFAULT_LAYOUTS } from '../core/layoutOrder.js'
import { newDeckText } from '../cli/newDeck.js'

export const EXAMPLES = [
  { id: 'blue-sky', title: 'Why is the sky blue?', description: 'A talk for any audience, in three chapters: pictures, a drawing that builds up, charts, key figures, a timeline, a formula and a poll.', file: 'slides.md' },
  { id: 'project-update', title: 'Project update', description: 'A short talk that shows numbers: key figures, five kinds of charts, a table and a plan.', file: 'slides.md' },
  { id: 'python', title: 'Python lesson', description: 'A lesson with code to run, points shown one by one and notes on every slide.', file: 'slides.en.md' },
  { id: 'showcase', title: 'Tour of mdeck', description: 'What mdeck can do: each slide shows the text beside what it becomes.', file: 'slides.en.md' },
]

// A file name from a title: "Enzymkinetik für Anfänger" becomes enzymkinetik-fur-anfanger.
export function fileNameFor(title, fallback = 'talk') {
  return title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || fallback
}

// With an `outline`, its slides follow the title slide in place of the
// examples, and without a `title` the outline's, or its first slide's, is the
// talk's. Returns { title, text }.
export function newTalk({ title: given = '', author = '', outline = '' }, registry) {
  const read = readOutline(outline)
  const title = given || read.title || read.slides.find(slide => slide.title)?.title
  if (!title) throw Object.assign(new Error('Give the talk a title'), { status: 400 })
  // The outline's own title, when another one was given, is not lost.
  const slides = outlineMarkdown({ ...read, title: read.title === title ? null : read.title }, { titleLayout: 'chapter' })
  const manifests = manifestsOf(registry, 'layout')
  // Beside someone's own slides, the title slide has no example subtitle.
  const layouts = slides.length ? [{ id: 'title', starter: ':::meta\nlayout: title\n:::\n# \n' }] : DEFAULT_LAYOUTS.map(id => manifests[id]).filter(Boolean)
  return { title, text: newDeckText({ theme: 'neue', title, author, layouts, slides }) }
}
