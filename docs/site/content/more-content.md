# Tables, tips, and more

Besides headings and lists, slides can hold tables, callouts, columns, citations, QR codes, formulas and code. Use these when they make an idea easier to understand. Your assistant knows all of them; ask for the content rather than the format:

```prompt
Compare the three sampling methods in a small table, add a warning
about contamination, and show the rate equation as a formula.
```

The examples below show what each looks like in the file.

## Make a table

A table compares things side by side. Vertical lines separate the columns:

```markdown
| Activity | Bring |
|---|---|
| Planting | Gloves |
| Planning | A notebook |
| Lunch | Something to share |
```

Keep tables small enough to read from the back of the room.

For numbers, especially ones you might also want as a chart, use a `<data>` tag instead: see [Show data: tables and charts](data.html).

## Add a tip or reminder

A callout is a short note with a visible label. Choose `note`, `tip`, `important`, `warning`, or `caution`:

```markdown
:::tip
Bring a spare copy of your presentation.
:::
```

Add your own label after the type if you prefer:

```markdown
:::note Before we begin
Please put your phone on silent.
:::
```

With `lang: de` in the settings for the whole presentation, tips and reminders get German labels, as do the buttons people see when you share the slides. You can also customize individual labels:

```yaml
lang: de
callouts:
  tip: "Gut zu wissen"
```

## Put ordinary content in columns

For two or more equal-width columns within a slide, use a columns block. The `+++` line starts the next column:

```markdown
# What to bring

:::columns
## For the garden
- Gloves
- Water
+++
## For the meeting
- Notebook
- Questions
:::
```

You can put a tip inside a column. Give each opening block its own closing `:::` line. For unequal widths, write a number for each column: `:::columns 2 1` makes the first twice as wide as the second.

## Draw steps, a timeline or boxes with arrows

In the editor, choose **Steps**, **Timeline**, **Cycle**, **Tree** or **Boxes and arrows** under **More**: see [Diagrams](editing.html#diagrams). In Markdown, a diagram is a list:

```markdown
:::diagram process
- Sow
  - In March
- Water {accent}
- Harvest
:::
```

The other kinds are `timeline`, `cycle`, `tree` and `boxes`. The points below a point are its text, `{accent}` fills a box with the accent color, and `:::diagram process steps` shows one step at a time. The [authoring reference](https://github.com/tilman-schieber/mdeck/blob/main/docs/reference/authoring.md#diagrams) explains how boxes are placed and connected.

## Cite a source

A footnote puts a short reference near the bottom of the slide:

```markdown
This finding comes from our neighborhood survey.[^survey]

[^survey]: Garden team survey, May 2026.
```

The name inside the brackets connects the sentence to its source. Give each source a different name.

In the editor, **Sources** on the right edge does all of this without Markdown: see [Cite your sources](editing.html#cite-your-sources).

If you keep your sources in Zotero or another reference manager, export them as a `.bib` file next to the deck and cite them by their keys. The slide shows a short citation and lists the full reference at its bottom; a slide with `<bibliography />` lists them all:

```markdown
---
bibliography: refs.bib
---
# Results

Gardens cool the street [@smith2020, p. 12].

---
# Sources

<bibliography />
```

- `[@smith2020, p. 12]` adds a page, `[see @smith2020; @doe2019]` cites two works at once, and `@smith2020` in a sentence reads "Smith et al. (2020)".
- `csl: vancouver` numbers the works instead; `harvard1` is built in too, and any style from the [Zotero style repository](https://www.zotero.org/styles) works as a `.csl` file next to the deck. Words such as "p." follow the deck's `lang`.
- Besides `.bib`, a CSL-JSON file (`.json`) or a Typst Hayagriva file (`.yml`) works, and `bibliography:` takes a list of several.
- A long list goes over two slides with `<bibliography part="1/2" />` and `<bibliography part="2/2" />`.
- A key that is not in the file shows as `@key?`, and `mdeck check` names it.

## Add a QR code

A QR code lets people open a link on their phones. Replace the address below with your own:

```html
<qrcode url="https://example.com" size="240" />
```

`size` sets its width in slide pixels. The code takes the slide's text colour on the slide's background, so it fits every theme. If a scanner struggles, give it a white background with `--qr-bg: #fff` and `--qr-ink: #000` in a theme or a `style` around it. Keep enough space around it, and test it on the screen you will use.

To ask the audience a question instead, a poll shows its own QR code and the answers as they come in, and `<qrcode join />` shows the join code for all your questions at once. See [Ask your audience](audience.html).

## Show a formula

Formulas use a notation called LaTeX. For a formula in a sentence, put it between dollar signs:

```markdown
The area is $A = \pi r^2$.
```

A formula may stand right against other characters, as in `$x$-axis` or `($a$)`, but not before a digit, so `$5 and $10` stay two prices. For a dollar sign inside a sentence, write `\$`. `mdeck check` warns about a formula that cannot be drawn and about a `$` that starts none, also in speaker notes.

For a formula on its own line, use two dollar signs above and below it:

```markdown
$$
A = \pi r^2
$$
```

## Show a code example

If your talk includes programming, put the example between lines of three backticks. The language name helps mdeck color the code:

````markdown
```python
print("Hello, everyone!")
```
````

You can add `copy` to show a copy button. For JavaScript and Python, `live` adds a Run button and `editable` lets you change the example while presenting:

````markdown
```python live editable copy
print(2 + 2)
```
````

Live Python downloads its runtime the first time it runs, so it needs an internet connection. Code runs in a page of its own, closed off from your slides, notes and keys, so it can print results but not change the slide; for that, use a [component](components.html). Keep examples quick to run: a long one can slow the browser down.
