// The folder on this computer that the open talk is kept in: chosen and left
// here, and what is the matter with it said above the slides.
import { useEffect, useState } from 'preact/hooks'
import { store } from './deck.js'
import { allowFolder, canUseFolders, chooseFolder, decide, findFolder, folderState, isWaiting, keepInFolder, leaveFolder, onFolderState, startFolder, writeAgain } from './folderSync.js'
import { useDialog } from '../src/editor/useDialog.js'

const useFolder = () => {
  const [state, setState] = useState(folderState)
  useEffect(() => { setState(folderState()); return onFolderState(setState) }, [])
  return state
}

/** The line in the menu at the top left; null where a page cannot write into folders. */
export function folderItem(run) {
  const { disk } = store.read()
  if (disk) return { icon: 'link', label: `Folder “${disk}”…`, hint: 'every change is saved there', run }
  return canUseFolders() ? { icon: 'link', label: 'Keep in a folder…', hint: 'every change is saved there, ready for Git', run } : null
}

const listed = paths => paths.length > 3 ? `${paths.slice(0, 3).join(', ')} and ${paths.length - 3} more files` : paths.join(' and ')

/** `saved`: whether the last edit has reached this browser's own copy. */
export function FolderNotice({ saved }) {
  const state = useFolder()
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(startFolder, [])
  useEffect(() => setError(null), [state])
  // The browser asks before the page closes with a change on its way.
  useEffect(() => {
    const leaving = event => { if (store.read().disk && !['off', 'ask', 'gone', 'missing', 'lost', 'error'].includes(state.name) && (!saved || isWaiting())) event.preventDefault() }
    window.addEventListener('beforeunload', leaving)
    return () => window.removeEventListener('beforeunload', leaving)
  }, [saved, state])
  const button = (label, work, primary = false) => <button key={label} type="button" disabled={busy} class={`btn is-small${primary ? ' is-primary' : ''}`} onClick={async () => {
    setBusy(true)
    try { await work() } catch (failed) { console.warn(failed); setError(failed.message) } finally { setBusy(false) }
  }}>{label}</button>
  const find = async () => { const chosen = await chooseFolder(); if (chosen) await findFolder(chosen) }
  const { file } = store.read(), folder = `the folder “${state.folder}”`
  const said = {
    ask: () => [`Your browser asks again before mdeck may save into ${folder}. Until then your changes are kept in this browser.`, button('Allow saving', allowFolder, true)],
    gone: () => [`${folder[0].toUpperCase()}${folder.slice(1)} is not there. It may have been moved, or its disk is not connected. Your changes are kept in this browser until it is back.`, button('Choose it again…', find)],
    lost: () => [`This browser no longer knows where ${folder} is. Your changes are kept in this browser.`, button('Choose it again…', find, true)],
    missing: () => [`${file} is no longer in ${folder}, perhaps because of a change in Git. Your talk is kept in this browser.`, button('Save it there again', writeAgain)],
    conflict: () => {
      const paths = state.conflicts.map(({ path }) => path)
      return [`${listed(paths)} ${paths.length === 1 ? 'was' : 'were'} changed in ${folder} and here. Which version should stay?${paths.includes(file) ? '' : ' The other one is lost.'}`, button('Use the one in the folder', () => decide('folder')), button('Keep mine', () => decide('mine'), true)]
    },
    error: () => [`Not saved into ${folder}: ${state.message} Your changes are kept in this browser.`, canUseFolders() && button('Try again', allowFolder)],
  }[state.name]
  if (!said) return null
  const [text, ...buttons] = said()
  return <div class="banner folder-notice" role="alert"><span>{text}{error && ` ${error}`}</span><span class="spacer" />{buttons}</div>
}

export function FolderDialog({ flush, commands }) {
  const [view, setView] = useState(null)
  const state = useFolder()
  commands.current.folder = async () => { await flush(); setView({}) }
  const guarded = work => async () => {
    setView({ busy: true })
    try { setView(await work()) } catch (error) { console.warn(error); setView({ error: error.message }) }
  }
  const keep = guarded(async () => {
    const chosen = await chooseFolder()
    return chosen ? { place: await keepInFolder(chosen) } : {}
  })
  const part = guarded(async () => { await leaveFolder(); return null })
  const dialog = useDialog(view?.busy ? null : () => setView(null), !!view)
  if (!view) return null
  const { disk, file } = store.read()
  return <div class="modal-scrim">
    <div ref={dialog} class="modal folder-form" role="dialog" aria-modal="true" aria-label="Folder of the talk">
      <h2>{disk ? `Folder “${disk}”` : 'Keep the talk in a folder'}</h2>
      {view.error && <p class="online-error" role="alert">{view.error}</p>}
      {disk
        ? <>
          <p class="hint-text" role="status">{view.place && `The talk is in ${view.place} now. `}{state.name === 'ok' ? `Every change is saved in ${file} and the files beside it. What Git or another program changes there shows here.` : 'What keeps your changes from being saved there is said above the slides.'}</p>
          <p class="hint-text">Your browser may ask for its permission again when you come back. A copy of the talk is also kept in this browser.</p>
        </>
        : <p class="hint-text">Choose a folder on this computer. The slides and all their files are saved there, and so is every change from then on. You can keep that folder in Git, back it up and open it in other programs. If there are files in it already, the talk gets a folder of its own inside.</p>}
      <div class="polls-actions">
        {!disk && <button type="button" class="btn is-primary" disabled={view.busy} onClick={keep}>{view.busy ? 'Saving…' : 'Choose a folder…'}</button>}
        {disk && <button type="button" class="btn is-small" disabled={view.busy} title="The files stay in the folder, the talk in this browser" onClick={part}>Stop saving there</button>}
        <button type="button" class="btn is-small" disabled={view.busy} onClick={() => setView(null)}>{disk ? 'Close' : 'Cancel'}</button>
      </div>
    </div>
  </div>
}
