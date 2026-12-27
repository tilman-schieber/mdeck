import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { createServer as createHttpServer } from 'node:http'
import { createServer } from 'vite'
import { baseConfig } from '../src/build/config.js'

const base = baseConfig('docs/site/examples/custom-layouts/slides.md')
const vite = await createServer({ ...base, server: { ...base.server, middlewareMode: true, hmr: { server: createHttpServer() } }, optimizeDeps: { noDiscovery: true, include: [] }, cacheDir: mkdtempSync(resolve(tmpdir(), 'mdeck-vite-cache-')), appType: 'custom' })
after(() => vite.close())

test('the dev server loads preact/debug first in the script of the page, and only there', async () => {
  await vite.pluginContainer.resolveId('/main.jsx', resolve(vite.config.root, 'index.html'))
  const entry = await vite.transformRequest('/main.jsx')
  assert.match(entry.code.match(/\bimport\b[^.].*?;/)[0], /preact[/_]debug/)
  const component = await vite.transformRequest('/JoinOverlay.jsx')
  assert.doesNotMatch(component.code, /preact[/_]debug/)
})

test('components hot reload with their state', async () => {
  const { code } = await vite.transformRequest('/JoinOverlay.jsx')
  assert.match(code, /__PREFRESH__/)
  assert.match(code, /import\.meta\.hot\.accept/)
})

test('code written for React gets Preact', async () => {
  for (const name of ['react', 'react-dom', 'react/jsx-runtime']) {
    const { id } = await vite.pluginContainer.resolveId(name, resolve(vite.config.root, 'main.jsx'))
    assert.match(id, /\/(preact\/|preact_)/, name)
  }
})
