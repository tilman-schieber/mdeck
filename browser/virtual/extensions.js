// virtual:mdeck-extensions: mdeck's own, built in, and the deck's.
import * as builtin from 'virtual:mdeck-extensions'
import { registry } from '../deck.js'
import { deckComponent, styleText } from '../code.jsx'

const own = kind => Object.values(registry()[kind]).filter(record => record.source === 'local')
const withOwn = (kind, entry) => {
  const known = { ...builtin[kind], ...Object.fromEntries(own(kind).map(record => [record.id, { manifest: record.manifest, ...entry(record) }])) }
  return Object.fromEntries(Object.keys(registry()[kind]).map(id => [id, known[id]]))
}

export const layouts = withOwn('layouts', ({ files }) => ({ render: deckComponent(files.layout, { styles: files.styles, otherwise: builtin.layouts.generic.render }) }))
export const themes = withOwn('themes', ({ files }) => ({ load: async () => files.styles.map(styleText).join('\n') }))
export const palettes = withOwn('palettes', () => ({}))
export const dataviews = withOwn('dataviews', ({ files }) => ({ render: deckComponent(files.view, { styles: files.styles }) }))
