import test from 'node:test'
import assert from 'node:assert/strict'
import { h } from 'preact'
import { jsx } from 'preact/jsx-runtime'
import '../src/runtime/preactCompat.js'

test('numbers for lengths in a style are pixels, others stay numbers', () => {
  const style = { width: 120, marginTop: -4, padding: 0, opacity: 0.5, lineHeight: 1.4, flex: 1, zIndex: 3, gridRow: 2, '--n': 7, color: 'red' }
  const before = { ...style }
  for (const create of [h, jsx]) {
    assert.deepEqual(create('div', { style }).props.style, { ...before, width: '120px', marginTop: '-4px', padding: '0px' })
  }
  assert.deepEqual(style, before, 'the style object of the component is unchanged')
  assert.equal(h('div', { style: 'width: 3px' }).props.style, 'width: 3px')
})

test('components keep their defaultProps', () => {
  const Box = () => null
  Box.defaultProps = { size: 2, label: 'a' }
  for (const create of [h, jsx]) assert.deepEqual({ ...create(Box, { size: undefined, label: null }).props }, { size: 2, label: null })
})

test("a drawing's attributes may be written as React has them", () => {
  for (const create of [h, jsx]) {
    assert.deepEqual({ ...create('text', { textAnchor: 'middle', strokeWidth: 3, viewBox: '0 0 1 1', textContent: 'a' }).props }, { viewBox: '0 0 1 1', textContent: 'a', 'text-anchor': 'middle', 'stroke-width': 3 })
  }
})
