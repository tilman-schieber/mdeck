import { h } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { isThere } from '../../ai/placeDrawing.js'
import { kindOfPicture } from '../pictureForAi.js'
import { ModelChoice, Said } from './AiPanel.jsx'

/** Below a picture's settings: has an AI redraw it in the theme's colours. Nothing for a drawing that follows them already. */
export function RedrawOffer({ src, onRedraw }) {
  const [kind, setKind] = useState(null)
  useEffect(() => {
    let gone = false
    setKind(null)
    if (src) kindOfPicture(src).then(found => { if (!gone) setKind(found) }, () => {})
    return () => { gone = true }
  }, [src])
  if (!onRedraw || !['photo', 'drawing'].includes(kind)) return null
  return <div class="redraw-offer">
    {kind === 'photo' ? <p class="hint-text">This looks like a photo, which an AI can rarely redraw. <button type="button" class="link" onClick={onRedraw}>It is a sketch or a chart</button></p>
      : <><button type="button" class="btn is-small" onClick={onRedraw}><Icon name="ai" size={13} />Redraw with AI</button><p class="hint-text">As a drawing in the colors of your theme. You see it first, and this picture stays in your files.</p></>}
  </div>
}

/** In the AI's panel: what is to be redrawn, how, and by whom. `redraw` is { src, alt, spot }. */
export function RedrawBox({ ai, state, redraw, onConnection, onClose }) {
  const { src, alt, spot } = redraw
  const [wish, setWish] = useState('')
  const { connect, run } = ai
  const { model, chosen, ask, none, blind, instead, role } = ai.picked('drawing', '', { sees: true })
  const there = isThere(state.deck, spot, src)
  const submit = event => { event?.preventDefault(); if (!model || run || !there) return; ai.draw({ spot, src, alt, wish }); onClose() }
  return <form class="ai-request" onSubmit={submit}>
    <div class="redraw-head"><img src={src} alt={alt || 'The picture'} /><div><strong>Redraw this picture</strong><p class="hint-text">Diagrams, sketches and simple charts work best.</p></div></div>
    <textarea rows={3} aria-label="What should be different?" value={wish} placeholder="What should be different? For example: labels in German. Leave this empty to redraw it as it is"
      onInput={event => setWish(event.currentTarget.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit() } }} />
    <ModelChoice connect={connect} role={role} model={model} chosen={chosen && !instead} ask={ask} none={none} onConnection={onConnection} />
    {instead && <p class="hint-text">{instead} cannot read pictures, so {model?.id} does this.</p>}
    {blind && <p class="insert-error" role="alert">{connect.current.name} has no model that can read pictures{connect.current.kind === 'ollama' ? '. Get one first, for example with “ollama pull qwen3-vl”' : '. Choose another service'}.</p>}
    {!there && <p class="insert-error" role="alert">The picture is no longer in this place. Select it on the slide again.</p>}
    <div class="row">
      <button type="submit" class="btn is-primary" disabled={!model || !!run || !there}><Icon name="ai" size={14} />Redraw</button>
      <button type="button" class="btn" onClick={onClose}>Cancel</button>
      <Said run={run} />
    </div>
    <p class="hint-text">{connect.current.name} gets this picture and the text of its slide, not the rest of your talk.</p>
  </form>
}

/** On a proposed drawing: what to look at before it is accepted. */
export function DrawingCheck({ item }) {
  const { drawing, picture } = item
  if (!drawing) return null
  return <>
    <p class="ai-facts"><Icon name="alert" size={13} />{picture ? 'Compare it with your picture: an AI can misread numbers and labels.' : 'Check what it shows: an AI can be wrong.'}</p>
    {picture && <img class="redraw-original" src={`data:${picture.type};base64,${picture.data}`} alt="Your picture" />}
    {drawing.words.length > 0 && <details><summary>All words in it</summary><p>{drawing.words.join(' · ')}</p></details>}
  </>
}
