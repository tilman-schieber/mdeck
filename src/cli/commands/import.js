// mdeck import: makes a talk from a PowerPoint file.
import { existsSync, readFileSync, statSync } from 'fs'
import { relative } from 'path'
import { importTalk } from '../../import/importTalk.js'
import { c, ok, err, tip } from '../ui.js'

export default async function importCommand({ positionals }) {
  const [input] = positionals()
  if (!input) { err('Name a PowerPoint file.'); tip('Usage: mdeck import <talk.pptx>'); process.exit(1) }
  if (!existsSync(input) || statSync(input).isDirectory()) { err(`File not found: ${input}`); process.exit(1) }
  let talk
  try { talk = await importTalk(process.cwd(), { name: input, data: readFileSync(input) }) }
  catch (error) { if (!error.status) throw error; err(error.message); process.exit(1) }
  const file = relative(process.cwd(), talk.file)
  console.log()
  ok(`Created ${c.cyan}${file}${c.reset} with ${talk.slides} ${talk.slides === 1 ? 'slide' : 'slides'}`)
  if (talk.left.length) {
    tip('The design is not taken over, and this needs a look:')
    for (const line of talk.left) console.log(`     ${line}`)
  }
  tip(`Next: mdeck check --render ${file} finds slides that are too full; mdeck edit ${file} changes them\n`)
}
