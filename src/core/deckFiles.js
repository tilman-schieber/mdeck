// A deck as files: read from a .mdeck file, a zip, a folder or a slide file,
// and written as a .mdeck file, which is a zip under a name of its own. Pure
// functions, for the browser editor and for Node.
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate'
import { languageOfFile } from './languages.js'

// What the files of a deck may be together.
export const SIZE_LIMIT = 500 * 1024 * 1024
const NOT_SLIDES = /^(readme|changelog|contributing|license|licence|agents|claude|skill)(\.|$)/i
const depth = path => path.split('/').length

// A path inside the deck, or null for what does not belong to it: hidden
// files, what macOS adds to a zip, installed packages, and paths that lead out.
export function cleanPath(path) {
  const names = path.replaceAll('\\', '/').split('/').filter(name => name && name !== '.')
  if (!names.length || names.some(name => name.startsWith('.') || name === '__MACOSX' || name === 'node_modules')) return null
  return names.join('/').normalize('NFC')
}

// macOS writes names in UTF-8 into a zip without saying so.
function zipName(name) {
  if (!/[\x80-\xff]/.test(name) || /[^\x00-\xff]/.test(name)) return name
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(name, letter => letter.charCodeAt(0))) } catch { return name }
}

export const isDeckFile = name => /\.(mdeck|zip)$/i.test(name)

// The files of a zip: { path: bytes }.
export function readZip(bytes) {
  let size = 0
  const wanted = file => {
    if (file.name.endsWith('/') || !cleanPath(zipName(file.name))) return false
    size += file.originalSize
    if (size > SIZE_LIMIT) throw new Error('The files in it are larger than 500 MB together')
    return true
  }
  let entries
  try { entries = unzipSync(bytes, { filter: wanted }) } catch (error) {
    throw /500 MB/.test(error.message) ? error : new Error('This file is damaged, or not an mdeck or zip file')
  }
  return Object.fromEntries(Object.entries(entries).map(([name, data]) => [cleanPath(zipName(name)), data]))
}

// The slide files among `files`, the likeliest one alone when it is clear:
// slides.md, or the only one, nearest to the top; one language of several.
// In a .mdeck file (`name`) the deck's own comes first.
export function slideFiles(files, name = '') {
  const all = Object.keys(files).filter(path => /\.md$/i.test(path) && !NOT_SLIDES.test(path.split('/').pop()) && !/(^|\/)extensions\//.test(path))
  const [first] = Object.keys(files)
  if (/\.mdeck$/i.test(name) && all.includes(first)) return [first]
  const top = Math.min(...all.map(depth))
  const nearest = all.filter(path => depth(path) === top).sort()
  const main = nearest.filter(path => /(^|\/)slides(\.[a-z]{2,3}(-[a-z0-9]+)?)?\.md$/i.test(path))
  if (main.length) return main.slice(0, 1)
  const talks = new Set(nearest.map(path => languageOfFile(path.split('/').pop())?.name ?? path))
  return talks.size === 1 ? nearest.slice(0, 1) : all.sort((a, b) => depth(a) - depth(b) || a.localeCompare(b))
}

// The deck whose slide file is `path`: its folder's files under their paths
// from there. `outside` says whether it names files beyond its folder.
export function deckFrom(files, path, { name = '' } = {}) {
  const at = path.lastIndexOf('/') + 1
  const root = path.slice(0, at)
  const file = path.slice(at)
  const source = strFromU8(files[path]).replace(/^\uFEFF/, '')
  const beside = Object.fromEntries(Object.entries(files).filter(([other]) => other !== path && other.startsWith(root)).map(([other, data]) => [other.slice(at), data]))
  const folder = root.split('/').filter(Boolean).pop() ?? (name.replace(/\.(mdeck|zip|md)$/i, '') || 'talk')
  return {
    file, folder, source, files: beside,
    code: Object.keys(beside).some(other => other.endsWith('.jsx')),
    outside: root !== '' && /(^|[\s("'])\.\.\//m.test(source),
  }
}

// { path: bytes } as a zip. Pictures and the like are compressed already.
export function zipOf(files) {
  const packed = /\.(png|jpe?g|gif|webp|avif|mp4|m4v|webm|mp3|m4a|ogg|ogv|woff2?|pdf|zip|mdeck)$/i
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, data]) => [path, [data, { level: packed.test(path) ? 0 : 6 }]])))
}

// The deck as a zip with one folder in it, as `mdeck edit` would have left it,
// its slide file first.
export function deckZip({ file, folder, source, files }) {
  return zipOf(Object.fromEntries(Object.entries({ [file]: strToU8(source), ...files }).map(([path, data]) => [`${folder}/${path}`, data])))
}

// What an MDeck server takes as a published deck's name.
export const DECK_NAME_RE = /^[a-z0-9][a-z0-9-]{0,62}$/

// "Übung 1.md" becomes ubung-1; slides.md is named after its folder.
export function nameFrom({ file, folder }) {
  const own = languageOfFile(file)?.name ?? file.replace(/\.md$/i, '')
  return (own === 'slides' ? folder : own).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63)
}
