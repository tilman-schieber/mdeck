import { h } from 'preact'
import { useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'
import { slideTexts } from '../../core/outline.js'
import { DEFAULT_REACTIONS, reactionsProblem } from '../../core/reactions.js'
import { activitiesIn } from '../../core/resultsReport.js'
import { setDeckConfig } from '../../core/editDeck.js'
import { keepServer, pollServer } from '../api.js'
import { forgetKey, hasKey } from '../pollServer.js'
import { Answers } from './Answers.jsx'
import { Check } from './Choices.jsx'
import { Field, Fold } from './Field.jsx'
import { ServerForm } from './ServerForm.jsx'
import { askItems } from './insertItems.jsx'

const GUIDE = 'https://mdeck.tilmans.ch/docs/audience.html'
const EMOJI = [...DEFAULT_REACTIONS, '😂', '🎉', '🐢', '🐇', '👎', '🙋', '💡']

// One step of getting a poll to work, with a tick once it is done.
const Step = ({ number, title, done, children }) => <li class={done ? 'is-done' : ''}><span class="step-number" aria-label={done ? 'Done' : undefined}>{done ? <Icon name="check" size={13} /> : number}</span><div><h4>{title}</h4>{children}</div></li>

/** Everything about the people in front of the talk: asking them, their answers, their phones, and readers. */
export function AudiencePanel({ state, edit, onSelect, onInsert, present, home, reloadPreview }) {
  const { deck } = state, config = deck.deckConfig
  const patch = (values, group) => edit(d => setDeckConfig(d, values), { group })
  const [, again] = useState(0)
  const [adding, setAdding] = useState(false)
  const asked = activitiesIn(deck)
  const own = typeof config.server === 'string' && config.server ? config.server.replace(/\/+$/, '') : null
  const server = own ?? pollServer(), connected = !!server && hasKey(server)
  const shown = deck.slides.findIndex(slide => slideTexts(slide).some(text => /<qrcode\b[^>]*\bjoin\b|<(?:poll|scale|numeric|wordcloud|question|pinpoint)\b[^>]*\sqr\b/i.test(text)))
  // The presentation's pages look for the server as they open.
  const changed = () => { again(n => n + 1); reloadPreview() }
  const tiles = askItems(what => { setAdding(false); onInsert(what) }).filter(item => item.picture)
  const slideLink = (index, text) => <button type="button" class="text-link" onClick={() => onSelect(index)}>{text}</button>
  return <div class="form">
    <section aria-label="Ask your audience">
      <h3 class="panel-title">Ask your audience</h3>
      <ol class="guide">
        <Step number={1} title="Put a question on a slide" done={asked.length > 0}>
          {asked.length > 0 && <ul class="asked">{asked.map(({ room, slide, question }) => <li key={room}>{slideLink(slide - 1, `Slide ${slide}`)} {question || room}</li>)}</ul>}
          {asked.length > 0 && !adding ? <button type="button" class="btn is-small" onClick={() => setAdding(true)}><Icon name="add" size={13} />Another question</button>
            : <><p class="hint-text">It comes onto the slide you see now.</p><div class="menu-tiles">{tiles.map(({ label, picture, hint, run }) => <button type="button" class="is-tile" key={label} title={hint} onClick={run}>{picture}<span class="menu-label">{label}</span></button>)}</div></>}
        </Step>
        <Step number={2} title="Connect the phones" done={connected || (!server && !!home)}>
          {connected ? <><p class="hint-text">Phones answer through {server.replace(/^https?:\/\//, '')}.</p><button type="button" class="btn is-small" onClick={() => { forgetKey(server); changed() }}>Forget the server code</button></>
            : !server && home ? <p class="hint-text">Your computer takes the answers while you present from the <a href={home} target="_self">launch page</a>. Phones need to be in the same Wi-Fi.</p>
              : <>
                <p class="hint-text">Phones send their answers to a small server, and the slide shows them as they come in. Often one server is enough for a whole school or company. <a href={GUIDE} target="_blank" rel="noopener">How to get one</a></p>
                <ServerForm key={server} own={own} known={server} onConnected={address => { if (!own) { if (keepServer) keepServer(address); else patch({ server: address }) } changed() }} />
              </>}
        </Step>
        <Step number={3} title="Show the code to join" done={shown >= 0}>
          <p class="hint-text">People scan it once and then answer every question. {shown >= 0 ? <>It is on {slideLink(shown, `slide ${shown + 1}`)}. </> : null}While presenting, <kbd>J</kbd> shows it large over any slide.</p>
          {shown < 0 && <button type="button" class="btn is-small" onClick={() => onInsert('join')}><Icon name="add" size={13} />Put the code on this slide</button>}
        </Step>
        <Step number={4} title="Present">
          <p class="hint-text">When you reach a question, it appears on every phone. Below it you find a lock to end the vote, an eye to hide the answers and a tick for the right one.</p>
          {asked.length > 0 && <button type="button" class="btn is-small" onClick={() => present(deck.slides[asked[0].slide - 1])}><Icon name="play" size={13} />Present from slide {asked[0].slide}</button>}
        </Step>
      </ol>
    </section>
    <section aria-label="Answers"><h3 class="panel-title">Answers</h3><Answers deck={deck} name={state.name} onSelect={onSelect} /></section>
    <section aria-label="On their phones">
      <h3 class="panel-title">On their phones</h3>
      <Reactions config={config} patch={patch} />
      <Fold title="A code and a server of your own" open={!!own || !!config.session?.code}>
        <Field label="Code to join" hint="4 to 8 digits. Without one, mdeck picks it."><input type="text" inputMode="numeric" aria-label="Code to join" value={config.session?.code ?? ''} onInput={event => { const code = event.currentTarget.value.trim(), { code: _, ...rest } = config.session ?? {}; patch({ session: code ? { ...rest, code } : Object.keys(rest).length ? rest : undefined }, 'deck:session:code') }} /></Field>
        <Field label="Server of this talk" hint="Goes along with the talk, for whoever presents it. Its server code does not."><input type="url" aria-label="Server of this talk" value={config.server ?? ''} placeholder="https://" onInput={event => patch({ server: event.currentTarget.value.trim() || undefined }, 'deck:server')} /></Field>
      </Fold>
    </section>
    <section aria-label="Readers">
      <h3 class="panel-title">Readers of the talk</h3>
      <p class="hint-text">Those who get it as a file or a link.</p>
      <Reader config={config} patch={patch} />
    </section>
  </div>
}

function Reactions({ config, patch }) {
  const { reactions } = config, on = !!reactions
  const chosen = Array.isArray(reactions) ? reactions.map(String) : DEFAULT_REACTIONS
  const [word, setWord] = useState('')
  const set = list => { if (list.length) patch({ reactions: list.join() === DEFAULT_REACTIONS.join() ? true : list }, 'deck:reactions') }
  const add = event => { event.preventDefault(); const next = word.trim(); if (next && !chosen.includes(next) && chosen.length < 8 && !reactionsProblem([next])) { set([...chosen, next]); setWord('') } }
  return <>
    <Check label="Reactions: people can send you an emoji" checked={on} onChange={next => patch({ reactions: next ? true : undefined })} />
    {on && <Field label="Which ones" hint={`Up to eight. They float up on your own screen only.`}>
      <div class="chips" role="group" aria-label="Reactions">{[...new Set([...EMOJI, ...chosen])].map(item => <button type="button" key={item} class="chip" aria-pressed={chosen.includes(item)} disabled={!chosen.includes(item) && chosen.length >= 8} onClick={() => set(chosen.includes(item) ? chosen.filter(other => other !== item) : [...chosen, item])}>{item}</button>)}</div>
      <form class="row" onSubmit={add}><input type="text" aria-label="Another reaction" maxlength={16} placeholder="Another emoji or a word" value={word} onInput={event => setWord(event.currentTarget.value)} /><button class="btn is-small" disabled={!word.trim() || chosen.length >= 8}>Add</button></form>
    </Field>}
  </>
}

function Reader({ config, patch }) {
  const set = (key, value) => { const { [key]: _, ...rest } = config.reader ?? {}, next = value === undefined ? rest : { ...rest, [key]: value }; patch({ reader: Object.keys(next).length ? next : undefined }) }
  return <>
    <Check label="They can switch between light and dark" checked={config.reader?.themes !== false} onChange={on => set('themes', on ? undefined : false)} />
    <Check label="They see your speaker notes" checked={config.reader?.notes === true} onChange={on => set('notes', on ? true : undefined)} />
  </>
}
