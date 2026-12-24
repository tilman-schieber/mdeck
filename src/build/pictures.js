// Pictures added in the editor: kept in img/ beside the deck.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'

export const PICTURE_TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/avif': '.avif', 'image/svg+xml': '.svg' }

// Letters, digits and hyphens only, so the name needs no quoting in Markdown,
// in an address or on another system.
export function pictureName(name, extension) {
  const base = String(name ?? '').slice(0, -extname(String(name ?? '')).length || undefined)
  return (base.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'picture') + extension
}

// Saves `data` in dir/img/ and returns { file, path, added }, `path` as the
// slides name it. The same picture is kept once; another one of that name gets
// a number.
export function savePicture(dir, { name, type, data }) {
  const extension = PICTURE_TYPES[type]
  if (!extension) throw Object.assign(new Error('This is not a picture mdeck can show. Use PNG, JPEG, GIF, WebP, AVIF or SVG.'), { status: 415 })
  if (!data.length) throw Object.assign(new Error('The picture is empty'), { status: 400 })
  const folder = resolve(dir, 'img')
  mkdirSync(folder, { recursive: true })
  const wanted = pictureName(name, extension)
  for (let n = 1; ; n++) {
    const file = resolve(folder, n === 1 ? wanted : `${wanted.slice(0, -extension.length)}-${n}${extension}`)
    const path = `./img/${file.slice(folder.length + 1)}`
    if (!existsSync(file)) { writeFileSync(file, data, { flag: 'wx' }); return { file, path, added: true } }
    if (readFileSync(file).equals(data)) return { file, path, added: false }
  }
}
