// Working on a .mdeck file directly. mdeck works on folders, so the file is
// unpacked into one: a temporary one for commands that only read the deck, or
// one in ~/.mdeck/open/ for run, rehearse, edit and design, whose changes go
// back into the .mdeck file moments after they are made.
//
// The .mdeck file is replaced in one step, never written into, so it is whole
// at any time. It is not replaced when something else has changed it since: the
// changes go to a copy beside it then. ~/.mdeck/open/<id>.json says which mdeck
// has a file open; what a crash left unsaved is found there the next time.
import { createHash } from 'node:crypto'
import { accessSync, closeSync, constants, existsSync, fsyncSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, relative, resolve, sep } from 'node:path'
import { cleanPath, readZip, SIZE_LIMIT, zipOf } from '../core/deckFiles.js'
import { mdeckHome } from '../extensions/discover.js'
import { unpacked, writeFiles } from '../import/importTalk.js'
import { BACKUP_DIR } from './editorPlugin.js'
import { installedLook } from './packDeck.js'

const BACKUPS_KEPT = 5
const RETRY = 5000        // after a save that failed
const LONGEST_WAIT = 10000 // while changes keep coming
const SILENT = 60000      // an mdeck that has not touched its note for this long is gone
const OWN_TEMP = /\.\d+(\.[0-9a-f]{8})?\.tmp$/

// The decks this process has unpacked, by their slides file.
const opened = new Map()

// { file, name, … } when the slides file `path` comes from a .mdeck file.
export const packedDeck = path => opened.get(resolve(path)) ?? null

// What a deck's outputs are called: talk for talk.md, and for talk.mdeck
// whatever its slides file is called inside.
export const deckName = path => packedDeck(path)?.name ?? basename(path).replace(/\.md$/i, '')

const nameOf = file => basename(file).replace(/\.mdeck$/i, '')
const sha = data => createHash('sha1').update(data).digest('hex')
const problem = message => Object.assign(new Error(message), { status: 400 })

function filesIn(dir, at = '') {
  return readdirSync(resolve(dir, at), { withFileTypes: true }).filter(entry => cleanPath(entry.name) && !OWN_TEMP.test(entry.name)).flatMap(entry => {
    const path = at + entry.name
    return entry.isDirectory() ? filesIn(dir, `${path}/`) : entry.isFile() ? [path] : []
  })
}

// Changes whenever a file in the folder does.
const signature = dir => sha(filesIn(dir).sort().map(path => { const { size, mtimeMs } = statSync(resolve(dir, path)); return `${path}:${size}:${mtimeMs}` }).join('\n'))

// ── Reading ───────────────────────────────────────────────────────────────────

// Unpacks `file` for a command that changes nothing; the folder goes when the
// process ends. Returns { path, code, outside }, `path` being the slides file.
export function openToRead(file) {
  const { deck, all, code } = unpacked(basename(file), readFileSync(file))
  const folder = mkdtempSync(resolve(realpathSync(tmpdir()), 'mdeck-open-'))
  process.once('exit', () => { try { rmSync(folder, { recursive: true, force: true }) } catch {} })
  const dir = resolve(folder, 'deck')
  writeFiles(dir, all)
  const path = resolve(dir, deck.file)
  opened.set(path, { file: resolve(file), name: nameOf(file), dir })
  return { path, code, outside: deck.outside }
}

// ── The .mdeck file on disk ───────────────────────────────────────────────────

// The working folder has the deck in deck/, and in rest/ what else the file
// held; `root` is the deck's folder inside the file. Everything goes back in,
// used by the slides or not: taking files out is not for mdeck to decide.
function packFolder({ folder, root, slides }) {
  const dir = resolve(folder, 'deck'), rest = resolve(folder, 'rest')
  const paths = filesIn(dir)
  if (!paths.includes(slides)) throw new Error(`${slides} is missing from the open deck`)
  const files = {}
  for (const path of [slides, ...paths.filter(path => path !== slides)]) files[root + cleanPath(path)] = resolve(dir, path)
  if (existsSync(rest)) for (const path of filesIn(rest)) files[cleanPath(path)] ??= resolve(rest, path)
  // A theme that only this computer has comes along, as with mdeck pack.
  try { for (const [path, file] of installedLook(resolve(dir, slides))) files[root + path] ??= file } catch {}
  let size = 0
  for (const file of Object.values(files)) size += statSync(file).size
  if (size > SIZE_LIMIT) throw new Error('its files are larger than 500 MB together, more than a .mdeck file can hold')
  return zipOf(Object.fromEntries(Object.entries(files).map(([path, file]) => [path, new Uint8Array(readFileSync(file))])))
}

