// Reads a PowerPoint file (.pptx) into slides of Markdown: headings, text,
// lists, tables, charts, pictures and speaker notes. The design stays behind,
// since the talk gets a theme. What cannot be brought along is listed in
// `left`, so nothing goes missing unnoticed. It runs in Node and in a browser.
import { dataText } from '../editor/insert.js'
import { headingText, plainText, slideText } from '../core/slideMarkdown.js'
import { arrowOf, boxShape, geometryOf, smartArt, takeDrawing, tieArrows } from './drawing.js'
import { bodyText, escapeText, inlineText, tableText } from './slideText.js'
import { parseXml } from './xml.js'
import { unzip } from './zip.js'

const refuse = message => { throw Object.assign(new Error(message), { status: 415 }) }

// The path `target` stands for in the part `from`, and a path's extension.
const pathFrom = (from, target) => {
  const parts = target.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const part of target.split('/')) if (part === '..') parts.pop(); else if (part && part !== '.') parts.push(part)
  return parts.join('/')
}
const extensionOf = path => /\.([^./]+)$/.exec(path)?.[1].toLowerCase() ?? ''

const PICTURES = { png: 'png', jpg: 'jpg', jpeg: 'jpg', jpe: 'jpg', gif: 'gif', webp: 'webp' }
// Not content: the design fills these in on every slide.
const FURNITURE = new Set(['dt', 'ftr', 'sldNum', 'hdr'])

async function openPackage(data) {
  // An old .ppt file, or a .pptx with a password, is a container of another kind.
  if (data[0] === 0xd0 && data[1] === 0xcf && data[2] === 0x11 && data[3] === 0xe0) refuse('This is an old .ppt file, or it has a password. Open it in PowerPoint and save it as .pptx without a password.')
  if (data.length < 22 || data[0] !== 0x50 || data[1] !== 0x4b) refuse('This is not a PowerPoint file. Choose a .pptx file.')
  const files = await unzip(data, name => /\.(?:xml|rels)$/.test(name) || Object.hasOwn(PICTURES, extensionOf(name)))
  const parsed = new Map(), text = new TextDecoder()
  const read = path => files.get(path.toLowerCase())
  const part = path => {
    if (!parsed.has(path)) parsed.set(path, read(path) && parseXml(text.decode(read(path))))
    return parsed.get(path)
  }
  // The files a part points to: { id: { type, target, external } }.
  const links = path => Object.fromEntries((part(path.replace(/([^/]*)$/, '_rels/$1.rels'))?.all('Relationship') ?? []).map(({ attrs }) => {
    const external = attrs.TargetMode === 'External'
    return [attrs.Id, { type: attrs.Type?.split('/').at(-1), external, target: external ? attrs.Target : pathFrom(path, attrs.Target ?? '') }]
  }))
  const linked = (path, type) => Object.values(links(path)).find(link => link.type === type && !link.external)?.target
  return { read, part, links, linked }
}

const placeholderOf = shape => shape.children.find(child => /^nv\w*Pr$/.test(child.name))?.child('nvPr', 'ph')?.attrs ?? null
const nameOf = shape => shape.children.find(child => /^nv\w*Pr$/.test(child.name))?.child('cNvPr')?.attrs ?? {}
const isTitle = type => type === 'title' || type === 'ctrTitle'

const xfrmOf = shape => (shape?.child('spPr') ?? shape?.child('grpSpPr') ?? shape)?.child('xfrm')
function boxOf(xfrm, off = 'off', ext = 'ext') {
  const at = xfrm?.child(off)?.attrs, size = xfrm?.child(ext)?.attrs
  return at && size ? { x: Number(at.x), y: Number(at.y), w: Number(size.cx), h: Number(size.cy) } : null
}

