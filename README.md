<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/logo-dark.svg">
    <img src="assets/logo/logo-light.svg" alt="mdeck" width="280">
  </picture>
</p>

<p align="center"><b>Make slides, present them, and let the room take part. In your browser, or as plain text files with your own tools.</b></p>

<p align="center">
  <a href="https://app.mdeck.tilmans.ch/"><b>Open the editor</b></a> ·
  <a href="https://mdeck.tilmans.ch/">Homepage</a> ·
  <a href="https://mdeck.tilmans.ch/docs/">Docs</a> ·
  <a href="https://mdeck.tilmans.ch/themes/">Themes</a> ·
  <a href="https://www.npmjs.com/package/mdeck">Package</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="LICENSE">MIT license</a>
</p>

## Two ways to use it

**[In your browser](https://app.mdeck.tilmans.ch/).** Nothing to install, no account. Click on a slide and type, bring a PowerPoint file, or ask an AI. Your talks stay in your browser, and one `.mdeck` file takes them anywhere. After the first visit it also starts and presents offline. [How it works](https://mdeck.tilmans.ch/docs/web-editor.html)

**From the command line.** A talk is a Markdown file in a folder, for your text editor, Git, scripts, and AI assistants such as Claude Code. The same visual editor is included.

```sh
npm install -g mdeck
mdeck
```

The slides are the same in both, so you can switch at any time.

## What you can do with it

<table>
<tr>
<td width="50%" valign="top">
<a href="docs/site/images/features/drawing.webp"><img src="docs/site/images/features/drawing.webp" alt="The presenter view on an iPad with circles, an arrow and a highlight drawn on a chart slide, and the projector behind it showing the same strokes"></a>
<p><b><a href="https://mdeck.tilmans.ch/docs/drawing.html">Draw on your slides, from an iPad if you like</a></b><br>
Circle a number, underline a phrase, point with a laser. Pair an iPad by scanning a code, and it becomes your presenter screen and drawing pad while the laptop drives the projector: every stroke shows on the big screen as you draw.</p>
</td>
<td width="50%" valign="top">
<a href="docs/site/images/features/polls.webp"><img src="docs/site/images/features/polls.webp" alt="A poll slide with live bars and a QR code, and a phone showing the same question with one answer picked"></a>
<p><b><a href="https://mdeck.tilmans.ch/docs/audience.html">Ask the room, and show the answers on the slide</a></b><br>
Polls, scales, word clouds, open questions and numbers to guess. People scan the code and answer on their phones, no app needed, and the bars grow as votes come in. Close the vote, discuss, reveal the right answer.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/site/images/features/hotspots.webp"><img src="docs/site/images/features/hotspots.webp" alt="The projector zoomed in on a table, and in front of it the presenter view showing the same slide with numbered keys on its code, table and formula"></a>
<p><b><a href="https://mdeck.tilmans.ch/docs/notes-and-presenting.html#zoom-in-on-part-of-a-slide">Zoom into a chart, a table or a line of code</a></b><br>
Turn on hotspots, and the presenter view puts a number on each picture, table, formula and code block. Press it, and the slide glides in until that part fills the projector; press it again to see the whole slide. The audience never sees the numbers.</p>
</td>
<td width="50%" valign="top">
<a href="docs/site/images/features/languages.webp"><img src="docs/site/images/features/languages.webp" alt="The same slide with a Python example in English, German, Hindi and Farsi, the Farsi one running right to left"></a>
<p><b><a href="https://mdeck.tilmans.ch/docs/notes-and-presenting.html#one-talk-in-several-languages">Give the talk in the room's language</a></b><br>
Keep the talk in several languages, and press <b>L</b> to switch in the middle of it: slides, notes and every screen change at once, and you stay on the same slide. Farsi, Arabic and Hebrew run right to left.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/site/images/features/citations.webp"><img src="docs/site/images/features/citations.webp" alt="A slide with author–year citations and the full references at its foot, over a slide that lists all references"></a>
<p><b><a href="https://mdeck.tilmans.ch/docs/more-content.html#cite-a-source">Cite your sources properly</a></b><br>
Cite as in a paper, <code>[@knuth1984, p. 97]</code>, from the BibTeX, CSL-JSON or Hayagriva file you already keep. Each slide lists what it cites at its foot, in APA, Vancouver, Harvard or any CSL style.</p>
</td>
<td width="50%" valign="top">
<a href="docs/site/images/features/themes.webp"><img src="docs/site/images/features/themes.webp" alt="The same chart slide in six themes: neue, plain, work, academic, minimal and glass"></a>
<p><b><a href="https://mdeck.tilmans.ch/docs/appearance.html">Write the content once, change the look anytime</a></b><br>
Your slides hold what you say; a theme and a palette decide how it looks. One choice changes every slide, light or dark. Six themes come with mdeck, more are in the <a href="https://mdeck.tilmans.ch/themes/">theme gallery</a>.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/site/images/features/code.webp"><img src="docs/site/images/features/code.webp" alt="A slide with a short Python example and its output below it"></a>
<p><b><a href="https://mdeck.tilmans.ch/docs/more-content.html#show-a-code-example">Run code on the slide</a></b><br>
Give a Python or JavaScript example a Run button, change it in front of the audience and run it again. Python runs in the browser, NumPy and pandas included.</p>
</td>
<td width="50%" valign="top">
<a href="docs/site/images/features/reader.webp"><img src="docs/site/images/features/reader.webp" alt="The reader view of a talk on a laptop, with an outline of the slides, and on a phone in reading mode"></a>
<p><b><a href="https://mdeck.tilmans.ch/docs/sharing.html">Send one file that anyone can open</a></b><br>
Make a single HTML file: an outline, a reading mode for phones, light and dark, and the PDF inside. It opens in any browser, offline too, without your speaker notes.</p>
</td>
</tr>
</table>

## Hand your material to an assistant

This works with the command line:

```text
/write-slides Rebuild lecture-03.pptx and my notes in notes.md as a
20-minute talk for second-year students. Keep the figures, split the
crowded slides, and start with a poll.
```

Old PowerPoint decks, PDFs, Word documents, papers and rough notes all work.
mdeck ships a `write-slides` skill for Claude Code, Codex, Cursor, Copilot,
Gemini and any other assistant. It reads your material, keeps your content and
pictures, rebuilds it in the layouts and looks your folder provides, writes
speaker notes from your text, and checks the result with mdeck. Then you keep
asking: “split slide 4”, “use a dark look”, “you left out the table on page 3”.

## A presentation is a text file

mdeck slides are Markdown, which AI assistants write all day, so they write
good slides without operating any slide software. And it stays plain text you can read, review and change
yourself:

```markdown
---
theme: neue
meta:
  title: Enzyme kinetics
  author: Alex Morgan
---

---
:::meta
layout: title
:::
# Enzyme kinetics
## How fast, and why

---
# Rate depends on substrate

- Michaelis–Menten describes saturation
- $K_m$ is the half-saturation point

:::notes
Ask who has seen the curve before.
:::
```

Saved as `talk.md`, `mdeck run talk.md` turns it into a slide deck with a title slide, a content
slide, a theme, and your notes in the presenter view. The preview reloads
whenever you or the assistant change the file.

<p align="center"><img src="docs/images/hero.png" alt="The tour deck's title slide in the Neue theme" width="800"></p>

## One file, any look

The same slide file rendered with built-in themes and themes from the
[theme repository](https://github.com/tilman-schieber/mdeck-themes). Change
one line in the settings, or pick from the presenter view, and the whole deck
repaints.

<p align="center"><img src="docs/images/themes.gif" alt="The same slide cycling through six themes, built in and from the theme repository" width="800"></p>

Try it yourself: the [homepage](https://mdeck.tilmans.ch/) has a talk to click
through with a theme switcher.

## Install

The [editor on the web](https://app.mdeck.tilmans.ch/) needs no installation. For
the command line you need [Node.js](https://nodejs.org) 22 or newer:

```sh
npm install -g mdeck
mdeck --help
```

Installed mdeck from the FHNW GitLab registry before? Switch with
`npm uninstall -g @tilman.schieber/mdeck`, then install as above.

Working from a clone instead? See [CONTRIBUTING.md](CONTRIBUTING.md).

Then teach your assistant about mdeck:

```sh
mdeck skill --install claude   # or codex, cursor, copilot, gemini; --print for anything else
```

See [Work with an AI assistant](docs/reference/claude-skill.md) for briefing
tips, follow-up requests and what to check before presenting.

## First steps

```sh
mdeck                        # no assistant? start page: make a talk (from an outline, too), open one, or copy an example
mdeck import talk.pptx       # make a talk from a PowerPoint file, in one of mdeck's designs
mdeck import talk.mdeck      # the same from a deck someone passed on
mdeck new                    # the same with questions in the terminal
mdeck run talk.md            # launch page: present, edit, send and check; reloads on save
mdeck run talk.md --network  # also reachable from phones, e.g. for a poll
mdeck run talk.md --server   # present from an iPad on any network, through your server
mdeck build talk.md --reader # dist/ reader folder to host, notes removed
mdeck send talk.md           # one file to email, with a PDF inside
mdeck pack talk.md           # one .mdeck file with everything, for someone who edits it
mdeck edit talk.mdeck        # a .mdeck file works in place of a slides file, and is saved into
```

## What you get

- **Layouts:** title, chapter, big statement, image and text, split, full-bleed image, and plain content slides, with points that appear one at a time.
- **Looks:** six built-in themes and six colour palettes, each light or dark, changeable without touching the slides. Install more from the [theme repository](https://mdeck.tilmans.ch/themes/) with `mdeck themes install`, or make your own as small `extension.toml` folders beside the deck.
- **One launch page:** `mdeck run` opens a page with a live preview, the presenter and audience views, the deck and reader views, the editor, the guides, one-click builds and PDF, the deck's check results, and for decks with a server its health and the presenter code.
- **Presenting:** a presenter view with notes and timer, and an audience window that stays in sync. **B** blacks out the audience's screen, **O** shows all slides to pick one, and a paired phone becomes a remote with your notes. With `hotspots: auto`, the number keys zoom smoothly into a slide's pictures, code and tables, and the audience window zooms along.
- **Drawing on slides:** pen with pressure, highlighter and a laser pointer, with a mouse, a finger or an iPad pencil (`D`). Drawings are saved in `<deck>.drawings.json` beside the deck and appear in every view, build and PDF. An iPad can present on its own, or pair with the laptop through a QR code on the launch page while the laptop's audience window follows it.
- **Audience questions:** `<poll room="lunch" options="A|B|C" />` shows live results and a QR code; people vote on their phones. `<scale>`, `<numeric>`, `<pinpoint>`, `<wordcloud>` and `<question>` ask for a rating, a number, a spot on a picture, words or open answers, and `<qrcode join />` shows the join code once for all of them. With `reactions: true` people can also tap 👍 or 🤔 at any time, shown only to you. The answers save as CSV or JSON from the launch page. Rooms run inside `mdeck run --network` or on a small server (`mdeck server`).
- **Sharing:** a reader view with an outline, a phone-friendly Read mode and a PDF download; speaker notes are stripped from shared builds, and interactive slides appear in their finished state.
- **Citations:** cite with `[@key]` from BibTeX, CSL-JSON or Hayagriva files; each slide lists its references at its foot, `<bibliography />` lists them all, in any CSL style.
- **Data:** numbers as CSV in the slide or a file beside it, shown as a table, bar or line chart, scatter plot, key figures, heatmap or dumbbell chart in the palette's colours (`<data show="bar">`); add your own ways to show data as small folders beside the deck.
- **Content:** pictures, video, tables, callouts, code with syntax highlighting and live execution, formulas, QR codes, and your own Preact components, kept with one deck or shared between decks.
- **New designs on request:** ask your assistant for a palette, theme, layout or interactive component; it keeps them as small folders beside the deck.
- **The visual editor:** `mdeck edit talk.md` opens the editor from the web on your own files, where you type on the slide itself, arrange slides as pictures, choose layouts, themes and colors by their looks, and drop pictures where they belong, and `mdeck design` shows themes and palettes on a sample deck for fine-tuning. It writes back into your text file.

## Read the docs

The docs are written for people who have never used Markdown or a terminal.
They start with the editor on the web, and cover the command line in full:

- Online: <https://mdeck.tilmans.ch/docs/>
- Offline, from any folder once mdeck is installed: `mdeck docs`

Technical references for layout, theme and tool authors live in
[docs/reference](docs/reference/).

## Examples

Each example keeps its assets beside its slide source so it can be copied as a
complete folder.

| Example | Theme | What it demonstrates |
|---|---|---|
| [Why is the sky blue?](examples/blue-sky/slides.md) | Neue | A talk as you would give it, on the built-in layouts: a title slide, numbered chapters, pictures, a drawing that builds up, charts, key figures, a timeline, a formula with code to run, a poll, a table and sources |
| [Tour](examples/showcase/slides.en.md) | Neue | Start here: each slide shows the Markdown beside what it becomes, from headings to layouts, live code, citations, notes, drawing, zooming into a part, timing the talk, a poll, a word cloud and reactions from the room, and sharing; in English, [German](examples/showcase/slides.de.md) and [Arabic](examples/showcase/slides.ar.md) |
| [Python](examples/python/slides.en.md) | Academic | A real lesson: live code to try out, points revealed step by step, notes on every slide, a poll to check understanding; in English, [German](examples/python/slides.de.md), [Hindi](examples/python/slides.hi.md) and [Farsi](examples/python/slides.fa.md), switched in the presenter view |
| [Project update](examples/project-update/slides.md) | Work | Showing numbers: key figures, bar and line charts, a scatter plot, a heatmap, a table and a plan, with a note on each about when to use it |
| [Custom layouts](examples/custom-layouts/slides.md) | Neue | Making your own layout: one placed in percent without code, one with a little code, and the settings of both |

## Made at FHNW

mdeck is developed at the School of Life Sciences FHNW for lectures, labs and
talks. Issues and ideas: <https://github.com/tilman-schieber/mdeck/issues>.