const stateOf = file => { try { const { size, mtimeMs, ino } = statSync(file); return `${size}:${mtimeMs}:${ino}` } catch (error) { if (error.code === 'ENOENT') return null; throw error } }

// Puts `data` in the place of `file` in one step, once it is all on the disk.
// `expected` is the file's state (stateOf) it may replace.
function replaceFile(file, data, expected) {
  if (expected !== null) try { accessSync(file, constants.W_OK) } catch { throw new Error('it is write-protected') }
  const temp = resolve(dirname(file), `.${basename(file)}.${process.pid}.tmp`)
  try {
    const handle = openSync(temp, 'w', expected === null ? 0o666 : statSync(file).mode & 0o777)
    try { writeFileSync(handle, data); fsyncSync(handle) } finally { closeSync(handle) }
    if (stateOf(file) !== expected) throw new Error('it was changed at this moment')
    renameSync(temp, file)
  } catch (error) { rmSync(temp, { force: true }); throw error }
}

// "talk (my changes).mdeck", or with a number when there is one already.
function freeCopy(file, words) {
  for (let n = 1; ; n++) {
    const copy = resolve(dirname(file), `${nameOf(file)} (${words}${n > 1 ? ` ${n}` : ''}).mdeck`)
    if (!existsSync(copy)) return copy
  }
}

function backUp(file, now = new Date()) {
  const dir = resolve(dirname(file), BACKUP_DIR), prefix = `${nameOf(file)}-`
  mkdirSync(dir, { recursive: true })
  writeFileSync(resolve(dir, `${prefix}${now.toISOString().replace(/[:.]/g, '-').replace(/-\d{3}Z$/, 'Z')}.mdeck`), readFileSync(file))
  const copies = readdirSync(dir).filter(name => name.startsWith(prefix) && /^\d{4}-\d{2}-\d{2}T[\d-]+Z\.mdeck$/.test(name.slice(prefix.length))).sort()
  for (const old of copies.slice(0, -BACKUPS_KEPT)) rmSync(resolve(dir, old), { force: true })
}

// ── Who has it open ───────────────────────────────────────────────────────────

const running = pid => { try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' } }

function sameFiles(a, b) {
  const [x, y] = [readZip(a), readZip(b)]
  return Object.keys(x).length === Object.keys(y).length && Object.entries(x).every(([path, data]) => y[path] && Buffer.from(data).equals(Buffer.from(y[path])))
}

// Takes the note at `note` for this process. One left by an mdeck that is gone
// is cleared, and changes it had not saved become a copy beside the file.
function claim(note, home, file, say) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return writeFileSync(note, JSON.stringify({ pid: process.pid, file }), { flag: 'wx' }) } catch (error) { if (error.code !== 'EEXIST') throw error }
    let left = null, age = Infinity
    try { age = Date.now() - statSync(note).mtimeMs; left = JSON.parse(readFileSync(note, 'utf8')) } catch {}
    if (age < SILENT && (left ? running(left.pid) : age < 2000)) throw Object.assign(problem(`${basename(file)} is open in another mdeck already.`), { hint: 'Its launch page and its editor work on the same file: use that one, or stop it with Ctrl+C first.' })
    if (left?.folder && resolve(left.folder).startsWith(home + sep) && existsSync(left.folder)) recover(left, file, say)
    rmSync(note, { force: true })
  }
  throw problem(`${basename(file)} is being opened by another mdeck.`)
}

function recover(left, file, say) {
  try {
    if (signature(resolve(left.folder, 'deck')) !== left.saved) {
      const data = packFolder(left)
      if (!existsSync(left.file) || !sameFiles(data, readFileSync(left.file))) {
        const copy = freeCopy(file, 'recovered')
        replaceFile(copy, data, null)
        say(`mdeck stopped before it had saved everything the last time. That version is in ${copy}`)
      }
    }
    rmSync(left.folder, { recursive: true, force: true })
  } catch (error) { say(`Changes from the last time could not be put beside the file (${error.message}). They are in ${resolve(left.folder, 'deck')}`) }
}

// ── Working ───────────────────────────────────────────────────────────────────

