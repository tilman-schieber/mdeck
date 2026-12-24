// Pictures added in the editor: kept in img/ beside the deck.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pictureName, pictureExtension, numberedName } from '../core/pictureNames.js'

export { PICTURE_TYPES, pictureName } from '../core/pictureNames.js'

// Saves `data` in dir/img/ and returns { file, path, added }, `path` as the
// slides name it. The same picture is kept once; another one of that name gets
// a number.
export function savePicture(dir, { name, type, data }) {
  const extension = pictureExtension(type, data.length)
  const folder = resolve(dir, 'img')
  mkdirSync(folder, { recursive: true })
  const wanted = pictureName(name, extension)
  for (let n = 1; ; n++) {
    const file = resolve(folder, numberedName(wanted, extension, n))
    const path = `./img/${file.slice(folder.length + 1)}`
    if (!existsSync(file)) { writeFileSync(file, data, { flag: 'wx' }); return { file, path, added: true } }
    if (readFileSync(file).equals(data)) return { file, path, added: false }
  }
}
