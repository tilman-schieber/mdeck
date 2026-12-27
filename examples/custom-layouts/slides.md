---
theme: neue
meta:
  title: Deck-local layouts
---

---
:::meta
layout: comparison
id: deployment-options
props:
  ratio: [2, 3]
  emphasis: right
:::
# Deployment options

:::slot left
## Directory bundle

- Separate media files
- Suitable for large videos
:::

:::slot right
## Single HTML file

:::tip
Handy when one file is easier to pass on than a folder.
:::

- All local assets embedded
- Larger video payloads
:::

:::notes
This layout is not built into mdeck: it comes from `extensions/comparison/` beside this deck. `ratio` sets the widths of the two sides, `emphasis` which one stands out.
:::

---
:::meta
layout: split
id: built-in-regions
props:
  ratio: [1, 1]
:::
# A layout of your own

:::slot left
```markdown
:::meta
layout: comparison
props:
  emphasis: right
:::
# Deployment options
:::slot left
## Directory bundle
:::
```
:::

:::slot right
:::steps
- `extension.toml` names the layout, its areas and its settings.
- `layout.jsx` places the areas, `styles.css` styles them.
- A slide chooses it with `layout: comparison`.
:::
:::

:::notes
The slide before this one is written like the text on the left. All three files are in `extensions/comparison/`, beside this deck.

There are two ways to make a layout: without code, which is next, and with a little code, which follows.
:::

---
:::meta
layout: key-number
id: a-layout-without-code
:::
# Three areas, *no code*

This layout only says where things stand: a number on the accent colour, the heading and the text.

In the editor, you make one like it by dragging.

:::slot number
3
:::

:::notes
This is `layout: key-number`, from `extensions/key-number/`. The number is written in `:::slot number`.

Most layouts are of this kind. The next slide shows the file.
:::

---
:::meta
layout: split
id: areas-in-percent
:::
# Areas, placed in percent

:::slot left
```toml
[[areas]]
kind = "slot"
name = "number"
x = 0
y = 0
width = 36
height = 100
background = "accent"

[[areas]]
kind = "title"
x = 42
y = 24
width = 50
height = 22
valign = "bottom"
```
:::

:::slot right
:::steps
- `x`, `y`, `width` and `height` are percent of the slide.
- `kind` says what goes there: the title, the text, a picture, a slot of your own.
- Colours are the theme's, so the layout fits every look.
:::
:::

:::notes
These are two of the three areas, shortened, as they stand in `extensions/key-number/extension.toml`. Where areas overlap, the first in the file is at the back.
:::

---
:::meta
layout: split
id: a-layout-with-code
:::
# With code, it can *decide*

:::slot left
```jsx
<div class="slide-body">
  <MarkdownRegion region={regions.body} />
  <div class="comparison-options">
    <MarkdownRegion region={regions.left} />
    <MarkdownRegion region={regions.right} />
  </div>
</div>
```
:::

:::slot right
:::steps
- `layout.jsx` gets the text of each slot and puts it in its place.
- It also gets the slide's settings: the comparison frames the side named in `emphasis`.
:::
:::

:::notes
Shortened from `extensions/comparison/layout.jsx`. Write code only when a layout has to react to its settings or draw something of its own.
:::

---
:::meta
layout: comparison
id: same-layout-other-settings
props:
  ratio: [1, 1]
  emphasis: left
:::
# The same layout, other settings

:::slot left
## `emphasis: left`

The frame has changed sides.
:::

:::slot right
## `ratio: [1, 1]`

Both sides are equally wide.
:::

:::notes
Compare it with the first slide: the same files, only two settings changed. `extension.toml` lists which settings there are and what they accept, and `mdeck check` names a wrong one.
:::

---
:::meta
layout: focus
id: use-it-everywhere
:::
# Arrange it once, fill it *every time*.

:::notes
Three commands help from here:

- `mdeck list layouts slides.md` shows the deck's own layouts beside mdeck's.
- `mdeck starter comparison slides.md` prints a slide to start from.
- `mdeck check slides.md` finds mistakes in a layout and in the slides that use it.

To use a layout in another talk, copy its folder into that talk's `extensions` folder.
:::
