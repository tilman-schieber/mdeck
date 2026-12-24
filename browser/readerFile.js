// Where the reader page (`_mdeck/reader.html`) takes its deck, and how it is
// put there: as JSON that no script tag inside it can end.
export const DECK_HERE = '<!-- mdeck-deck -->'
const escaped = text => String(text).replace(/[&<>"]/g, letter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[letter])

export function readerHtml(template, { deck, lang, title, fontCss = '' }) {
  if (!template.includes(DECK_HERE)) throw new Error('The page for readers is missing on this site')
  const head = `<script type="application/json" id="mdeck-deck">${JSON.stringify(deck).replaceAll('<', '\\u003c')}</script>${fontCss ? `\n<style data-mdeck-fonts>\n${fontCss}\n</style>` : ''}`
  let html = template.replace(DECK_HERE, () => head)
  if (lang && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang)) html = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
  return title ? html.replace(/<title>[^<]*<\/title>/, () => `<title>${escaped(title)}</title>`) : html
}
