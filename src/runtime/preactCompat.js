// Preact 11 keeps two habits of Preact 10 only in `preact/compat`: a number
// for a length in `style` is pixels (`{ width: 120 }`), and a component may
// have `defaultProps`. Components written for a deck may rely on both, so
// mdeck keeps them for every element. Import this before anything renders.
import { options } from 'preact'

// Preact 10's own list of the properties whose numbers have no unit.
const UNITLESS = /acit|ex(?:s|g|n|p|$)|rph|grid|ows|mnc|ntw|ine[ch]|zoo|^ord|itera/i

const isLength = (key, value) => typeof value === 'number' && !key.startsWith('-') && !UNITLESS.test(key)

const next = options.vnode
options.vnode = vnode => {
  const { type, props } = vnode
  if (typeof type === 'function') {
    for (const key in type.defaultProps) if (props[key] === undefined) props[key] = type.defaultProps[key]
  } else if (props?.style && typeof props.style === 'object' && Object.entries(props.style).some(([key, value]) => isLength(key, value))) {
    // A copy: the component may use its style object again.
    props.style = Object.fromEntries(Object.entries(props.style).map(([key, value]) => [key, isLength(key, value) ? `${value}px` : value]))
  }
  next?.(vnode)
}
