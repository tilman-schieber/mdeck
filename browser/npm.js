// Packages from npm for a deck's own code: fetched from the npm registry
// when the person asks for it (FilesMenu.jsx), and kept with the deck in one
// file, mdeck-packages.json (PACKAGES in store.js), that holds only the files its code uses, ready to run
// (code.jsx). The deck's package.json says which versions, as for `mdeck run`.
import { gunzipSync, strFromU8 } from 'fflate'
import { transform } from 'sucrase'
import { GIVEN, isBare } from './imports.js'
import maxSatisfying from 'semver/ranges/max-satisfying.js'
import satisfies from 'semver/functions/satisfies.js'

const REGISTRY = 'https://registry.npmjs.org/'
const LIMIT = 30 * 1024 * 1024
const nameOf = ref => ref.split('/').slice(0, ref.startsWith('@') ? 2 : 1).join('/')

// The files of a .tgz: { path: bytes }, without the folder they are packed in.
export function untar(bytes) {
  const files = {}
  let long = null
  for (let at = 0; at + 512 <= bytes.length;) {
    const field = (from, length) => strFromU8(bytes.subarray(at + from, at + from + length)).replace(/\0.*$/s, '')
    const name = field(0, 100)
    if (!name) break
    const size = parseInt(field(124, 12).trim(), 8) || 0
    const type = field(156, 1)
    const data = bytes.subarray(at + 512, at + 512 + size)
    if (type === 'x') long = /\d+ path=([^\n]+)\n/.exec(strFromU8(data))?.[1] ?? null
    else if (type === 'L') long = strFromU8(data).replace(/\0.*$/s, '')
    else if (type !== 'g') {
      const prefix = field(257, 5) === 'ustar' ? field(345, 155) : ''
      if (type === '0' || type === '') files[(long ?? (prefix ? `${prefix}/${name}` : name)).replace(/^[^/]*\//, '')] = data
      long = null
    }
    at += 512 + Math.ceil(size / 512) * 512
  }
  return files
}

const base64 = bytes => { let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(text) }

async function checked(url, integrity) {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`npm answered ${answer.status} for ${url}`)
  const bytes = new Uint8Array(await answer.arrayBuffer())
  const sum = /sha512-(\S+)/.exec(integrity ?? '')?.[1]
  if (sum && base64(new Uint8Array(await crypto.subtle.digest('SHA-512', bytes))) !== sum) throw new Error(`What came for ${url} is not what npm published`)
  return bytes
}

// The part of an `exports` (or `imports`) map that `conditions` allow.
function pick(value, conditions) {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) { for (const one of value) { const found = pick(one, conditions); if (found) return found } return null }
  if (value && typeof value === 'object') for (const [condition, one] of Object.entries(value)) if (condition === 'default' || conditions.has(condition)) { const found = pick(one, conditions); if (found) return found }
  return null
}
function mapped(map, path, conditions) {
  if (Object.hasOwn(map, path) && !path.includes('*')) return pick(map[path], conditions)
  const fits = Object.keys(map).filter(key => key.includes('*')).map(key => [key, ...key.split('*')]).filter(([, from, to]) => path.length >= from.length + to.length && path.startsWith(from) && path.endsWith(to))
  const [best] = fits.sort((a, b) => b[1].length - a[1].length)
  return best ? pick(map[best[0]], conditions)?.replaceAll('*', path.slice(best[1].length, path.length - best[2].length)) ?? null : null
}

