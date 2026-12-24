// What the presenter view asks the computer it runs on: whether devices can
// be paired, the poll server's state, and the launch page. Under `mdeck run`
// that is the launch page's server (src/build/homePlugin.js); the browser-only
// editor answers itself (browser/computer.js).
import { devPath, relayed } from '../../core/devPath.js'

/** Whether there is such a computer behind this page. */
export const hasComputer = !!import.meta.env.DEV

/** Whether this page may be a paired device's, which can lose its pairing. */
export const mayBePaired = () => !!import.meta.env.DEV || relayed()

export const homeInfo = () => fetch(devPath('__mdeck/home/info'), { cache: 'no-store' }).then(response => response.ok ? response.json() : null)

export async function homeAction(body) {
  const response = await fetch(devPath('__mdeck/home/action'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error ?? response.status)
  return result
}

export const launchPage = () => homeInfo().then(info => info ? devPath('home.html') : null)