// The placeholder of a layout or master that `ph` takes its place and style from.
function matching(tree, ph) {
  const shapes = tree?.all('sp') ?? []
  const type = ph.type ?? 'body', same = other => other === type || (isTitle(other) && isTitle(type)) || (other === 'body' && ['obj', 'subTitle', 'body'].includes(type))
  return (ph.idx != null && shapes.find(shape => placeholderOf(shape)?.idx === ph.idx)) || shapes.find(shape => { const its = placeholderOf(shape); return its && same(its.type ?? 'body') })
}

// Alternative text, unless PowerPoint made it up from a file name.
const altOf = shape => (nameOf(shape).descr ?? '').replace(/\s+/g, ' ').replace(/\s*(?:Description automatically generated|AI-generated content may be incorrect\.?)(?: with \w+ confidence)?\s*/gi, '').trim().replace(/^\S*(?:\.(?:png|jpe?g|gif|tiff?|bmp|emf|wmf)|:\/\/\S*)$/i, '')

const overlap = (a, b, at, size) => Math.min(a[at] + a[size], b[at] + b[size]) - Math.max(a[at], b[at])
// Groups that a straight line can part, along `at`; a slight overlap is allowed.
function cut(items, at, size) {
  const groups = []
  for (const item of [...items].sort((a, b) => a.box[at] - b.box[at])) {
    const last = groups.at(-1)
    if (last?.some(other => overlap(item.box, other.box, at, size) > 0.15 * Math.min(item.box[size], other.box[size]))) last.push(item)
    else groups.push([item])
  }
  return groups
}
// Reading order: row by row, and in a row column by column.
function inOrder(items) {
  if (items.length < 2) return items
  const rows = cut(items, 'y', 'h')
  if (rows.length > 1) return rows.flatMap(inOrder)
  const columns = cut(items, 'x', 'w')
  return columns.length > 1 ? columns.flatMap(inOrder) : [...items].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
}
// Two or three columns beside each other over a good part of their height, or null.
function columnsOf(items) {
  const columns = cut(items, 'x', 'w')
  if (columns.length < 2 || columns.length > 3) return null
  const spans = columns.map(column => { const y = Math.min(...column.map(item => item.box.y)); return { y, h: Math.max(...column.map(item => item.box.y + item.box.h)) - y, w: Math.max(...column.map(item => item.box.w)) } })
  const beside = spans.every((span, i) => !i || overlap(span, spans[i - 1], 'y', 'h') > 0.4 * Math.min(span.h, spans[i - 1].h))
  return beside ? { columns: columns.map(inOrder), widths: spans.map(span => span.w) } : null
}

// A chart's values by their number; those past MAX_ROWS are left out here, and
// the chart with them (chartText).
const MAX_ROWS = 200
const isFar = point => !(Number(point.attrs.idx) < MAX_ROWS)
const cached = cache => { const values = []; for (const point of cache?.all('pt') ?? []) if (!isFar(point)) values[Number(point.attrs.idx)] = point.child('v')?.text ?? ''; return values }
const cacheOf = element => ['strRef', 'numRef'].map(name => element?.child(name)?.child(name === 'strRef' ? 'strCache' : 'numCache')).find(Boolean) ?? element?.child('strLit') ?? element?.child('numLit') ?? element?.child('multiLvlStrRef', 'multiLvlStrCache', 'lvl')
const allText = element => element ? [...element.deep('p')].map(p => [...p.deep('t')].map(t => t.text).join('')).join(' ').trim() : ''

