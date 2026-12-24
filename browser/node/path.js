// node:path for the deck opened in this browser: POSIX paths from the root /.
export const sep = '/'
export const isAbsolute = path => path.startsWith('/')

export function resolve(...parts) {
  let path = ''
  for (const part of parts) path = String(part).startsWith('/') ? String(part) : `${path}/${part}`
  const out = []
  for (const name of path.split('/')) {
    if (name === '..') out.pop()
    else if (name && name !== '.') out.push(name)
  }
  return `/${out.join('/')}`
}

export function relative(from, to) {
  const a = resolve(from).split('/').filter(Boolean), b = resolve(to).split('/').filter(Boolean)
  let same = 0
  while (same < a.length && same < b.length && a[same] === b[same]) same++
  return [...a.slice(same).map(() => '..'), ...b.slice(same)].join('/')
}

export function basename(path, suffix = '') {
  const name = String(path).replace(/\/+$/, '').split('/').pop()
  return suffix && name !== suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name
}
export const dirname = path => { const at = String(path).lastIndexOf('/'); return at > 0 ? path.slice(0, at) : at === 0 ? '/' : '.' }
export const extname = path => /[^/](\.[^./]*)$/.exec(String(path))?.[1] ?? ''
