import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import CloudLayout from 'd3-cloud'
import { useRoom, latestByDevice } from '../live/client.js'
import { JoinCode, ActivityFooter, ActivityQuestion, ActivityControls, useControls, wantsQr } from './activity.jsx'
import { phoneQuestion } from './inlineText.js'
import { t } from '../core/labels.js'
import './poll.css'

// <wordcloud room="mood" question="One word for today?" />
// Each phone sends a word or two; a new one replaces its earlier word. The
// slide packs the answers into a cloud around its middle: the more often it was sent, the
// larger; some stand upright. Answers that differ only in case or spacing
// count together. `height` is the cloud's height in slide pixels (520),
// `limit` the most words shown (60).

// The same answers always give the same cloud, and a new word moves the
// others as little as the layout allows.
function seeded(seed) {
  let state = seed >>> 0 || 1
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32 }
}
const hash = text => [...text].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 7)

function countWords(messages) {
  const counts = new Map()
  for (const message of messages) {
    const text = String(message.data?.value ?? '').trim().replace(/\s+/g, ' ')
    if (!text) continue
    const key = text.toLocaleLowerCase()
    const entry = counts.get(key) ?? { text, n: 0 }
    entry.n++
    counts.set(key, entry)
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.text.localeCompare(b.text))
}

// Places the words (d3-cloud: an Archimedean spiral from the middle, tested
// against the letters' real shapes). When not every word fits, it tries again
// smaller, so no answer is left out.
function layout(words, { width, height, font }) {
  if (!words.length || width < 50) return []
  const most = words[0].n
  const largest = Math.min(150, height * 0.3)
  let placed = []
  for (let scale = 1; scale > 0.3; scale *= 0.82) {
    const top = largest * scale, bottom = Math.max(18, 26 * scale)
    const cloud = new CloudLayout().size([width, height]).overflow(false).strategy('archimedean')
      .random(seeded(words.length * 7919 + hash(words[0].text)))
    placed = []
    for (const [i, word] of words.entries()) {
      const sprite = cloud.getSprite(word.text, {
        datum: word, font, weight: '700',
        size: Math.trunc(bottom + (top - bottom) * Math.sqrt(word.n / most)),
        rotate: i > 0 && hash(word.text) % 5 === 0 ? -90 : 0,
        padding: Math.max(2, 6 * scale),
      })
      const result = sprite && cloud.place(sprite)
      if (result) placed.push(result)
    }
    if (placed.length === words.length) break
  }
  return placed
}

export default function WordCloud({ room = 'words', question = '', limit = '60', height = '520', qr }) {
  const live = useRoom(room)
  const controls = useControls(room, live)
  const all = countWords(latestByDevice(controls.counted(live.messages)))
  const words = all.slice(0, Math.max(1, Number(limit) || 60))
  const total = all.reduce((sum, word) => sum + word.n, 0)
  const cloudHeight = Math.max(200, Number(height) || 520)
  const ref = useRef(null)
  // Slide pixels: the stage scales the whole slide, offsetWidth is unscaled.
  const [measure, setMeasure] = useState({ width: 0, font: 'sans-serif', fontsReady: 0 })
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const read = () => setMeasure(current => ({ ...current, width: element.offsetWidth, font: getComputedStyle(element).fontFamily || 'sans-serif' }))
    read()
    // The theme's font must be there before letters are measured.
    document.fonts?.ready.then(() => setMeasure(current => ({ ...current, fontsReady: current.fontsReady + 1 })))
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null
    observer?.observe(element)
    return () => observer?.disconnect()
  }, [])
  const key = words.map(word => `${word.text}:${word.n}`).join('|')
  const [placed, setPlaced] = useState([])
  const layoutTimer = useRef(null)
  const lastLayout = useRef(0)
  useEffect(() => {
    clearTimeout(layoutTimer.current)
    const run = () => {
      lastLayout.current = Date.now()
      setPlaced(layout(words, { width: measure.width, height: cloudHeight, font: measure.font }))
    }
    // Print/static views and the first cloud lay out at once; rapid live
    // answers are throttled so d3-cloud does not stall the main thread.
    const wait = !words.length || !lastLayout.current || ref.current?.closest('[data-deck-static]') ? 0 : Math.max(0, 250 - (Date.now() - lastLayout.current))
    if (wait === 0) run()
    else layoutTimer.current = setTimeout(run, wait)
    return () => clearTimeout(layoutTimer.current)
  }, [key, measure.width, measure.font, measure.fontsReady, cloudHeight])
  const code = wantsQr(qr)
  return <div class={`poll poll--cloud${controls.closed ? ' is-closed' : ''}`} ref={controls.ref}>
    <div class="poll-main">
      <ActivityQuestion text={question} />
      {/* Without a server and words there is nothing to place: no empty box. */}
      <div class="word-cloud" ref={ref} style={{ height: live.offline && !words.length ? 0 : `${cloudHeight}px` }}>
        {words.length
          ? <svg viewBox={`${-measure.width / 2} ${-cloudHeight / 2} ${measure.width || 1} ${cloudHeight}`} width="100%" height="100%" role="img" aria-label={words.map(word => word.text).join(', ')}>
            {placed.map(word => <text key={word.text} class={`word word--${word.text === words[0].text ? 0 : hash(word.text) % 6}`} text-anchor="middle"
              style={{ fontSize: `${word.size}px`, fontFamily: measure.font, transform: `translate(${word.x}px, ${word.y}px) rotate(${word.rotate}deg)` }}>{word.text}</text>)}
          </svg>
          : !live.offline && <p class="question-empty">{t('question.empty')}</p>}
      </div>
      <ActivityFooter count={total} {...live} perPhone reset={controls.reset} closed={controls.closed}>
        <ActivityControls controls={controls} messages={live.messages} offline={live.offline} />
      </ActivityFooter>
    </div>
    <JoinCode room={room} {...live} qr={code} size={240} />
  </div>
}

// `once`: the phone's latest word counts (a server before 3.12 ignores it and lets phones send more).
WordCloud.phone = ({ question, placeholder }, { slideTitle = '' } = {}) => ({ type: 'text', ...phoneQuestion(question, slideTitle), placeholder: placeholder ?? '', maxLength: 40, once: true })
