import { marked } from 'marked'
import { mathExtensions } from '../core/katexOptions.js'
import 'katex/dist/katex.min.css'
import '../components/callout.css'
import '../components/columns.css'
import { scanDirectives, sourceLines, fenceState } from '../core/source.js'
import { CALLOUT_LABELS, labelSetFor } from '../core/labels.js'
import { expandPollLists } from '../core/pollList.js'
import { expandDataTags } from '../core/dataTag.js'
import { pictureSizes } from '../core/sizes.js'
import { readHeader, splitArrows } from '../core/diagram.js'
import { drawDiagram, itemsOf } from '../components/diagram.js'

function readDirective(src, name) {
  if (!/^:::\s*[\w-]+/.test(src)) return null
  const node = scanDirectives(src).nodes[0]
  if (!node || node.end == null || (name && node.name !== name)) return null
  return { ...node, raw: src.slice(0, node.end), body: src.slice(node.bodyStart, node.bodyEnd) }
}

function splitColumns(src) {
  const columns = []
  let start = 0, depth = 0, fence = null
  for (const line of sourceLines(src)) {
    const before = fence
    fence = fenceState(line.text, fence)
    if (before || fence) continue
    if (/^:::\s*[\w-]+/.test(line.text)) depth++
    else if (/^:::\s*$/.test(line.text)) depth--
    if (!depth && /^\+\+\+[ \t]*$/.test(line.text)) {
      columns.push(src.slice(start, line.start))
      start = line.end
    }
  }
  columns.push(src.slice(start))
  return columns
}

