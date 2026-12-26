import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { parseSlides } from '../../core/parseSlides.js'
import { replaceSlideSource, setSlideMeta, slideSourceText } from '../../core/editDeck.js'
import { COMPACT_SIZES } from '../../core/compact.js'
import { orderLayouts } from '../../core/layoutOrder.js'
import { normalMode } from '../../runtime/hotspots.js'
import { addAreas, changeLayout, missingAreas, slideDiagnostics } from '../model.js'
import { Field, Fold, NumberInput } from './Field.jsx'
import { Diagnostics } from './Diagnostics.jsx'
import { IncludeForm } from './IncludeForm.jsx'
import { LayoutPictures } from './LayoutPictures.jsx'
import { MarkdownArea } from './MarkdownArea.jsx'
import { ObjectPanel, titleOf } from './ObjectPanel.jsx'
import { PropsForm } from './PropsForm.jsx'
import { DesignPanel, TalkPanel } from './DeckSettings.jsx'
import { AudiencePanel } from './AudiencePanel.jsx'
import { DrawingsPanel } from './DrawingsPanel.jsx'
import { SourcesPanel } from './SourcesPanel.jsx'
import { Choices } from './Choices.jsx'
import { pictures } from './choicePictures.jsx'
import { FindPanel } from './FindPanel.jsx'
import { PANELS } from './Rail.jsx'
import { AiPanel } from './AiPanel.jsx'

// The settings on the right, of one thing at a time: what is selected on the
// slide, else the slide; or another panel of the row at the right edge
// (Rail.jsx), or the slide's Markdown.
export function SidePanel({ state, view, picked, edit, slideEdit, addPictures, writePicked, pickFile, takenRooms, onView, onClose, onEditLayout, onDesignPage, overrides, ai, wanted, onWanted, translation, onAskAi, onRedraw,
  command, onSelect, onInsert, onListed, present, home, reloadPreview, onDraw, drawn, page, rendered }) {
  const { deck, manifests, selectedIndex, range } = state
  const slide = deck.slides[selectedIndex]
  const several = view === 'slide' && !picked && range.length > 1
  const title = view === 'markdown' ? 'Slide as Markdown' : view === 'find' ? 'Find and replace' : view !== 'slide' ? PANELS.find(({ id }) => id === view).panel : picked ? titleOf(picked) : several ? `${range.length} slides` : 'Slide'
  const scroll = useRef(null)
  // The changes an AI proposed are gone through slide by slide, in one list.
  useEffect(() => { scroll.current.scrollTop = 0 }, [title, ['slide', 'markdown'].includes(view) ? selectedIndex : null])
  const undecided = view === 'ai' ? ai.open.length : 0
  return <>
    <div class="panel-head">
      {view !== 'slide' && <button type="button" class="btn is-quiet is-icon" title="Back to the slide" aria-label="Back to the slide" onClick={() => onView('slide')}><Icon name="prev" size={16} /></button>}
      <h2>{title}</h2>
      {undecided > 0 && <span class="muted">{undecided} undecided</span>}
      <button type="button" class="btn is-quiet is-icon" title={undecided ? 'Close; the changes stay here until you close this window' : 'Close'} aria-label="Close the settings" onClick={onClose}><Icon name="close" size={16} /></button>
    </div>
    <div class="panel-scroll" ref={scroll}>
      {view === 'design' ? <DesignPanel state={state} edit={edit} onEditLayout={onEditLayout} onDesignPage={onDesignPage} onTalk={() => onView('talk')} />
        : view === 'talk' ? <TalkPanel state={state} edit={edit} pickFile={pickFile} />
        : view === 'sources' ? <SourcesPanel state={state} edit={edit} command={command} onListed={onListed} />
        : view === 'audience' ? <AudiencePanel state={state} edit={edit} onSelect={onSelect} onInsert={onInsert} present={present} home={home} reloadPreview={reloadPreview} />
        : view === 'drawings' ? <DrawingsPanel state={state} onDraw={onDraw} onSelect={onSelect} drawn={drawn} reloadPreview={reloadPreview} />
          : view === 'find' ? <FindPanel deck={deck} selectedIndex={selectedIndex} edit={edit} onSelect={onSelect} page={page} drawn={rendered} />
          : view === 'ai' ? <AiPanel ai={ai} state={state} picked={picked} wanted={wanted} onWanted={onWanted} translation={translation} />
          : !slide ? <p class="empty">Add a slide to get started.</p>
            : view === 'markdown' ? <SlideMarkdown key={selectedIndex} deck={deck} slide={slide} problems={slideDiagnostics(state.diagnostics, slide)} slideEdit={slideEdit} pickFile={pickFile} takenRooms={takenRooms} />
              : <>
                {picked && <div class="form"><ObjectPanel picked={picked} write={writePicked} registry={state.registry} pickFile={pickFile} state={state} edit={edit} onView={onView} page={page} onRedraw={onRedraw} /></div>}
                {/* Kept meanwhile, so that the pictures of the layouts are there at once afterwards. */}
                <div class="form" hidden={!!picked}>
                  <Diagnostics items={slideDiagnostics(state.diagnostics, slide)} />
                  {slide.include && !several ? <IncludeForm key={selectedIndex} slide={slide} slideEdit={slideEdit} />
                    : <LayoutChoice deck={deck} range={range} slide={slide} manifests={manifests} edit={edit} slideEdit={slideEdit} onEditLayout={onEditLayout} overrides={overrides} onAskAi={onAskAi} />}
                  {!several && <>
                    <PropsForm slide={slide} manifest={manifests.layouts[slide.meta.layout ?? 'generic']} slideEdit={slideEdit} addPictures={addPictures} onAskAi={onAskAi} onRedraw={(name, src, alt) => onRedraw({ src, alt, spot: { slide: selectedIndex, prop: name, diagram: false } })} />
                    <SlideMeta key={selectedIndex} slide={slide} slideEdit={slideEdit} />
                  </>}
                </div>
              </>}
    </div>
  </>
}

