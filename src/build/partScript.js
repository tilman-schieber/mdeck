// The script inside the frames of isolated parts (src/runtime/isolated), all
// in one file: `mdeck edit` builds it when a proposed part is first shown,
// the browser-only editor has it among its files.
import { build } from 'vite'
import { resolve } from 'node:path'
import preact from './preact.js'
import { runtimeRoot } from '../paths.js'

// What the runtime reads of a deck is not there: a frame gets what it draws.
const EMPTY = 'export default {}\nexport const layouts = {}, themes = {}, palettes = {}, dataviews = {}, languages = {}, sample = null, language = null, inkFileName = ""'

export function partScriptConfig() {
  return {
    configFile: false,
    root: runtimeRoot,
    logLevel: 'warn',
    publicDir: false,
    plugins: [{
      name: 'mdeck:part-script',
      enforce: 'pre',
      resolveId: id => id.startsWith('virtual:') ? `\0${id}` : id.endsWith('.css') || id.includes('.css?') ? '\0no-styles' : undefined,
      // The page's styles come with each part (IsolatedPart.jsx).
      load: id => id.startsWith('\0virtual:') ? EMPTY : id === '\0no-styles' ? 'export default ""' : undefined,
    }, preact()],
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      write: false, target: 'esnext', emptyOutDir: false, copyPublicDir: false,
      lib: { entry: resolve(runtimeRoot, 'isolated/frame.jsx'), formats: ['iife'], name: 'mdeckPart', fileName: () => 'part.js' },
    },
  }
}

let built = null
/** The script's text, built once. */
export function partScript() {
  return built ??= build(partScriptConfig()).then(result => {
    const { output } = [result].flat()[0]
    return output.find(file => file.type === 'chunk').code
  }).catch(error => { built = null; throw error })
}
