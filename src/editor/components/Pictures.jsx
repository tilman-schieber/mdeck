import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { dataFilesIn } from '../dataImport.js'
import { codeFilesIn } from '../codeFile.js'

// The pictures in a drop or a paste.
export const pictureFiles = transfer => [...(transfer?.files ?? [])].filter(file => file.type.startsWith('image/'))

const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,image/avif,image/svg+xml'

// Asks for files, once something presses it.
export const ChooseFiles = ({ onFiles, multiple = false, accept = ACCEPT, inputRef }) => <input ref={inputRef} type="file" accept={accept} multiple={multiple} hidden
  onChange={event => { const files = [...event.currentTarget.files]; event.currentTarget.value = ''; if (files.length) onFiles(files) }} />

// A button that asks for picture files.
export function PictureButton({ onFiles, multiple, accept, class: className = '', title, children }) {
  const input = useRef(null)
  return <>
    <button type="button" class={`btn ${className}`} title={title} onClick={() => input.current.click()}>{children}</button>
    <ChooseFiles inputRef={input} accept={accept} multiple={multiple} onFiles={onFiles} />
  </>
}

// A place in a form that takes the files dropped on it, of those `filesIn` a drop finds.
export function DropPlace({ filesIn, onFiles, class: className = 'drop-place', children }) {
  return <div class={className} onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }}
    onDrop={event => { const files = filesIn(event.dataTransfer); if (files.length) { event.preventDefault(); onFiles(files) } }}>{children}</div>
}

// While files are dragged over the window, covers the preview, whose frame
// would otherwise open the file itself. A file dropped beside every target is
// ignored rather than opened in place of the editor.
export function PictureDrop({ onFiles, onData, onCode }) {
  const [dragging, setDragging] = useState(false)
  const done = useRef(null)
  useEffect(() => {
    const over = event => {
      if (!event.dataTransfer?.types.includes('Files')) return
      if (!event.defaultPrevented) { event.preventDefault(); event.dataTransfer.dropEffect = event.target.closest?.('.picture-drop') ? 'copy' : 'none' }
      setDragging(true)
      // The browser repeats dragover while the drag lasts, and does not say when it ends outside.
      clearTimeout(done.current)
      done.current = setTimeout(() => setDragging(false), 400)
    }
    const drop = event => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); setDragging(false) }
    window.addEventListener('dragenter', over)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => { clearTimeout(done.current); window.removeEventListener('dragenter', over); window.removeEventListener('dragover', over); window.removeEventListener('drop', drop) }
  }, [])
  if (!dragging) return null
  return <div class="picture-drop" onDrop={event => { event.preventDefault(); const files = pictureFiles(event.dataTransfer), data = dataFilesIn(event.dataTransfer), code = codeFilesIn(event.dataTransfer); if (files.length) onFiles(files); else if (data.length) onData(data[0]); else if (code.length) onCode(code[0]) }}>Drop a picture, a file of code, or a CSV or Excel file for a chart</div>
}
