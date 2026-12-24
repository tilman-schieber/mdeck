import { h } from 'preact'
import { extractContent, HtmlContent, Picture, t } from 'mdeck/layout'

export default function ImageTextLayout({ meta, content, props }) {
  const { headings, bodyHtml } = extractContent(content, { headingLevels: [1, 2] })
  const [picture, text] = props.ratio ?? []
  return <div class="slide-body" data-ratio="ratio">
    <div class="image-pane" style={picture && { flex: picture }}>
      {props.image ? <Picture src={props.image} alt={props.alt} fit={props.fit} position={props.position} />
        : <div class="image-placeholder" data-layout-picture><span>{t('layout.imagePlaceholder')}</span></div>}
    </div>
    <div class="text-pane" style={text && { flex: text }}>
      {(headings[2] ?? meta.eyebrow) && <div class="eyebrow" data-meta={headings[2] ? undefined : 'eyebrow'} dangerouslySetInnerHTML={{ __html: headings[2] ?? meta.eyebrow }} />}
      {headings[1] && <h2 class="title" dangerouslySetInnerHTML={{ __html: headings[1] }} />}
      <HtmlContent class="text-content" html={bodyHtml.replace(/<p>/g, '<p class="body-text">')} />
    </div>
  </div>
}
