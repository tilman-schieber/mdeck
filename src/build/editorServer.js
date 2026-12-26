// The `mdeck edit` server, also started on demand from the launch page. It
// listens on loopback only and never reloads pages when the deck changes.
// `open` is true for the editor, or the path of another page to open.
import { createServer } from 'vite'
import preact from './preact.js'
import { dirname, resolve } from 'node:path'
import { baseConfig } from './config.js'
import { slidesPlugin } from './slidesPlugin.js'
import { editorPlugin, BACKUP_DIR } from './editorPlugin.js'
import { inkPlugin } from './inkPlugin.js'
import { resultsPlugin } from './resultsPlugin.js'
import { packedDeck } from './packedDeck.js'
import { sampleDeck, sampleDataUrl } from '../editor/sampleDeck.js'

//
// A server edits one file. The deck's other languages get servers of their
// own when someone turns to them; `group` holds them all, by file, and they
// end with the first one.
export async function createEditorServer(slidesPath, { port = 5173, strictPort = false, open = false, group = new Map() } = {}) {
  const abs = resolve(slidesPath)
  const base = baseConfig(abs)
  // Drawing on the slides from the editor, and what was answered in the talk.
  const ink = inkPlugin(abs), results = resultsPlugin(abs)
  const first = !group.size
  const openOther = async file => {
    if (!group.has(file)) {
      packedDeck(abs)?.alsoAt(file)
      const started = createEditorServer(file, { port: port + 1, group }).then(other => other.listen())
      group.set(file, started)
      started.catch(() => group.delete(file))
    }
    return new URL('editor.html', (await group.get(file)).resolvedUrls.local[0]).href
  }
  const server = await createServer({
    ...base,
    plugins: [preact(), slidesPlugin(abs, { editor: true }), ink, results, editorPlugin(abs, { openOther, resultsFile: results.api.file, inkFile: ink.api.file })],
    publicDir: dirname(abs),
    server: { ...base.server, host: '127.0.0.1', cors: false, port, strictPort, open: open === true ? '/editor.html' : open || false, watch: { ignored: [`**/${BACKUP_DIR}/**`, '**/*.tmp'] } },
  })
  if (first) {
    group.set(abs, server)
    const close = server.close.bind(server)
    server.close = async () => {
      const others = [...group.values()].filter(other => other !== server)
      group.clear()
      await Promise.all([close(), ...others.map(other => Promise.resolve(other).then(started => started.close(), () => {}))])
    }
  }
  return server
}

// `mdeck design` without a deck: the design page on the sample deck, making
// and changing the extensions in `folder`/extensions, where a deck in that
// folder finds them. No deck file is read or written.
export function createDesignServer(folder, { port = 5173, strictPort = false, open = false } = {}) {
  const abs = resolve(folder, 'design.md')
  const source = sampleDeck(sampleDataUrl())
  const base = baseConfig(abs, { source })
  return createServer({
    ...base,
    plugins: [preact(), slidesPlugin(abs, { editor: true, source, ink: false }), editorPlugin(abs, { source })],
    publicDir: false,
    server: { ...base.server, host: '127.0.0.1', cors: false, port, strictPort, open: open === true ? '/design.html' : open || false },
  })
}
