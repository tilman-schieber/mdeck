import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { listOf } from '../../core/dataset.js'
import { parseTarget, targetOn } from '../../components/pinpoint.js'
import { CALLOUT_LABELS } from '../../core/labels.js'
import { sharesOf } from '../../core/sizes.js'
import { fieldKind } from '../schema.js'
import { plainNumber, unclearNumber } from '../insert.js'
import * as objects from '../objects.js'
import { Field, Fold, TextArea } from './Field.jsx'
import { DataGrid, TablePaste } from './DataGrid.jsx'
import { PictureButton, pictureFiles } from './Pictures.jsx'

const KINDS = { code: 'Code', blockKatex: 'Formula', callout: 'Box', columns: 'Columns', steps: 'One by one', list: 'List', table: 'Table', quote: 'Quote', 'layout-picture': 'Picture' }

export const titleOf = ({ kind, name, pictures, text }) => pictures ? 'Picture' : kind === 'component' ? objects.nameOf(name, text) : KINDS[kind] ?? null

/** Whether there is a form for what is selected on the slide. */
export const hasPanel = picked => !!picked && (picked.pictures || picked.kind === 'component' || ['code', 'blockKatex', 'callout', 'columns'].includes(picked.kind))

// The form for the thing selected on the slide. `picked` is what the canvas
// says about it; `write(text, group)` puts other Markdown in its place.
export function ObjectPanel({ picked, write, registry, pickFile, bibliography }) {
  const isCode = picked.kind === 'code'
  const text = isCode ? objects.plainCode(picked.text, picked) : picked.text
  const put = isCode ? (next, group) => write(objects.placeCode(next, picked.prefix), group) : write
  const props = { text, write: put, registry, pickFile, bibliography }
  const Form = picked.pictures ? PicturesForm : picked.kind === 'component' ? FORMS[picked.name] ?? TagForm : { code: CodeForm, blockKatex: FormulaForm, callout: BoxForm, columns: ColumnsForm }[picked.kind]
  return <section class="object-panel" aria-label={titleOf(picked)}>
    <Form key={`${picked.slide}:${picked.region}:${picked.kind}:${picked.name}:${picked.start}`} {...props} />
  </section>
}

// ─── Fields for a tag's settings ─────────────────────────────────────────

const attribute = ({ text, write }, name) => ({
  value: objects.readTag(text).attrs[name],
  set: value => write(objects.setAttribute(text, name, value === '' ? null : value), name),
})

