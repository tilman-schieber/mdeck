import { h } from 'preact'
import { setRegion, removeRegion } from '../../core/editDeck.js'
import { regionsFor } from '../model.js'
import { Field } from './Field.jsx'
import { MarkdownArea } from './MarkdownArea.jsx'

export function RegionEditor({ slide, manifest, slideEdit, addPictures, takenRooms }) {
  const regions = regionsFor(slide, manifest)
  return <>
    {regions.map(region => <Field key={region.name} label={region.name === 'body' ? 'Content' : region.name} required={region.required && !region.content.trim()}
      hint={region.unknown ? 'not part of this layout' : region.description}>
      <MarkdownArea takenRooms={takenRooms} label={region.name === 'body' ? 'Content' : region.name} rows={region.name === 'body' ? 8 : 5} value={region.content} onPictures={(files, caret) => addPictures(files, { region: region.name, caret })} onInput={text => slideEdit((deck, id) => setRegion(deck, id, region.name, text), { group: `region:${region.name}` })} />
      {region.unknown && <div><button class="btn is-small" onClick={() => slideEdit((deck, id) => removeRegion(deck, id, region.name))}>Remove this area</button></div>}
    </Field>)}
  </>
}
