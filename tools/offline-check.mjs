// The browser-only editor without a network, in a real Chrome: it starts,
// shows a deck with pictures and code of its own and presents it, after one
// visit; and a new version takes over with a reload when no other window is open.
//   npm run test:offline [-- screenshot-folder]
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { launchChrome, serveDirectory } from '../src/build/chrome.js'
import { deckZip } from './browser-editor-deck.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pictures = process.argv[2] && resolve(process.argv[2])
if (pictures) mkdirSync(pictures, { recursive: true })
const dist = mkdtempSync(resolve(tmpdir(), 'mdeck-offline-'))
for (const mode of ['production', 'reader']) await build({ configFile: resolve(root, 'browser/vite.config.js'), mode, logLevel: 'error', build: { outDir: dist } })

// A site that can go away: then every connection is cut.
let online = true
// One of the files that are only kept for later comes when `release` is called.
let release
const held = new Promise(done => { release = done })
const files = serveDirectory(dist)
// What the slide needs last comes slowly; `asked` has what was asked for until then.
const LAST = /_mdeck\/proposed-.*\.js/
let asked = [], askedBefore
const server = createServer((request, response) => {
  if (!online) return request.socket.destroy()
  response.setHeader('Cache-Control', 'no-store')
  request.url = request.url.replace(/^\/(?=\?|$)/, '/index.html')
  if (!askedBefore) asked.push(request.url)
  if (LAST.test(request.url) && !askedBefore) setTimeout(() => { askedBefore ??= asked; files.emit('request', request, response) }, 800)
  else if (/icon-512/.test(request.url)) held.then(() => files.emit('request', request, response))
  else files.emit('request', request, response)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const address = `http://127.0.0.1:${server.address().port}/`
const browser = await launchChrome({ dir: dist, timeout: 45000 })
// A page that moves on to another address, or to the worker, may take an
// unanswered question with it: ask again after some seconds.
const ask = (page, expression) => Promise.race([page.evaluate(expression), new Promise(done => setTimeout(done, 5000, 'no answer'))])
const until = async (page, expression) => {
  let last
  for (const end = Date.now() + 40000; Date.now() < end;) {
    try { last = await ask(page, expression); if (last && last !== 'no answer') return } catch (error) { last = error.message; if (!/context|navigat/i.test(last)) throw error }
    await new Promise(done => setTimeout(done, 50))
  }
  if (pictures) writeFileSync(resolve(pictures, 'failed.png'), await page.screenshot())
  const state = await ask(page, `Promise.all([${versions}, navigator.serviceWorker.getRegistration()]).then(([kept, worker]) => JSON.stringify({ at: location.href, kept, workers: ['installing', 'waiting', 'active'].map(name => worker?.[name]?.state), controlled: !!navigator.serviceWorker.controller, text: document.body?.innerText.slice(0, 300) }))`).catch(error => error.message)
  throw new Error(`Condition did not become true: ${expression}\nLast answer: ${last}\nThe page: ${state}`)
}
const button = text => `[...document.querySelectorAll('button, [role=menuitem]')].find(b => b.textContent.trim().startsWith(${JSON.stringify(text)}))`
const versions = "caches.keys().then(names => names.filter(name => name.startsWith('mdeck-browser-app:')))"
const isKept = "caches.match('editor.html').then(answer => !!answer)"
const preview = "document.querySelector('.preview iframe')?.contentDocument?.querySelector('[data-deck-active]')"

try {
  // One visit, with a deck that has a picture and a component.
  const first = await browser.open(`${address}editor.html`)
  await until(first, `!!${preview}`)
  assert.ok(!await first.evaluate(isKept), 'the editor opens before all its files are kept')
  assert.ok(askedBefore, 'the slide needs the file that comes slowly')
  assert.ok(!askedBefore.some(url => /icon-512/.test(url)), 'the files for later are asked for only once a slide shows')
  release()
  await until(first, isKept)
  await first.evaluate("document.querySelector('.talk-menu').click()")
  await until(first, `!!${button('New, open')}`)
  await first.evaluate(`${button('New, open')}.click()`)
  await until(first, "!!document.querySelector('input.deck-file')")
  await first.evaluate(`(() => { const files = new DataTransfer(); files.items.add(new File([Uint8Array.from(atob(${JSON.stringify(deckZip().toString('base64'))}), c => c.charCodeAt(0))], 'deck.zip')); const input = document.querySelector('input.deck-file'); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  await until(first, `!!${button('Open and run its code')}`)
  await first.evaluate(`${button('Open and run its code')}.click()`)
  await until(first, `${preview}?.textContent.includes('Opened from a zip')`)
  await first.close()

  // The network is gone. The address by itself opens the editor.
  online = false
  server.closeAllConnections()
  const editor = await browser.open(address)
  await until(editor, `location.pathname === '/editor.html' && ${preview}?.textContent.includes('Opened from a zip')`)
  await until(editor, `${preview}.querySelector('img[src*=bilder]')?.naturalWidth === 1`)
  // The small pictures of the slides have their styles and pictures, too.
  const small = "document.querySelector('iframe.slide-pictures').contentDocument"
  await until(editor, `[...${small}.querySelectorAll('link[rel=stylesheet]')].filter(link => link.href.startsWith(location.origin)).every(link => link.sheet) && ${small}.querySelector('img[src*=bilder]')?.naturalWidth === 1`)
  if (pictures) writeFileSync(resolve(pictures, 'offline-editor.png'), await editor.screenshot({ width: 1440, height: 860 }))

  const deck = await browser.open(`${address}?view=deck`)
  await until(deck, "document.querySelector('deck-stage')?.length > 0")
  await deck.evaluate("(() => { const stage = document.querySelector('deck-stage'); stage.goTo([...document.querySelectorAll('section[data-slide-id]:not([data-room-page])')].findIndex(s => s.dataset.slideId === 'widget')) })()")
  await until(deck, "mdeckParts.pictures(document.querySelector('[data-deck-active]')).then(([part]) => /Clicks: 4 times/.test(part?.html ?? ''))")
  if (pictures) writeFileSync(resolve(pictures, 'offline-component.png'), await deck.screenshot())
  const presenter = await browser.open(`${address}?view=presenter`)
  await until(presenter, "document.body.textContent.includes('Opened from a zip') || [...document.querySelectorAll('iframe')].some(frame => frame.contentDocument?.body?.textContent.includes('Opened from a zip'))")
  await Promise.all([deck.close(), presenter.close()])

  // A new version: it is fetched, and used once no window has the old one open.
  const [before] = await editor.evaluate(versions)
  const change = (name, from, to) => { const file = resolve(dist, name), text = readFileSync(file, 'utf8'); assert.ok(text.includes(from)); writeFileSync(file, text.replace(from, to)) }
  change('editor.html', '<html', '<html data-new-version')
  change('files-worker.js', "VERSION = '", "VERSION = 'next-")
  online = true
  // Not awaited, so that a Chrome that gets stuck here is told by the next
  // line: Debian's Chromium 156 at times never fetches the new version.
  await editor.evaluate('navigator.serviceWorker.getRegistration().then(registration => { registration.update().catch(() => {}); return true })')
  await until(editor, 'navigator.serviceWorker.getRegistration().then(registration => !!registration.waiting)')
  // While another window is open, a reload keeps the version; alone, it takes the new one.
  const other = await browser.open(`${address}?view=deck`)
  await until(other, "document.querySelector('deck-stage')?.length > 0")
  const isNew = "'newVersion' in document.documentElement.dataset"
  await editor.evaluate('window.__before = true')
  await editor.send('Page.reload')
  await until(editor, `!window.__before && ${preview}?.textContent.includes('Opened from a zip')`)
  assert.equal(await editor.evaluate(isNew), false, 'an open window stays at its version')
  await other.close()
  // Chrome lets go of a closed window only some moments later.
  let taken = false
  for (let tries = 0; tries < 10 && !taken; tries++) {
    await new Promise(done => setTimeout(done, 500))
    await editor.evaluate('window.__before = true')
    await editor.send('Page.reload')
    await until(editor, `!window.__before && ${preview}?.textContent.includes('Opened from a zip')`)
    const kept = await editor.evaluate(versions)
    taken = await editor.evaluate(isNew) && kept.length === 1 && kept[0] !== before
  }
  assert.ok(taken, 'a reload takes the new version, and the old one is deleted')
  console.log('Without a network the browser-only editor starts, shows a deck with its code and presents it; a new version takes over with a reload.')
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
  rmSync(dist, { recursive: true, force: true })
}
