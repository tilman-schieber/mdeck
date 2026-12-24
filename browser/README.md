# Browser-only editor (prototype)

`mdeck edit` without the local server: the same editor and deck runtime, built
as plain files that any web server can hand out. It is not published, not part
of the npm package, and not linked from the documentation.

```sh
npm run browser-editor        # build and open it
npm run test:browser-editor   # go through it in a real Chrome
```

It opens `examples/project-update`. What is changed stays in this browser
until its site data is cleared.

| `mdeck edit` | Here |
| --- | --- |
| Reads and writes `slides.md` | `store.js`: the text in localStorage |
| Saves pictures to `img/` | `store.js` in the Cache API; `public/pictures-worker.js` answers for `img/…` |
| Announces changes on disk | `api.js`: changes from another tab |
| Finds layouts, themes and palettes | Fixed when it is built: those that come with mdeck |
| Generates `virtual:slides` from the file | `slides.js`: the stored text |

`vite.config.js` swaps `src/editor/api.js` and `virtual:slides` for these.
The rest of the editor is shared.

## Not here yet

- Opening and downloading a deck; there is one deck, the example.
- What the server prepares from other files: a bibliography, `<data src>`,
  included files, deck components, SVGs that take the theme's colours.
- The design page and installing themes.
- Answers to polls, phones, iPad pairing and PDF export.
- Theme fonts still come from Google Fonts.
