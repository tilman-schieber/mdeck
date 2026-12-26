// Names for pictures added in the editor, on disk or in the browser.
export const PICTURE_TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/avif': '.avif', 'image/svg+xml': '.svg' }

// Films go into video/ beside the pictures' img/.
export const VIDEO_TYPES = { 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov', 'video/ogg': '.ogv' }
// Lists of references and their styles stay beside the deck itself. Browsers
// know no type for most of them, so their names decide.
const REFERENCE_FILES = /\.(?:bib|json|ya?ml|csl)$/i
// Numbers for charts go into data/.
const DATA_FILES = /\.(?:csv|tsv)$/i
export const isDataFile = name => DATA_FILES.test(name ?? '')
export const folderFor = extension => DATA_FILES.test(extension) ? 'data/' : Object.values(VIDEO_TYPES).includes(extension) ? 'video/' : REFERENCE_FILES.test(extension) ? '' : 'img/'

// Letters, digits and hyphens only, so the name needs no quoting in Markdown,
// in an address or on another system.
export function pictureName(name, extension, fallback = isDataFile(extension) ? 'data' : Object.values(VIDEO_TYPES).includes(extension) ? 'video' : 'picture') {
  const base = String(name ?? '').replace(/([^/\\])\.[^./\\]*$/, '$1')
  return (base.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || fallback) + extension
}

// The extension for a file's type or name; throws for an empty file or another type.
export function pictureExtension(type, size, name = '') {
  const extension = PICTURE_TYPES[type] ?? VIDEO_TYPES[type] ?? (REFERENCE_FILES.exec(name) ?? DATA_FILES.exec(name))?.[0].toLowerCase()
  if (!extension) throw Object.assign(new Error('This is not a file mdeck can show. Use PNG, JPEG, GIF, WebP, AVIF or SVG, MP4 or WebM for a film, and CSV for numbers.'), { status: 415 })
  if (!size) throw Object.assign(new Error('The file is empty'), { status: 400 })
  return extension
}

// The nth name to try for a picture: photo.png, photo-2.png, …
export const numberedName = (name, extension, n) => n === 1 ? name : `${name.slice(0, -extension.length)}-${n}${extension}`
