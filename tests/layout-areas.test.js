import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from 'smol-toml'
import { validateManifest } from '../src/extensions/manifest.js'
import { generateExtensionsModule } from '../src/build/slidesPlugin.js'
import { builtInRegistry } from '../src/extensions/discover.js'
import { AREA_KINDS, areaStarter } from '../src/layouts/areas.js'
import { parseSlides } from '../src/core/parseSlides.js'
import { validateDeck } from '../src/core/validateDeck.js'
import { changeLayout } from '../src/editor/model.js'
import * as layouts from '../src/editor/layouts.js'

const check = raw => validateManifest(raw, { file: 'extension.toml', dir: '/x', folderName: raw.id, fileExists: () => false })
const manifest = (areas, more = {}) => ({ schema: 1, kind: 'layout', id: 'own', title: 'Own', areas, ...more })
const place = { x: 5, y: 5, width: 40, height: 20 }
const margins = { x: 6, y: 6 }
const builtIn = Object.fromEntries(Object.values(builtInRegistry().layouts).map(record => [record.id, record.manifest]))

test('a layout made of areas needs no layout.jsx and says its regions itself', () => {
  const { manifest: read, files } = check(manifest([{ kind: 'title', ...place }, { kind: 'picture', name: 'photo', fit: 'contain', ...place }, { kind: 'slot', name: 'aside', label: 'Remark', ...place }]))
  assert.deepEqual(read.regions, { body: { description: 'Heading' }, photo: { description: 'Photo', picture: true }, aside: { description: 'Remark' } })
  assert.equal(files.layout, null)
  const code = generateExtensionsModule({ layouts: { own: { id: 'own', manifest: read, files } }, themes: {}, palettes: {} })
  assert.match(code, /"own": \{ manifest: \{.*\} \}/)
  assert.doesNotMatch(code, /import L/)
})

test('mistakes in areas are named with their place', () => {
  const fails = (areas, message, more) => assert.throws(() => check(manifest(areas, more)), message)
  fails([], /areas: must be a list/)
  fails([{ kind: 'circle', ...place }], /areas\[0\]\.kind: kind must be one of: title/)
  fails([{ kind: 'title', x: 1, y: 1, width: 5 }], /areas\[0\]\.height: is required/)
  fails([{ kind: 'title', ...place, x: 120 }], /areas\[0\]\.x: must be a number from 0 to 100/)
  fails([{ kind: 'title', ...place }, { kind: 'title', ...place }], /areas\[1\]: a layout has one title area/)
  fails([{ kind: 'slot', name: 'a', ...place }, { kind: 'picture', name: 'a', ...place }], /areas\[1\]\.name: "a" is the name of another area/)
  fails([{ kind: 'slot', name: 'body', ...place }], /areas\[0\]\.name/)
  fails([{ kind: 'box', text: 'x', ...place }], /areas\[0\]\.text: not a setting of a box area/)
  fails([{ kind: 'text', color: '#f00', ...place }], /areas\[0\]\.color: must be one of: bg/)
  fails([{ kind: 'title', ...place }], /regions: a layout with \[\[areas\]\]/, { regions: { body: {} } })
})

test('a draft becomes a manifest file and back, for every built-in layout to start from', () => {
  for (const from of [...Object.values(builtIn), { id: 'blank', frame: 'standard' }]) {
    const draft = layouts.draftFrom(from, { margins, taken: new Set(['mine']), title: 'Mine' })
    assert.equal(draft.id, 'mine-2')
    const { manifest: read } = check(parse(layouts.layoutToml(draft)))
    assert.deepEqual({ ...read, starter: areaStarter(read) }, layouts.draftManifest(draft), from.id)
    for (const area of draft.areas) assert.ok(area.x + area.width <= 100.01 && area.y + area.height <= 100.01)
    for (const name of Object.keys(from.regions ?? {})) assert.ok(read.regions[name], `${from.id} keeps ${name}`)
    for (const empty of [false, true]) {
      const deck = parseSlides(`---\n${areaStarter(read, { empty })}`)
      assert.deepEqual(validateDeck(deck, { layouts: { 'mine-2': read } }).filter(d => d.severity !== 'warning'), [])
    }
  }
})

