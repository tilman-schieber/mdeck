// What a deck's own code may import, under the names it uses in `mdeck run`.
import * as preact from 'preact'
import * as hooks from 'preact/hooks'
import * as jsxRuntime from 'preact/jsx-runtime'
import * as compat from 'preact/compat'
import * as component from '../src/runtime/component.js'
import * as layout from '../src/layouts/layoutApi.jsx'
import * as dataview from '../src/dataviews/api.js'
import * as live from '../src/live/client.js'
import { provide } from './code.jsx'

provide({
  preact, 'preact/hooks': hooks, 'preact/jsx-runtime': jsxRuntime, 'preact/compat': compat,
  react: compat, 'react-dom': compat, 'react/jsx-runtime': jsxRuntime,
  'mdeck/component': component, 'mdeck/layout': layout, 'mdeck/dataview': dataview, 'mdeck/live': live,
})
