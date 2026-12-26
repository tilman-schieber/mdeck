// Keys as they are written on this computer: signs on a Mac, words elsewhere.
const isMac = /Mac|iP(?:hone|ad)/.test(globalThis.navigator?.platform ?? '')

/** `keys` in the signs of a Mac, as `⇧⌘Z`, for this computer or for `mac`. */
export function shownKeys(keys, mac = isMac) {
  if (mac) return keys
  return keys.replace(/⇧⌘/g, 'Ctrl+Shift+').replace(/⌘/g, 'Ctrl+').replace(/⇧/g, 'Shift+').replace(/⌥/g, 'Alt+').replace(/↩/g, 'Enter').replace(/⌫/g, 'Delete')
}
