// What leaves this computer when a deck is handed out: its text, drawings
// and kept answers without what stays here (hidden slides, notes, polls,
// slides not chosen). Used by builds (slidesPlugin.js) and in the browser
// (browser/share.js).
import { stripNotes, shareSlides, emptyHiddenSlides } from '../core/editDeck.js'
import { activitiesIn } from '../core/resultsReport.js'
import { parseSlides, shownSlides } from '../core/parseSlides.js'
import { pickInk } from '../core/ink.js'
import { replaceTagsIn } from '../core/tags.js'
import { REF_ATTRS, withMappedRefs, outsideCodeFences } from './assetRefs.js'

/** `source` is the deck as shown, with its included files in place. */
export function sharedSource(source, { notes = true, activities = true, hidden = false, slides = null } = {}) {
  const shown = hidden ? source : emptyHiddenSlides(source).source
  const kept = notes ? shown : stripNotes(shown)
  return !activities || slides ? shareSlides(kept, { activities: !activities, slides }).source : kept
}

export function sharedInk(ink, source, { activities = true, hidden = false, slides = null } = {}) {
  let data = ink, shown = source
  // Drawings on hidden slides stay on this computer, as the slides do.
  if (!hidden) {
    const emptied = emptyHiddenSlides(source)
    const gone = new Set(emptied.ids)
    shown = emptied.source
    if (gone.size) data = pickInk(data, id => !gone.has(id))
  }
  // Without the activity slides or those not chosen, drawings follow their slides to their new ids.
  if (!activities || slides) {
    const { ids, removed } = shareSlides(shown, { activities: !activities, slides })
    const gone = new Set(removed)
    data = pickInk(data, id => !gone.has(id), id => ids[id] ?? id)
  }
  return data
}

// The answers to what only hidden slides ask stay here too.
export function sharedResults(results, source) {
  const deck = parseSlides(source)
  const shown = new Set(activitiesIn(shownSlides(deck)).map(activity => activity.room))
  const gone = new Set(activitiesIn({ slides: deck.slides.filter(slide => slide.meta.hidden === true) }).map(activity => activity.room).filter(room => !shown.has(room)))
  return gone.size ? { ...results, rooms: Object.fromEntries(Object.entries(results.rooms).filter(([room]) => !gone.has(room))) } : results
}

function inlineMarkdownImages(markdown, toDataUrl) {
  const refImages = new Set()
  for (const match of markdown.matchAll(/!\[([^\]]*)\](?:\[([^\]]*)\])?(?!\()/g)) {
    const label = (match[2] || match[1]).trim().toLowerCase()
    if (label) refImages.add(label)
  }
  let out = markdown.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (m, alt, src, title) => {
    const dataUrl = toDataUrl(src)
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return m
    return `![${alt}](${dataUrl}${title ? ` "${title}"` : ''})`
  })
  if (!refImages.size) return out
  return out.replace(/^([ \t]{0,3}\[([^\]^][^\]]*)\]:[ \t]*)(<?)([^>\s]+)(>?)(.*)$/gm, (m, head, label, open, src, close, tail) => {
    if (!refImages.has(label.trim().toLowerCase())) return m
    const dataUrl = toDataUrl(src)
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return m
    return `${head}${open}${dataUrl}${close}${tail}`
  })
}

// The local files tags name (`src`, `poster`, `srcset`, url(…) in `style`),
// as data: URLs; `media` says whether video and audio are embedded too.
// Links to files stay links: a file cannot be sent inside a link.
function inlineTagSources(markdown, toDataUrl, { media }) {
  return replaceTagsIn(markdown, tag => {
    if (tag.closing) return
    return withMappedRefs(tag, ref => {
      const dataUrl = toDataUrl(ref)
      if (!dataUrl || (!media && /^data:(video|audio)/.test(dataUrl))) return ref
      return dataUrl
    }, REF_ATTRS.filter(name => name !== 'href'))
  })
}

function inlineYamlImageFields(markdown, toDataUrl) {
  return markdown.replace(/^(\s*)(image|logo|logo-dark):\s*(["']?)([^"'\n]+)\3\s*$/gm, (m, indent, key, quote, value) => {
    const dataUrl = toDataUrl(value.trim())
    if (!dataUrl) return m
    const q = quote || '"'
    return `${indent}${key}: ${q}${dataUrl}${q}`
  })
}

/**
 * The deck's text with its local pictures (and video and audio) set into it.
 * `toDataUrl(ref)` gives a file as a data: URL, or null to leave the ref.
 */
export function inlineAssets(markdown, toDataUrl, { inlineImages = true, inlineMedia = true } = {}) {
  return outsideCodeFences(markdown, text => {
    let out = text
    if (inlineImages) out = inlineMarkdownImages(out, toDataUrl)
    if (inlineImages) out = inlineYamlImageFields(out, toDataUrl)
    out = inlineTagSources(out, toDataUrl, { media: inlineMedia })
    return out
  })
}
