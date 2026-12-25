// What every command gets from its command line (args.js parsed it): the
// options, and helpers that find the deck and stop with a message when
// something is missing.
import { existsSync, statSync } from 'fs'
import { basename, resolve } from 'path'
import { loadRegistry } from '../extensions/discover.js'
import { ManifestError } from '../extensions/manifest.js'
import { expandedSource } from '../build/include.js'
import { shareSlides } from '../core/editDeck.js'
import { isDeckFile } from '../core/deckFiles.js'
import { openToRead, openToWork } from '../build/packedDeck.js'
import { parseSlideNumbers } from './args.js'
import { c, err, tip } from './ui.js'

// These change the deck; the others only read it.
const WORKING = ['run', 'rehearse', 'edit', 'design']

// On standard error, as results and list write data to standard output.
const warn = message => console.warn(`  ${c.yellow}!${c.reset}  ${message}`)

export function commandContext(command, parsed) {
  const { options } = parsed
  const hasFlag = (name, short = null) => !!(options[name] ?? options[short])
  const positionals = () => parsed.positionals

  // --slide 3,5-7 for build, send and pdf: only these slides, numbered as shown.
  function slideOption(input) {
    const given = options['--slide']
    if (given == null) return null
    try {
      const slides = parseSlideNumbers(given)
      if (!slides.length) throw new Error('--slide needs at least one slide number')
      shareSlides(expandedSource(resolve(input)), { slides })
      return slides
    } catch (error) { err(error.message); process.exit(1) }
  }

  // Whether a slides file is named, or slides.md is in this folder.
  const hasInput = () => positionals().length > 0 || existsSync('slides.md')

  // The slides file: the first argument that is not an option, or slides.md in
  // the current folder.
  function requireInput(cmd) {
    const input = positionals()[0] ?? (existsSync('slides.md') ? 'slides.md' : null)
    if (!input) {
      err('No slides file specified.')
      tip(`Usage: mdeck ${cmd} <slides.md>   (or run it in a folder that has a slides.md)`)
      process.exit(1)
    }
    if (!existsSync(input)) {
      err(`File not found: ${input}`)
      process.exit(1)
    }
    if (statSync(input).isDirectory()) {
      err(`${input} is a folder, not a slides file.`)
      tip(existsSync(resolve(input, 'slides.md')) ? `Usage: mdeck ${cmd} ${resolve(input, 'slides.md')}` : `Usage: mdeck ${cmd} <slides.md>`)
      process.exit(1)
    }
    return openInput(input)
  }

  // The slides file of a deck that is there: `input` itself, or for a .mdeck
  // file the one in the folder it is unpacked into (build/packedDeck.js).
  const unpackedInputs = new Map()
  function openInput(input) {
    if (!isDeckFile(input)) return input
    if (command === 'pack') { err(`${input} is packed already.`); process.exit(1) }
    if (/\.zip$/i.test(input)) {
      err(`${input} is a zip file.`)
      tip(`mdeck import ${input} makes a folder from it, to work in`)
      process.exit(1)
    }
    if (!unpackedInputs.has(input)) {
      try {
        const { path, code, outside } = WORKING.includes(command) ? openToWork(input, { say: warn }) : openToRead(input)
        unpackedInputs.set(input, path)
        if (code) warn(`${basename(input)} brings program code of its own. Open it only if you trust where it comes from.`)
        if (outside) warn('The slides name files outside their folder, which are not in this file.')
      } catch (error) {
        err(error.status ? error.message : `Could not open ${input}: ${error.message}`)
        if (error.hint) tip(error.hint)
        process.exit(1)
      }
    }
    return unpackedInputs.get(input)
  }

  return {
    command, options, positionals, hasFlag, slideOption, hasInput, requireInput, openInput, registryFor, onPort,
    outputOption: () => options['--output'] ?? null,
    serverOption: () => options['--server'],
    portOption: () => options['--port'] ?? null,
  }
}

// Runs `start`, which opens a server on `port` (--port): when something else
// has the port, says so instead of showing a stack trace.
async function onPort(port, start) {
  try { return await start() } catch (error) {
    if (error.code !== 'EADDRINUSE' && !/EADDRINUSE|already in use/.test(error.message)) throw error
    err(`Port ${port} is in use. Choose another with --port, or stop what listens there.`)
    process.exit(1)
  }
}

// Layouts, themes and palettes all come from one registry: built-ins plus the
// extensions/ folder beside the deck. Manifest problems are reported and stop
// the command instead of being skipped silently.
function registryFor(slidesPath) {
  try {
    const registry = loadRegistry(slidesPath)
    for (const warning of registry.warnings) console.warn(`  ${c.yellow}!${c.reset}  ${warning}`)
    return registry
  } catch (error) {
    if (!(error instanceof ManifestError)) throw error
    err(error.message)
    process.exit(1)
  }
}
