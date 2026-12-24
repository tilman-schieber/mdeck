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

| Button | What it does | On the command line |
| --- | --- | --- |
| **Decks** | A new deck, also from an outline; the decks kept here; a zip, a folder or a `.md`; the examples | `mdeck`, `mdeck new`, `mdeck edit` |
| **Download** | The deck as a zip, with the theme it uses if that was installed here | |
| **Share** | One file for readers, a PDF, or a link on an MDeck server | `mdeck send`, `pdf`, `publish` |
| **Talk** | Check, rehearse, answers from the talk as CSV or JSON | `mdeck check`, `rehearse`, `results` |
| **Polls** | The MDeck server and its server code | `MDECK_SERVER`, `MDECK_SERVER_KEY` |
| **Design themes** | Copies of themes and palettes to change; more of them to install | `mdeck design`, `themes`, `palettes` |

## Where decks are

In the browser of whoever writes them, never on a server: the text in
localStorage, the files beside it in the Cache API. Clearing the site's data
deletes them, and so does closing a private window; a download is the copy to
keep. All windows show the one deck that is open; the others wait under
**Decks**. localStorage holds about 5 MB, which is the text of many decks.

| `mdeck edit` | Here |
| --- | --- |
| Reads and writes the deck's folder | `store.js`; `node/fs.js` shows it to mdeck's own readers |
| Hands out pictures and other files | `public/files-worker.js`, a service worker |
| Announces changes on disk | `api.js`: changes from another tab |
| Generates `virtual:*` from the deck | `virtual/*.js`, from the kept deck |
| Bundles the deck's components | `code.jsx`, with sucrase, after a yes |
| Writes themes and palettes into folders | the same code, over `node/fs.js`; `deck.js` keeps what it changed |
| Builds the page for readers | `readerFile.js` puts the deck into `_mdeck/reader.html`, which the second build (`--mode reader`) makes |

`vite.config.js` swaps these in. The rest of the editor is shared.

## Served by `mdeck server --editor`

Any static host will do. **Polls** asks for the address of an MDeck server and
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
person who opens it says so, and then with everything this site's address can
reach in that browser: the kept deck and the server code. On an MDeck server
that includes the pairing of talks presented through it (`mdeck run --server`),
so there the editor should have an address of its own. Scripts written into the slides never run.

## Not here

- Packages from npm in a deck's components. Files of the deck, Preact and
  `mdeck/…` can be imported.
- A PDF inside the file for readers, and PNG pictures of slides
  (`mdeck snapshot`). The PDF comes from the browser's print dialog.
- `mdeck build`, a folder to host: the one file for readers can be hosted.
- Changing layouts and dataviews: they are code, written elsewhere and opened with the deck.
