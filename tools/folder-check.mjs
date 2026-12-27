// The browser-only editor working in a folder, in a real Chrome. The folder is
// one of the browser's own (OPFS), as nobody is there to choose one: its
// handles are the same as those of a folder on the disk.
//   npm run test:folder [-- screenshot-folder]
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'vite'
import { launchChrome, NAVIGATED, serveDirectory } from '../src/build/chrome.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pictures = process.argv[2] && resolve(process.argv[2])
if (pictures) mkdirSync(pictures, { recursive: true })
const dist = mkdtempSync(resolve(tmpdir(), 'mdeck-folder-'))
for (const mode of ['production', 'reader']) await build({ configFile: resolve(root, 'browser/vite.config.js'), mode, logLevel: 'error', build: { outDir: dist } })

// In every page: the folder that is "chosen", another program that works in
// it, and a browser that has to be asked again while `mdeck-test-ask` is set.
const helpers = `(() => {
  const at = async (path, create = false) => { let folder = await navigator.storage.getDirectory(); for (const name of path.split('/').filter(Boolean)) folder = await folder.getDirectoryHandle(name, { create }); return folder }
  const split = path => [path.slice(0, path.lastIndexOf('/') + 1), path.slice(path.lastIndexOf('/') + 1)]
  window.disk = {
    async read(path) { const [folder, name] = split(path); try { return await (await (await (await at(folder)).getFileHandle(name)).getFile()).text() } catch { return null } },
    async write(path, text) { const [folder, name] = split(path); const writer = await (await (await at(folder, true)).getFileHandle(name, { create: true })).createWritable(); await writer.write(text); await writer.close() },
    async remove(path) { const [folder, name] = split(path); await (await at(folder)).removeEntry(name) },
    async list(path) { const all = []; const visit = async (folder, before) => { for await (const [name, handle] of folder.entries()) handle.kind === 'file' ? all.push(before + name) : await visit(handle, before + name + '/') }; await visit(await at(path), ''); return all.sort() },
  }
  window.showDirectoryPicker = async () => { const path = localStorage.getItem('mdeck-test-choose'); if (!path) throw new DOMException('', 'AbortError'); return at(path, true) }
  FileSystemHandle.prototype.queryPermission = async () => localStorage.getItem('mdeck-test-ask') ? 'prompt' : 'granted'
  FileSystemHandle.prototype.requestPermission = async () => { localStorage.removeItem('mdeck-test-ask'); return 'granted' }
})()`
const files = serveDirectory(dist)
const server = createServer((request, response) => { request.url = request.url.replace(/^\/(?=\?|$)/, '/index.html'); files.emit('request', request, response) })
await new Promise(done => server.listen(0, '127.0.0.1', done))
const address = `http://127.0.0.1:${server.address().port}/`
const browser = await launchChrome({ dir: dist, timeout: 45000 })
try {
  const page = await browser.open('about:blank')
  await page.send('Page.enable')
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: helpers })
  await page.send('Page.navigate', { url: `${address}editor.html` })
  const until = async (expression, seconds = 20) => {
    let last
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await delay(50)) {
      try { last = await page.evaluate(expression); if (last) return last } catch (error) { last = error.message; if (!NAVIGATED.test(last) && !/not defined|null|undefined/.test(last)) throw error }
    }
    if (pictures) await picture('failed.png')
    throw new Error(`Condition did not become true: ${expression}\nLast answer: ${last}\nThe page: ${await page.evaluate('document.body.innerText.slice(0, 600)')}`)
  }
  const picture = async name => { if (pictures) writeFileSync(resolve(pictures, name), await page.screenshot({ width: 1280, height: 800, scale: 2 })) }
  const button = text => `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)})`
  const press = async text => { await until(`!!${button(text)} && !${button(text)}.disabled`); await page.evaluate(`${button(text)}.click()`) }
  const card = title => `[...document.querySelectorAll('.start-card')].find(b => b.querySelector('.start-title').textContent === ${JSON.stringify(title)})`
  const menu = async label => {
    await until("!!document.querySelector('.talk-menu')")
    await page.evaluate("document.querySelector('.talk-menu').click()")
    const item = `[...document.querySelectorAll('[role=menuitem]')].find(item => item.querySelector('.menu-label').textContent.startsWith(${JSON.stringify(label)}))`
    await until(`!!${item}`)
    await page.evaluate(`${item}.click()`)
  }
  const deck = "JSON.parse(localStorage.getItem('mdeck-browser-deck'))"
  const slide = "document.querySelector('.preview iframe')?.contentDocument?.querySelector('[data-deck-active]')"
  const notice = "(document.querySelector('.folder-notice')?.textContent ?? '')"
  const area = "document.querySelector('.panel-scroll textarea')"
  const choose = path => page.evaluate(`localStorage.setItem('mdeck-test-choose', ${JSON.stringify(path)})`)
  const read = path => page.evaluate(`disk.read(${JSON.stringify(path)})`)
  const write = (path, text) => page.evaluate(`disk.write(${JSON.stringify(path)}, ${JSON.stringify(text)})`)
  const type = text => page.evaluate(`(() => { const area = ${area}; area.value = ${JSON.stringify(text)}; area.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  const asMarkdown = async () => { await until(`!!${slide}`); if (!await page.evaluate(`!!${area}`)) await menu('Show the slide as Markdown'); await until(`!!${area}`) }
  const reload = async () => { await page.evaluate('window.__before = true'); await page.send('Page.reload'); await until(`!window.__before && !!${slide}`) }

  // An empty folder: a talk is begun in it.
  await until(`!!${card('Work in a folder')}`)
  await page.evaluate(`${card('Work in a folder')}.click()`)
  await delay(200)
  assert.equal(await page.evaluate(`!!${card('Work in a folder')}`), true, 'choosing no folder changes nothing')
  await picture('start.png')
  await choose('bees')
  await page.evaluate(`${card('Work in a folder')}.click()`)
  await until("!!document.querySelector('.new-deck [name=title]')")
  await page.evaluate("document.querySelector('.new-deck [name=title]').value = 'Bees'")
  await press('Create')
  await until(`${deck}?.disk === 'bees' && !!${slide}?.textContent.includes('Bees')`)
  await until("disk.read('bees/bees.md').then(text => text?.includes('Bees'))")

  // Edits are saved there, also after the page was loaded again.
  await asMarkdown()
  await type('# Bees in town\n')
  await until("disk.read('bees/bees.md').then(text => text.includes('# Bees in town'))")
  await reload()
  await asMarkdown()
  await type('# Bees on the roof\n')
  await until("disk.read('bees/bees.md').then(text => text.includes('# Bees on the roof'))")

  // What another program changes there shows, and can be undone.
  await write('bees/bees.md', (await read('bees/bees.md')).replace('on the roof', 'from Git'))
  await until(`${slide}?.textContent.includes('Bees from Git')`)
  await write('bees/data/hives.csv', 'Year,Hives\n2025,3\n')
  await write('bees/.git/config', 'secret')
  await until("caches.keys().then(async names => { for (const name of names) if (name.startsWith('mdeck-browser-files:')) for (const { url } of await (await caches.open(name)).keys()) if (url.endsWith('data/hives.csv')) return true })")
  assert.equal(await page.evaluate("caches.match(new URL('.git/config', location.href)).then(found => !!found)"), false)
  assert.equal(await page.evaluate("document.querySelector('.folder-notice') === null"), true)

  // Changed on both sides while the folder was not allowed: nothing is lost, and it asks.
  await page.evaluate("localStorage.setItem('mdeck-test-ask', '1')")
  await reload()
  await until(`${notice}.includes('asks again')`)
  await picture('ask.png')
  await asMarkdown()
  await type('# Mine\n')
  await until(`${deck}.source.includes('# Mine')`)
  const theirs = (await read('bees/bees.md')).replace('from Git', 'by a friend')
  await write('bees/bees.md', theirs)
  await press('Allow saving')
  await until(`${notice}.includes('changed in the folder')`)
  await picture('conflict.png')
  assert.equal(await read('bees/bees.md'), theirs)
  await press('Use the one in the folder')
  await until(`${slide}?.textContent.includes('Bees by a friend') && !${notice}`)
  await page.evaluate("document.querySelector('[aria-label=Undo]').click()")
  await until("disk.read('bees/bees.md').then(text => text.includes('# Mine'))")

  // The slides vanish and are put back.
  await page.evaluate("disk.remove('bees/bees.md')")
  await until(`${notice}.includes('no longer in')`)
  assert.ok((await page.evaluate(`${deck}.source`)).includes('# Mine'))
  await press('Save it there again')
  await until(`disk.read('bees/bees.md').then(text => text?.includes('# Mine') && !${notice})`)

  // Files deleted here, and drawings made here.
  await menu('Files')
  await until("!!document.querySelector('[aria-label=\"Delete data/hives.csv\"]')")
  await page.evaluate("document.querySelector('[aria-label=\"Delete data/hives.csv\"]').click()")
  await press('Delete data/hives.csv')
  await until("disk.read('bees/data/hives.csv').then(text => text === null)")
  await press('Close')
  await page.evaluate(`(() => { const frame = document.createElement('iframe'); document.body.append(frame); const id = ${slide}.dataset.slideId; frame.contentWindow.localStorage.setItem('mdeck-ink:bees.drawings.json:' + new URL('./', location.href).pathname, JSON.stringify([{ type: 'add', slideId: id, stroke: { id: 'a1', tool: 'pen', color: '#ff0000', size: 6, points: [[10, 10, 0.5], [60, 60, 0.5]] } }])); frame.remove() })()`)
  await until("disk.list('bees').then(names => names.some(name => name === 'bees.drawings.json'))")

  // Another talk, kept in a folder that has files: it gets one of its own inside.
  await menu('New, open')
  await until(`!!${card('Start a new talk')}`)
  await page.evaluate(`${card('Why is the sky blue?')}.click()`)
  await until(`!${deck}.disk && !!${slide}?.textContent.includes('Why is the sky blue?')`)
  await write('talks/README.md', 'My talks')
  await choose('talks')
  await menu('Keep in a folder')
  await until(`!!${button('Choose a folder…')}`)
  await picture('keep.png')
  await press('Choose a folder…')
  await until("document.querySelector('.folder-form')?.textContent.includes('Every change is saved in')")
  await picture('kept.png')
  const name = await page.evaluate(`${deck}.disk`)
  const names = await page.evaluate(`disk.list(${JSON.stringify(`talks/${name}`)})`)
  assert.ok(names.includes('slides.md') && names.some(file => file.endsWith('day.jpg')), names.join())
  assert.equal(await page.evaluate(`disk.read(${JSON.stringify(`talks/${name}/slides.md`)}).then(text => text === ${deck}.source)`), true)
  await press('Close')

  // The first folder again: the kept talk goes on, there is no second one.
  await choose('bees')
  const before = await page.evaluate("Object.keys(localStorage).filter(key => key.startsWith('mdeck-browser-deck:')).length")
  await menu('New, open')
  await until(`!!${card('Work in a folder')}`)
  await page.evaluate(`${card('Work in a folder')}.click()`)
  await until(`${deck}.disk === 'bees' && !!${slide}?.textContent.includes('Mine')`)
  assert.equal(await page.evaluate("Object.keys(localStorage).filter(key => key.startsWith('mdeck-browser-deck:')).length"), before)

  // Part from it: the files stay, later changes do not reach them.
  await menu('Folder “bees”')
  await press('Stop saving there')
  await until(`!${deck}.disk`)
  await asMarkdown()
  await type('# Alone\n')
  await until(`${deck}.source.includes('# Alone')`)
  await delay(1000)
  assert.ok((await read('bees/bees.md')).includes('# Mine'))
  assert.deepEqual(await page.evaluate("Object.keys(localStorage).filter(key => key.startsWith('mdeck-browser-touched:'))"), [])
  console.log('The browser-only editor works in a folder.')
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
  rmSync(dist, { recursive: true, force: true })
}
