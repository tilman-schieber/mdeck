import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSlides } from '../src/core/parseSlides.js'
import { findText, replaceText } from '../src/editor/findText.js'

const source = `---
meta:
  title: Garden year
  author: Jo
---

:::meta
layout: title
section: The garden
:::
# Garden year

![A garden](./img/garden.png)

:::notes
Say hello to the garden club.
:::

---

:::meta
layout: image-text
props:
  image: ./img/garden.jpg
  alt: The garden in May
:::
## **Garden** work

<poll room="garden" question="Which garden?">

- My garden
- None

</poll>

<data src="garden.csv" show="bar" highlight="Garden" />

See [the garden](https://garden.org) and @garden2020, gardening.

\`\`\`python garden
print("garden")
\`\`\`
`
const deck = parseSlides(source)
const all = { text: 'garden', matchCase: false, wholeWords: false }

test('words are found on slides, in settings, notes and the talk, and not in what makes the slides work', () => {
  const found = findText(deck, all)
  assert.deepEqual(found.map(({ slide, kind, before, match, after }) => [slide, kind, `${before}[${match}]${after}`]), [
    [null, 'talk', '[Garden] year'],
    [0, 'setting', 'The [garden]'],
    [0, 'text', '# [Garden] year'],
    [0, 'text', '![A [garden]](./img/garden.png)'],
    [0, 'notes', 'Say hello to the [garden] club.'],
    [1, 'setting', 'The [garden] in May'],
    [1, 'text', '## **[Garden]** work'],
    [1, 'text', 'Which [garden]?'],
    [1, 'text', '- My [garden]'],
    [1, 'text', '[Garden]'],
    [1, 'text', 'See [the [garden]](https://garden.org) and @garden2020, g'],
    [1, 'text', '/garden.org) and @garden2020, [garden]ing.'],
    [1, 'text', 'print("[garden]")'],
  ])
  assert.equal(findText(deck, { ...all, matchCase: true, text: 'Garden' }).length, 4)
  assert.equal(findText(deck, { ...all, wholeWords: true }).length, 12)
  assert.deepEqual(findText(deck, { ...all, text: '' }), [])
  assert.deepEqual(findText(deck, { ...all, text: '(.*' }), [])
})

test('others take their place everywhere, and the rest of the talk stays as it was', () => {
  const next = replaceText(deck, all, 'park')
  assert.equal(next, source
    .replace('title: Garden year', 'title: Park year').replace('section: The garden', 'section: The park').replace('# Garden year', '# Park year').replace('![A garden]', '![A park]').replace('the garden club', 'the park club')
    .replace('alt: The garden', 'alt: The park').replace('**Garden**', '**Park**').replace('Which garden?', 'Which park?').replace('My garden', 'My park').replace('highlight="Garden"', 'highlight="Park"').replace('[the garden]', '[the park]').replace('gardening', 'parking').replace('print("garden")', 'print("park")'))
  assert.deepEqual(findText(parseSlides(next), all), [])
})

test('one place alone, a longer word that holds the old one, and signs that mean something', () => {
  const [, , , , , , , question] = findText(deck, all)
  const one = replaceText(deck, all, 'garden "A & B" $&', question)
  assert.equal(one, source.replace('Which garden?', 'Which garden &quot;A &amp; B&quot; $&amp;?'.replace(/\$/g, '$$$$')))
  assert.equal(parseSlides(one).slides.length, 2)
  assert.equal(replaceText(parseSlides('# a\n\na a\n'), { text: 'a' }, 'aa'), '# aa\n\naa aa\n')
  const title = parseSlides(replaceText(deck, { text: 'Garden year' }, 'Bees: a "story"'))
  assert.equal(title.deckConfig.meta.title, 'Bees: a "story"')
  assert.match(title.source, /\n# Bees: a "story"\n/)
})

test('slides of another file are left alone', () => {
  assert.deepEqual(findText(parseSlides('---\ninclude: other.md\n---\n\n# other\n'), { text: 'nowhere' }), [])
})
