// The local files a deck names: pictures, media, data and linked files, found
// and rewritten in its text. Also used in the browser (browser/), where
// node:fs reads the deck opened there.
import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { marked } from 'marked'
import { parseSlides } from '../core/parseSlides.js'
import { scanTags, replaceTagsIn, withAttribute } from '../core/tags.js'
import { dataTagsIn } from '../core/dataTag.js'

export function isLocalAssetRef(ref = '') {
  return ref
    && !/^([a-z]+:)?\/\//i.test(ref)
    && !ref.startsWith('data:')
    && !ref.startsWith('#')
}

export function cleanAssetRef(ref) {
  const q = ref.indexOf('?')
  const h = ref.indexOf('#')
  const end = [q, h].filter(i => i !== -1).sort((a, b) => a - b)[0] ?? ref.length
  return ref.slice(0, end)
}

// A link that names a file beside the deck (`./handout.pdf`), not a page of
// the site, an address or an anchor.
const isFileLink = ref => isLocalAssetRef(ref) && !/^[a-z][a-z0-9+.-]*:/i.test(ref) && !ref.startsWith('?') && /\.[a-z0-9]{1,5}$/i.test(cleanAssetRef(ref))

// The attributes that name local files, and each one's refs changed by
// `map(ref)`: `src` and `poster` are one ref, `srcset` lists them with
// sizes, `style` holds them in url(…), `href` is a link, counted when it
// names a file. Applies to pictures and media, `style` to any tag.
export const REF_ATTRS = ['src', 'poster', 'srcset', 'style', 'href']
function mapAttributeRefs(tag, name, map) {
  const value = tag.attrs[name]
  if (value == null) return value
  if (name === 'style') return value.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (m, quote, ref) => `url(${quote}${map(ref.trim())}${quote})`)
  if (name === 'href') return tag.name === 'a' && isFileLink(value) ? map(value) : value
  if (!(PICTURE_TAGS.has(tag.name) || MEDIA_TAGS.has(tag.name))) return value
  if (name === 'srcset') return value.split(',').map(part => part.replace(/^(\s*)(\S+)/, (m, space, ref) => space + map(ref))).join(',')
  return map(value)
}
// The refs a tag's attributes name, as written.
function attributeRefs(tag) {
  const refs = []
  for (const name of REF_ATTRS) mapAttributeRefs(tag, name, ref => { refs.push(ref); return ref })
  return refs
}
// The tag with each ref in its attributes (`names`) changed by `map(ref)`,
// or undefined when none changed.
export function withMappedRefs(tag, map, names = REF_ATTRS) {
  let raw = tag.raw, changed = false
  // From the last attribute to the first, so earlier spans stay where they are.
  for (const name of names.filter(name => tag.attrs[name] != null).sort((a, b) => tag.spans[b][0] - tag.spans[a][0])) {
    const next = mapAttributeRefs(tag, name, map)
    if (next === tag.attrs[name]) continue
    const [from, to] = tag.spans[name]
    raw = raw.slice(0, from) + next + raw.slice(to)
    changed = true
  }
  return changed ? raw : undefined
}

