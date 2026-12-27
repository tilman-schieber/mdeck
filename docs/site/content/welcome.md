# Make slides, present them, and let the room take part.

mdeck runs in your browser. Click on a slide and type, ask your audience a question they answer on their phones, draw on a chart while you talk, and send the whole talk as one file. There is nothing to install and no account to make, and your talks stay on your computer.

If you prefer files, a talk is plain text. The mdeck command line works on it with your own text editor, with Git, and with AI assistants such as Claude Code.

[Open the editor](https://app.mdeck.tilmans.ch/) [How it works](web-editor.html)

## What you can do with it

<div class="features">

<section>

[![The presenter view on an iPad with circles, an arrow and a highlight drawn on a chart slide, and the projector behind it showing the same strokes](images/features/drawing.webp)](images/features/drawing.webp)

### Draw on your slides, from an iPad if you like

Circle a number, underline a phrase, point with a laser. Pair an iPad by scanning a code, and it becomes your presenter screen and drawing pad while the laptop drives the projector: every stroke shows on the big screen as you draw. Drawings are kept with the talk, in its PDF too. [Draw on your slides](drawing.html)

</section>

<section>

[![A poll slide with live bars and a QR code, and a phone showing the same question with one answer picked](images/features/polls.webp)](images/features/polls.webp)

### Ask the room, and show the answers on the slide

Polls, scales, word clouds, open questions and numbers to guess. People scan the code and answer on their phones, no app needed, and the bars grow as votes come in. Close the vote, discuss, reveal the right answer. The answers are kept with the talk. [Ask your audience](audience.html)

</section>

<section>

[![The projector zoomed in on a table, and in front of it the presenter view showing the same slide with numbered keys on its code, table and formula](images/features/hotspots.webp)](images/features/hotspots.webp)

### Zoom into a chart, a table or a line of code

Turn on hotspots, and the presenter view puts a number on each picture, table, formula and code block. Press it, or tap it on an iPad, and the slide glides in until that part fills the projector; press it again to see the whole slide. Phones following the talk zoom along, and the audience never sees the numbers. [Zoom in on part of a slide](notes-and-presenting.html#zoom-in-on-part-of-a-slide)

</section>

<section>

[![The same slide with a Python example in English, German, Hindi and Farsi, the Farsi one running right to left](images/features/languages.webp)](images/features/languages.webp)

### Give the talk in the room's language

Keep the talk once per language and press **L** to switch in the middle of it: the slides, your notes and every screen change at once, and you stay on the same slide and step. Farsi, Arabic and Hebrew run right to left, with code and formulas left to right. [One talk in several languages](notes-and-presenting.html#one-talk-in-several-languages)

</section>

<section>

[![A slide with author–year citations and the full references at its foot, next to a slide that lists all references](images/features/citations.webp)](images/features/citations.webp)

### Cite your sources properly

Cite as in a paper, from the BibTeX, CSL-JSON or Hayagriva file you already keep. Each slide lists what it cites at its foot, and a references slide lists everything, in APA, Vancouver, Harvard or any CSL style. [Cite a source](more-content.html#cite-a-source)

</section>

<section>

[![The same chart slide in six themes: neue, plain, work, academic, minimal and glass](images/features/themes.webp)](images/features/themes.webp)

### Write the content once, change the look anytime

Your slides hold what you say; a theme and a palette decide how it looks. One choice changes every slide, light or dark, and your text never moves. Six themes come with mdeck, more are in the [theme gallery](https://mdeck.tilmans.ch/themes/). [Change the look](appearance.html)

</section>

<section>

[![A slide with a short Python example and its output below it](images/features/code.webp)](images/features/code.webp)

### Run code on the slide

Give a Python or JavaScript example a Run button, change it in front of the audience and run it again. Python runs right in the browser, with packages such as NumPy and pandas, so nothing needs installing. [Show a code example](more-content.html#show-a-code-example)

</section>

<section>

[![The reader view of a talk on a laptop, with an outline of the slides, and on a phone in reading mode](images/features/reader.webp)](images/features/reader.webp)

### Send one file that anyone can open

Make a single HTML file for the people you send the talk to: an outline, a reading mode for phones, light and dark, and the PDF inside. It opens in any browser, also offline, and your speaker notes stay out. [Send, host or print](sharing.html)

</section>

</div>

Also: a presenter view with notes, timer and the next slide; points revealed one at a time; pictures, videos and formulas; diagrams made of steps, timelines, or boxes and arrows; PowerPoint files as a starting point; an AI that proposes changes you accept or reject; and a check for missing pictures and slides that do not fit.

<!-- preview -->

## Choose how you work

| | In your browser | With the command line |
|---|---|---|
| **Good for** | Most people | People who work with files, Git or an AI assistant |
| **Start** | [Open the editor](https://app.mdeck.tilmans.ch/) | [Install it](install.html), then run `mdeck` |
| **Your talk is** | Kept in your browser, saved as one `.mdeck` file | A folder with a text file and its pictures |
| **Edit** | Click and type on the slide, or ask an AI | The same editor, any text editor, or your assistant |
| **Without a connection** | Yes, after the first visit | Yes |
| **Polls and iPad** | Through an mdeck server | On your own network, or through an mdeck server |

The slides are the same, so you can switch at any time: **Download** in the browser editor makes a `.mdeck` file, and `mdeck import` turns it into a folder. The other way round, the editor opens folders and `.mdeck` files.

## Hand your material to an assistant

With the command line, an AI assistant can make the talk from old slides, a PDF, a Word document or notes:

```prompt
/write-slides Turn lab-notebooks.pptx and my notes in notes.md into
a 15-minute talk for new lab students. Keep my examples, reuse the
photos from the old slides, and add one poll at the start.
```

It keeps your structure, facts and pictures, picks a layout for each slide, writes speaker notes from what you wrote, and checks the result. From there you keep talking: “make slide 4 a big statement”, “use a dark look”. [Make a talk with an assistant](getting-started.html) shows how.

This works well because the slides are written in Markdown, the plain text AI assistants already write all day:

```markdown
# A small idea

Every good talk starts somewhere.

---

# What comes next?

- Explain the idea.
- Show an example.
- Invite questions.
```

The `#` makes a heading, the line with `---` starts another slide, and a dash makes a list item. [Read and adjust your slides](writing.html) explains the rest.

## Find what you need

- **Making your first talk?** [Make a talk in your browser](web-editor.html), then [edit your slides](editing.html).
- **Working with an AI assistant?** [Set it up for mdeck](claude-skill.html) and learn how to ask for good slides.
- **Want another look?** Learn to [change it](appearance.html), or browse the [theme gallery](https://mdeck.tilmans.ch/themes/).
- **Getting ready to speak?** Set up [your notes and audience screen](notes-and-presenting.html).
- **Want the room to take part?** [Ask your audience](audience.html) with polls, scales, word clouds and open questions they answer on their phones.
- **Want to mark up a slide?** [Draw on it](drawing.html) with a pen, a finger or an iPad pencil.
- **Sending your talk to someone?** Choose a [sharing or printing option](sharing.html).
- **Which view, command or server do I need?** See [Views, commands and servers](views.html) and the [command guide](commands.html).
- **Something looks wrong?** Try [the troubleshooting guide](troubleshooting.html).

With the command line installed, `mdeck docs` opens these pages from your own computer, also without a connection.
