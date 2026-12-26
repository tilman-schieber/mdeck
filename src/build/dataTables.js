// The files of numbers beside the deck, for the editor's charts: which there
// are, what is in one, and writing it. The browser-only editor uses this too,
// over its own files (browser/node/fs.js).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { dataFiles } from './assetRefs.js'

const DATA = /\.(?:csv|tsv)$/i
const refuse = (status, message) => Object.assign(new Error(message), { status })

/** The .csv and .tsv files in the deck's folder and two folders deep, as the slides name them. */
export function listDataFiles(deckPath, most = 200) {
  const found = []
  const look = (dir, inside, depth) => {
    let entries = []
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      if (entry.isDirectory()) { if (depth < 2) look(resolve(dir, entry.name), `${inside}${entry.name}/`, depth + 1) }
      else if (DATA.test(entry.name)) found.push(`${inside}${entry.name}`)
    }
  }
  look(dirname(deckPath), '', 0)
  return found.sort((a, b) => a.localeCompare(b)).slice(0, most)
}

// A file in the deck's folder, or one elsewhere that the saved deck names.
function placeOf(deckPath, file) {
  if (typeof file !== 'string' || !file) throw refuse(400, 'Expected the name of a file')
  const dir = dirname(deckPath), path = resolve(dir, file)
  if (!(DATA.test(path) && path.startsWith(dir + sep)) && !Object.values(dataFiles(deckPath)).some(named => named.file === path)) throw refuse(400, 'Only a file of numbers (.csv or .tsv) of this talk can be opened here')
  if (!existsSync(path)) throw refuse(404, `There is no ${file} beside the slides`)
  return path
}

export const readDataFile = (deckPath, file) => ({ file, text: readFileSync(placeOf(deckPath, file), 'utf8') })

/** Writes a file that is there; `base` is the text it had when it was read. */
export function writeDataFile(deckPath, { file, text, base }, { beforeWrite = () => {} } = {}) {
  if (typeof text !== 'string' || typeof base !== 'string') throw refuse(400, 'Expected { file, text, base }')
  const path = placeOf(deckPath, file), now = readFileSync(path, 'utf8')
  if (now !== base) throw refuse(409, 'The file was changed elsewhere')
  // A talk from elsewhere can name any file.
  if (!DATA.test(path)) throw refuse(400, 'Only .csv and .tsv files can be changed here')
  // Letters read as � would be lost for good.
  if (now.includes('\uFFFD')) throw refuse(400, 'The file is not saved as UTF-8, so its letters cannot be kept. Save it as “CSV UTF-8” and choose it again.')
  if (text !== now) { beforeWrite(path, now); writeFileSync(path, text) }
  return { file, text }
}
