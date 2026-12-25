import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { viteSingleFile } from 'vite-plugin-singlefile'
import preact from '../src/build/preact.js'
import { DECK_HERE } from './readerFile.js'
import { deckZip } from '../src/core/deckFiles.js'
import { FRAME_SCRIPT } from '../src/components/codeFrame.js'
import { EXAMPLES } from '../src/start/newTalk.js'
import { baseConfig } from '../src/build/config.js'
import { slidesPlugin } from '../src/build/slidesPlugin.js'
import { partScript } from '../src/build/partScript.js'
import { builtinExtensionsRoot, frameworkRoot, runtimeRoot } from '../src/paths.js'

const here = dirname(fileURLToPath(import.meta.url))
const { version } = JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8'))
// The talk the editor opens with: the tour, which shows what mdeck can do.
const tour = EXAMPLES.find(({ id }) => id === 'showcase')
const deck = resolve(frameworkRoot, 'examples', tour.id, tour.file)
// Only what comes with mdeck, whatever is installed on the building computer.
process.env.MDECK_HOME = resolve(here, 'no-user-extensions')

// What `mdeck edit` generates from the deck's files, from the kept deck instead.
const VIRTUAL = Object.fromEntries(Object.entries({
  'virtual:slides': 'slides', 'virtual:deck-data': 'data', 'virtual:deck-svgs': 'svgs', 'virtual:bibliography': 'bibliography',
  'virtual:deck-ink': 'ink', 'virtual:deck-results': 'results', 'virtual:deck-components': 'components', 'virtual:mdeck-extensions': 'extensions',
}).map(([id, name]) => [id, resolve(here, `virtual/${name}.js`)]))
// A file for readers shows a deck that the editor prepared (share.js): what
// prepares it does not travel along.
const READER_NODE = { sucrase: 'node/none.js' }
const NODE = { fs: 'node/fs.js', path: 'node/path.js', crypto: 'node/crypto.js', os: 'node/os.js', 'sync-fetch-undici': 'node/no-fetch.js' }
// Modules that need a server or a disk, and what stands in for them.
const SWAPPED = new Map([[resolve(frameworkRoot, 'src/runtime/deckWrites.js'), 'deckWrites.js'], [resolve(frameworkRoot, 'src/runtime/presenter/computer.js'), 'computer.js'], [resolve(frameworkRoot, 'src/editor/api.js'), 'api.js'], [resolve(frameworkRoot, 'src/ai/client.js'), 'ai.js'], [resolve(frameworkRoot, 'src/runtime/isolated/scriptAddress.js'), 'partScript.js'], [resolve(frameworkRoot, 'src/paths.js'), 'paths.js']])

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
// (code.jsx), after the person allowed it. Code that a slide lets one run has
// a frame of its own, which inherits these rules: its script is known by its
// hash, and Python comes from where codeFrame.js gets it. The frames of a
// deck's own parts have their script written into them, too (partScript.js).
const hash = text => `'sha256-${createHash('sha256').update(text).digest('base64')}'`
// Its strings and patterns must not end the script tag it is written into.
const partText = async () => (await partScript()).replace(/<(?=\/script|!--)/gi, '\\x3c')
const policy = async () => `script-src 'self' 'unsafe-eval' ${hash(FRAME_SCRIPT)} ${hash(await partText())} https://cdn.jsdelivr.net/pyodide/; object-src 'none'; base-uri 'none'`

const themeStyles = () => Object.fromEntries(readdirSync(resolve(builtinExtensionsRoot, 'themes')).map(id => [`themes/${id}/styles.css`, resolve(builtinExtensionsRoot, 'themes', id, 'styles.css')]).filter(([, file]) => existsSync(file)).map(([path, file]) => [path, readFileSync(file, 'utf8')]))

// The example talks, as the zip files a person would open.
function exampleZip({ id, file }) {
  const dir = resolve(frameworkRoot, 'examples', id)
  const files = Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => resolve(entry.parentPath, entry.name)).map(path => [relative(dir, path).replaceAll('\\', '/'), readFileSync(path)]))
  return deckZip({ file, folder: id, source: readFileSync(resolve(dir, file), 'utf8'), files })
}

