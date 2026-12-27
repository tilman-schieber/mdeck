# User-created slide layouts

Layouts define slide structure; themes supply typography and colors. Every
built-in layout and every deck-local layout uses the same registry, manifest,
property resolver, and slide frame. A local layout requires no framework edit.

> **Stable since 4.0.** A layout that follows this page keeps working in every
> 4.x version: its manifest, what `layout.jsx` receives, and what this page
> names from `mdeck/layout`. New settings may be added. What `mdeck/layout`
> exports besides is mdeck's own and may change.

```text
my-talk/
  slides.md
  extensions/
    comparison/
      extension.toml
      layout.jsx
      styles.css       optional
      starter.md       optional
```

A layout is one kind of [extension](extensions.md); themes and palettes use
the same folder and manifest rules. The folder name is the `layout:` value.
Names must be lowercase letters, digits and hyphens, beginning with a letter.
A local layout cannot use a built-in's name. Manifests are checked when
loading, building, listing or validating a deck. The dev server reloads when
extension files are changed, added or removed.

There are two ways to make one. Most layouts only say where things stand:
those are [made of areas](#layouts-made-of-areas), without any code, by hand or
on the layout page of `mdeck edit`. A layout that computes something or draws
its own markup has a [layout file](#renderer).

## Layouts made of areas

```toml
schema = 1
kind = "layout"
id = "photo-left"
title = "Photo on the left"

[[areas]]
kind = "picture"
name = "photo"
x = 0
y = 0
width = 40
height = 100

[[areas]]
kind = "title"
x = 45
y = 12
width = 48
height = 20
valign = "bottom"

[[areas]]
kind = "text"
x = 45
y = 36
width = 48
height = 50

[[areas]]
kind = "words"
text = "Allotment 7"
x = 45
y = 90
width = 30
height = 5
size = 60
color = "muted"
```

`x`, `y`, `width` and `height` are percent of the slide. The first area is at
the back. The manifest is all there is: no `layout.jsx`, `files`, `regions` or
`properties`.

| `kind` | What it shows |
|---|---|
| `title` | the slide's first heading, when the slide starts with one |
| `text` | the rest of the slide's text |
| `slot` | the slide's `:::slot name` |
| `picture` | the same, with a picture that fills the area |
| `words` | `text`, the same on every slide; line breaks are kept |
| `image` | the picture `src` with the description `alt`, the same on every slide |
| `box` | nothing but its `background` |

A layout has at most one `title` and one `text`, and any number of the others.
Slides without a place for some of their text keep it: it follows the text,
or the title where there is no text area.

| Setting | For | Values |
|---|---|---|
| `name` | `slot`, `picture` | the slot's name; required |
| `label` | any | what the editor calls the area |
| `align`, `valign` | areas with text | `left`, `center`, `right`; `top`, `middle`, `bottom` |
| `size` | areas with text | percent of the theme's text size, 20 to 500 |
| `color` | areas with text | a color role: `bg`, `surface`, `ink`, `ink-soft`, `muted`, `rule`, `accent`, `accent-2`, `accent-3`, `on-accent` |
| `background`, `opacity` | any | a color role; 0 to 100 |
| `padding`, `radius` | any | pixels of the slide |
| `fit` | `picture`, `image` | `cover` or `contain` |
| `bold` | `words` | `true` or `false` |

`frame` works as below. Themes can style the slides of one layout by its class,
`.slide--photo-left`. An empty area shows only in the editor.

## Manifest

```toml
schema = 1
kind = "layout"
id = "comparison"
title = "Side-by-side comparison"

[regions.body]
description = "Shared heading"

[regions.left]
required = true

[regions.right]
required = true

[properties.emphasis]
type = "string"
enum = ["none", "left", "right"]
default = "none"
```

`regions` must include `body`, which contains unassigned slide Markdown.
Authors fill additional regions using `:::slot left`, etc. A region can declare
`required: true` and a human-readable `description`. Unknown region names and
missing required content are validation errors.

`properties` describes values under slide metadata `props:`. Supported types:
`string`, `number`, `integer`, `boolean`, `array`, `object`. The schema supports
`required`, `default`, `enum`, numeric `minimum`/`maximum`, array `items`
(a `[properties.name.items]` sub-table), `minItems`/`maxItems`, and `title`
and `description` for editors. This is a small schema subset, not full JSON Schema.
Defaults are copied for each slide. Unknown properties and invalid values are
errors. A property such as `image:` may also stand outside `props:`, but not one
named like a setting of the slide itself (`id`, `time`, `hidden`, `compact`,
`hotspots`), which always means that setting.

An optional `frame` selects `standard` (default), `title`, `chapter`, or `none`.
The last omits header/footer chrome; it still retains the slide container,
footnotes, ID, and navigation behavior.

## Renderer

`layout.jsx` default-exports a Preact component. It renders the slide body:

```jsx
import { h } from 'preact'
import { MarkdownRegion } from 'mdeck/layout'

export default function Comparison({ regions, props }) {
  return <div class="slide-body">
    <MarkdownRegion region={regions.body} />
    <div class="comparison-options">
      <MarkdownRegion region={regions.left} />
      <MarkdownRegion region={regions.right}
        class={props.emphasis === 'right' ? 'is-emphasized' : ''} />
    </div>
  </div>
}
```

The component receives `regions`, resolved typed `props`, slide `meta`, `id`,
default-body `content`, `deckConfig`, `index`, `total`, and `manifest`.
Use `preact/hooks` for interactive layouts. `MarkdownRegion` renders Markdown
and hydrates both built-in and deck-local components. It exposes a `data-region`
attribute for integrations. Footnotes are numbered across all regions and placed
in the shared frame.

When two areas stand side by side and a property holds their relative widths (an
array of two numbers), name it on the element around them,
`<div data-ratio="ratio">`, and give its first two children `flex` from it. The
editor then lets people drag the line between them.

For a picture from a property, render `<Picture src={props.image} alt={props.alt}
fit={props.fit} position={props.position} class="…" />` instead of an `<img>`.
It is an `<img>` for ordinary pictures; an SVG that uses the palette's colours
(`var(--accent)` …) is drawn inline so it follows the theme. `themedSvg(src)`
returns that SVG's markup, or nothing, for layouts that place it themselves.

To place the slide's headings apart from its text, use
`extractContent(content, { headingLevels: [1, 2] })`. It returns `headings`, the
HTML of the first heading of each of these levels (`headings[1]`), `bodyHtml`,
the HTML of the rest, and `fullHtml`, the HTML of everything. With `paragraph:
true`, the first paragraph is in `paragraphs[0]` instead of the rest. Show such
HTML with `<HtmlContent html={bodyHtml} class="…" />`, which hydrates components
as `MarkdownRegion` does.

The framework puts the slide's `<section>`, header, footer and footnotes around
the result; do not add your own. `t(key)`, also from `mdeck/layout`, returns a word the audience sees in the deck's language (`t('slide.chapter')`
is "Chapter", or "Kapitel" with `lang: de`). The API import resolves
through mdeck's build plugin, including when the deck is outside the framework.

Keep CSS scoped to `.slide--comparison` and use theme variables:

```css
.slide--comparison .comparison-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 40px;
}
.slide--comparison .is-emphasized { color: var(--accent); }
```

JSX imports of assets and dependencies follow the same build rules as deck-local
components. Layout CSS is included in both bundle and self-contained builds.
Local paths in Markdown images, media `src`, and `image:`/`props.image` are handled
by asset packaging. For other custom asset properties, import assets in JSX so
Vite can track them; arbitrary string properties are not treated as file paths.
Renderers must consume their declared regions; the framework validates the
manifest and authored values, but cannot prove what arbitrary JSX renders.

## Starters and discovery

`starter.md` is an editable slide preset. It should contain explicit `:::meta`
and placeholder region content, without a leading slide separator. `layout.jsx`,
`styles.css` and `starter.md` are picked up automatically from the layout
folder; use a `[files]` table in the manifest to point at different names.
`mdeck new` lists built-in and local starters found beside the requested output deck.

```sh
mdeck list layouts slides.md
mdeck list layouts slides.md --json
mdeck starter split slides.md
mdeck list slides.md
mdeck check slides.md --strict
```

The JSON listing is the serializable manifest registry, suitable for completion,
layout galleries, or future editor inspectors. Listing and validation do not
execute layout JSX.

Built-in layouts are ordinary layouts under the framework's
`assets/extensions/layouts/` folder and use the same `mdeck/layout`
import, so they double as worked examples.

See the runnable [custom layout example](../site/examples/custom-layouts/slides.md):

```sh
mdeck run docs/site/examples/custom-layouts/slides.md
mdeck build docs/site/examples/custom-layouts/slides.md
```
