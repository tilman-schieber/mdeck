import { h } from 'preact'
import { useState } from 'preact/hooks'

/** Removes something for good; asks first, in its own place. */
export function Drop({ label, onClick }) {
  const [asking, setAsking] = useState(false)
  return asking
    ? <span class="drop" role="group" aria-label={label}><button type="button" class="btn is-small" onClick={() => { setAsking(false); onClick() }}>Yes, for good</button> <button type="button" class="btn is-small" onClick={() => setAsking(false)}>Keep</button></span>
    : <button type="button" class="btn is-small" onClick={() => setAsking(true)}>{label}</button>
}
