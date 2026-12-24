// A PowerPoint file as a talk of its own: the slides' text, the pictures
// beside it and what stayed behind. Runs in Node and in a browser; writing
// the files is up to the caller.
import { newDeckText } from '../cli/newDeck.js'
import { readPptx } from './pptx.js'

const lineFor = ({ text, slides }) => `${slides.length === 1 ? 'Slide' : 'Slides'} ${slides.slice(0, 8).join(', ')}${slides.length > 8 ? ` and ${slides.length - 8} more` : ''}: ${text}`

// `name` is the file's name without its extension. Returns `text`, the
// slides file; `slides`, how many it has; `pictures` as [{ path, data }]; and
// `left`, what stayed behind, as lines of text.
export async function pptxTalk(name, data) {
  const { title, width, height, slides, pictures, left } = await readPptx(data)
  return { text: newDeckText({ theme: 'neue', title: title || name || 'Talk', layouts: [], slides, width, height }), slides: slides.length, pictures, left: left.map(lineFor) }
}