const FIRST = 6
// The layout of the selected slides, chosen from pictures.
function LayoutChoice({ deck, range, slide, manifests, edit, slideEdit, onEditLayout, overrides, onAskAi }) {
  const [all, setAll] = useState(false)
  const current = slide.meta.layout ?? 'generic'
  const manifest = manifests.layouts[current]
  const layouts = orderLayouts(Object.values(manifests.layouts))
  // The slide's own is among them, wherever it stands in the order.
  const few = layouts.slice(0, FIRST)
  if (manifest && !few.includes(manifest)) few.splice(-1, 1, manifest)
  const missing = missingAreas(slide, manifest)
  const own = manifest?.areas && manifest.source === 'local'
  const choose = layout => edit(start => {
    let next = start
    for (const index of range) {
      const { id, include, meta } = next.slides[index]
      if (!include && (meta.layout ?? 'generic') !== layout.id) next = parseSlides(changeLayout(next, id, layout.id, layout))
    }
    return { source: next.source, index: null, range }
  })
  return <Field label="Layout" error={manifest ? null : `There is no layout “${current}”; the slide shows as plain text`}>
    <LayoutPictures deck={deck} layouts={all ? layouts : few} every={layouts} overrides={overrides} current={current} onPick={choose} />
    <div class="layout-own">
      {layouts.length > few.length && <button type="button" class="btn is-small" onClick={() => setAll(!all)}>{all ? 'Fewer' : 'All layouts'}</button>}
      <button type="button" class="btn is-small" onClick={() => onEditLayout(current)} title={own ? 'Move, resize and add its areas; every slide with this layout follows' : 'Make a layout of your own from this one, and place its parts where you want them'}>{own ? 'Edit this layout' : 'Make my own from it'}</button>
      <button type="button" class="btn is-small" onClick={() => onAskAi('layout')} title="Have an AI propose other arrangements of this slide">Ask AI</button>
      {missing.length > 0 && <button type="button" class="btn is-small" onClick={() => slideEdit((d, id) => addAreas(d, id, manifest))} title={`The slide has no ${missing.join(', ')} yet`}>Add missing areas</button>}
    </div>
  </Field>
}

