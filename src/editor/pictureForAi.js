// Reads a picture of the talk so that an AI can redraw it: what kind it is,
// and its pixels, no larger than the services look at.

const LONGEST = 1568
const LARGE = 1_500_000

/**
 * Whether pixels (RGBA) look like a photo: hardly any even areas, and many
 * colours. Drawings, charts and screenshots are mostly even.
 */
export function looksLikePhoto({ data, width, height }) {
  const near = (a, b) => Math.abs(data[a] - data[b]) <= 3 && Math.abs(data[a + 1] - data[b + 1]) <= 3 && Math.abs(data[a + 2] - data[b + 2]) <= 3 && Math.abs(data[a + 3] - data[b + 3]) <= 3
  const colors = new Set()
  let even = 0, all = 0
  for (let y = 0; y < height - 1; y++) for (let x = 0; x < width - 1; x++) {
    const at = (y * width + x) * 4
    all++
    if (near(at, at + 4) && near(at, at + width * 4)) even++
    colors.add((data[at] >> 4) << 8 | (data[at + 1] >> 4) << 4 | data[at + 2] >> 4)
  }
  return all > 0 && even / all < 0.55 && colors.size > 100
}

async function open(src) {
  let blob
  try {
    const response = await fetch(src)
    if (!response.ok) throw new Error(response.statusText)
    blob = await response.blob()
  } catch { throw new Error(/^https?:/i.test(src) ? 'This picture is on another website, which does not let mdeck read it. Save it on your computer and add it as a file.' : 'The picture could not be read.') }
  const svg = blob.type.startsWith('image/svg') || /\.svg([?#]|$)/i.test(src)
  if (svg && /var\(--/.test(await blob.text())) return { themed: true }
  const address = URL.createObjectURL(svg ? new Blob([blob], { type: 'image/svg+xml' }) : blob)
  const image = new Image()
  image.src = address
  try { await image.decode() } catch { URL.revokeObjectURL(address); throw new Error('The picture could not be read.') }
  return { image, svg, close: () => URL.revokeObjectURL(address) }
}
function drawn(image, longest, { grow = false } = {}) {
  // An SVG may have no size of its own.
  const width = image.naturalWidth || 1200, height = image.naturalHeight || 800
  const scale = grow ? longest / Math.max(width, height) : Math.min(1, longest / Math.max(width, height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) })
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return { canvas, context }
}
const pixels = ({ canvas, context }) => context.getImageData(0, 0, canvas.width, canvas.height)

/** What redrawing it would mean: 'themed' (it follows the theme already), 'photo' or 'drawing'. */
export async function kindOfPicture(src) {
  const { themed, svg, image, close } = await open(src)
  if (themed) return 'themed'
  try { return !svg && looksLikePhoto(pixels(drawn(image, 160))) ? 'photo' : 'drawing' } finally { close() }
}

// Lines drawn in white on nothing need something dark behind them.
function isLight({ data }) {
  let light = 0, seen = 0, clear = 0
  for (let at = 0; at < data.length; at += 4) { if (data[at + 3] < 40) clear++; else { seen++; light += (data[at] + data[at + 1] + data[at + 2]) / 765 } }
  return clear > seen && seen > 0 && light / seen > 0.75
}

/** The picture as a request holds it: { type, data }, in base64. */
export async function pictureForAi(src) {
  const { themed, svg, image, close } = await open(src)
  if (themed) throw new Error('This drawing follows the theme already.')
  try {
    const { canvas, context } = drawn(image, LONGEST, { grow: svg })
    context.globalCompositeOperation = 'destination-over'
    context.fillStyle = isLight(pixels(drawn(image, 160))) ? '#222222' : '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    let address = canvas.toDataURL('image/png')
    if (address.length > LARGE) address = canvas.toDataURL('image/jpeg', 0.9)
    const [, type, data] = /^data:([^;]+);base64,(.*)$/.exec(address)
    return { type, data }
  } finally { close() }
}
