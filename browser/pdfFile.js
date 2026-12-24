// Writes a PDF: one picture for each page, with the slide's words over it,
// unseen, to search, select and copy, and its links.
const latin = text => Uint8Array.from(text, letter => letter.charCodeAt(0))
const number = value => String(Math.round(value * 100) / 100)
const hex16 = text => Array.from({ length: text.length }, (_, i) => text.charCodeAt(i).toString(16).padStart(4, '0')).join('')
const hexText = text => `<feff${hex16(text)}>`
const POINT = 0.75 // a CSS pixel in points

// Fonts whose letters are empty but know what they stand for: 255 to a font.
function unseenLetters() {
  const places = new Map()
  return {
    codes(word) { return Array.from(word, letter => { if (!places.has(letter)) places.set(letter, places.size); const place = places.get(letter); return { font: Math.floor(place / 255), code: place % 255 + 1 } }) },
    fonts() {
      const letters = [...places.keys()]
      return Array.from({ length: Math.ceil(letters.length / 255) }, (_, i) => letters.slice(i * 255, (i + 1) * 255))
    },
  }
}

const byte = value => value.toString(16).padStart(2, '0')
function toUnicode(letters) {
  const lines = letters.map((letter, i) => `<${byte(i + 1)}> <${hex16(letter)}>`)
  const blocks = []
  for (let i = 0; i < lines.length; i += 100) blocks.push(`${lines.slice(i, i + 100).length} beginbfchar\n${lines.slice(i, i + 100).join('\n')}\nendbfchar`)
  return `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<00> <ff>\nendcodespacerange\n${blocks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`
}

/**
 * `pages` are { jpeg, pixels: [width, height], width, height, words, links }:
 * the picture's bytes and size, the slide's size, and what wordsOf
 * (slidePictures.js) found, in the slide's pixels. Returns the file's bytes.
 */
export function pdfFile(pages, { title = '', lang = '' } = {}) {
  const parts = [], places = []
  let size = 0
  const put = data => { const bytes = typeof data === 'string' ? latin(data) : data; parts.push(bytes); size += bytes.length }
  let last = 0
  const next = () => ++last
  const object = (id, body, stream = null) => {
    places[id] = size
    if (stream === null) return put(`${id} 0 obj\n${body}\nendobj\n`)
    const bytes = typeof stream === 'string' ? latin(stream) : stream
    put(`${id} 0 obj\n<< ${body} /Length ${bytes.length} >>\nstream\n`); put(bytes); put('\nendstream\nendobj\n')
  }
  put('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')
  const catalog = next(), tree = next(), info = next(), resources = next()
  const letters = unseenLetters()
  const shown = pages.map(({ jpeg, pixels, width, height, words = [], links = [] }) => {
    const [page, picture, content] = [next(), next(), next()]
    const w = width * POINT, h = height * POINT
    object(picture, `/Type /XObject /Subtype /Image /Width ${pixels[0]} /Height ${pixels[1]} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, jpeg)
    const text = words.flatMap(word => {
      const codes = letters.codes(word.text)
      const tall = word.height * POINT
      const wide = word.width * POINT
      const runs = []
      for (const { font, code } of [...codes, letters.codes(' ')[0]]) { if (runs.at(-1)?.font === font) runs.at(-1).codes.push(code); else runs.push({ font, codes: [code] }) }
      return [`${number(wide / (codes.length * 0.5 * tall) * 100)} Tz 1 0 0 1 ${number(word.x * POINT)} ${number(h - (word.y + word.height * 0.8) * POINT)} Tm`,
        ...runs.map(run => `/F${run.font} ${number(tall)} Tf <${run.codes.map(byte).join('')}> Tj`)]
    })
    object(content, '', `q ${number(w)} 0 0 ${number(h)} 0 0 cm /I Do Q${text.length ? `\nBT\n${text.join('\n')}\nET` : ''}`)
    const notes = links.map(link => {
      const id = next()
      object(id, `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${[link.x, height - link.y - link.height, link.x + link.width, height - link.y].map(value => number(value * POINT)).join(' ')}] /A << /S /URI /URI (${new URL(link.url).href.replace(/[^\x20-\x7e]/g, encodeURIComponent).replace(/[\\()]/g, '\\$&')}) >> >>`)
      return `${id} 0 R`
    })
    object(page, `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${number(w)} ${number(h)}] /Resources << /XObject << /I ${picture} 0 R >> /Font ${resources} 0 R >> /Contents ${content} 0 R${notes.length ? ` /Annots [${notes.join(' ')}]` : ''} >>`)
    return `${page} 0 R`
  })
  const empty = next()
  object(empty, '', '500 0 d0')
  const fonts = letters.fonts().map((known, i) => {
    const [font, map] = [next(), next()]
    object(map, '', toUnicode(known))
    object(font, `<< /Type /Font /Subtype /Type3 /Name /F${i} /FontBBox [0 -200 500 800] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << /e ${empty} 0 R >> /Encoding << /Type /Encoding /Differences [1${' /e'.repeat(known.length)}] >> /FirstChar 1 /LastChar ${known.length} /Widths [${known.map(() => 500).join(' ')}] /Resources << >> /ToUnicode ${map} 0 R >>`)
    return `/F${i} ${font} 0 R`
  })
  object(resources, `<< ${fonts.join(' ')} >>`)
  object(tree, `<< /Type /Pages /Kids [${shown.join(' ')}] /Count ${shown.length} >>`)
  object(info, `<< /Title ${hexText(title)} /Producer (mdeck) >>`)
  object(catalog, `<< /Type /Catalog /Pages ${tree} 0 R /ViewerPreferences << /DisplayDocTitle true >>${/^[A-Za-z0-9-]+$/.test(lang) ? ` /Lang (${lang})` : ''} >>`)
  const table = size
  put(`xref\n0 ${last + 1}\n0000000000 65535 f \n${Array.from({ length: last }, (_, i) => `${String(places[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${last + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${table}\n%%EOF\n`)
  const out = new Uint8Array(size)
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.length }
  return out
}
