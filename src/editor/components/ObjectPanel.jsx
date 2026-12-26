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
import { Check, Choices } from './Choices.jsx'
import { pictures } from './choicePictures.jsx'
import { AnswersTo } from './Answers.jsx'
import { DiagramForm } from './DiagramForm.jsx'
import { CitationForm, STYLES } from './SourcesPanel.jsx'
import { listDataFiles, loadDataFile } from '../api.js'
import { DATA_ACCEPT, dataFilesIn, isCancelled } from '../dataImport.js'
import { useDataFile } from '../dataFile.js'
import { tableOf } from '../../core/tableText.js'
import { DataGrid, TablePaste } from './DataGrid.jsx'
import { PictureButton, pictureFiles } from './Pictures.jsx'
import { RedrawOffer } from './RedrawPicture.jsx'
import { spotOfPicture } from '../../ai/placeDrawing.js'

const KINDS = { code: 'Code', blockKatex: 'Formula', callout: 'Box', columns: 'Columns', diagram: 'Diagram', steps: 'One by one', list: 'List', table: 'Table', quote: 'Quote', citation: 'Citation', 'layout-picture': 'Picture' }

export const titleOf = ({ kind, name, pictures, text }) => pictures ? 'Picture' : kind === 'component' ? objects.nameOf(name, text) : KINDS[kind] ?? null

/** Whether there is a form for what is selected on the slide. */
export const hasPanel = picked => !!picked && (picked.pictures || picked.kind === 'component' || ['code', 'blockKatex', 'callout', 'columns', 'diagram', 'citation'].includes(picked.kind))

