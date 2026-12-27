// Drawings: those that came with the deck, and those made in this browser,
// which the deck runtime keeps as a list of changes (ink/controller.js).
import { applyOp, emptyInk, inkFileFor, normalizeInk } from '../src/core/ink.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { deckRoot } from './paths.js'
import { files } from './node/fs.js'

const LOG = 'mdeck-ink:'

export function savedInk({ file, source }) {
  const { width = 1920, height = 1080 } = parseSlides(source).deckConfig ?? {}
  try { return normalizeInk(JSON.parse(files.get(inkFileFor(`${deckRoot}/${file}`)) ?? 'null'), { width, height }) } catch (error) {
    console.warn(error)
    return emptyInk({ width, height })
  }
}

export const inkLogKey = deck => `${LOG}${inkFileFor(deck.file)}:${new URL('./', location.href).pathname}`

// The drawings as `mdeck run` would have saved them, or null without new ones.
export function drawnInk(deck, storage = localStorage) {
  let log = []
  try { log = JSON.parse(storage.getItem(inkLogKey(deck)) ?? '[]') } catch {}
  return log.length ? log.reduce(applyOp, savedInk(deck)) : null
}

/** What tells one state of the drawings made in this browser from another, or null without any. */
export const inkLog = (deck, storage = localStorage) => { const log = storage.getItem(inkLogKey(deck)); return log && log !== '[]' ? log : null }
export const isInkLog = key => key.startsWith(LOG)

// Another deck may have a file and slides of the same names.
export function forgetInk(storage = localStorage) {
  for (const key of Object.keys(storage)) if (key.startsWith(LOG)) storage.removeItem(key)
}
