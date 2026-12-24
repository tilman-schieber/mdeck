import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { importedPackages } from '../browser/imports.js'
import { fetchPackages, untar, withDependencies } from '../browser/npm.js'
import { gunzipSync } from 'node:zlib'
import { registryEntry, tarball } from '../tools/tarball.mjs'

const real = globalThis.fetch
after(() => { globalThis.fetch = real })
// npm's registry with these packages: { name: { version: files } }.
function npm(packages) {
  const asked = []
  const entries = Object.fromEntries(Object.entries(packages).map(([name, versions]) => [name, registryEntry(name, versions)]))
  const tarballs = Object.assign({}, ...Object.values(entries).map(entry => entry.tarballs))
  globalThis.fetch = async url => {
    asked.push(url)
    if (tarballs[url]) return new Response(tarballs[url])
    const name = decodeURIComponent(url.slice('https://registry.npmjs.org/'.length))
    return entries[name] ? Response.json(entries[name].list) : new Response('', { status: 404 })
  }
  return { asked, entries }
}
// Runs what was fetched, as code.jsx does.
function run({ roots, files }, ref) {
  const modules = new Map()
  const load = id => {
    if (modules.has(id)) return modules.get(id).exports
    const file = files[id], module = { exports: file.json ? JSON.parse(file.json) : {} }
    modules.set(id, module)
    if (file.code) new Function('require', 'module', 'exports', 'global', file.code)(name => file.imports[name] === 'none' ? {} : file.imports[name] ? load(file.imports[name]) : assert.fail(`${name} in ${id}`), module, module.exports, globalThis)
    return module.exports
  }
  return load(roots[ref])
}
const manifest = (name, version, more) => ({ 'package.json': JSON.stringify({ name, version, ...more }) })

test('the packages a deck imports, without what mdeck gives', () => {
  assert.deepEqual(importedPackages({
    'a.jsx': "import { h } from 'preact'\nimport React from 'react'\nimport { useShared } from 'mdeck/component'\nimport * as d3 from \"d3\"\nimport './a.css'\nimport '@x/y/style.css'\nconst z = await import('zed/part?raw')",
    'b.js': "export { a } from '/abs.js'\nexport { q } from \"d3\"",
  }), ['@x/y/style.css', 'd3', 'zed/part'])
})

test('a package comes with what it needs, in the versions it asks for, and runs', async () => {
  const { asked } = npm({
    top: { '1.0.0': { ...manifest('top', '1.0.0', { exports: { '.': { require: './no.cjs', import: './index.mjs' }, './part/*': './lib/*.js' }, dependencies: { leaf: '^1.0.0', old: '2' }, peerDependencies: { preact: '10' } }), 'index.mjs': "import leaf, { name } from 'leaf'\nimport old from 'old'\nexport default `${name}:${leaf()}:${old.v}`\nexport const mode = process.env.NODE_ENV\n", 'lib/x.js': "export const x = import.meta.url === ''\n", 'unused.js': 'import "nowhere"' } },
    leaf: { '1.0.0': { ...manifest('leaf', '1.0.0'), 'index.js': '' }, '1.4.0': { ...manifest('leaf', '1.4.0', { module: 'es/index.js', main: './index.js' }), 'es/index.js': "export * from './name'\nexport { default } from './one.js'\n", 'es/name.js': "export const name = 'leaf 1.4'\n", 'es/one.js': 'export default function one() { return 1 }\n' }, '2.0.0': { ...manifest('leaf', '2.0.0'), 'index.js': '' } },
    old: { '2.1.0': { ...manifest('old', '2.1.0', { main: 'main', browser: { './node.js': './web.js', fs: false } }), 'main.js': "var fs = require('fs'); exports.v = require('./node').v + require('./data.json').n\n", 'node.js': 'exports.v = "node"', 'web.js': 'exports.v = "web"', 'data.json': '{"n":5}' } },
  })
  const got = await fetchPackages(['top', 'top/part/x'], { top: '1' })
  assert.deepEqual(got.versions, { top: '1.0.0' })
  assert.equal(run(got, 'top').default, 'leaf 1.4:1:web5')
  assert.equal(run(got, 'top').mode, 'production')
  assert.equal(run(got, 'top/part/x').x, true)
  assert.ok(!Object.keys(got.files).some(file => file.includes('unused')), 'only what is used is kept')
  assert.equal(asked.length, 6, 'each list and each package is asked for once')
})

test('what npm does not have, or did not publish, is refused', async () => {
  const { entries } = npm({ a: { '1.0.0': { ...manifest('a', '1.0.0'), 'index.js': '' } } })
  await assert.rejects(fetchPackages(['b']), /no package named b/)
  await assert.rejects(fetchPackages(['a'], { a: '^2' }), /npm has no a \^2/)
  await assert.rejects(fetchPackages(['a/none']), /nothing for a web page/)
  entries.a.list.versions['1.0.0'].dist.integrity = `sha512-${'A'.repeat(86)}==`
  await assert.rejects(fetchPackages(['a']), /not what npm published/)
})

test('a packed file has its paths, and package.json gets the versions', () => {
  assert.deepEqual(Object.keys(untar(new Uint8Array(gunzipSync(tarball({ 'a.js': '1', 'lib/b.js': 'x'.repeat(600) }))))), ['a.js', 'lib/b.js'])
  assert.deepEqual(JSON.parse(withDependencies('', { d3: '7.9.0' })), { private: true, type: 'module', dependencies: { d3: '^7.9.0' } })
  assert.deepEqual(JSON.parse(withDependencies('{"name":"talk","dependencies":{"d3":"6"}}', { d3: '6.1.0', x: '1.0.0' })), { name: 'talk', dependencies: { d3: '6', x: '^1.0.0' } })
})
