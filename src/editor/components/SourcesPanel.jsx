import { h } from 'preact'
import { useMemo, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { scanCitations } from '../../core/citations.js'
import { slideTexts } from '../../core/outline.js'
import { setDeckConfig } from '../../core/editDeck.js'
import { DOI, lookUpDoi, useReferences } from '../useReferences.js'
import { readCitation, writeCitation } from '../canvas/inline.js'
import { Check, Choices } from './Choices.jsx'
import { Field } from './Field.jsx'
import { PictureButton } from './Pictures.jsx'
import { savePictureFile } from '../api.js'

const FILES = '.bib,.json,.yml,.yaml'
export const STYLES = [
  { id: '', title: 'APA', text: '(Lee, 2024)', hint: 'Name and year, as in psychology and many other fields' },
  { id: 'harvard1', title: 'Harvard', text: '(Lee 2024)', hint: 'Name and year without a comma' },
  { id: 'vancouver', title: 'Vancouver', text: '(1)', hint: 'Numbers, as in medicine' },
]

const lastName = name => name.includes(',') ? name.split(',')[0] : name
const whoOf = ({ authors, title, id }) => !authors.length ? title || id : authors.length > 2 ? `${lastName(authors[0])} et al.` : authors.map(lastName).join(' & ')
const matches = (work, words) => { const text = [work.id, work.title, work.year, work.container, ...work.authors].join(' ').toLowerCase(); return words.every(word => text.includes(word)) }

// Works to look through; `action(work)` is what stands at the end of each.
function Works({ works, chosen = null, onPick = null, action = null, below = null }) {
  const [query, setQuery] = useState('')
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = works.filter(work => matches(work, words)).sort((a, b) => whoOf(a).localeCompare(whoOf(b)) || (a.year ?? 0) - (b.year ?? 0))
  const about = work => <span class="work-about"><strong>{whoOf(work)}{work.year ? ` ${work.year}` : ''}</strong>{work.authors.length > 0 && <span>{work.title}</span>}</span>
  return <div class="works">
    {works.length > 5 && <input type="search" aria-label="Look for a work" placeholder="Name, title or year" value={query} onInput={event => setQuery(event.currentTarget.value)} />}
    <ul>{found.map(work => <li key={work.id} class={chosen === work.id ? 'is-chosen' : ''}>
      <div class="work-row">{onPick ? <button type="button" class="work-pick" aria-pressed={chosen === work.id} onClick={() => onPick(work)}>{about(work)}</button> : about(work)}{action?.(work)}</div>
      {below?.(work)}
    </li>)}</ul>
    {!found.length && <p class="hint-text">Nothing with “{query}”.</p>}
  </div>
}

// What each kind of work asks for besides authors, title and year.
const KINDS = {
  article: ['Article', [['journal', 'Journal'], ['volume', 'Volume'], ['pages', 'Pages'], ['doi', 'DOI']]],
  book: ['Book', [['publisher', 'Publisher'], ['url', 'Address online']]],
  incollection: ['Chapter', [['booktitle', 'In the book'], ['editor', 'Editor of the book'], ['publisher', 'Publisher'], ['pages', 'Pages']]],
  inproceedings: ['Conference', [['booktitle', 'Conference'], ['pages', 'Pages'], ['doi', 'DOI']]],
  phdthesis: ['Thesis', [['school', 'University'], ['url', 'Address online']]],
  online: ['Web page', [['url', 'Address'], ['organization', 'Website']]],
}
const people = text => text.split(/\n+/).map(line => line.trim()).filter(Boolean).join(' and ')
function WorkForm({ entry = null, onDone, onSave, onRemove = null }) {
  const [type, setType] = useState(entry?.type ?? 'article')
  const values = Object.fromEntries(Object.entries(entry?.fields ?? {}).map(([name, { value }]) => [name, value]))
  // BibLaTeX says `date` and `journaltitle` where BibTeX says `year` and `journal`.
  const named = name => ({ year: 'date', journal: 'journaltitle' })[name] in values && !(name in values) ? { year: 'date', journal: 'journaltitle' }[name] : name
  const [draft, setDraft] = useState({})
  const [error, setError] = useState(null)
  const valueOf = name => draft[name] ?? values[named(name)] ?? ''
  const field = (name, label, rest = {}) => <Field key={name} label={label}><input type="text" aria-label={label} value={valueOf(name)} onInput={event => setDraft({ ...draft, [name]: event.currentTarget.value })} {...rest} /></Field>
  const run = work => async event => { event.preventDefault(); setError(null); try { await work(); onDone() } catch (problem) { setError(problem.message) } }
  const save = run(async () => {
    if (!valueOf('title').trim()) throw new Error('Write at least the title.')
    await onSave({ type, fields: Object.fromEntries(Object.entries(draft).map(([name, value]) => [named(name), value])) })
  })
  const kinds = [...Object.entries(KINDS).map(([id, [title]]) => ({ id, title })), ...(type in KINDS ? [] : [{ id: type, title: type }])]
  return <form class="form work-form" onSubmit={save}>
    <Choices label="Kind" options={kinds} value={type} onChange={setType} />
    <Field label="Authors" hint="each on a line of its own"><textarea aria-label="Authors" rows={2} value={(draft.author ?? values.author ?? '').split(/\s+and\s+/i).join('\n')} placeholder="Ada Lovelace" onInput={event => setDraft({ ...draft, author: people(event.currentTarget.value) })} onKeyDown={event => event.stopPropagation()} /></Field>
    {field('title', 'Title')}{field('year', 'Year', { inputMode: 'numeric' })}
    {(KINDS[type]?.[1] ?? []).map(([name, label]) => field(name, label))}
    {error && <p class="insert-error" role="alert">{error}</p>}
    <div class="row"><button class="btn is-small is-primary">{entry ? 'Save' : 'Add'}</button><button type="button" class="btn is-small" onClick={onDone}>Cancel</button>
      {onRemove && <><span class="spacer" /><button type="button" class="btn is-small" onClick={run(onRemove)}>Remove the work</button></>}</div>
  </form>
}

function Paste({ onText, onDone }) {
  const [text, setText] = useState('')
  const [state, setState] = useState({})
  const add = async event => {
    event.preventDefault()
    setState({ busy: true })
    try {
      const doi = !text.includes('@') && DOI.exec(text)?.[0]
      if (!text.trim()) throw new Error('Paste something first.')
      await onText(doi ? await lookUpDoi(doi) : text)
      onDone()
    } catch (error) { setState({ error: error.message }) }
  }
  return <form class="form work-form" onSubmit={add}>
    <Field label="A DOI, or BibTeX" hint="A DOI such as 10.1038/171737a0 is looked up at doi.org. “Cite” on Google Scholar and in library catalogues gives BibTeX.">
      <textarea aria-label="A DOI, or BibTeX" rows={4} value={text} placeholder="10.… or @article{…" onInput={event => setText(event.currentTarget.value)} autofocus /></Field>
    {state.error && <p class="insert-error" role="alert">{state.error}</p>}
    <div class="row"><button class="btn is-small is-primary" disabled={state.busy}>{state.busy ? 'Looking it up…' : 'Add'}</button><button type="button" class="btn is-small" onClick={onDone}>Cancel</button></div>
  </form>
}

/** The works the talk can cite: where they come from, citing them, and how they show. */
export function SourcesPanel({ state, edit, command, onListed }) {
  const { deck } = state, config = deck.deckConfig
  const patch = (values, group) => edit(d => setDeckConfig(d, values), { group })
  const sources = useReferences({ state, patch })
  const [open, setOpen] = useState(null) // 'paste', 'write' or a work's id
  const [error, setError] = useState(null)
  const { works, files, named } = sources
  // On which slides each work is cited.
  const cited = useMemo(() => {
    const ids = new Set(works.map(work => work.id)), found = new Map()
    deck.slides.forEach((slide, i) => { for (const text of slideTexts(slide)) for (const { items } of scanCitations(text, { isKey: id => ids.has(id) })) for (const { id } of items) found.set(id, [...new Set([...found.get(id) ?? [], i + 1])]) })
    return found
  }, [deck, files])
  const keep = use => async chosen => { setError(null); try { for (const file of chosen) use((await savePictureFile(file)).path) } catch (problem) { setError(problem.message) } }
  const drop = event => { const dropped = [...event.dataTransfer.files].filter(file => /\.(?:bib|json|ya?ml)$/i.test(file.name)); if (dropped.length) { event.preventDefault(); keep(sources.addFile)(dropped) } }
  const style = config.csl === 'apa' ? '' : config.csl ?? ''
  const listed = deck.slides.findIndex(slide => slideTexts(slide).some(text => /<bibliography\b/i.test(text)))
  const ways = <div class={`ways${named.length ? ' is-small' : ''}`}>
    <PictureButton multiple accept={FILES} class="way" onFiles={keep(sources.addFile)}><Icon name="download" size={18} /><span><strong>Import a file</strong><small>from Zotero, Mendeley, Citavi …: .bib, .json or .yml</small></span></PictureButton>
    <button type="button" class="btn way" aria-expanded={open === 'paste'} onClick={() => setOpen(open === 'paste' ? null : 'paste')}><Icon name="link" size={18} /><span><strong>Paste a DOI or BibTeX</strong><small>one work or many</small></span></button>
    <button type="button" class="btn way" aria-expanded={open === 'write'} onClick={() => setOpen(open === 'write' ? null : 'write')}><Icon name="pen" size={18} /><span><strong>Write one yourself</strong><small>authors, title, year</small></span></button>
  </div>
  return <div class="form" onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }} onDrop={drop}>
    {!named.length && <p class="hint-text">Collect the works your talk refers to. Then cite them with a click: mdeck writes the citation, the reference at the bottom of the slide and the list at the end.</p>}
    {ways}
    {open === 'paste' && <Paste onText={sources.addText} onDone={() => setOpen(null)} />}
    {open === 'write' && <WorkForm onSave={sources.addWork} onDone={() => setOpen(null)} />}
    {(error ?? sources.failed) && <p class="insert-error" role="alert">{error ?? sources.failed}</p>}
    {named.length > 0 && <>
      {files === null ? <p class="hint-text">Reading…</p> : works.length > 0 && <Field label="Your works" hint="“Cite” puts the work where you last wrote on the slide.">
        <Works works={works} action={work => <>
          {work.editable && <button type="button" class="btn is-small is-icon is-quiet" title="Change" aria-label={`Change ${whoOf(work)}`} aria-expanded={open === work.id} onClick={() => setOpen(open === work.id ? null : work.id)}><Icon name="pen" size={13} /></button>}
          <button type="button" class="btn is-small" aria-label={`Cite ${whoOf(work)}${work.year ? ` ${work.year}` : ''}`} onClick={() => command({ inline: `[@${work.id}]` })}>Cite</button></>}
          below={work => <>
            {cited.has(work.id) && <small class="muted">on slide {cited.get(work.id).join(', ')}</small>}
            {open === work.id && <WorkForm entry={sources.entryOf(work)} onSave={next => sources.changeWork(work, next)} onRemove={() => sources.removeWork(work)} onDone={() => setOpen(null)} />}
          </>} />
      </Field>}
      <Choices label="Style" options={[...STYLES, ...(STYLES.some(({ id }) => id === style) ? [] : [{ id: style, title: style.split('/').at(-1), text: '…' }])]} value={style} onChange={id => patch({ csl: id || undefined })} />
      <div><PictureButton accept=".csl" class="is-small" title="A style file; there is one for almost every journal at zotero.org/styles" onFiles={keep(csl => patch({ csl }))}>Another style (.csl)</PictureButton></div>
      <Check label="The full reference at the bottom of each slide that cites it" checked={config.show?.citations !== false} onChange={on => { const { citations, ...show } = config.show ?? {}; const next = on ? show : { ...show, citations: false }; patch({ show: Object.keys(next).length ? next : undefined }) }} />
      <Field label="List of references">
        {listed < 0 ? <div><button type="button" class="btn is-small" onClick={onListed}><Icon name="add" size={13} />Put it on a new last slide</button></div>
          : <span class="hint">On slide {listed + 1}.</span>}
        <Check label="With every work, cited or not" checked={[config.nocite].flat().includes('*')} onChange={on => { const keys = [config.nocite ?? []].flat().filter(key => key !== '*'); patch({ nocite: on ? [...keys, '*'] : keys.length ? keys : undefined }) }} />
      </Field>
      <Field label="Files">
        <ul class="kept-files">{named.map(file => { const problem = files?.find(other => other.file === file)?.error; return <li key={file}><span title={file}>{file.split('/').at(-1)}{problem && <span class="error"> {problem}</span>}</span>
          <button type="button" class="btn is-small is-icon is-quiet" title="Leave this file out of the talk" aria-label={`Leave out ${file}`} onClick={() => sources.removeFile(file)}><Icon name="close" size={13} /></button></li> })}</ul>
      </Field>
    </>}
  </div>
}