function browserDeck({ reader }) {
  return {
    name: 'mdeck:browser-deck',
    enforce: 'pre',
    async resolveId(id, importer, options) {
      if (['virtual:browser-deck', 'virtual:browser-theme-styles'].includes(id)) return `\0${id}`
      // extensions.js itself asks for the generated module.
      if (VIRTUAL[id]) return importer === VIRTUAL[id] ? undefined : VIRTUAL[id]
      const node = NODE[id.replace(/^node:/, '')] ?? (reader ? READER_NODE[id] : null)
      if (node) return resolve(here, node)
      if (reader && /\/build\/bibliography\.js$/.test(id) && importer?.startsWith(here)) return resolve(here, 'node/none.js')
      if (!/\/(api|paths|deckWrites|computer|client|scriptAddress)\.js$/.test(id)) return
      const found = await this.resolve(id, importer, { ...options, skipSelf: true })
      return SWAPPED.has(found?.id) ? resolve(here, SWAPPED.get(found.id)) : found
    },
    load(id) {
      if (id === '\0virtual:browser-theme-styles') return `export default ${JSON.stringify(themeStyles())}`
      if (id !== '\0virtual:browser-deck') return
      return `export const example = ${JSON.stringify({ source: readFileSync(deck, 'utf8'), id: tour.id, file: tour.file })}\nexport const extensions = ${JSON.stringify(extensionFiles())}\nexport const version = ${JSON.stringify(version)}`
    },
    async generateBundle() {
      if (reader) return
      this.emitFile({ type: 'asset', fileName: '_mdeck/part.js', source: await partText() })
      this.emitFile({ type: 'asset', fileName: '_mdeck/write-slides.md', source: readFileSync(resolve(frameworkRoot, 'skills/write-slides/SKILL.md')) })
      for (const example of EXAMPLES) this.emitFile({ type: 'asset', fileName: `_mdeck/examples/${example.id}.zip`, source: exampleZip(example) })
    },
    transformIndexHtml: {
      order: 'pre',
      handler: async (html, { filename }) => html.replace('./main.jsx', '../../browser/deck-page.js').replace('<head>', reader ? `<head>\n    ${DECK_HERE}` : `<head>\n    <meta http-equiv="Content-Security-Policy" content="${await policy()}" />${filename.endsWith('editor.html') ? APP_LINKS : ''}`),
    },
  }
}

// The editor can be installed like an app.
const APP_LINKS = '\n    <link rel="manifest" href="./_mdeck/app.webmanifest" />\n    <link rel="icon" href="./_mdeck/icon.svg" type="image/svg+xml" />\n    <link rel="apple-touch-icon" href="./_mdeck/icon-full.png" />'

// The last build tells the service worker which files make up this version.
function filesForWorker() {
  let out
  return {
    name: 'mdeck:files-for-worker',
    configResolved: config => { out = resolve(config.root, config.build.outDir) },
    closeBundle() {
      const worker = resolve(out, 'files-worker.js'), empty = "VERSION = '', FILES = []"
      const text = readFileSync(worker, 'utf8')
      if (!text.includes(empty)) throw new Error('files-worker.js has no place for the list of files')
      const files = [...['index.html', 'editor.html', 'design.html'], ...readdirSync(resolve(out, '_mdeck'), { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => relative(out, resolve(entry.parentPath, entry.name)).replaceAll('\\', '/')).sort()]
      const sum = createHash('sha256').update(text)
      for (const file of files) sum.update(file).update(readFileSync(resolve(out, file)))
      writeFileSync(worker, text.replace(empty, () => `VERSION = '${version}-${sum.digest('hex').slice(0, 12)}', FILES = ${JSON.stringify(files)}`))
    },
  }
}

// The page a file for readers is made from, all in one: `_mdeck/reader.html`.
const readerFile = {
  name: 'mdeck:reader-file',
  enforce: 'post',
  generateBundle: { order: 'post', handler(_, bundle) { bundle['index.html'].fileName = '_mdeck/reader.html' } },
}

// The editor and the deck page as plain files for any web server; then, with
// `--mode reader`, the page for files that are sent.
export default defineConfig(({ mode }) => {
  const reader = mode === 'reader'
  const base = baseConfig(deck, { selfContained: reader, defaultView: reader ? 'reader' : 'deck' })
  return {
    ...base,
    define: { ...base.define, ...(reader ? { __MDECK_DEFAULT_VIEW__: 'globalThis.mdeckDefaultView' } : { __MDECK_BROWSER_EDITOR__: 'true' }) },
    base: './',
    publicDir: reader ? false : resolve(here, 'public'),
    plugins: [browserDeck({ reader }), preact(), slidesPlugin(deck, { editor: true, ink: false }), ...(reader ? [viteSingleFile(), readerFile, filesForWorker()] : [])],
    build: {
      outDir: resolve(here, 'dist'),
      // A folder name no deck is likely to use: its files answer first (files-worker.js).
      assetsDir: '_mdeck',
      emptyOutDir: !reader,
      target: 'esnext',
      ...(reader ? { assetsInlineLimit: 100 * 1024 * 1024 } : {}),
      rolldownOptions: {
        input: reader ? resolve(runtimeRoot, 'index.html') : { editor: resolve(runtimeRoot, 'editor.html'), design: resolve(runtimeRoot, 'design.html'), index: resolve(runtimeRoot, 'index.html') },
        // Prism's languages need Prism itself to have run before them.
        output: { strictExecutionOrder: true },
      },
    },
  }
})
