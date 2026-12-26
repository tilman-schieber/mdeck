import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'
import { useState } from 'preact/hooks'
import { resolveLayoutProps, propertyErrors } from '../../layouts/layoutProps.js'
import { fieldKind, parseFieldValue, formatFieldValue } from '../schema.js'
import { sharesOf } from '../../core/sizes.js'
import { isPictureProp, propSource, setSlideProp } from '../model.js'
import { asWords } from '../objects.js'
import { Field, TextArea } from './Field.jsx'
import { Check, Choices } from './Choices.jsx'
import { pictures } from './choicePictures.jsx'
import { pictureFiles, PictureButton } from './Pictures.jsx'
import { PictureInfo } from './PictureInfo.jsx'
import { RedrawOffer } from './RedrawPicture.jsx'

function PropControl({ name, schema, value, authored, onChange, onPictures, picture, onRedraw, onDraw }) {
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
  if (kind === 'select' && name === 'fit' && schema.enum.every(option => FITS[option])) return <Choices label={TITLES.fit} columns={2} value={value} options={schema.enum.map(option => ({ id: option, title: FITS[option][0], picture: FITS[option][1] }))} onChange={option => onChange(option === schema.default ? undefined : option)} />
  if (kind === 'select' && schema.enum.length <= 6) control = <Choices label="" value={value} options={schema.enum.map(option => ({ id: option, title: asWords(String(option)) }))} onChange={option => onChange(option === schema.default ? undefined : option)} />
  else if (kind === 'select') control = <select value={value ?? ''} onChange={e => commit(e.currentTarget.value)}>{schema.enum.map(option => <option key={option} value={option}>{String(option)}</option>)}</select>
  else if (kind === 'checkbox') control = <Check label={value ? 'On' : 'Off'} checked={Boolean(value)} onChange={commit} />
  else if (kind === 'number') control = <input type="number" value={value ?? ''} min={schema.minimum} max={schema.maximum} step={schema.type === 'integer' ? 1 : 'any'} onInput={e => commit(e.currentTarget.value)} />
  else if (isShares(schema)) control = <Shares value={value} onChange={onChange} />
  else if (kind === 'yaml') control = <TextArea rows={2} value={formatFieldValue(kind, value)} onInput={commit} />
  else if (isPictureProp(name, schema)) control = <div class="picture-field" onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }}
    onDrop={event => { const files = pictureFiles(event.dataTransfer); if (files.length) { event.preventDefault(); onPictures(files) } }}
    onPaste={event => { const files = pictureFiles(event.clipboardData); if (files.length) { event.preventDefault(); onPictures(files) } }}>
    <PictureButton onFiles={onPictures}><Icon name="picture" size={15} />{value ? 'Replace picture' : 'Choose a picture'}</PictureButton>
    {value && <PictureInfo src={String(value)} />}
    {value ? <RedrawOffer src={String(value)} onRedraw={onRedraw} /> : onDraw && <button type="button" class="btn is-small" title="Describe it; an AI draws it in the colors of your theme" onClick={onDraw}><Icon name="ai" size={13} />Draw one with AI</button>}
  </div>
  else if (name === 'position' && picture) control = <FocalPoint picture={picture} value={value} onChange={onChange} />
  else control = <input type="text" value={value ?? ''} onInput={e => commit(e.currentTarget.value)} />
  return <Field label={schema.title ?? TITLES[name] ?? name} required={schema.required} hint={HINTS[name] ?? schema.description} error={shown}>
    <div class="row">{control}{authored && <button class="btn is-small is-icon" title="Back to the default" aria-label="Back to the default" onClick={() => onChange(undefined)}><Icon name="close" size={14} /></button>}</div>
  </Field>
}

// Two numbers that share a width, such as a split slide's.
const isShares = schema => schema.type === 'array' && schema.minItems === 2 && schema.maxItems === 2 && schema.items?.type === 'number'
function Shares({ value, onChange }) {
  const [left, right] = Array.isArray(value) && value.every(Number.isFinite) ? value : [1, 1]
  const share = Math.round(left / (left + right) * 100)
  const set = percent => { onChange(sharesOf(percent)) }
  return <>
    <input type="range" min="10" max="90" step="5" aria-label="Share of the first" value={share} onInput={event => set(Number(event.currentTarget.value))} />
    <span class="muted" style={{ flex: '0 0 auto' }}>{share} : {100 - share}</span>
  </>
}

const pictureOf = (properties, values) => values[Object.keys(properties).find(name => isPictureProp(name, properties[name]))]
const WORDS = { left: 0, top: 0, center: 50, right: 100, bottom: 100 }
// Which part of a cropped picture stays in view: a press on that part.
function FocalPoint({ picture, value, onChange }) {
  const parts = String(value ?? 'center').trim().split(/\s+/)
  if (parts.length < 2) parts.push('center')
  if (/^(?:top|bottom)$/.test(parts[0]) || /^(?:left|right)$/.test(parts[1])) parts.reverse()
  const [x, y] = parts.map(part => WORDS[part] ?? (parseFloat(part) || 0))
  const set = event => {
    const box = event.currentTarget.getBoundingClientRect()
    const percent = (at, size) => `${Math.round(Math.min(1, Math.max(0, at / size)) * 100)}%`
    onChange(`${percent(event.clientX - box.left, box.width)} ${percent(event.clientY - box.top, box.height)}`)
  }
  return <div class="spot-field is-point" title="Press on the part that must stay in view" onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); set(event) }}
    onPointerMove={event => event.buttons && set(event)}>
    <img src={picture} alt="" draggable={false} />
    <svg><circle cx={`${x}%`} cy={`${y}%`} r="7" /></svg>
  </div>
}

const TITLES = { image: 'Picture', alt: 'Description of the picture', fit: 'Size of the picture', position: 'Part in view', overlay: 'Darker behind the text', ratio: 'Widths' }
const HINTS = { image: '', alt: 'For people who cannot see it.', fit: '', position: 'Press on the part that must stay in view.', overlay: '', ratio: '' }
const FITS = { cover: ['Fills its place', pictures.fitCover], contain: ['Shown whole', pictures.fitContain] }

export function PropsForm({ slide, manifest, slideEdit, addPictures, onAskAi, onRedraw }) {
  const properties = manifest?.properties ?? {}
  if (!Object.keys(properties).length) return null
  const values = resolveLayoutProps(manifest, slide.meta)
  const write = (key, value) => slideEdit((deck, id) => setSlideProp(deck, id, key, value), { group: `prop:${key}` })
  // How a picture is shown matters once there is one.
  const unused = name => 'image' in properties && !propSource(slide.authoredMeta, name) && (name === 'position' ? !values.image || values.fit === 'contain' : ['alt', 'fit', 'overlay'].includes(name) && !values.image)
  return <>
    {Object.entries(properties).filter(([name]) => !unused(name)).map(([name, schema]) => <PropControl key={name} name={name} schema={schema} value={values[name]} authored={Boolean(propSource(slide.authoredMeta, name))} onChange={value => write(name, value)} picture={name === 'position' && values.fit !== 'contain' ? pictureOf(properties, values) : null} onPictures={files => addPictures(files, { prop: name })}
      onRedraw={onRedraw && (() => onRedraw(name, String(values[name]), values.alt ?? ''))} onDraw={onAskAi && (() => onAskAi('drawing'))} />)}
  </>
}
