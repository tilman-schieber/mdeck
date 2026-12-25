// The deck's own code (components, layouts, dataviews). It runs only when the
// person who opened the deck allowed it (DeckMenu.jsx), and each file only
// once a slide needs it. A file may import mdeck's modules, Preact, files of
// the deck, and packages from npm once those were fetched for it (npm.js).
// At the editor's address it runs in frames of its own (src/runtime/isolated),
// away from the decks and keys kept here. A file for readers has nothing to
// keep it from: there it runs in the page.
import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { deck, base, embedded } from './deck.js'
import { deckRoot } from './paths.js'
import { files, existsSync } from './node/fs.js'
import { resolve, dirname } from './node/path.js'
import { fileUrl, PACKAGES } from './store.js'
import { importsOf } from '../src/runtime/isolated/partBundle.js'

// Only a file for readers holds its deck itself (readerFile.js).
const ALONE = !!document.getElementById('mdeck-deck')

let transform = null
let host = {}
// The frames (IsolatedPart.jsx, IsolatedLayout.jsx), given by host.js too: they
// need the layouts, which need this file.
let frames = {}
export function provideFrames(given) { frames = given }
const modules = new Map()

export async function prepareCode() {
  if (deck.trusted && [...files.keys()].some(file => file.startsWith(`${deckRoot}/`) && file.endsWith('.jsx'))) ({ transform } = await import('sucrase'))
}

// What the code may import from outside the deck, given by host.js.
export function provide(provided) {
  host = Object.fromEntries(Object.entries(provided).map(([name, module]) => [name, { ...module, default: module.default ?? module, __esModule: true }]))
}

// A file for readers carries the pictures its code uses.
const urlOf = file => embedded?.assets?.[file.slice(deckRoot.length + 1)] ?? fileUrl(file.slice(deckRoot.length + 1), base)

