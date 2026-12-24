// A package as npm hands it out ({ path: text } as a .tgz), and the list of
// its versions, for tests.
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

export function tarball(files) {
  const blocks = Object.entries(files).flatMap(([path, text]) => {
    const data = Buffer.from(text), head = Buffer.alloc(512)
    head.write(`package/${path}`, 0); head.write('0000644\0', 100); head.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124); head.write('0', 156); head.write('ustar\0', 257)
    return [head, data, Buffer.alloc((512 - data.length % 512) % 512)]
  })
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]))
}

// `versions` are { version: files }, each with its package.json. Returns what
// the registry answers and the files it names.
export function registryEntry(name, versions) {
  const packed = Object.fromEntries(Object.entries(versions).map(([version, files]) => [version, tarball({ 'package.json': JSON.stringify({ name, version }), ...files })]))
  const url = version => `https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`
  return {
    list: { name, 'dist-tags': { latest: Object.keys(versions).at(-1) }, versions: Object.fromEntries(Object.entries(packed).map(([version, data]) => [version, { name, version, dist: { tarball: url(version), integrity: `sha512-${createHash('sha512').update(data).digest('base64')}` } }])) },
    tarballs: Object.fromEntries(Object.entries(packed).map(([version, data]) => [url(version), data])),
  }
}
