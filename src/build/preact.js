// Preact in Vite: automatic JSX, hot reload that keeps component state, and
// `preact/debug` while developing. It stands in for @preact/preset-vite, which
// always installs a prerenderer mdeck never uses, along with that prerenderer's
// security advisories (npm `overrides` here would not reach people's installs).
import prefresh from '@prefresh/vite'
import { posix } from 'node:path'
import { normalizePath } from 'vite'

const withoutQuery = url => url.split('?', 1)[0]

export default function preact() {
  return [jsxPlugin(), debugPlugin(), prefresh()]
}

function jsxPlugin() {
  return {
    name: 'mdeck:preact-jsx',
    enforce: 'pre',
    config: () => ({
      oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
      optimizeDeps: {
        include: ['preact', 'preact/jsx-runtime', 'preact/jsx-dev-runtime'],
        rolldownOptions: { transform: { jsx: { runtime: 'automatic' } } },
      },
      // Deck components may use packages written for React.
      resolve: {
        alias: {
          'react-dom/test-utils': 'preact/test-utils',
          'react-dom': 'preact/compat',
          'react/jsx-runtime': 'preact/jsx-runtime',
          react: 'preact/compat',
        },
      },
    }),
  }
}

// Imports `preact/debug` ahead of everything else in the script an HTML page
// loads, so mistakes in a component are explained in the browser console.
function debugPlugin() {
  let root
  let enabled = false
  let entry = null
  return {
    name: 'mdeck:preact-debug',
    enforce: 'pre',
    config: () => ({ optimizeDeps: { include: ['preact/debug', 'preact/devtools'] } }),
    configResolved(config) {
      root = normalizePath(config.root)
      enabled = !config.isProduction
    },
    resolveId(url, importer = '') {
      const id = withoutQuery(url)
      if (enabled && !entry && importer.endsWith('.html') && /\.[cm]?[jt]sx?$/.test(id) && !id.includes('node_modules')) entry = posix.join(root, id)
    },
    transform(code, url) {
      if (entry && withoutQuery(url) === entry) return `import "preact/debug";\n${code}`
    },
  }
}
