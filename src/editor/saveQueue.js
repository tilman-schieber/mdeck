// Debounced, serialized autosave. The queue owns the base hash: every
// successful save advances it, a conflict pauses saving until the UI decides.
// A failed save is retried after a growing pause, up to RETRY_MAX.
const RETRY_MAX = 5000

export function createSaveQueue({ save, delay = 400, setTimeout = globalThis.setTimeout.bind(globalThis), clearTimeout = globalThis.clearTimeout.bind(globalThis), onSaving = () => {}, onSaved = () => {}, onConflict = () => {}, onError = () => {} }) {
  let base = null
  let latest = null
  let savingSource = null
  let timer = null
  let inflight = null
  let paused = false
  let retryDelay = delay

  function schedule(ms) {
    clearTimeout(timer)
    timer = setTimeout(flush, ms)
  }

  function push(source) {
    latest = source
    if (paused) return
    schedule(delay)
  }

  // `options` go to `save`: the unload flush passes { keepalive: true } so
  // the request outlives the page. Text pushed while a save is in flight is
  // sent right after it.
  function flush(options) {
    clearTimeout(timer)
    timer = null
    if (inflight) return inflight.then(() => flush(options))
    if (latest == null || paused || base == null) return Promise.resolve()
    const source = latest
    latest = null
    savingSource = source
    onSaving()
    inflight = Promise.resolve()
      .then(() => save(source, base, options))
      .then(result => { base = result.hash; retryDelay = delay; onSaved({ hash: result.hash, source }) })
      .catch(error => {
        latest = latest ?? source
        if (error?.conflict) { paused = true; onConflict(error) }
        else { retryDelay = Math.min(retryDelay * 2, RETRY_MAX); onError(error); schedule(retryDelay) }
      })
      .finally(() => { savingSource = null; inflight = null; if (latest != null && !paused && !timer) push(latest) })
    return inflight
  }

  return {
    push,
    flush,
    setBase(hash) { base = hash },
    base: () => base,
    saving: () => savingSource,
    waitForIdle: () => inflight ?? Promise.resolve(),
    pause() { paused = true; clearTimeout(timer); timer = null },
    // After a conflict: overwrite keeps the local text and saves it over the disk version.
    overwrite(hash) { base = hash; paused = false; return flush() },
    // Reload drops the local text in favour of the disk version.
    reload(hash) { base = hash; paused = false; latest = null },
    // A failed save, tried again now rather than after the pause.
    retry() { retryDelay = delay; return flush() },
    pending: () => Boolean(latest != null || inflight || timer),
  }
}

/**
 * The deck as it is on disk, by `load()`, or null when it is what this page
 * saved. A save that ends while the file is read makes what was read old: that
 * would look like a change by someone else, so it is read again.
 */
export async function changedOnDisk(queue, load) {
  for (;;) {
    await queue.waitForIdle()
    const before = queue.base(), payload = await load()
    if (payload.hash === queue.base() || payload.source === queue.saving()) return null
    if (queue.base() === before && !queue.saving()) return payload
  }
}
