// Draws a layout made of areas (areas.js): each at its place, in percent of
// the slide, the first at the back.
import { h } from 'preact'
import { marked, Parser } from 'marked'
import { expandPollLists } from '../core/pollList.js'
import { expandDataTags } from '../core/dataTag.js'
import { HtmlContent, MarkdownRegion, Picture } from './layoutApi.jsx'
import { isFixed, isNamed, labelOf } from './areas.js'

// Text on a filled area that names no colour of its own.
const TEXT_ON = { accent: 'on-accent', 'accent-2': 'on-accent', ink: 'bg', 'ink-soft': 'bg', muted: 'bg' }
// Room for text that has no area of its own, so that none is lost.
const SPARE = { kind: 'text', x: 6, y: 8, width: 88, height: 84 }

function styleOf(area) {
  const color = area.color ?? TEXT_ON[area.background]
  const role = `var(--${area.background})`
  return {
    left: `${area.x}%`, top: `${area.y}%`, width: `${area.width}%`, height: `${area.height}%`,
    padding: area.padding ? `${area.padding}px` : undefined,
    borderRadius: area.radius ? `${area.radius}px` : undefined,
    background: !area.background ? undefined : area.opacity == null || area.opacity === 100 ? role : `color-mix(in srgb, ${role} ${area.opacity}%, transparent)`,
    '--area-align': area.align, '--area-fit': area.fit,
    justifyContent: { top: 'flex-start', middle: 'safe center', bottom: 'safe flex-end' }[area.valign],
    // Themes colour text by its role, so every role of text becomes the colour
    // (its own stays: a variable cannot stand for itself).
    ...(color ? { color: `var(--${color})`, ...Object.fromEntries(['ink', 'ink-soft', 'muted'].filter(name => name !== color).map(name => [`--${name}`, `var(--${color})`])) } : {}),
  }
}

// The slide's own text: its first heading, when it starts with one, and the rest.
function splitText(markdown) {
  const tokens = marked.lexer(expandDataTags(expandPollLists(markdown)))
  const first = tokens.findIndex(token => token.type !== 'space')
  const heading = tokens[first]?.type === 'heading' ? tokens[first] : null
  const html = list => Parser.parse(Object.assign(list, { links: tokens.links }))
  return { title: heading ? html([heading]) : '', rest: tokens.some(token => token !== heading && token.type !== 'space') ? html(tokens.filter(token => token !== heading)) : '' }
}

export default function AreaLayout({ content = '', regions, manifest }) {
  const { areas } = manifest
  const has = kind => areas.some(area => area.kind === kind)
  const split = has('title') ? splitText(content) : null
  const home = has('text') ? 'text' : has('title') ? 'title' : null
  // Text of areas this layout does not have follows the slide's own.
  const homeless = Object.values(regions).filter(region => region.name !== 'body' && region.content.trim() && !areas.some(area => isNamed(area) && area.name === region.name))
  const spare = !home && (content.trim() || homeless.length) ? [{ ...SPARE }] : []

  const inside = area => {
    const zoom = area.size && area.size !== 100 ? { zoom: area.size / 100 } : undefined
    if (area.kind === 'box') return null
    if (area.kind === 'image') return area.src && <Picture src={area.src} alt={area.alt ?? ''} fit={area.fit ?? 'contain'} data-layout-picture={undefined} />
    if (area.kind === 'words') return <div class="slide-body" style={zoom}><p class="area-words" style={area.bold ? { fontWeight: 700 } : undefined}>{area.text}</p></div>
    if (isNamed(area)) return regions[area.name]?.content.trim() ? <MarkdownRegion class="slide-body" style={zoom} region={regions[area.name]} /> : null
    const html = !split ? marked.parse(content) : area.kind === 'title' ? split.title + (home === 'title' ? split.rest : '') : split.rest
    const more = area.kind === home || spare.includes(area) ? homeless : []
    return (html.trim() || more.length > 0) && [html.trim() && <HtmlContent key="own" class="slide-body" style={zoom} html={html} />,
      ...more.map(region => <MarkdownRegion key={region.name} class="slide-body" style={zoom} region={region} />)]
  }
  return <div class="slide-areas">
    {[...areas, ...spare].map((area, index) => {
      const filled = inside(area)
      return <div key={index} class={`slide-area slide-area--${area.kind}${!filled && !isFixed(area) ? ' is-empty' : ''}`} style={styleOf(area)}
        data-ink={area.color ?? TEXT_ON[area.background]} data-region={isNamed(area) ? area.name : isFixed(area) ? undefined : 'body'} data-area={area.kind} data-prompt={isFixed(area) ? undefined : labelOf(area)}
        aria-hidden={area.kind === 'box' ? 'true' : undefined}>{filled}</div>
    })}
  </div>
}