function TextSetting({ of, name, label, hint, placeholder, type = 'text', ...rest }) {
  const { value, set } = attribute(of, name)
  return <Field label={label} hint={hint}><input type={type} aria-label={label} value={value ?? ''} placeholder={placeholder} onInput={event => set(event.currentTarget.value)} {...rest} /></Field>
}
function ChoiceSetting({ of, name, label, hint, options }) {
  const { value, set } = attribute(of, name)
  return <Field label={label} hint={hint}><select aria-label={label} value={value ?? ''} onChange={event => set(event.currentTarget.value)}>{options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></Field>
}
const isOn = value => value != null && !/^(?:false|no|off|0)$/i.test(value)
function SwitchSetting({ of, name, label, on = true }) {
  const { value, set } = attribute(of, name)
  return <Check label={label} checked={on === true ? isOn(value) : value === on} onChange={checked => set(checked ? on : null)} />
}
const Check = ({ label, checked, onChange }) => <label class="insert-check"><input type="checkbox" checked={checked} onChange={event => onChange(event.currentTarget.checked)} /> {label}</label>

// A share of the slide's width; `none` is what it is without one.
function PercentField({ label, value, min = 10, max = 100, none, onChange }) {
  return <Field label={label}><div class="row">
    <input type="range" min={min} max={max} step="5" aria-label={label} value={value ?? max} onInput={event => onChange(Number(event.currentTarget.value))} />
    <span class="muted" style={{ flex: '0 0 auto' }}>{value ? `${value} %` : none}</span>
    {none && value && <button type="button" class="btn is-small is-icon" title="Back to its own size" aria-label="Back to its own size" onClick={() => onChange(null)}><Icon name="close" size={13} /></button>}
  </div></Field>
}

// ─── Questions ───────────────────────────────────────────────────────────

const Question = props => <TextSetting of={props} name="question" label="Question" hint="empty: phones show the slide's heading" />
const Qr = props => <SwitchSetting of={props} name="qr" label="Show the code to join beside it" />
const Hidden = props => <SwitchSetting of={props} name="results" on="hidden" label="Hide the answers until I show them" />
const Phones = () => <p class="hint-text">People answer on their phones while you present.</p>

function PollForm(props) {
  const { text, write } = props
  // An empty answer is only here, until something is typed into it.
  const [rows, setRows] = useState(() => [...objects.pollAnswers(text), { text: '', right: false }])
  useEffect(() => {
    const written = objects.pollAnswers(text)
    if (JSON.stringify(written) !== JSON.stringify(rows.map(row => ({ ...row, text: row.text.trim() })).filter(row => row.text))) setRows([...written, { text: '', right: false }])
  }, [text])
  const change = next => {
    if (next.at(-1)?.text !== '') next = [...next, { text: '', right: false }]
    setRows(next)
    write(objects.setPollAnswers(text, next), 'answers')
  }
  return <>
    <Question {...props} />
    <Field label="Answers" hint="tick the right ones, if there are any">
      <div class="insert-answers">{rows.map((row, i) => <div class="row" key={i}>
        <input type="text" aria-label={`Answer ${i + 1}`} placeholder={i === rows.length - 1 ? 'One more answer' : ''} value={row.text} onInput={event => change(rows.map((other, j) => j === i ? { ...other, text: event.currentTarget.value } : other))} />
        <input type="checkbox" aria-label={`Answer ${i + 1} is right`} title="This answer is right" checked={row.right} onChange={event => change(rows.map((other, j) => j === i ? { ...other, right: event.currentTarget.checked } : other))} />
        <button type="button" class="btn is-small is-icon" title="Remove this answer" aria-label={`Remove answer ${i + 1}`} disabled={i === rows.length - 1} onClick={() => change(rows.filter((_, j) => j !== i))}><Icon name="close" size={13} /></button>
      </div>)}</div>
    </Field>
    <ChoiceSetting of={props} name="buttons" label="On the phones" options={[['', 'The answers in full'], ['letters', 'Only A, B, C'], ['numbers', 'Only 1, 2, 3']]} />
    <SwitchSetting of={props} name="multiple" label="People may pick several answers" />
    <Hidden {...props} /><Qr {...props} /><Phones />
  </>
}
const ScaleForm = props => <>
  <Question {...props} />
  <div class="grid-2">
    <TextSetting of={props} name="min" label="From" type="number" placeholder="1" /><TextSetting of={props} name="max" label="To" type="number" placeholder="5" />
    <TextSetting of={props} name="low" label="Label at the low end" /><TextSetting of={props} name="high" label="Label at the high end" />
  </div>
  <Qr {...props} /><Phones />
</>
const NumericForm = props => <>
  <Question {...props} />
  <div class="grid-2">
    <TextSetting of={props} name="answer" label="Right answer" hint="optional" /><TextSetting of={props} name="tolerance" label="May be off by" placeholder="0" />
    <TextSetting of={props} name="limit" label="Bars shown" type="number" min="1" placeholder="6" />
  </div>
  <Hidden {...props} /><Qr {...props} /><Phones />
</>
const WordsForm = props => <>
  <Question {...props} />
  <TextSetting of={props} name="placeholder" label="Hint in the text field" placeholder="One word" />
  <TextSetting of={props} name="height" label="Height" type="number" min="100" step="20" placeholder="520" />
  <Qr {...props} /><Phones />
</>
const OpenForm = props => <>
  <Question {...props} />
  <TextSetting of={props} name="placeholder" label="Hint in the text field" />
  <TextSetting of={props} name="limit" label="Answers shown" type="number" min="1" placeholder="8" />
  <Qr {...props} /><Phones />
</>
const PinpointForm = props => <>
  <Question {...props} />
  <FileSetting of={props} name="src" label="Picture" accept="picture" />
  <TextSetting of={props} name="alt" label="Description" hint="for people who cannot see it" />
  {attribute(props, 'src').value && <SpotField {...props} />}
  <TextSetting of={props} name="height" label="Height" type="number" min="100" step="20" placeholder="520" />
  <Hidden {...props} /><Qr {...props} /><Phones />
</>

// The right spots, drawn on the picture: a drag from the middle outwards.
function SpotField({ text, write }) {
  const { src, answer = '' } = objects.readTag(text).attrs
  const [size, setSize] = useState(null)
  const [drawing, setDrawing] = useState(null)
  const box = useRef(null)
  const shapes = targetOn(parseTarget(answer), size) ?? []
  const set = value => write(objects.setAttribute(text, 'answer', value || null), 'answer')
  const at = event => { const r = box.current.getBoundingClientRect(); return { x: (event.clientX - r.left) / r.width, y: (event.clientY - r.top) / r.height, width: r.width, height: r.height } }
  const circle = (from, to) => ({ type: 'circle', x: from.x, y: from.y, r: Math.max(0.03, Math.hypot((to.x - from.x) * from.width, (to.y - from.y) * from.height) / from.width), ratio: from.height / from.width })
  const percent = value => `${Math.round(value * 1000) / 10}%`
  const all = drawing ? [...shapes, circle(drawing.from, drawing.to)] : shapes
  return <Field label="Right spot" hint="optional; drag on the picture from its middle outwards">
    <div class="spot-field" ref={box}
      onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); const from = at(event); setDrawing({ from, to: from }) }}
      onPointerMove={event => drawing && setDrawing({ ...drawing, to: at(event) })}
      onPointerUp={event => {
        if (!drawing) return
        const { x, y, r } = circle(drawing.from, at(event))
        setDrawing(null)
        set([answer, `circle ${percent(x)} ${percent(y)} ${percent(r)}`].filter(part => part.trim()).join(' | '))
      }}>
      <img src={src} alt="" draggable={false} onLoad={event => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
      <svg viewBox={`0 0 100 ${100 * (size ? size.height / size.width : 1)}`}>{all.map((shape, i) => {
        const tall = size ? size.height / size.width : 1
        if (shape.type === 'circle') return <circle key={i} cx={shape.x * 100} cy={shape.y * 100 * tall} r={shape.r * 100} />
        if (shape.type === 'rect') return <rect key={i} x={shape.x * 100} y={shape.y * 100 * tall} width={shape.w * 100} height={shape.h * 100 * tall} />
        return <polygon key={i} points={shape.points.map(({ x, y }) => `${x * 100},${y * 100 * tall}`).join(' ')} />
      })}</svg>
    </div>
    {answer && <div class="row"><button type="button" class="btn is-small" onClick={() => set(answer.split('|').slice(0, -1).join('|').trim())}>Remove the last spot</button></div>}
  </Field>
}

