// mdeck import: makes a talk from a PowerPoint file, or unpacks a .mdeck file.
import { existsSync, readFileSync, statSync, writeFileSync } from 'fs'
import { relative } from 'path'
import { importTalk } from '../../import/importTalk.js'
import { isDeckFile } from '../../core/deckFiles.js'
import { findChrome } from '../../build/chrome.js'
import { fullSlides } from '../../build/renderCheck.js'
import { compactSlides } from '../../core/compact.js'
import { parseSlides, shownSlides } from '../../core/parseSlides.js'
import { c, ok, err, tip } from '../ui.js'

export default async function importCommand({ positionals }) {
  const [input] = positionals()
  if (!input) { err('Name a PowerPoint or .mdeck file.'); tip('Usage: mdeck import <talk.pptx | talk.mdeck>'); process.exit(1) }
  if (!existsSync(input) || statSync(input).isDirectory()) { err(`File not found: ${input}`); process.exit(1) }
  let talk
  try { talk = await importTalk(process.cwd(), { name: input, data: readFileSync(input), trusted: true }) }
  catch (error) { if (!error.status) throw error; err(error.message); process.exit(1) }
  const file = relative(process.cwd(), talk.file)
  console.log()
  ok(`Created ${c.cyan}${file}${c.reset} with ${talk.slides} ${talk.slides === 1 ? 'slide' : 'slides'}`)
  if (talk.left.length) {
    tip(isDeckFile(input) ? 'This needs a look:' : 'The design is not taken over, and this needs a look:')
    for (const line of talk.left) console.log(`     ${line}`)
  }
  if (talk.code) tip('This deck brings program code of its own. Run or edit it only if you trust where it comes from.')
  if (isDeckFile(input)) return tip(`Next: mdeck edit ${file}\n`)
  const looked = findChrome() ? await makeRoom(talk.file) : null
  if (!looked) return tip(`Next: mdeck edit ${file} shows the slides that are too full and what can be done about them\n`)
  const numbers = list => `${list.length === 1 ? 'Slide' : 'Slides'} ${list.join(', ')}`
  if (looked.compact.length) tip(`${numbers(looked.compact)} got smaller text to fit (compact in the settings of a slide)`)
  if (looked.full.length) tip(`${numbers(looked.full)} ${looked.full.length === 1 ? 'is' : 'are'} still too full: split or shorten ${looked.full.length === 1 ? 'it' : 'them'} in the editor`)
  tip(`Next: mdeck edit ${file}\n`)
}

// Makes the slides that are too full compact, where that is enough. Returns
// the numbers of these and of those still too full, or null when the slides
// could not be looked at.
async function makeRoom(file) {
  tip('Looking for slides that are too full, in Chrome…')
  try {
    const deck = parseSlides(readFileSync(file, 'utf8')), shown = shownSlides(deck).slides
    // Hidden slides are not in what Chrome shows.
    const found = [...await fullSlides(file)].map(([index, size]) => [deck.slides.findIndex(({ id }) => id === shown[index].id), size])
    const sizes = new Map(found.filter(([, size]) => size))
    if (sizes.size) writeFileSync(file, compactSlides(deck, sizes))
    return { compact: [...sizes.keys()].map(index => index + 1), full: found.filter(([, size]) => !size).map(([index]) => index + 1) }
  } catch { return null }
}