// What only some layouts show: the setting, its label, a word of help.
const SHOWN = { chapter: [['number', 'Chapter number'], ['label', 'Word for “Chapter”'], ['description', 'Line below'], ['part', 'Section it starts']], focus: [['eyebrow', 'Line above'], ['attribution', 'Who said it']], 'image-text': [['eyebrow', 'Line above']] }
const EVERY = Object.values(SHOWN).flat()

// The slide's rarer settings, folded away.
function SlideMeta({ slide, slideEdit }) {
  const meta = slide.authoredMeta
  const set = (key, raw, numeric) => {
    const value = raw === '' ? undefined : numeric && Number.isFinite(Number(raw)) ? Number(raw) : raw
    slideEdit((deck, id) => setSlideMeta(deck, id, { [key]: value }), { group: `meta:${key}` })
  }
  const text = (key, label, hint, rest = {}) => <Field key={key} label={label} hint={hint}><input type="text" aria-label={label} value={meta[key] ?? ''} onInput={event => set(key, event.currentTarget.value)} {...rest} /></Field>
  const shown = SHOWN[slide.meta.layout ?? 'generic'] ?? []
  // Written on the slide although its layout does not show it.
  const others = EVERY.filter(([key], i) => meta[key] != null && !shown.some(([other]) => other === key) && EVERY.findIndex(([other]) => other === key) === i)
  return <>
    {[...shown, ...others].map(([key, label]) => key === 'number' ? <Field key={key} label={label}><NumberInput aria-label={label} value={meta.number ?? ''} onChange={raw => set('number', raw, true)} /></Field>
      : text(key, label, shown.some(([other]) => other === key) ? null : 'this layout does not show it'))}
    <Choices label="Text size" columns={4} hint={meta.compact ? 'The heading and the gaps are smaller too.' : null} value={meta.compact ?? 100} options={[100, ...new Set([...COMPACT_SIZES, ...(meta.compact ? [meta.compact] : [])])].sort((a, b) => b - a).map(size => ({ id: size, title: size === 100 ? 'Normal' : `${size} %`, picture: pictures[`size${size}`] ?? pictures.size80 }))}
      onChange={size => slideEdit((deck, id) => setSlideMeta(deck, id, { compact: size === 100 ? undefined : size }))} />
    <Fold title="While presenting">
      {text('time', 'Time for this slide', 'such as 90s or 2m; a rehearsal measures it', { placeholder: 'shared out evenly' })}
      <Choices label="Zoom into parts" columns={4} hint="The keys 1 to 9 zoom in on pictures, code or tables." value={normalMode(meta.hotspots) ?? ''} options={[{ id: '', title: 'As the talk', picture: pictures.asTalk }, { id: 'auto', title: 'Every part', picture: pictures.zoomOn }, { id: 'marked', title: 'Marked', picture: pictures.zoomMarked }, { id: 'off', title: 'Off', picture: pictures.zoomOff }]}
        onChange={value => slideEdit((deck, id) => setSlideMeta(deck, id, { hotspots: value === '' ? undefined : value === 'off' ? false : value }), { group: 'meta:hotspots' })} />
    </Fold>
    <Fold title="Name and link">
      {text('title', 'Name', 'in lists of slides, for one without a heading')}
      {text('section', 'Section', 'at the top of this slide and those after it')}
      {text('id', 'Link target', 'other slides link to it with #name')}
    </Fold>
  </>
}

function SlideMarkdown({ deck, slide, problems, slideEdit, pickFile, takenRooms }) {
  const [error, setError] = useState(null)
  return <div class="form">
    <Diagnostics items={problems} />
    <MarkdownArea label="Slide as Markdown" rows={18} value={slideSourceText(deck, slide.id)} takenRooms={takenRooms}
      onInput={text => slideEdit((d, id) => replaceSlideSource(d, id, text), { group: 'raw' })}
      onPictures={async (files, insert) => { setError(null); try { const paths = []; for (const file of files) paths.push(await pickFile(file)); insert(paths.map(path => `![](${path})`).join('\n')) } catch (problem) { setError(problem.message) } }} />
    {error && <p class="insert-error" role="alert">{error}</p>}
    <p class="hint-text">This is the slide as the file has it. What you change here shows on the slide at once, and the other way round.</p>
  </div>
}
