// Pictures added in the editor: kept in img/ beside the deck, films in video/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pictureName, pictureExtension, numberedName, folderFor, isDataFile } from '../core/pictureNames.js'
import { listDataFiles } from './dataTables.js'

export { PICTURE_TYPES, pictureName } from '../core/pictureNames.js'

// Saves `data` in dir/img/ and returns { file, path, added }, `path` as the
// slides name it. The same picture is kept once; another one of that name gets
// a number.
export function savePicture(dir, { name, type, data }) {
  const extension = pictureExtension(type, data.length, name)
  // Numbers chosen from the deck's own folder stay where they are kept up to date.
  if (isDataFile(extension)) {
    const there = listDataFiles(resolve(dir, 'slides.md')).find(path => path.split('/').at(-1) === name && readFileSync(resolve(dir, path)).equals(data))
    if (there) return { file: resolve(dir, there), path: there, added: false }
  }
  const folder = resolve(dir, folderFor(extension))
  mkdirSync(folder, { recursive: true })
  const wanted = pictureName(name, extension)
  for (let n = 1; ; n++) {
    const file = resolve(folder, numberedName(wanted, extension, n))
    const path = `./${folderFor(extension)}${file.slice(folder.length + 1)}`
    if (!existsSync(file)) { writeFileSync(file, data, { flag: 'wx' }); return { file, path, added: true } }
    if (readFileSync(file).equals(data)) return { file, path, added: false }
  }
}