// The form for the thing selected on the slide. `picked` is what the canvas
// says about it; `write(text, group)` puts other Markdown in its place.
export function ObjectPanel({ picked, write, registry, pickFile, state, edit, onView, onRedraw }) {
  const isCode = picked.kind === 'code'
  const text = isCode ? objects.plainCode(picked.text, picked) : picked.text
  const put = isCode ? (next, group) => write(objects.placeCode(next, picked.prefix), group) : write
  const props = { picked, text, write: put, registry, pickFile, state, edit, onView, onRedraw, part: picked.part ?? null, arrow: picked.arrow ?? null }
  const Form = picked.pictures ? PicturesForm : picked.kind === 'component' ? FORMS[picked.name] ?? TagForm : { code: CodeForm, blockKatex: FormulaForm, callout: BoxForm, columns: ColumnsForm, diagram: DiagramForm, citation: CitationForm }[picked.kind]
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
function ChoiceSetting({ of, name, label, hint, options, columns = 3 }) {
  const { value, set } = attribute(of, name)
  // With a drawing for each, else a list.
  if (options.every(option => option.picture)) return <Choices label={label} hint={hint} options={options} value={value ?? ''} onChange={set} columns={columns} />
  return <Field label={label} hint={hint}><select aria-label={label} value={value ?? ''} onChange={event => set(event.currentTarget.value)}>{options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></Field>
}
const isOn = value => value != null && !/^(?:false|no|off|0)$/i.test(value)
function SwitchSetting({ of, name, label, on = true }) {
  const { value, set } = attribute(of, name)
  return <Check label={label} checked={on === true ? isOn(value) : value === on} onChange={checked => set(checked ? on : null)} />
}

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
const Phones = props => <>
  <p class="hint-text">People answer on their phones while you present. <button type="button" class="text-link" onClick={() => props.onView('audience')}>How to set it up</button></p>
  <AnswersTo room={objects.readTag(props.text).attrs.room} />
</>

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
    <ChoiceSetting of={props} name="buttons" label="On the phones" options={[{ id: '', title: 'In full', picture: pictures.answersFull }, { id: 'letters', title: 'A, B, C', picture: pictures.answersLetters, hint: 'For answers that are pictures or long: they stay on the big screen' }, { id: 'numbers', title: '1, 2, 3', picture: pictures.answersNumbers }]} />
    <SwitchSetting of={props} name="multiple" label="People may pick several answers" />
    <Hidden {...props} /><Qr {...props} /><Phones {...props} />
  </>
}
const ScaleForm = props => <>
  <Question {...props} />
  <div class="grid-2">
    <TextSetting of={props} name="min" label="From" type="number" placeholder="1" /><TextSetting of={props} name="max" label="To" type="number" placeholder="5" />
    <TextSetting of={props} name="low" label="Label at the low end" /><TextSetting of={props} name="high" label="Label at the high end" />
  </div>
  <Qr {...props} /><Phones {...props} />
</>
const NumericForm = props => <>
  <Question {...props} />
  <div class="grid-2">
    <TextSetting of={props} name="answer" label="Right answer" hint="optional" /><TextSetting of={props} name="tolerance" label="May be off by" placeholder="0" />
    <TextSetting of={props} name="limit" label="Bars shown" type="number" min="1" placeholder="6" />
  </div>
  <Hidden {...props} /><Qr {...props} /><Phones {...props} />
</>
const WordsForm = props => <>
  <Question {...props} />
  <TextSetting of={props} name="placeholder" label="Hint in the text field" placeholder="One word" />
  <TextSetting of={props} name="height" label="Height" type="number" min="100" step="20" placeholder="520" />
  <Qr {...props} /><Phones {...props} />
</>
const OpenForm = props => <>
  <Question {...props} />
  <TextSetting of={props} name="placeholder" label="Hint in the text field" />
  <TextSetting of={props} name="limit" label="Answers shown" type="number" min="1" placeholder="8" />
  <Qr {...props} /><Phones {...props} />
</>
const PinpointForm = props => <>
  <Question {...props} />
  <FileSetting of={props} name="src" label="Picture" accept="picture" />
  <TextSetting of={props} name="alt" label="Description" hint="for people who cannot see it" />
  {attribute(props, 'src').value && <SpotField {...props} />}
  <TextSetting of={props} name="height" label="Height" type="number" min="100" step="20" placeholder="520" />
  <Hidden {...props} /><Qr {...props} /><Phones {...props} />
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
    <ChoiceSetting of={props} name="play" label="Start" columns={2} options={[{ id: '', title: 'When I press play', picture: pictures.playPress }, { id: 'auto', title: 'With the slide', picture: pictures.playAuto, hint: 'As soon as the slide appears, without sound' }]} />
    <SwitchSetting of={props} name="muted" label="Without sound" />
    <ChoiceSetting of={props} name="aspect" label="Shape" options={[{ id: '', title: 'As it is', picture: pictures.video }, { id: '16/9', title: '16:9', picture: pictures.wide }, { id: '4/3', title: '4:3', picture: pictures.classic }, { id: '1/1', title: 'Square', picture: pictures.square }, { id: '9/16', title: 'Upright', picture: pictures.upright }]} />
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
    <Choices label="Opens" value={now} onChange={change} options={[{ id: 'url', title: 'A web page', picture: pictures.qrPage }, { id: 'join', title: 'The questions', picture: pictures.qrJoin, hint: 'People answer your questions on their phones' }, { id: 'follow', title: 'The slides', picture: pictures.qrFollow, hint: 'People follow the slides on their phones; publish the talk first' }]} />
    {now === 'url' && <TextSetting of={props} name="url" label="Address" type="url" placeholder="https://" />}
    <TextSetting of={props} name="size" label="Size" type="number" min="80" step="20" placeholder={now === 'url' ? '200' : '420'} />
  </>
}

const ReferencesForm = props => <>
  <p class="hint-text">{props.state.deck.deckConfig.bibliography ? 'Lists the works your slides cite, in the style ' + (STYLES.find(({ id }) => id === (props.state.deck.deckConfig.csl ?? ''))?.title ?? props.state.deck.deckConfig.csl) + '.' : 'Lists the works your slides cite. There are none yet.'}</p>
  <div><button type="button" class="btn is-small" onClick={() => props.onView('sources')}><Icon name="reader" size={13} />Sources of the talk</button></div>
  <ChoiceSetting of={props} name="part" label="Show" options={[['', 'The whole list'], ['1/2', 'The first half'], ['2/2', 'The second half'], ['1/3', 'The first third'], ['2/3', 'The second third'], ['3/3', 'The last third']]} />
