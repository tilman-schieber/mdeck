// Stands in for src/runtime/presenter/computer.js: the presenter view of a
// deck kept in this browser pairs devices through the mdeck server that its
// polls use (relay.js).
import { embedded } from './deck.js'
import { hasKey } from '../src/editor/pollServer.js'
import { liveCode, liveServer } from '../src/live/client.js'
import { relayed } from '../src/core/devPath.js'

export const hasComputer = !embedded
export const mayBePaired = relayed
export const launchPage = async () => null

export async function homeInfo() {
  const server = liveServer()
  if (!server) return { pairing: { hint: 'To present from an iPad or a phone, connect an mdeck server first: Audience, in the editor.' } }
  if (!hasKey(server)) return { pairing: { hint: 'To present from an iPad or a phone, type the server code in the editor, under Audience.' } }
  const info = await fetch(`${server}/info`, { headers: { Authorization: `Bearer ${localStorage.getItem(`mdeck-server-key:${server}`)}` }, cache: 'no-store' }).then(response => response.ok ? response.json() : null, () => null)
  const { devices } = await import('./relay.js')
  return {
    live: { server, reachable: !!info, keyAccepted: info?.canReset ?? null, joinUrl: `${server}/${liveCode()}` },
    pairing: { available: true, devices: devices(), note: 'leave this presenter view open during the talk.' },
  }
}

export async function homeAction({ action, layout }) {
  const { pair, unpair } = await import('./relay.js')
  if (action === 'pair') return { url: await pair(layout) }
  unpair()
  return { ok: true }
}
