import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'
import { useState } from 'preact/hooks'
import { resolveLayoutProps, propertyErrors } from '../../layouts/layoutProps.js'
import { fieldKind, parseFieldValue, formatFieldValue } from '../schema.js'
import { isPictureProp, propSource, setSlideProp } from '../model.js'
import { Field, TextArea } from './Field.jsx'
import { pictureFiles, PictureButton } from './Pictures.jsx'

function PropControl({ name, schema, value, authored, onChange, onPictures }) {
  const kind = fieldKind(schema)
  const [error, setError] = useState(null)
  const commit = raw => {
    const parsed = parseFieldValue(kind, raw, schema)
    setError(parsed.error ?? null)
    if (!parsed.error) onChange(parsed.value)
  }
  const errors = value === undefined ? [] : propertyErrors(value, schema, name)
  const shown = error ?? errors[0]?.replace(`${name} `, '') ?? null
  let control
  if (kind === 'select') control = <select value={value ?? ''} onChange={e => commit(e.currentTarget.value)}>{schema.enum.map(option => <option key={option} value={option}>{String(option)}</option>)}</select>
  else if (kind === 'checkbox') control = <label class="row" style={{ textTransform: 'none', letterSpacing: 0, color: '#e0e0e0', fontSize: '13px' }}><input type="checkbox" checked={Boolean(value)} onChange={e => commit(e.currentTarget.checked)} style={{ flex: '0 0 auto' }} /> <span>{value ? 'on' : 'off'}</span></label>
  else if (kind === 'number') control = <input type="number" value={value ?? ''} min={schema.minimum} max={schema.maximum} step={schema.type === 'integer' ? 1 : 'any'} onInput={e => commit(e.currentTarget.value)} />
  else if (kind === 'yaml') control = <TextArea rows={2} value={formatFieldValue(kind, value)} onInput={commit} />
  else if (isPictureProp(name, schema)) control = <div class="picture-field" onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }}
    onDrop={event => { const files = pictureFiles(event.dataTransfer); if (files.length) { event.preventDefault(); onPictures(files) } }}
    onPaste={event => { const files = pictureFiles(event.clipboardData); if (files.length) { event.preventDefault(); onPictures(files) } }}>
    <PictureButton onFiles={onPictures}><Icon name="picture" size={15} />{value ? 'Replace picture' : 'Choose a picture'}</PictureButton>
    <input type="text" aria-label="Path of the picture" placeholder="or drop, paste or type its path" value={value ?? ''} onInput={e => commit(e.currentTarget.value)} />
  </div>
  else control = <input type="text" value={value ?? ''} onInput={e => commit(e.currentTarget.value)} />
  return <Field label={schema.title ?? name} required={schema.required} hint={schema.description} error={shown}>
    <div class="row">{control}{authored && <button class="btn is-small is-icon" title="Back to the default" aria-label="Back to the default" onClick={() => onChange(undefined)}><Icon name="close" size={14} /></button>}</div>
  </Field>
}

export function PropsForm({ slide, manifest, slideEdit, addPictures }) {
  const properties = manifest?.properties ?? {}
  if (!Object.keys(properties).length) return null
  const values = resolveLayoutProps(manifest, slide.meta)
  const write = (key, value) => slideEdit((deck, id) => setSlideProp(deck, id, key, value), { group: `prop:${key}` })
  return <>
    <p class="section-title">Settings</p>
    {Object.entries(properties).map(([name, schema]) => <PropControl key={name} name={name} schema={schema} value={values[name]} authored={Boolean(propSource(slide.authoredMeta, name))} onChange={value => write(name, value)} onPictures={files => addPictures(files, { prop: name })} />)}
  </>
}