// ─── Files ───────────────────────────────────────────────────────────────

const ACCEPT = { video: 'video/mp4,video/webm,video/quicktime,video/ogg' }
function FileSetting({ of, name, label, hint, accept }) {
  const { value, set } = attribute(of, name)
  const [state, setState] = useState(null)
  const take = async files => {
    setState('Copying…')
    try { set(await of.pickFile(files[0])); setState(null) } catch (error) { setState(error.message) }
  }
  return <Field label={label} hint={hint} error={state === 'Copying…' ? null : state}>
    <div class="picture-field" onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }}
      onDrop={event => { const files = accept === 'picture' ? pictureFiles(event.dataTransfer) : [...event.dataTransfer.files]; if (files.length) { event.preventDefault(); take(files) } }}>
      <PictureButton accept={ACCEPT[accept]} onFiles={take}><Icon name={accept === 'video' ? 'play' : 'picture'} size={15} />{state === 'Copying…' ? state : value ? 'Replace' : accept === 'video' ? 'Choose a video' : 'Choose a picture'}</PictureButton>
      {value && <span class="muted">{value.split('/').at(-1)}</span>}
    </div>
  </Field>
}

function VideoForm(props) {
  const { attrs } = objects.readTag(props.text)
  const [online, setOnline] = useState(!!attrs.url)
  return <>
    <div class="segmented" role="group" aria-label="Where the video is">{[[false, 'A file'], [true, 'Online']].map(([value, title]) => <button type="button" key={title} class={online === value ? 'is-active' : ''} aria-pressed={online === value} onClick={() => setOnline(value)}>{title}</button>)}</div>
    {online ? <Field label="Address" hint="from YouTube, Vimeo or SwitchTube"><input type="url" aria-label="Address" value={attrs.url ?? ''} placeholder="https://www.youtube.com/watch?v=…" onInput={event => props.write(objects.setAttribute(objects.setAttribute(props.text, 'src', null), 'url', event.currentTarget.value), 'url')} /></Field>
      : <FileSetting of={{ ...props, write: (text, group) => props.write(objects.setAttribute(text, 'url', null), group) }} name="src" label="Video file" hint="MP4 or WebM" accept="video" />}
    <ChoiceSetting of={props} name="play" label="Start" options={[['', 'When I press play'], ['auto', 'When the slide appears, without sound']]} />
    <SwitchSetting of={props} name="muted" label="Without sound" />
    <ChoiceSetting of={props} name="aspect" label="Shape" options={[['', 'As it is'], ['16/9', '16:9'], ['4/3', '4:3'], ['1/1', 'Square'], ['9/16', '9:16, upright']]} />
    <PercentField label="Width" value={parseInt(attrs.width) || null} none="full" onChange={width => props.write(objects.setAttribute(props.text, 'width', width ? `${width}%` : null), 'width')} />
  </>
}

