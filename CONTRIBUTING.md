# Working on mdeck

```sh
git clone git@github.com:tilman-schieber/mdeck.git
cd mdeck
npm install
npm link          # makes this checkout the `mdeck` command
npm test
```

## Repository layout

```text
bin/                 mdeck executable entry point
src/
  cli/               Commands, scaffolding, and packaging
  core/              Slide parsing, source ranges, validation, editing helpers
  runtime/           Browser app: deck stage, presenter, reader and editor preview
  editor/            Browser editor for decks, palettes, themes and layouts; canvas/ edits on the slide itself
  components/        Built-in interactive content, including the poll
  dataviews/         Shared API for built-in and deck-local data views
  live/              Audience rooms: server, `mdeck/live` client, answer-page lookup, and the
                     server's relay for `--server` (tunnel.js; its other end is build/tunnelClient.js)
  start/             Start page that `mdeck` opens where there is no slides.md
  import/            Reads PowerPoint files into slides; pptx.js runs without Node, too
  home/              Launch page that `mdeck run` opens
  layouts/         Shared rendering API, slide frame, typed properties
  extensions/        Manifest contract, discovery registry, appearance rules
  build/             Vite configuration, component discovery, editing and launch
                     page APIs, deck check, PDF
  paths.js           Locations of installed framework resources
assets/
  base.css           Shared slide CSS every theme builds on
  extensions/        Built-in layouts, themes, palettes, and dataviews (extension.toml each)
  logo/              Mark, wordmark and avatar
docs/
  site/              Documentation website and beginner guides
  reference/         Technical Markdown references
homepage/            https://mdeck.tilmans.ch, which shows the guides in docs/ and the theme gallery in themes/
examples/            Complete example deck projects
browser/             The editor on the web: without a server, as plain files
playground/          Scratch deck and standalone development app
tests/               Automated regression tests (node --test)
tools/               Real-browser regression check (runs in CI)
skills/              Distributable slide-authoring instructions
```

## Everyday commands

```sh
npm test                 # unit and integration tests
npm run test:browser     # real-Chrome check, also run in CI (set MDECK_CHROME if needed)
npm run test:themes      # every theme, light and dark, on every layout: fit, cut-off text, contrast (CI)
npm run test:server      # `mdeck run --server` through a local server, with Chrome as the iPad
npm run test:folder      # the editor on the web working in a folder, in a real Chrome (CI)
npm run test:offline     # the editor on the web without a network, in a real Chrome (CI)
npm run test:docs        # builds the documentation site and checks its live preview (CI)
npm run test:canvas          # editing on the slide, in real Chrome
npm run test:ai              # changes proposed by an AI (a stand-in, no key), in both editors, in real Chrome
npm run test:browser-editor  # the editor on the web (browser/), in real Chrome (CI)
npm run browser-editor   # build and open it
npm run playground       # scratch deck with hot reload
npm run homepage         # the homepage with the guides beside it (`-- --themes <folder>` adds a built gallery)
npm run docs:build       # build the documentation site into docs/site/dist
node bin/mdeck.js ...    # run the CLI from the checkout
```

The playground builds to `playground/dist/`; documentation builds to
`docs/site/dist/`. Both are ignored by Git. The user's `mdeck build` command
writes to `dist/` in the current working folder.

## Design rules

- Framework changes land here and reach decks through version bumps; do not
  patch example decks to work around framework bugs.
- Deck files are the single source of truth. Anything that edits them goes
  through the byte-preserving helpers in `src/core/editDeck.js`.
- Built-in layouts, themes and palettes use the same `extension.toml` format
  as deck-local ones; there is no second registration path.
- The browser editor is a tool beside presenting: keep its features behind
  `mdeck edit` and do not make presenting or building depend on it.
- Local-only APIs (the editor, the launch page) answer loopback requests from
  their own pages only (`isAllowedRequest`). The server is the exception:
  phones must reach it, so it accepts any origin but keeps no personal data and
  lets only the presenter reset rooms.
- Components show their finished state inside `[data-deck-static]` (PDF,
  print, Read mode); built-in components must too.
- Tests that start a Vite server give it its own `cacheDir`, because test files
  run in parallel.

## Releasing

1. Update `CHANGELOG.md` and the version in `package.json`. Each entry is one
   short line saying what changed for the user; details go in the guides
   (`docs/site/content`). Begin entries that fix something with "Fixed"; for a
   larger release, an opening paragraph and `###` sections of your own are
   kept as written.
2. For a release worth an introduction, write its notes in
   `docs/releases/X.Y.Z.md`: what the release is about, in headed sections
   (see `3.11.0.md`). Without that file, the notes are the changelog entry,
   with its changes under "New and improved" and "Fixed".
   `node tools/release-notes.mjs X.Y.Z` shows them.
3. Commit, tag `vX.Y.Z`, push the tag.
4. GitHub Actions runs the tests, publishes the package to npmjs.com
   (`publish.yml`, trusted publishing with provenance) and creates the GitHub
   release from those notes (`tools/release-notes.mjs`). Every push to
   `main` deploys the documentation to GitHub Pages (`pages.yml`).
5. To change the notes of a published release:
   `node tools/release-notes.mjs X.Y.Z > notes.md` and
   `gh release edit vX.Y.Z --notes-file notes.md`.

## License

MIT. See `LICENSE`.
