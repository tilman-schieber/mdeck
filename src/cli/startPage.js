// Opens the start page in place of a command that has no slides file to work on.
import { openBrowser } from '../build/openBrowser.js'
import { startPage } from '../start/server.js'
import { c, ok, tip } from './ui.js'

// Someone at a terminal; a script or an assistant gets the error message instead.
export const atTerminal = () => Boolean(process.stdin.isTTY && process.stdout.isTTY)

// `run(file)` starts mdeck run on the slides file and returns the address of
// its launch page. A new talk opens in the editor, as does any with `editor`.
export async function openStartPage({ run, editor = false, open = true, folder = process.cwd() }) {
  const page = await startPage(folder, async (file, { isNew }) => {
    const home = await run(file)
    setTimeout(() => page.close(), 1000).unref()
    return isNew || editor ? editorUrl(home) : home
  })
  console.log()
  ok(`Start page: ${c.cyan}${page.url}${c.reset}`)
  tip('Make a talk, open one or start from an example. Ctrl+C stops mdeck; mdeck --help lists the commands.\n')
  if (open) openBrowser(page.url)
}

// The editor of the running launch page, started as its Visual editor tile does.
async function editorUrl(home) {
  const response = await fetch(new URL('__mdeck/home/action', home), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'editor' }) })
  const { url, error } = await response.json()
  if (!url) throw new Error(error ?? 'The editor did not start')
  const target = new URL(url)
  target.searchParams.set('home', home)
  return target.href
}
