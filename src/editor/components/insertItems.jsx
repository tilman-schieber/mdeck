import { h } from 'preact'
import { NEW } from '../objects.js'
import { roomFor } from '../insert.js'
import { pictures } from './choicePictures.jsx'

// Everything that can be put on a slide, by what it is for. The things with
// `inline` go into the text at the caret, the others below what is selected.
const ASK = { title: 'Ask the audience', items: [
  ['poll', 'Multiple choice', 'people'], ['scale', 'Scale', 'chart'], ['numeric', 'Number', 'numbered-list'], ['wordcloud', 'Word cloud', 'text'], ['question', 'Open question', 'guides'], ['pinpoint', 'Tap on a picture', 'finger'], ['join', 'Code to join', 'phone', 'A code people scan to answer the questions'],
] }
const GROUPS = [
  { title: 'Text', items: [['heading', 'Heading', 'heading'], ['list', 'List', 'list'], ['columns', 'Columns', 'columns'], ['box', 'Box', 'box', 'A note, tip or warning with a frame'], ['quote', 'Quote', 'quote']] },
  { title: 'Diagrams', items: [['process', 'Steps', 'next', 'Boxes in a row, with arrows from one to the next'], ['timeline', 'Timeline', 'steps', 'Dates on a line, with what happened'], ['cycle', 'Cycle', 'reset', 'Steps that begin again'], ['tree', 'Tree', 'indent', 'Who belongs to whom: an organization, or the parts of a whole'], ['boxes', 'Boxes and arrows', 'box', 'Boxes that you drag where you like and connect with arrows']] },
  { title: 'Numbers', items: [['chart', 'Bar chart', 'chart'], ['linechart', 'Line chart', 'chart'], ['datafile', 'Chart from a file', 'chart', 'A CSV or Excel file'], ['figures', 'Key figures', 'numbered-list', 'One to four large numbers'], ['numbers', 'Table of numbers', 'table', 'Aligned, sorted and highlighted by mdeck'], ['textTable', 'Table to write in', 'table']] },
  { title: 'Code and science', items: [['code', 'Code', 'code'], ['codeRun', 'Code to run', 'play', 'You or your readers change it on the slide and run it: Python or JavaScript'], ['formula', 'Formula', 'formula'], ['inlineFormula', 'Formula in the text', 'formula'], ['theorem', 'Theorem or proof', 'box']] },
  { title: 'Sources and notes', items: [['citation', 'Citation', 'reader', 'Cites a work of your sources in the text'], ['footnote', 'Footnote', 'footnote'], ['bibliography', 'List of references', 'reader']] },
  { title: 'Pictures and media', items: [['picture', 'Picture', 'picture'], ['drawing', 'Drawing by AI', 'pen', 'From your description, in the colors of your theme'], ['video', 'Video', 'play'], ['qrcode', 'QR code', 'join']] },
]
const INLINE = { inlineFormula: 'formula', footnote: 'footnote' }

/** What a new thing is written as; `takenRooms` are the names of the questions there are. */
export const newMarkdown = (what, takenRooms) => ({ heading: '# Heading', list: '- First\n- Second' })[what] ?? NEW[what](wanted => roomFor(wanted, takenRooms))
/** What a thing of the text asks for at the caret, or undefined. */
export const inlineThing = what => INLINE[what]

const listed = (groups, insert) => groups.flatMap(({ title, items }) => [{ title }, ...items.map(([what, label, icon, hint]) => ({ label, icon, hint, picture: pictures[what], run: () => insert(what) }))])
export const askItems = insert => listed([ASK], insert)
/** All of it; `parts` are the names of the deck's own components. */
export const insertItems = (insert, parts = []) => [...listed([...GROUPS, ASK], insert),
  ...(parts.length ? [{ title: 'Parts of this talk' }, ...parts.map(name => ({ label: name, icon: 'box', picture: pictures.own, run: () => insert({ part: name }) }))] : [])]
/** What there is as Markdown of its own, for the text of a slide (MarkdownArea.jsx). */
export const markdownItems = insert => {
  const written = groups => groups.map(group => ({ ...group, items: group.items.filter(([what]) => what in NEW || ['heading', 'list'].includes(what)) }))
  return listed(written([...GROUPS, ASK]), insert).map(({ picture, hint, ...item }) => item)
}
