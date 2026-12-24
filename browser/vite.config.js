import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import preact from '../src/build/preact.js'
import { baseConfig } from '../src/build/config.js'
import { slidesPlugin } from '../src/build/slidesPlugin.js'
import { loadRegistry, serializeRegistry } from '../src/extensions/discover.js'
import { frameworkRoot, runtimeRoot } from '../src/paths.js'

const here = dirname(fileURLToPath(import.meta.url))
const deck = resolve(frameworkRoot, 'examples/project-update/slides.md')
const serverApi = resolve(frameworkRoot, 'src/editor/api.js')
// Only what comes with mdeck, whatever is installed on the building computer.
process.env.MDECK_HOME = resolve(here, 'no-user-extensions')

// Swaps the two modules that need a server for ones that use the browser.
function browserDeck() {
  return {
    name: 'mdeck:browser-deck',
    enforce: 'pre',
    async resolveId(id, importer, options) {
      if (id === 'virtual:slides') return resolve(here, 'slides.js')
      if (id === 'virtual:browser-deck') return '\0virtual:browser-deck'
      if (!id.endsWith('/api.js')) return
      const found = await this.resolve(id, importer, { ...options, skipSelf: true })
      return found?.id === serverApi ? resolve(here, 'api.js') : found
    },
    load(id) {
      if (id !== '\0virtual:browser-deck') return
      const registry = serializeRegistry(loadRegistry(deck), { relativeTo: frameworkRoot })
      return `export const name = 'Example talk'\nexport const example = ${JSON.stringify(readFileSync(deck, 'utf8'))}\nexport const registry = ${JSON.stringify(registry)}`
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
    emptyOutDir: true,
    target: 'esnext',
    rolldownOptions: { input: { editor: resolve(runtimeRoot, 'editor.html'), index: resolve(runtimeRoot, 'index.html') } },
  },
})
