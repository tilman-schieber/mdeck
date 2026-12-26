// Stands in for src/runtime/isolated/scriptAddress.js: the built script.
export const SCRIPT = './_mdeck/part.js'
// Its text, to be written into each frame: a sandboxed frame is out of the
// service worker's reach, so without a network it could not load a file. The
// page's rules allow it by its hash (vite.config.js). A page for readers
// (readerFile.js) has no frames.
export let SCRIPT_TEXT = null
// Not awaited while this module loads: when a frame is taken away at that
// moment, Safari never ends loading it and the whole editor stands still.
export async function readPartScript() {
  if (document.getElementById('mdeck-deck')) return
  SCRIPT_TEXT = await fetch(SCRIPT).then(answer => answer.ok ? answer.text() : null).catch(() => null)
}
