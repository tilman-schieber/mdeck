// Which packages a deck's code imports: what neither the deck nor mdeck has.
// host.js gives Preact (also under React's names) and mdeck's modules.
export const GIVEN = /^(preact|react|react-dom|mdeck)(\/|$)/
export const isBare = ref => !/^(\.{0,2}\/|[a-z]+:|\.{1,2}$)/i.test(ref)

/** The packages `texts` (the deck's own code, { path: text }) import. */
export function importedPackages(texts) {
  const found = new Set()
  for (const text of Object.values(texts)) {
    for (const [, , ref] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(["'])([^"'\n]+)\1/g)) if (isBare(ref) && !GIVEN.test(ref)) found.add(ref.split('?')[0])
  }
  return [...found].sort()
}