// Unpacks `given` to work on. Returns { path, code, outside } as openToRead;
// packedDeck(path) then has
//   file       where changes go: the .mdeck file, or the copy that took its place
//   notice     what is wrong with saving, or null; `onNotice(callback)` hears changes
//   save()     saves now what is not saved; true when all is in `file`
//   close()    saves and clears up; happens by itself when the process ends
// `say(message)` tells the person at the terminal.
export function openToWork(given, { say = () => {}, every = 1000 } = {}) {
  const original = realpathSync(given)
  mkdirSync(resolve(mdeckHome(), 'open'), { recursive: true, mode: 0o700 })
  const home = realpathSync(resolve(mdeckHome(), 'open'))
  const note = resolve(home, `${sha(original).slice(0, 16)}.json`)
  claim(note, home, original, say)

  let folder = null, deck, all, rest, root, code, hash, known
  try {
    known = stateOf(original)
    const data = readFileSync(original)
    hash = sha(data);
    ({ deck, all, rest, root, code } = unpacked(basename(original), data))
    folder = mkdtempSync(resolve(home, 'deck-'))
    writeFiles(resolve(folder, 'deck'), all)
    if (rest.length) writeFiles(resolve(folder, 'rest'), rest)
  } catch (error) {
    if (folder) rmSync(folder, { recursive: true, force: true })
    rmSync(note, { force: true })
    throw error
  }

  const dir = resolve(folder, 'deck'), path = resolve(dir, deck.file)
  const packing = { folder, root, slides: deck.file }
  const listeners = new Set()
  let file = original, saved = signature(dir), notice = null, moved = null
  let backedUp = false, closed = false, timer = null
  let seen = saved, waitingSince = null, touched = Date.now()

  const remember = () => { writeFileSync(note, JSON.stringify({ pid: process.pid, file, ...packing, saved })); touched = Date.now() }
  const tell = next => {
    if (next === notice) return
    notice = next
    if (next) say(next)
    for (const callback of listeners) callback(next)
  }
  // The dates alone do not count: some sync programs only touch the file.
  function changedElsewhere() {
    const state = stateOf(file)
    if (state === known) return false
    if (state !== null && sha(readFileSync(file)) !== hash) return true
    if (state !== null) known = state
    return false
  }

  // `last` is the save at the end: a file that was moved away or deleted is
  // then written again where it was, as nothing is there to be overwritten.
  function save({ last = false } = {}) {
    if (closed) return true
    let now
    try {
      now = signature(dir)
      if (now === saved) return true
      if (changedElsewhere()) {
        const copy = freeCopy(file, 'my changes')
        moved = `${basename(file)} was changed by another program. It stays as it is, and your changes are saved in ${basename(copy)} beside it.`
        ;[file, known, hash, backedUp] = [copy, null, null, true]
      }
      const there = stateOf(file)
      if (there === null && known !== null) {
        if (!last) throw new Error('it is no longer where it was')
        known = null
      }
      const data = packFolder(packing)
      if (!backedUp && there !== null) { backUp(file); backedUp = true }
      replaceFile(file, data, known)
      ;[known, hash, saved] = [stateOf(file), sha(data), now]
    } catch (error) {
      tell(`Changes are not in ${basename(file)} yet: ${error.message}. mdeck keeps them and tries again.`)
      return false
    }
    // Saved, whatever becomes of the note.
    try { remember() } catch {}
    tell(moved)
    return true
  }

  // Saves once nothing has changed for a moment. A large deck takes longer to
  // pack, so it is packed less often.
  function look() {
    let wait = every
    try {
      if (Date.now() - touched > SILENT / 4) { const time = new Date(); utimesSync(note, time, time); touched = Date.now() }
      const now = signature(dir)
      if (now === saved) waitingSince = null
      else {
        waitingSince ??= Date.now()
        if (now === seen || Date.now() - waitingSince > LONGEST_WAIT) {
          const started = Date.now()
          const done = save()
          if (done) waitingSince = null
          wait = done ? Math.max(every, 10 * (Date.now() - started)) : Math.max(every, RETRY)
        }
      }
      seen = now
    } catch {} // a file that went while it was looked at: the next look sees the folder as it is
    timer = setTimeout(look, wait).unref()
  }

  function close() {
    if (closed) return
    clearTimeout(timer)
    const done = save({ last: true })
    closed = true
    for (const [at, deck] of opened) if (deck === packed) opened.delete(at)
    process.off('exit', close)
    if (!done) {
      say(`Your changes are in ${dir}, a folder that mdeck opens like any other. Opening ${basename(original)} again also brings them back.`)
      process.exitCode = 1
      return
    }
    // The note goes last: while it is there, the next mdeck clears the folder.
    try { rmSync(folder, { recursive: true, force: true }); rmSync(note, { force: true }) } catch {}
  }

  remember()
  process.once('exit', close)
  timer = setTimeout(look, every).unref()
  const packed = {
    name: nameOf(original), dir, save, close,
    // Another language of the deck, in the same file.
    alsoAt(other) { opened.set(resolve(other), packed) },
    get file() { return file },
    get notice() { return notice },
    onNotice(callback) { listeners.add(callback); return () => listeners.delete(callback) },
  }
  opened.set(path, packed)
  return { path, code, outside: deck.outside }
}

// Ctrl+C and a closed terminal end the process the way that saves first.
export function saveOnStop() {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => process.exit(0))
}
