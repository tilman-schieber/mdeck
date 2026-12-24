import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { pictureName, savePicture } from '../src/build/pictures.js'
import { placePictures } from '../src/editor/model.js'
import { parseSlides } from '../src/core/parseSlides.js'

test('names are safe in Markdown and take the extension of the type', () => {
  assert.equal(pictureName('Mein Föto (1).JPEG', '.jpg'), 'mein-foto-1.jpg')
  assert.equal(pictureName('../../etc/passwd', '.png'), 'etc-passwd.png')
  assert.equal(pictureName('写真.png', '.png'), 'picture.png')
  assert.equal(pictureName(null, '.png'), 'picture.png')
})

test('a picture goes to img/ once; another of that name gets a number', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'mdeck-pictures-'))
  const save = data => savePicture(dir, { name: 'image.png', type: 'image/png', data: Buffer.from(data) })
  assert.equal(save('a').path, './img/image.png')
  assert.deepEqual([save('a').path, save('a').added], ['./img/image.png', false])
  assert.equal(save('b').path, './img/image-2.png')
  assert.equal(readFileSync(resolve(dir, 'img/image.png'), 'utf8'), 'a')
  assert.deepEqual(readdirSync(resolve(dir, 'img')).sort(), ['image-2.png', 'image.png'])
  assert.throws(() => savePicture(dir, { name: 'x.html', type: 'text/html', data: Buffer.from('x') }), { status: 415 })
  assert.throws(() => save(''), { status: 400 })
})

test('pictures land where the layout shows them, or in the text', () => {
  const layout = { properties: { image: { type: 'string' } } }
  const place = (source, ...rest) => { const deck = parseSlides(source); return parseSlides(placePictures(deck, deck.slides[0].id, ...rest)).slides[0] }
  const onLayout = place(':::meta\nlayout: image-text\n:::\n# A\n', ['a.png', 'b.png'], layout)
  assert.equal(onLayout.authoredMeta.props.image, 'a.png')
  assert.match(onLayout.content, /# A\n\n!\[\]\(b\.png\)/)
  assert.equal(place(':::meta\nlayout: title\nimage: old.png\n:::\n# A\n', ['a.png'], layout).authoredMeta.image, 'a.png')
  assert.match(place('# A\n\nText\n', ['a.png'], {}).content, /Text\n\n!\[\]\(a\.png\)/)
  assert.match(place(':::meta\nlayout: split\n:::\n# A\n\n:::slot left\nL\n:::\n', ['a.png'], layout, { region: 'left', caret: 1 }).regions.left.content, /^L\n\n!\[\]\(a\.png\)/)
})
