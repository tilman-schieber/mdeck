import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSlides } from '../src/core/parseSlides.js'
import { renameTalk } from '../src/editor/model.js'
import { shownKeys } from '../src/editor/keys.js'

const renamed = (source, title) => renameTalk(parseSlides(source), title)

test('a new title of the talk is also on the title slide that said the old one', () => {
  const source = '---\nmeta:\n  title: "Bees"\n  author: "Jo"\n---\n\n---\n:::meta\nlayout: title\n:::\n# Bees\n\n---\n# Bees\n'
  const next = parseSlides(renamed(source, 'Bees: "in" $& town'))
  assert.equal(next.deckConfig.meta.title, 'Bees: "in" $& town')
  assert.equal(next.deckConfig.meta.author, 'Jo')
  assert.match(next.source, /layout: title\n:::\n# Bees: "in" \$& town\n\n---\n# Bees\n$/)
})

test('a title slide with words of its own keeps them', () => {
  const next = renamed('---\nmeta:\n  title: Bees\n---\n\n# Welcome\n', 'Wasps')
  assert.match(next, /# Welcome\n$/)
  assert.equal(parseSlides(next).deckConfig.meta.title, 'Wasps')
})

test('a talk without a title gets one', () => {
  const next = parseSlides(renamed('# One\n', 'Two'))
  assert.equal(next.deckConfig.meta.title, 'Two')
  assert.match(next.source, /# One\n$/)
})

test('keys are written as on the computer they are for', () => {
  assert.equal(shownKeys('⇧⌘Z', true), '⇧⌘Z')
  assert.equal(shownKeys('⇧⌘Z', false), 'Ctrl+Shift+Z')
  assert.equal(shownKeys('⌘↩', false), 'Ctrl+Enter')
  assert.equal(shownKeys('⌥↑', false), 'Alt+↑')
})
