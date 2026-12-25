// Makes a talk from a PowerPoint file, or unpacks a .mdeck file (or a zip with
// a deck), in a folder of its own. PowerPoint files are read by pptxTalk.js,
// decks by deckFiles.js, which work without Node; this writes the files.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, resolve, sep } from 'node:path'
import { deckFrom, isDeckFile, readZip, slideFiles } from '../core/deckFiles.js'
import { parseSlides } from '../core/parseSlides.js'
import { fileNameFor, freeFolder } from '../start/talks.js'
import { pptxTalk } from './pptxTalk.js'

// `name` is the file's name. Returns { file, slides, left }: the slides file,
// how many slides it has and what stayed behind, as lines of text.
// A deck with program code of its own is unpacked only when `trusted`;
// otherwise nothing is written and it returns { code: true }.
export async function importTalk(folder, { name, data, trusted = false }) {
  if (isDeckFile(String(name ?? ''))) return unpackDeck(folder, { name: basename(name), data, trusted })
  const given = basename(String(name ?? ''), extname(String(name ?? ''))).trim()
  const { text, slides, pictures, left } = await pptxTalk(given, data)
  const dir = freeFolder(folder, fileNameFor(given))
  mkdirSync(resolve(dir, 'img'), { recursive: true })
  for (const { path, data } of pictures) writeFileSync(resolve(dir, path), data, { flag: 'wx' })
  const file = resolve(dir, `${basename(dir)}.md`)
  writeFileSync(file, text, { encoding: 'utf8', flag: 'wx' })
  return { file, slides, left }
}

const refuse = message => { throw Object.assign(new Error(message), { status: 400 }) }

function unpackDeck(folder, { name, data, trusted }) {
  let files
  try { files = readZip(data) } catch (error) { refuse(error.message) }
  const found = slideFiles(files, name)
  if (!found.length) refuse('There is no slides file (.md) in it')
  if (found.length > 1) refuse(`It holds several decks (${found.join(', ')}). Unpack it and open the one you want.`)
  const deck = deckFrom(files, found[0], { name })
  const code = Object.keys(deck.files).some(path => /\.[cm]?[jt]sx?$/i.test(path))
  if (code && !trusted) return { code: true }
  // Names other systems allow and Windows does not.
  const dir = freeFolder(folder, deck.folder.replace(/[<>:"|?*\x00-\x1f]|[. ]+$/g, '') || 'talk')
  const file = resolve(dir, deck.file)
  const all = [[deck.file, files[found[0]]], ...Object.entries(deck.files)].map(([path, bytes]) => [resolve(dir, path), bytes])
  if (all.some(([path]) => !path.startsWith(dir + sep))) refuse('It holds files with names that lead out of its folder')
  try {
    for (const [path, bytes] of all) {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, bytes, { flag: 'wx' })
    }
  } catch (error) { rmSync(dir, { recursive: true, force: true }); throw error }
  return { file, slides: parseSlides(deck.source).slides.length, left: deck.outside ? ['The slides name files outside their folder, which are not in this file.'] : [], ...(code && { code }) }
}
