import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { hl } from '../../components/highlight.js'
import '../../components/code-block.css'
import { TextArea } from './Field.jsx'

const same = (a, b) => a.trim() === b.trim()

// A field for code in its colors: they lie behind a textarea whose own letters
// cannot be seen. Lines are not broken, so both keep the same places.
export function CodeField({ value, language, onInput, ...rest }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => { if (!same(value, draft)) setDraft(value) }, [value])
  const colors = useRef(null)
  const follow = event => { colors.current.scrollTop = event.currentTarget.scrollTop; colors.current.scrollLeft = event.currentTarget.scrollLeft }
  const put = (event, text) => { event.preventDefault(); document.execCommand('insertText', false, text) }
  const keys = event => {
    if (event.key === 'Tab' && !event.shiftKey) return put(event, '  ')
    if (event.key !== 'Enter' || event.isComposing || event.metaKey || event.ctrlKey) return
    // The next line starts below this one, a step further after a colon or a bracket.
    const { value: text, selectionStart } = event.currentTarget
    const line = text.slice(0, selectionStart).split('\n').at(-1)
    put(event, `\n${/^[ \t]*/.exec(line)[0]}${/[:{[(]\s*$/.test(line) ? (language === 'python' ? '    ' : '  ') : ''}`)
  }
  return <div class="code-field">
    <pre ref={colors} aria-hidden="true"><code dangerouslySetInnerHTML={{ __html: `${hl(draft, language)}\n` }} /></pre>
    <TextArea {...rest} value={value} wrap="off" onInput={text => { setDraft(text); onInput(text) }} onScroll={follow} onKeyDown={keys} />
  </div>
}
