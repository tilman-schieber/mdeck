// A check of the deck, as `mdeck check` and the launch page of `mdeck run` make it.
import { useState } from 'preact/hooks'
import { Diagnostics } from '../src/editor/components/Diagnostics.jsx'
import { readAgain } from './deck.js'
import { useDialog } from '../src/editor/useDialog.js'

const shownItems = items => items.map(d => ({ ...d, message: d.file ? `${d.file}: ${d.message}` : d.message }))

export function TalkMenu({ flush, commands }) {
  const [talk, setTalk] = useState(null)
  const load = async () => {
    await flush()
    setTalk({ loading: true })
    await readAgain()
    const { problems } = await import('./share.js')
    setTalk({ problems: await problems() })
  }
  const measure = async () => {
    const say = patch => setTalk(current => current && { ...current, ...patch })
    say({ measuring: 'Opening the slides…', measured: null, failed: null })
    try {
      const { shownProblems } = await import('./share.js')
      say({ measured: await shownProblems(), measuring: null })
    } catch (error) { console.warn(error); say({ measuring: null, failed: error.message }) }
  }
  commands.current.talk = load
  const dialog = useDialog(() => setTalk(null), !!talk)
  return <>
    {talk && <div class="modal-scrim">
      <div ref={dialog} class="modal talk-form" role="dialog" aria-modal="true" aria-label="Check the talk">
        {talk.loading ? <p class="hint-text">Checking…</p> : <>
          <h2>Check the talk</h2>
          {talk.problems.length ? <Diagnostics items={shownItems(talk.problems)} /> : <p class="hint-text talk-ok">No mistakes found.</p>}
          <div class="polls-actions"><button class="btn is-small" onClick={measure} disabled={!!talk.measuring} title="Shows every slide, out of sight, and looks for content that does not fit, is cut off or hard to read">Look at every slide</button><span class="hint-text" role="status">{talk.measuring}{talk.measured?.length === 0 && 'Everything fits and can be read.'}</span></div>
          {talk.failed && <p class="online-error" role="alert">{talk.failed}</p>}
          {talk.measured?.length > 0 && <Diagnostics items={shownItems(talk.measured)} />}
        </>}
        <div class="polls-actions"><button class="btn is-small" onClick={() => setTalk(null)}>Close</button></div>
      </div>
    </div>}
  </>
}
