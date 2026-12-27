import test from 'node:test'
import assert from 'node:assert/strict'
import { hashOf, lookInto, readFiles, syncFolder, textOf } from '../browser/folder.js'
import { createTouched } from '../browser/store.js'

const bytes = text => new TextEncoder().encode(text)
const missing = () => Object.assign(new Error('gone'), { name: 'NotFoundError' })

// A folder as the browser hands it out, over { name: text | folder }. Times
// are counted by `clock`; `beforeClose` runs between writing and replacing.
function disk(clock) {
  const hooks = { beforeClose: () => {}, writes: [] }
  const folder = (name = 'talk') => {
    const inside = new Map()
    const file = (own, name) => ({
      kind: 'file', name, own,
      async getFile() { if (inside.get(name)?.own !== own) throw missing(); const { data, time } = own; return { size: data.length, lastModified: time, arrayBuffer: async () => data.slice().buffer } },
      async createWritable() {
        let next
        return {
          async write(data) { next = data.slice(); hooks.beforeClose(name) },
          async abort() {},
          async close() { own.data = next; own.time = clock.now; hooks.writes.push(name) },
        }
      },
    })
    return {
      kind: 'directory', name, inside,
      async *entries() { yield* [...inside] },
      async getDirectoryHandle(name, { create } = {}) { if (!inside.has(name)) { if (!create) throw missing(); inside.set(name, folder(name)) } return inside.get(name) },
      async getFileHandle(name, { create } = {}) { if (!inside.has(name)) { if (!create) throw missing(); this.set(name, '') } return inside.get(name) },
      async removeEntry(name) { if (!inside.delete(name)) throw missing() },
      set(name, text) { const at = inside.get(name)?.own; if (at) { at.data = bytes(text); at.time = clock.now } else inside.set(name, file({ data: bytes(text), time: clock.now }, name)) },
      text(name) { const at = inside.get(name)?.own; return at ? new TextDecoder().decode(at.data) : null },
    }
  }
  return { root: folder(), hooks }
}

function setup({ source = '# One\n', files = {} } = {}) {
  const clock = { now: 1e6 }
  const { root, hooks } = disk(clock)
  const items = new Map(), storage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value) }, removeItem: key => { items.delete(key) }, key: n => [...items.keys()][n], get length() { return items.size } }
  let token = 0
  const touched = createTouched('deck', { storage, newToken: () => String(++token) })
  const here = { source, hash: 0, files: new Map(Object.entries(files)) }
  const mine = {
    slides: () => ({ file: 'slides.md', source: here.source, hash: here.hash }),
    setSlides(source, hash) { if (hash !== here.hash) return false; here.source = source; here.hash++; return true },
    touched: touched.all.bind(touched), untouch: touched.remove,
    read: async path => here.files.has(path) ? bytes(here.files.get(path)) : null,
    async take(path, data, given) { if (touched.token(path) !== given) return false; data ? here.files.set(path, new TextDecoder().decode(data)) : here.files.delete(path); return true },
    kept: null, async keep(link) { this.kept = structuredClone({ synced: link.synced, writing: link.writing }) },
  }
  const link = { handle: root }, seen = new Map(), decided = new Map()
  const pass = (more = {}) => syncFolder({ link, mine, seen, decided, now: () => clock.now, ...more })
  return {
    clock, root, hooks, here, mine, link, decided, touched, pass,
    type(text) { here.source = text; here.hash++ },
    put(path, text) { text === null ? here.files.delete(path) : here.files.set(path, text); touched.add(path) },
    wait(ms = 5000) { clock.now += ms },
    async begin() { for (const path of here.files.keys()) touched.add(path); await pass(); clock.now += 5000; await pass(); hooks.writes.length = 0 },
  }
}
const nothing = { conflicts: [], missing: false, waiting: false }

test('a talk is written into an empty folder, and then only what changes', async () => {
  const talk = setup({ files: { 'img/a.png': 'A', 'data/x.csv': '1' } })
  for (const path of talk.here.files.keys()) talk.touched.add(path)
  assert.deepEqual(await talk.pass(), nothing)
  assert.equal(talk.root.text('slides.md'), '# One\n')
  assert.equal(talk.root.inside.get('img').text('a.png'), 'A')
  assert.equal(talk.hooks.writes.at(-1), 'slides.md', 'the slides come after what they name')
  assert.equal(talk.touched.all().size, 0)
  talk.hooks.writes.length = 0
  talk.wait()
  await talk.pass()
  assert.deepEqual(talk.hooks.writes, [])
  talk.type('# Two\n')
  await talk.pass()
  assert.deepEqual([talk.hooks.writes, talk.root.text('slides.md')], [['slides.md'], '# Two\n'])
})

