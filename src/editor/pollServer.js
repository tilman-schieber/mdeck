// The MDeck server (`mdeck server`) that phones answer through. Its server
// code, the key its owner set, is typed in once and kept in this browser, where
// the talk's pages look for it (live/client.js).
import { serverKeyName } from '../live/serverKey.js'

export const hasKey = server => { try { return !!localStorage.getItem(serverKeyName(server)) } catch { return false } }
export const forgetKey = server => localStorage.removeItem(serverKeyName(server))

/** Keeps a server and its code once the server has accepted them. */
export async function connect(address, key) {
  const typed = address.trim()
  let server
  try { server = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`).origin } catch { throw new Error('That is not a server address. It looks like https://slides.example.org') }
  let info
  try {
    const response = await fetch(`${server}/info`, { headers: { Authorization: `Bearer ${key.trim()}` }, cache: 'no-store' })
    if (!response.ok) throw new Error()
    info = await response.json()
  } catch { throw new Error(`No MDeck server answers at ${server}`) }
  if (!info.canReset) throw new Error('The server does not accept this code')
  localStorage.setItem(serverKeyName(server), key.trim())
  return server
}
