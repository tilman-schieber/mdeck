// The order layouts are offered in, the most used first; a deck's own follow.
const ORDER = ['title', 'generic', 'image-text', 'focus', 'split', 'chapter', 'full-bleed-image']
// Those a new deck starts with: the first of them.
export const DEFAULT_LAYOUTS = ORDER.slice(0, 4)

export function orderLayouts(manifests) {
  const rank = manifest => ORDER.includes(manifest.id) ? ORDER.indexOf(manifest.id) : ORDER.length
  return [...manifests].sort((a, b) => rank(a) - rank(b))
}
