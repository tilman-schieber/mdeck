// Builds the homepage into a folder: `node homepage/build.js [folder]`.
// With --open it puts the guides beside it in docs/, and the theme gallery
// in themes/ if --themes names a built one (mdeck themes build), and shows
// the whole site as it will be at https://mdeck.tilmans.ch.
import { cp, copyFile, mkdir, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { loadRegistry } from '../src/extensions/discover.js'
import { homepage } from './page.js'

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..')
const { version } = createRequire(import.meta.url)('../package.json')
const example = resolve(root, 'examples/project-update/slides.md')

export async function buildHomepage(outDir, { editor = null } = {}) {
  await mkdir(outDir, { recursive: true })
  const appearances = Object.fromEntries(Object.values(loadRegistry(example).themes).map(theme => [theme.id, theme.manifest.appearance ?? 'light']))
  await writeFile(resolve(outDir, 'index.html'), homepage({ version, editor, appearances }))
  await copyFile(resolve(here, 'home.css'), resolve(outDir, 'home.css'))
  await promisify(execFile)(process.execPath, [resolve(root, 'bin/mdeck.js'), 'build', example, '--single-file', '-o', resolve(outDir, 'example.html')], { cwd: root, maxBuffer: 4 * 1024 * 1024 })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { open: { type: 'boolean' }, themes: { type: 'string' }, editor: { type: 'string' } } })
  const out = resolve(positionals[0] ?? resolve(here, 'dist'))
  await buildHomepage(out, { editor: values.editor })
  if (values.open) {
    const [{ buildDocs }, { openBrowser }, { preview }] = await Promise.all([import('../docs/site/build.js'), import('../src/build/openBrowser.js'), import('vite')])
    await buildDocs({ outDir: resolve(out, 'docs') })
    if (values.themes) await cp(resolve(values.themes), resolve(out, 'themes'), { recursive: true })
    const server = await preview({ configFile: false, root: out, appType: 'mpa', build: { outDir: out }, preview: { host: '127.0.0.1' } })
    const url = server.resolvedUrls.local[0]
    openBrowser(url)
    console.log(`The site is at ${url}`)
  } else console.log(`Homepage built: ${out}`)
}