/** The file of a package that `path` ('.' or './part') stands for, or null. */
export function entryOf({ manifest, files }, path, { esm = true } = {}) {
  const conditions = new Set(['browser', 'production', 'module', esm ? 'import' : 'require'])
  const find = file => { const plain = file.replace(/^\.\//, '').replace(/\/$/, ''); return [plain, `${plain}.js`, `${plain}.mjs`, `${plain}.cjs`, `${plain}.json`, `${plain}/index.js`, `${plain}/index.mjs`, `${plain}/index.cjs`].find(name => files[name]) ?? null }
  const { exports, browser, module, main } = manifest
  if (exports != null) {
    const parts = typeof exports === 'object' && !Array.isArray(exports) && Object.keys(exports).some(key => key.startsWith('.')) ? exports : { '.': exports }
    const file = mapped(parts, path, conditions)
    return file ? find(file) : null
  }
  if (path !== '.') return find(path)
  return [typeof browser === 'string' && browser, esm && module, main, 'index.js'].filter(Boolean).map(find).find(Boolean) ?? null
}

const join = (from, ref) => { const out = from.split('/').slice(0, -1); for (const part of ref.split('/')) if (part === '..') out.pop(); else if (part && part !== '.') out.push(part); return out.join('/') }
const isModule = text => /^\s*(import|export)\b|[;}]\s*(import|export)\s*[{*"']|\bimport\s*\(|\bimport\.meta\b/m.test(text)

/**
 * Fetches what `refs` (as importedPackages gives them) need, and the
 * packages those need. `ranges` are the deck's dependencies by name.
 * Returns { versions, roots, files }: each package's version, the file each
 * ref stands for, and the files with their code and what they import.
 */
export async function fetchPackages(refs, ranges = {}, { onProgress = () => {} } = {}) {
  const lists = new Map(), installed = new Map(), files = {}, roots = {}
  let size = 0
  // One package is there once for each version that is needed.
  async function install(name, range) {
    for (const found of installed.values()) if (found.name === name && (!range || range === found.asked || satisfies(found.version, range))) return found
    onProgress(name)
    if (!lists.has(name)) {
      const answer = await fetch(REGISTRY + name.replace('/', '%2f'), { headers: { Accept: 'application/vnd.npm.install-v1+json' } })
      if (!answer.ok) throw new Error(answer.status === 404 ? `npm has no package named ${name}` : `npm answered ${answer.status} for ${name}`)
      lists.set(name, await answer.json())
    }
    const list = lists.get(name), tags = list['dist-tags'] ?? {}
    const asked = range || 'latest'
    const version = tags[asked] ?? (satisfies(tags.latest, asked) ? tags.latest : maxSatisfying(Object.keys(list.versions), asked))
    if (!version) throw new Error(`npm has no ${name} ${asked}`)
    const { dist } = list.versions[version]
    const packed = untar(gunzipSync(await checked(dist.tarball, dist.integrity)))
    const record = { name, version, asked, id: `${name}@${version}`, files: packed, manifest: JSON.parse(strFromU8(packed['package.json'])) }
    installed.set(record.id, record)
    return record
  }
  const seen = (record, file) => `${record.id}/${file}`
  // What `ref` stands for in `file` of `record`: a file taken in, or null.
  async function resolved(record, file, ref, esm) {
    const { manifest } = record
    const swaps = typeof manifest.browser === 'object' ? manifest.browser : {}
    if (ref.startsWith('#')) { const inner = mapped(manifest.imports ?? {}, ref, new Set(['browser', 'production', 'module', esm ? 'import' : 'require'])); if (!inner) return null; if (isBare(inner)) return resolved(record, file, inner, esm); return take(record, entryOf({ manifest: {}, files: record.files }, inner)) }
    if (Object.hasOwn(swaps, ref)) { if (swaps[ref] === false) return 'none'; if (isBare(swaps[ref])) return resolved(record, 'package.json', swaps[ref], esm); return take(record, entryOf({ manifest: {}, files: record.files }, swaps[ref])) }
    if (!isBare(ref)) {
      const target = entryOf({ manifest: {}, files: record.files }, `./${join(file, ref)}`)
      const swap = target && (swaps[`./${target}`] ?? swaps[`./${target.replace(/\.js$/, '')}`])
      return swap === false ? 'none' : take(record, swap ? entryOf({ manifest: {}, files: record.files }, swap) : target)
    }
    if (GIVEN.test(ref)) return null
    const name = nameOf(ref)
    if (name === manifest.name) return take(record, entryOf(record, `.${ref.slice(name.length)}`, { esm }))
    const range = { ...manifest.peerDependencies, ...manifest.optionalDependencies, ...manifest.dependencies }[name]
    // Not a dependency: something of Node's, asked for only where it exists.
    if (!range) return null
    const other = await install(name, ranges[name] && manifest.peerDependencies?.[name] ? ranges[name] : range)
    return take(other, entryOf(other, `.${ref.slice(name.length)}`, { esm }))
  }
  async function take(record, file) {
    if (!file) return null
    const id = seen(record, file)
    if (files[id]) return id
    const text = strFromU8(record.files[file])
    size += text.length
    if (size > LIMIT) throw new Error('These packages are too large to run on a slide (over 30 MB)')
    if (file.endsWith('.json')) { files[id] = { json: text }; return id }
    if (file.endsWith('.css')) { files[id] = { css: text.replace(/url\(\s*(["']?)(?![a-z][a-z0-9+.-]*:|\/|#)([^"')?#]+)[^"')]*\1\s*\)/gi, (all, _, ref) => { const data = record.files[join(file, ref)]; return data ? `url("data:application/octet-stream;base64,${base64(data)}")` : all }) }; return id }
    if (!/\.[cm]?js$/.test(file) && /\.[a-z0-9]+$/i.test(file)) return null
    const esm = isModule(text)
    const own = files[id] = { code: '', imports: {} }
    const plain = text.replace(/^#!.*/, '').replace(/\bprocess\.env\.NODE_ENV\b/g, '"production"').replace(/\bimport\.meta\.url\b/g, '""').replace(/\bimport\.meta\.env\b/g, '({})')
    try { own.code = esm ? transform(plain, { transforms: ['imports'], disableESTransforms: true, production: true }).code : plain } catch (error) { throw new Error(`${id} could not be read: ${error.message}`) }
    for (const [, , ref] of own.code.matchAll(/\brequire\s*\(\s*(["'])([^"'\n]+)\1\s*\)/g)) if (!Object.hasOwn(own.imports, ref)) { own.imports[ref] = null; own.imports[ref] = await resolved(record, file, ref, esm) }
    return id
  }
  for (const ref of refs) {
    const name = nameOf(ref)
    const record = await install(name, ranges[name])
    const file = entryOf(record, `.${ref.slice(name.length)}`)
    roots[ref] = await take(record, file)
    if (!roots[ref]) throw new Error(`${record.id} has nothing for a web page under “${ref}”`)
  }
  return { versions: Object.fromEntries(refs.map(ref => [nameOf(ref), [...installed.values()].find(record => roots[ref].startsWith(`${record.id}/`)).version])), roots, files }
}

/** A package.json with these versions among its dependencies; what it had stays. */
export function withDependencies(text, versions) {
  let manifest = {}
  try { manifest = JSON.parse(text) ?? {} } catch {}
  const { dependencies = {}, ...rest } = manifest
  const added = Object.fromEntries(Object.entries(versions).filter(([name]) => !dependencies[name]).map(([name, version]) => [name, `^${version}`]))
  return `${JSON.stringify({ ...(text ? {} : { private: true, type: 'module' }), ...rest, dependencies: { ...dependencies, ...added } }, null, 2)}\n`
}
