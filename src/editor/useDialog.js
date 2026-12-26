// What a dialog owes the keyboard: the focus starts inside it and goes back
// to where it was, and Escape closes it.
import { useEffect, useRef } from 'preact/hooks'

/** Goes on the dialog's element as `ref`; `onClose` null while it must stay. */
export function useDialog(onClose, open = true) {
  const dialog = useRef(null), close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const before = document.activeElement
    const box = dialog.current
    if (box && !box.contains(before)) (box.querySelector('[autofocus]') ?? Object.assign(box, { tabIndex: -1 })).focus()
    const key = event => { if (event.key === 'Escape' && close.current) { event.stopPropagation(); close.current() } }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); if (before?.isConnected && document.activeElement === document.body) before.focus?.() }
  }, [open])
  return dialog
}
