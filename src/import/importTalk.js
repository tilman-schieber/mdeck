// Makes a talk from a PowerPoint file, in a folder of its own. The reading is
// done by pptx.js, which works without Node; this writes the files.
import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, extname, resolve } from 'node:path'
import { newDeckText } from '../cli/newDeck.js'
import { fileNameFor, freeFolder } from '../start/talks.js'
import { readPptx } from './pptx.js'

// `name` is the file's name. Returns { file, slides, left }: the slides file,
// how many slides it has and what stayed behind, as lines of text.
export async function importTalk(folder, { name, data }) {
  const given = basename(String(name ?? ''), extname(String(name ?? ''))).trim()
  const { title, width, height, slides, pictures, left } = await readPptx(data)
  const dir = freeFolder(folder, fileNameFor(given))
  mkdirSync(resolve(dir, 'img'), { recursive: true })
  for (const { path, data } of pictures) writeFileSync(resolve(dir, path), data, { flag: 'wx' })
  const file = resolve(dir, `${basename(dir)}.md`)
  writeFileSync(file, newDeckText({ theme: 'neue', title: title || given || 'Talk', layouts: [], slides, width, height }), { encoding: 'utf8', flag: 'wx' })
  return { file, slides: slides.length, left: left.map(lineFor) }
}

const lineFor = ({ text, slides }) => `${slides.length === 1 ? 'Slide' : 'Slides'} ${slides.slice(0, 8).join(', ')}${slides.length > 8 ? ` and ${slides.length - 8} more` : ''}: ${text}`
