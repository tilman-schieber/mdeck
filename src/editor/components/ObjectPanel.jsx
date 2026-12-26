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
import { CODE_ACCEPT, codeFilesIn, readCodeFile } from '../codeFile.js'
import { isOnlineVideo } from '../../core/videoAddress.js'
import { useDataFile } from '../dataFile.js'
import { tableOf } from '../../core/tableText.js'
import { DataGrid, TablePaste, enterMovesOn } from './DataGrid.jsx'
import { DropPlace, PictureButton, pictureFiles } from './Pictures.jsx'
import { PictureInfo } from './PictureInfo.jsx'
import { CodeField } from './CodeField.jsx'
import { RedrawOffer } from './RedrawPicture.jsx'
import { spotOfPicture } from '../../ai/placeDrawing.js'

const KINDS = { code: 'Code', blockKatex: 'Formula', callout: 'Box', columns: 'Columns', diagram: 'Diagram', steps: 'One by one', list: 'List', table: 'Table', quote: 'Quote', citation: 'Citation', 'layout-picture': 'Picture' }

export const titleOf = ({ kind, name, pictures, text }) => pictures ? 'Picture' : kind === 'component' ? objects.nameOf(name, text) : KINDS[kind] ?? null

/** Whether there is a form for what is selected on the slide. */
export const hasPanel = picked => !!picked && (picked.pictures || picked.kind === 'component' || ['code', 'blockKatex', 'callout', 'columns', 'diagram', 'citation'].includes(picked.kind))

