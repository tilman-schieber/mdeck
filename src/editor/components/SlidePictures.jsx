import { h } from 'preact'
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { createSlideCopies } from '../slideCopies.js'

/**
 * Pictures of the slides that `page` (a document of the deck runtime, or
 * null) has drawn, over the `.slide-spot`s beside it: in their order, or each
 * the slide that its `data-place` says. It fills the nearest positioned element
 * around it. `drawn` changes with each drawing.
 */
export function SlidePictures({ page, drawn }) {
  const frame = useRef(null), copies = useRef(null)
  const arrange = () => {
    const box = frame.current?.getBoundingClientRect()
    if (!box?.width || !copies.current) return
    const boxes = []
    frame.current.parentElement.querySelectorAll('.slide-spot').forEach((spot, i) => {
      const { left, top, width, height } = spot.getBoundingClientRect()
      boxes[spot.dataset.place ?? i] = { left: left - box.left, top: top - box.top, width, height }
    })
    copies.current.arrange(boxes)
  }
  const now = useRef(page)
  now.current = page
  // Firefox puts a new empty page into a frame once it has loaded; others say
  // that it has loaded before it can be found here.
  const start = () => {
    if (!frame.current) return
    copies.current?.stop()
    copies.current = createSlideCopies(frame.current.contentDocument)
    copies.current.follow(now.current)
    arrange()
  }
  useEffect(() => {
    if (!copies.current) start()
    const sizes = new ResizeObserver(arrange)
    sizes.observe(frame.current.parentElement)
    return () => { sizes.disconnect(); copies.current?.stop(); copies.current = null }
  }, [])
  useEffect(() => copies.current?.follow(page), [page, drawn])
  useLayoutEffect(arrange)
  // A page of its own, not the empty one a frame starts with: only that gets styles and pictures
  // from the service worker of the browser-only editor.
  return <iframe class="slide-pictures" ref={frame} srcdoc="<!DOCTYPE html>" title="" tabIndex={-1} aria-hidden="true" scrolling="no" onLoad={start} />
}
