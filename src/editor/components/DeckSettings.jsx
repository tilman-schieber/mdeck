import { h } from 'preact'
import { Icon } from '../../components/Icon.jsx'
import { setDeckConfig } from '../../core/editDeck.js'
import { resolvePalette } from '../../extensions/appearance.js'
import { palettesFor } from '../../extensions/tokens.js'
import { deckDiagnostics } from '../model.js'
import { Field, Fold, NumberInput } from './Field.jsx'
import { Diagnostics } from './Diagnostics.jsx'
import { PalettePicker } from './PalettePicker.jsx'
import { LookThumbnail } from './LookThumbnail.jsx'
import { References, Audience, Words, FileField } from './DeckExtras.jsx'
import { normalMode } from '../../runtime/hotspots.js'
import { paramValue, paramDefault } from '../../extensions/params.js'

// What the `show` setting controls: the label for each choice and its values, the default first.
const SHOW = { organization: ['Organization', ['title', 'all', 'none']], author: ['Author and date', ['title', 'all', 'none']], numbers: ['Slide numbers', ['slides', 'all', 'none']], sections: ['Section labels', ['all', 'none']] }
const PLACES = { title: 'On the title slide', slides: 'On every slide but the title', all: 'On every slide', none: 'Nowhere' }
const META = [['title', 'Title'], ['author', 'Author'], ['organization', 'Organization'], ['date', 'Date']]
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

/** What the talk is about and what holds for all of it. */
export function TalkPanel({ state, edit, pickFile }) {
  const config = state.deck.deckConfig
  const { patch, text, inside } = writer(config, edit)
  const input = (label, value, onInput, rest = {}) => <input type="text" aria-label={label} value={value ?? ''} onInput={event => onInput(event.currentTarget.value)} {...rest} />
  const logo = (key, label, hint) => <FileField label={label} hint={hint} accept={LOGO_TYPES} choose="Choose a picture" pickFile={pickFile} value={config.meta?.[key]} onChange={value => inside('meta', key, value)} />
  return <div class="form">
    <Problems state={state} />
    {META.map(([key, label]) => <Field key={key} label={label}>{input(label, config.meta?.[key], value => inside('meta', key, value))}</Field>)}
    {logo('logo', 'Logo')}
    {config.meta?.logo && logo('logo-dark', 'Logo for dark slides', 'Without one, the logo is shown inverted.')}
    <Fold title="Header and footer" open>
      {Object.entries(SHOW).map(([key, [label, options]]) => <Field key={key} label={label}>
        <select aria-label={label} value={config.show?.[key] ?? options[0]} onChange={event => inside('show', key, event.currentTarget.value === options[0] ? '' : event.currentTarget.value)}>{options.map(option => <option key={option} value={option}>{PLACES[option]}</option>)}</select>
      </Field>)}
    </Fold>
    <Fold title="Time, size and language">
      <Field label="Length" hint="How long the talk takes, such as 20m. Slides without a time of their own share what is left.">{input('Length', config.time, value => text('time', value.trim()), { placeholder: '20m' })}</Field>
      <div class="grid-2">
        <Field label="Width"><NumberInput aria-label="Width" value={config.width ?? 1920} onChange={raw => patch({ width: Number(raw) || undefined }, 'deck:width')} /></Field>
        <Field label="Height"><NumberInput aria-label="Height" value={config.height ?? 1080} onChange={raw => patch({ height: Number(raw) || undefined }, 'deck:height')} /></Field>
      </div>
      <Field label="Language" hint="Such as en, de or de-CH.">{input('Language', config.lang, value => text('lang', value), { placeholder: 'en' })}</Field>
      <Field label="Zoom into parts" hint="While presenting, the keys 1 to 9 zoom in on pictures, code, tables and other parts of a slide.">
        <select aria-label="Zoom into parts" value={[null, 'off'].includes(normalMode(config.hotspots)) ? '' : normalMode(config.hotspots)} onChange={event => text('hotspots', event.currentTarget.value)}><option value="">No</option><option value="auto">Yes</option><option value="marked">Only the parts marked for it</option></select>
      </Field>
    </Fold>
    <Fold title="References" open={!!config.bibliography}><References config={config} patch={patch} show={(key, value) => inside('show', key, value)} pickFile={pickFile} /></Fold>
    <Fold title="Audience and readers"><Audience config={config} patch={patch} /></Fold>
    <Fold title="Words on slides and phones"><Words config={config} patch={patch} /></Fold>
  </div>
}

// The control for one theme parameter, by its type: a slider for a size or a
// number with a range, a box to tick for a switch, a list for a choice, else
// a text box (with a colour picker when the default is a colour). An empty
// value means the theme's own; a text shows the theme's without its quotes.
function ParamInput({ def, value, onChange }) {
  const current = value != null && !paramValue(def, value).problem ? paramValue(def, value).value : def.default
  if (def.type === 'switch') return <>
    <input type="checkbox" checked={current === '1'} aria-label={def.title} onChange={e => onChange(e.currentTarget.checked ? 1 : 0)} style={{ flex: '0 0 auto', width: 'auto' }} />
    <span class="muted" style={{ flex: '1 1 auto' }}>{current === '1' ? 'On' : 'Off'}</span>
  </>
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