function QrForm(props) {
  const { text, write } = props
  const { attrs } = objects.readTag(text)
  const now = isOn(attrs.join) ? 'join' : isOn(attrs.follow) ? 'follow' : 'url'
  const change = kind => {
    let next = ['join', 'follow', 'url'].reduce((result, name) => objects.setAttribute(result, name, null), text)
    next = objects.setAttribute(next, kind, kind === 'url' ? 'https://example.org' : true)
    write(next, 'kind')
  }
  return <>
    <Field label="Opens"><select aria-label="Opens" value={now} onChange={event => change(event.currentTarget.value)}><option value="url">A web page</option><option value="join">The questions, for people to answer</option><option value="follow">The slides, to follow on a phone</option></select></Field>
    {now === 'url' && <TextSetting of={props} name="url" label="Address" type="url" placeholder="https://" />}
    <TextSetting of={props} name="size" label="Size" type="number" min="80" step="20" placeholder={now === 'url' ? '200' : '420'} />
  </>
}

const ReferencesForm = props => <>
  <p class="hint-text">{props.bibliography ? 'Lists the works your slides cite.' : 'Choose a reference file first: menu at the top left, Details of the talk.'}</p>
  <ChoiceSetting of={props} name="part" label="Show" options={[['', 'The whole list'], ['1/2', 'The first half'], ['2/2', 'The second half'], ['1/3', 'The first third'], ['2/3', 'The second third'], ['3/3', 'The last third']]} />
</>

// ─── Numbers: charts and tables ──────────────────────────────────────────

