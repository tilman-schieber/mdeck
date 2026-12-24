import { defineConfig } from 'vite'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import preact from '../src/build/preact.js'
import { baseConfig } from '../src/build/config.js'
import { slidesPlugin } from '../src/build/slidesPlugin.js'
import { builtinExtensionsRoot, frameworkRoot, runtimeRoot } from '../src/paths.js'

const here = dirname(fileURLToPath(import.meta.url))
const deck = resolve(frameworkRoot, 'examples/project-update/slides.md')
// Only what comes with mdeck, whatever is installed on the building computer.
process.env.MDECK_HOME = resolve(here, 'no-user-extensions')

// What `mdeck edit` generates from the deck's files, from the kept deck instead.
const VIRTUAL = Object.fromEntries(Object.entries({
  'virtual:slides': 'slides', 'virtual:deck-data': 'data', 'virtual:deck-svgs': 'svgs', 'virtual:bibliography': 'bibliography',
  'virtual:deck-ink': 'ink', 'virtual:deck-results': 'results', 'virtual:deck-components': 'components', 'virtual:mdeck-extensions': 'extensions',
}).map(([id, name]) => [id, resolve(here, `virtual/${name}.js`)]))
const NODE = { fs: 'node/fs.js', path: 'node/path.js', os: 'node/os.js', 'sync-fetch-undici': 'node/no-fetch.js' }
// Modules that need a server or a disk, and what stands in for them.
const SWAPPED = new Map([[resolve(frameworkRoot, 'src/editor/api.js'), 'api.js'], [resolve(frameworkRoot, 'src/paths.js'), 'paths.js']])

// The manifests and starters of mdeck's extensions; of other files, only
// that they are there.
function extensionFiles() {
  const names = readdirSync(builtinExtensionsRoot, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
  return Object.fromEntries(names.map(entry => {
    const file = resolve(entry.parentPath, entry.name)
    return [file.slice(builtinExtensionsRoot.length + 1).replaceAll('\\', '/'), /\.(toml|md)$/.test(file) ? readFileSync(file, 'utf8') : null]
  }))
}

// A deck from elsewhere can hold any HTML. Only the page's own scripts run,
// not ones written into it; the deck's code runs through `new Function`
// (code.jsx), after the person allowed it.
const POLICY = "script-src 'self' 'unsafe-eval'; object-src 'none'; base-uri 'none'"

function browserDeck() {
  return {
    name: 'mdeck:browser-deck',
    enforce: 'pre',
    async resolveId(id, importer, options) {
      if (id === 'virtual:browser-deck') return '\0virtual:browser-deck'
      // extensions.js itself asks for the generated module.
      if (VIRTUAL[id]) return importer === VIRTUAL[id] ? undefined : VIRTUAL[id]
      const node = NODE[id.replace(/^node:/, '')]
      if (node) return resolve(here, node)
      if (!/\/(api|paths)\.js$/.test(id)) return
      const found = await this.resolve(id, importer, { ...options, skipSelf: true })
      return SWAPPED.has(found?.id) ? resolve(here, SWAPPED.get(found.id)) : found
    },
    load(id) {
      if (id !== '\0virtual:browser-deck') return
      return `export const example = ${JSON.stringify(readFileSync(deck, 'utf8'))}\nexport const extensions = ${JSON.stringify(extensionFiles())}`
    },
    transformIndexHtml: {
      order: 'pre',
      handler: html => html.replace('./main.jsx', '../../browser/deck-page.js').replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />`),
    },
  }
}

// The editor and the deck page as plain files for any web server.
export default defineConfig({
  ...baseConfig(deck),
  base: './',
  publicDir: resolve(here, 'public'),
  plugins: [browserDeck(), preact(), slidesPlugin(deck, { editor: true, ink: false })],
  build: {
    outDir: resolve(here, 'dist'),
    // A folder name no deck is likely to use: its files answer first (files-worker.js).
    assetsDir: '_mdeck',
    emptyOutDir: true,
    target: 'esnext',
    rolldownOptions: {
      input: { editor: resolve(runtimeRoot, 'editor.html'), index: resolve(runtimeRoot, 'index.html') },
      // Prism's languages need Prism itself to have run before them.
      output: { strictExecutionOrder: true },
    },
  },
})
