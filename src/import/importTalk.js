// Makes a talk from a PowerPoint file, in a folder of its own. The reading is
// done by pptxTalk.js, which works without Node; this writes the files.
import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, extname, resolve } from 'node:path'
import { fileNameFor, freeFolder } from '../start/talks.js'
import { pptxTalk } from './pptxTalk.js'

// `name` is the file's name. Returns { file, slides, left }: the slides file,
// how many slides it has and what stayed behind, as lines of text.
export async function importTalk(folder, { name, data }) {
  const given = basename(String(name ?? ''), extname(String(name ?? ''))).trim()
  const { text, slides, pictures, left } = await pptxTalk(given, data)
  const dir = freeFolder(folder, fileNameFor(given))
  mkdirSync(resolve(dir, 'img'), { recursive: true })
  for (const { path, data } of pictures) writeFileSync(resolve(dir, path), data, { flag: 'wx' })
  const file = resolve(dir, `${basename(dir)}.md`)
  writeFileSync(file, text, { encoding: 'utf8', flag: 'wx' })
  return { file, slides, left }
}
