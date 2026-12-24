// The dev server's own addresses (/__mdeck/…) for pages it serves. With
// `mdeck run --server` it serves at /t/<id>/ instead of /, so they follow
// Vite's base path; built pages and Node tests have no dev server and use /.
// The browser-only editor hands a built page through such a relay
// (browser/relay.js), which then finds the way back in its own address.
const RELAY = /^\/t\/[A-Za-z0-9_-]{16,64}\//
const relayBase = () => RELAY.exec(globalThis.location?.pathname ?? '')?.[0]
export const devPath = path => `${import.meta.env?.DEV ? (import.meta.env.BASE_URL ?? '/') : relayBase() ?? '/'}${path.replace(/^\//, '')}`

/** Whether a server relays this page from the presenter's computer. */
export const relayed = () => RELAY.test(devPath(''))