// The form for the thing selected on the slide. `picked` is what the canvas
// says about it; `write(text, group)` puts other Markdown in its place.
export function ObjectPanel({ picked, write, registry, pickFile, state, edit, onView, onRedraw, page }) {
  const isCode = picked.kind === 'code'
  const text = isCode ? objects.plainCode(picked.text, picked) : picked.text
  const put = isCode ? (next, group) => write(objects.placeCode(next, picked.prefix), group) : write
  const props = { picked, text, write: put, registry, pickFile, state, edit, onView, onRedraw, page, part: picked.part ?? null, arrow: picked.arrow ?? null }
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
// Without https:// an address opens nowhere; it is added once the typing is done.
const withScheme = address => /^[\w-]+(?:\.[\w-]+)+(?:[/?#:]|$)/.test(address.trim()) ? `https://${address.trim()}` : address
function ChoiceSetting({ of, name, label, hint, options, columns = 3 }) {
  const { value, set } = attribute(of, name)
  // With a drawing for each, else a list.
  if (options.every(option => option.picture)) return <Choices label={label} hint={hint} options={options} value={value ?? ''} onChange={set} columns={columns} />
  return <Field label={label} hint={hint}><select aria-label={label} value={value ?? ''} onChange={event => set(event.currentTarget.value)}>{options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></Field>
}
const isOn = value => value != null && !/^(?:false|no|off|0)$/i.test(value)
// A size as a word; the slide's own edge can give it any other.
function SizeSetting({ of, name, label, sizes }) {
  const { value, set } = attribute(of, name)
  const options = Object.entries(sizes).map(([title, size]) => ({ id: size, title }))
  if (value && !options.some(({ id }) => id === value)) options.push({ id: value, title: 'My own' })
  return <Choices label={label} columns={options.length} options={options} value={value ?? ''} onChange={set} />
}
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

const Question = props => <TextSetting of={props} name="question" label="Question" hint={attribute(props, 'question').value ? undefined : "Left empty, phones show the slide's heading."} />
const Qr = props => <SwitchSetting of={props} name="qr" label="Show the QR code for joining" />
const Hint = ({ placeholder, ...props }) => <TextSetting of={props} name="placeholder" label="Hint in the field on the phones" placeholder={placeholder} />
const HEIGHTS = { Low: '360', Normal: '', Tall: '680' }
const Hidden = props => <SwitchSetting of={props} name="results" on="hidden" label="Hide the answers until I show them" />
const Phones = props => <>
  <p class="hint-text">People answer on their phones while you present. <button type="button" class="text-link" onClick={() => props.onView('audience')}>Set it up</button></p>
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
  const swap = i => change(rows.map((row, j) => j === i - 1 ? rows[i] : j === i ? rows[i - 1] : row))
  // A list from elsewhere is an answer in each line.
  const paste = (event, i) => {
    const lines = event.clipboardData.getData('text/plain').split(/\r?\n/).map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean)
    if (lines.length < 2) return
    event.preventDefault()
    change(rows.toSpliced(i, rows[i].text ? 0 : 1, ...lines.map(text => ({ text, right: false }))))
  }
  return <>
    <Question {...props} />
    <Field label="Answers" hint="Tick the right ones, if there are any. You can paste a whole list.">
      <div class="insert-answers" onKeyDown={event => enterMovesOn(event, 'input[type=text]')}>{rows.map((row, i) => <div class="row" key={i}>
        <input type="text" aria-label={`Answer ${i + 1}`} placeholder={i === rows.length - 1 ? 'One more answer' : ''} value={row.text} onPaste={event => paste(event, i)} onInput={event => change(rows.map((other, j) => j === i ? { ...other, text: event.currentTarget.value } : other))} />
        <input type="checkbox" aria-label={`Answer ${i + 1} is right`} title="This answer is right" checked={row.right} onChange={event => change(rows.map((other, j) => j === i ? { ...other, right: event.currentTarget.checked } : other))} />
        <button type="button" class="btn is-small is-icon" title="Move up" aria-label={`Move answer ${i + 1} up`} disabled={!i || i === rows.length - 1} onClick={() => swap(i)}><Icon name="up" size={13} /></button>
        <button type="button" class="btn is-small is-icon" title="Remove this answer" aria-label={`Remove answer ${i + 1}`} disabled={i === rows.length - 1} onClick={() => change(rows.filter((_, j) => j !== i))}><Icon name="close" size={13} /></button>
      </div>)}</div>
    </Field>
    <ChoiceSetting of={props} name="buttons" label="What phones show" options={[{ id: '', title: 'The answers', picture: pictures.answersFull }, { id: 'letters', title: 'A, B, C', picture: pictures.answersLetters, hint: 'For answers that are pictures or long: they stay on the big screen' }, { id: 'numbers', title: '1, 2, 3', picture: pictures.answersNumbers }]} />
    <SwitchSetting of={props} name="multiple" label="People may pick several answers" />
    <Hidden {...props} /><Qr {...props} /><Phones {...props} />
  </>
}
const ScaleForm = props => <>
  <Question {...props} />
  <div class="grid-2">
    <TextSetting of={props} name="min" label="From" type="number" placeholder="1" /><TextSetting of={props} name="max" label="To" type="number" placeholder="5" />
    <TextSetting of={props} name="low" label={`${objects.readTag(props.text).attrs.min || 1} means`} placeholder="Too slow" /><TextSetting of={props} name="high" label={`${objects.readTag(props.text).attrs.max || 5} means`} placeholder="Too fast" />
  </div>
  <Qr {...props} /><Phones {...props} />
</>
const NumericForm = props => <>
  <Question {...props} />
  <div class="grid-2">
    <TextSetting of={props} name="answer" label="Right answer" placeholder="if there is one" /><TextSetting of={props} name="tolerance" label="May be off by" placeholder="0" />
  </div>
  <Hidden {...props} /><Qr {...props} /><Phones {...props} />
  <Fold title="More settings"><TextSetting of={props} name="limit" label="Bars shown at most" type="number" min="1" placeholder="6" /></Fold>
</>
const WordsForm = props => <>
  <Question {...props} />
  <SizeSetting of={props} name="height" label="Height of the cloud" sizes={HEIGHTS} />
  <Qr {...props} /><Phones {...props} />
  <Fold title="More settings"><Hint {...props} placeholder="One word" /></Fold>
</>
const OpenForm = props => <>
  <Question {...props} />
  <Qr {...props} /><Phones {...props} />
  <Fold title="More settings"><Hint {...props} placeholder="Your question" /><TextSetting of={props} name="limit" label="Answers shown at most" hint="The newest ones." type="number" min="1" placeholder="8" /></Fold>
</>
const PinpointForm = props => <>
  <Question {...props} />
  <FileSetting of={props} name="src" label="Picture" accept="picture" />
  {attribute(props, 'src').value && <SpotField {...props} />}
  <TextSetting of={props} name="alt" label="Description" hint="For people who cannot see the picture." />
  <SizeSetting of={props} name="height" label="Height of the picture" sizes={HEIGHTS} />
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
  return <Field label="Right spot, if there is one" hint="Drag on the picture, from the middle of the spot outwards.">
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
      {value && (accept === 'picture' ? <PictureInfo src={value} /> : <span class="muted">{value.split('/').at(-1)}</span>)}
    </div>
  </Field>
}

function VideoForm(props) {
  const { attrs } = objects.readTag(props.text)
  const [online, setOnline] = useState(!!attrs.url)
  // A browser starts a video by itself only without its sound; the players of the sites have their own switch.
  const auto = attrs.play === 'auto'
  return <>
    <div class="segmented" role="group" aria-label="Where the video is">{[[false, 'A file'], [true, 'Online']].map(([value, title]) => <button type="button" key={title} class={online === value ? 'is-active' : ''} aria-pressed={online === value} onClick={() => setOnline(value)}>{title}</button>)}</div>
    {online ? <Field label="Address" hint={attrs.url && !isOnlineVideo(attrs.url) ? undefined : 'From YouTube, Vimeo or SwitchTube.'} error={attrs.url && !isOnlineVideo(attrs.url) ? 'This is not the address of a video at YouTube, Vimeo or SwitchTube. Other websites often do not show inside a slide.' : null}><input type="url" aria-label="Address" value={attrs.url ?? ''} placeholder="https://www.youtube.com/watch?v=…" onInput={event => props.write(objects.setAttribute(objects.setAttribute(props.text, 'src', null), 'url', event.currentTarget.value), 'url')} /></Field>
      : <FileSetting of={{ ...props, write: (text, group) => props.write(objects.setAttribute(text, 'url', null), group) }} name="src" label="Video file" hint="MP4 or WebM, which every browser plays." accept="video" />}
    <ChoiceSetting of={props} name="play" label="Start" columns={2} options={[{ id: '', title: 'When I press play', picture: pictures.playPress }, { id: 'auto', title: 'With the slide', picture: pictures.playAuto, hint: 'As soon as the slide appears, without sound' }]} />
    {!online && !auto && <SwitchSetting of={props} name="muted" label="Without sound" />}
    <PercentField label="Width" value={parseInt(attrs.width) || null} none="Full" onChange={width => props.write(objects.setAttribute(props.text, 'width', width ? `${width}%` : null), 'width')} />
    <Fold title="Shape" open={!!attrs.aspect}><ChoiceSetting of={props} name="aspect" label="Shape" options={[{ id: '', title: 'As it is', picture: pictures.video }, { id: '16/9', title: '16:9', picture: pictures.wide }, { id: '4/3', title: '4:3', picture: pictures.classic }, { id: '1/1', title: 'Square', picture: pictures.square }, { id: '9/16', title: 'Upright', picture: pictures.upright }]} /></Fold>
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
    {now === 'url' && <TextSetting of={props} name="url" label="Address" type="url" placeholder="https://" onChange={event => { const next = withScheme(event.currentTarget.value); if (next !== event.currentTarget.value) write(objects.setAttribute(text, 'url', next), 'url') }} />}
    <SizeSetting of={props} name="size" label="Size" sizes={now === 'url' ? { Small: '140', Normal: '', Large: '320', Huge: '480' } : { Small: '300', Normal: '', Large: '560' }} />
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
    <Choices label="Show as" value={show} onChange={choose} options={inOrder(views).map(({ id, title, description }) => ({ id, title, hint: description, picture: pictures[id] ?? pictures.dataview }))} />
    <Field label="Where the numbers are"><div class="segmented" role="group" aria-label="Where the numbers are">
      <button type="button" class={inFile ? '' : 'is-active'} aria-pressed={!inFile} title={src ? 'Copies the numbers of the file onto the slide' : undefined} onClick={ownNumbers}>On the slide</button>
      <button type="button" class={inFile ? 'is-active' : ''} aria-pressed={inFile} onClick={() => setAsks(true)}>In a file</button></div></Field>
    {inFile && <DataSource src={src} error={fileError} onPick={path => link(path)} pickFile={pickFile} />}
    {!inFile && fileError && <p class="error" role="alert">{fileError}</p>}
    {src && file.error && <p class="error" role="alert">{file.error}</p>}
    {cells && !(asks && !src) && <Field label="Numbers" hint={src ? 'What you change here is saved in the file.' : 'The first row names the columns.'}>
      {!src && <TablePaste onTable={replace} />}
      <DataGrid rows={rest.length ? cells.slice(0, MOST_ROWS + 1) : cells} fixed={rest.length > 0} onChange={src ? changeFile : change} onRemove={src ? removeFromFile : replace} onTable={src ? null : replace} />
      {rest.length > 0 && <span class="hint-text">These are the first {MOST_ROWS} of {cells.length - 1} rows. The slide uses all of them.</span>}
      {file?.changed && <div><button type="button" class="btn is-small" onClick={file.restore}><Icon name="undo" size={13} />Put the file back as it was</button></div>}
    </Field>}
    {unclear && <p class="note">{unclear} is read as {unclear.replace(',', '.')}, with a decimal comma. If you mean thousands, write {unclear.replace(',', '')}.</p>}
    <TextSetting of={props} name="title" label="Title" />
    {cells && names.length > 60 ? <TextSetting of={props} name="highlight" label="Highlight" hint="Names of rows, with commas between them. The others fade." placeholder={names[0]} />
      : cells && <Several label="Highlight" hint={listOf(attrs.highlight ?? '').length ? 'The others fade.' : undefined} names={names} value={attrs.highlight} onChange={value => write(objects.setAttribute(text, 'highlight', value), 'highlight')} />}
    <Fold title="Unit and source">
      <TextSetting of={props} name="unit" label="Unit" hint="Stands behind every number." placeholder="kg" />
      <TextSetting of={props} name="caption" label="Line below" placeholder="Source: …" />
    </Fold>
    <Fold title="Rows, order and size">
      <Field label="Order"><select aria-label="Order" value={attrs.sort ?? ''} onChange={event => write(objects.setAttribute(text, 'sort', event.currentTarget.value || null), 'sort')}>
        <option value="">As written</option>{columns.flatMap(name => [[`${name} desc`, `${name}, largest first`], [name, `${name}, smallest first`]]).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        {attrs.sort && !columns.some(name => [name, `${name} desc`].includes(attrs.sort)) && <option value={attrs.sort}>{attrs.sort}</option>}</select></Field>
      {(cells?.length > 4 || attrs.rows) && <Field label="Rows shown" hint="Such as 1-5. Empty: all, in the order above."><input type="text" aria-label="Rows shown" value={attrs.rows ?? ''} onInput={event => { const value = event.currentTarget.value.trim(); if (!value || /^\d+(?:-\d+)?(?:,\s*\d+(?:-\d+)?)*$/.test(value)) write(objects.setAttribute(text, 'rows', value || null), 'rows') }} /></Field>}
      {columns.length > 2 && <>
        <Several label="Columns shown" hint={attrs.y ? undefined : 'None chosen: all of them.'} names={columns.slice(1)} value={attrs.y} onChange={value => write(objects.setAttribute(text, 'y', value), 'y')} />
        <ChoiceSetting of={props} name="x" label="Names of the rows" options={[['', 'The first column'], ...columns.map(name => [name, name])]} />
      </>}
      <SizeSetting of={props} name="height" label="Height" sizes={{ 'All there is': '', Low: '300', Medium: '450', Tall: '600' }} />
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

// The ways of showing numbers, those that most talks use first.
const COMMON = ['bar', 'line', 'table', 'stat', 'scatter', 'heatmap', 'dumbbell']
const inOrder = views => { const place = ({ id }) => COMMON.includes(id) ? COMMON.indexOf(id) : COMMON.length; return views.toSorted((a, b) => place(a) - place(b)) }

// Some of a list of names, as an attribute with commas between them.
function Several({ label, hint, names, value, onChange }) {
  const chosen = listOf(value ?? '')
  const set = (name, on) => {
    const next = names.filter(other => other === name ? on : chosen.includes(other))
    onChange(objects.namesText(next))
  }
  return <Field label={label} hint={hint}><div class="chips several" role="group" aria-label={label}>{names.map(name => <button type="button" key={name} class="chip" aria-pressed={chosen.includes(name)} onClick={() => set(name, !chosen.includes(name))}>{name}</button>)}</div></Field>
}

// Whether a setting holds the name of a column.
const namesColumn = schema => /column/i.test(schema.description ?? '') && fieldKind(schema) === 'text'

// A setting of one way of showing numbers, by its manifest.
function PropertySetting({ of, name, schema, columns }) {
  const { value, set } = attribute(of, name)
  const label = objects.asWords(schema.title ?? name)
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
  { id: 'read', title: 'To read', picture: pictures.code },
  { id: 'run', title: 'To run', picture: pictures.codeRun, hint: 'A button on the slide runs it and shows the result.' },
  { id: 'edit', title: 'To change and run', picture: pictures.codeEdit, hint: 'You can change it while presenting, and so can readers.' },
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
  const [problem, setProblem] = useState(null)
  // What cannot run is to read. Without a group, so that one undo brings the old code back.
  const load = async ([file]) => {
    setProblem(null)
    try {
      const read = await readCodeFile(file)
      set({ ...read, ...(RUNS.includes(read.language) ? {} : { flags: flags(['live', 'editable'], []) }) })
    } catch (error) { setProblem(error.message) }
  }
  const known = use === 'read' ? LANGUAGES : LANGUAGES.filter(([id]) => RUNS.includes(id))
  return <DropPlace filesIn={codeFilesIn} onFiles={load}>
    <Choices label="What it is for" options={USES} value={use} onChange={choose} />
    {use === 'read' ? <Field label="Language"><select aria-label="Language" value={language} onChange={event => set({ language: event.currentTarget.value }, 'language')}>
      {known.map(([id, title]) => <option key={id} value={id}>{title}</option>)}{!LANGUAGES.some(([id]) => id === language) && <option value={language}>{language}</option>}</select></Field>
      : <Choices label="Language" columns={2} options={known.map(([id, title]) => ({ id, title }))} value={language} onChange={id => set({ language: id })} />}
    <Field label="Code" error={problem}><CodeField aria-label="Code" rows={6} value={block.code} language={language} onInput={code => set({ code }, 'code')} />
      <div class="row field-actions"><PictureButton accept={CODE_ACCEPT} class="is-small" title="Puts the text of a file in place of this code" onFiles={load}><Icon name="file-code" size={13} />Load a file</PictureButton><span class="hint-text">or drop it here</span></div></Field>
    {use !== 'read' && <p class="hint-text">Press the button on the slide to try it.{language === 'python' ? ' Python needs a connection the first time.' : ''}</p>}
    <Check label="Show a button to copy it" checked={has('copy')} onChange={on => set({ flags: flags(['copy'], on ? ['copy'] : []) }, 'copy')} />
  </DropPlace>
}

const SYMBOLS = [['\\frac{a}{b}', 'a/b'], ['\\sqrt{x}', '√x'], ['x^{2}', 'x²'], ['x_{i}', 'xᵢ'], ['\\sum_{i=1}^{n}', '∑'], ['\\int_{a}^{b}', '∫'], ['\\lim_{x \\to 0}', 'lim'], ['\\alpha', 'α'], ['\\beta', 'β'], ['\\pi', 'π'], ['\\Delta', 'Δ'], ['\\le', '≤'], ['\\ge', '≥'], ['\\ne', '≠'], ['\\approx', '≈'], ['\\cdot', '·'], ['\\to', '→'], ['\\infty', '∞'], ['\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', '( ∷ )'], ['\\text{text}', 'text']]
// What is wrong with a formula, as the slide found out when it drew it.
function useFormulaProblem(tex, page) {
  const [problem, setProblem] = useState(null)
  useEffect(() => {
    setProblem(null)
    const look = setTimeout(() => {
      const wrong = [...page?.querySelectorAll('[data-deck-active] .katex-error') ?? []].find(element => element.textContent.trim() === tex.trim())
      setProblem(wrong?.title.replace(/^(?:ParseError: )?KaTeX parse error: |\u0332/g, '') ?? null)
    }, 500)
    return () => clearTimeout(look)
  }, [tex, page])
  return problem
}
function FormulaForm({ text, write, page }) {
  const problem = useFormulaProblem(objects.readFormula(text), page)
  const area = useRef(null)
  const add = symbol => { area.current.focus(); area.current.setRangeText(symbol, area.current.selectionStart, area.current.selectionEnd, 'end'); area.current.dispatchEvent(new Event('input', { bubbles: true })) }
  return <>
    <Field label="Formula" hint="Written in LaTeX." error={problem && `Not complete yet, or a mistake: ${problem}`}><TextArea inputRef={area} aria-label="Formula" rows={3} value={objects.readFormula(text)} onInput={tex => { if (tex.trim()) write(objects.writeFormula(tex), 'formula') }} /></Field>
    <div class="symbols" role="group" aria-label="Symbols">{SYMBOLS.map(([tex, shown]) => <button type="button" key={tex} class="btn is-small" title={tex} onMouseDown={event => event.preventDefault()} onClick={() => add(tex)}>{shown}</button>)}</div>
  </>
}

const BOXES = [['For attention', ['note', 'tip', 'important', 'warning', 'caution', 'example']], ['For a lecture', ['definition', 'theorem', 'lemma', 'corollary', 'proof', 'remark']]]
function BoxForm({ text, write }) {
  const box = objects.readBox(text)
  const label = type => CALLOUT_LABELS.en[type] ?? type
  const own = BOXES.some(([, types]) => types.includes(box.type)) ? [] : [box.type]
  const kinds = ([title, types], extra = []) => <Choices label={title} options={[...types, ...extra].map(type => ({ id: type, title: label(type), picture: pictures[type] ?? pictures.box }))} value={box.type} onChange={type => write(objects.writeBox(text, { ...box, type }), 'type')} />
  const [attention, lecture] = BOXES
  return <>
    <Field label="Title"><input type="text" aria-label="Title" value={box.title} placeholder={label(box.type)} onInput={event => write(objects.writeBox(text, { ...box, title: event.currentTarget.value }), 'title')} /></Field>
    {kinds(attention, own)}
    <Fold title="For a lecture" open={lecture[1].includes(box.type)}>{kinds(['Kind', lecture[1]])}</Fold>
  </>
}

function ColumnsForm({ text, write }) {
  const count = objects.columnCount(text), shares = objects.columnShares(text)
  // Fewer columns lose nothing: what is in the last goes into the one before.
  const setCount = wanted => { let next = text; for (let i = count; i < wanted; i++) next = objects.addColumn(next); for (let i = count; i > wanted; i--) next = objects.removeColumn(next); write(next) }
  const counts = [...new Set([2, 3, 4, count])].sort((a, b) => a - b)
  const uneven = new Set(shares).size > 1
  return <>
    <Choices label="How many" columns={counts.length} options={counts.map(number => ({ id: String(number), title: String(number) }))} value={String(count)} onChange={value => setCount(Number(value))} />
    {count === 2 && <PercentField label="Width of the left column" value={Math.round(shares[0] / (shares[0] + shares[1]) * 100)} min={10} max={90} onChange={value => write(objects.setColumnShares(text, sharesOf(value)), 'widths')} />}
    {uneven && <div><button type="button" class="btn is-small" onClick={() => write(objects.setColumnShares(text, null))}>Same widths</button></div>}
    <p class="hint-text">You can also drag the line between two columns on the slide.</p>
  </>
}

// ─── Pictures ────────────────────────────────────────────────────────────

function PicturesForm({ picked, text, write, pickFile, onRedraw }) {
  const [error, setError] = useState(null)
  const copy = work => async files => { setError(null); try { work(await pickFile(files[0])) } catch (problem) { setError(problem.message) } }
  const pictures = objects.picturesIn(text)
  const replace = i => copy(src => write(objects.setPicture(text, i, { src })))
  return <>
    {pictures.map((picture, i) => <div class="picture-entry" key={i}>
      <DropPlace class="picture-file" filesIn={pictureFiles} onFiles={replace(i)}>
        <img src={picture.src} alt="" />
        <div><PictureInfo src={picture.src} />
          <div class="row"><PictureButton class="is-small" title="You can also drop a picture here" onFiles={replace(i)}>Replace</PictureButton>
            {pictures.length > 1 && <button type="button" class="btn is-small" onClick={() => write(objects.setPicture(text, i, null))}>Remove</button>}</div></div>
      </DropPlace>
      <Field label="Description" hint="For people who cannot see the picture."><input type="text" aria-label="Description" value={picture.alt} onInput={event => write(objects.setPicture(text, i, { alt: event.currentTarget.value }), `alt:${i}`)} /></Field>
      <PercentField label="Width" value={picture.width} none="Original" onChange={width => write(objects.setPicture(text, i, { width }), `width:${i}`)} />
      <RedrawOffer src={picture.src} onRedraw={onRedraw && (() => onRedraw({ src: picture.src, alt: picture.alt, spot: spotOfPicture(picked, i) }))} />
    </div>)}
    <div class="row"><PictureButton class="is-small" onFiles={copy(src => write(`${text} ![](${src})`))}><Icon name="add" size={13} />Another picture beside it</PictureButton></div>
    {error && <p class="insert-error" role="alert">{error}</p>}
    <p class="hint-text">You can also drag the picture's edge on the slide. To fill half or all of the slide with a picture, click beside it and choose a layout.</p>
  </>
}

// ─── Anything else: a deck's own component ───────────────────────────────

function TagForm(props) {
  const { text, write } = props
  const { attrs, tag } = objects.readTag(text)
  const names = tag.name.includes('svg') ? [] : Object.keys(attrs)
  return <>
    {names.map(name => <TextSetting key={name} of={props} name={name} label={objects.asWords(name)} />)}
    <details class="more"><summary>As Markdown</summary><TextArea aria-label="As Markdown" rows={5} value={text} onInput={next => { if (next.trim() && objects.readTag(next)) write(next, 'raw') }} /></details>
  </>
}

const FORMS = { data: DataForm, poll: PollForm, scale: ScaleForm, numeric: NumericForm, wordcloud: WordsForm, question: OpenForm, pinpoint: PinpointForm, qrcode: QrForm, videoplayer: VideoForm, bibliography: ReferencesForm }
