import { h } from 'preact'
import { addAreas, changeLayout, missingAreas } from '../model.js'
import { Field } from './Field.jsx'

export function LayoutSelect({ slide, manifests, slideEdit, onEditLayout }) {
  const current = slide.meta.layout ?? 'generic'
  const manifest = manifests.layouts[current]
  const missing = missingAreas(slide, manifest)
  const known = Object.hasOwn(manifests.layouts, current)
  return <Field label="Layout" hint={manifest?.description} error={known ? null : `Unknown layout "${current}"; the content renders with the plain layout`}>
    <div class="row">
      <select value={current} onChange={event => { const layout = event.currentTarget.value; slideEdit((deck, id) => changeLayout(deck, id, layout, manifests.layouts[layout])) }}>
        {!known && <option value={current}>{current}</option>}
        {Object.values(manifests.layouts).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      {missing.length > 0 && <button class="btn is-small" onClick={() => slideEdit((deck, id) => addAreas(deck, id, manifest))} title={`Add ${missing.join(', ')}`}>Add areas</button>}
    </div>
    <div class="layout-own">
      {manifest?.areas && manifest.source === 'local' ? <button class="btn is-small" onClick={() => onEditLayout(current)} title="Move, resize and add its areas; every slide with this layout follows">Edit this layout</button>
        : <button class="btn is-small" onClick={() => onEditLayout(current)} title="Make a layout of your own from this one, and place its parts where you want them">Make my own from it</button>}
    </div>
  </Field>
}
