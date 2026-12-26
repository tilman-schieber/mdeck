import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addColumn, asWords, columnCount, readFormula, removeColumn, writeFormula } from '../src/editor/objects.js'
import { codeFilesIn, readCodeFile } from '../src/editor/codeFile.js'
import { isOnlineVideo, playerAddress } from '../src/core/videoAddress.js'
import { svgTheme } from '../src/core/svgCheck.js'
import { hl } from '../src/components/highlight.js'

const file = (name, content) => new File([content], name)

test('a code file gives its text and its language', async () => {
  assert.deepEqual(await readCodeFile(file('fit.py', '\uFEFF\r\ndef f(x):\r\n    return x\r\n\r\n')), { language: 'python', code: 'def f(x):\n    return x' })
  assert.equal((await readCodeFile(file('Main.JAVA', 'class A {}'))).language, 'java')
  assert.equal((await readCodeFile(file('Makefile', 'all:'))).language, 'text')
  await assert.rejects(readCodeFile(file('a.ipynb', '{}')), /notebook/)
  await assert.rejects(readCodeFile(file('a.py', 'x'.repeat(70000))), /too long/)
  await assert.rejects(readCodeFile(file('a.png', new Uint8Array([137, 80, 0, 0]))), /not a file of text/)
  assert.deepEqual(codeFilesIn({ files: [file('a.py', ''), file('b.csv', ''), file('c.png', '')] }).map(({ name }) => name), ['a.py'])
})

test('every language the editor offers has colors', () => {
  for (const language of ['python', 'javascript', 'typescript', 'jsx', 'bash', 'css', 'json', 'sql', 'java', 'c', 'cpp', 'r', 'rust', 'go']) assert.match(hl('if (x == 1) { return "a" }', language), /class="token/, language)
  assert.equal(hl('a < b', 'text'), 'a &lt; b')
})

test('a formula that ends in a backslash stays a formula while it is typed', () => {
  assert.equal(writeFormula('a + \\'), '$$\na + \\ \n$$')
  assert.equal(writeFormula('a \\\\'), '$$\na \\\\\n$$', 'two of them are a new line')
  assert.equal(readFormula(writeFormula('a + \\')), 'a + \\')
})

test('a column that was only added goes again, and one with words is kept', () => {
  const two = ':::columns\nLeft\n+++\nRight\n:::'
  assert.equal(columnCount(addColumn(two)), 3)
  assert.equal(removeColumn(addColumn(two)), two)
  assert.match(removeColumn(two), /Left[\s\S]*Right/)
})

test('the address of a video, and names as words', () => {
  assert.ok(isOnlineVideo('https://youtu.be/abc') && isOnlineVideo('https://vimeo.com/12') && !isOnlineVideo('https://example.org/film'))
  assert.equal(playerAddress('https://youtu.be/abc', true), 'https://www.youtube.com/embed/abc?rel=0&autoplay=1&mute=1')
  assert.equal(playerAddress('https://example.org/film'), 'https://example.org/film')
  assert.equal(asWords('start-value'), 'Start value')
})

test('whether a drawing follows the theme', () => {
  assert.deepEqual(svgTheme('<svg><rect fill="var(--ink, #222)"/><path stroke="#f00"/></svg>'), { themed: true, fixed: 1 })
  assert.deepEqual(svgTheme('<svg><!-- var(--ink) --><rect fill="#222"/></svg>'), { themed: false, fixed: 1 })
})
