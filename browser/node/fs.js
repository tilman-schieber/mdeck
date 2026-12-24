// node:fs over the deck opened in this browser, so that mdeck's own readers
// (includes, references, extensions) work here unchanged. Text files hold
// their text; of others, only that they exist is known here (null).
export const files = new Map()

// A name typed on a Mac may spell ü as u with two dots; files are kept under
// the short spelling.
const named = path => String(path).normalize('NFC')

const isFolder = path => { path = named(path); for (const file of files.keys()) if (file.startsWith(`${path}/`)) return true; return false }
const missing = path => Object.assign(new Error(`ENOENT: no such file or directory, open '${path}'`), { code: 'ENOENT' })

export const existsSync = path => files.has(named(path)) || isFolder(path)

export function readFileSync(path) {
  if (!files.has(named(path))) throw missing(path)
  const text = files.get(named(path))
  if (text === null) throw new Error(`${path} is not a text file`)
  return text
}

export function statSync(path) {
  const file = files.has(named(path))
  if (!file && !isFolder(path)) throw missing(path)
  return { mtimeMs: 0, isFile: () => file, isDirectory: () => !file }
}

export function readdirSync(path, { withFileTypes = false } = {}) {
  path = named(path)
  const names = new Map()
  for (const file of files.keys()) {
    if (!file.startsWith(`${path}/`)) continue
    const [name, ...below] = file.slice(path.length + 1).split('/')
    names.set(name, below.length > 0)
  }
  if (!names.size) throw missing(path)
  return withFileTypes ? [...names].map(([name, folder]) => ({ name, isFile: () => !folder, isDirectory: () => folder })) : [...names.keys()]
}

// Written files are only changed here; deck.js (keepChanges) keeps them.
export const changes = new Set()
const change = (path, text) => { path = named(path); if (text === null) files.delete(path); else files.set(path, text); changes.add(path) }

export const writeFileSync = (path, text) => change(path, String(text))
// A folder is there as long as a file is in it.
export const mkdirSync = () => {}
export function unlinkSync(path) {
  if (!files.has(named(path))) throw missing(path)
  change(path, null)
}
export function rmSync(path, { recursive = false, force = false } = {}) {
  if (!existsSync(path) && !force) throw missing(path)
  if (files.has(named(path))) change(path, null)
  if (recursive) for (const file of [...files.keys()]) if (file.startsWith(`${named(path)}/`)) change(file, null)
}
