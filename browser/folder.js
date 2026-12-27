// A folder on this computer kept in step with the talk in this browser. Every
// change is in the browser first, so none is lost when the folder cannot be
// written. One pass (`syncFolder`) then compares three states of each file:
// here, in the folder, and as both last agreed (`link.synced`). What changed
// on one side goes to the other; what changed on both is asked about.
import { cleanPath, SIZE_LIMIT } from '../src/core/deckFiles.js'

// More files than a talk has: somebody chose a folder far above it.
const FILE_LIMIT = 5000
// Some disks note times by two seconds only: a file read sooner after its
// last change may change again without its time or size showing it.
const COARSE = 2000
// A file changed this recently may still be being written.
const SETTLED = 500

const isGone = error => error?.name === 'NotFoundError' || error?.name === 'TypeMismatchError'
const withoutMark = bytes => bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF ? bytes.subarray(3) : bytes
export async function hashOf(bytes) {
  const sum = await crypto.subtle.digest('SHA-256', withoutMark(bytes))
  return Array.from(new Uint8Array(sum), byte => byte.toString(16).padStart(2, '0')).join('')
}
export const textOf = bytes => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { throw new Error('The slides are not saved as UTF-8. Save them as UTF-8 in your text editor first.') }
}
const bytesOf = async file => new Uint8Array(await file.arrayBuffer())

/**
 * What is in a folder: { files, folders }, handles by their path in the deck.
 * Hidden files, and with them Git's, are left out, as are installed packages.
 */
export async function lookInto(root) {
  const files = new Map(), folders = new Map([['', root]])
  const visit = async (folder, prefix) => {
    for await (const [name, handle] of folder.entries()) {
      const path = cleanPath(prefix + name)
      // The browser writes beside a file first, under this name.
      if (!path || name.endsWith('.crswap')) continue
      if (handle.kind === 'directory') { folders.set(path, handle); await visit(handle, `${path}/`) }
      else files.set(path, { handle, name, folder })
      if (files.size + folders.size > FILE_LIMIT) throw new Error(`There are more than ${FILE_LIMIT} files in this folder. Choose the folder of the talk itself.`)
    }
  }
  await visit(root, '')
  return { files, folders }
}

/** All files below `prefix` as { path: bytes }, their paths as in `there`. */
export async function readFiles(there, prefix = '') {
  const found = [], read = {}
  let size = 0
  for (const [path, { handle }] of there.files) {
    if (!path.startsWith(prefix)) continue
    const file = await handle.getFile()
    size += file.size
    if (size > SIZE_LIMIT) throw new Error('The files in it are larger than 500 MB together. Choose the folder of the talk itself.')
    found.push([path, file])
  }
  for (const [path, file] of found) read[path] = await bytesOf(file)
  return read
}

async function makeFolder(there, path) {
  let at = '', folder = there.folders.get('')
  for (const name of path.split('/').slice(0, -1)) {
    at = at ? `${at}/${name}` : name
    if (!there.folders.has(at)) there.folders.set(at, await folder.getDirectoryHandle(name, { create: true }))
    folder = there.folders.get(at)
  }
  return folder
}

const sameFile = (a, b) => a.lastModified === b.lastModified && a.size === b.size

// Writes a file unless it is no longer the one that was looked at (`seen`, or
// null for none), and returns it as it is then. The browser puts the new file
// in place in one step.
async function writeInto(...given) {
  try { return await put(...given) } catch (error) { if (isGone(error)) return null; throw error }
}
async function put(there, path, bytes, seen) {
  let entry = there.files.get(path)
  if (!entry) {
    const folder = await makeFolder(there, path), name = path.split('/').pop()
    try { await folder.getFileHandle(name); return null } catch (error) { if (!isGone(error)) throw error }
    entry = { handle: await folder.getFileHandle(name, { create: true }), name, folder }
    seen = await entry.handle.getFile()
  }
  const writer = await entry.handle.createWritable()
  try {
    await writer.write(bytes)
    if (!sameFile(await entry.handle.getFile(), seen)) { await writer.abort(); return null }
  } catch (error) { await writer.abort().catch(() => {}); throw error }
  await writer.close()
  return entry.handle.getFile()
}

/**
 * One pass over a folder. `link` is { handle, synced: { path: { hash, size,
 * mtime, at } }, writing: { path: hash } }, changed here and kept by
 * `mine.keep(link)`. `mine` is the talk in this browser (folderSync.js, and a
 * plain one in the tests). `decided` holds answers to conflicts: { path:
 * { use: 'folder' | 'mine', disk, here } }. `seen` remembers from one pass to
 * the next what was just changing. With `hold` nothing is taken from the
 * folder, so that a talk does not change while it is given.
 * Returns { conflicts: [{ path, disk, here }], missing, waiting }: `missing`
 * when the slides are not in the folder, `waiting` when a file was changing.
 */
