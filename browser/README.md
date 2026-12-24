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

It opens the example `examples/project-update`. **Open…** takes a zip, a
folder or a single `.md`; **Download** gives the deck back as a zip.

## Where decks are

In the browser of whoever writes them, never on a server: the text in
localStorage, the files beside it in the Cache API. Clearing the site's data
deletes them, and so does closing a private window; a download is the copy to
keep. One deck is open at a time.

| `mdeck edit` | Here |
| --- | --- |
| Reads and writes the deck's folder | `store.js`; `node/fs.js` shows it to mdeck's own readers |
| Hands out pictures and other files | `public/files-worker.js`, a service worker |
| Announces changes on disk | `api.js`: changes from another tab |
| Generates `virtual:*` from the deck | `virtual/*.js`, from the kept deck |
| Bundles the deck's components | `code.jsx`, with sucrase, after a yes |

`vite.config.js` swaps these in. The rest of the editor is shared.

## Served by `mdeck server --editor`

Any static host will do for writing and presenting. An MDeck server adds live
polls (`src/live/editor.js`): the page asks it for a session, a seven-digit
join code and a token that may steer that code's rooms only. Nobody needs the
server's key, and the server stores nothing. Anyone who can open the page can
run polls there; put a login in front of `/edit/` to limit that. A deck with a
`server:` of its own uses that server.

Service workers need `https://`, except on `localhost`.

## A deck's own code

A deck can bring components, layouts and dataviews. They run only after the
person who opens it says so, and then with everything this site's address can
reach in that browser: the kept deck, and what else is stored for the address.
On an MDeck server that includes the pairing of talks presented through it
(`mdeck run --server`), so before this is offered to others it should have an
address of its own. Scripts written into the slides never run.

## Not here

- Packages from npm in a deck's components.
- The design page, installed themes, PDF export and pairing an iPad or phone clicker.
- Following the slides on a phone (`?view=follow`): the deck is only here.
- Saving poll results into the deck.
- Theme fonts still come from Google Fonts.
