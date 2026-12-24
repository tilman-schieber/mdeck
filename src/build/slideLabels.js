// Each slide's number, line and heading, for messages. Also used in the
// browser (browser/), where node:fs reads the deck opened there.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseSlides, shownSlides } from '../core/parseSlides.js'
import { expandDeck } from './include.js'

// The labels of the deck as shown, its includes in place (include.js); a
// slide from an included file names that file and its line there.
export function deckLabels(slidesPath) {
  const abs = resolve(slidesPath)
  const { source, origins } = expandDeck(abs)
  const labels = slideLabels(source)
  if (!origins) return labels
  const byFile = new Map()
  const lineIn = (file, id) => {
    if (!byFile.has(file)) byFile.set(file, slideLabels(readFileSync(file, 'utf8')))
    return byFile.get(file).find(label => label.id === id)?.line ?? 1
  }
  return labels.map(label => {
    const origin = origins[label.id]
    if (!origin) return label
    return { ...label, line: lineIn(origin.file, origin.id), ...(origin.file !== abs ? { file: origin.file } : {}) }
  })
}

export function slideLabels(source) {
  // Numbered as the deck shows them: hidden slides are not.
  return shownSlides(parseSlides(source)).slides.map((slide, index) => {
    // The slide's first written line, past its settings and blank lines.
    const body = slide.bodySource ?? slide.source ?? { start: 0, end: 0 }
    let start = body.start
    while (/\s/.test(source[start] ?? '') && start < body.end) start++
    const line = source.slice(0, start).split('\n').length
    const heading = /^#{1,2}\s+(.+)$/m.exec(slide.content ?? '')?.[1]?.replace(/[*_`]/g, '').trim() ?? null
    return { number: index + 1, id: slide.id, line, heading }
  })
}