// A chart as mdeck draws it from its numbers, or else as a table of them.
function chartText(space) {
  const chart = space?.child('chart'), plots = (chart?.child('plotArea')?.children ?? []).filter(child => child.name.endsWith('Chart'))
  const series = plots.flatMap(plot => plot.all('ser'))
  if (!series.length || series.some(ser => [...ser.deep('pt')].some(isFar))) return null
  const numbers = element => {
    // As many decimals as the chart's own format shows, or a few without one.
    const cache = cacheOf(element), format = cache?.child('formatCode')?.text ?? '', percent = format.includes('%')
    const decimals = /0\.(0+)/.exec(format)?.[1].slice(0, 10).length ?? (/^[#,]*0/.test(format) ? 0 : null)
    return cached(cache).map(value => {
      if (value === '' || !Number.isFinite(Number(value))) return value
      const number = Number(value) * (percent ? 100 : 1)
      return `${Number(decimals != null ? number.toFixed(decimals) : Number.isInteger(number) ? number : number.toPrecision(Math.max(4, String(Math.trunc(Math.abs(number))).length)))}${percent ? '%' : ''}`
    })
  }
  const cells = series.map(ser => ({ name: cached(cacheOf(ser.child('tx')))[0] ?? ser.child('tx', 'v')?.text ?? '', values: numbers(ser.child('val') ?? ser.child('yVal')) }))
  const names = cached(cacheOf(series[0].child('cat') ?? series[0].child('xVal')))
  const length = Math.max(names.length, ...cells.map(cell => cell.values.length))
  if (!length) return null
  const rows = [[' ', ...cells.map((cell, i) => cell.name || (cells.length > 1 ? `Series ${i + 1}` : 'Value'))],
    ...Array.from({ length }, (_, i) => [names[i] ?? String(i + 1), ...cells.map(cell => cell.values[i] ?? '')])].map(row => row.map(cell => cell.replace(/\s+/g, ' ')))
  const title = allText(chart.child('title')), kind = plots.length === 1 && /^(bar|line)/.exec(plots[0].name)?.[1]
  // Text that would end the tag or start a block in it goes into a table.
  const drawn = kind && ![title, ...rows.flat()].some(cell => /[<>]|^(?::::|```|~~~)/.test(cell)) && dataText({ show: kind, title, rows: [[rows[0][0].trim() || 'Category', ...rows[0].slice(1)], ...rows.slice(1)] })
  if (drawn && drawn.text) return drawn.text
  return [title && `**${escapeText(title)}**`, tableText(rows.map(row => row.map(escapeText)))].filter(Boolean).join('\n\n')
}

// The words of a SmartArt drawing by its levels: [{ text, items }].
function smartArtPoints(model) {
  const points = new Map((model?.child('ptLst')?.all('pt') ?? []).map(point => [point.attrs.modelId, point]))
  const under = {}
  for (const { attrs } of model?.child('cxnLst')?.all('cxn') ?? []) if ((attrs.type ?? 'parOf') === 'parOf') (under[attrs.srcId] ??= []).push(attrs)
  const seen = new Set()
  const walk = (id, list) => {
    for (const { destId } of (under[id] ?? []).sort((a, b) => a.srcOrd - b.srcOrd)) {
      if (seen.has(destId)) continue
      seen.add(destId)
      const text = escapeText(allText(points.get(destId)?.child('t')))
      const item = { text, items: [] }
      if (text) list.push(item)
      walk(destId, text ? item.items : list)
    }
  }
  const top = []
  for (const [id, point] of points) if (point.attrs.type === 'doc') walk(id, top)
  return top
}

function readSlide(pack, path, { size, report }) {
  const slide = pack.part(path), links = pack.links(path), linkOf = id => links[id]?.external ? links[id].target : null
  const layoutPath = pack.linked(path, 'slideLayout'), layout = layoutPath && pack.part(layoutPath)
  const masterPath = layoutPath && pack.linked(layoutPath, 'slideMaster'), master = masterPath && pack.part(masterPath)
  const layoutTree = layout?.child('cSld', 'spTree'), masterTree = master?.child('cSld', 'spTree')
  const items = [], headings = [], arrows = []
  let shapes = 0

  const place = box => box ?? { x: 0, y: size.h, w: size.w, h: 1 }
  const picture = (shape, blip, box, fill) => {
    if (blip?.attrs['r:link'] && !blip.attrs['r:embed']) return report('a picture is left out; the file only links to it')
    const target = links[blip?.attrs['r:embed']]?.target
    if (!target) return
    const type = PICTURES[extensionOf(target)], data = type && pack.read(target)
    if (!data?.length) return report(type ? 'a picture is missing from the file' : `a picture is left out; browsers do not show its format (${extensionOf(target).toUpperCase() || 'unknown'})`)
    const crop = Object.values(fill?.child('srcRect')?.attrs ?? {}).some(value => Number(value) > 1000)
    items.push({ picture: { source: target, type, data, alt: altOf(shape) }, crop, box: place(box) })
  }

  const text = (shape, box, ph) => {
    const body = shape.child('txBody')
    if (!body) return
    const type = ph?.type
    if (isTitle(type)) { const heading = body.all('p').map(p => inlineText(p, linkOf, { heading: true })).filter(Boolean).join(' '); if (heading) headings.push(heading); return }
    const from = ph ? [matching(layoutTree, ph), matching(masterTree, ph)] : []
    const styles = ph ? master?.child('txStyles', 'bodyStyle') : null
    const inherited = level => [shape.child('txBody', 'lstStyle'), ...from.map(other => other?.child('txBody', 'lstStyle')), type === 'subTitle' ? null : styles].map(style => style?.child(`lvl${level + 1}pPr`))
    const markdown = bodyText(body, { linkOf, inherited })
    if ([...body.deep('oMath')].length) report('a formula is now plain characters')
    if (markdown) items.push({ text: markdown, subtitle: type === 'subTitle', free: !ph, box: place(box), ...(!ph && { id: nameOf(shape).id, geometry: geometryOf(shape), shape: boxShape(shape) }) })
    else if (!ph) shapes++
  }

  const walk = (tree, toSlide) => {
    for (let shape of tree?.children ?? []) {
      if (shape.name === 'AlternateContent') {
        const choice = shape.child('Choice'), chosen = choice?.children[0], fallback = shape.child('Fallback')?.children[0]
        // Newer charts and drawings come with a picture for older programs. A
        // text with a formula in it stays text.
        const words = chosen && [...chosen.deep('r')].some(run => run.child('t')?.text.trim())
        if (/^cx/.test(choice?.attrs.Requires ?? '')) { report('a chart is left out'); continue }
        shape = words || !fallback ? chosen : fallback
        if (!shape) continue
      }
      if (nameOf(shape).hidden === '1') continue
      const ph = placeholderOf(shape)
      if (ph && FURNITURE.has(ph.type)) continue
      let box = boxOf(xfrmOf(shape))
      if (box) box = toSlide(box)
      else if (ph) box = boxOf(xfrmOf(matching(layoutTree, ph))) ?? boxOf(xfrmOf(matching(masterTree, ph)))
      if (shape.name === 'grpSp') {
        const inner = box && boxOf(xfrmOf(shape), 'chOff', 'chExt')
        const sx = inner?.w ? box.w / inner.w : 1, sy = inner?.h ? box.h / inner.h : 1
        walk(shape, inner ? b => ({ x: box.x + (b.x - inner.x) * sx, y: box.y + (b.y - inner.y) * sy, w: b.w * sx, h: b.h * sy }) : toSlide)
      } else if (shape.name === 'pic') {
        const media = shape.child('nvPicPr', 'nvPr')?.children.find(child => /^(video|audio|wav)/.test(child.name) || child.name === 'quickTimeFile')
        if (media) report(/^(audio|wav)/.test(media.name) ? 'a sound is left out' : 'a video is left out; its preview picture is there')
        if (!media || !/^(audio|wav)/.test(media.name)) picture(shape, shape.child('blipFill', 'blip'), box, shape.child('blipFill'))
      } else if (shape.name === 'sp') {
        const fill = shape.child('spPr', 'blipFill')
        if (fill && !fill.child('tile')) picture(shape, fill.child('blip'), box, fill)
        const before = items.length, bare = shapes
        text(shape, box, ph)
        const arrow = items.length === before && !ph && arrowOf(shape, box)
        if (arrow) { arrows.push(arrow); shapes = bare }
      } else if (shape.name === 'cxnSp') { const arrow = arrowOf(shape, box); if (arrow) arrows.push(arrow) }
      else if (shape.name === 'contentPart') report('handwriting is left out')
      else if (shape.name === 'graphicFrame') {
        const data = shape.child('graphic', 'graphicData'), kind = data?.attrs.uri?.split('/').at(-1)
        const add = (markdown, missing) => markdown ? items.push({ text: markdown, wide: true, box: place(box) }) : report(missing)
        if (data?.child('tbl')) {
          const rows = data.child('tbl').all('tr').map(row => row.all('tc').map(cell => cell.attrs.hMerge || cell.attrs.vMerge ? '' : (cell.child('txBody')?.all('p') ?? []).map(p => inlineText(p, linkOf)).filter(Boolean).join('<br>')))
          if (rows.flat().some(Boolean)) add(tableText(rows))
        } else if (kind === 'chart') add(chartText(pack.part(links[data.child('chart')?.attrs['r:id']]?.target ?? '')), 'a chart is left out')
        else if (kind === 'diagram') {
          const part = id => pack.part(links[data.child('relIds')?.attrs[id]]?.target ?? '')
          const points = smartArtPoints(part('r:dm')), { text, diagram } = smartArt(part('r:lo')?.attrs.uniqueId, points)
          add(points.length && text, 'a SmartArt drawing is left out')
          if (points.length) report(diagram ? 'a SmartArt drawing is now a diagram in the design of the talk' : 'a SmartArt drawing is now a list of its words')
        }
        else {
          // An embedded document shows a picture of itself.
          const blip = [...(data?.deep('blip') ?? [])][0]
          report(blip ? 'an embedded document is left out, but for its picture' : 'an embedded document is left out')
          if (blip) picture(shape, blip, box)
        }
      }
    }
  }
  walk(slide.child('cSld', 'spTree'), box => box)
  if (slide.child('cSld', 'bg', 'bgPr', 'blipFill')) report('the background picture is left out')

  const notesPath = pack.linked(path, 'notesSlide')
  const notesBody = notesPath && pack.part(notesPath)?.child('cSld', 'spTree')?.all('sp').find(shape => placeholderOf(shape)?.type === 'body')?.child('txBody')
  const notesLinks = notesPath ? pack.links(notesPath) : {}
  return {
    kind: layout?.attrs.type, heading: headings.join(' '), items, arrows, shapes,
    hidden: ['0', 'false'].includes(slide.attrs.show),
    notes: notesBody ? bodyText(notesBody, { linkOf: id => notesLinks[id]?.external ? notesLinks[id].target : null, inherited: () => [] }) : '',
  }
}

const isPlain = item => item.text && !item.wide && !/^\s*(?:- |\d+\. )/.test(item.text)

// The heading of a slide whose title is an ordinary text box: a short line of
// its own above everything else.
function takeHeading(items) {
  const [top] = [...items].sort((a, b) => a.box.y - b.box.y)
  if (!top || !isPlain(top) || top.tied || top.text.length > 90 || /\n|<br>|\]\(/.test(top.text) || items.some(item => item !== top && item.box.y < top.box.y + top.box.h / 2)) return ''
  items.splice(items.indexOf(top), 1)
  return top.text.replace(/\*\*|<\/?strong>/g, '')
}

// The words in the shapes of a drawing, which make no sense as paragraphs:
// gathered into one line, each once.
function gatherLabels(items) {
  const labels = items.filter(item => item.free && isPlain(item) && item.text.length <= 60)
  if (labels.length < 6) return false
  const y = Math.max(...items.map(item => item.box.y + item.box.h))
  const words = inOrder(labels).map(item => item.text.replace(/\*\*|<\/?strong>/g, '').replace(/\n+|<br>/g, ' '))
  const text = [...new Set(words)].join(' · ')
  const rest = items.filter(item => !labels.includes(item))
  items.splice(0, items.length, ...rest, { text, wide: true, last: true, box: { x: 0, y, w: 1, h: 1 } })
  return true
}

const quote = text => JSON.stringify(text)
const block = (name, text) => `:::${name}\n${text}\n:::`

// A slide's Markdown. `pathOf(picture)` gives the path of a picture.
function slideMarkdown({ kind, heading, items, notes, hidden }, { size, first, chapter, pathOf }) {
  const settings = [], props = []
  const show = item => item.picture ? `![${escapeText(item.picture.alt)}](${pathOf(item.picture)})` : item.text
  // Pictures that follow each other stand side by side.
  const join = list => list.reduce((parts, item, i) => { i && item.picture && list[i - 1].picture ? parts[parts.length - 1] += ` ${show(item)}` : parts.push(show(item)); return parts }, []).join('\n\n')
  const setPicture = (item, more = []) => props.push(`image: ${quote(pathOf(item.picture))}`, ...(item.picture.alt ? [`alt: ${quote(item.picture.alt)}`] : []), ...more)
  const area = item => (item.box.w * item.box.h) / (size.w * size.h)
  const last = items.filter(item => item.last)
  items = items.filter(item => !item.last)
  const pictures = items.filter(item => item.picture), cover = pictures.find(item => area(item) > 0.8)
  const others = items.filter(item => item !== cover)
  // Some talks use the title layout for every slide.
  const opening = first || (items.every(item => isPlain(item) || item.picture) && items.filter(item => item.text).length < 3 && items.map(item => item.text ?? '').join('').length < 250)
  let body
  if (!last.length && heading && ((kind === 'title' && opening) || (first && items.every(item => item.subtitle || item.picture)))) {
    settings.push('layout: title')
    const largest = [...pictures].sort((a, b) => area(b) - area(a))[0]
    if (largest) setPicture(largest, largest === cover ? [] : ['fit: contain'])
    const rest = inOrder(items.filter(item => item !== largest)), subtitle = rest.find(item => item.subtitle)
    const [lead, ...more] = subtitle?.text.split('\n\n') ?? []
    body = [lead && (/^(?:- |\d+\. )/.test(lead) ? lead : `## ${headingText(lead.replace(/<br>/g, ' '))}`), ...more, join(rest.filter(item => item !== subtitle))].filter(Boolean).join('\n\n')
  } else if (kind === 'secHead' && heading && !pictures.length) {
    settings.push('layout: chapter', `number: ${chapter()}`)
    body = join(inOrder(items))
  } else if (cover && others.length < 3 && others.every(item => item.text && !item.wide && item.text.length < 300)) {
    settings.push('layout: full-bleed-image')
    setPicture(cover, [...(area(cover) > 0.97 ? [] : ['fit: contain']), ...(heading || others.length ? ['overlay: true'] : [])])
    body = join(inOrder(others))
  } else {
    const parts = columnsOf(items)
    if (parts?.columns.length === 2) {
      const [left, right] = parts.widths, share = left / (left + right)
      settings.push('layout: split')
      if (share < 0.4 || share > 0.6) props.push(`ratio: ${share < 0.5 ? '[1, 2]' : '[2, 1]'}`)
      body = ['left', 'right'].map((side, i) => block(`slot ${side}`, join(parts.columns[i]))).join('\n\n')
    } else if (parts) body = block('columns', parts.columns.map(join).join('\n+++\n'))
    else body = join(inOrder(items))
  }
  body = [body, ...last.map(show)].filter(Boolean).join('\n\n')
  if (hidden) settings.push('hidden: true')
  if (props.length) settings.push('props:', ...props.map(prop => `  ${prop}`))
  const text = [settings.length && block('meta', settings.join('\n')), heading && `# ${headingText(heading)}`, body, notes && block('notes', notes)].filter(Boolean).join('\n\n').replace(/^(:::meta[\s\S]*?\n:::)\n\n/, '$1\n')
  // An empty slide needs a setting to count as one, and the numbers in `left` count it.
  return `${slideText(text) || block('meta', 'layout: generic')}\n`
}

/**
 * Reads the bytes of a .pptx file: { title, width, height, slides, pictures, left }.
 * `slides` are Markdown; `pictures` are the files they name, [{ path, data }];
 * `left` lists what stayed behind: [{ text, slides }].
 */
export async function readPptx(data) {
  try { return await readTalk(data) } catch (error) {
    if (error.status) throw error
    // Something in the file that no PowerPoint writes.
    throw Object.assign(new Error('mdeck cannot read this PowerPoint file. Saving it again in PowerPoint may help.', { cause: error }), { status: 400 })
  }
}

async function readTalk(data) {
  const pack = await openPackage(data)
  const main = pack.linked('', 'officeDocument'), deck = main && pack.part(main)
  if (deck?.name !== 'presentation') refuse('This is not a PowerPoint file. Choose a .pptx file.')
  const cx = Number(deck.child('sldSz')?.attrs.cx) || 12192000, cy = Number(deck.child('sldSz')?.attrs.cy) || 6858000, size = { w: cx, h: cy }
  const links = pack.links(main), left = new Map()
  const paths = (deck.child('sldIdLst')?.all('sldId') ?? []).map(({ attrs }) => links[attrs['r:id']]?.target).filter(path => path && pack.part(path))
  if (!paths.length) refuse('There are no slides in this file')
  const reporter = number => text => { if (!left.has(text)) left.set(text, new Set()); left.get(text).add(number) }
  const slides = paths.map((path, i) => readSlide(pack, path, { size, report: reporter(i + 1) }))

  // A small picture on most slides is a logo, which belongs to the design.
  const uses = new Map()
  for (const { items } of slides) for (const source of new Set(items.filter(item => item.picture).map(item => item.picture.source))) uses.set(source, (uses.get(source) ?? 0) + 1)
  const isLogo = item => item.picture && uses.get(item.picture.source) > Math.max(2, slides.length / 2) && (item.box.w * item.box.h) / (cx * cy) < 0.05
  slides.forEach((slide, i) => {
    for (const item of slide.items) {
      if (isLogo(item)) reporter(i + 1)('a small picture on most slides, such as a logo, is left out')
      else if (item.crop) reporter(i + 1)('a cropped picture shows all of itself again')
    }
    slide.items = slide.items.filter(item => !isLogo(item))
    tieArrows(slide, size)
    slide.heading ||= takeHeading(slide.items)
    const { made, lost } = takeDrawing(slide, size), report = reporter(i + 1)
    if (made) report('a drawing made of shapes is now a diagram in the design of the talk')
    else if (gatherLabels(slide.items)) report('a drawing made of shapes is now one line with its words')
    if (lost) report('arrows that join no texts are left out')
    // One or two are an ornament, of which nobody misses anything.
    if (slide.shapes + (made ? 0 : slide.arrows.filter(({ start, end }) => !start && !end).length) > 2) report('lines and shapes without words are left out')
  })

  const pictures = new Map(), names = new Set()
  let chapters = 0
  const markdown = slides.map((slide, i) => slideMarkdown(slide, {
    size, first: i === 0, chapter: () => ++chapters,
    pathOf({ source, type, data }) {
      if (!pictures.has(source)) {
        let path, n = 1
        do path = `./img/slide-${i + 1}${n > 1 ? `-${n}` : ''}.${type}`; while (n++ && names.has(path))
        names.add(path)
        pictures.set(source, { path, data })
      }
      return pictures.get(source).path
    },
  }))
  const heading = plainText(slides[0].heading.replace(/<[^>]+>/g, ''))
  return { title: heading, width: 1920, height: Math.round((1920 * cy) / cx), slides: markdown, pictures: [...pictures.values()], left: [...left].map(([text, numbers]) => ({ text, slides: [...numbers] })) }
}
