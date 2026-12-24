import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { ID_RE, KINDS, MANIFEST_FILENAME, parseManifestText, validateManifest } from './manifest.js'

// Extension folders beside the deck can be read, written and removed. Built-in
// extensions are readable only. File names are plain basenames inside the
// extension folder; the manifest must validate before anything is written.

const FILE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const TEXT_FILE_RE = /\.(toml|jsx|js|css|md|txt|json)$/i

export function createExtensionStore(deckDir, { registryFor }) {
  const root = resolve(deckDir, 'extensions')
  const folder = id => resolve(root, id)
  const check = (kind, id) => {
    if (!KINDS.includes(kind)) throw Object.assign(new Error('Unknown extension kind'), { status: 400 })
    if (typeof id !== 'string' || !ID_RE.test(id)) throw Object.assign(new Error('Extension ids use lowercase letters, digits and hyphens and start with a letter'), { status: 400 })
  }
  const readFolder = dir => Object.fromEntries(readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isFile() && TEXT_FILE_RE.test(entry.name) && FILE_NAME_RE.test(entry.name))
    .map(entry => [entry.name, readFileSync(resolve(dir, entry.name), 'utf8')]))
  return {
    root,
    read(kind, id) {
      check(kind, id)
      const record = registryFor()[`${kind}s`][id]
      if (!record) throw Object.assign(new Error(`No ${kind} "${id}"`), { status: 404 })
      return { kind, id, source: record.source, dir: record.dir, files: readFolder(record.dir), manifest: record.manifest }
    },
    // Validates the manifest against the files that will exist, then writes.
    write(kind, id, files) {
      check(kind, id)
      if (!files || typeof files !== 'object' || Array.isArray(files)) throw Object.assign(new Error('Expected files: { name: text | null }'), { status: 400 })
      for (const [name, text] of Object.entries(files)) {
        if (!FILE_NAME_RE.test(name) || !TEXT_FILE_RE.test(name)) throw Object.assign(new Error(`Cannot write "${name}"`), { status: 400 })
        if (text !== null && typeof text !== 'string') throw Object.assign(new Error(`"${name}" must be text or null`), { status: 400 })
      }
      const registry = registryFor()
      const existing = registry[`${kind}s`][id]
      if (existing && existing.source !== 'local') throw Object.assign(new Error(`"${id}" is ${existing.source === 'user' ? 'installed for every deck' : 'built into mdeck'}; copy it into this deck under a new id to change it`), { status: 403 })
      for (const other of KINDS.filter(k => k !== kind)) if (registry[`${other}s`][id]) throw Object.assign(new Error(`"${id}" is already a ${other}`), { status: 409 })
      const dir = folder(id)
      const current = existsSync(dir) ? readFolder(dir) : {}
      const next = { ...current }
      for (const [name, text] of Object.entries(files)) { if (text === null) delete next[name]; else next[name] = text }
      if (typeof next[MANIFEST_FILENAME] !== 'string') throw Object.assign(new Error(`${MANIFEST_FILENAME} is required`), { status: 400 })
      const manifestPath = resolve(dir, MANIFEST_FILENAME)
      const record = validateManifest(parseManifestText(next[MANIFEST_FILENAME], manifestPath), {
        file: manifestPath, dir, folderName: id, fileExists: path => Object.hasOwn(next, relative(dir, path)),
      })
      if (record.kind !== kind) throw Object.assign(new Error(`The manifest says kind = "${record.kind}", not "${kind}"`), { status: 400 })
      mkdirSync(dir, { recursive: true })
      for (const [name, text] of Object.entries(files)) {
        const path = resolve(dir, name)
        if (text === null) { if (existsSync(path)) unlinkSync(path) } else writeFileSync(path, text, 'utf8')
      }
      return { kind, id, dir, files: readFolder(dir) }
    },
    remove(kind, id) {
      check(kind, id)
      const record = registryFor()[`${kind}s`][id]
      if (!record) throw Object.assign(new Error(`No ${kind} "${id}"`), { status: 404 })
      if (record.source !== 'local') throw Object.assign(new Error(`"${id}" is ${record.source === 'user' ? 'installed for every deck; remove it with mdeck themes remove --global' : 'built into mdeck and cannot be removed'}`), { status: 403 })
      rmSync(record.dir, { recursive: true, force: true })
      return { kind, id }
    },
  }
}
