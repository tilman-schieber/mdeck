// Unpacks a ZIP archive, which is what a .pptx file is, in Node or a browser.
// What an archive may unpack to is limited.
const END = 0x06054b50, ENTRY = 0x02014b50, LOCAL = 0x04034b50
const MAX_TOTAL = 1024 * 1024 * 1024

const broken = () => Object.assign(new Error('The file is damaged or incomplete'), { status: 400 })

async function inflate(packed, limit) {
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const chunks = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) { reader.cancel().catch(() => {}); throw broken() }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length }
  return bytes
}

// The files whose name `wanted` accepts, as a Map of lower-case name to
// Uint8Array: Office programs do not tell names apart by case.
export async function unzip(data, wanted = () => true) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength), text = new TextDecoder()
  const files = new Map()
  let left = MAX_TOTAL
  try {
    // The end record is the last thing in the file, before a comment of up to 64 KB.
    let end = data.length - 22
    while (end > 0 && end > data.length - 22 - 65536 && view.getUint32(end, true) !== END) end--
    if (view.getUint32(end, true) !== END) throw broken()
    let at = view.getUint32(end + 16, true)
    for (let n = view.getUint16(end + 10, true); n > 0; n--) {
      if (view.getUint32(at, true) !== ENTRY) throw broken()
      const flags = view.getUint16(at + 8, true), method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), start = view.getUint32(at + 42, true)
      const nameLength = view.getUint16(at + 28, true), name = text.decode(data.subarray(at + 46, at + 46 + nameLength)).replace(/\\/g, '/').toLowerCase()
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
      if (name.endsWith('/') || !wanted(name)) continue
      if (flags & 1 || view.getUint32(start, true) !== LOCAL || ![0, 8].includes(method)) throw broken()
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true)
      if (from + size > data.length) throw broken()
      const packed = data.subarray(from, from + size)
      const bytes = method ? await inflate(packed, left) : packed
      left -= bytes.length
      if (left < 0) throw broken()
      files.set(name, bytes)
    }
  } catch { throw broken() }
  return files
}
