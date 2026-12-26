import { h } from 'preact'
import { useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { setDeckConfig } from '../../core/editDeck.js'
import { resolvePalette } from '../../extensions/appearance.js'
import { palettesFor } from '../../extensions/tokens.js'
import { deckDiagnostics } from '../model.js'
import { asWords } from '../objects.js'
import { Field, Fold, NumberInput } from './Field.jsx'
import { Diagnostics } from './Diagnostics.jsx'
import { PalettePicker } from './PalettePicker.jsx'
import { LookThumbnail } from './LookThumbnail.jsx'
import { Words, FileField } from './DeckExtras.jsx'
import { CODES } from './Languages.jsx'
import { languageName } from '../../core/languages.js'
import { Check, Choices } from './Choices.jsx'
import { pictures } from './choicePictures.jsx'
import { normalMode } from '../../runtime/hotspots.js'
import { paramValue, paramDefault } from '../../extensions/params.js'

// Where a detail of the talk is shown: the values of its `show` setting, the default first.
const PLACES = { title: ['Title slide', 'placeTitle'], slides: ['All but the title', 'placeSlides'], all: ['Every slide', 'placeAll'], none: ['Nowhere', 'placeNone'] }
const places = (...ids) => ids.map(id => ({ id, title: PLACES[id][0], picture: pictures[PLACES[id][1]] }))
const SHOW = { organization: places('title', 'all', 'none'), author: places('title', 'all', 'none'), numbers: places('slides', 'all', 'none'), sections: places('all', 'none') }
const SHAPES = [['wide', '16:9', 1920, 1080, 'Fills most projectors and screens'], ['laptop', '16:10', 1920, 1200, 'Many laptops and some projectors'], ['classic', '4:3', 1440, 1080, 'Older projectors'], ['square', 'Square', 1080, 1080, 'For social media'], ['upright', 'Upright', 1080, 1920, 'For phones and posters on a screen']]
const LENGTHS = [5, 10, 15, 20, 30, 45, 60, 90]
const LOGO_TYPES = 'image/svg+xml,image/png,image/webp,image/jpeg'
const isColor = value => /^#[0-9a-f]{3,8}$/i.test(String(value ?? '').trim())

const without = (object, key, value) => { const next = { ...(object ?? {}) }; if (value === '') delete next[key]; else next[key] = value; return Object.keys(next).length ? next : undefined }
// Writes settings of the whole talk; `inside` one of a group of them.
const writer = (config, edit) => {
  const patch = (values, group) => edit(d => setDeckConfig(d, values), { group })
  return { patch, text: (key, value) => patch({ [key]: value === '' ? undefined : value }, `deck:${key}`), inside: (group, key, value) => patch({ [group]: without(config[group], key, value) }, `deck:${group}:${key}`) }
}
const Problems = ({ state }) => <Diagnostics items={[...state.warnings.map(message => ({ severity: 'warning', message, code: 'extension' })), ...deckDiagnostics(state.diagnostics, state.deck)]} />

/** How the whole talk looks. */
export function DesignPanel({ state, edit, onEditLayout, onDesignPage, onTalk }) {
  const { deck, manifests } = state
  const config = deck.deckConfig
  const { patch, text, inside } = writer(config, edit)
  const themeId = config.theme ?? 'neue'
  const theme = manifests.themes[themeId]
  // The palettes this theme offers and the one the deck gets (its own, else the theme's).
  // The theme's own palette comes first.
  const offered = (theme ? palettesFor(theme, manifests.palettes) : Object.values(manifests.palettes))
    .sort((a, b) => (b.id === theme?.palette) - (a.id === theme?.palette))
  const shown = theme ? resolvePalette({ theme, palettes: manifests.palettes, palette: config.palette, appearance: config.appearance }) : { palette: null, appearance: 'light' }
  const palette = shown.palette
  const themeAppearance = theme?.appearance ?? 'light'
  // A palette the new theme does not offer is dropped, so the deck gets that theme's own.
  const offers = (next, paletteId) => !paletteId || !next || palettesFor(next, manifests.palettes).some(p => p.id === paletteId)
  const chooseTheme = id => {
    const keeps = offers(manifests.themes[id], config.palette)
    patch({ theme: id, ...(keeps ? {} : { palette: undefined }) }, 'deck:theme')
  }
  const params = Object.entries(theme?.params ?? {})
  const own = Object.values(manifests.layouts).filter(layout => layout.source === 'local' && layout.areas)
  // One of the deck's own is changed itself, a built-in one as a copy.
  const change = (kind, item) => onDesignPage(item.source === 'local' ? { open: `${kind}:${item.id}` } : { copy: `${kind}:${item.id}` })
  return <div class="form">
    <Problems state={state} />
    <Field label="Theme">
      <div class="theme-grid" role="radiogroup" aria-label="Theme">
        {!theme && <button type="button" role="radio" aria-checked="true" class="theme-choice is-active"><span class="theme-choice-name">{themeId} (not found)</span></button>}
        {Object.values(manifests.themes).map(t => <button type="button" key={t.id} role="radio" aria-checked={t.id === themeId} title={t.description}
          class={`theme-choice${t.id === themeId ? ' is-active' : ''}`} onClick={() => chooseTheme(t.id)}>
          <LookThumbnail theme={t.id} palette={offers(t, config.palette) ? config.palette ?? '' : ''} />
          <span class="theme-choice-name">{t.title}{t.source === 'local' && <span class="palette-default"> · this talk</span>}</span>
        </button>)}
      </div>
    </Field>
    <Field label="Colors">
      <PalettePicker offered={offered} selected={palette} defaultId={theme?.palette} appearance={shown.appearance}
        onChoose={id => text('palette', id === theme?.palette ? '' : id)} />
    </Field>
    <Field label="Light or dark" hint="Dark suits dark rooms.">
      <div class="appearance-toggle" role="group" aria-label="Light or dark">
        {['light', 'dark'].map(mode => <button type="button" key={mode} class={`btn${shown.appearance === mode ? ' is-active' : ''}`} aria-pressed={shown.appearance === mode}
          onClick={() => text('appearance', mode === themeAppearance ? '' : mode)}>
          <Icon name={mode === 'light' ? 'sun' : 'moon'} size={14} />{mode === 'light' ? 'Light' : 'Dark'}
        </button>)}
      </div>
    </Field>
    {params.length > 0 && <Fold title={`Settings of ${theme.title}`} open={!!config.params}>
      {params.map(([key, def]) => {
        const value = config.params?.[key]
        return <Field key={key} label={def.title ?? key} hint={def.description}>
          <div class="row">
            <ParamInput def={def} value={value} onChange={next => inside('params', key, next)} />
            {value != null && <button type="button" class="btn is-small is-icon" title="Back to the default" aria-label="Back to the default" onClick={() => inside('params', key, '')}><Icon name="close" size={14} /></button>}
          </div>
        </Field>
      })}
    </Fold>}
    <Field label="Header and footer"><div><button type="button" class="btn is-small" onClick={onTalk}>Author, date, logo, slide numbers…</button></div></Field>
    <Field label="Layouts" hint="Where title, text and pictures stand. Slides follow their layout.">
      <div class="layout-own">
        {own.map(layout => <button type="button" key={layout.id} class="btn is-small" onClick={() => onEditLayout(layout.id)}>Edit {layout.title}</button>)}
        <button type="button" class="btn is-small" onClick={() => onEditLayout(null)}><Icon name="add" size={13} />New layout</button>
      </div>
    </Field>
    <Field label="Make it your own" hint="Fonts, sizes and colors, on a page of their own.">
      <div class="layout-own">
        {theme && <button type="button" class="btn is-small" onClick={() => change('theme', theme)}>Change the theme</button>}
        {palette && <button type="button" class="btn is-small" onClick={() => change('palette', palette)}>Change the colors</button>}
        <button type="button" class="btn is-small" onClick={() => onDesignPage()}>All themes and palettes</button>
      </div>
    </Field>
  </div>
}

const TABS = [['slides', 'On the slides'], ['format', 'Format and time'], ['words', 'Words']]
/** What the talk is about and what holds for all of it. */
export function TalkPanel({ state, edit, pickFile }) {
  const [tab, setTab] = useState('slides')
  const config = state.deck.deckConfig
  const { patch, text, inside } = writer(config, edit)
  const input = (label, value, onInput, rest = {}) => <input type="text" aria-label={label} value={value ?? ''} onInput={event => onInput(event.currentTarget.value)} {...rest} />
  const detail = (key, label) => <Field label={label}>{input(label, config.meta?.[key], value => inside('meta', key, value))}</Field>
  const logo = (key, label, hint) => <FileField label={label} hint={hint} accept={LOGO_TYPES} choose="Choose a picture" pickFile={pickFile} value={config.meta?.[key]} onChange={value => inside('meta', key, value)} />
  const where = (key, label) => <Choices label={label} options={SHOW[key]} value={config.show?.[key] ?? SHOW[key][0].id} onChange={id => inside('show', key, id === SHOW[key][0].id ? '' : id)} />
  return <div class="form">
    <Problems state={state} />
    <div class="segmented is-wide" role="group" aria-label="Settings of the talk">{TABS.map(([id, title]) => <button type="button" key={id} class={tab === id ? 'is-active' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}>{title}</button>)}</div>
    {tab === 'slides' ? <>
      {detail('title', 'Title')}
      {detail('author', 'Author')}{detail('date', 'Date')}
      {where('author', 'Show author and date on')}
      {detail('organization', 'Organization')}
      {where('organization', 'Show the organization on')}
      {logo('logo', 'Logo')}
      {config.meta?.logo && logo('logo-dark', 'Logo for dark slides', 'Without one, the logo is shown inverted.')}
      {where('numbers', 'Show slide numbers on')}
      {where('sections', 'Show the name of the section on')}
    </> : tab === 'format' ? <Format config={config} patch={patch} text={text} input={input} />
      : <Words config={config} patch={patch} />}
  </div>
}

function Format({ config, patch, text, input }) {
  const width = config.width ?? 1920, height = config.height ?? 1080
  const shape = SHAPES.find(([, , w, tall]) => w * height === tall * width)?.[0]
  const [own, setOwn] = useState(!shape)
  const minutes = /^\s*(\d+)\s*(?:m|min)?\s*$/.exec(String(config.time ?? ''))?.[1]
  const zoom = normalMode(config.hotspots) ?? 'off'
  return <>
    <Choices label="Shape of the slides" value={own ? 'own' : shape} options={[...SHAPES.map(([id, title, , , hint]) => ({ id, title, hint, picture: pictures[id] })), { id: 'own', title: 'Another', picture: pictures.ownShape }]} onChange={id => {
      setOwn(id === 'own')
      const [, , w, tall] = SHAPES.find(([other]) => other === id) ?? []
      if (w) patch(id === 'wide' ? { width: undefined, height: undefined } : { width: w, height: tall })
    }} />
    {own && <div class="grid-2">
      <Field label="Width"><NumberInput aria-label="Width" value={width} onChange={raw => patch({ width: Number(raw) || undefined }, 'deck:width')} /></Field>
      <Field label="Height"><NumberInput aria-label="Height" value={height} onChange={raw => patch({ height: Number(raw) || undefined }, 'deck:height')} /></Field>
    </div>}
    <Field label="Length of the talk" hint="The presenter view shows whether you are on time. Slides without a time of their own share what is left.">
      <div class="chips" role="group" aria-label="Length in minutes">{LENGTHS.map(length => <button type="button" key={length} class="chip" aria-pressed={String(length) === minutes} onClick={() => text('time', String(length) === minutes ? '' : `${length}m`)}>{length} min</button>)}</div>
      {input('Length', config.time, value => text('time', value.trim()), { placeholder: 'another, such as 1h20m' })}
    </Field>
    <Choices label="Zoom while presenting" hint="The keys 1 to 9 zoom in on pictures, code, tables and other parts of a slide." options={[{ id: 'off', title: 'Off', picture: pictures.zoomOff }, { id: 'auto', title: 'Every part', picture: pictures.zoomOn }, { id: 'marked', title: 'Marked parts', picture: pictures.zoomMarked }]} value={zoom} onChange={id => text('hotspots', id === 'off' ? '' : id)} />
    <Field label="Language" hint="Of mdeck's own words on the slides, of hyphens and of dates."><select aria-label="Language" value={config.lang ?? ''} onChange={event => text('lang', event.currentTarget.value)}>
      <option value="">As it is</option>{[...new Set([...CODES, ...(config.lang ? [config.lang] : [])])].map(code => <option key={code} value={code}>{languageName(code)}</option>)}</select></Field>
  </>
}

// The control for one theme parameter, by its type: a slider for a size or a
// number with a range, a box to tick for a switch, a list for a choice, else
// a text box (with a colour picker when the default is a colour). An empty
// value means the theme's own; a text shows the theme's without its quotes.
function ParamInput({ def, value, onChange }) {
  const current = value != null && !paramValue(def, value).problem ? paramValue(def, value).value : def.default
  if (def.type === 'switch') return <Check label={current === '1' ? 'On' : 'Off'} checked={current === '1'} onChange={on => onChange(on ? 1 : 0)} />
  if (def.type === 'choice' && def.choices.length <= 6) return <Choices label="" value={current} options={def.choices.map(choice => ({ id: choice, title: asWords(choice) }))} onChange={choice => onChange(choice === def.default ? '' : choice)} />
  if (def.type === 'choice') return <select value={value ?? ''} onChange={e => onChange(e.currentTarget.value)}>
    <option value="">{def.default} (the theme's)</option>
    {def.choices.filter(choice => choice !== def.default).map(choice => <option key={choice} value={choice}>{choice}</option>)}
  </select>
  if ((def.type === 'size' || def.type === 'number') && def.min != null && def.max != null) {
    const unit = def.type === 'size' ? 'px' : ''
    const number = parseFloat(current)
    const step = def.step ?? (def.type === 'size' ? 1 : (def.max - def.min) / 100)
    return <>
      <input type="range" min={def.min} max={def.max} step={step} value={number} aria-label={def.title}
        onInput={e => onChange(unit ? `${e.currentTarget.value}${unit}` : Number(e.currentTarget.value))} />
      <span class="muted" style={{ flex: '0 0 auto', minWidth: '4em', textAlign: 'end' }}>{number}{unit}</span>
    </>
  }
  const color = isColor(def.default)
  return <>
    {color ? <input type="color" value={isColor(value) ? value : def.default} onInput={e => onChange(e.currentTarget.value)} style={{ flex: '0 0 auto' }} /> : null}
    <input type="text" value={value ?? ''} placeholder={paramDefault(def)} onInput={e => onChange(e.currentTarget.value)} />
  </>
}