</>

// ─── Numbers: charts and tables ──────────────────────────────────────────

function DataForm(props) {
  const { text, write, registry, pickFile } = props
  const { attrs } = objects.readTag(text)
  const views = registry?.dataviews ?? []
  const show = attrs.show || 'table'
  const view = views.find(item => item.id === show)
  const [written, setCells] = useState(() => objects.dataCells(text))
  const src = written ? null : attrs.src
  const file = useDataFile(src)
  const cells = written ?? file?.table?.rows ?? null
  // Rows still empty are only here.
  useEffect(() => {
    const now = objects.dataCells(text)
    const key = rows => rows && objects.setDataCells('<data>\n</data>', rows)
    if (key(now) !== key(written)) setCells(now)
  }, [text])
  const plain = rows => rows.map((row, r) => r ? row.map(plainNumber) : row)
  const change = next => { setCells(next); write(objects.setDataCells(text, plain(next)), 'cells') }
  const holdColumns = Object.entries(view?.properties ?? {}).filter(([, schema]) => namesColumn(schema)).map(([name]) => name)
  // Without a group, so that one undo brings the old numbers back.
  const replace = next => { setCells(next); write(objects.replaceData(text, plain(next), holdColumns)) }
  // The numbers in a file: chosen from this computer, or one beside the slides.
  const [asks, setAsks] = useState(false)
  const [fileError, setFileError] = useState(null)
  const link = async path => {
    setFileError(null)
    try { const { rows } = tableOf((await loadDataFile(await path)).text); setCells(null); setAsks(false); write(objects.linkData(text, await path, rows, holdColumns)) } catch (error) { if (!isCancelled(error)) setFileError(error.message) }
  }
  const ownNumbers = () => { setAsks(false); setFileError(null); if (src) replace(cells ?? [['Name', 'Value'], ['First', '1']]) }
  const inFile = !!src || asks
  // More rows than anyone types into; the rest stays as it is in the file.
  const rest = src && cells?.length > MOST_ROWS + 1 ? cells.slice(MOST_ROWS + 1) : []
  const changeFile = next => file.change([...plain(rest.length ? next.slice(0, MOST_ROWS + 1) : next), ...rest])
  // Settings that name what is gone go with it.
  const removeFromFile = next => { changeFile(next); write(objects.fitSettings(text, [...next, ...rest], holdColumns)) }
  const names = [...new Set((cells ?? []).slice(1).map(row => row[0]).filter(Boolean))]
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
  return <div class="data-form" onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }}
    onDrop={event => { const files = dataFilesIn(event.dataTransfer); if (files.length) { event.preventDefault(); link(pickFile(files[0])) } }}>
    <Choices label="Show as" value={show} onChange={choose} options={views.map(({ id, title, description }) => ({ id, title, hint: description, picture: pictures[id] ?? pictures.dataview }))} />
    <Field label="Where the numbers are"><div class="segmented" role="group" aria-label="Where the numbers are">
      <button type="button" class={inFile ? '' : 'is-active'} aria-pressed={!inFile} title={src ? 'Copies the numbers of the file onto the slide' : undefined} onClick={ownNumbers}>On the slide</button>
      <button type="button" class={inFile ? 'is-active' : ''} aria-pressed={inFile} onClick={() => setAsks(true)}>In a file</button></div></Field>
    {inFile && <DataSource src={src} error={fileError} onPick={path => link(path)} pickFile={pickFile} />}
    {!inFile && fileError && <p class="error" role="alert">{fileError}</p>}
    {!inFile && <Field label="Paste a table" hint="It takes the place of all the numbers below."><TablePaste onTable={replace} /></Field>}
    {src && file.error && <p class="error" role="alert">{file.error}</p>}
    {cells && !(asks && !src) && <Field label="Numbers" hint={src ? 'What you change here is saved in the file.' : 'The first row names the columns.'}>
      <DataGrid rows={rest.length ? cells.slice(0, MOST_ROWS + 1) : cells} fixed={rest.length > 0} onChange={src ? changeFile : change} onRemove={src ? removeFromFile : replace} onTable={src ? null : replace} />
      {rest.length > 0 && <span class="hint-text">These are the first {MOST_ROWS} of {cells.length - 1} rows. The slide uses all of them.</span>}
      {file?.changed && <div><button type="button" class="btn is-small" onClick={file.restore}><Icon name="undo" size={13} />Put the file back as it was</button></div>}
    </Field>}
    {unclear && <p class="note">{unclear} is read as {unclear.replace(',', '.')}, with a decimal comma. If you mean thousands, write {unclear.replace(',', '')}.</p>}
    <TextSetting of={props} name="title" label="Title" />
    {cells && names.length > 60 ? <TextSetting of={props} name="highlight" label="Pick out" hint="Names of rows, with commas between them. The others fade." placeholder={names[0]} />
      : cells && <Several label="Pick out" hint="The other rows fade." names={names} value={attrs.highlight} onChange={value => write(objects.setAttribute(text, 'highlight', value), 'highlight')} />}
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
  </div>
}