test('new, copied and moved areas', () => {
  let areas = []
  for (const kind of AREA_KINDS) ({ areas } = layouts.addArea(areas, kind))
  assert.equal(areas[0].kind, 'box', 'a box goes behind')
  check(manifest(areas))
  const title = areas.findIndex(area => area.kind === 'title')
  const copy = layouts.copyArea(areas, title)
  assert.equal(copy.areas[copy.index].kind, 'slot', 'a second title is a text of its own')
  check(manifest(copy.areas))
  assert.equal(layouts.moveArea(areas, 0, 99).areas.at(-1).kind, 'box')
  assert.equal('size' in layouts.setArea([{ kind: 'text', size: 5 }], 0, { size: undefined })[0], false)
})

test('places snap to lines and stay on the slide', () => {
  const other = { x: 40, y: 40, width: 20, height: 20 }
  const moved = layouts.snap({ x: 40.5, y: 70, width: 30, height: 10 }, [other])
  assert.equal(moved.place.x, 40)
  assert.deepEqual(moved.lines, [{ axis: 'x', at: 40 }])
  const pulled = layouts.snap({ x: 10, y: 10, width: 29.6, height: 7 }, [other], { edges: { x: 1, y: 0 } })
  assert.equal(pulled.place.width, 30)
  assert.equal(pulled.place.x, 10)
  assert.deepEqual(layouts.dragEdge(place, { x: -1, y: 1 }, 50, 90), { x: 44, y: 5, width: 1, height: 95 })
  assert.deepEqual(layouts.keepOn({ x: 90, y: -5, width: 20, height: 10 }), { x: 80, y: 0, width: 20, height: 10 })
})

test('a slide keeps its picture and texts when its layout becomes one made of areas, and back', () => {
  const own = id => layouts.draftManifest(layouts.draftFrom(builtIn[id], { margins, taken: new Set(), title: 'Own' }))
  let deck = parseSlides('---\n:::meta\nlayout: image-text\nprops:\n  image: a b.png\n  alt: A tree\n  fit: contain\n:::\n# Tree\n\nWords\n')
  let next = changeLayout(deck, deck.slides[0].id, 'own', own('image-text'))
  assert.match(next, /:::slot picture\n!\[A tree\]\(<a b\.png>\)\n:::/)
  assert.doesNotMatch(next, /props/)
  deck = parseSlides(next)
  assert.deepEqual(validateDeck(deck, { layouts: { own: own('image-text') } }), [])
  next = changeLayout(deck, deck.slides[0].id, 'image-text', builtIn['image-text'])
  assert.match(next, /image: a b\.png/)
  assert.doesNotMatch(next, /:::slot/)

  // Texts go into the areas that are there; what has none stays on the slide.
  deck = parseSlides('---\n:::meta\nlayout: split\n:::\n# Two\n\n:::slot left\nL\n:::\n\n:::slot right\nR\n:::\n')
  const one = layouts.draftManifest({ id: 'own', title: 'Own', description: '', frame: 'standard', areas: [{ kind: 'title', ...place }, { kind: 'slot', name: 'text-1', ...place }] })
  next = parseSlides(changeLayout(deck, deck.slides[0].id, 'own', one)).slides[0]
  assert.equal(next.regions['text-1'].content.trim(), 'L')
  assert.match(next.regions.body.content, /# Two\s+R/)
})

test('all slides of a layout change together', () => {
  const deck = parseSlides('---\n# A\n\n---\n:::meta\nlayout: focus\n:::\n# B\n\n---\n# C\n')
  const own = layouts.draftManifest(layouts.draftFrom(builtIn.generic, { margins, taken: new Set(), title: 'Own' }))
  assert.equal(layouts.usesOf(deck, 'generic'), 2)
  const next = parseSlides(layouts.changeLayouts(deck, 'generic', 'own', own))
  assert.deepEqual(next.slides.map(slide => slide.meta.layout), ['own', 'focus', 'own'])
  const taken = (on, slide) => parseSlides(layouts.takeLayout(deck, { on, slide, from: 'generic' }, own)).slides.map(slide => slide.meta.layout)
  assert.deepEqual(taken('slide', 1), [undefined, 'own', undefined], 'whatever layout the slide had')
  assert.deepEqual(taken('all', 1), ['own', 'focus', 'own'])
  assert.deepEqual(taken('new', 1), [undefined, 'focus', 'own', undefined])
  assert.deepEqual(taken('none', 1), [undefined, 'focus', undefined])
  assert.equal(layouts.freeId('Größe & Übung', new Set()), 'grosse-ubung')
})
