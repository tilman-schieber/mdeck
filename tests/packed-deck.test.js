import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, lstatSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { deckZip, readZip, slideFiles, zipOf } from '../src/core/deckFiles.js'
import { openToRead, openToWork, packedDeck } from '../src/build/packedDeck.js'
import { outputsFor } from '../src/build/homePlugin.js'
import { mdeckHome } from '../src/extensions/discover.js'

const bin = resolve(import.meta.dirname, '../bin/mdeck.js')
const bytes = text => new TextEncoder().encode(text)
const text = data => new TextDecoder().decode(data)
const SOURCE = '---\nmeta:\n  title: Garden\n---\n\n# One\n\n![](img/a.png)\n\n---\n\n# Two\n'
const packed = (source = SOURCE) => deckZip({ file: 'talk.md', folder: 'talk', source, files: { 'img/a.png': bytes('a'), 'unused.txt': bytes('kept') } })
function garden(data = packed()) {
  const dir = realpathSync(mkdtempSync(resolve(tmpdir(), 'mdeck-packed-'))), file = resolve(dir, 'garden.mdeck')
  writeFileSync(file, data)
  return { dir, file, read: (path = file) => { const files = readZip(readFileSync(path)); return { files, slides: text(files['talk/talk.md']) } } }
}
// Opens without its timer coming into play, so each test says when to save.
const open = (file, said = []) => { const { path } = openToWork(file, { say: line => said.push(line), every: 1e6 }); return { path, deck: packedDeck(path), said } }
const openFolders = () => { const home = resolve(mdeckHome(), 'open'); return existsSync(home) ? readdirSync(home) : [] }
const until = async (check, what) => { for (let i = 0; i < 600; i++) { if (await check()) return; await new Promise(done => setTimeout(done, 50)) } assert.fail(`Waited too long: ${typeof what === 'function' ? what() : what}`) }

