// Puts a deck on an MDeck server (src/live/decks.js), as `mdeck publish` does.
import { languageOfFile } from '../src/core/languages.js'
import { serverKeyName } from '../src/live/client.js'

export const DECK_NAME_RE = /^[a-z0-9][a-z0-9-]{0,62}$/

// "Übung 1.md" becomes ubung-1; slides.md is named after its folder.
export function nameFrom({ file, folder }) {
  const own = languageOfFile(file)?.name ?? file.replace(/\.md$/i, '')
  return (own === 'slides' ? folder : own).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63)
}

export const ago = iso => {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000))
  return minutes < 90 ? `${minutes} min ago` : minutes < 2880 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} days ago`
}

async function call(server, name, init) {
  let response
  try {
    response = await fetch(`${server}/decks/${name}`, { ...init, redirect: 'error', headers: { ...init.headers, Authorization: `Bearer ${localStorage.getItem(serverKeyName(server))}` } })
  } catch { throw new Error(`Could not reach ${server}. An older MDeck server does not take decks from another address: update it.`) }
  const body = await response.json().catch(() => ({}))
  if (response.status === 409) throw Object.assign(new Error(`${name} is already published there.`), { taken: body })
  if (response.status === 404 && init.method === 'PUT') throw new Error('This server takes no decks: start it with  mdeck server --decks <folder>')
  if (!response.ok) throw new Error(body.error ?? `The server answered ${response.status}`)
  return body
}

/** Returns the link readers open. */
export async function publish(server, name, html, { replace = false } = {}) {
  await call(server, name, { method: 'PUT', body: html, headers: { 'Content-Type': 'text/html; charset=utf-8', ...(replace ? { 'X-Mdeck-Replace': '1' } : {}) } })
  return `${server}/d/${name}`
}
export const unpublish = (server, name) => call(server, name, { method: 'DELETE' })
