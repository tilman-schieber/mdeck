import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer as createHttpServer } from 'node:http'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import preact from '../src/build/preact.js'
import { loadRegistry, manifestsOf } from '../src/extensions/discover.js'

const server = await createServer({ configFile: false, plugins: [preact()], server: { middlewareMode: true, hmr: { server: createHttpServer() } }, optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: mkdtempSync(resolve(tmpdir(), 'mdeck-vite-cache-')), appType: 'custom' })
after(() => server.close())
const { chartSetting, stepsOf } = await server.ssrLoadModule('/src/editor/components/chartChoices.jsx')
const views = Object.values(manifestsOf(loadRegistry(resolve('examples/slides.md')), 'dataview')).filter(view => view.source !== 'local')

test('each fixed choice of a chart is offered as a drawing, the default first', () => {
  assert.ok(views.length >= 7)
  for (const view of views) for (const [name, schema] of Object.entries(view.properties ?? {})) {
    const setting = chartSetting(view, name, schema)
    assert.ok(setting?.label, `${view.id} ${name} has a label`)
    if (!schema.enum) continue
    assert.deepEqual(setting.options.map(({ id }) => id || schema.default).sort(), [...schema.enum].sort(), `${view.id} ${name}`)
    assert.equal(setting.options[0].id, '')
    assert.ok(setting.options.every(({ title, picture }) => title && picture))
  }
})

test('how a chart appears offers what it can do', () => {
  assert.deepEqual(stepsOf({ id: 'bar', steps: ['rows', 'series'] }).map(({ id }) => id), ['', 'rows', 'series'])
  assert.deepEqual(stepsOf({ id: 'table', steps: ['rows'] }).map(({ id }) => id), ['', 'rows'])
})

test("a chart of the deck's own is not taken for mdeck's", () => {
  assert.equal(chartSetting({ id: 'bar', source: 'local' }, 'values', { enum: ['a'], default: 'a' }), null)
})
