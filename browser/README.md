# Browser-only editor (prototype)

`mdeck edit` without a command line: the same editor and deck runtime, built
as plain files. It is not published, not part of the npm package, and not
linked from the documentation.

```sh
npm run browser-editor                       # build and open it
npm run build:browser-editor                 # only build, into browser/dist
node bin/mdeck.js server --editor browser/dist   # hand it out at /edit/, with live polls
npm run test:browser-editor                  # go through it in a real Chrome
```

It opens the example `examples/project-update`.

| Where | What it does | On the command line |
| --- | --- | --- |
| Menu: **New, open, your talks** | A new deck, also from an outline; a `.mdeck` file (or a zip), a PowerPoint file, a folder or a `.md`; the decks kept here; the examples; the guides and the slide-writing skill | `mdeck`, `mdeck new`, `import`, `edit`, `docs`, `skill` |
| Menu: **Download** | The deck as one `.mdeck` file (a zip inside), with the theme it uses if that was installed here | `mdeck pack` |
| Menu: **Files and languages** | What lies beside the slides: data as a table, references, videos, code; the deck in another language; npm packages for its code | the deck's folder, `npm install` |
| **Share** | One file for readers with a PDF inside, a PDF, pictures of the slides, a folder to host, or a link on an MDeck server | `mdeck send`, `pdf`, `snapshot`, `build`, `publish` |
| Beside **Present**: **Check, answers and drawings** | Check, also of what does not fit on a slide; answers from the talk as CSV or JSON | `mdeck check`, `check --render`, `results` |
| Beside **Present**: **Phones and polls** | The MDeck server and its server code | `MDECK_SERVER`, `MDECK_SERVER_KEY` |
| **Design**: **All themes and palettes** | Copies of themes and palettes to change; more of them to install, and newer versions | `mdeck design`, `themes`, `palettes` |
| **New slide**, in the slide list | The layouts with their starter text | `mdeck list`, `starter` |

`mdeck server` is what stays on the command line: polls, paired devices and
published decks need a server that runs somewhere.

## Where decks are

In the browser of whoever writes them, never on a server: the text in
localStorage, the files beside it in the Cache API. Clearing the site's data
deletes them, and so does closing a private window; a download is the copy to
keep. All windows show the one deck that is open; the others wait under
**New, open, your talks**. localStorage holds about 5 MB, which is the text of many decks.

| `mdeck edit` | Here |
| --- | --- |
| Reads and writes the deck's folder | `store.js`; `node/fs.js` shows it to mdeck's own readers |
| Hands out pictures and other files | `public/files-worker.js`, a service worker |
| Announces changes on disk | `api.js`: changes from another tab |
| Generates `virtual:*` from the deck | `virtual/*.js`, from the kept deck |
| Bundles the deck's components | `code.jsx`, with sucrase, after a yes; they run in frames of their own (`src/runtime/isolated/`); `npm.js` fetches their packages |
| Keeps AI connections and sends requests | `ai.js`: the keys are in local storage, and the page asks the service itself |
| Has Chrome draw a PDF and pictures | `slidePictures.js` draws the slides onto a canvas, `pdfFile.js` writes the PDF |
| Writes themes and palettes into folders | the same code, over `node/fs.js`; `deck.js` keeps what it changed |
| Builds the page for readers | `readerFile.js` puts the deck into `_mdeck/reader.html`, which the second build (`--mode reader`) makes |

`vite.config.js` swaps these in. The rest of the editor is shared.

## Served by `mdeck server --editor`

Any static host will do. **Phones and polls** asks for the address of an MDeck server and
its server code (`MDECK_SERVER_KEY`), as decks elsewhere need it too. When an
MDeck server hands out the editor, the address is filled in. The code is kept
in this browser, not in the deck. Without it, phones can join but do not
follow. The server stores no decks, except one that **Share** publishes there
(`mdeck server --decks`). A deck with a `server:` of its own uses that server.

**An iPad or a phone clicker** is paired in the presenter view, behind the icons
of connected screens, and needs that server. As with `mdeck run --server`, the
presenter view keeps a connection open (`relay.js`), and the device gets the
deck, its notes and its drawings through it. That view stays open during the
talk. The device keeps the slides it opened: reload it after an edit. The web server in front of the
MDeck server must pass WebSockets on.

**Phones follow the slides** in the published deck, once all its slides are
published and as long as the deck here has the same ones.

Service workers need `https://`, except on `localhost`.

## A deck's own code

A deck can bring components, layouts and dataviews. They run only after the
person who opens it says so, and never in this site's own pages, whose storage
has the decks, the server code and the keys of AI services. Each component and
dataview runs in a sandboxed frame without an address, storage or network
(`src/runtime/isolated/`). Its height, its steps, the values it shares between
windows, its presenter buttons and the pictures it asks for go through one
port. The code of a layout runs in such a frame too, once, and what it draws
is shown on the slide without its scripts. The service worker hands out no file
of a deck as a script. Scripts written into the slides never run. Code that a slide
lets one run (` ```js live `) runs in a sandboxed frame as well
(`src/components/codeFrame.js`), without asking first.

What this costs: a layout in code cannot react to clicks, and a component cannot
load anything from the web.
A file for readers has no storage to protect and runs the code in its page.

## Asking an AI

`src/ai/` is shared with `mdeck edit`, except for `client.js`, which `ai.js`
replaces: connections and keys are in local storage (`mdeck-browser-ai`), and
requests go from the page to the service. The service has to allow that.
Anthropic does, for requests that say they come from a browser; Ollama needs
`OLLAMA_ORIGINS` set to this site's address, LM Studio its CORS switch. What
an AI proposes is code of the deck like any other once it is accepted.

### Packages from npm

Code that imports a package asks for it under **Files and languages**. `npm.js` then fetches
it from registry.npmjs.org, checks it against the checksum npm gives, and
keeps the files the code uses in `mdeck-packages.json`, beside the slides. A
downloaded or sent deck brings them along. `package.json` gets the version, so
that `npm install` makes the same deck work with `mdeck run`. A package that
needs Node, a worker or WebAssembly does not run.

## PDF and pictures

The browser draws each slide, with its styles, fonts and pictures set into an
SVG, onto a canvas. In a PDF such a picture lies under the slide's words,
which can be searched and copied, and its links work. **Print…** opens the
browser's dialog, whose PDF has text that stays sharp at any size and is
smaller. A page from elsewhere in a slide (an `<iframe>`) is an empty box in
both kinds of picture, a video its current frame, and a picture on another
site is left out if that site does not let pages read it.

## Not here

- Building a theme repository (`mdeck themes build`): that is for the people
  who publish themes, and runs in their repository.
- Layouts and dataviews have no form to make them with. They are code, which
  **Files and languages** can write and change.
