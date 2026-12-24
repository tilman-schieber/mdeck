// Where the reader page (`_mdeck/reader.html`) takes its deck, and how it is
// put there: as JSON that no script tag inside it can end.
export const DECK_HERE = '<!-- mdeck-deck -->'
const escaped = text => String(text).replace(/[&<>"]/g, letter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[letter])

export function readerHtml(template, { deck, lang, title, fontCss = '', pdf = null }) {
  if (!template.includes(DECK_HERE)) throw new Error('The page for readers is missing on this site')
  const head = `<script type="application/json" id="mdeck-deck">${JSON.stringify(deck).replaceAll('<', '\\u003c')}</script>${fontCss ? `\n<style data-mdeck-fonts>\n${fontCss}\n</style>` : ''}${pdf ? `\n<link rel="alternate" type="application/pdf" href="${escaped(pdf)}">` : ''}`
  let html = template.replace(DECK_HERE, () => head)
  if (lang && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang)) html = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
  return title ? html.replace(/<title>[^<]*<\/title>/, () => `<title>${escaped(title)}</title>`) : html
}

// What a paired device opens first (relay.js): it fetches the packed deck
// page and becomes it.
export const relayLoader = name => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>mdeck</title></head>
<body style="background:#111;color:#aaa;font:16px system-ui"><p style="text-align:center;margin-top:40vh">Loading the slides…</p>
<script>
fetch(${JSON.stringify(name)}).then(answer => { if (!answer.ok) throw new Error(answer.status); return new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).text() })
  .then(html => { document.open(); document.write(html); document.close() }, () => { document.querySelector('p').textContent = 'The slides did not arrive. Reload this page.' })
</script></body></html>
`