// Which file the numbers are in: one that is there already, or another one.
const MOST_ROWS = 200
function DataSource({ src, error, onPick, pickFile }) {
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  useEffect(() => { listDataFiles().then(setFiles, () => {}) }, [src])
  const named = src?.replace(/^\.\//, '')
  const others = files.filter(file => file !== named)
  const take = async chosen => { setBusy(true); try { await onPick(pickFile(chosen[0])) } finally { setBusy(false) } }
  return <div class="data-source">
    {(src || others.length > 0) && <select aria-label="The file" value={named ?? ''} onChange={event => onPick(event.currentTarget.value)}>
      {src ? <option value={named}>{named}</option> : <option value="" disabled>Files of this talk</option>}{others.map(file => <option key={file} value={file}>{file}</option>)}</select>}
    <PictureButton accept={DATA_ACCEPT} class="is-small" onFiles={take}><Icon name="table" size={13} />{busy ? 'Copying…' : src ? 'Another file' : 'Choose a file'}</PictureButton>
    {!src && <span class="hint-text">A CSV or Excel file. You can also drop it here.</span>}
    {error && <span class="error" role="alert">{error}</span>}
  </div>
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

const LANGUAGES = [['text', 'Plain text'], ['python', 'Python'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['jsx', 'JSX'], ['bash', 'Shell'], ['html', 'HTML'], ['css', 'CSS'], ['json', 'JSON'], ['yaml', 'YAML'], ['sql', 'SQL'], ['java', 'Java'], ['c', 'C'], ['cpp', 'C++'], ['r', 'R'], ['rust', 'Rust'], ['go', 'Go']]
const SHORT = { js: 'javascript', py: 'python', ts: 'typescript', sh: 'bash', yml: 'yaml' }
const RUNS = ['python', 'javascript']
const USES = [
  { id: 'read', title: 'To read', picture: pictures.code, hint: 'In colors, without a button' },
  { id: 'run', title: 'To run', picture: pictures.codeRun, hint: 'A button on the slide runs it and shows what comes out' },
  { id: 'edit', title: 'To change and run', picture: pictures.codeEdit, hint: 'You change it on the slide while presenting, and readers can too' },
]
function CodeForm({ text, write }) {
  const block = objects.readCode(text)
  const set = (change, group) => write(objects.writeCode({ ...block, ...change }), group)
  const has = name => block.flags.includes(name)
  const flags = (names, on) => [...block.flags.filter(other => !names.includes(other)), ...on]
  const language = SHORT[block.language] ?? (block.language || 'text')
  const use = has('editable') ? 'edit' : has('live') ? 'run' : 'read'
  // Only some languages run in a browser: one that does not takes Python's place.
  const choose = id => set({ flags: flags(['live', 'editable'], { read: [], run: ['live'], edit: ['live', 'editable'] }[id]), ...(id !== 'read' && !RUNS.includes(language) ? { language: 'python' } : {}) })
  const known = use === 'read' ? LANGUAGES : LANGUAGES.filter(([id]) => RUNS.includes(id))
  return <>
    <Choices label="What it is for" options={USES} value={use} onChange={choose} />
    {use === 'read' ? <Field label="Language"><select aria-label="Language" value={language} onChange={event => set({ language: event.currentTarget.value }, 'language')}>
      {known.map(([id, title]) => <option key={id} value={id}>{title}</option>)}{!LANGUAGES.some(([id]) => id === language) && <option value={language}>{language}</option>}</select></Field>
      : <Choices label="Language" columns={2} options={known.map(([id, title]) => ({ id, title }))} value={language} onChange={id => set({ language: id })} />}
    <Field label="Code"><TextArea aria-label="Code" rows={8} value={block.code} onInput={code => set({ code }, 'code')} onKeyDown={event => {
      if (event.key !== 'Tab' || event.shiftKey) return
      event.preventDefault()
      document.execCommand('insertText', false, '  ')
    }} /></Field>
    {use !== 'read' && <p class="hint-text">It runs in the browser of whoever looks at it, on slides and for readers. Its button on the slide runs it here too.{language === 'python' ? ' Python is loaded the first time, which needs a network.' : ''}</p>}
    <Check label="A button to copy it" checked={has('copy')} onChange={on => set({ flags: flags(['copy'], on ? ['copy'] : []) }, 'copy')} />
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

const BOXES = [['For attention', ['note', 'tip', 'important', 'warning', 'caution', 'example']], ['For a lecture', ['definition', 'theorem', 'lemma', 'corollary', 'proof', 'remark']]]
function BoxForm({ text, write }) {
  const box = objects.readBox(text)
  const label = type => CALLOUT_LABELS.en[type] ?? type
  const own = BOXES.some(([, types]) => types.includes(box.type)) ? [] : [box.type]
  return <>
    {BOXES.map(([title, types], i) => <Choices key={title} label={title} options={[...types, ...(i ? [] : own)].map(type => ({ id: type, title: label(type), picture: pictures[type] ?? pictures.box }))} value={box.type} onChange={type => write(objects.writeBox(text, { ...box, type }), 'type')} />)}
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

function PicturesForm({ picked, text, write, pickFile, onRedraw }) {
  const [error, setError] = useState(null)
  const copy = work => async files => { setError(null); try { work(await pickFile(files[0])) } catch (problem) { setError(problem.message) } }
  const pictures = objects.picturesIn(text)
  return <>
    {pictures.map((picture, i) => <div class="picture-entry" key={i}>
      <div class="row"><img src={picture.src} alt="" /><PictureButton class="is-small" onFiles={copy(src => write(objects.setPicture(text, i, { src })))}>Replace</PictureButton>
        {pictures.length > 1 && <button type="button" class="btn is-small" onClick={() => write(objects.setPicture(text, i, null))}>Remove</button>}</div>
      <Field label="Description" hint="for people who cannot see it"><input type="text" aria-label="Description" value={picture.alt} onInput={event => write(objects.setPicture(text, i, { alt: event.currentTarget.value }), `alt:${i}`)} /></Field>
      <PercentField label="Width" value={picture.width} none="its own" onChange={width => write(objects.setPicture(text, i, { width }), `width:${i}`)} />
      <RedrawOffer src={picture.src} onRedraw={onRedraw && (() => onRedraw({ src: picture.src, alt: picture.alt, spot: spotOfPicture(picked, i) }))} />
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