test('changes go back into the .mdeck file, with everything else that was in it', () => {
  const data = zipOf({ 'talk/talk.md': bytes(SOURCE), 'talk/unused.txt': bytes('kept'), 'talk/img/a.png': bytes('a'), 'beside/notes.txt': bytes('n') })
  const { dir, file, read } = garden(data)
  const { path, deck } = open(file)
  assert.equal(deck.save(), true)
  assert.deepEqual(readFileSync(file), Buffer.from(data), 'nothing changed, nothing written')
  writeFileSync(path, SOURCE.replace('One', 'Uno'))
  writeFileSync(resolve(dirname(path), 'talk.results.json'), '{"version":1,"rooms":{}}')
  mkdirSync(resolve(dirname(path), 'video'))
  writeFileSync(resolve(dirname(path), 'video/b.mp4'), 'b')
  writeFileSync(resolve(dirname(path), 'talk.md.12.0a0b0c0d.tmp'), 'half')
  assert.equal(deck.save(), true)
  const { files, slides } = read()
  assert.match(slides, /# Uno/)
  assert.deepEqual(Object.keys(files).sort(), ['beside/notes.txt', 'talk/img/a.png', 'talk/talk.md', 'talk/talk.results.json', 'talk/unused.txt', 'talk/video/b.mp4'])
  assert.deepEqual(slideFiles(files, 'garden.mdeck'), ['talk/talk.md'])
  const backups = readdirSync(resolve(dir, '.mdeck-backups'))
  assert.equal(backups.length, 1)
  assert.deepEqual(readFileSync(resolve(dir, '.mdeck-backups', backups[0])), Buffer.from(data))
  deck.close()
  assert.deepEqual([packedDeck(path), existsSync(path), openFolders()], [null, false, []])
  assert.deepEqual(readdirSync(dir).sort(), ['.mdeck-backups', 'garden.mdeck'])
})

test('a file that something else changed is left alone, and a copy takes the changes', () => {
  const { dir, file, read } = garden(), { path, deck, said } = open(file)
  const heard = []
  deck.onNotice(notice => heard.push(notice))
  // Touched by a sync program, with the same content: not a change.
  utimesSync(file, new Date(), new Date(Date.now() + 5000))
  writeFileSync(path, SOURCE + '\nmine 1\n')
  assert.equal(deck.save(), true)
  assert.match(read().slides, /mine 1/)
  const theirs = packed(SOURCE + '\ntheirs\n')
  writeFileSync(file, theirs)
  writeFileSync(path, SOURCE + '\nmine 2\n')
  assert.equal(deck.save(), true)
  writeFileSync(path, SOURCE + '\nmine 3\n')
  deck.close()
  assert.deepEqual(readFileSync(file), Buffer.from(theirs))
  assert.match(read(resolve(dir, 'garden (my changes).mdeck')).slides, /mine 3/)
  assert.deepEqual([said.length, heard.length], [1, 1])
  assert.match(said[0], /garden\.mdeck was changed by another program.*garden \(my changes\)\.mdeck/)
})

test('a file that was moved away is waited for, and written again at the end', () => {
  const { dir, file, read } = garden(), { path, deck, said } = open(file)
  renameSync(file, resolve(dir, 'away.mdeck'))
  writeFileSync(path, SOURCE + '\nmine\n')
  assert.equal(deck.save(), false)
  assert.match(deck.notice, /no longer where it was/)
  assert.equal(existsSync(file), false)
  renameSync(resolve(dir, 'away.mdeck'), file)
  assert.equal(deck.save(), true)
  assert.equal(deck.notice, null)
  assert.match(read().slides, /mine/)
  rmSync(file)
  writeFileSync(path, SOURCE + '\nlater\n')
  deck.close()
  assert.match(read().slides, /later/)
  assert.equal(said.length, 1)
})

test('changes that cannot be saved are kept, and come back the next time', () => {
  const { dir, file, read } = garden(), { path, deck, said } = open(file)
  writeFileSync(path, SOURCE + '\nmine\n')
  renameSync(dir, `${dir}-gone`)
  const before = process.exitCode
  deck.close()
  process.exitCode = before
  assert.ok(existsSync(path))
  assert.ok(said.at(-1).includes(dirname(path)))
  renameSync(`${dir}-gone`, dir)
  assert.doesNotMatch(read().slides, /mine/)
  // As if that mdeck had ended long ago.
  const note = resolve(mdeckHome(), 'open', openFolders().find(name => name.endsWith('.json')))
  utimesSync(note, new Date(0), new Date(0))
  const next = open(file)
  assert.match(next.said[0], /garden \(recovered\)\.mdeck/)
  assert.match(read(resolve(dir, 'garden (recovered).mdeck')).slides, /mine/)
  assert.equal(readFileSync(next.path, 'utf8'), SOURCE)
  assert.equal(existsSync(path), false)
  next.deck.close()
  assert.deepEqual(openFolders(), [])
})

test('a file is open once at a time, also through a link to it', () => {
  const { dir, file, read } = garden(), link = resolve(dir, 'link.mdeck')
  symlinkSync(file, link)
  const { path, deck } = open(link)
  assert.throws(() => open(file), { status: 400, message: /open in another mdeck/ })
  assert.equal(readFileSync(openToRead(file).path, 'utf8'), SOURCE, 'reading it is fine')
  writeFileSync(path, SOURCE + '\nmine\n')
  deck.close()
  assert.ok(lstatSync(link).isSymbolicLink())
  assert.match(read().slides, /mine/)
  open(file).deck.close()
})

test('a file that is no deck leaves nothing behind', () => {
  const { file } = garden(bytes('nothing'))
  assert.throws(() => open(file), { status: 400, message: /damaged/ })
  assert.deepEqual(openFolders(), [])
})

test('the launch page puts its outputs beside the .mdeck file', () => {
  const { dir, file } = garden(), { path, deck } = open(file)
  const outputs = outputsFor(path)
  assert.deepEqual(Object.values(outputs).map(output => output.file), ['dist/index.html', 'garden.html', 'garden.pdf'].map(name => resolve(dir, name)))
  deck.close()
})

const mdeck = (dir, ...args) => spawnSync(process.execPath, [bin, ...args], { cwd: dir, encoding: 'utf8' })

test('commands that read a deck take a .mdeck file and leave it as it is', () => {
  const { dir, file } = garden(packed(SOURCE.replace('a.png', 'none.png'))), before = readFileSync(file)
  const check = mdeck(dir, 'check', 'garden.mdeck')
  assert.match(check.stdout, /^garden\.mdeck\/talk\.md:\d+:.*none\.png/m)
  assert.doesNotMatch(check.stdout, /mdeck-open-/)
  assert.match(mdeck(dir, 'results', 'garden.mdeck').stderr + mdeck(dir, 'results', 'garden.mdeck').stdout, /No answers kept in garden\.mdeck/)
  assert.equal(mdeck(dir, 'list', 'layouts', 'garden.mdeck').status, 0)
  assert.equal(mdeck(dir, 'send', 'garden.mdeck', '--no-pdf').status, 0)
  assert.match(readFileSync(resolve(dir, 'garden.html'), 'utf8'), /Two/)
  assert.match(mdeck(dir, 'pack', 'garden.mdeck').stdout + mdeck(dir, 'pack', 'garden.mdeck').stderr, /packed already/)
  assert.deepEqual(readFileSync(file), before)
  assert.deepEqual(readdirSync(dir).sort(), ['garden.html', 'garden.mdeck'])
})

// Starts a command and returns its first address, what it says and its process,
// which ends with the test `t` at the latest: a failed test must not wait for it.
async function serve(t, dir, ...args) {
  const child = spawn(process.execPath, [bin, ...args, '--no-open'], { cwd: dir, env: { ...process.env, FORCE_COLOR: '0' } })
  const running = { child, output: '', ended: new Promise(done => child.once('exit', code => done(code))) }
  t.after(() => { child.kill('SIGKILL') })
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { running.output += data })
  await until(() => /https?:\/\/[^\s]+/.test(running.output.replace(/\x1b\[[0-9;]*m/g, '')) && /Editing|Presenting/.test(running.output), () => `mdeck ${args.join(' ')} said: ${running.output}`)
  running.url = running.output.replace(/\x1b\[[0-9;]*m/g, '').match(/https?:\/\/[^\s]+/)[0]
  return running
}
const post = async (url, body) => (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()

test('mdeck edit saves into the .mdeck file, on its own and on Ctrl+C, and a crash loses nothing', { timeout: 120000 }, async t => {
  const { dir, file, read } = garden()
  const first = await serve(t, dir, 'edit', 'garden.mdeck')
  const at = path => new URL(`/__mdeck/${path}`, first.url)
  let deck = await (await fetch(at('deck'))).json()
  assert.deepEqual([deck.name, deck.path, deck.notice], ['garden.mdeck', file, null])
  assert.match(mdeck(dir, 'edit', 'garden.mdeck').stdout + mdeck(dir, 'edit', 'garden.mdeck').stderr, /open in another mdeck/)
  let { hash } = await post(at('source'), { source: SOURCE + '\nfirst\n', base: deck.hash })
  await until(() => /first/.test(read().slides), 'the change to be saved by itself')
  await post(at('source'), { source: SOURCE + '\nsecond\n', base: hash })
  first.child.kill('SIGINT')
  assert.equal(await first.ended, 0)
  assert.match(read().slides, /second/)

  const second = await serve(t, dir, 'edit', 'garden.mdeck')
  deck = await (await fetch(new URL('/__mdeck/deck', second.url))).json()
  await post(new URL('/__mdeck/source', second.url), { source: SOURCE + '\nthird\n', base: deck.hash })
  second.child.kill('SIGKILL')
  await second.ended
  const third = await serve(t, dir, 'edit', 'garden.mdeck')
  const recovered = resolve(dir, 'garden (recovered).mdeck')
  assert.match(existsSync(recovered) ? read(recovered).slides : read().slides, /third/)
  third.child.kill('SIGTERM')
  assert.equal(await third.ended, 0)
})

test('answers and drawings of mdeck run end up in the .mdeck file', { timeout: 120000 }, async t => {
  const { dir, file, read } = garden()
  const running = await serve(t, dir, 'run', 'garden.mdeck', '--no-server')
  // It listens on localhost, which may be the IPv4 or the IPv6 address, as in
  // containers; another test's server may have the same port on the other one.
  let base = null
  const tried = {}
  await until(async () => {
    for (const host of ['127.0.0.1', '[::1]']) {
      const url = new URL(running.url)
      url.hostname = host
      try {
        const info = await (await fetch(new URL('/__mdeck/home/info', url))).json()
        if (info.file === file) { base = url; return true }
        tried[host] = `serves ${info.file}`
      } catch (error) { tried[host] = error.cause?.code ?? error.message }
    }
  }, () => `${running.url} to answer: ${JSON.stringify(tried)}\n${running.output}`)
  const at = path => new URL(`/__mdeck/${path}`, base)
  const { deckHash } = await (await fetch(at('ink'))).json()
  const stroke = { id: 'x:1', tool: 'pen', color: 'ink', width: 4, points: [[1, 1, 0.5], [9, 9, 0.5]] }
  assert.equal((await post(at('ink/ops'), { deckHash, ops: [{ type: 'add', slideId: 'slide-1', stroke }] })).status, 200)
  assert.deepEqual(await post(at('results'), { room: 'poll', closed: false, answers: [{ id: 'p1', value: 'yes', at: 1 }] }), { ok: true })
  const info = await (await fetch(at('home/info'))).json()
  assert.deepEqual([info.name, info.packed, 'pack' in info.outputs], ['garden.mdeck', true, false])
  running.child.kill('SIGINT')
  assert.equal(await running.ended, 0)
  const { files, slides } = read()
  assert.match(slides, /id: one/, 'the slide drawn on got its id')
  assert.match(text(files['talk/talk.drawings.json']), /x:1/)
  assert.ok(files['talk/talk.results.json'])
})
