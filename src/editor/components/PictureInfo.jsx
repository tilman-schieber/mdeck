import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { svgTheme } from '../../core/svgCheck.js'

const KINDS = { svg: 'SVG drawing', 'svg+xml': 'SVG drawing', jpg: 'JPEG', jpeg: 'JPEG', png: 'PNG', gif: 'GIF', webp: 'WebP', avif: 'AVIF' }
const sizeOf = bytes => bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`
const nameIn = src => { const name = src.split(/[?#]/)[0].split('/').at(-1); try { return decodeURIComponent(name) } catch { return name } }

/**
 * What a picture's file is, once it is read: { name, kind, bytes, width,
 * height, online, missing, svg }. `svg` is null for a photo, else whether the
 * drawing takes the theme's colors and how many of its own it keeps:
 * { themed, fixed }. null while it loads.
 */
export function usePictureFile(src) {
  const [found, setFound] = useState(null)
  useEffect(() => {
    let gone = false
    setFound(null)
    if (!src) return
    const online = /^(?:https?:)?\/\//i.test(src), name = src.startsWith('data:') ? '' : nameIn(src)
    const image = new Image()
    const measured = new Promise(done => { image.onload = () => done(true); image.onerror = () => done(false) })
    image.src = src
    // A picture from another site may be looked at, but not read.
    const read = online ? Promise.resolve(null) : fetch(src).then(response => response.ok ? response.blob() : null).catch(() => null)
    Promise.all([measured, read]).then(async ([shown, blob]) => {
      const type = blob?.type.startsWith('image/') ? blob.type.slice(6).split(';')[0] : /\.([^.]+)$/.exec(name)?.[1].toLowerCase()
      const svg = blob && shown && KINDS[type] === KINDS.svg ? svgTheme(await blob.text()) : null
      if (!gone) setFound({ name, kind: KINDS[type] ?? 'Picture', bytes: shown ? blob?.size ?? null : null, width: image.naturalWidth, height: image.naturalHeight, online, missing: !shown, svg })
    })
    return () => { gone = true }
  }, [src])
  return found
}

function noteOf({ online, missing, svg, kind, bytes, width }) {
  if (missing) return online ? 'It cannot be loaded. Is there a connection, and is the address right?' : 'The file is not there. Choose the picture again.'
  if (svg?.themed) return svg.fixed ? `Its colors follow the theme, except for ${svg.fixed === 1 ? 'one' : svg.fixed} that ${svg.fixed === 1 ? 'stays' : 'stay'} the same.` : 'Its colors follow the theme.'
  if (svg) return 'Its colors stay the same in every theme.'
  if (online) return 'It is on another website, so the talk needs a connection to show it.'
  if (bytes > 5_000_000) return 'This is a large file. A smaller one makes the talk load and send faster.'
  if (kind !== KINDS.svg && width && width < 800) return 'It has few pixels and may look blurred when it is large.'
  return null
}

/** The file of a picture in a line or two: its name, kind and size, and what is worth knowing. */
export function PictureInfo({ src }) {
  const file = usePictureFile(src)
  if (!file) return <div class="picture-info" />
  const note = noteOf(file)
  // The size of a drawing says nothing: it is sharp at any.
  const facts = [file.kind, !file.missing && !file.svg && file.width > 0 && `${file.width} × ${file.height}`, file.bytes && sizeOf(file.bytes)].filter(Boolean)
  return <div class="picture-info">
    {file.name && <span class="picture-name" title={file.name}>{file.name}</span>}
    <span class="muted">{facts.join(' · ')}</span>
    {note && <span class={file.missing ? 'error' : 'hint-text'}>{note}</span>}
  </div>
}
