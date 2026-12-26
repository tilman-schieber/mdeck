// Shows the talk over the editor, full screen where the browser allows it,
// and comes back to the editor afterwards.
export function presentHere(slideId) {
  const layer = document.createElement('div')
  layer.className = 'present-layer'
  layer.style.cssText = 'position:fixed;inset:0;z-index:1000;background:#000'
  const frame = document.createElement('iframe')
  frame.title = 'Talk'
  // By this name the talk knows that its controls can end it.
  frame.name = 'mdeck-present'
  frame.allow = 'fullscreen; autoplay'
  frame.src = `./?view=deck${slideId ? `#${encodeURIComponent(slideId)}` : ''}`
  frame.style.cssText = 'width:100%;height:100%;border:0;display:block'
  // Without full screen, Escape does not end it by itself.
  const back = document.createElement('button')
  back.className = 'btn is-small'
  back.textContent = 'Back to the editor'
  back.style.cssText = 'position:absolute;top:12px;right:12px'
  layer.append(frame, back)

  const changed = () => { back.style.display = document.fullscreenElement === layer ? 'none' : ''; if (!document.fullscreenElement) close() }
  const asked = event => { if (event.source === frame.contentWindow && event.data?.presentEnd) close() }
  function close() {
    window.removeEventListener('message', asked)
    document.removeEventListener('fullscreenchange', changed)
    if (document.fullscreenElement) document.exitFullscreen()
    layer.remove()
  }
  back.addEventListener('click', close)
  frame.addEventListener('load', () => frame.contentWindow.focus())
  window.addEventListener('message', asked)
  document.body.append(layer)
  document.addEventListener('fullscreenchange', changed)
  layer.requestFullscreen?.().catch(() => {})
}
