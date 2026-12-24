// A small reader for the XML in Office files. Names lose their namespace
// prefix, which these files use alike; attributes keep theirs (r:id beside id).
// Document types are skipped, so no entity of a file's own is ever expanded.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decoded = text => !text.includes('&') ? text : text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex, decimal, name) => {
  if (name) return NAMED[name] ?? all
  const code = hex ? parseInt(hex, 16) : Number(decimal)
  return code <= 0x10ffff ? String.fromCodePoint(code) : ''
})

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/[^>]*>|<([^\s/>]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g

class Element {
  constructor(name, attrs) { this.name = name; this.attrs = attrs; this.children = []; this.text = '' }
  // The first child of this name; several names go down several levels.
  child(...names) { return names.reduce((element, name) => element?.children.find(child => child.name === name), this) }
  all(name) { return this.children.filter(child => child.name === name) }
  // Every element of this name below this one, in document order.
  *deep(name) { for (const child of this.children) { if (child.name === name) yield child; yield* child.deep(name) } }
}

export function parseXml(source) {
  const root = new Element('', {}), stack = [root]
  for (const [token, cdata, name, attributes, closed, text] of source.replace(/^\ufeff/, '').matchAll(TOKEN)) {
    const parent = stack.at(-1)
    if (name) {
      const attrs = {}
      for (const [, key, double, single] of attributes.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[key] = decoded(double ?? single)
      const element = new Element(name.slice(name.indexOf(':') + 1), attrs)
      parent.children.push(element)
      if (!closed) stack.push(element)
    } else if (text != null) parent.text += decoded(text)
    else if (cdata != null) parent.text += cdata
    else if (token.startsWith('</') && stack.length > 1) stack.pop()
  }
  return root.children[0] ?? root
}