test('what another program changes, adds and deletes is taken over', async () => {
  const talk = setup({ files: { 'a.csv': '1', 'b.csv': '2' } })
  await talk.begin()
  talk.root.set('slides.md', '# From Git\n')
  talk.root.set('a.csv', '10')
  talk.root.set('new.csv', '3')
  talk.root.inside.delete('b.csv')
  talk.root.set('.gitignore', 'x')
  assert.equal((await talk.pass()).waiting, true, 'it may still be being written')
  assert.equal(talk.here.source, '# One\n')
  talk.wait()
  assert.deepEqual(await talk.pass(), nothing)
  assert.equal(talk.here.source, '# From Git\n')
  assert.deepEqual([...talk.here.files], [['a.csv', '10'], ['new.csv', '3']])
  assert.deepEqual(talk.hooks.writes, [], 'and not written back')
})

test('nothing is taken over while the talk is given, but changes are saved', async () => {
  const talk = setup({ files: { 'a.csv': '1' } })
  await talk.begin()
  talk.root.set('a.csv', '10')
  talk.wait()
  talk.type('# Two\n')
  await talk.pass({ hold: true })
  assert.deepEqual([talk.here.files.get('a.csv'), talk.root.text('slides.md')], ['1', '# Two\n'])
})

test('a change on both sides is never overwritten without an answer', async () => {
  for (const [use, wanted] of [['mine', '# Mine\n'], ['folder', '# Theirs\n']]) {
    const talk = setup()
    await talk.begin()
    talk.type('# Mine\n')
    talk.root.set('slides.md', '# Theirs\n')
    talk.wait()
    const { conflicts } = await talk.pass()
    assert.deepEqual(conflicts.map(({ path }) => path), ['slides.md'])
    assert.deepEqual([talk.root.text('slides.md'), talk.here.source], ['# Theirs\n', '# Mine\n'])
    talk.decided.set('slides.md', { use, ...conflicts[0] })
    // The file changed once more since the question: it is asked again.
    talk.root.set('slides.md', '# Theirs, later\n')
    assert.equal((await talk.pass()).conflicts.length, 1)
    talk.root.set('slides.md', '# Theirs\n')
    talk.wait()
    assert.deepEqual(await talk.pass(), nothing)
    assert.deepEqual([talk.root.text('slides.md'), talk.here.source], [wanted, wanted])
  }
})

test('the same change on both sides is no conflict, nor is a byte order mark', async () => {
  const talk = setup()
  await talk.begin()
  talk.type('# Two\n')
  talk.root.set('slides.md', '\uFEFF# Two\n')
  assert.deepEqual(await talk.pass(), nothing)
  assert.deepEqual(talk.hooks.writes, [])
})

test('a file that changes in the very moment it is written is left alone', async () => {
  const talk = setup()
  await talk.begin()
  talk.type('# Mine\n')
  talk.hooks.beforeClose = () => { talk.hooks.beforeClose = () => {}; talk.wait(1); talk.root.set('slides.md', '# Theirs\n') }
  assert.equal((await talk.pass()).waiting, true)
  assert.equal(talk.root.text('slides.md'), '# Theirs\n')
  assert.equal((await talk.pass()).conflicts.length, 1)
})

test('a change right after a save is seen though its time and size are the same', async () => {
  const talk = setup()
  await talk.begin()
  talk.type('# Two\n')
  await talk.pass()
  talk.root.set('slides.md', '# Six\n')
  talk.wait()
  await talk.pass()
  assert.equal(talk.here.source, '# Six\n')
})

