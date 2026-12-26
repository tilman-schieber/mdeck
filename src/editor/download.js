/** Has the browser save a text as a file. */
export function download(name, text, type) {
  // A byte order mark, so that Excel reads the words of a table as UTF-8.
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([type === 'text/csv' ? `\uFEFF${text}` : text], { type })), download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