/** A citation that is selected on the slide: which work, how, and which page. */
export function CitationForm({ text, write, state, edit, onView }) {
  const sources = useReferences({ state, patch: values => edit(d => setDeckConfig(d, values)) })
  const cited = readCitation(text)
  const [more, setMore] = useState(false)
  if (!cited) return <Field label="Citation" hint="Several works with ; between them, and words before or after each."><input type="text" aria-label="Citation" value={text.slice(1, -1)} onInput={event => { const next = event.currentTarget.value.replace(/[[\]\n]/g, ''); if (scanCitations(`[${next}]`).length) write(`[${next}]`, 'citation') }} /></Field>
  const { works } = sources
  const work = works.find(({ id }) => id === cited.id), also = works.find(({ id }) => id === cited.also)
  const set = (change, group) => write(writeCitation({ ...cited, ...change }), group)
  const who = work ? whoOf(work) : 'Name', year = work?.year ?? 'year', number = state.deck.deckConfig.csl === 'vancouver'
  const ways = [
    { id: 'brackets', title: 'In brackets', text: number ? '(1)' : `(${who}, ${year})` },
    { id: 'sentence', title: 'In the sentence', text: number ? `${who} (1)` : `${who} (${year})` },
    ...(number ? [] : [{ id: 'year', title: 'Only the year', text: `(${year})` }]),
  ]
  return <>
    {work && <p class="cited-work"><strong>{whoOf(work)}{work.year ? ` ${work.year}` : ''}</strong> {work.title}</p>}
    {sources.files && !work && <p class="note">{works.length ? <>None of your sources has the key {cited.id}. Choose one below.</> : <>This talk has no sources yet. <button type="button" class="text-link" onClick={() => onView('sources')}>Add the work</button> it cites.</>}</p>}
    <Choices label="Shown as" columns={1} options={ways} value={cited.style} onChange={style => set({ style, ...(style === 'brackets' ? {} : { also: '' }) })} />
    <Field label="Page or chapter" hint="Such as 12, 12-15 or ch. 3."><input type="text" aria-label="Page or chapter" value={cited.page.replace(/^p\. /, '')} onInput={event => set({ page: event.currentTarget.value.replace(/[[\];@]/g, '') }, 'page')} /></Field>
    {works.length > 0 && <Field label={more ? 'Cited together with it' : 'Work'}>
      {also && <div class="row"><span>With {whoOf(also)} {also.year}</span><button type="button" class="btn is-small is-icon" title="Without it" aria-label={`Without ${whoOf(also)}`} onClick={() => set({ also: '' })}><Icon name="close" size={13} /></button></div>}
      <Works key={String(more)} works={more ? works.filter(({ id }) => id !== cited.id) : works} chosen={more ? cited.also : cited.id} onPick={({ id }) => { set(more ? { also: id } : { id, also: cited.also === id ? '' : cited.also }); setMore(false) }} />
      {cited.style === 'brackets' && works.length > 1 && <div><button type="button" class="btn is-small" onClick={() => setMore(!more)}>{more ? 'Back' : also ? 'Another one in its place' : 'Cite another work with it'}</button></div>}
    </Field>}
  </>
}
