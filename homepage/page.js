// The homepage, https://mdeck.tilmans.ch. Its addresses are relative: the
// guides lie beside it in docs/, the theme gallery in themes/. It uses the
// guides' stylesheet, preview and pictures.
const REPO = 'https://github.com/tilman-schieber/mdeck'

const FEATURES = [
  ['polls', 'Ask the room', 'A poll slide with live bars and a QR code, and a phone with one answer picked', 'People scan a code and answer on their phones. The bars on your slide grow as the votes come in.', 'audience.html'],
  ['drawing', 'Draw from an iPad', 'The presenter view on an iPad with drawings on a chart, and the projector showing the same strokes', 'Circle a number or point with a laser. The big screen shows every stroke as you make it.', 'drawing.html'],
  ['hotspots', 'Zoom in on what matters', 'The projector zoomed in on a table, beside the presenter view of the same slide', 'Fill the projector with one chart, one table or one line of code, then go back to the whole slide.', 'notes-and-presenting.html#zoom-in-on-part-of-a-slide'],
  ['languages', 'Switch languages mid-talk', 'The same slide in English, German, Hindi and Farsi', 'Keep the talk in several languages and change between them with one key, on the same slide.', 'notes-and-presenting.html#one-talk-in-several-languages'],
  ['citations', 'Cite your sources', 'A slide with citations and its references at the foot, next to a slide with all references', 'Cite as in a paper, from the reference file you already have. The list of references writes itself.', 'more-content.html#cite-a-source'],
  ['reader', 'Send one file', 'A talk on a laptop with an outline of its slides, and on a phone in reading mode', 'Your talk becomes a single file that opens in any browser, also offline, with a PDF inside.', 'sharing.html'],
]
const THEMES = [['editorial', 'Editorial'], ['bauhaus', 'Bauhaus'], ['cinema', 'Cinema'], ['terminal', 'Terminal'], ['sketch', 'Sketch'], ['bento', 'Bento'], ['riso', 'Riso'], ['wayfinding', 'Wayfinding']]
const TRY = [['work', 'Work', 'light'], ['neue', 'Neue', 'light'], ['academic', 'Academic', 'light'], ['minimal', 'Minimal', 'light'], ['plain', 'Plain', 'light'], ['glass', 'Glass', 'light']]

// `editor` is the address of the web editor, once it is online. Until then
// the page leads to installing mdeck and claims nothing it cannot do.
export function homepage({ version, editor = null, appearances = {} }) {
  const start = editor ? `<a class="button" href="${editor}">Open the editor</a>` : '<a class="button" href="docs/getting-started.html">Get started</a>'
  const lead = editor
    ? 'MDeck runs in your browser. There is no account and nothing to install, and your talks stay on your computer.'
    : 'MDeck runs on your computer and presents in your browser. There is no account, and your talks are files that belong to you.'
  const features = FEATURES.map(([picture, title, alt, text, href]) => `<li><a href="docs/${href}"><img src="docs/images/features/${picture}.webp" alt="${alt}" width="900" height="500" loading="lazy"><h3>${title}</h3></a><p>${text}</p></li>`).join('\n')
  const themes = THEMES.map(([id, title]) => `<li><a href="themes/?theme=${id}"><img src="themes/previews/themes/${id}.webp" alt="" width="640" height="360" loading="lazy"><span>${title}</span></a></li>`).join('\n')
  const picker = TRY.map(([id, title], i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-theme="${id}" data-appearance="${appearances[id] ?? 'light'}"><img src="docs/images/themes/${id}-thumb.webp" alt="" width="160" height="90"><span>${title}</span></button>`).join('')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>MDeck: make slides, present them, ask the room</title>
<meta name="description" content="Make slides, present them, and let the room take part, with polls, drawings and themes.">
<link rel="canonical" href="https://mdeck.tilmans.ch/">
<link rel="icon" href="docs/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="docs/assets/site.css?v=${version}"><link rel="stylesheet" href="home.css?v=${version}">
<script src="docs/assets/preview.js?v=${version}" defer></script></head>
<body class="home">
<a class="skip-link" href="#main">Skip to the content</a>
<header class="site-header"><a class="brand" href="./" aria-label="MDeck home"><img src="docs/assets/favicon.svg" alt="" width="30" height="30"><span>mdeck</span></a>
<nav aria-label="Site"><a href="docs/">Guides</a><a href="themes/">Themes</a><a href="${REPO}">GitHub</a></nav></header>
<main id="main" tabindex="-1">
<section class="hero"><h1>Make slides, present them, and let the room take part.</h1>
<p>${lead}</p>
<div class="actions">${start}<a class="button quiet" href="example.html">See an example talk</a></div></section>

<section aria-labelledby="try"><h2 id="try">Try a talk here</h2>
<p>Click through the slides, then pick another look. The content stays the same.</p>
<figure class="slide-example" data-preview>
<figcaption><span>The city garden after one season</span><a href="example.html">Open full size</a></figcaption>
<iframe title="An example talk" src="example.html?embedded=1&amp;controls=1&amp;draw=1&amp;palette=&amp;appearance=" loading="lazy"></iframe>
<div class="preview-controls"><span>Use the arrow keys, or move over the slide for its buttons.</span><div class="appearance-switch" role="radiogroup" aria-label="Light or dark"><button type="button" role="radio" data-set-appearance="light">Light</button><button type="button" role="radio" data-set-appearance="dark">Dark</button></div></div>
<div class="theme-picker" role="radiogroup" aria-label="Theme">${picker}</div></figure></section>

<section aria-labelledby="does"><h2 id="does">For the talk itself</h2>
<ul class="feature-list">
${features}
</ul></section>

<section aria-labelledby="themes"><h2 id="themes">Pick a look, change it anytime</h2>
<p>One setting restyles the whole talk. Try every theme on a sample deck in the <a href="themes/">theme gallery</a>.</p>
<ul class="theme-row">
${themes}
</ul></section>

<section aria-labelledby="bring"><h2 id="bring">Bring what you have</h2>
<p>Open a PowerPoint file and carry on with its text, tables, charts, pictures and notes. Or paste an outline, and every line becomes a slide.</p></section>

<section class="files" aria-labelledby="files"><div><h2 id="files">Prefer files and a terminal?</h2>
<p>A talk is a plain text file. Edit it in any editor, keep it in Git, or let an AI assistant such as Claude Code write it with you. The command line does everything and works offline.</p>
<p><a href="docs/install.html">Install MDeck</a> · <a href="docs/commands.html">All commands</a> · <a href="docs/claude-skill.html">Work with an assistant</a></p></div>
<pre><code>npm install -g mdeck
mdeck</code></pre></section>
</main>
<footer class="home-footer"><span>MDeck ${version}, free and open source</span><nav aria-label="More"><a href="docs/">Guides</a><a href="themes/">Themes</a><a href="${REPO}">GitHub</a><a href="${REPO}/releases">Releases</a></nav></footer>
</body></html>
`
}
