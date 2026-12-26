// The settings on the right of the editor: open or not, how wide, and what
// they are about: 'slide' (or what is selected on it), another one of the
// panels in Rail.jsx, 'markdown' or 'find'. In a narrow window they lie over the slide, and start closed.
import { useEffect, useRef, useState } from 'preact/hooks'

const KEY = 'mdeck-editor-panel'
const NARROW = '(max-width: 1060px)'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} } }

export function usePanel() {
  const [kept, setKept] = useState(() => { const { open = true, width = 288 } = read(); return { open, width: Math.max(260, Number(width) || 288) } })
  const keep = change => setKept(now => { const next = { ...now, ...change }; try { localStorage.setItem(KEY, JSON.stringify(next)) } catch {} return next })
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches)
  const [over, setOver] = useState(false)
  const [view, setView] = useState('slide')
  useEffect(() => {
    const query = matchMedia(NARROW), changed = () => { setNarrow(query.matches); setOver(false) }
    query.addEventListener('change', changed)
    // The window may have changed its size since the first drawing.
    setNarrow(query.matches)
    return () => query.removeEventListener('change', changed)
  }, [])
  const open = narrow ? over : kept.open
  const setOpen = next => { if (narrow) setOver(next); else keep({ open: next }) }
  // Something was just put on the slide: once it is selected, its settings show.
  const expected = useRef(0)
  // The newest one, for whoever kept an earlier `panel`.
  const now = useRef(null)
  now.current = { open, view, setOpen, expected }
  // Whether the panel turned by itself to what was pressed on the slide.
  const followed = useRef(false)
  const show = next => { followed.current = false; setView(next); now.current.setOpen(true) }
  return {
    open, narrow, view, width: kept.width, show,
    close: () => { setView('slide'); now.current.setOpen(false) },
    // A press on the button of the panel that shows closes it.
    press: next => { if (now.current.open && now.current.view === next) { setView('slide'); now.current.setOpen(false) } else show(next) },
    toggle: next => now.current.open && now.current.view === next ? setView('slide') : show(next),
    // Something on the slide has its settings in another view, until one goes on.
    about: next => { if (now.current.view !== 'slide') return; followed.current = true; setView(next) },
    leave: () => { if (followed.current) setView('slide'); followed.current = false },
    expect: () => { expected.current = Date.now() },
    picked: () => {
      const added = Date.now() - expected.current < 3000
      if (['markdown', 'find'].includes(now.current.view) || (now.current.view === 'ai' && !added)) return
      setView('slide')
      if (added) now.current.setOpen(true)
      expected.current = 0
    },
    resize: width => keep({ width: Math.round(width) }),
  }
}
