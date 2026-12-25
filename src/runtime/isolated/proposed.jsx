// Interactive parts an AI proposed, for the editor's preview: each as a
// component that draws it in a frame of its own (IsolatedPart.jsx).
import { h } from 'preact'
import { IsolatedPart } from './IsolatedPart.jsx'
import { setProposedParts } from '../registry.jsx'

/**
 * The function that takes `overrides.parts`: { tag: { name, entry, bundle } }.
 * `tell` hears of each part once it is drawn, or what went wrong with it:
 * { deckPart: { tag, problem } }.
 */
export function partOverrides(tell) {
  const made = new Map()
  return parts => {
    const next = {}
    for (const [tag, { name, entry, bundle }] of Object.entries(parts ?? {})) {
      // The same code stays the same component, which keeps its state.
      const key = JSON.stringify([tag, bundle])
      if (!made.has(key)) made.set(key, props => <IsolatedPart name={name} title={name} entry={entry} bundle={bundle} props={props} onDrawn={() => tell({ deckPart: { tag, problem: null } })} onProblem={problem => tell({ deckPart: { tag, problem } })} />)
      next[tag] = made.get(key)
    }
    setProposedParts(next)
  }
}
