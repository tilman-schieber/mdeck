# Make a talk in your browser

The mdeck editor is a web page. There is nothing to install and no account to make.

[Open the editor](https://app.mdeck.tilmans.ch/)

The first time, it asks what you would like to present. **Just look around first** leaves you with an example talk, “Why is the sky blue?”: change what you like and try everything right away. The same choices are always in the menu at the top left, under **New, open, your talks…**:

- **Start a new talk** asks for a title. Paste an outline too, if you have one, and each line becomes a slide with its points.
- **Open an mdeck file** opens a `.mdeck` file: a talk you downloaded, or one that someone sent you.
- **Import** brings a talk from elsewhere. From **a PowerPoint file** come the text, tables, charts, pictures and notes; the design is one of mdeck's own themes. In Chrome and Edge on a computer, **Work in a folder** opens a talk in a folder and [saves every change there](#work-in-a-folder). In other browsers, **An mdeck folder** opens a copy: choose the folder that has the `slides.md`.
- The examples are finished talks to copy and change.

Then click a text on the slide and type. [Edit slides in your browser](editing.html) explains the rest: pictures, charts, polls, layouts, and asking an AI.

## Where your talk is

Your talk stays in the browser you made it in. It is not uploaded, so nobody else can see it, and your other devices do not have it either.

**Download the talks you want to keep.** **Download** in the menu saves the whole talk as one `.mdeck` file. Open that file in the editor on any computer to go on there. Your talks are deleted when you clear the site's data in your browser or close a private window. Safari may also delete them when you do not open the editor for a week, unless you put it on your Dock or Home Screen.

In Chrome and Edge you can also keep a talk in a folder on your computer, which none of this deletes.

## Work in a folder

In Chrome and Edge on a computer, the editor can save every change straight into a folder. The talk is then an ordinary `.md` file with its pictures beside it: keep it in Git, back it up, or open it in your text editor.

- **A talk that is in a folder already:** choose **New, open, your talks…** and **Work in a folder**, and pick the folder. An empty folder starts a new talk.
- **The talk that is open:** choose **Keep in a folder…** in the menu. If the folder you pick has other files in it, the talk gets a folder of its own inside.

Your browser asks whether the editor may save there. When you come back another day it may ask again: press **Allow saving** above the slides, and choose **Allow on every visit** if your browser offers it.

What Git, your text editor or another program changes in the folder shows in the editor after a few seconds. While you present, or while the editor is behind another tab, that waits. If a file was changed in the folder and in the editor, the editor asks which version should stay. If the folder is moved, its disk is not connected, or a Git branch does not have the talk, your changes are kept in the browser and the editor says so.

The editor leaves hidden files and folders such as `.git` alone, and makes no commits itself. A theme you installed in the browser stays there; [share or download](sharing.html) the talk to take it along. **Folder “…”** in the menu has **Stop saving there**: the files stay in the folder, and the talk in the browser.

Firefox, Safari, phones and tablets do not let a website save into a folder. There, use **Download**, or `mdeck edit` on the [command line](install.html).

Asking an AI is different: then the text of your talk goes to the service you chose. [What it gets](editing.html#connect-a-service) is described there.

## Without an internet connection

After your first visit the editor also opens and presents without a connection. Open your talk once in the room, or the evening before, and check that it is there.

To have the editor among your apps, choose **Install** in the address bar of Chrome or Edge, or **Add to Dock** or **Add to Home Screen** in the Share menu of Safari.

These things still need a connection:

- polls, phones that follow the slides, and an iPad as your presenter screen
- Python examples that run on a slide
- asking an AI, unless it runs on your own computer
- pages and videos from other websites
- installing a theme, and the fonts of a theme you have not used yet

For an important talk, take a second copy that does not need the editor: **Share** makes one file that opens in any browser, and a PDF.

## Present

**Present** at the top right shows the slides in full screen. **End** in the controls at the bottom of the slide, or Esc, comes back to the editor. The arrow beside it has the **Presenter view**, with your notes, the next slide and the time. Open the audience window from there and move it to the projector. [Add notes and present](notes-and-presenting.html) describes both; the keys are the same everywhere.

## Polls and an iPad

Phones and iPads reach your talk through an **mdeck server**, a small program that someone runs on the internet, for example your university. **Audience**, on the right edge, shows step by step how to get a poll to work. In its second step, enter its address and server code, which you get from whoever runs it. [Set one up](audience.html#use-it-in-a-real-session) if there is none.

## Share

**Share** asks what you need: **Send a file** makes one file with a PDF inside, **Save a PDF** a PDF, and **Publish a link** a link, with a server that stores talks. **Pictures, or a folder for a website…** has the rest. Your notes stay out unless you say otherwise.

## Take a theme from the gallery

In the [theme gallery](https://mdeck.tilmans.ch/themes/), choose a look and press **Use in the editor**. The editor asks whether to use it in the open talk or start a new one.

## The editor or the command line?

Both use the same slides, and a talk can move between them at any time. In Chrome and Edge the editor on the web can [work in a folder](#work-in-a-folder), too. Use the [command line](install.html) when you want that in every browser, or to let an AI assistant such as Claude Code work on them, or make many files at once.
