// Names for pictures added in the editor, on disk or in the browser.
export const PICTURE_TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/avif': '.avif', 'image/svg+xml': '.svg' }

// Letters, digits and hyphens only, so the name needs no quoting in Markdown,
// in an address or on another system.
export function pictureName(name, extension) {
  const base = String(name ?? '').replace(/([^/\\])\.[^./\\]*$/, '$1')
  return (base.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'picture') + extension
}

// The extension for a picture's type; throws for an empty file or another type.
export function pictureExtension(type, size) {
  const extension = PICTURE_TYPES[type]
  if (!extension) throw Object.assign(new Error('This is not a picture mdeck can show. Use PNG, JPEG, GIF, WebP, AVIF or SVG.'), { status: 415 })
  if (!size) throw Object.assign(new Error('The picture is empty'), { status: 400 })
  return extension
}

// The nth name to try for a picture: photo.png, photo-2.png, …
export const numberedName = (name, extension, n) => n === 1 ? name : `${name.slice(0, -extension.length)}-${n}${extension}`
