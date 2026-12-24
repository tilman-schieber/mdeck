// A small reader for the XML in Office files. Names lose their namespace
// prefix, which these files use alike; attributes keep theirs (r:id beside id).
// Document types are skipped, so no entity of a file's own is ever expanded.
// It goes through the text once, so a broken file cannot keep it busy.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decoded = text => !text.includes('&') ? text : text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w{1,8}));/gi, (all, hex, decimal, name) => {
  if (name) return NAMED[name] ?? all
  const code = hex ? parseInt(hex, 16) : Number(decimal)
  return code <= 0x10ffff ? String.fromCodePoint(code) : ''
})

// PowerPoint's own files stay far below this.
const MAX_DEPTH = 500

class Element {
  constructor(name, attrs) { this.name = name; this.attrs = attrs; this.children = []; this.text = '' }
  // The first child of this name; several names go down several levels.
  child(...names) { return names.reduce((element, name) => element?.children.find(child => child.name === name), this) }
  all(name) { return this.children.filter(child => child.name === name) }
  // Every element of this name below this one, in document order.
  *deep(name) { for (const child of this.children) { if (child.name === name) yield child; yield* child.deep(name) } }
}

// Where a tag ends: the next `>` outside quotation marks, or -1.
function tagEnd(source, from) {
  for (let i = from; i < source.length; i++) {
    const char = source[i]
    if (char === '>') return i
    if (char === '"' || char === "'") { i = source.indexOf(char, i + 1); if (i < 0) return -1 }
  }
  return -1
}

function attributesOf(text) {
  const attrs = {}
  let i = 0
  for (;;) {
    const equals = text.indexOf('=', i)
    if (equals < 0) return attrs
    const key = text.slice(i, equals).trim()
    let start = equals + 1
    while (/\s/.test(text[start] ?? '')) start++
    const mark = text[start]
    if (mark !== '"' && mark !== "'") { i = equals + 1; continue }
    const end = text.indexOf(mark, start + 1)
    if (end < 0) return attrs
    attrs[key] = decoded(text.slice(start + 1, end))
    i = end + 1
  }
}

export function parseXml(source) {
  const root = new Element('', {}), stack = [root]
  let i = source.startsWith('\ufeff') ? 1 : 0
  while (i < source.length) {
    const open = source.indexOf('<', i), parent = stack.at(-1)
    if (open !== i) parent.text += decoded(source.slice(i, open < 0 ? source.length : open))
    if (open < 0) break
    // What is never closed takes up the rest of the file.
    const past = (mark, from) => { const at = source.indexOf(mark, from); return at < 0 ? source.length : at + mark.length }
    if (source.startsWith('<!--', open)) i = past('-->', open + 4)
    else if (source.startsWith('<![CDATA[', open)) { i = past(']]>', open + 9); parent.text += source.slice(open + 9, i - 3) }
    else if (source[open + 1] === '?') i = past('?>', open + 2)
    else if (source[open + 1] === '!') {
      // A document type may hold declarations in brackets.
      const end = tagEnd(source, open), bracket = source.indexOf('[', open)
      i = bracket >= 0 && bracket < end ? past(']', bracket) : end < 0 ? source.length : end + 1
      if (bracket >= 0 && bracket < end) i = past('>', i)
    } else if (source[open + 1] === '/') { i = past('>', open); if (stack.length > 1) stack.pop() }
    else {
      const end = tagEnd(source, open)
      if (end < 0) break
      const closed = source[end - 1] === '/', tag = source.slice(open + 1, closed ? end - 1 : end), space = tag.search(/\s/)
      const name = space < 0 ? tag : tag.slice(0, space)
      const element = new Element(name.slice(name.indexOf(':') + 1), space < 0 ? {} : attributesOf(tag.slice(space)))
      parent.children.push(element)
      if (!closed) stack.push(element)
      if (stack.length > MAX_DEPTH) throw Object.assign(new Error('The file is damaged or incomplete'), { status: 400 })
      i = end + 1
    }
  }
  return root.children[0] ?? root
}