function DataForm(props) {
  const { text, write, registry } = props
  const { attrs } = objects.readTag(text)
  const views = registry?.dataviews ?? []
  const show = attrs.show || 'table'
  const view = views.find(item => item.id === show)
  const [cells, setCells] = useState(() => objects.dataCells(text))
  // Rows still empty are only here.
  useEffect(() => {
    const written = objects.dataCells(text)
    const key = rows => rows && objects.setDataCells('<data>\n</data>', rows)
    if (key(written) !== key(cells)) setCells(written)
  }, [text])
  const change = next => { setCells(next); write(objects.setDataCells(text, next.map((row, r) => r ? row.map(plainNumber) : row)), 'cells') }
  // Without a group, so that one undo brings the old numbers back.
  const replace = next => { setCells(next); write(objects.replaceData(text, next.map((row, r) => r ? row.map(plainNumber) : row), Object.entries(view?.properties ?? {}).filter(([, schema]) => namesColumn(schema)).map(([name]) => name))) }
  const columns = cells?.[0]?.filter(Boolean) ?? []
  // Another way of showing them has other settings.
  const choose = id => {
    let next = objects.setAttribute(text, 'show', id)
    for (const name of Object.keys(view?.properties ?? {})) if (!views.find(item => item.id === id)?.properties?.[name]) next = objects.setAttribute(next, name, null)
    if (attrs.steps && !views.find(item => item.id === id)?.steps?.includes(attrs.steps)) next = objects.setAttribute(next, 'steps', null)
    write(next, 'show')
  }
  const unclear = view?.id !== 'table' && cells && unclearNumber(cells)
  const own = Object.entries(view?.properties ?? {})
  return <>
    <Field label="Show as" hint={view?.description}><select aria-label="Show as" value={show} onChange={event => choose(event.currentTarget.value)}>{views.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></Field>
    <Field label="Paste a table" hint={cells ? 'It takes the place of all the numbers below.' : 'It takes the place of the file.'}><TablePaste onTable={replace} /></Field>
    {cells ? <Field label="Numbers" hint="The first row names the columns."><DataGrid rows={cells} onChange={change} onTable={replace} /></Field>
      : <p class="hint-text">The numbers are in the file <strong>{attrs.src}</strong> beside the slides. <button type="button" class="btn is-small" onClick={() => change([['Name', 'Value'], ['First', '1']])}>Write them here instead</button></p>}
    {unclear && <p class="note">{unclear} is read as {unclear.replace(',', '.')}, with a decimal comma. If you mean thousands, write {unclear.replace(',', '')}.</p>}
    <TextSetting of={props} name="title" label="Title" />
    {cells && <Several label="Pick out" hint="The other rows fade." names={[...new Set(cells.slice(1).map(row => row[0]).filter(Boolean))]} value={attrs.highlight} onChange={value => write(objects.setAttribute(text, 'highlight', value), 'highlight')} />}
    <Fold title="Labels">
      <TextSetting of={props} name="unit" label="Unit" placeholder="kg" />
      <TextSetting of={props} name="caption" label="Line below" placeholder="Source: …" />
    </Fold>
    <Fold title="Rows, order and size">
      <Field label="Order"><select aria-label="Order" value={attrs.sort ?? ''} onChange={event => write(objects.setAttribute(text, 'sort', event.currentTarget.value || null), 'sort')}>
        <option value="">As written</option>{columns.flatMap(name => [[`${name} desc`, `${name}, largest first`], [name, `${name}, smallest first`]]).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        {attrs.sort && !columns.some(name => [name, `${name} desc`].includes(attrs.sort)) && <option value={attrs.sort}>{attrs.sort}</option>}</select></Field>
      {(cells?.length > 4 || attrs.rows) && <Field label="Rows shown" hint="Such as 1-5. Empty: all, in the order above."><input type="text" aria-label="Rows shown" value={attrs.rows ?? ''} onInput={event => { const value = event.currentTarget.value.trim(); if (!value || /^\d+(?:-\d+)?(?:,\s*\d+(?:-\d+)?)*$/.test(value)) write(objects.setAttribute(text, 'rows', value || null), 'rows') }} /></Field>}
      {columns.length > 2 && <>
        <Several label="Columns shown" hint="None ticked: every column of numbers." names={columns.slice(1)} value={attrs.y} onChange={value => write(objects.setAttribute(text, 'y', value), 'y')} />
        <ChoiceSetting of={props} name="x" label="Names of the rows" options={[['', 'The first column'], ...columns.map(name => [name, name])]} />
      </>}
      <TextSetting of={props} name="height" label="Height" type="number" min="100" step="20" placeholder="as much as there is" />
    </Fold>
    {own.length > 0 && <Fold title={view.id === 'table' ? 'Columns' : 'Axis and values'}>{own.map(([name, schema]) => <PropertySetting key={name} of={props} name={name} schema={schema} columns={columns} />)}</Fold>}
    {view?.steps?.length > 0 && <Fold title="While presenting"><ChoiceSetting of={props} name="steps" label="Appears" options={[['', 'All at once'], ...view.steps.map(mode => [mode, mode === 'rows' ? 'One row at a time' : 'One column of numbers at a time'])]} /></Fold>}
  </>
}

// Some of a list of names, as an attribute with commas between them.
function Several({ label, hint, names, value, onChange }) {
  const chosen = listOf(value ?? '')
  const set = (name, on) => {
    const next = names.filter(other => other === name ? on : chosen.includes(other))
    onChange(objects.namesText(next))
  }
  return <Field label={label} hint={hint}><div class="several">{names.map(name => <Check key={name} label={name} checked={chosen.includes(name)} onChange={on => set(name, on)} />)}</div></Field>
}

// Whether a setting holds the name of a column.
const namesColumn = schema => /column/i.test(schema.description ?? '') && fieldKind(schema) === 'text'

// A setting of one way of showing numbers, by its manifest.
function PropertySetting({ of, name, schema, columns }) {
  const { value, set } = attribute(of, name)
  const label = (schema.title ?? name).replace(/-/g, ' ').replace(/^./, first => first.toUpperCase())
  const kind = fieldKind(schema)
  if (kind === 'checkbox') {
    const on = value == null ? !!schema.default : isOn(value)
    return <Field hint={schema.description}><Check label={schema.description ?? label} checked={on} onChange={checked => set(checked === !!schema.default ? null : checked ? true : 'false')} /></Field>
  }
  if (kind === 'select') return <ChoiceSetting of={of} name={name} label={label} hint={schema.description} options={[['', String(schema.default ?? '')], ...schema.enum.filter(option => option !== schema.default).map(option => [String(option), String(option)])]} />
  if (namesColumn(schema)) return <ChoiceSetting of={of} name={name} label={label} hint={schema.description} options={[['', 'none'], ...columns.map(column => [column, column])]} />
  return <TextSetting of={of} name={name} label={label} hint={schema.description} type={kind === 'number' ? 'number' : 'text'} step="any" placeholder={schema.default == null ? '' : String(schema.default)} />
}

// ─── Code, formulas, boxes, columns ──────────────────────────────────────

const LANGUAGES = [['text', 'Plain text'], ['python', 'Python'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['jsx', 'JSX'], ['bash', 'Shell'], ['html', 'HTML'], ['css', 'CSS'], ['json', 'JSON'], ['yaml', 'YAML'], ['sql', 'SQL']]
const SHORT = { js: 'javascript', py: 'python', ts: 'typescript', sh: 'bash', yml: 'yaml' }
function CodeForm({ text, write }) {
  const block = objects.readCode(text)
  const set = (change, group) => write(objects.writeCode({ ...block, ...change }), group)
  const flag = name => ({ checked: block.flags.includes(name), onChange: on => set({ flags: on ? [...block.flags, name] : block.flags.filter(other => other !== name) }, name) })
  const language = SHORT[block.language] ?? (block.language || 'text')
  const runs = ['python', 'javascript'].includes(language)
  return <>
    <Field label="Language"><select aria-label="Language" value={language} onChange={event => set({ language: event.currentTarget.value }, 'language')}>
      {LANGUAGES.map(([id, title]) => <option key={id} value={id}>{title}</option>)}{!LANGUAGES.some(([id]) => id === language) && <option value={language}>{language}</option>}</select></Field>
    <Field label="Code"><TextArea aria-label="Code" rows={8} value={block.code} onInput={code => set({ code }, 'code')} onKeyDown={event => {
      if (event.key !== 'Tab' || event.shiftKey) return
      event.preventDefault()
      document.execCommand('insertText', false, '  ')
    }} /></Field>
    <Check label="A button to copy it" {...flag('copy')} />
    {runs && <><Check label="A button to run it" {...flag('live')} /><Check label="Can be changed while presenting" {...flag('editable')} /></>}
  </>
}

const SYMBOLS = [['\\frac{a}{b}', 'a/b'], ['\\sqrt{x}', '√x'], ['x^{2}', 'x²'], ['x_{i}', 'xᵢ'], ['\\sum_{i=1}^{n}', '∑'], ['\\int_{a}^{b}', '∫'], ['\\lim_{x \\to 0}', 'lim'], ['\\alpha', 'α'], ['\\beta', 'β'], ['\\pi', 'π'], ['\\Delta', 'Δ'], ['\\le', '≤'], ['\\ge', '≥'], ['\\ne', '≠'], ['\\approx', '≈'], ['\\cdot', '·'], ['\\to', '→'], ['\\infty', '∞'], ['\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', '( ∷ )'], ['\\text{text}', 'text']]
function FormulaForm({ text, write }) {
  const area = useRef(null)
  const add = symbol => { area.current.focus(); area.current.setRangeText(symbol, area.current.selectionStart, area.current.selectionEnd, 'end'); area.current.dispatchEvent(new Event('input', { bubbles: true })) }
  return <>
    <Field label="Formula" hint="in LaTeX; the slide shows it as you type"><TextArea inputRef={area} aria-label="Formula" rows={3} value={objects.readFormula(text)} onInput={tex => { if (tex.trim()) write(objects.writeFormula(tex), 'formula') }} /></Field>
    <div class="symbols" role="group" aria-label="Symbols">{SYMBOLS.map(([tex, shown]) => <button type="button" key={tex} class="btn is-small" title={tex} onMouseDown={event => event.preventDefault()} onClick={() => add(tex)}>{shown}</button>)}</div>
  </>
}

const BOXES = ['note', 'tip', 'important', 'warning', 'caution']
function BoxForm({ text, write }) {
  const box = objects.readBox(text)
  const label = type => CALLOUT_LABELS.en[type] ?? type
  const types = [...new Set([...BOXES, ...Object.keys(CALLOUT_LABELS.en), box.type])]
  return <>
    <Field label="Kind"><select aria-label="Kind" value={box.type} onChange={event => write(objects.writeBox(text, { ...box, type: event.currentTarget.value }), 'type')}>{types.map(type => <option key={type} value={type}>{label(type)}</option>)}</select></Field>
    <Field label="Title"><input type="text" aria-label="Title" value={box.title} placeholder={label(box.type)} onInput={event => write(objects.writeBox(text, { ...box, title: event.currentTarget.value }), 'title')} /></Field>
  </>
}

function ColumnsForm({ text, write }) {
  const count = objects.columnCount(text), shares = objects.columnShares(text)
  return <>
    <div class="row"><button type="button" class="btn is-small" onClick={() => write(objects.addColumn(text))}><Icon name="add" size={13} />Column</button>
      <button type="button" class="btn is-small" disabled={count < 2} onClick={() => write(objects.removeColumn(text))}><Icon name="remove" size={13} />Column</button></div>
    {count === 2 && <PercentField label="Width of the first" value={Math.round(shares[0] / (shares[0] + shares[1]) * 100)} min={10} max={90} onChange={value => write(objects.setColumnShares(text, sharesOf(value)), 'widths')} />}
    <div class="row">{new Set(shares).size > 1 && <button type="button" class="btn is-small" onClick={() => write(objects.setColumnShares(text, null))}>Same widths</button>}</div>
    <p class="hint-text">Drag the line between two columns on the slide to change their widths.</p>
  </>
}

// ─── Pictures ────────────────────────────────────────────────────────────

function PicturesForm({ text, write, pickFile }) {
  const [error, setError] = useState(null)
  const copy = work => async files => { setError(null); try { work(await pickFile(files[0])) } catch (problem) { setError(problem.message) } }
  const pictures = objects.picturesIn(text)
  return <>
    {pictures.map((picture, i) => <div class="picture-entry" key={i}>
      <div class="row"><img src={picture.src} alt="" /><PictureButton class="is-small" onFiles={copy(src => write(objects.setPicture(text, i, { src })))}>Replace</PictureButton>
        {pictures.length > 1 && <button type="button" class="btn is-small" onClick={() => write(objects.setPicture(text, i, null))}>Remove</button>}</div>
      <Field label="Description" hint="for people who cannot see it"><input type="text" aria-label="Description" value={picture.alt} onInput={event => write(objects.setPicture(text, i, { alt: event.currentTarget.value }), `alt:${i}`)} /></Field>
      <PercentField label="Width" value={picture.width} none="its own" onChange={width => write(objects.setPicture(text, i, { width }), `width:${i}`)} />
    </div>)}
    <div class="row"><PictureButton class="is-small" onFiles={copy(src => write(`${text} ![](${src})`))}><Icon name="add" size={13} />Picture beside it</PictureButton></div>
    {error && <p class="insert-error" role="alert">{error}</p>}
    <p class="hint-text">Drag a picture's edge on the slide to change its size; it always fits. To crop one or let it fill the slide, choose a layout with a picture.</p>
  </>
}

// ─── Anything else: a deck's own component ───────────────────────────────

function TagForm(props) {
  const { text, write } = props
  const { attrs, tag } = objects.readTag(text)
  const names = tag.name.includes('svg') ? [] : Object.keys(attrs)
  return <>
    {names.map(name => <TextSetting key={name} of={props} name={name} label={name} />)}
    <details class="more"><summary>As it is written</summary><TextArea aria-label="As it is written" rows={5} value={text} onInput={next => { if (next.trim() && objects.readTag(next)) write(next, 'raw') }} /></details>
  </>
}

const FORMS = { data: DataForm, poll: PollForm, scale: ScaleForm, numeric: NumericForm, wordcloud: WordsForm, question: OpenForm, pinpoint: PinpointForm, qrcode: QrForm, videoplayer: VideoForm, bibliography: ReferencesForm }
