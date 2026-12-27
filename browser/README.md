# The editor on the web

`mdeck edit` without a command line: the same editor and deck runtime, built
as plain files, for <https://app.mdeck.tilmans.ch>. It is not part of the npm
package. Each release on GitHub has it as `mdeck-editor.tar.gz`. The guide for
the people who use it is `docs/site/content/web-editor.md`.

```sh
npm run browser-editor                       # build and open it
npm run build:browser-editor                 # only build, into browser/dist
node bin/mdeck.js server --editor browser/dist   # hand it out at /edit/, with live polls
npm run test:browser-editor                  # go through it in a real Chrome
npm run test:folder                          # work in a folder, in a real Chrome
npm run test:offline                         # start it, edit and present with the network gone
```

It opens with the example `examples/blue-sky`, and on the first visit with a
dialog that asks how to start.

| Where | What it does | On the command line |
| --- | --- | --- |
| Menu: **New, open, your talks** | A new deck, also from an outline; a `.mdeck` file (or a zip), a PowerPoint file, a folder, to work in where the browser can write into it, else as a copy; the decks kept here; the examples; the guides and the slide-writing skill | `mdeck`, `mdeck new`, `import`, `edit`, `docs`, `skill` |
| Menu: **Download** | The deck as one `.mdeck` file (a zip inside), with the theme it uses if that was installed here | `mdeck pack` |
| Menu: **Files** | What lies beside the slides: data as a table, references, videos, code; npm packages for its code | the deck's folder, `npm install` |
| Menu: **Keep in a folder** | Saves every change into a folder on the computer (Chrome, Edge) | `mdeck edit` |
| **Share** | One file for readers with a PDF inside, a PDF, pictures of the slides, a folder to host, or a link on an mdeck server | `mdeck send`, `pdf`, `snapshot`, `build`, `publish` |
| Beside **Present**: **Check the talk** | Mistakes, also what does not fit on a slide | `mdeck check`, `check --render` |
| **Audience** | The mdeck server and its server code; answers from the talk, also as CSV or JSON | `MDECK_SERVER`, `MDECK_SERVER_KEY`, `mdeck results` |
| **Draw** | The drawings, and drawing outside the talk | `mdeck run` |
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

## In a folder on the computer

Chrome and Edge let a page write into a folder that somebody chose
(`showDirectoryPicker`). The deck stays where it is otherwise, in localStorage
and the Cache API, and the folder is kept in step with it. So an edit is safe
before it reaches the folder, and stays safe when it cannot.

- `folder.js` makes one pass over the folder. It compares each file here, in
  the folder, and as both last agreed. A change on one side goes to the other,
  one on both sides is a question. Right before it replaces a file it checks
  that nobody changed it meanwhile. A file missing here is deleted in the
  folder only when somebody deleted it here. `tests/browser-folder.test.js`
  has the cases.
- `folderSync.js` runs a pass after each change, every two seconds while the
  editor is in view, and when it comes back into view. IndexedDB keeps the
  folder and what was last agreed. Locks let one window at a time do it.
- `deck.js` (`changing`) notes each file that changes here before and after it
  is written, so that a page closed in between leaves nothing out. What writes
  a deck's files has to go through it.
- `FolderMenu.jsx` has the dialog, and the line above the slides that says
  what keeps the folder from being written.

Hidden files, `node_modules` and files over 500 MB are left alone.

## Served by `mdeck server --editor`

Any static host will do. **Audience** asks for the address of an mdeck server and
its server code (`MDECK_SERVER_KEY`), as decks elsewhere need it too. When an
mdeck server hands out the editor, the address is filled in. The code is kept
in this browser, not in the deck. Without it, phones can join but do not
follow. The server stores no decks, except one that **Share** publishes there
(`mdeck server --decks`). A deck with a `server:` of its own uses that server.

**An iPad or a phone clicker** is paired in the presenter view, behind the icons
of connected screens, and needs that server. As with `mdeck run --server`, the
presenter view keeps a connection open (`relay.js`), and the device gets the
deck, its notes and its drawings through it. That view stays open during the
talk. The device keeps the slides it opened: reload it after an edit. The web server in front of the
mdeck server must pass WebSockets on.

**Phones follow the slides** in the published deck, once all its slides are
published and as long as the deck here has the same ones.

Service workers need `https://`, except on `localhost`.

## Without a network

The service worker (`public/files-worker.js`) keeps every file of the editor.
On the first visit it fetches them once the editor has opened. From then on the
editor starts, edits and presents offline, and it can be installed as an app.
The build writes the list of files and a version into the worker. A new version
is fetched beside the old one and takes over the next time the editor is opened
or reloaded with no other window of it open, so nothing changes during a talk. Fonts are kept once a deck has used
them.

## A link with a theme

`editor.html?theme=glass&palette=lagoon&appearance=dark` asks whether to use
that look in the open deck or in a new one, and installs what is missing from
the theme repository. The gallery's **Use in the editor** makes these links.

## Putting it online

`hosting/Caddyfile` has the entries for <https://mdeck.tilmans.ch> (homepage,
guides and gallery, passed on from GitHub Pages) and for the editor's own
address. `hosting/update-editor.sh` fetches the newest release into
`/srv/mdeck-editor`, checks it and switches `current` to it; the versions
before stay there, to go back to. On another host, mind that

- the editor needs an address of its own. Other pages there could read the
  decks and the keys of AI services.
- `/` without a query leads to `/editor.html`; `/?view=…` is the deck itself.
- only `_mdeck/*-<hash>.*` may be cached for long, never `files-worker.js`.
- the pages bring their own `Content-Security-Policy`. One from the web server
  with `script-src` or `connect-src` breaks code on slides and asking an AI.
  `frame-ancestors 'self'` is right.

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

Code that imports a package asks for it under **Files**. `npm.js` then fetches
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
  **Files** can write and change.
