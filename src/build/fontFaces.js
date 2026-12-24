// Font stylesheets with their fonts set into them, however the files are
// fetched: by builds (fonts.js) and in the browser (browser/share.js).

// The character sets slides in Western languages need; Google Fonts names
// each block of a stylesheet after its set.
const SUBSETS = new Set(['latin', 'latin-ext'])
const FONT_TYPES = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' }

// The @font-face blocks of a stylesheet, without the character sets that
// slides rarely need (Cyrillic, Greek, Vietnamese …). A variable font is
// listed once per weight with the same file; those become one face with a
// weight range, so the file is embedded once.
export function latinFaces(css) {
  const blocks = [...css.matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?(@font-face\s*\{[^}]*\})/g)]
  const faces = blocks.filter(([, subset]) => !subset || SUBSETS.has(subset)).map(([, , face]) => face)
  const groups = new Map()
  for (const face of faces) {
    const src = face.match(/src:\s*([^;]+);/)?.[1]
    const style = face.match(/font-style:\s*([^;]+);/)?.[1] ?? 'normal'
    const weights = (face.match(/font-weight:\s*([^;]+);/)?.[1] ?? '400').trim().split(/\s+/).map(Number)
    const id = `${src}|${style}`
    if (!src || weights.some(Number.isNaN)) { groups.set(face, { face }); continue }
    const group = groups.get(id)
    if (!group) groups.set(id, { face, min: Math.min(...weights), max: Math.max(...weights) })
    else { group.min = Math.min(group.min, ...weights); group.max = Math.max(group.max, ...weights) }
  }
  return [...groups.values()].map(({ face, min, max }) => min == null ? face
    : face.replace(/font-weight:\s*[^;]+;/, `font-weight: ${min === max ? min : `${min} ${max}`};`))
}

/**
 * CSS with the fonts of these stylesheet URLs embedded, and warnings for
 * whatever could not be fetched. `textOf(url)` and `base64Of(url)` fetch.
 */
export async function inlineFonts(urls, { textOf, base64Of }) {
  const faces = [], warnings = []
  for (const url of urls) {
    try {
      for (const face of latinFaces(await textOf(url))) {
        let embedded = face
        for (const [match, fontUrl] of face.matchAll(/url\((?:'|")?([^'")]+)(?:'|")?\)/g)) {
          const type = FONT_TYPES[fontUrl.split(/[?#]/)[0].split('.').pop()] ?? 'font/woff2'
          embedded = embedded.replace(match, `url(data:${type};base64,${await base64Of(new URL(fontUrl, url).href)})`)
        }
        faces.push(embedded)
      }
    } catch (error) {
      warnings.push(`The font ${url} could not be embedded (${error.cause?.code ?? error.message}); the file uses the fallback fonts.`)
    }
  }
  return { css: faces.join('\n'), warnings }
}
