// What the start page works with: the talks in a folder, the example talks
// that come with mdeck, and making a new talk or a copy of an example.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, relative, resolve, sep } from 'node:path'
import { parseSlides } from '../core/parseSlides.js'
import { slideTitle } from '../core/outline.js'
import { EXAMPLES, fileNameFor, newTalk } from './newTalk.js'
import { frameworkRoot } from '../paths.js'
export { EXAMPLES, fileNameFor }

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

// A folder in `folder` that does not exist yet: name, name-2, name-3 …
export function freeFolder(folder, name) {
  for (let n = 1; ; n++) {
    const dir = resolve(folder, n === 1 ? name : `${name}-${n}`)
    if (!existsSync(dir)) return dir
  }
}

// Makes a new talk (newTalk.js) in a folder of its own, where its pictures
// go too. Returns the slides file.
export function createTalk(folder, given, registry) {
  const { title, text } = newTalk(given, registry)
  const dir = freeFolder(folder, fileNameFor(title))
  mkdirSync(resolve(dir, 'img'), { recursive: true })
  const file = resolve(dir, `${basename(dir)}.md`)
  writeFileSync(file, text, { encoding: 'utf8', flag: 'wx' })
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
