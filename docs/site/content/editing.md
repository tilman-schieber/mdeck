# Edit slides in your browser

In the visual editor you click and type, and never see Markdown. There are two ways to it:

- **On the web:** [open the editor](https://app.mdeck.tilmans.ch/). Your talks stay in your browser; [Make a talk in your browser](web-editor.html) says how to keep them.
- **From the command line:** `mdeck edit my-talk.md` opens the same editor on your own computer and saves into your slide file. Without a file name, in a folder without a `slides.md`, it opens the start page, where you make a talk or pick one.

This is what you see:

- **The slide** takes most of the window and looks as your audience will see it. Click a text and type; click anything else to change it. Your **notes** are below it.
- **At the top** are the things to put on the slide: text, a picture, a chart, a table, a question for your audience under **Poll**, and everything else under **More**, each with a small drawing of what you get. **Present** is on the right. The title of the talk is on the left; click it to change it. The menu on the left has the keyboard shortcuts and these guides.
- **Your slides** are on the left, each as a picture.
- **On the right edge** is a row of buttons, one for each part of the work. On a phone it is at the bottom, with **Slides** for the list of your slides and, below it, the things to put on the slide:

| Button | What is there |
|---|---|
| **Slide** | The layout and settings of the slide, or of the thing you selected on it |
| **Design** | How the whole talk looks: theme, colors, layouts |
| **Talk** | Title, author, date and logo and where they stand, slide shape, length, language, mdeck's own words |
| **Sources** | The works you cite, and citing them |
| **Audience** | Setting up polls step by step, the answers so far, reactions, what readers can do |
| **Draw** | Drawings on the slides |
| **Ask AI** | Changes and new slides from an AI |

Press a button again to close what it opened and see the slide larger.

In a narrow window the settings lie over the slide, and you open them when you need them.

## Work with slides

**New slide** shows every layout as a picture in your deck's look. Choose one, and the slide comes after the one you are on.

In the list, drag a slide to move it. Click one and then another with Shift to select all between them, or use ⌘ (Ctrl on Windows) to pick single ones; you can then move, copy, hide or delete them together, or give them all another layout. Copy and paste work too.

A right-click, or the **⋯** on a slide, shows what else you can do:

- **Hide in the talk** keeps a slide in the deck, greyed out in the list, but the deck, presenter view, reader and PDF skip it (`hidden: true` in its settings).
- **Start a section here** puts a name above the slides that follow. The slides show it where the theme has a place for it.

The button above the list swaps the pictures for titles, which helps in a long talk.

## Slides that are too full

A slide with more on it than fits has a yellow dot in the list, and a line below the slide says so. What you put on a full slide is added all the same. The line then says what does not fit, and beside it is what you can do. Nothing changes until you choose, and one undo takes it back. A new picture that has shrunk to a stamp because the text needs the room gets the first two as well:

- **Move the chart to a new slide**, or whatever you have just added or select on the slide, puts it on the next slide under the same heading.
- **Place it beside the text** puts the text on the left and what you added on the right. It is there only when both fit that way.
- **Make the slide compact** makes text, heading and gaps smaller, as far as needed. It is there only when the text stays large enough to read. **Text size** in the settings on the right changes it back (`compact: 80` in the file).
- **Split into … slides** is there when nothing on the slide is new or selected. It shares the text out, at smaller headings or lines in bold where there are any, else between paragraphs and points. The heading is on each of the slides, and your notes stay with the first.
- **Shorten with AI** opens **Ask AI**, where **Shorten** proposes fewer words. When you accept, your words as they were go into the notes.

## Start from an outline

**New slide**, then **Paste an outline**, turns notes into slides. Write a line for each slide and its points below it, indented or as a list:

```text
Our garden

What grew well
- Beans
- Courgettes
  - too many of them

Next steps
- Order seeds
```

An outline or a list copied from Word works too, and so does Markdown, where headings start the slides. A first line of its own is the talk's title. The form lists the slides before you add them, and one undo takes them all away again. mdeck keeps your words as they are; it does not shorten or add anything.

## Ask an AI

Press **Ask AI** on the right edge and say what you want: “two slides on how a vaccine works, for pupils of 14”, “make this shorter”, “explain the second point with a chart”. Six buttons do the most common things:

- **Fix spelling** corrects spelling, grammar and punctuation, one word at a time, and leaves your wording alone.
- **Shorten** says the same in fewer words, for a slide that is too full, and puts your words into the notes.
- **Other layouts** shows the slide in up to three other arrangements. One of them may be a new layout, which is then yours to use and change.
- **New slides** writes slides from your description, with notes on what to say.
- **Drawing** draws what you describe onto the slide, in the colors of your theme.
- **Interactive part** makes something to try out, such as a curve with a slider. It moves on the audience's screen when you move it.

Below the box you choose whether it is about this slide, the slides you selected, or the whole talk.

**Nothing changes until you accept it.** Each change appears on the slide as it would look, with new words marked; **Before** and **After** switch between the two. **Accept** or **Reject** it there or in the list on the right, or use **Accept all**, which one undo takes back. **Change it…** asks for another version, such as “friendlier”. The list on the left marks the slides with changes and shows where new ones would go. You can go on editing meanwhile: a change to a slide you have since changed yourself can no longer be accepted.

It can also add code that runs on the slide, every kind of question for the audience, and citations of the works under **Sources**. It cannot cite a work you do not have there, and it knows only the titles, so check that a source says what the slide says.

An AI can be wrong, and it does not know your subject as you do. Check facts and numbers on new slides.

### Redraw a picture

A diagram, sketch or simple chart that came as a picture can become a drawing in the colors of your theme. Click the picture and press **Redraw with AI** in its settings, which also open when you add a picture. Say what should be different, or leave the box empty, and press **Redraw**. A plain order, cycle or tree may come back as a [diagram](more-content.html) whose words you can edit.

Your picture is shown beside the proposal. Compare the two before you accept: an AI can misread numbers and labels. The picture itself stays in your files. Photos rarely work, so mdeck does not suggest it for them; for a photographed sketch, press **It is a sketch or a chart**. A drawing that follows your theme already has no such button.

The service gets the picture and the text of its slide, only when you press **Redraw**. It needs a model that can read pictures. mdeck passes over those that it knows cannot, and says so if none can.

### Connect a service

The first time, choose the service that does the work:

- **Anthropic**, **OpenAI** or **OpenRouter**: paste an API key, which you get on their website. You pay them for what you use. A Claude or ChatGPT subscription does not include a key.
- **Ollama** or **LM Studio**: the AI runs on your own computer and your slides stay there. How good the result is depends on the model; small ones write weaker slides.
- **Another service** that speaks OpenAI's format: enter its address and key.

mdeck picks the model: a quick one for small corrections, a strong one for everything else. The list below the box shows which, and you can choose another. mdeck tries a model it does not know yet with one short question first.

The service gets the text of your whole talk, also when you ask about one slide, so that what it writes fits the rest, and the list of your sources (authors, year and title), so that it can cite them. For a drawing it gets only the slide, and the picture if you have one redrawn. It gets your notes only if you tick the box. Your key is never in your talk. The editor on the web keeps it in your browser and asks the service directly; `mdeck edit` keeps it in a file in your home folder (`.mdeck/ai-connections.json`) that only you can read.

To reach Ollama from the editor on the web, start it with `OLLAMA_ORIGINS=https://app.mdeck.tilmans.ch`; in LM Studio, turn on CORS in the server settings.

An interactive part is a small program. Until you accept it, it runs closed off from your files and the network, and **Its program code** shows what it does. Once accepted it is a file in the deck's `components` folder and runs like any [component](components.html).

If you already work with an assistant such as Claude Code, you need none of this: it [edits the same file](claude-skill.html).

## Keep a talk in several languages

The **Language** button beside the talk's name lists the languages the talk is in. Choose one to open it on the same slide. Below each language you see how it stands beside the open one: *up to date*, *behind: 2 slides changed here*, or *ahead* when something is newer there.

**Add a language…** starts a new version as a copy of your slides:

- **Translate with AI** opens the copy and translates it slide by slide, with your notes, the title and the words in charts and polls. Each slide is shown first; accept or reject it, or use **Accept all**. You can say beforehand what to pay attention to, such as how to address the audience; mdeck remembers it for that language.
- **Translate it myself** gives you the copy to write over.

When you change a slide in one language, the menu offers to **update** the others from it. The AI then gets the slides that changed, and keeps your wording wherever it still says the same. Slides that were added, taken out or moved follow as well. It works in every direction: no language is the main one.

Two versions you wrote yourself start as *not compared yet*. **Compare** has the AI find the slides that say something different; **They match already** settles it without one.

Pictures with words in them and [included slide files](writing.html) are not translated. While you present, [**L** switches the language](notes-and-presenting.html#one-talk-in-several-languages) in every window.

Each language is a file beside the others, `talk.de.md` beside `talk.md`. Which slides belong together, and which are up to date, is kept in `talk.languages.json`; keep that file with them.

## Write on the slide

Click a text and type. **Enter** starts the next point or paragraph, **Tab** puts a point below the one above it, and **Backspace** at the start of a text joins it to the one before. What you type shows as you typed it; if you know Markdown, `**bold**`, or `- ` at the start of a line, still works.

The bar above the text changes what it is (a heading, text, bullets, numbers) and makes words **bold**, *emphasized*, code or a link. The three buttons after it put a formula, a citation or a footnote into the text; click one in the text to change it.

Code is typed on the slide too: click into it. **Enter** keeps the indentation, **Tab** and **⇧Tab** move lines in and out, and the settings on the right have the language and the buttons to copy or run it. The buttons work while you edit: **Run** runs the code as it stands there and shows the output below it. The output is not saved in the talk.

The author, date and organization in the header and footer are written the same way. They belong to the whole talk, so a change shows on every slide that has them. **Where it is shown** in the bar above opens the choice: on the title slide, on every slide, or nowhere. A click on an empty footer or header offers what can stand there.

A click on something else selects it, and Escape selects what is around it. The same bar then moves it up or down, copies it or removes it. Drag the handle on its left to put it anywhere else on the slide, also into the other column. The double arrow, **One by one**, makes points appear step by step while you present; what appears later is paler here.

New things come from the bar at the top and go below what you selected. **More** has headings, lists, columns, boxes such as tips and warnings, quotes, diagrams, charts and key figures, code to read or to run, formulas, theorems, citations, footnotes, the list of references, videos and QR codes. Components that the talk brings along are there too. **Poll** has everything you can ask your audience: multiple choice, scales, numbers, word clouds, open questions and a tap on a picture, and the code to join. [Ask your audience](audience.html) explains how people answer on their phones.

A new chart or poll starts with an example. Its settings open on the right, where you put in your own numbers or answers.

### Diagrams

**More** has five kinds: **Steps**, **Timeline**, **Cycle**, **Tree**, and **Boxes and arrows**. Click a text in the diagram and type; **Enter** adds the next step, and **Tab** puts a text below the one before. The settings on the right have the same texts in a list, the color of the selected part, and the other kinds: your words stay when you change from one to another. **One at a time while presenting** shows the parts one after the other.

With **Boxes and arrows** you decide where things stand:

- Drag a box to move it, or its corner to change its size. The arrow keys move the selected box, with Shift in larger steps.
- Click a selected box again to write in it.
- Drag from the round handle beside a box to another box for an arrow, or press **Arrow to…** and click the other box.
- Click an arrow for its words, its ends, a dashed line or one with corners.
- **+ Box** adds a box beside the selected one. On the right, choose its shape and color, and how high the drawing is.

A drawing that starts as steps, a cycle or a tree can become boxes and arrows at any time, with everything where it was.

### Change sizes

Drag the blue handle at the edge of the selected thing:

- the line between the two sides of a split slide, between a picture and its text, or between columns
- the side of a picture, a video or a QR code
- the bottom of a chart, a word cloud or a picture people tap on

A double-click on the handle goes back to the size the theme gives it. A picture never grows out of the slide.

On a slide you place things in order; where they stand is up to its layout. That keeps your slides consistent. Another layout keeps everything that is on the slide, and when none of them fits, make your own.

## Make your own layouts

A layout is what PowerPoint calls a slide master: you place the title, the text and the pictures once, anywhere on the slide, and every slide with that layout follows.

Select a slide and press **Make my own from it** below its layout, or press **New layout** under **Design**. The layout page opens with an example slide and a box around each of its areas:

- **Drag** an area to move it, and its edges or corners to resize it. It catches on the edges and the middle of other areas and of the slide; hold Alt to place it freely. The arrow keys move the selected area, with Shift in larger steps.
- **Each slide's own**: add a title, a text, more texts and pictures. These are what a slide with this layout fills in.
- **On every slide**: add words, a picture such as a logo, or a colored box. These are the same on all of them.
- On the right, set how the selected area looks: where its text stands, how large it is, its color and what is behind it. The colors are your palette's, so the layout follows when you choose another one.
- **Example** and **Slide** below show the layout with example words or with your own slide.

For a new layout, choose under **Use it on** whether it is for this slide, for every slide that had the layout you started from, for a new slide, or for none yet. **Done** saves it and changes the slides. Until then nothing has changed, and **Cancel** leaves everything as it was.

On a slide, an empty area shows its name: click it and type, or choose a picture. Empty areas do not show when you present. To change a layout later, press **Edit this layout**, or click words or a picture that belong to it. What stood in an area you removed goes into the slide's text, so nothing is lost.

Your layouts are kept in the deck's `extensions` folder and go along when you share the deck.

## Change charts, questions and the rest

Click a chart, a poll, a box or a video, and its settings open on the right. The slide shows each change as you make it. Small drawings show what each choice does: for a chart, for example, bars or columns, where numbers stand, the order of the rows, and whether it appears all at once or row by row while you present.

- **Charts and tables of numbers**: paste a whole table under **Paste a table**, as CSV or as cells copied from Excel or Google Sheets, and it takes the place of the old numbers. Or type into the grid, which grows to fit; the small crosses delete a row or a column. Choose how the numbers are shown, what to highlight, the order, a unit and a title. [Show data](data.html) explains the choices.
- **Numbers from a file**: choose **More** and **Chart from a file**, or drop a CSV or Excel file (`.xlsx`) on the slide. For a chart that is there, press **In a file** and choose the file. The chart stays linked to it: what you change in the grid is saved in the file, and every chart that uses the file shows it. **Put the file back as it was** takes your changes back. **On the slide** copies the numbers onto the slide and leaves the file alone. A new file is copied into `data/` beside the slides. From an Excel file, the table on one sheet is copied as CSV: formulas come with their last result, and hidden rows stay out. After a change in Excel, choose the file again. With `mdeck edit`, a file that is in the talk's folder already stays where it is, so a CSV file you save there shows at once, and before the first change the editor keeps a copy in `.mdeck-backups/`.
- **Questions**: the words, the answers, their order and which are right, and what your audience sees when. For a tap on a picture, drag over the right spot.
- **Code**: whether it is to read, to run, or to change and run on the slide, the language, and a button to copy it. **Load a file** puts the text of a code file on the slide, with the language its name says; you can also drop the file there, or on the slide for a new block. It is a copy: later changes to the file do not follow. Python and JavaScript run, in the browser, also for readers.
- **Pictures**: the file's name, kind and size, and for an SVG drawing whether its colors follow the theme. You can replace the picture, describe it and set its width.
- **Formulas**: written in LaTeX, with buttons for the common symbols. A mistake is explained below the field.
- **Videos**: a file from your computer, or an address from YouTube, Vimeo or SwitchTube.
- **Boxes** and **columns**: the kind and title of a box, one column more or less. **Take apart** keeps the content without the frame.

In a table of text, click a cell and type. Tab goes to the next one, and after the last one adds a row.

## Find and replace

Press ⌘F on a Mac or Ctrl+F elsewhere, or choose **Find and replace…** in the menu at the top left. The list shows every place on the slides, in their settings and in your notes; click one to go to its slide. **Replace** changes one place, **Replace all** changes all of them, and one undo brings them back. Names of files, web addresses, tags and citation keys are left alone. Words that are partly bold or linked are found only in one piece, and what stands in a linked CSV file is changed in the chart's grid.

## Cite your sources

**Sources**, on the right edge, keeps the works your talk refers to.

1. Bring them in: **Import a file** from Zotero, Mendeley or Citavi (`.bib`, `.json` or `.yml`), **Paste a DOI or BibTeX**, or **Write one yourself**. A DOI is looked up at doi.org.
2. Click into a text where the citation goes, and press **Cite** beside a work. The slide shows it, with the full reference at its bottom.
3. Click a citation on the slide to choose how it reads, *(Lee, 2024)* or *Lee (2024)*, to add a page, or to cite a second work with it.

The same panel has the citation style, such as APA, Harvard, Vancouver or a `.csl` file of your own, and puts the list of references on a last slide. The pen beside a work changes or removes it; that works for `.bib` files. What you write yourself goes into `references.bib` beside your slides.

## Look at answers from the audience

**Audience**, on the right edge, takes you through a poll in four steps: put a question on a slide, connect the phones, show the code to join, present. Below are the answers people gave, question by question, also for a talk that you got from someone with its answers. Save them for Excel, or remove them before you give the talk again. The settings of a question show its answers too. [Ask your audience](audience.html) has the details.

## Draw on a slide

**Draw**, on the right edge, opens the slide with a pen, a highlighter and an eraser; **Done** brings you back. It lists every slide that has drawings, with what is on it, so that you can go on drawing or remove them. [Draw on your slides](drawing.html) says what the tools do.

## Add pictures and videos

Drag a picture from your computer onto the slide, and it goes where the layout shows its picture, or below the text if the layout has no place for one. **Picture** at the top and pasting a copied picture do the same. Click a picture to replace it, add another beside it, or write a description for people who cannot see it.

Layouts with a picture have it in their settings: whether it fills its place or is shown whole, and, with a click on the small picture, which part stays in view.

mdeck copies pictures into an `img` folder and videos into a `video` folder beside your slide file, and never changes the original. PNG, JPEG, GIF, WebP, AVIF and SVG work, and MP4 or WebM for videos; save an iPhone's HEIC photo as JPEG first.

## Change the whole presentation

**Design**, on the right edge, has the look of the whole talk: the theme, chosen from pictures of your first slide in each one, the colors, light or dark, and your own layouts.

**Talk** has the title, your name, date and logo, and with a picture of each choice where they stand: on the title slide, on every slide or nowhere. **Format and time** has the shape of the slides, the time you have, zooming with the number keys and the language, and **Words** has any word mdeck puts on slides or phones that you would rather replace. The reactions people can send and what readers of a shared talk can do are under **Audience**.

## Changes are saved as you go

There is no save button. Every change is written into your slide file within a moment; the status next to the file name says *Saved* when it is done. Undo and redo (⌘Z and ⇧⌘Z, or Ctrl on Windows and Linux) work across everything you change, and the file follows along.

Because the file is the only copy, you can keep your text editor or your AI assistant working at the same time. When either changes the file, the visual editor shows the change. If both change the same file at the same moment, the editor asks which version to keep. The same goes for a second editor tab or the design page: a change saved in one shows up in the other.

If a change cannot be saved, for example because the file was moved away, the status says *Could not save* and why; the editor keeps your text and tries again every few seconds, or at once with **Try again**.

The editor only ever rewrites the parts of the file you change. Your blank lines, comments and the order of everything else stay as they are.

Before the first change of each editing session, mdeck copies the file as it was into a `.mdeck-backups` folder beside it, named after the deck and the time, for example `.mdeck-backups/my-talk-2026-09-29T10-15-00Z.md`. It keeps the ten newest copies of each deck. If you keep your slides in Git, add `.mdeck-backups/` to your `.gitignore`.

## See the Markdown

You never need it, but every slide can be shown as the text it is in the file: **Show the slide as Markdown** in the menu, or ⌘/ (Ctrl+/ on Windows and Linux). What you change there shows on the slide at once.

## Look at and fine-tune themes and palettes

Under **Design**, **All themes and palettes** opens the design page; **Back to the slides** closes it. You can also start it on its own with `mdeck design my-talk.md`, or with `mdeck design` in a folder that has no deck yet. Themes and palettes are saved in an `extensions` folder next to your slide file (or in that folder), so they travel with the talk.

The usual way to get a new look is to describe it to your assistant; see [Create a theme or palette](theme-authoring.html). The design page is where you look at the result and adjust it:

- A **theme** is a whole look. The form has its fonts, sizes, spacing and the palettes it offers; the rules that arrange each slide are CSS under *Advanced*.
- A **palette** is a set of colors, light and dark. Pick a color for each role and see the preview repaint at once.

The preview shows a **sample deck** with one slide of every kind: title, chapter, lists and code, a table, callouts, lecture blocks, two columns, a statement, pictures. Step through it to see how a change looks everywhere. **My deck** shows your own slides instead. Above the preview you choose the palette a theme is shown with, the theme a palette is shown in, and light or dark; this only changes the preview.

On the left, your own themes and palettes come first. Below them are the ones that come with mdeck; these cannot be changed in place. Choose one and press **Copy to customise** to start from it under a new name. A new palette can also start from plain colours.

**Change the theme** and **Change the colors**, also under **Design**, open the design page with a copy of the one your deck uses. **Use in my deck** puts a theme or palette in your slide file, and the editor shows it straight away.

[Layouts](#make-your-own-layouts) are made in the editor. One that does more than arrange a slide is a small program: ask your assistant for it, or see [Create a custom layout](custom-layouts.html).

## Keyboard shortcuts

| Keys | What happens |
|---|---|
| ⌘Z, ⇧⌘Z or ⌘Y | Undo, redo |
| ⌘F | Find and replace |
| ⌘/ | Show the slide as Markdown, and back |
| ⌘↩ | Add a slide after the selected one |

On a Mac; on Windows and Linux press Ctrl for ⌘ and Alt for ⌥.

On the slide:

| Keys | What happens |
|---|---|
| ⌘B, ⌘I, ⌘E, ⌘K | Bold, emphasis, code and a link, in a text |
| ⌥↑, ⌥↓ | Move the selected part of the slide |
| ⌘D | Copy the selected part |
| Delete | Remove the selected part |
| Tab, ⇧Tab | A point one level down or up; the next or previous cell; lines of code in or out |
| Escape | Stop typing; select what is around the selected part |

In the list of slides:

| Keys | What happens |
|---|---|
| ↑, ↓ | The previous or next slide; with ⇧, select several |
| ⌥↑, ⌥↓ | Move the selected slides |
| ⌘D | Duplicate them |
| ⌘C, ⌘X, ⌘V | Copy, cut, paste |
| Delete | Delete them |

## Good to know

- `mdeck edit` runs only on your computer. It is not a website other people can open.
- The editor checks your slides the same way `mdeck check` does and marks a slide with a problem in the list; the line below the slide says how many there are and lists them when you click it.
- To present, press **Present** at the top right. The arrow beside it has the presenter view, a rehearsal and the talk as readers see it.
