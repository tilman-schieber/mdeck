// What the start page works with: the talks in a folder, the example talks
// that come with mdeck, and making a new talk or a copy of an example.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, relative, resolve, sep } from 'node:path'
import { parseSlides } from '../core/parseSlides.js'
import { outlineMarkdown, readOutline } from '../core/outlineSlides.js'
import { slideTitle } from '../core/outline.js'
import { manifestsOf } from '../extensions/discover.js'
import { DEFAULT_LAYOUTS } from '../core/layoutOrder.js'
import { newDeckText } from '../cli/newDeck.js'
import { frameworkRoot } from '../paths.js'

export const EXAMPLES = [
  { id: 'project-update', title: 'Project update', description: 'A short talk for a team: figures, a chart, a plan and a poll.', file: 'slides.md' },
  { id: 'python', title: 'Python lesson', description: 'A lesson with code to run, points shown one by one and notes on every slide.', file: 'slides.en.md' },
  { id: 'showcase', title: 'Tour of mdeck', description: 'What mdeck can do: each slide shows the text beside what it becomes.', file: 'slides.en.md' },
]

const NOT_TALKS = /^(readme|changelog|contributing|license|claude|agents|skill)\b/i
const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', 'extensions', 'img'])
const MAX_TALKS = 50
const MAX_BYTES = 2 * 1024 * 1024

function talkIn(folder, file) {
  try {
    const stat = statSync(file)
    if (!stat.isFile() || stat.size > MAX_BYTES) return null
    const deck = parseSlides(readFileSync(file, 'utf8'))
    const isTalk = deck.deckConfig.theme || deck.deckConfig.meta || deck.slides.length > 1
    if (!isTalk || !deck.slides.length) return null
    return { file: relative(folder, file).split(sep).join('/'), title: String(deck.deckConfig.meta?.title ?? slideTitle(deck.slides[0], 0, null)), slides: deck.slides.length, modified: stat.mtimeMs }
  } catch { return null }
}

const entriesOf = dir => { try { return readdirSync(dir, { withFileTypes: true }) } catch { return [] } }

// The talks in `folder` and the folders in it, newest first. In the home
// folder only its own files: looking into Documents or Desktop makes macOS
// ask for permission.
export function talksIn(folder) {
  const filesOf = dir => entriesOf(dir).filter(entry => /\.md$/i.test(entry.name) && !NOT_TALKS.test(entry.name)).map(entry => resolve(dir, entry.name))
  const folders = resolve(folder) === homedir() ? [] : entriesOf(folder).filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED_FOLDERS.has(entry.name))
  return [...filesOf(folder), ...folders.flatMap(entry => filesOf(resolve(folder, entry.name)))]
    .map(file => talkIn(folder, file)).filter(Boolean)
    .sort((a, b) => b.modified - a.modified).slice(0, MAX_TALKS)
}

// A file name from a title: "Enzymkinetik für Anfänger" becomes enzymkinetik-fur-anfanger.
export function fileNameFor(title, fallback = 'talk') {
  return title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || fallback
}

// A folder in `folder` that does not exist yet: name, name-2, name-3 …
export function freeFolder(folder, name) {
  for (let n = 1; ; n++) {
    const dir = resolve(folder, n === 1 ? name : `${name}-${n}`)
    if (!existsSync(dir)) return dir
  }
}

// Makes a new talk in a folder of its own, where its pictures go too.
// With an `outline`, its slides follow the title slide in place of the
// examples, and without a `title` the outline's, or its first slide's, is the
// talk's. Returns the slides file.
export function createTalk(folder, { title: given = '', author = '', outline = '' }, registry) {
  const read = readOutline(outline)
  const title = given || read.title || read.slides.find(slide => slide.title)?.title
  if (!title) throw Object.assign(new Error('Give the talk a title'), { status: 400 })
  // The outline's own title, when another one was given, is not lost.
  const slides = outlineMarkdown({ ...read, title: read.title === title ? null : read.title }, { titleLayout: 'chapter' })
  const manifests = manifestsOf(registry, 'layout')
  // Beside someone's own slides, the title slide has no example subtitle.
  const layouts = slides.length ? [{ id: 'title', starter: ':::meta\nlayout: title\n:::\n# \n' }] : DEFAULT_LAYOUTS.map(id => manifests[id]).filter(Boolean)
  const dir = freeFolder(folder, fileNameFor(title))
  mkdirSync(resolve(dir, 'img'), { recursive: true })
  const file = resolve(dir, `${basename(dir)}.md`)
  writeFileSync(file, newDeckText({ theme: 'neue', title, author, layouts, slides }), { encoding: 'utf8', flag: 'wx' })
  return file
}

// Copies an example, with its pictures, into a folder of its own.
export function copyExample(folder, id) {
  const example = EXAMPLES.find(example => example.id === id)
  if (!example) throw Object.assign(new Error('There is no such example'), { status: 404 })
  const dir = freeFolder(folder, example.id)
  cpSync(resolve(frameworkRoot, 'examples', example.id), dir, { recursive: true })
  return resolve(dir, example.file)
}