// An SVG picture that uses the theme's colour variables (var(--accent) …) is
// drawn inline by the picture layouts, so it follows the theme and palette.
// Inside an <img> it could not see them.
export const themedSvg = file => /\.svg$/i.test(file) && existsSync(file) && /var\(--/.test(readFileSync(file, 'utf8'))

// The file's <svg> element, without the lines in front of it.
export const svgMarkup = text => text.replace(/^\s*<\?xml[^>]*>\s*/, '').replace(/<!DOCTYPE[^>]*>\s*/i, '')

export function themedSvgs(deckFile, source = readFileSync(deckFile, 'utf8')) {
  const svgs = {}
  for (const ref of collectLocalAssetRefs(source)) {
    const file = resolve(dirname(deckFile), ref)
    if (themedSvg(file)) svgs[ref] = { file, markup: svgMarkup(readFileSync(file, 'utf8')) }
  }
  return svgs
}

// The data files the deck's <data src="…"> tags name, beside the deck:
// { ref: { file, text } } for those that exist. Builds carry their text, so
// a file sent to readers and the PDF show the data without the file.
export function dataFiles(deckFile, source = readFileSync(deckFile, 'utf8')) {
  const files = {}
  for (const slide of parseSlides(source).slides) {
    for (const text of [slide.content ?? '', ...Object.values(slide.regions ?? {}).map(region => region.content ?? '')]) {
      for (const { attrs } of dataTagsIn(text)) {
        const ref = cleanAssetRef(String(attrs.src ?? '').trim())
        if (!ref || !isLocalAssetRef(ref) || files[ref]) continue
        const file = resolve(dirname(deckFile), ref)
        if (existsSync(file)) files[ref] = { file, text: readFileSync(file, 'utf8') }
      }
    }
  }
  return files
}

// <pinpoint src="…"> shows its picture like an <img>.
const PICTURE_TAGS = new Set(['img', 'pinpoint'])
const MEDIA_TAGS = new Set(['video', 'audio', 'source', 'videoplayer'])

// The line where `ref` is first written as a whole path (img/g.svg is not
// the end of ./img/g.svg), or 1: for messages about the file.
export function lineNaming(source, ref) {
  const at = source.search(new RegExp(String.raw`(?<![\w./-])${ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  return at < 0 ? 1 : source.slice(0, at).split('\n').length
}

export function collectLocalAssetRefs(markdown) {
  const refs = new Set()
  const add = ref => {
    const clean = cleanAssetRef(String(ref || '').trim())
    if (isLocalAssetRef(clean)) refs.add(clean)
  }

  const deck = parseSlides(markdown)
  add(deck.deckConfig.meta?.logo)
  add(deck.deckConfig.meta?.['logo-dark'])
  for (const slide of deck.slides) {
    add(slide.meta.image)
    add(slide.meta.logo)
    add(slide.meta.props?.image)
    const bodies = [...Object.values(slide.regions).map(r => r.content), slide.meta.notes ?? '']
    for (const body of bodies) {
      if (typeof body !== 'string') continue
      marked.walkTokens(marked.lexer(body), token => {
        if (token.type === 'image') add(token.href)
        if (token.type === 'link' && isFileLink(token.href)) add(token.href)
        if (token.type === 'html') {
          for (const tag of scanTags(token.text)) {
            for (const ref of attributeRefs(tag)) add(ref)
            // Markdown pictures in a tag's attributes, such as a poll's options.
            for (const value of Object.values(tag.attrs)) for (const match of value.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) add(match[1])
          }
        }
      })
    }
  }

  return [...refs]
}

// Applies fn to the text outside fenced code blocks, so a path shown in a code
// example stays text instead of becoming an embedded file.
export function outsideCodeFences(markdown, fn) {
  const lines = markdown.split('\n')
  let out = '', text = '', fence = null
  for (const [i, line] of lines.entries()) {
    const chunk = line + (i < lines.length - 1 ? '\n' : '')
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
    if (fence) {
      out += chunk
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length).trim()) fence = null
    } else if (marker) {
      out += fn(text) + chunk
      text = ''
      fence = marker
    } else text += chunk
  }
  return out + fn(text)
}

// The local files a part of a deck names, each changed by `map(ref)` (the new
// ref, or null to keep it): Markdown pictures (also those in a tag's
// attributes, such as a poll's options) and links to files, the `src`,
// `poster`, `srcset` and `style` of pictures and media, the `src` of <data>,
// and `image:`, `logo:` and `logo-dark:` settings. For an included file (include.js), whose
// paths are written from its own folder. Paths from the root (/…) stay.
export function rewriteAssetRefs(markdown, map) {
  const swap = ref => (isLocalAssetRef(ref) && !ref.startsWith('/') ? map(ref) ?? ref : ref)
  return outsideCodeFences(markdown, text => {
    let out = text.replace(/(!\[[^\]]*\]\()([^)\s]+)/g, (m, head, ref) => head + swap(ref))
    out = out.replace(/(^|[^!])(\[[^\]]*\]\()([^)\s]+)/g, (m, before, head, ref) => before + head + (isFileLink(ref) ? swap(ref) : ref))
    out = out.replace(/^([ \t]{0,3}\[([^\]^][^\]]*)\]:[ \t]*)(<?)([^>\s]+)(>?)/gm, (m, head, _label, open, ref, close) => `${head}${open}${isFileLink(ref) ? swap(ref) : ref}${close}`)
    out = replaceTagsIn(out, tag => {
      if (tag.closing) return
      if (tag.name === 'data') {
        if (!tag.attrs.src) return
        const next = swap(tag.attrs.src)
        return next === tag.attrs.src ? undefined : withAttribute(tag, 'src', next)
      }
      return withMappedRefs(tag, swap)
    })
    return out.replace(/^(\s*)(image|logo|logo-dark):\s*(["']?)([^"'\n]+)\3\s*$/gm, (m, indent, key, quote, value) => {
      const next = swap(value.trim())
      return next === value.trim() ? m : `${indent}${key}: ${quote || '"'}${next}${quote || '"'}`
    })
  })
}