export async function syncFolder({ link, mine, decided = new Map(), seen = new Map(), hold = false, now = Date.now }) {
  link.synced ??= {}
  link.writing ??= {}
  const there = await lookInto(link.handle)
  const { file: slides } = mine.slides()
  const conflicts = []
  let waiting = false

  // Nothing is taken over at the first look when it may only be half of it.
  const settled = (path, mark, recent) => {
    if (!recent || seen.get(path) === mark) { seen.delete(path); return true }
    seen.set(path, mark)
    waiting = true
    return false
  }
  const agree = async (path, hash, file) => {
    link.synced[path] = { hash, size: file.size, mtime: file.lastModified, at: now() }
    delete link.writing[path]
    await mine.keep(link)
  }
  const forget = async path => {
    delete link.synced[path]
    delete link.writing[path]
    await mine.keep(link)
  }

  // The slides are missing: another branch in Git, perhaps. Until they are
  // back nothing else is taken or written, as it belongs to them.
  if (!there.files.has(slides) && link.synced[slides]) {
    const missing = seen.get(slides) === 'gone'
    seen.set(slides, 'gone')
    return { conflicts, missing, waiting: !missing }
  }
  if (seen.get(slides) === 'gone') seen.delete(slides)

  const paths = new Set([...there.files.keys(), ...Object.keys(link.synced), ...mine.touched().keys()])
  // The slides come last, after the pictures they name.
  paths.delete(slides)
  for (const path of [...paths, slides]) {
    const isSlides = path === slides
    const known = link.synced[path]
    const entry = there.files.get(path)
    const file = await entry?.handle.getFile().catch(error => { if (isGone(error)) return null; throw error })
    // Taken away since the folder was looked into.
    if (entry && !file) { waiting = true; continue }
    if (file?.size > SIZE_LIMIT) continue
    let bytes = null, disk = null
    if (file) {
      const unchanged = known && known.mtime === file.lastModified && known.size === file.size
      if (unchanged && known.at - known.mtime > COARSE) disk = known.hash
      else {
        try { bytes = await bytesOf(file) } catch (error) { if (!isGone(error) && error?.name !== 'NotReadableError') throw error; waiting = true; continue }
        disk = await hashOf(bytes)
        if (disk === known?.hash) await agree(path, disk, file)
      }
    }

    const token = mine.touched().get(path)
    const text = isSlides ? mine.slides() : null
    // Another language was opened meanwhile: the next pass begins with it.
    if (isSlides && text.file !== slides) return { conflicts, missing: false, waiting: true }
    // Read only when it can differ: these can be films.
    const own = isSlides ? new TextEncoder().encode(text.source) : token || !known ? await mine.read(path) : undefined
    const here = own === undefined ? known.hash : own && await hashOf(own)
    const base = known?.hash ?? null
    const done = () => { if (token) mine.untouch(path, token) }

    if (here === disk) {
      if (disk && !known) await agree(path, disk, file)
      else if (!disk && known) await forget(path)
      seen.delete(path)
      done()
      continue
    }

    // This page may have been closed while it wrote the file, after that or
    // right after it was made.
    const writing = link.writing[path]
    const ours = disk === base || (writing && (disk === writing || (!known && file?.size === 0)))
    const answer = decided.get(path)
    const answered = answer?.disk === disk && (answer.use === 'mine' || answer.here === here) ? answer.use : null
    // A file taken out on one side and changed on the other stays, changed.
    const write = here && (ours || (!disk && here !== base) || answered === 'mine')
    const take = !write && disk && (here === base || !here && !ours || answered === 'folder')

    if (write) {
      link.writing[path] = here
      await mine.keep(link)
      const written = await writeInto(there, path, own, file)
      if (!written) { waiting = true; continue }
      await agree(path, here, written)
      decided.delete(path)
      done()
    } else if (take || (!disk && here === base)) {
      if (hold) continue
      if (!settled(path, disk ? `${file.lastModified}:${file.size}` : 'gone', !disk || Math.abs(now() - file.lastModified) < SETTLED)) continue
      if (disk) bytes ??= await bytesOf(file)
      const taken = isSlides ? mine.setSlides(textOf(withoutMark(bytes)), text.hash) : await mine.take(path, disk ? bytes : null, token)
      if (!taken) { waiting = true; continue }
      if (disk) await agree(path, disk, file); else await forget(path)
      decided.delete(path)
      done()
    } else if (!here && ours) {
      // Taken out here.
      if (!sameFile(await entry.handle.getFile(), file)) { waiting = true; continue }
      await entry.folder.removeEntry(entry.name)
      await forget(path)
      done()
    } else conflicts.push({ path, disk, here })
  }
  return { conflicts, missing: false, waiting }
}
