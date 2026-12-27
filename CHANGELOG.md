# Changelog

## 4.0.0-beta.5 — 2026-12-27

The fifth beta of mdeck 4.0. What can change in talks made with 3.x is listed in the notes for [4.0.0-beta.1](https://github.com/tilman-schieber/mdeck/releases/tag/v4.0.0-beta.1) and [4.0.0-beta.3](https://github.com/tilman-schieber/mdeck/releases/tag/v4.0.0-beta.3). This version adds one thing: key figures are spread over the width of the slide.

New is working in a folder in the editor on the web. It is tested in Chrome on Linux. If you use Windows, a Mac or Edge, please try it with a copy of a talk and [say how it went](https://github.com/tilman-schieber/mdeck/issues).

If the web editor is open while it changes from beta.4 to this version, close its other windows and reload. Your talks stay.

- The editor on the web can work in a folder on your computer, in Chrome and Edge. Choose **Work in a folder** at the start to open the talk in a folder or begin one in an empty folder, or **Keep in a folder** in the menu for the talk that is open. Every change is saved there, ready for Git and backups, and what Git or another program changes shows in the editor. When a file was changed on both sides, the editor asks which version should stay. While the folder cannot be reached, your changes wait in the browser. In other browsers a folder is opened as a copy, as before.
- Fixed: **Download** in the editor on the web could save an older text of a talk in several languages, for the language you had switched to.
- Fixed: a file you edit under **Files** no longer replaces a version that another window saved meanwhile without a word.
- Key figures (`<data show="stat">`) are spread evenly over the width of the slide. Before, they stood close together on the left. In the Work theme, figures that are alone under the heading also stand in the middle of the room below it, not right under the heading.
- The example talk “Why is the sky blue?” is made with the built-in layouts: a title slide, three numbered chapters, a picture beside text, key figures, a timeline and a list of sources. Before, pictures over the whole slide took the place of most of them.
- A talk in Arabic, Farsi or Hebrew whose language is only in its file name (`slides.ar.md`) runs from right to left in the editor, too. Before, it did so only in the talk.
- mdeck comes with two example talks: “Why is the sky blue?” is a finished talk, and “Tour of mdeck” teaches how to make one. The tour has six chapters now, with new slides about other kinds of charts, diagrams and a layout of your own, in English, German and Arabic. The project update, the Python lesson and the custom layout deck are no longer offered as examples.
- **Run** and **Copy** stand on the code's own field, in every theme. Before, the slide's background showed as a strip between the code and its output.
- The skill for AI assistants (`mdeck skill`) knows smaller text on a full slide (`compact`), and starts from `mdeck import` when you give the assistant a PowerPoint file. Install the skill again to get this version.
- Layouts you make yourself are stable from 4.0 on: the format of their `extension.toml` and what the [layout reference](https://github.com/tilman-schieber/mdeck/blob/main/docs/reference/layouts.md) names from `mdeck/layout` keep working in every 4.x version. Dataviews stay experimental.
- Fixed: an option of a layout of your own that is named like a setting of the slide, such as `time` or `hidden`, took the value of that setting. Now it is set only under `props:`.
- Fixed: the guides said that JavaScript on a slide runs in the page of the talk. It runs in a page of its own, closed off from the slides.

## 4.0.0-beta.4 — 2026-12-26

The fourth beta of mdeck 4.0. What can change in talks made with 3.x is listed in the notes for [4.0.0-beta.1](https://github.com/tilman-schieber/mdeck/releases/tag/v4.0.0-beta.1) and [4.0.0-beta.3](https://github.com/tilman-schieber/mdeck/releases/tag/v4.0.0-beta.3); this version adds nothing to that list.

If the web editor is open while it changes from beta.3 to this version, close its other windows and reload. Your talks stay.

- A chart, picture, table, poll or anything else you add to a slide that has no room for it: the line below the slide says so and offers **Move the chart to a new slide**, and **Place it beside the text** where both fit side by side. The same goes for a picture that the text leaves hardly any room. It is also there for what you select on a slide that is too full.
- Fixed: a full slide with a box, a diagram or a formula could be split in the middle of it.
- Fixed: `mdeck check --render` could call a number of a chart cut off that is written there only for screen readers.
- **Redraw with AI** in a picture's settings turns a diagram, sketch or simple chart into a drawing in the colors of your theme. You compare it with your picture before you accept it, and the picture stays in your files. It needs an AI model that can read pictures.
- **Drawing** under **Ask AI**, and **Drawing by AI** under **More**, draw what you describe onto the slide.
- A picture you add is selected, so that its settings show.
- Fixed: a slide you choose while the editor is still loading shows. Before, the list could mark one slide while another one showed.
- Fixed: an SVG file that follows the theme and is added in the editor shows in the theme's colors at once, not only after the page was loaded again.
- **Find and replace** in the editor, in the menu or with ⌘F or Ctrl+F: looks through all slides, their settings and your notes, and replaces one place or all of them. Names of files, addresses and tags stay as they are.
- Charts from a CSV or Excel file in the editor: choose **More** and **Chart from a file**, or drop the file on the slide. A chart that is there takes its numbers from a file under **In a file**. Of an Excel file with several sheets you choose one; its table is copied as CSV. The chart stays linked: numbers changed in the editor are saved in the file, and with `mdeck edit` a file saved from Excel shows at once. **On the slide** copies the file's numbers onto the slide; before, it put in made-up ones. Files that Excel saves in its older alphabet or with thousands separators are read, too. Hours that Excel adds up past 24 stay hours, such as 30:00.
- Rows and columns of a chart's numbers have a button to delete them.
- Settings of what you select on a slide are easier to use:
  - Code has syntax colors in the field on the right, and **Load a file** puts a code file on the slide. You can also drop the file there or on the slide.
  - A picture shows its file's name, kind and size, and an SVG drawing whether its colors follow the theme.
  - The answers of a poll can be moved up, a whole list can be pasted, and Enter goes to the next one.
  - What was chosen from drop-down lists is now in view: small drawings show how a chart's bars, dots, numbers and order look and how it appears while presenting; columns, languages of code and AI services are buttons; the bar over the slide has a button for each kind of text, for a column's alignment and for the ends of an arrow. On the page for themes and colors you choose a theme by its picture. Lists are left where there are many names, such as languages and AI models.
  - Charts have the most used kinds first, a smaller place to paste a table, and room for three columns of numbers.
  - Diagram colors show as they are on the slide. Sizes are words such as Small and Large instead of numbers.
  - A formula says what is wrong with it, and an address that is not a video's is noticed.
- Java, C, C++, R, Rust and Go code has syntax colors.
- Fixed: while you typed quickly in `mdeck edit`, the editor could take its own last save for a change by another program and ask which one to keep.
- Fixed: the settings of a formula closed while a command such as `\sqrt` was typed.
- **Run** and **Copy** at a code block work while you edit the slide. Before, they worked only in the talk.
- A slide whose content stands at the bottom, such as a title slide, is marked as too full when it runs off the top.
- Esc and the arrow keys work in the editor's menus, and Esc closes every dialog but a file you are writing. On a phone, a press beside a menu closes it; the longest one covered the whole screen.
- On a tablet held upright and on a phone, the drawings to choose from are smaller, so that the settings below them are in view.
- Fixed: a chart shows again once a mistake in its numbers is corrected. It stayed empty until the page was loaded again.
- Fixed: the whole editor on the web could freeze in Safari when you left the **Design** panel while its small pictures were still loading.
- Fixed: a text on a slide lost the cursor right after a click in Safari.
- Fixed: a change on the slide could get lost when a form beside it changed the same text at that moment, and a color could go to another step of a diagram than the one you had just clicked.
- Fixed: right after **Undo**, the settings of a chart or another part could still show what was undone.
- Fixed: a chart, diagram or video on a **Big statement** slide could be invisible in some themes.
- Fixed: the frame around a chart fits it right after you add it, and settings of what you add show also when **Ask AI** was open.
- **Ask AI** names a service of your own by its address, so that two of them can be told apart. A model that turned out to be of no use is not kept as your choice.

## 4.0.0-beta.3 — 2026-12-26

The third beta of mdeck 4.0. What can change in talks made with 3.x is listed in the notes for [4.0.0-beta.1](https://github.com/tilman-schieber/mdeck/releases/tag/v4.0.0-beta.1). This version adds three things to that list: a numbered list that starts at another number, such as `4.`, shows that number; `talk.md` beside `talk.de.md` now counts as the same talk in two languages, with the language switch; and a block that starts with `:::diagram process`, `timeline`, `cycle`, `tree` or `boxes` is drawn as a diagram.

If the web editor is open while it changes from beta.2 to this version, close all its windows once and open it again. Your talks stay. From this version on, a reload is enough.

- **Share** in the editor on the web starts with three choices: **Send a file**, **Save a PDF** or **Publish a link**. Pictures and a folder for a website are one step further. What was made is said right below the button, and Esc closes the dialog.
- The editor shows the talk's title at the top instead of its file name. Click it to change it; a title slide that says the same title changes with it.
- When you present from the editor, the controls at the bottom of the slide have an **End** button.
- On a phone, the editor gives the slide the whole width. What you can add and the panels are two rows at the bottom, and **Slides** opens the list of slides. Undo is there too, and buttons no longer cover each other.
- On a tablet held upright and on a phone, settings open below the slide instead of over it.
- Below the slide, the editor says how many slides are too full, instead of “No problems”.
- Keyboard shortcuts in the editor's buttons and menus are written with Ctrl on Windows and Linux.
- The editor has a row of buttons at the right edge, so that every part of a talk is one click away: **Slide**, **Design**, **Talk**, **Sources**, **Audience**, **Draw** and **Ask AI**.
- **Sources** in the editor collects the works you cite: import a file from Zotero or another reference manager, paste a DOI or BibTeX, or fill in a form. **Cite** puts a work into the text, and a click on a citation changes how it reads, its page or its work. No Markdown is needed.
- **Audience** in the editor takes you through setting up a poll in four steps, and shows the answers kept with the slides, question by question, to save for Excel or remove.
- **Draw** in the editor draws on a slide without presenting, and lists all drawings of the talk.
- **More** and **Poll** in the editor show a small drawing of everything you can put on a slide. New there: line charts, key figures, code to run, theorems, formulas in the text, citations and footnotes, and the components that a talk brings along.
- Diagrams: **More** in the editor has steps, a timeline, a cycle, a tree, and boxes with arrows. Click to write in them, drag boxes where you want them, and pull an arrow from one box to another. They take the look of the talk's design, can appear one part at a time, and change from one kind to another without losing their words. In Markdown they are a list in `:::diagram process`; a block of your own that you called `diagram` is drawn as one only if one of the five kinds follows the name.
- Steps, boxes and arrows in a PowerPoint file now come along as a diagram, and so do SmartArt processes, timelines, cycles and trees. Before, only their words did. Arrows that cannot come along are listed.
- **Ask AI** can make diagrams.
- Settings in the editor that were lists of words are pictures to choose from: where author, logo and slide numbers stand, the slide shape, zoom, how code is used, how a chart is shown, the kind of a box, and more.
- A citation in a sentence, such as `@smith2020.`, is recognized at the end of bold or other marked text.
- **Ask AI** knows the works under **Sources** and can cite them, but no others. It also knows how to write code that runs on a slide, and every kind of question for the audience, including a tap on a picture.
- **Languages** in the editor, beside the talk's name, shows every language the talk is in and how each stands: up to date, or which slides changed since. It opens another language on the same slide, and adds a new one. An AI can translate the talk, or bring one language up to date with changes made in another; every slide is shown first and accepted or rejected, as in **Ask AI**. In the editor on the web this replaces the languages under **Files and languages**, now **Files**.
- A talk can keep its file name when it gets a second language: `talk.md` beside `talk.de.md` counts as the language its `lang` names (English without one). `mdeck run`, `publish` and `pack` find both, so a folder that has such files already now shows the language switch.
- While slides that an AI proposes wait in the list, a click or an arrow key goes to the slide you chose and no longer opens a proposed one next to it. Only the slide that shows is marked, and changes are named by the current slide numbers.
- The first slide in the editor on the web shows sooner on the very first visit: the files for offline use are fetched only after it.
- The editor on the web changes to a new version when you reload it, unless another window of it is open. Before, every window had to be closed first.
- The editor on the web asks what you would like to present when you open it for the first time: start a new talk, open an mdeck file, import a PowerPoint file or a folder, or take one of the examples, each with a picture. The same dialog is in the menu, under **New, open, your talks…**. The folder now says what it is for: talks made with the command line.
- A PowerPoint file with crowded slides fits better. Slides that are too full get smaller text, a smaller heading and smaller gaps, down to a size still readable from the back of a room, and the editor says which ones and which are still too full. `mdeck import` does the same when Chrome is installed.
- The editor marks every slide that has more on it than fits, in the list and below the slide, and offers what helps: **Make it compact**, **Split into … slides** at its smaller headings or between its points, and **Shorten with AI**, which keeps your words in the notes.
- `compact: 80` in a slide's settings, or **Text size** in the editor, sets the text of one slide smaller.
- A numbered list that starts at another number, such as `4.`, now shows that number.
- Fixed: `mdeck edit` stays at the open slide after one of your own layouts is deleted. Often the whole editor loaded again and went to the first slide.
- Fixed: a click on a text of the slide opens that text, also when another one was open and its slide had changed in the panel meanwhile, or when the open point was left empty. A text above or below it could open instead.
- Fixed: a link, formula or footnote that you are writing in the bar over the slide is kept when you click elsewhere on the slide.

## 4.0.0-beta.2 — 2026-12-25

The second beta of mdeck 4.0. What can change in talks made with 3.x is listed in the notes for [4.0.0-beta.1](https://github.com/tilman-schieber/mdeck/releases/tag/v4.0.0-beta.1); this version adds nothing to that list.

- The editor on the web opens faster on the first visit: it no longer waits until everything for offline use is downloaded.
- The editor on the web and the homepage show a new example talk, “Why is the sky blue?”, with large pictures, a drawing that builds up, charts, a formula and a poll.
- **Poll** in the editor opens a menu with every kind of question: multiple choice, scale, number, word cloud, open question and a tap on a picture, and the code to join. They were under **More**.
- The homepage and the guides use the teal of the mdeck mark for buttons and links, instead of blue.
- Charts and tables of numbers in the editor take a whole table at once: paste CSV, or cells copied from Excel or Google Sheets, under **Paste a table**. Commas, semicolons and tabs all work, and so do decimal commas.

## 4.0.0-beta.1 — 2026-12-25

A beta of mdeck 4.0. You can now make a whole talk without seeing Markdown or a terminal: write on the slides, bring a PowerPoint file or an outline, ask an AI, and keep everything in one file. The slides are still a Markdown file, and the command line still does everything.

Decks made with 3.x open as they are. A few things can look or work differently in them; they come first here.

### What can change in an existing talk

- **JavaScript in a runnable code block can no longer change the slide.** Code that runs on a slide (`js live`, `python live`) runs in a page of its own, closed off from the slides, your keys and your other decks. What it prints shows below the block as before. To change something on the slide, write a component.
- **Word clouds are arranged differently.** They are laid out faster and pack more tightly, so the words can be larger (d3-cloud 2). The words and their answers stay the same.
- Two spellings now have a meaning: numbers after `:::columns`, as in `:::columns 2 1`, set the widths of the columns and were ignored before, and `{width=60%}` right after a picture sets its width and used to show as text.
- Decks run on Preact 11. In components written for a deck, numbers for lengths in a `style` are still pixels, and `defaultProps` still work.

### New and improved

- **The editor is on the web**, at <https://app.mdeck.tilmans.ch>: make a talk, present and share it, with nothing to install and no account. Your talks stay in your browser. After the first visit it also starts and presents without a connection, and it can be installed as an app.
- mdeck gets a homepage, <https://mdeck.tilmans.ch>, with the guides and the theme gallery beside it. The addresses at gh.tschieber.de stay.
- **Use in the editor** in the theme gallery opens the editor with that theme and palette.
- The guides start with the editor on the web, and then cover the command line in full.
- **Ask AI** in the editor, in `mdeck edit` and in the browser editor: describe what you want, and an AI writes new slides, corrects spelling, rearranges a slide, makes a new layout or an interactive part. Nothing changes until you accept it: every change is shown on the slide first, with before and after, and accepted or rejected one by one or all together. It works with a key for Anthropic, OpenAI, OpenRouter and other services that speak OpenAI's format, and with Ollama and LM Studio on your computer; mdeck picks a fitting model, or you do. `mdeck edit` keeps the keys in `~/.mdeck/ai-connections.json`, the browser editor in the browser.
- A component that keeps its state with `useShared` can be tried out in the editor and in the reader; what is set there stays in that window. Drawings in components may write attributes as React has them, such as `textAnchor`.
- In the browser editor a deck's own components, dataviews and layouts run in frames closed off from your other decks and your keys.
- `mdeck` alone, or `mdeck run` and `mdeck edit` in a folder without a `slides.md`, opens a start page: make a talk, open one from the folder, or copy an example. Scripts and assistants still get the help or the error message.
- Bring a PowerPoint file: on the start page or with `mdeck import talk.pptx`, its headings, text, lists, tables, charts, pictures and speaker notes become slides, and mdeck lists what it could not bring along.
- The editor has a new layout. The slide is much larger, with your notes below it; the slides are listed as pictures, and several can be selected to move, copy, hide or delete them, or to change their layout. What you can add stands in one bar at the top, themes, colors and layouts are under **Design**, and the settings on the right show only what you work on and can be closed. ⌘/ shows a slide's Markdown.
- Edit on the slide itself: click a text in the editor and type. Everything on a slide can be selected, dragged, copied and removed there, and charts, questions, code, formulas, boxes, pictures and videos have forms beside it. A talk can be made and changed without seeing Markdown; the deck is still a Markdown file.
- One file for a whole deck: `mdeck pack` (**One file to edit** on the launch page, **Download** in the browser editor) puts the slides, pictures, layouts, theme and everything else the deck uses into a `.mdeck` file. The start page, `mdeck import` and the browser editor open it again. Decks stay folders; the file is a zip under a name of its own, and zip files open too.
- Work on a `.mdeck` file directly: `mdeck run`, `edit`, `send`, `pdf` and the other commands take one in place of a slides file. Changes, drawings and answers are saved into it, and a file that something else has changed meanwhile is never overwritten.
- Code is edited on the slide: click into a code block and type, with its colors, also in lists and quotes. The form beside the slide has the language and the buttons.
- Click the footer or header of a slide to change the talk's author, date, organization or section, and to choose the slides they show on.
- Drag to resize in the editor: the line between two sides or columns, the side of a picture, video or QR code, and the bottom of a chart. In the file these are `{width=60%}` after a picture, `width="60%"` on a video, `:::columns 2 1`, and `ratio` for the image and text layout too.
- The editor also adds footnotes, citations and points that appear one by one, copies videos and reference files beside the deck, and has forms for the deck settings that were only in the file.
- Make your own layouts in the editor, like slide masters: place the title, texts, pictures, fixed words, a logo and colored boxes anywhere on the slide by dragging, and every slide with that layout follows. The layouts need no code (`[[areas]]` in `extension.toml`).
- In the editor, choosing another layout keeps everything on the slide, also when the layouts have different areas.
- Paste an outline, get slides: on the start page and under **New slide** in the editor. A line for each slide with its points below it, a list copied from Word, or Markdown headings all work.
- The editor adds pictures: drop them on the slide or into the text, paste them, or choose a file. They are kept in `img/` beside the deck.
- "•" bullets, typed or pasted from PowerPoint, become lists.
- The editor adds polls, charts and tables; cells can be pasted from a spreadsheet.
- Adding a slide in the editor shows a picture of each layout in the deck's look.
- The design page offers newer versions of installed themes and palettes, as `mdeck themes update` does.
- `mdeck new` starts with a title slide showing the talk's title, no longer fills in an author or organization, and its example words explain themselves.
- New example: a project update with figures, a chart and a poll.

### Fixed

- Fixed: a date in the deck settings without quotes, such as `date: 2026-05-12`, shows on the slides as written.
- Fixed: the editor's preview no longer jumps back to the slide before when you go to another one right after a change.
- Fixed: installing mdeck no longer reports `npm audit` warnings; the package that brought them in, `@preact/preset-vite`, is gone.
- Fixed: links in the guides and the README that led to a missing page.
- Fixed: with the presenter view and the audience window open, a slide with a question no longer stops showing answers in one of them because the next slide has questions, too.
- Fixed: in Safari, the preview in the editor no longer stays empty when the window changes its size while the editor loads.

## 3.18.5 — 2026-12-03

- Fixed: published decks served at `/d/<name>` are now sandboxed in an opaque origin via `Content-Security-Policy`, isolating uploaded HTML from the server's origin and APIs, and live room creation is rate-limited per address while presenters can reclaim unclaimed rooms.
- Fixed: `MDECK_SERVER_KEY` stays in the local dev server instead of being sent to the launch page, and the tunnel rejects oversized uploads with 413 at once, bounds open WebSocket peers, and shares poll results and rehearsal timing routes with paired devices.
- Fixed: headless Chrome cleanup no longer hangs when the browser exits on a signal, and `mdeck run` closes launched services on exit.
- Fixed: `--slide` and `--no-polls` builds now count slides after expanding `:::include`, empty `--slide` values are rejected with bounded ranges, and reference-style Markdown images and file links are embedded and rewritten like inline ones.
- Fixed: saving in `mdeck run` and `mdeck edit` no longer creates empty `.drawings.json` files on close, backs up the deck before writing generated slide ids, writes editor saves atomically, and waits for in-flight saves before flagging file-watcher conflicts.
- Fixed: multi-language decks infer their bibliography locale from the file name (`talk.de.md`) and share sibling-language themed SVGs, citations, and assets across language switches.
- Fixed: `CodeBlock` stays in sync when its props update and sanitizes code fence attributes, `ReaderView` outline items are keyboard-accessible and avoid loading the theme twice, and `WordCloud` throttles layout recalculation during rapid live votes.
- Fixed: `mdeck check` warns on unknown top-level YAML settings, the launch page includes bibliography diagnostics, `mdeck docs --build` accepts `-o`, `playground/slides.md` uses a valid built-in theme, `mdeck skill` writes native `SKILL.md` targets, and the GitHub Actions release and PR review workflows are hardened.

## 3.18.4 — 2026-11-23

- The ink toolbar stays on one line in narrower windows, such as an iPad held upright: its buttons get smaller with the window's width, down to 26 pixels, instead of wrapping onto a second line over the slide.
- A lifted laser trail fades away as a whole instead of retracting from its tail, and trails drawn in quick succession are one: a trail begun within 0.3 s of lifting the pen keeps the last one shown, and they fade together once the pen is lifted for longer, also on the projector. An arrow drawn in two strokes shows and goes as one. Trails that fade together are drawn as one path; on an iPad, Safari faded only the first of several.

## 3.18.3 — 2026-11-23

- Room to write, from the drawing toolbar (after an idea and a first version by @omuelken, #39 and #40). **Expand** shows the slide at two thirds of its size in the top left corner with room around it: the same slide from further away, so its drawings stay on it and what is written around it is its own ink. **Blank page** adds an empty page after the slide, and another after that; forward and back turn them like slides. Both are kept in the drawings file (`rooms`, and `pages` with a page's strokes under `<slide id>#<page id>`), all windows follow, and the reader and PDFs show them as pages after the slide. The overview of all slides (O) shows an expanded slide as it is on the stage and each blank page in a cell of its own after its slide; a click goes there (found and proposed by @omuelken).

## 3.18.2 — 2026-11-20

- The ink toolbar keeps its buttons in place: colours and sizes come first and stay there, dimmed, while the select tool, the laser or the eraser is in use (a tap on one goes back to the pen or highlighter), and the bin for a selection is always there, greyed out until something is selected.
- The ink toolbar's button that clears the slide is a page with a cross; the bin is only for deleting a selection.

## 3.18.1 — 2026-11-15

- Fixed: `mdeck publish` published only one language of a deck in several languages (`talk.en.md` beside `talk.de.md`), as `/d/talk-en`. It now publishes them as one deck under the name the files share (`/d/talk`): the reader view opens in the language of the reader's browser when the deck has it, offers the others in its top bar and stays on the slide when the language changes; `?lang=de` in the link opens one of them. A picture several languages show is in the file once. `mdeck send` and `mdeck build` still make one language.

## 3.18.0 — 2026-11-13

- `hidden: true` in a slide's settings leaves the slide out of the talk: the deck, the presenter view, the reader and PDFs skip it, and the page numbers count without it; it stays in the file and in the editor. The eye beside a slide in the editor's slide list hides it or shows it again. A built file, a file from `mdeck send` and a PDF keep nothing of a hidden slide: not its words, pictures, drawings or answers.
- Fixed: strokes moved with the lasso on a paired iPad stayed in their old place in the audience window, when the move was larger than the stage room takes in one request (one line of handwriting could be). Live ink now goes in requests of at most 60 KB, and a stage room takes up to 256 KB. The audience window also follows the saved drawings while `mdeck run` runs, so a change it missed live is put right with the next save.

## 3.17.2 — 2026-11-11

- The editor's slide list reorders by drag and drop: drag a slide to its new place; a line shows where it lands. ⌘Z undoes the move.

## 3.17.1 — 2026-10-30

- Fixed: a stroke moved a little when the pen lifted, most visibly in handwriting on an iPad; the saved stroke was simplified and rounded, and drew differently from the one just drawn. Strokes now keep every point, to a tenth of a pixel.
- A stroke keeps only points at least 0.3 pixels apart, already while it is drawn: a slow mouse or pencil no longer fills the drawings file with points at the same spot, and long strokes stay within what can be saved and sent to other screens.

## 3.17.0 — 2026-10-28

- Fixed (#34): inline maths next to other characters, such as `$x$-Achse`, `$(1,0)$;` or `($120^\circ$)`, stayed raw text without a word, and its stray `$` spoiled formulas beside it. A formula is now found wherever `$…$` closes on its line; it does not close before a digit, so `$5 and $10` stay prices, and `\$` is a dollar sign. This also holds for the questions and options of polls.
- `mdeck check` warns about maths that would not show, in the slides and in `:::notes`: a formula KaTeX cannot read and a `$` that starts no formula, with the line.
- `mdeck publish talk.md` puts the deck on your own server and prints its link, `https://your.host/d/talk`: the reader view in one file, without speaker notes (`--notes` keeps them, `--no-polls` leaves out poll slides), published under a name that is taken, it is refused until `--replace` says to overwrite it; `--remove` takes it down. The server needs `mdeck server --decks <folder>` and its `MDECK_SERVER_KEY`, which publishing also needs; opening a deck needs only the link. Decks stay on disk, up to 64 MB each.
- `mdeck publish` checks for a taken name before it builds, warns when the server address is not `https://`, and `--name <name> --remove` takes a deck down without its slides file. A name with accents is written without them. The server claims a new name atomically, answers an oversize upload with 413, and survives a deck removed while it lists them.
- Fixed: with `mdeck run --server`, an iPad stayed black when the deck used a theme installed in `~/.mdeck/extensions`; the laptop did not share files in a dot directory, not even the theme's stylesheet. Other dot paths (`.env`, `.git`) stay private.
- A deck's own copy of a theme or palette installed for every deck warns only when its files differ, and names both versions; an identical copy no longer fails `mdeck check --strict`.
- Fixed: with `mdeck run --server`, the picture of a `<pinpoint>` could not reach the phones from a paired iPad.
- `<pinpoint answer="…">` takes rectangles and polygons as well as a circle, and several shapes at once: `answer="rect 300 180 240 120"`, `answer="poly 300 180 540 200 480 360"`, `answer="circle 412 230 40 | rect 100 80 60 60"`. A tap in any of them is right; pixels are the default, `%` on every number of a shape gives percent. A single circle works as before. A standalone `mdeck server` needs this version to show the phones the shapes; an older one shows them the picture without the area drawn.
- `mdeck server` has a page at `/`: its version, the `server:` line for a deck, a field for a join code and, with the key typed in, a status view of its rooms, connections and memory (never the answers). `/status` gives the same as JSON to whoever sends the key, `/health` answers `ok` for monitors, and the server says where they are when it starts.
- `mdeck server --check https://rooms.example.org` tests a running server from outside: that it answers, its version, CORS, that live updates are not held back and that WebSocket upgrades pass, with the nginx setting to change when one does not; with `MDECK_SERVER_KEY` it opens a presenter connection too.
- `mdeck server` warns when its `MDECK_SERVER_KEY` is easy to guess (under 16 characters, or a few characters repeated) and says how to make a random one; it still starts. After 30 wrong keys in a minute from one address, the server refuses that address for the rest of the minute, also with the right key; before, only `/status` limited wrong keys. The docs make the key with `openssl rand -hex 24` instead of suggesting a word.

## 3.16.1 — 2026-10-27

- Fixed: an iPad that opened the presenter view without pairing showed "connected" but steered nothing, without a word; it says "Not paired" now, and a device whose token has gone says "No longer paired" as before.
- Fixed: a refusal to steer the projector lasted until the page was reloaded; the page asks again when it is shown again, reconnects, or another tab pairs the device, and then says where it is.

## 3.16.0 — 2026-10-25

- New activity `<pinpoint>`: phones show a picture and send where people tapped. The slide shows every tap as a dot on the picture; `answer="62% 31% 8%"` (or pixels, `answer="412 230 40"`) is the circle the tick draws, counting the taps inside it and telling each phone whether it hit. The presenter's screen sends the phones the picture through the room server, made smaller (at most 1000 px and 190 KB); the server keeps it in memory only while the `<pinpoint>` is on screen, and needs this version.

## 3.15.0 — 2026-10-17

- A deck can bring a second logo for dark slides: `logo-dark: ./img/logo-white.png` in `meta` is shown as it is on dark slides, instead of the inverted `logo`.
- `mdeck migrate` is gone: it updated decks from before 2.0. A deck or extension that still uses the old names is told what to change.
- `mdeck snapshot` takes `--no-drawings` and `--no-results`, as build, send and pdf do.
- The **?** button that lists the keys is in the presenter view's iPad layout too.
- Fixed: with a phone clicker paired, the presenter view kept warning "Phones follow another screen" although both showed the same slide; it warns only when the phones show something else.
- Fixed: on a phone, the clicker's top bar overlapped the timer and pushed the settings menu off the screen; freeze (Z) sits in the menu's "During the talk" row there.
- Fixed: a presenter view button that was switched on and off again (draw, black screen, notes, …) kept a light frame; its grey border comes back now.
- Fixed: after the laptop changed networks, join codes and QR codes on the slides and in the presenter view's connections panel kept the old address until a reload; they are read again when the window comes back.
- The editor's **Present** button opens the presenter view of the `mdeck run` that started the editor, with its audience window and phones, and says so.
- The editing guide lists ⌘Y for redo and ← → and PgUp/PgDn for moving between slides.
- Third- and fourth-level headings and a rule (`***`) are set in the theme's type in every theme; before, neue, minimal, academic and glass showed them in the browser's own sizes.
- Fixed: code in a split slide's columns was only smaller in the plain theme; it is in every theme now, in both columns, and a code block's output takes the theme's code size.
- With `show.organization: all` the logo appears on every slide, in the header's line, as the name does; by default it stays on the title slide.
- The appearance pages say that a logo is inverted on dark slides and how a palette keeps it as it is (`"--logo-filter" = "none"` in `[dark]`).
- Fixed: closing the editor tab right after typing could lose the last change; the final save now outlives the page.
- Fixed: a change saved in a second editor tab, or with **Use in my deck** on the design page, was not shown in the first tab, and **Keep my edits** there could overwrite it.
- Fixed: when a save failed, the editor retried every 400 ms with the message flickering; it waits longer each time, keeps the message on show and has **Try again**.
- Fixed: moving or deleting the slide file reloaded the editor into "Could not load the deck"; it keeps your text and saves again once the file is back, and the error page has **Try again**.
- Deck width and height, and a slide's chapter number, are written when you finish typing them, not after each digit; the design page no longer reloads its preview while the theme or palette you are editing is saved.
- The design page uses the editor's status wording; Escape closes its New theme/palette dialog; a theme or palette that does not validate is answered with 400, not 500.
- Fixed: in a lecture hall behind one network address, most answers after the first thirty in ten seconds were refused; phones are limited one by one now.
- Fixed: **Reset** on a poll did not reach the phones, which kept showing their old choice; a phone also forgets its choice after twelve hours, so the same talk given later starts fresh.
- Fixed: a poll server that restarted while a poll was on screen took that poll's answers out of `my-talk.results.json`, and a closed poll could take new answers after the restart.
- Fixed: `mdeck run --server` gave up for good when the web server in front of the room server answered 502 while it restarted; it tries again now, and notices a connection that died while the laptop slept.
- Fixed: a bad answer from the presenter's computer could stop `mdeck server`; a full room server answers a new stream with a proper error and frees rooms nobody has spoken in.
- Phones' random ids no longer appear on the slides' answer stream; "12 of 31 answered" counts the phones that can answer, not laptops following the slides.
- The phones' answer page reads right to left for a deck in Arabic, Farsi or Hebrew, and keeps text typed into a question or word cloud while the poll is locked or the slide changes.
- Fixed: switching the language (L) in the middle of a slide hid the points already shown.
- The presenter view's keys (T, H, L, N, F, Escape) work after a click on the slide too; Home goes to the first slide and End to the last.
- Fixed: the time left on a slide without its own time could read a second more than the time it had.
- Fixed: after a reload of the presenter view, the audience window ignored its slide changes or went back to the first slide.
- Fixed: the hotspot numbers sat in the wrong place after the window was resized with the overview open.
- A key or a click in a frozen audience window lets it follow again, where the presenter went on to, should the presenter view have closed.
- **I** (hide drawings) reaches every screen, as B does; drawing starts with the pen on a computer, and with the laser pointer on a touch screen only; the highlighter brightens the text under it on dark slides instead of muddying it.
- The deck window's control-bar tooltips use the deck's language.
- Fixed: undoing the first drawing on a slide, the one that gave it its `id:`, was not saved; the stroke came back after a reload and in PDFs, and redo failed.
- Fixed: a drawing the server could not save disappeared without a word; a short notice over the slide says so now, and with `mdeck run` a batch refused part-way no longer leaves the earlier strokes unwritten.
- A deck in several languages shows its drawings in every language, and strokes drawn in another language are saved with the slide at the same place; the drawings file stays with the file `mdeck run` was started with.
- Fixed: Ctrl+C right after a stroke or an answer could lose it; `mdeck run` writes drawings and answers before it stops, also with `--server`.
- Fixed: on an iPad that lost its Wi-Fi, saving drawings retried without pause; it waits longer after each failed attempt now. `mdeck run` refuses malformed or oversized drawing changes with 400 instead of failing.
- Fixed: `mdeck check --render` reported a chart's labels as cut off at the edge on every bar chart.
- Fixed: a deck file starting with a byte order mark lost its settings, which became the first slide's text.
- Fixed: citation locators written out (`page 12`, `chapter 3`, `sections 2-3`) were read as `p. age 12`.
- Pictures in `poster`, `srcset` and `url(…)` in a `style`, and links to files beside the deck, are checked, copied by builds and embedded by `--single-file`; `mdeck check` warns when an included file's picture lies outside the deck's folder, names the line where a missing picture is written, and warns of `:::notes` inside another block.
- `mdeck build -o dist/` writes `dist/index.html`; `mdeck check <folder>`, a missing deck named to `list` or `starter`, an unknown command and an unknown layout say what is wrong (the last lists the layouts); `--port` on a busy port says so instead of a stack trace.
- `mdeck new` no longer sets a logo that does not exist, and Ctrl+D ends it cleanly; `mdeck --help` lists `migrate`; `mdeck results` refuses `--summary --json` and a `.csv` file with `--json`.
- A deck's `time:` may be `1h`, `1h30` or `1h30m`; the presenter view tells a poll server apart by its patch version too.
- Fixed: on a right-to-left slide, chart labels anchored at an axis landed on the wrong side.
- Fixed: on a phone, the reader's top bar ran off the screen; the buttons show their icons alone.
- A line chart with dates across puts its ticks on years, quarters, months or days, as a scatter chart does; a row without a number or date across is left out and the line joins.
- Fixed: a column with no values could become the row labels; it is left out, and `mdeck check` names it.
- A bar chart's `max` ends the axis exactly there; a taller bar is cut off at the top, and `mdeck check` warns; a chart with many bars labels every second or third, and `mdeck check` warns past 20 bars.
- Fixed: `mdeck check` reported `<data>` problems at the wrong line in a deck that also used HTML's `<data value>`.
- `live` on a code block that is not JavaScript or Python shows no Run button; `<videoplayer url>` takes YouTube Shorts, embed and live links.
- Fixed: a full-bleed-image slide without a picture had a white title on white in dark mode; its text is light on a dark ground in every theme.
- Fixed: in the plain theme, a list item with bold words in its middle was set as a title with a description; only an item that begins in bold is.
- Fixed: on a neue focus slide, code colours, the third accent and the logo did not follow the inverted colours.
- Fixed: a paragraph of drawings (inline SVG) did not shrink to its room and ran over what followed.
- Fixed: the reader did not fit code blocks to their place, the glass theme's light kept drifting in Read mode, and polls showed their live dot and controls there.
- `stat` writes its figures as the deck's language does; the image-text layout's placeholder is in the deck's language.
- Bars always start at 0: a bar chart's `min` above 0 is ignored, and `mdeck check` warns of it (to start an axis higher, use `show="line"`).
- A line chart's `min` and `max` start and end its axis exactly there; lines beyond are cut off at the edge.
- Line and scatter charts with dates across put their ticks on years, quarters, months or days, labelled in the deck's language.
- A line or scatter row without a number or date in `x` is left out, and `mdeck check` names it; before, it was drawn at the edge.
- HTML's own `<data value="…">` is left as HTML, not read as a dataview.
- `<data src="…"></data>`, with nothing between the tags, shows the file; `show=""` shows the table.
- A `<data>` tag's `class`, `style`, `id` and `data-hotspot` go to its figure.
- A `y` column with no values says so, instead of naming an empty cell.
- A `<data>` table without `y` shows every column, text columns too; before, it left out those that were neither the row labels nor numbers.
- In `<data>`, a comma in a number is always its decimal comma, and numbers have no thousands separators: `7,1` and `7.1` are the same in every file and deck, whatever its language or separator.
- **Z** (freeze) in the presenter view, or its snowflake button, freezes the slide the audience sees: the audience window and the phones keep it while you go on.

## 3.14.0 — 2026-10-14

- On an iPad without full screen, the presenter view fits the part of the window Safari shows.
- Fixed: two quick language switches (L, L) could leave a slide's components in the earlier language and stop the windows updating.
- An iPad that is no longer paired, after a restart of `mdeck run` or **Unpair**, says so over the slide and in its connections panel.
- Fixed: after a restart of `mdeck run`, a newly opened presenter view sent the projector back to the first slide.
- Fixed (since 3.13.0): opening or reloading the presenter view on an iPad sent the laptop back to the first slide after 15 s on one slide.
- Fixed: after the laptop changed networks during `mdeck run --network`, pairing codes and join links led to its old address; the pairing panel names the address now.
- A bin beside a selection of strokes deletes it; on an iPad a stroke tapped with a finger can be deleted without opening the folded toolbar.
- On an iPad the presenter view starts with the drawing toolbar open, in its strip below the slide.
- On an iPad, the presenter view's bar and the open drawing toolbar no longer cover the slide.
- `mdeck --help` lists the commands, one line each; `mdeck <command> --help` shows a command's options. The help no longer suggests `npm link`.
- The launch page asks before dropping answers or drawings; dropped answers are gone for good, while the drawings file as it was at the start of the session stays in `.mdeck-backups/`.
- Fixed: the join code shown with **J** on a paired iPad did not show in the laptop's audience window or on phones following the talk.
- Fixed: two things circled with the laser one after the other were briefly joined by a line on the screen they were drawn on.

## 3.13.0 — 2026-10-13

- The slide-writing skill says what to try when nothing fits, and never to put scripts or styles in slides. The layout manifest and `mdeck/layout` are marked experimental; themes, palettes and `mdeck/component` are stable.
- Data on slides: `<data>` shows a table of numbers (CSV in the tag or a file beside the deck) as a table, chart, key figures or heatmap in the palette's colours.
- Ways to show data are a new kind of extension, `dataview`, with helpers from `mdeck/dataview`; `mdeck list dataviews` lists them.
- The launch page can drop kept answers and, in a new **Drawings** section, drawings per slide or all at once, with a backup in `.mdeck-backups/`; its header lists the deck's languages.
- Fixed: a new presenter view said "Phones follow another screen" after an earlier talk on the same server. Update your poll server for this one.
- The default reactions leave out 🐢; a deck can still list it in `reactions:`.

## 3.12.1 — 2026-10-12

- Fixed: on an iPhone the reaction buttons sat behind Safari's bar. Update your poll server for this one.
- `mdeck --version` (or `-v`) shows which mdeck this is.
- Fixed: with polls on your own server, the presenter view counted no phones.
- Shorter status lines in the presenter view.

## 3.12.0 — 2026-10-12

- In a word cloud each phone counts with one word: a new word replaces its earlier one.
- The poll server reports its version (`/info`), and the presenter view warns when your server runs an older mdeck than your computer.
- With `MDECK_SERVER` and `MDECK_SERVER_KEY` set, `mdeck run` uses your server without `--server` when it answers; `--no-server` leaves it out.
- The presenter view is redesigned: one toolbar of icons under the slide, **This slide** for the slide's own controls, and theme, palette, language and layout in the settings.
- A phone can be a clicker (**Phone clicker** in the presenter view's connections). Pairing moved from the launch page into the presenter view.
- Questions no longer show their own QR code; **J** shows the join code instead. `qr` still adds one, and `qr="false"` is no longer needed.
- **J** shows the join code large over the slide on every screen. The join link and session code moved from the launch page into the presenter view's connections.
- Components can add buttons to the toolbar and the clicker with `data-presenter-control`.
- The laser has a laser-pointer icon, and the presenter view shows mdeck's icon in its tab.
- **B** blacks out the audience's screens, phones included; **B** again, the next key or a click brings the slide back. A clicker's blank button works too.
- **O** shows every slide in a grid to jump to one; in the presenter view the audience keeps its slide until one is picked.
- Reactions: with `reactions: true`, phones get a row of emoji buttons whose taps show in the presenter view, never on the projector.
- The launch page saves a talk's answers as CSV, summary CSV or JSON. `mdeck results` has new columns (`slide,room,kind,question,phone,at,answer`) and takes `--summary` and `--json`.

- `<bibliography keys="smith2020 doe2019" />` lists only these works.
- A deck can include other decks: `:::include ./lectures/02-graphs.md` stands for that file's slides (`slides=3-7` keeps some), with their references, components, times and drawings.
- The number keys are for hotspots only and no longer jump to slides 1–10; type a number into the presenter view's slide number instead.
- **?** shows the keys that work at that moment, over the slide, in the presenter view and a deck window.

## 3.11.0 — 2026-10-12

- Time your talk with `time:` per slide and for the deck; the presenter view counts down. `mdeck rehearse` (or **Rehearse**) times each slide and saves the times into the deck.
- Under `mdeck run`, the presenter view has a button back to the launch page.
- The presenter view's timer reads the clock, so it no longer falls behind and survives a reload. **T** starts and pauses it.
- mdeck's own words come in Arabic too (`lang: ar` or `talk.ar.md`).
- Fixed on right-to-left slides: text in palette-coloured drawings ran out of its box, and Latin-script citations were jumbled next to Arabic text.
- The tour comes in English, German and Arabic (`examples/showcase/slides.en.md`, `.de.md`, `.ar.md`); the poll and citations examples are gone.
- Fixed: on a slide with several `:::slot` areas, a code block in one turned the following areas into code.
- Deck components can share state across slides and windows with `useShared` and `useView` from `mdeck/component`, the first stable API for components.
- Palette-coloured SVG drawings build up by numbered steps (`data-step="1"`, `"2"` …); `data-hotspot` makes a part a hotspot.
- Fixed: a drawing on two slides lost its arrowheads, gradients and `<use>` copies on the second.
- `mdeck check` checks the deck's SVG drawings for missing fallbacks, fixed colours, leaking styles and mixed steps.
- The slide-writing skill draws diagrams as SVG in the palette's colours, built up step by step.
- A deck shared in part (`--slide`, `--no-polls`) keeps its slides' planned time as its `time:`.
- Fixed: a YouTube video in `<videoplayer>` was "unavailable" on a device that opened the deck through a server, such as a paired iPad.
- Fixed: in a deck with polls, slide changes in the presenter view were slow on an iPad with a large deck.
- `--slide 3,5-7` for `mdeck send`, `mdeck build` and `mdeck pdf` keeps only these slides. A `<style>` on a left-out slide moves to the first slide kept.
- Fixed: a stroke or laser trail drawn on a paired iPad could stop short in the audience window.
- Ink and the laser from a paired iPad reach the audience window sooner: about 60 ms instead of 100 to 150 ms.
- The laser's trail stays on every screen while the pen is down, and retracts when lifted.
- The presenter view's slide number is a field: type a number and press Enter to jump there.

## 3.10.1 — 2026-10-11

- Theme settings can be text (`type = "text"`), such as Terminal's prompt; mdeck quotes them for the stylesheet.

## 3.10.0 — 2026-10-11

- Glass has a `motion` setting: `motion: 0` holds its light still. The theme authors' guide names the shared settings `motion` and `texture`.

## 3.9.0 — 2026-10-11

- Theme parameters can declare a `type` (`size`, `number`, `switch`, `choice`, `font`), shown as fitting controls and checked by `mdeck check`. A theme that uses `type` needs this version of mdeck.

## 3.8.0 — 2026-10-11

- Hotspots: with `hotspots: auto` or `marked`, the presenter view numbers a slide's parts and **1**–**9** zoom into one on every screen. **H** toggles them during the talk.
- A talk in several languages is one file per language (`talk.en.md`, `talk.de.md`); the presenter view switches between them with **L**.
- Decks in right-to-left languages (`lang: fa`, `ar`, `he` …) run slides and notes right to left in every theme.
- The presenter view calls the light and dark switch **Mode**.
- The presenter view's next-slide preview keeps the language shown after the last slide or a reload.
- The presenter view shows a palette as a chip of its background and two accents, as the theme gallery does.

## 3.7.1 — 2026-10-09

- A video file in `<videoplayer>` follows the presenter view: play, pause and jumps carry to the audience window, which plays the sound. Online videos do not.

## 3.7.0 — 2026-10-09

- Palettes have a third accent, `--accent-3`, for attention. Palettes without it get an amber, and `mdeck palettes update` updates installed ones.
- Callouts take their colours from the palette; the `--callout-note` … `--callout-caution` colours are gone.

## 3.6.2 — 2026-10-09

- The docs home page and the README start with what mdeck does, with a picture per feature; the docs' example deck is a short tour.
- An embedded deck (`?embedded=1`) shows its control bar with `?controls=1`.
- The reader view has a **Drawings** button to hide or show drawings; files from `mdeck send` open there.

## 3.6.1 — 2026-10-09

- `mdeck snapshot --sheet` saves one picture of all slides in a grid (`my-talk-sheet.png`).
- Fixed: pictures and PDFs could show a slide in its fallback font; mdeck now waits for the theme's fonts.

## 3.6.0 — 2026-10-09

- A theme can say what it suits and how to write for it (`[guide]` in `extension.toml`), shown by `mdeck list` and `mdeck themes search`. A theme with a guide needs this version.

## 3.5.0 — 2026-10-09

- Six built-in themes: `neue` (default), `academic`, `minimal`, and new `plain`, `work` and `glass`. `aurora` and `neon` moved to the theme repository: run `mdeck themes install aurora`.
- Tags are found the same way everywhere mdeck looks for them; a `>` in a quoted value no longer cuts a tag short.
- Fixed: a bar inside `code`, a link or a picture in a poll's options split the option in two.
- A poll's options may be a list inside the tag, with `- [x]` marking right answers.
- Fixed: text after a self-closing activity such as `<poll … />` went missing from the slide.

## 3.4.0 — 2026-10-08

- What follows a list has room above it in every theme.
- Fixed: a bullet list inside a numbered list took numbers too and shifted the numbering after it.
- A nested list has room above it instead of sitting against its item.
- Links take the palette's accent colour, and each theme styles `> quotations` its own way.
- The sample deck for `mdeck design`, the gallery and the theme checks adds a link, quotation, nested list and citations.
- Poll questions and options, and every activity's `question`, may use Markdown and `$…$` maths. An older `mdeck server` shows the source text.
- Fixed: the phones' answer page showed "null" below the question when there was no follow link.
- Every activity has a lock button that closes it to further answers.
- Showing a poll's right answer also tells each phone whether its vote was right; lock, results and answer state are kept on the server.
- Polls, scales and numbers count "12 of 31 answered" while phones are connected.
- `multiple` allows several options per phone; `buttons="letters"` (or `"numbers"`) labels the options.
- New activity `<numeric>`: phones type a number; `answer` and `tolerance` mark the right ones.
- A talk's answers are kept anonymously in `<slides>.results.json`; exports show them (`--no-results` leaves them out), and `mdeck results` prints them as CSV.
- Fixed: a `>` or `<` in an activity's attributes cut its tag short. Pictures in a tag's attributes are now copied into folder builds.

## 3.3.0 — 2026-10-08

- Citations and references: `bibliography: refs.bib` and Pandoc-style citations (`[@smith2020, p. 12]`); slides list the works they cite, `<bibliography />` all of them.
- `mdeck check --render` checks the deck in Chrome for overflow, unreadable text and page errors. `mdeck snapshot` saves slides as PNG files.
- New view `?view=follow`: the audience follows the talk on their own devices, never ahead of the presenter. `<qrcode follow />` shows its link.
- Fixed: a web video in `<videoplayer>`'s click mode kept playing, with sound, after leaving its slide.
- Straight lines snap to 15° steps when within 4° of one.
- Polls have an eye button to show or hide results; `results="hidden"` starts hidden.
- `--no-polls` leaves slides with polls, questions or join codes out of `mdeck send`, `mdeck build --reader` and `mdeck pdf`.

## 3.2.0 — 2026-10-07

- A paragraph of only pictures fits below the heading in every theme, with several pictures side by side (class `pictures`).
- Tables have room below them in every theme.
- `mdeck themes build` renders an icon for each theme (`icon` in `catalogue.json` and `looks.json`).

## 3.1.0 — 2026-10-07

- Packs are gone: themes and palettes are installed one by one (`mdeck themes install duet`, `mdeck palettes install solarized`).
- A theme or palette carries its version, author, licence and minimum mdeck in `extension.toml`; `pack.toml` is gone.
- The theme repository has a folder per theme and palette and serves `catalogue.json`, which mdeck 3.0 cannot read.
- The palette `candy` works with every theme; `pop` takes its pastel fills from the palette (`--pop-fill-1` …).
- The palettes `graphite` and `ember` are gone from the theme repository; a deck naming one is told what to use instead.
- A deck naming a theme or palette removed in 3.0 is told the install command, such as `mdeck themes install duet`.
- Tests run with an empty `MDECK_HOME`, so installed extensions do not affect them.

## 3.0.0 — 2026-10-07

- Every theme and palette comes in a pack, the built-in ones too, which can now be removed (`mdeck themes remove aurora`) and installed again offline.
- `mdeck themes install <pack>` installs for every deck by default; `--local` installs beside the deck. Packs can require other packs.
- `mdeck check` no longer warns about themes installed for every deck.
- The themes `duet`, `editorial`, `fhnw`, `terminal` and `sketch` and the palettes `ember`, `forest` (as `earth`) and `graphite` moved to the theme repository; install them with e.g. `mdeck themes install duet`.
- New theme `minimal`, in system fonts, with the new palette `paper`.
- An SVG data URL using theme colours is drawn inline, and takes the layout's space like a photo.
- The launch page of `mdeck run` has a Theme editor tile.
- The examples use built-in themes.

## 2.3.0 — 2026-10-07

- mdeck moved to GitHub and npmjs.com: install with `npm install -g mdeck`, remove the old package with `npm uninstall -g @tilman.schieber/mdeck`. Docs: <https://gh.tschieber.de/mdeck/>.
- New `mdeck themes`: search, install, update and remove packs from the theme repository (<https://github.com/tilman-schieber/mdeck-themes>).
- Extensions installed for every deck are found by every deck; a deck's own one with the same id wins. `mdeck check` warns about such use.
- `mdeck themes build <packs> -o <out> --check` builds and checks the theme repository; the theme check moved to `src/build/themeCheck.js`.
- The `write-slides` skill looks in the theme repository before making a theme from scratch.
- New `mdeck design [slides.md | folder]` for looking at and fine-tuning themes and palettes, replacing the editor's second mode.
- The design page lists the deck's own looks first and copies built-ins with **Copy to customise**. Layouts are no longer edited in the browser.
- Editor: the deck's look is chosen in the Deck tab; **Customise theme** and **Customise palette** open the design page.
- The `write-slides` skill also makes themes and palettes as extensions beside the deck.
- `npm run test:themes` and the design page use the same sample deck (`src/editor/sampleDeck.js`).

## 2.2.0 — 2026-10-07

- Lecture blocks (theorems, definitions, proofs …) look distinct in every theme.
- `npm run test:themes` (also in CI) checks every theme, light and dark, for overflow, unreadable text and page errors.
- Callout titles are readable on light and dark slides.
- Fixed: terminal's chapter slide with a picture was cut off at the bottom; sketch's sticky notes are more compact.
- Chapter slides say "Kapitel" in German decks; layouts get the deck's words with `t` from `mdeck/layout`.
- Fixed: callout titles were English in decks with a regional language code such as `lang: de-CH`.
- `mdeck check` warns about an unknown callout type such as `::: warnign` and suggests the nearest.
- Editor: the deck's palette is chosen from a list showing each palette's colours; light or dark is a sun/moon switch.
- Editor: palettes, themes and layouts are tabs; one look is tried at a time and applied with "Use for this deck".
- The presenter view shows the theme, palette and light/dark row by default, and can fold it into a button.
- The reader view keeps the sender's theme and palette, offering only light or dark. The labels `reader.look`, `reader.theme`, `reader.colors`, `reader.themeColors`, `reader.resetLook`, `reader.resetLookHint` and `reader.senderLook` are gone.
- New theme `academic`, for lectures, with the palette `nordic`.
- New theme `sketch`, a sketchbook, with the palette `pastel`.
- New palette `pastel`, in the style of Catppuccin.
- New callout types for lectures: `definition`, `theorem`, `lemma`, `corollary`, `proof`, `example` and `remark`.
- Questions in PDFs, sent files and builds without a poll server say "Answered live during the talk" instead of showing empty results.
- Fixed: SVG pictures referenced only in speaker notes are left out of exports without notes.
- Fixed: with three or more presenter and audience windows, a late change could take a window back.
- The "Change the look" guide shows every theme in every palette, light and dark.
- SVG pictures can use the palette's colours (`var(--accent)` …) and follow theme, palette and light or dark.
- Fixed: on duet's title slide, emphasis in the subtitle disappeared.
- Fixed: picture paths inside code examples were replaced by embedded pictures in PDFs and single-file outputs.
- Fixed: the editorial theme showed two dashes before a statement slide's attribution.
- The guides start from handing your material to an AI assistant; the `write-slides` skill works from source material.
- The browser editor is no longer marked experimental.
- The examples are reworked, each with a different theme; the FHNW example is removed.

## 2.1.0 — 2026-10-06

- Aurora: code blocks no longer have a line of light along their top edge.
- The terminal theme is redesigned as a terminal session, with the new default palette `phosphor`.
- Aurora: a title slide's image shows on the right at full height instead of as a banner.
- Output of run code stays on the slide: the code shrinks and scrolls to make room.
- Fixed: Python code importing a Pyodide package (`numpy`, `pandas` …) failed with `ModuleNotFoundError`.
- The duet theme is redesigned as two voices in its two accents; its default palette is now `cobalt` instead of `neon`, and that palette's second accent is a vivid orange.
- The neue theme is redesigned in a Swiss style, with the default palette `swiss`.
- PDFs, `mdeck send` files and `--single-file` builds embed the theme's fonts, cached in `~/.cache/mdeck/fonts` (`MDECK_CACHE_DIR`).
- The aurora theme is redesigned as northern lights.
- The editorial theme is redesigned as a magazine spread. Themes get the chapter number as `--chapter-number`.
- Drawings follow light and dark: pen colours lighten on dark slides, and black becomes "Text colour".
- Fixed: in the presenter view on a touch screen, the draw button could stay off although drawing had started.
- Chapter numbers show without a leading zero: `number: 2` shows 2 (write `"02"` for the old look).
- Code too tall for its place first gets smaller type, down to 22 px, before it scrolls.
- The presenter view and the reader view switch light and dark with sun and moon icons.
- Code taller than its place scrolls instead of running under the heading; a slide still too full is marked `data-overflow`.
- Colours come only from palettes: nine new palettes, each light and dark (`appearance: light` or `dark`), and each theme names a default.
- Removed: `accent` and `accent2` in decks, colour fields and theme colour parameters, and the palettes `paper`, `sage`, `mono`, `dark-slate`, `dark-ember`, `dark-neon` and `dark-mono`. `mdeck check` names replacements.
- Extension format: palettes have `[light]` and `[dark]` tables; themes name a default `palette`, set `appearance` instead of `dark`, and set no colours in `[tokens]`.
- Fingers operate the deck while drawing; pencil and mouse draw. Fingers draw only with the toolbar's hand button.
- The laser pointer replaces the fading marker; it shows live on other screens and is never saved.
- Select strokes with a loop or a tap, drag to move them, and Delete to remove them.
- Holding the pen still for half a second turns a stroke into a straight line, with handles at its ends.
- The highlighter has its own colours and remembers its colour and size; its strokes sit below the pen's.
- The drawing toolbar folds into one button in the bottom right corner.
- Drawing starts with the laser pointer, and is on at once on an iPad. While drawing, the page no longer pans or bounces.
- Zoom into a slide with two fingers or Ctrl + scroll; other screens show the same part, and **1:1** shows the whole slide.
- `<poll answer="…">`: a tick button outlines the right answer in green on every screen. **Reset** is always shown.
- With a standalone server and `MDECK_SERVER_KEY`, `mdeck run` keeps the stage room on the local network; only polls and phones use the server.
- Finished strokes reach the point where the pen lifted, and strokes trail the pen less.
- Fixed: after a slide got its id with its first drawing, other windows showed only that first stroke.
- Fixed: a live stroke could stay on every slide in a window that was hidden while it ended.

## 2.0.1 — 2026-10-06

- The split layout's shared heading is styled like other slide headings.
- A numbered list right after a bullet list (or the other way round) gets the usual space.
- The examples use `:::meta` settings and named `:::slot` sides; the showcase is now a feature tour.
- The drawing guide names the buttons as they now look.
- The drawing toolbar fits on one line: arrows and white are gone, amber becomes **Accent**, and the stop button is an ×.
- The full-screen button shows whether it enters or leaves full screen, and works on older iPad Safari.
- Polls and other questions have room above their answer count.
- A presenter or audience window could be pulled back to an earlier slide when both were used quickly; positions are now ordered.
- Chrome gets a time limit per step instead of per run, so long decks and checks no longer time out.

## 2.0.0 — 2026-10-05

A cleaner interface, and presenting from an iPad on any network. Commands, options, settings and files are renamed; every old name stops with a message naming its replacement.

### Presenting from an iPad on any network

`mdeck run --server` presents from an iPad on any network through your own `mdeck server`, without opening a port or hosting the deck. The server needs this version, a key (`MDECK_SERVER_KEY`) and WebSocket forwarding.

### Breaking changes

Commands:

| Before | Now |
|---|---|
| `mdeck dev`, `mdeck present` | `mdeck run`, which always opens the launch page |
| `mdeck live` | `mdeck server` |
| `mdeck build --share --self-contained -o f.html` | `mdeck send` |
| `mdeck build --share` | `mdeck build --reader` |
| `mdeck build --with-notes`, `--no-pdf` | `mdeck send --notes`, `--no-pdf` |
| `mdeck build --self-contained`, `-S` | `mdeck build --single-file` |
| `mdeck build --presenter-launchers` | `mdeck build --launchers` |
| `mdeck build --pdf`, `--inline-images`, `-I` | removed; use `mdeck pdf` and `--single-file` |
| `mdeck run --host` | `mdeck run --network` |
| `mdeck templates`, `mdeck extensions` | `mdeck list [layouts\|themes\|palettes]` and `mdeck starter <layout>` |
| `--no-ink` | `--no-drawings` |
| `npm run dev`, `npm run present` | `npm start` |

Commands that take `slides.md` use the one in the current folder when you leave it out, and `mdeck preview` takes a folder.

Deck settings:

| Before | Now |
|---|---|
| `design` | `theme` |
| `institution`, `authorDate`, `pageNumbers`, `sections` | `show.organization`, `show.author`, `show.numbers`, `show.sections` |
| `share.themes`, `share.notes` | `reader.themes`, `reader.notes` |
| `live.server`, `live.id`, `live.code` | `server`, `session.id`, `session.code` |
| slide `note:` and `notes:` | removed; write a `:::notes` block |

Names in files, addresses and code:

| Before | Now |
|---|---|
| `<deck>.ink.json` | `<deck>.drawings.json` (use `mdeck migrate`; run and exports report a leftover) |
| `?view=share`, `?v=d`, `?v=s`, `?v=p`, `?v=a` | `?view=reader`; the short forms are gone |
| `MDECK_LIVE_KEY`, `?livekey=` | `MDECK_SERVER_KEY`, `?serverkey=` |
| `kind = "template"` in `extension.toml` | `kind = "layout"` |
| `import … from 'mdeck/template-api'` | `'mdeck/layout'` |
| `examples/custom-templates` | `examples/custom-layouts` |

`mdeck migrate [slides.md] --dry-run` previews the updates to a deck, its extensions and its drawings file; `mdeck check` reports old settings with their replacements.

### Also new

- `mdeck build --reader` makes a hosted reader folder without speaker notes; `--notes` keeps them.
- CLI commands reject unknown flags, missing values and surplus filenames before doing anything.
- The relay serves only the deck's modules and assets; pairing tokens are scoped to a session and revoked on unpairing.

- Drawing: toolbar icons are redrawn as line icons, colours have names, and clearing a slide asks in a small popover.
- The launch page and the guides call the server a server, drawings drawings and layouts layouts.

## 1.4.0 — 2026-10-05

Draw on your slides, also from an iPad, and ask the audience more than polls. A room server (`mdeck live`) needs 1.4 to pass live drawings on.

- Slides can carry drawings from `<deck>.ink.json`, shown in the deck, reader view, builds and PDFs. `I` hides them; `--no-ink` leaves them out.
- Drawing in the full-screen deck: `D` starts it, with pen, highlighter, fading marker, eraser, undo and a floating toolbar.
- `mdeck dev` saves drawings in `<deck>.ink.json` as they are made, and gives slides an `id:` so drawings stay with them.
- Drawing in the presenter view: **✎ Draw** (or `D`); other windows show the strokes live.
- For an iPad: a presenter layout with the slide full screen and notes in a drawer (`N`); `F` goes full screen.
- Present from an iPad while the laptop drives the projector: with `mdeck dev --host`, the launch page shows a pairing QR code.
- The room server orders the presenter's announcements by arrival, so devices with disagreeing clocks no longer move phones back. New route `POST /rooms/<id>/ink`.
- New audience questions: `<scale>`, `<wordcloud>` and `<question>`.
- `<qrcode join />` shows the deck's join code; `qr="false"` on a question leaves out its own code.
- QR codes are drawn as SVG in the slide's colours; `--qr-ink` and `--qr-bg` override them.

## 1.3.2 — 2026-10-01

- Fixed: on plain `http://` network addresses a phone's changed vote could count twice, and the presenter view did not open.

## 1.3.1 — 2026-09-30

- Phones no longer flip between two screens showing the same presentation; the presenter view says when another screen has the phones.

## 1.3.0 — 2026-09-30

Polls work without hosting the slides. This changes how phones join; see *Removed*.

- Polls use relay mode: phones open the room server's answer page at `<server>/<code>` instead of loading the slides. The session code comes from `live.id` and `live.code`.
- Components describe their phone side with a static `phone` function; answers arrive as `data.value`.
- The poll guide shows how to run `mdeck live` with systemd and nginx.
- Removed: `?view=respond` and the `live.audience` setting. Custom activities that used `respond` must describe their phone page with `phone`.

## 1.2.0 — 2026-09-30

### Launch page

- `mdeck dev` opens a launch page with a live preview, links to every view, the editor, build buttons and `mdeck check` results. The slides are at `?view=deck`.
- `mdeck dev` and `mdeck present` accept `--host` (reachable from phones in the same network), `--port` and `--no-open`.

### Audience polls

- `<poll room=… options=…>` shows live results and a QR code; phones vote at `?view=respond` and follow the presenter.
- Rooms run inside `mdeck dev` or on a room server (`mdeck live`, `live:` setting) that takes the `MDECK_LIVE_KEY` presenter code.
- Answers are anonymous and kept in memory only, with size and rate limits.
- Components can build their own activities with `useRoom` and `QrCode` from `mdeck/live`.
- New example deck `examples/poll` and the guide "Ask your audience".

### Language

- `lang` is the deck's language; mdeck's own words follow it in German or English. The `labels:` setting replaces single words.

### Components

- Decks can share components from extra folders listed in `components:`.
- PDFs, printouts and Read mode show interactive slides finished, every step revealed (`[data-deck-static]`, `printchange` event).

### Editing, slides and docs

- The editor keeps a copy of the deck in `.mdeck-backups/` before the first change of each session, the ten newest per deck.
- A slide's `title:` setting names it in the outline for slides without a heading.
- Code blocks stay left-aligned in centred layouts. Step lists have the same spacing as ordinary lists.
- New guide "Views, commands and servers".
- The presenter view and the launch page show what is connected to the deck. A standalone `mdeck server` needs this version for it.
- The launch page explains that the iPad runs the same presenter view, and that pairing lets it save drawings and steer.
- One icon set everywhere: [Lucide](https://lucide.dev) line icons (ISC license).

### Fixes and maintenance

- Dependencies are up to date with no known vulnerabilities: Vite 8, marked 18, KaTeX 0.18, js-yaml 4.3.
- The launch page and the editor answer on `*.localhost` names, as used by local development proxies.
- A leftover temporary Chrome profile no longer fails `mdeck pdf`.
- The real-browser check runs in CI.

## 1.1.0 — 2026-09-17

- One address parameter selects the view: `?view=deck`, `share`, `presenter` or `audience` (short `?v=d` …). `?presenter=1`, `?audience=1` and `?share=1` are gone.
- The reader's Look menu always offers "Reset to default", and every reader button has an icon and the same style.

## 1.0.2 — 2026-09-17

- The reader view shows speaker notes only when the deck sets `share.notes: true`, not just because the file contains them.

## 1.0.1 — 2026-09-16

- The slide-writing skill follows the Agent Skills format; `mdeck skill` installs it for Claude Code, Codex, Cursor, GitHub Copilot and Gemini CLI, or prints it.
- The skill finds the reference docs in the installed package, asks mdeck for the deck's real layouts and looks, and checks its result with `mdeck check`.
- README with rendered example slides and a theme GIF; corrected theme descriptions in the authoring reference; package homepage points at the docs site.

## 1.0.0 — 2026-09-16

The first release. Everything below is included.

- Slides written in Markdown with YAML settings, named content areas and speaker notes.
- Seven built-in layouts, six themes and eight colour palettes; deck-local templates, themes and palettes described by one `extension.toml` format.
- Presenter view with notes, timer and a synchronised audience window.
- Reader view for shared decks: outline, Read mode for phones, look picker, deep links, PDF download; `mdeck build --share` strips speaker notes.
- `mdeck pdf` renders a PDF on its own, one page per slide with real text.
- Builds as a folder or as one self-contained HTML file, with optional presenter launchers.
- Browser editor (`mdeck edit`, experimental): outline, live preview, form-based settings, autosave with undo, and editors for palettes, themes and templates.
- Validation (`mdeck check`), listings (`mdeck templates`, `mdeck extensions`), a scaffolding wizard (`mdeck new`) and offline documentation (`mdeck docs`).
- A slide-writing skill for Claude Code.
