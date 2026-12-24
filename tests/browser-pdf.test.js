import test from 'node:test'
import assert from 'node:assert/strict'
import { pdfFile } from '../browser/pdfFile.js'

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
const page = more => ({ jpeg, pixels: [3840, 2160], width: 1920, height: 1080, ...more })

test('a PDF has a page for each slide, its words, its links and a table that fits', () => {
  const words = [{ text: 'Größe', x: 100, y: 50, width: 200, height: 40 }, { text: '😀', x: 0, y: 0, width: 40, height: 40 }]
  const bytes = pdfFile([page({ words, links: [{ url: 'https://example.org/a_(b)?ü', x: 0, y: 0, width: 192, height: 108 }] }), page()], { title: 'Übung (1)', lang: 'de' })
  const text = Buffer.from(bytes).toString('latin1')
  assert.match(text, /\/Count 2 /)
  assert.match(text, /\/MediaBox \[0 0 1440 810\]/)
  assert.match(text, /\/URI \(https:\/\/example\.org\/a_\\\(b\\\)\?%C3%BC\)/)
  assert.match(text, /\/Rect \[0 729 144 810\]/)
  assert.match(text, /<00f6>/, 'ö is known')
  assert.match(text, /<d83dde00>/, 'and what lies beyond 16 bits')
  assert.match(text, /\/Lang \(de\)/)
  // Every object is where the table says.
  const start = Number(/startxref\n(\d+)/.exec(text)[1])
  const table = text.slice(start).split('\n').slice(3).filter(line => / n $/.test(line))
  table.forEach((line, i) => assert.ok(text.slice(Number(line.slice(0, 10))).startsWith(`${i + 1} 0 obj\n`), `object ${i + 1}`))
  assert.match(text, new RegExp(`/Size ${table.length + 1} `))
})

test('a deck with more letters than one font holds uses several', () => {
  const words = [{ text: Array.from({ length: 600 }, (_, i) => String.fromCharCode(0x4e00 + i)).join(''), x: 0, y: 0, width: 900, height: 40 }]
  const text = Buffer.from(pdfFile([page({ words })])).toString('latin1')
  assert.deepEqual([...text.matchAll(/\/Name \/F(\d)/g)].map(match => match[1]), ['0', '1', '2'])
})
