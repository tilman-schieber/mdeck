// Saving a rehearsal's times while `mdeck run` runs: the presenter view
// sends each slide's new time, and it goes into the slide's settings as
// `time: 1m30s` (core/timing.js). null takes a slide's time out.
//
//   GET  /__mdeck/timing   → { ids }
//   POST /__mdeck/timing   { ids, times: { [slideId]: '1m30s' | null } } → { ok, changed }
//
// Slides without an `id:` are named by position (slide-3), so the times are
// only written when the deck still has the slides the page saw (`ids`);
// otherwise the answer is 409. The deck is copied to .mdeck-backups/ before
// the first write, and the write does not reload the open windows
// (ownWrites.js). A slide from another file the deck includes (include.js)
// gets its time in that file, as that file's own slide.
import { writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { isAllowedRequest, send, readJson, backupDeck } from './editorPlugin.js'
import { markOwnWrite } from './ownWrites.js'
import { shownIds, timesInto } from './times.js'

export function createTimingFile(deckPath) {
  const abs = resolve(deckPath)
  const backedUp = new Set()
  return {
    path: abs,
    ids: () => shownIds(abs),
    save(ids, times) {
      const { status, writes, ...result } = timesInto(abs, ids, times)
      for (const { file, before, source } of writes ?? []) {
        if (!backedUp.has(file)) { backupDeck(file, before); backedUp.add(file) }
        markOwnWrite(file, source)
        const temp = `${file}.${process.pid}.tmp`
        writeFileSync(temp, source, 'utf8')
        renameSync(temp, file)
      }
      return { status, ...result }
    },
  }
}

export function timingMiddleware(file, { authorize = isAllowedRequest } = {}) {
  return async (request, response, next) => {
    const { pathname } = new URL(request.url, 'http://localhost')
    if (pathname !== '/') return next()
    if (!authorize(request)) return send(response, 403, { error: 'Only the presenter can save times' })
    try {
      if (request.method === 'GET') return send(response, 200, { ids: file.ids() })
      if (request.method !== 'POST') { response.setHeader('Allow', 'GET, POST'); return send(response, 405, { error: 'Method not allowed' }) }
      const { ids, times } = await readJson(request)
      const { status, ...result } = file.save(ids, times)
      return send(response, status, result)
    } catch (error) {
      return send(response, error.status ?? 500, { error: error.message })
    }
  }
}

export function timingPlugin(slidesPath, { authorize } = {}) {
  return {
    name: 'vite-plugin-mdeck-timing',
    configureServer(server) {
      server.middlewares.use('/__mdeck/timing', timingMiddleware(createTimingFile(slidesPath), { authorize }))
    },
  }
}
