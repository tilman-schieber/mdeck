import { zipOf } from '../src/core/deckFiles.js'

export function saveFile(name, blob) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

// One file as it is, several as a zip; returns the name it was saved under.
export function saveFiles(files, name, { zip = false } = {}) {
  const [[first, data], ...more] = Object.entries(files)
  if (!zip && !more.length) { saveFile(first, new Blob([data], { type: 'image/png' })); return first }
  saveFile(`${name}.zip`, new Blob([zipOf(files)], { type: 'application/zip' }))
  return `${name}.zip`
}
