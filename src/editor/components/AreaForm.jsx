// The form beside the layout page: the selected area, or the layout itself.
import { h } from 'preact'
import { useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { AREA_COLORS, isFixed, isNamed, settingFits } from '../../layouts/areas.js'
import { keepOn, labelOf } from '../layouts.js'
import { Field, NumberInput, TextArea } from './Field.jsx'
import { PictureButton } from './Pictures.jsx'
import { Choices } from './Choices.jsx'
import { pictures } from './choicePictures.jsx'
import { shownKeys } from '../keys.js'

const COLOR_NAMES = { bg: 'Background', surface: 'Surface', ink: 'Text', 'ink-soft': 'Softer text', muted: 'Quiet text', rule: 'Lines', accent: 'Accent', 'accent-2': 'Second accent', 'accent-3': 'Third accent', 'on-accent': 'Text on the accent' }
const ABOUT = {
  title: 'The heading of each slide.', text: 'What each slide says: its text, lists, tables, charts and polls.', slot: 'Another text of each slide.', picture: 'Each slide’s own picture. It fills the area.',
  words: 'The same words on every slide with this layout.', image: 'The same picture on every slide with this layout, such as a logo.', box: 'A coloured field behind the other areas.',
}

function Choice({ label, options, value, onChange }) {
  return <Field label={label}><div class="segmented" role="group" aria-label={label}>
    {options.map(([id, name]) => <button key={id} type="button" class={value === id ? 'is-active' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>)}
  </div></Field>
}
function Colors({ label, value, colors, none, onChange }) {
  return <Field label={label} hint={value ? COLOR_NAMES[value] : none}><div class="color-choices" role="group" aria-label={label}>
    <button type="button" class={`is-none${value ? '' : ' is-active'}`} title={none} aria-label={none} aria-pressed={!value} onClick={() => onChange(undefined)} />
    {AREA_COLORS.map(id => <button key={id} type="button" class={value === id ? 'is-active' : ''} style={{ background: colors[`--${id}`] }} title={COLOR_NAMES[id]} aria-label={COLOR_NAMES[id]} aria-pressed={value === id} onClick={() => onChange(id)} />)}
  </div></Field>
}
function Amount({ label, value, min, max, step = 1, onChange }) {
  return <Field label={label}><NumberInput value={value} min={min} max={max} step={step} aria-label={label} onChange={text => { const number = parseFloat(text); if (Number.isFinite(number)) onChange(Math.min(max, Math.max(min, number))) }} /></Field>
}

// A picture that is part of the layout goes along in its file, so it is kept
// small: large ones are drawn again at the size of a slide.
const LARGEST = 300_000
export async function pictureDataUrl(file) {
  const read = blob => new Promise((done, failed) => { const reader = new FileReader(); reader.onload = () => done(reader.result); reader.onerror = () => failed(reader.error); reader.readAsDataURL(blob) })
  if (file.size <= LARGEST) return read(file)
  if (file.type === 'image/svg+xml') throw new Error('This drawing is too large to be part of a layout (over 300 kB).')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  for (const side of [1920, 1280, 800, 500]) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    // A browser that cannot write WebP answers with a PNG.
    for (const type of ['image/webp', ...(file.type === 'image/jpeg' ? ['image/jpeg'] : [])]) {
      const blob = await new Promise(done => canvas.toBlob(done, type, 0.85))
      if (blob && blob.size <= LARGEST) return read(blob)
    }
  }
  throw new Error('This picture could not be made small enough for a layout.')
}

export function AreaForm({ area, index, count, colors, onChange, onCopy, onRemove, onMove }) {
  const [error, setError] = useState(null)
  const has = key => settingFits(key, area.kind)
  const set = (key, usual) => value => onChange({ [key]: value === usual ? undefined : value })
  const place = key => value => onChange(keepOn({ ...area, [key]: value }))
  const choose = async ([file]) => { setError(null); try { onChange({ src: await pictureDataUrl(file), ...(area.alt ? {} : { alt: file.name.replace(/\.[^.]*$/, '') }) }) } catch (caught) { setError(caught.message) } }
  return <div class="form" key={index}>
    <div class="panel-section-head" style={{ padding: 0 }}><h2 class="section-title">{labelOf(area)}</h2><span class="row">
      <button class="btn is-small is-icon" title={`Duplicate (${shownKeys('⌘D')})`} aria-label="Duplicate" onClick={onCopy}><Icon name="copy" size={14} /></button>
      <button class="btn is-small is-icon" title="Remove (Delete)" aria-label="Remove" onClick={onRemove}><Icon name="trash" size={14} /></button></span></div>
    <p class="hint-text">{ABOUT[area.kind]}</p>
    {!isFixed(area) && <Field label="Name" hint="shown while the area is empty"><input type="text" aria-label="Name" value={area.label ?? ''} placeholder={labelOf({ ...area, label: '' })} onInput={event => onChange({ label: event.currentTarget.value || undefined }, 'label')} /></Field>}
    {has('text') && <Field label="Words"><TextArea rows={2} aria-label="Words" value={area.text ?? ''} onInput={text => { onChange({ text }, 'text') }} /></Field>}
    {area.kind === 'image' && <Field label="Picture" error={error}><PictureButton onFiles={choose}><Icon name="picture" size={15} />{area.src ? 'Replace the picture' : 'Choose a picture'}</PictureButton></Field>}
    {area.kind === 'image' && <Field label="Description" hint="for those who do not see it"><input type="text" aria-label="Description" value={area.alt ?? ''} onInput={event => onChange({ alt: event.currentTarget.value || undefined }, 'alt')} /></Field>}
    {has('fit') && <Choice label="The picture" value={area.fit ?? (area.kind === 'image' ? 'contain' : 'cover')} options={[['cover', 'Fills the area'], ['contain', 'Shows whole']]} onChange={value => onChange({ fit: value })} />}
    {has('align') && <div class="grid-2">
      <Choice label="Across" value={area.align ?? 'left'} options={[['left', 'Left'], ['center', 'Centre'], ['right', 'Right']]} onChange={value => onChange({ align: value })} />
      <Choice label="Down" value={area.valign ?? 'top'} options={[['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']]} onChange={value => onChange({ valign: value })} />
    </div>}
    {has('size') && <Field label="Size of the text" hint={`${area.size ?? 100} %`}><input type="range" min="40" max="300" step="5" aria-label="Size of the text" value={area.size ?? 100} onInput={event => onChange({ size: Number(event.currentTarget.value) === 100 ? undefined : Number(event.currentTarget.value) }, 'size')} /></Field>}
    {has('bold') && <label class="insert-check"><input type="checkbox" checked={!!area.bold} onChange={event => set('bold', false)(event.currentTarget.checked)} /> Bold</label>}
    {has('color') && <Colors label="Colour of the text" value={area.color} colors={colors} none="The theme’s" onChange={color => onChange({ color })} />}
    <Colors label={area.kind === 'box' ? 'Colour' : 'Behind it'} value={area.background} colors={colors} none="Nothing" onChange={background => onChange({ background })} />
    {area.background && <Field label="Strength of the colour" hint={`${area.opacity ?? 100} %`}><input type="range" min="5" max="100" step="5" aria-label="Strength of the colour" value={area.opacity ?? 100} onInput={event => onChange({ opacity: Number(event.currentTarget.value) === 100 ? undefined : Number(event.currentTarget.value) }, 'opacity')} /></Field>}
    <div class="grid-2">
      {area.kind !== 'box' && <Amount label="Space inside" value={area.padding ?? 0} min={0} max={400} step={4} onChange={set('padding', 0)} />}
      <Amount label="Round corners" value={area.radius ?? 0} min={0} max={1000} step={4} onChange={set('radius', 0)} />
    </div>
    <h3 class="section-title">Place, in percent of the slide</h3>
    <div class="grid-2">
      <Amount label="From the left" value={area.x} min={0} max={100} step={0.5} onChange={place('x')} />
      <Amount label="From the top" value={area.y} min={0} max={100} step={0.5} onChange={place('y')} />
      <Amount label="Width" value={area.width} min={1} max={100} step={0.5} onChange={place('width')} />
      <Amount label="Height" value={area.height} min={1} max={100} step={0.5} onChange={place('height')} />
    </div>
    <div class="row"><button class="btn is-small" disabled={index === count - 1} onClick={() => onMove(count - 1)}>To the front</button><button class="btn is-small" disabled={index === 0} onClick={() => onMove(0)}>To the back</button></div>
  </div>
}

const FRAMES = [['standard', 'As usual', pictures.frameStandard], ['title', 'As on the title', pictures.frameTitle], ['chapter', 'As on a chapter', pictures.frameChapter], ['none', 'None', pictures.frameNone]]
export function LayoutForm({ draft, uses, areas, take, hasSlide, onChange, onTake, onSelect, onMove, onRemove }) {
  return <div class="form">
    <Field label="Name of the layout"><input type="text" aria-label="Name of the layout" value={draft.title} onInput={event => onChange({ title: event.currentTarget.value }, 'title')} /></Field>
    <Field label="What it is for" hint="optional"><input type="text" aria-label="What it is for" value={draft.description} onInput={event => onChange({ description: event.currentTarget.value }, 'description')} /></Field>
    <Choices label="Header and page number" columns={2} value={draft.frame} onChange={frame => onChange({ frame })} options={FRAMES.map(([id, title, picture]) => ({ id, title, picture }))} />
    {take && <Choices label="Use it on" columns={1} value={take.on} onChange={onTake} options={[hasSlide && { id: 'slide', title: `Slide ${take.slide + 1}, the selected one` }, { id: 'new', title: `A new slide${hasSlide ? ` after slide ${take.slide + 1}` : ''}` },
      take.title && take.count > 0 && { id: 'all', title: `Every slide with “${take.title}” (${take.count})` }, { id: 'none', title: 'No slide yet' }].filter(Boolean)} />}
    {!take && <p class="hint-text">{uses ? `${uses === 1 ? 'One slide uses' : `${uses} slides use`} this layout and will follow the change.` : 'No slide uses this layout yet.'}</p>}
    <h3 class="section-title">Areas, the front one first</h3>
    <ul class="area-list">
      {areas.map((area, index) => <li key={index}>
        <button type="button" onClick={() => onSelect(index)}>{labelOf(area)}{area.text ? <small>{area.text.split('\n')[0]}</small> : isNamed(area) || isFixed(area) ? null : <small>of the slide</small>}</button>
        <button type="button" class="btn is-small is-icon" title="Further to the front" aria-label={`${labelOf(area)}: further to the front`} disabled={index === areas.length - 1} onClick={() => onMove(index, index + 1)}><Icon name="up" size={13} /></button>
        <button type="button" class="btn is-small is-icon" title="Further to the back" aria-label={`${labelOf(area)}: further to the back`} disabled={index === 0} onClick={() => onMove(index, index - 1)}><Icon name="down" size={13} /></button>
      </li>).reverse()}
    </ul>
    <div class="row"><button class="btn is-small" onClick={onRemove}><Icon name="trash" size={14} />Delete this layout</button></div>
  </div>
}
