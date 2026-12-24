import { spawn } from 'node:child_process'

// Opens `url` in the default browser; says the address when that fails.
export function openBrowser(url) {
  const [command, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : ['xdg-open', [url]]
  const opener = spawn(command, args, { stdio: 'ignore' })
  opener.on('error', () => console.log(`Open ${url} in your browser.`))
  opener.unref()
}
