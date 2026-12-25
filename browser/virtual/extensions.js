// virtual:mdeck-extensions: mdeck's own, built in, those installed in
// this browser and the deck's.
import * as builtin from 'virtual:mdeck-extensions'
import { registry as all, embedded, deck } from '../deck.js'
import { deckLookOnly } from '../../src/extensions/appearance.js'
import { parseSlides } from '../../src/core/parseSlides.js'
import { deckComponent, styleText } from '../code.jsx'

const registry = () => embedded ? deckLookOnly(all(), parseSlides(deck.source).deckConfig) : all()
const own = kind => Object.values(registry()[kind]).filter(record => record.source !== 'built-in')
const withOwn = (kind, entry) => {
  const known = { ...builtin[kind], ...Object.fromEntries(own(kind).map(record => [record.id, { manifest: record.manifest, ...entry(record) }])) }
  return Object.fromEntries(Object.keys(registry()[kind]).map(id => [id, known[id]]))
}

export const layouts = withOwn('layouts', ({ files, manifest }) => manifest.areas ? {} : ({ render: deckComponent(files.layout, { styles: files.styles, otherwise: builtin.layouts.generic.render, layout: true }) }))
export const themes = withOwn('themes', ({ files }) => ({ load: async () => files.styles.map(styleText).join('\n') }))
export const palettes = withOwn('palettes', () => ({}))
export const dataviews = withOwn('dataviews', ({ files }) => ({ render: deckComponent(files.view, { styles: files.styles }) }))