// `:::columns 2 1`: the columns' widths, when there is a number for each.
function columnWidths(argument, count) {
  const widths = argument.split(/[\s:,]+/).filter(Boolean).map(Number)
  return widths.length === count && widths.every(width => width > 0 && Number.isFinite(width)) ? widths : null
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

marked.use(...mathExtensions('html'))
marked.use(pictureSizes)
// A poll's options written as a list inside the tag (src/core/pollList.js).
marked.use({ hooks: { preprocess: markdown => expandDataTags(expandPollLists(markdown)) } })

// marked.use() prepends via unshift, so last-registered = highest priority.
// Register callout first (lowest priority) so columns and steps match before it.

let calloutLabels = CALLOUT_LABELS.en

// Ein Deck waehlt mit `lang` einen Satz Standardbeschriftungen und kann mit
// `callouts` einzelne davon ueberschreiben. Ohne Angabe bleibt es bei
// Englisch, damit bestehende Decks unveraendert aussehen. Ein Titel hinter
// dem Typ (`::: tip Eigener Titel`) sticht beides.
export function setCalloutLabels({ lang, callouts } = {}) {
  // A regional code such as de-CH uses its language's titles.
  const base = CALLOUT_LABELS[labelSetFor(lang)]
  calloutLabels = { ...base, ...(callouts ?? {}) }
}

marked.use({
  extensions: [{
    name: 'callout',
    level: 'block',
    start(src) { return src.match(/^:::/m)?.index },
    tokenizer(src) {
      const m = readDirective(src)
      if (!m) return
      const token = { type: 'callout', raw: m.raw, calloutType: m.name.toLowerCase(), title: m.argument, tokens: [] }
      this.lexer.blockTokens(m.body, token.tokens)
      return token
    },
    renderer(token) {
      const title = token.title || calloutLabels[token.calloutType] || token.calloutType
      return `<div class="callout callout-${token.calloutType}"><div class="callout-title">${escapeHtml(title)}</div>${this.parser.parse(token.tokens)}</div>\n`
    },
  }],
})

marked.use({
  extensions: [{
    name: 'columns',
    level: 'block',
    start(src) { return src.match(/^:::columns\b/m)?.index },
    tokenizer(src) {
      const m = readDirective(src, 'columns')
      if (!m) return
      const colSrcs = splitColumns(m.body)
      const token = { type: 'columns', raw: m.raw, widths: columnWidths(m.argument, colSrcs.length), columns: [] }
      for (const colSrc of colSrcs) {
        const colTokens = []
        this.lexer.blockTokens(colSrc.trim(), colTokens)
        token.columns.push(colTokens)
      }
      return token
    },
    renderer(token) {
      const cols = token.columns
        .map((colTokens, i) => `<div class="column"${token.widths ? ` style="flex: ${token.widths[i]}"` : ''}>${this.parser.parse(colTokens)}</div>`)
        .join('\n')
      return `<div class="columns">\n${cols}\n</div>\n`
    },
  }],
})

marked.use({
  extensions: [{
    name: 'steps',
    level: 'block',
    start(src) { return src.match(/^:::steps\b/m)?.index },
    tokenizer(src) {
      const m = readDirective(src, 'steps')
      if (!m) return
      const token = { type: 'steps', raw: m.raw, tokens: [] }
      this.lexer.blockTokens(m.body, token.tokens)
      return token
    },
    renderer(token) {
      let counter = 0
      const links = token.tokens.links || {}
      const parts = []
      for (const t of token.tokens) {
        if (t.type === 'space') continue
        if (t.type === 'list') {
          const tag = t.ordered ? 'ol' : 'ul'
          const items = t.items.map(item => {
            const body = this.parser.parse(Object.assign([...item.tokens], { links }))
            return `<li data-step="${counter++}">${body}</li>`
          })
          parts.push(`<${tag}>${items.join('')}</${tag}>`)
        } else {
          const html = this.parser.parse(Object.assign([t], { links }))
          parts.push(`<div data-step="${counter++}">${html}</div>`)
        }
      }
      return `<div class="steps-container">\n${parts.join('\n')}\n</div>\n`
    },
  }],
})

// `:::diagram process`: a list drawn as a diagram (core/diagram.js). Without a
// kind it knows, it is a callout of the deck's own.
marked.use({
  extensions: [{
    name: 'diagram',
    level: 'block',
    start(src) { return src.match(/^:::[ \t]*diagram\b/m)?.index },
    tokenizer(src) {
      const m = readDirective(src, 'diagram')
      const header = m && readHeader(m.argument)
      if (!header) return
      const { list, arrows } = header.kind === 'boxes' ? splitArrows(m.body) : { list: m.body, arrows: [] }
      const token = { type: 'diagram', raw: m.raw, ...header, mark: /(?:^|\s)mdeck-mark=(\S+)/.exec(m.argument)?.[1], arrows, tokens: [] }
      this.lexer.blockTokens(list, token.tokens)
      return token
    },
    renderer({ tokens, ...diagram }) {
      const draw = { parse: inner => this.parser.parse(inner), inline: inner => this.parser.parseInline(inner) }
      const lists = tokens.filter(token => token.type === 'list')
      return drawDiagram({ ...diagram, items: lists.flatMap(list => itemsOf(list, draw)), rest: draw.parse(tokens.filter(token => token.type !== 'list' && token.type !== 'space')) })
    },
  }],
})

const { image } = marked.Renderer.prototype
// The editor's marks around a text (editor/canvas) are not part of it.
const unmarked = (tokens = []) => tokens.filter(token => !(token.type === 'html' && /^<\/?mdeck-t\b/.test(token.raw)))

marked.use({
  renderer: {
    // A list that starts at another number: the themes count by themselves.
    list(token) {
      if (!token.ordered || !(token.start > 1)) return false
      return `<ol start="${token.start}" style="counter-reset: slide-ol ${token.start - 1}">\n${token.items.map(item => this.listitem(item)).join('')}</ol>\n`
    },
    code({ text: code, lang: infoString }) {
      const [lang = 'text', ...flags] = (infoString || '').split(/\s+/).filter(Boolean)
      // Where the block is in the slide's text, in the editor (editor/canvas).
      const mark = flags.find(f => f.startsWith('mdeck-mark='))?.slice(11)
      const attrs = flags.filter(f => /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(f)).map(f => `${f}=""`).join(' ')
      const encoded = (code || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      return `<codeblock lang="${escapeHtml(lang)}"${attrs ? ' ' + attrs : ''}${mark ? ` data-mdeck-i="${escapeHtml(mark)}"` : ''}>${encoded}</codeblock>`
    },
    // An item that begins in bold (`- **Title** and its text`) is marked, so a
    // theme can set the bold part as its title; bold later in an item is not.
    listitem(item) {
      const first = item.tokens[0]
      const lead = (first?.type === 'text' || first?.type === 'paragraph') && unmarked(first.tokens)[0]?.type === 'strong'
      return `<li${lead ? ' class="lead"' : ''}>${this.parser.parse(item.tokens)}</li>\n`
    },
    // A paragraph of nothing but pictures (one, or several side by side) is
    // marked, so themes can fit it into the slide or set it as a row; a
    // sentence with an icon in it stays a sentence.
    paragraph({ tokens }) {
      const content = unmarked(tokens)
      const pictures = content.some(t => t.type === 'image') && content.every(t => t.type === 'image' || t.type === 'br' || (t.type === 'text' && !t.raw.trim()))
      const sized = pictures && content.some(t => t.width)
      return `<p${pictures ? ` class="pictures${sized ? ' is-sized' : ''}"` : ''}>${this.parser.parseInline(tokens)}</p>\n`
    },
    image(token) {
      const html = image.call(this, token)
      return token.width ? html.replace(/^<img/, `<img style="width: ${token.width}%"`) : html
    },
  },
})
