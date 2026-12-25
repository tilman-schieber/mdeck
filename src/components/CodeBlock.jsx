import { h } from 'preact'
import { useState, useMemo, useRef, useEffect } from 'preact/hooks'
import Prism from 'prismjs'
import 'prismjs/components/prism-javascript'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-jsx'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-css'
import 'prismjs/components/prism-markup'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-yaml'
import 'prismjs/components/prism-sql'
import { Icon } from './Icon.jsx'
import { runCode } from './codeFrame.js'
import './code-block.css'

// ─── Syntax highlighting ───────────────────────────────────────────────────

export function hl(code, lang) {
  const g = Prism.languages[lang]
  if (!g) return code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return Prism.highlight(code, g, lang)
}

// ─── Component ─────────────────────────────────────────────────────────────

export default function CodeBlock({ lang = 'text', children = '', live, copy, editable }) {
  const isCopy     = copy     != null
  const isEditable = editable != null
  const isPython   = lang === 'python' || lang === 'py'
  // Only JavaScript and Python can be run; `live` on another fence shows no Run.
  const isLive     = live     != null && (isPython || lang === 'js' || lang === 'javascript')

  const source = String(children).trim()
  const [code, setCode]       = useState(source)
  const [output, setOutput]   = useState(null)
  const [isError, setIsError] = useState(false)
  const [running, setRunning] = useState(false)
  const [copied, setCopied]   = useState(false)

  useEffect(() => { setCode(source) }, [source])
  const safeLang = String(lang).replace(/[^a-zA-Z0-9_-]/g, '') || 'text'

  const highlighted = useMemo(() => hl(code, lang), [code, lang])
  const highlightRef = useRef(null)
  const wrapperRef = useRef(null)

  // Output takes room on the slide: the deck fits the slide again, so code
  // and output share its height (src/runtime/fit.js).
  useEffect(() => {
    wrapperRef.current?.dispatchEvent(new CustomEvent('mdeck:refit', { bubbles: true }))
  }, [output])

  function syncScroll(e) {
    if (highlightRef.current) {
      highlightRef.current.scrollTop  = e.currentTarget.scrollTop
      highlightRef.current.scrollLeft = e.currentTarget.scrollLeft
    }
  }

  async function handleRun() {
    setRunning(true)
    setOutput(null)
    setIsError(false)
    const result = await runCode(isPython ? 'python' : 'javascript', code)
    setRunning(false)
    setIsError(!!result.error)
    setOutput(result.error ?? result.output ?? '')
  }

  async function handleCopy() {
    try { await navigator.clipboard.writeText(code) } catch {}
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div class="code-block-wrapper" ref={wrapperRef}>
      {isEditable ? (
        <div class="code-editable-container">
          <pre ref={highlightRef} class={`code-block code-editable-highlight language-${safeLang}`} aria-hidden="true">
            <code dangerouslySetInnerHTML={{ __html: highlighted }} />
          </pre>
          <textarea
            class="code-block code-editable-input"
            value={code}
            onInput={e => setCode(e.currentTarget.value)}
            onScroll={syncScroll}
            spellcheck={false}
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
          />
        </div>
      ) : (
        <pre class={`code-block language-${safeLang}`}>
          <code dangerouslySetInnerHTML={{ __html: highlighted }} />
        </pre>
      )}

      {(isCopy || isLive) && (
        <div class="code-block-actions">
          {isCopy && (
            <button class="code-btn" onClick={handleCopy} title={copied ? 'Copied!' : 'Copy'}>
              <Icon name={copied ? 'check' : 'copy'} size={18} />
            </button>
          )}
          {isLive && (
            <button class="code-btn code-btn--run" onClick={handleRun} disabled={running} title="Run">
              {running ? <Icon name="loading" size={18} class="icon code-btn-spin" /> : <Icon name="play" size={18} />}
            </button>
          )}
        </div>
      )}

      {output !== null && (
        <pre class={`code-output${isError ? ' code-output--error' : ''}`}>
          {output || '(no output)'}
        </pre>
      )}
    </div>
  )
}
