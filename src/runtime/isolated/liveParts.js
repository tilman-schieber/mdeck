// `mdeck/live` inside an isolated frame, which cannot reach a room server:
// the page around it holds the connection (LiveBridge in IsolatedPart.jsx)
// and hands on what it says.
import { useCallback, useEffect, useState } from 'preact/hooks'
export { default as QrCode } from '../../components/QrCode.jsx'
export { latestByDevice } from '../../live/messages.js'

let send = null, calls = 0
const states = new Map(), listeners = new Map(), waiting = new Map()
export function connect(sender) { send = sender }
export function receive({ key, state, answer }) {
  if (answer) { const { done, fail } = waiting.get(answer.id) ?? {}; waiting.delete(answer.id); if (answer.error) fail?.(new Error(answer.error)); else done?.() }
  if (key) { states.set(key, state); for (const listener of listeners.get(key) ?? []) listener(state) }
}
function useLive(hook, room = null) {
  const key = JSON.stringify([hook, room])
  const [state, setState] = useState(() => states.get(key))
  useEffect(() => {
    if (!listeners.has(key)) { listeners.set(key, new Set()); send?.({ watch: { key, hook, room } }) }
    listeners.get(key).add(setState)
    setState(states.get(key))
    return () => listeners.get(key).delete(setState)
  }, [key])
  return state
}
const call = (key, method, value) => new Promise((done, fail) => { const id = ++calls; waiting.set(id, { done, fail }); send?.({ call: { id, key, method, value } }) })

const NOTHING = { joinUrl: null, localJoinUrl: '', code: '', known: false, offline: false }
export function useRoom(room) {
  const key = JSON.stringify(['useRoom', room])
  const state = useLive('useRoom', room)
  const reset = useCallback(() => call(key, 'reset'), [key])
  const setState = useCallback(next => call(key, 'setState', next), [key])
  return { messages: [], state: null, present: null, resets: 0, connected: false, canReset: false, ...NOTHING, ...state, reset, setState }
}
export const useJoinLink = () => useLive('useJoinLink') ?? NOTHING
export const useFollowLink = () => useLive('useFollowLink') ?? NOTHING
export const listenToReactions = () => () => {}
export const liveServer = () => null
export const liveCode = () => ''
