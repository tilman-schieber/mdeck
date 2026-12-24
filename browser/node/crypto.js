// node:crypto's SHA-256 for texts; the browser's own answers only later,
// and mdeck's package reader (src/extensions/packages.js) does not wait.
const primes = Array.from({ length: 312 }, (_, n) => n).filter(n => n > 1 && !Array.from({ length: n }, (_, d) => d).some(d => d > 1 && n % d === 0)).slice(0, 64)
const fraction = value => (value - Math.floor(value)) * 2 ** 32 | 0
const START = primes.slice(0, 8).map(p => fraction(Math.sqrt(p)))
const K = primes.map(p => fraction(Math.cbrt(p)))
const turn = (x, n) => x >>> n | x << 32 - n

function sha256(bytes) {
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Math.floor(bytes.length / 2 ** 29))
  view.setUint32(padded.length - 4, bytes.length << 3)
  const hash = [...START], w = new Int32Array(64)
  for (let at = 0; at < padded.length; at += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) { w[i] = view.getInt32(at + i * 4); continue }
      const x = w[i - 15], y = w[i - 2]
      w[i] = w[i - 16] + w[i - 7] + (turn(x, 7) ^ turn(x, 18) ^ x >>> 3) + (turn(y, 17) ^ turn(y, 19) ^ y >>> 10)
    }
    let [a, b, c, d, e, f, g, h] = hash
    for (let i = 0; i < 64; i++) {
      const one = h + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i] | 0
      const two = (turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + (a & b ^ a & c ^ b & c) | 0
      ;[h, g, f, e, d, c, b, a] = [g, f, e, d + one | 0, c, b, a, one + two | 0]
    }
    ;[a, b, c, d, e, f, g, h].forEach((value, i) => { hash[i] = hash[i] + value | 0 })
  }
  return hash.map(value => (value >>> 0).toString(16).padStart(8, '0')).join('')
}

export function createHash(name) {
  if (name !== 'sha256') throw new Error(`${name} is not available here`)
  let text = ''
  return { update(more) { text += more; return this }, digest: () => sha256(new TextEncoder().encode(text)) }
}
