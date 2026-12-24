// A theme's web fonts, embedded in a single-file build (mdeck send, --single-file,
// and the page mdeck pdf prints), so a file opened offline and its PDF look
// like the slides on the presenter's screen instead of falling back to system
// fonts.
//
// The theme's font stylesheets (Google Fonts and the like) are fetched once,
// limited to the Latin character sets, and every font file becomes a data URI.
// Fetched files are kept in a cache, so later builds need no network. Without
// network and cache the build goes on with the fallback fonts and says so.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { inlineFonts } from './fontFaces.js'

export { latinFaces } from './fontFaces.js'

// A current browser gets WOFF2, the smallest format.
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

export const fontCacheDir = () => process.env.MDECK_CACHE_DIR
  ? join(process.env.MDECK_CACHE_DIR, 'fonts')
  : join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'mdeck', 'fonts')

const key = text => createHash('sha256').update(text).digest('hex').slice(0, 32)

async function cached(url, { fetch: get, cacheDir, binary, timeoutMs }) {
  const file = join(cacheDir, key(url) + (binary ? '.bin' : '.css'))
  if (existsSync(file)) return binary ? readFileSync(file) : readFileSync(file, 'utf8')
  const response = await get(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(timeoutMs) })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  const body = binary ? Buffer.from(await response.arrayBuffer()) : await response.text()
  mkdirSync(cacheDir, { recursive: true })
  writeFileSync(file, body)
  return body
}

/**
 * CSS with the fonts of these stylesheet URLs embedded, and warnings for
 * whatever could not be fetched.
 */
export function embedFonts(urls = [], { fetch: get = fetch, cacheDir = fontCacheDir(), timeoutMs = 15000 } = {}) {
  const options = { fetch: get, cacheDir, timeoutMs }
  return inlineFonts(urls, {
    textOf: url => cached(url, { ...options, binary: false }),
    base64Of: async url => (await cached(url, { ...options, binary: true })).toString('base64'),
  })
}
