// Preact 11 keeps two habits of Preact 10 only in `preact/compat`: a number
// for a length in `style` is pixels (`{ width: 120 }`), and a component may
// have `defaultProps`. Components written for a deck may rely on both, so
// mdeck keeps them for every element. So it does with a drawing's attributes
// written as React has them (`textAnchor`). Import this before anything renders.
import { options } from 'preact'

// Preact 10's own list of the properties whose numbers have no unit.
const UNITLESS = /acit|ex(?:s|g|n|p|$)|rph|grid|ows|mnc|ntw|ine[ch]|zoo|^ord|itera/i

const isLength = (key, value) => typeof value === 'number' && !key.startsWith('-') && !UNITLESS.test(key)

// Attributes of drawings that have a hyphen in SVG.
const HYPHENED = /^(?:alignmentBaseline|baselineShift|clip(?:Path|Rule)|colorInterpolation(?:Filters)?|dominantBaseline|fill(?:Opacity|Rule)|flood(?:Color|Opacity)|font(?:Family|Size|Stretch|Style|Variant|Weight)|letterSpacing|lightingColor|marker(?:Start|Mid|End)|paintOrder|pointerEvents|shapeRendering|stop(?:Color|Opacity)|stroke(?:Dasharray|Dashoffset|Linecap|Linejoin|Miterlimit|Opacity|Width)|text(?:Anchor|Decoration|Rendering)|transformOrigin|vectorEffect|wordSpacing|writingMode)$/

const next = options.vnode
options.vnode = vnode => {
  const { type, props } = vnode
  if (typeof type === 'function') {
    for (const key in type.defaultProps) if (props[key] === undefined) props[key] = type.defaultProps[key]
  } else if (props) {
    for (const key in props) if (HYPHENED.test(key)) { props[key.replace(/[A-Z]/g, '-$&').toLowerCase()] = props[key]; delete props[key] }
    if (props.style && typeof props.style === 'object' && Object.entries(props.style).some(([key, value]) => isLength(key, value))) {
      // A copy: the component may use its style object again.
      props.style = Object.fromEntries(Object.entries(props.style).map(([key, value]) => [key, isLength(key, value) ? `${value}px` : value]))
    }
  }
  next?.(vnode)
}
