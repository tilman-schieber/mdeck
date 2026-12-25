// mdeck pack: the deck with everything it uses as one .mdeck file.
import { mkdirSync, writeFileSync } from 'fs'
import { dirname } from 'path'
import { packDeck, packTarget } from '../../build/packDeck.js'
import { c, ok, tip } from '../ui.js'

export default async function pack({ requireInput, registryFor, outputOption }) {
  const input = requireInput('pack')
  registryFor(input)
  const { data, files, missing } = packDeck(input)
  const target = packTarget(input, outputOption())
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, data)
  ok(`Made: ${c.cyan}${target}${c.reset} (${files.length} ${files.length === 1 ? 'file' : 'files'})`)
  for (const file of missing) console.warn(`  ${c.yellow}!${c.reset}  Left out, because it is outside the deck's folder: ${file}`)
  tip(`It is for editing, with speaker notes, hidden slides and kept answers in it. For readers, use mdeck send.`)
  tip(`Open it with mdeck import, on the start page, or in the editor on the web under “New, open, your talks”.\n`)
}
