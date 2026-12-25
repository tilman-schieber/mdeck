// mdeck snapshot: pictures of slides as PNG files.
import { resolve, dirname, relative } from 'path'
import { parseSlideNumbers } from '../args.js'
import { packedDeck } from '../../build/packedDeck.js'
import { err } from '../ui.js'

export default async function takeSnapshots({ options, hasFlag, outputOption, requireInput }) {
  const input = requireInput('snapshot')
  try {
    const slides = parseSlideNumbers(options['--slide'] ?? '')
    if (options['--slide'] != null && !slides.length) throw new Error('--slide needs at least one slide number')
    const outDir = resolve(outputOption() ?? resolve(dirname(packedDeck(input)?.file ?? resolve(input)), '.mdeck-snapshots'))
    const appearance = hasFlag('--dark') ? 'dark' : hasFlag('--light') ? 'light' : ''
    const { snapshot } = await import('../../build/renderCheck.js')
    for (const file of await snapshot(input, { slides, outDir, appearance, sheet: hasFlag('--sheet'), drawings: !hasFlag('--no-drawings'), results: !hasFlag('--no-results') })) console.log(relative(process.cwd(), file))
  } catch (error) { err(error.message); process.exitCode = 1 }
}