// A stylesheet of the deck, its relative addresses made whole.
export function styleText(file) {
  return (files.get(file) ?? '').replace(/url\(\s*(["']?)(?![a-z][a-z0-9+.-]*:|\/|#)([^"')]+)\1\s*\)/gi, (_, quote, ref) => `url("${urlOf(resolve(dirname(file), ref))}")`)
}
const styled = new Set()
export function addStyle(file) {
  if (styled.has(file)) return
  styled.add(file)
  document.head.append(Object.assign(document.createElement('style'), { textContent: styleText(file) }))
}

function find(from, name) {
  const path = resolve(dirname(from), name)
  return [path, `${path}.js`, `${path}.jsx`, `${path}.json`, `${path}/index.js`, `${path}/index.jsx`].find(file => files.has(file))
}

// The file as code a page can run.
export function compile(file) {
  const source = files.get(file).replaceAll('import.meta.url', JSON.stringify(urlOf(file)))
  return transform(source, { transforms: ['jsx', 'imports'], jsxRuntime: 'automatic', jsxImportSource: 'preact', production: true, disableESTransforms: true, filePath: file }).code
}

function load(file) {
  if (modules.has(file)) return modules.get(file).exports
  const module = { exports: {} }
  modules.set(file, module)
  try {
    const code = embedded?.compiled?.[file.slice(deckRoot.length + 1)] ?? compile(file)
    new Function('require', 'module', 'exports', code)(name => importFrom(file, name), module, module.exports)
  } catch (error) {
    modules.delete(file)
    throw error
  }
  return module.exports
}

// The deck's packages from npm, kept in one file (npm.js).
let packages = null
const ofPackages = () => packages ??= JSON.parse(files.get(`${deckRoot}/${PACKAGES}`) ?? '{"roots":{},"files":{}}')
function loadPackaged(id) {
  if (modules.has(id)) return modules.get(id).exports
  const { code, imports, json, css } = ofPackages().files[id]
  const module = { exports: json ? JSON.parse(json) : {} }
  modules.set(id, module)
  if (css) document.head.append(Object.assign(document.createElement('style'), { textContent: css }))
  if (code) {
    try { new Function('require', 'module', 'exports', 'global', code)(name => imports[name] === 'none' ? {} : imports[name] ? loadPackaged(imports[name]) : given(name, id), module, module.exports, globalThis) } catch (error) { modules.delete(id); throw error }
  }
  return module.exports
}
function given(name, from) {
  if (Object.hasOwn(host, name)) return host[name]
  throw new Error(`"${name}", which ${from.split('/').slice(0, from.startsWith('@') ? 2 : 1).join('/')} asks for, does not run in a browser`)
}

function importFrom(from, name) {
  if (Object.hasOwn(host, name)) return host[name]
  if (!/^\.{0,2}\//.test(name)) {
    const root = ofPackages().roots[name.split('?')[0]]
    if (!root) throw new Error(`"${name}" is a package from npm. Get it under Files.`)
    return loadPackaged(root)
  }
  const [ref, query] = name.split('?')
  const file = find(from, ref)
  if (!file) throw new Error(`"${name}" was not found`)
  if (query === 'raw') return { __esModule: true, default: files.get(file) }
  if (query === 'url') return { __esModule: true, default: urlOf(file) }
  if (/\.jsx?$/.test(file)) return load(file)
  if (/\.json$/.test(file)) return { __esModule: true, default: JSON.parse(files.get(file)) }
  if (/\.css$/.test(file)) { addStyle(file); return {} }
  return { __esModule: true, default: urlOf(file) }
}

// ─── In a frame of its own ────────────────────────────────────────────────

const dataUrlOf = blob => new Promise((done, fail) => { const reader = new FileReader(); reader.onload = () => done(reader.result); reader.onerror = () => fail(reader.error); reader.readAsDataURL(blob) })
// The frame cannot load a file, so what the code names goes along whole.
async function dataUrl(file) {
  const url = urlOf(file)
  if (url.startsWith('data:')) return url
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${file.slice(deckRoot.length + 1)} was not found`)
  return dataUrlOf(await answer.blob())
}
async function styleWhole(file) {
  let text = styleText(file)
  for (const [, , url] of text.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/g)) if (url.startsWith(base)) text = text.replaceAll(url, await dataUrl(resolve(deckRoot, decodeURIComponent(url.slice(base.length)))).catch(() => 'data:,'))
  return text
}

/** A file with everything it needs, for a frame: { entry, styles, bundle }. */
async function bundleOf(entry, styles) {
  const bundle = {}
  const packaged = id => {
    if (bundle[id]) return id
    const { code, imports = {}, json, css } = ofPackages().files[id]
    bundle[id] = { ...(json ? { value: JSON.parse(json) } : {}), ...(css ? { css } : {}), ...(code ? { code, imports: Object.fromEntries(Object.entries(imports).filter(([, target]) => target)) } : {}) }
    for (const target of Object.values(bundle[id].imports ?? {})) if (target !== 'none') packaged(target)
    return id
  }
  async function add(file, query = '') {
    const id = query ? `${file}?${query}` : file
    if (bundle[id]) return id
    if (query === 'raw') bundle[id] = { value: files.get(file), wrapped: true }
    else if (query !== 'url' && /\.jsx?$/.test(file)) {
      const own = bundle[id] = { code: embedded?.compiled?.[file.slice(deckRoot.length + 1)] ?? compile(file), imports: {} }
      for (const name of new Set(importsOf(own.code))) {
        if (Object.hasOwn(host, name)) continue
        if (!/^\.{0,2}\//.test(name)) {
          const root = ofPackages().roots[name.split('?')[0]]
          if (!root) throw new Error(`"${name}" is a package from npm. Get it under Files.`)
          own.imports[name] = packaged(root)
          continue
        }
        const [ref, wanted] = name.split('?')
        const target = find(file, ref)
        if (!target) throw new Error(`"${name}" was not found`)
        own.imports[name] = await add(target, wanted)
      }
    } else if (query !== 'url' && /\.json$/.test(file)) bundle[id] = { value: JSON.parse(files.get(file)), wrapped: true }
    else if (query !== 'url' && /\.css$/.test(file)) bundle[id] = { css: await styleWhole(file) }
    else bundle[id] = { value: await dataUrl(file), wrapped: true }
    return id
  }
  if (!existsSync(entry)) throw new Error('The file was not found')
  await add(entry)
  for (const style of styles) await add(style)
  return { entry, styles, bundle }
}
const bundles = new Map()
const bundled = (file, styles) => { if (!bundles.has(file)) bundles.set(file, bundleOf(file, styles)); return bundles.get(file) }

function DeckPart({ file, styles, props }) {
  const [part, setPart] = useState(null)
  useEffect(() => { let gone = false; bundled(file, styles).then(value => { if (!gone) setPart(value) }, error => { if (!gone) setPart({ problem: error.message }) }); return () => { gone = true } }, [file])
  if (!part) return <div data-part-waiting />
  if (part.problem) return <Problem file={file} message={part.problem} />
  return <frames.IsolatedPart {...part} props={props} title={file.split('/').pop().replace(/\.jsx$/, '')} />
}

const Problem = ({ file, message }) => <div class="dataview-problem" role="alert"><strong>{file.slice(deckRoot.length + 1)}</strong><ul><li>{message}</li></ul></div>

// The default export of one of the deck's files, as a component that stands
// in for it until it is first drawn; `otherwise` is drawn where the deck's
// code may not run.
export function deckComponent(file, { styles = [], otherwise = null, layout = false } = {}) {
  const loadPart = () => bundled(file, styles)
  return function DeckCode(props) {
    if (!deck.trusted) return otherwise ? h(otherwise, props) : <Problem file={file} message="This part is code that came with the deck. It was not allowed to run when the deck was opened." />
    if (!ALONE) return layout ? <frames.IsolatedLayout {...props} load={loadPart} name={file.slice(deckRoot.length + 1)} /> : <DeckPart file={file} styles={styles} props={props} />
    let Component
    try {
      if (!existsSync(file)) throw new Error('The file was not found')
      Component = load(file).default
      if (typeof Component !== 'function') throw new Error('The file has no component as its default export')
      styles.forEach(addStyle)
    } catch (error) { return <Problem file={file} message={error.message} /> }
    return h(Component, props)
  }
}