test('slides that vanish stay here, and nothing else is touched until they are back', async () => {
  const talk = setup({ files: { 'a.csv': '1' } })
  await talk.begin()
  const before = talk.root.inside.get('slides.md')
  talk.root.inside.delete('slides.md')
  talk.root.inside.delete('a.csv')
  talk.type('# Two\n')
  assert.deepEqual(await talk.pass(), { ...nothing, waiting: true })
  for (let i = 0; i < 3; i++) assert.deepEqual(await talk.pass(), { ...nothing, missing: true })
  assert.deepEqual([talk.here.source, talk.here.files.get('a.csv'), talk.hooks.writes.length], ['# Two\n', '1', 0])
  talk.root.inside.set('slides.md', before)
  talk.root.set('a.csv', '1')
  talk.wait()
  assert.deepEqual(await talk.pass(), nothing)
  assert.equal(talk.root.text('slides.md'), '# Two\n')
})

test('a file deleted here goes from the folder, but not one that changed there, and the other way round', async () => {
  const talk = setup({ files: { 'a.csv': '1', 'b.csv': '2', 'c.csv': '3' } })
  await talk.begin()
  talk.put('a.csv', null)
  talk.put('b.csv', null)
  talk.root.set('b.csv', '20')
  talk.put('c.csv', '30')
  talk.root.inside.delete('c.csv')
  talk.wait()
  await talk.pass()
  assert.deepEqual([...talk.here.files].sort(), [['b.csv', '20'], ['c.csv', '30']])
  assert.deepEqual(['a.csv', 'b.csv', 'c.csv'].map(name => talk.root.text(name)), [null, '20', '30'])
})

test('a file missing here without having been deleted is taken again, not deleted', async () => {
  const talk = setup()
  await talk.begin()
  talk.root.set('a.csv', '1')
  talk.wait()
  await talk.pass()
  assert.equal(talk.here.files.get('a.csv'), '1')
  talk.link.synced = {}
  talk.here.files.clear()
  await talk.pass()
  assert.deepEqual([talk.root.text('a.csv'), talk.here.files.get('a.csv')], ['1', '1'])
})

test('a page closed while it wrote goes on without asking', async () => {
  const talk = setup()
  await talk.begin()
  talk.type('# Two\n')
  // Written, but not noted as the same on both sides any more; then typed on.
  talk.link.writing = { 'slides.md': await hashOf(bytes('# Two\n')) }
  talk.root.set('slides.md', '# Two\n')
  talk.type('# Three\n')
  assert.deepEqual(await talk.pass(), nothing)
  assert.equal(talk.root.text('slides.md'), '# Three\n')
  // Or made, but still empty.
  talk.put('a.csv', '1')
  talk.link.writing = { 'a.csv': await hashOf(bytes('1')) }
  talk.root.set('a.csv', '')
  assert.deepEqual(await talk.pass(), nothing)
  assert.equal(talk.root.text('a.csv'), '1')
})

test('a write that fails keeps the change for the next time', async () => {
  const talk = setup({ files: { 'a.csv': '1' } })
  await talk.begin()
  talk.put('a.csv', '2')
  talk.hooks.beforeClose = () => { throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }) }
  await assert.rejects(talk.pass(), { name: 'QuotaExceededError' })
  assert.deepEqual([talk.root.text('a.csv'), talk.touched.all().size], ['1', 1])
  talk.hooks.beforeClose = () => {}
  await talk.pass()
  assert.deepEqual([talk.root.text('a.csv'), talk.touched.all().size], ['2', 0])
})

test('another language opened in the middle of a pass is not written into the file of the first', async () => {
  const talk = setup()
  await talk.begin()
  const { slides } = talk.mine
  let asked = 0
  talk.mine.slides = () => asked++ ? { file: 'slides.de.md', source: '# Eins\n', hash: 0 } : slides()
  assert.equal((await talk.pass()).waiting, true)
  assert.equal(talk.root.text('slides.md'), '# One\n')
})

test('hidden files and packages in a folder are not the talk\'s', async () => {
  const { root } = setup()
  root.set('slides.md', 'x')
  root.set('slides.md.crswap', 'x')
  ;(await root.getDirectoryHandle('.git', { create: true })).set('config', 'x')
  ;(await root.getDirectoryHandle('node_modules', { create: true })).set('a.js', 'x')
  ;(await root.getDirectoryHandle('bilder', { create: true })).set('scho\u0308n.png', 'x')
  const there = await lookInto(root)
  assert.deepEqual([...there.files.keys()], ['slides.md', 'bilder/schön.png'])
  assert.deepEqual(Object.keys(await readFiles(there, 'bilder/')), ['bilder/schön.png'])
  assert.throws(() => textOf(Uint8Array.of(0x23, 0xfc)), /UTF-8/)
})
