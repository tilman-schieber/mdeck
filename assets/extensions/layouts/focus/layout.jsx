import { h } from 'preact'
import { MarkdownRegion } from 'mdeck/layout'

export default function FocusLayout({ meta, regions }) {
  return <div class="slide-body">
    {meta.eyebrow && <div class="focus-eyebrow" data-meta="eyebrow">{meta.eyebrow}</div>}
    <MarkdownRegion class="focus-content" region={regions.body} />
    {meta.attribution && <div class="focus-attribution">— <span data-meta="attribution">{meta.attribution}</span></div>}
  </div>
}
