import { h } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../../components/Icon.jsx'

// A list of things to do, at a place in the window ({ left, top }, or
// { right, top }). `items`: { label, run | href, icon?, hint?, keys?,
// disabled? }, a heading ({ title }), '-' for a line, or null. In `columns`,
// each heading starts a group and the groups stand side by side; as `tiles`,
// each thing is a drawing (its `picture`) with its name below.
export function Menu({ items, at, label, columns = false, tiles = false, onClose }) {
  const list = useRef(null)
  const close = useRef(onClose)
  close.current = onClose
  const before = useRef(document.activeElement)
  // Not `visibility: hidden`, which would keep the focus out.
  const [place, setPlace] = useState({ left: 0, top: 0, opacity: 0 })
  useLayoutEffect(() => {
    const { width, height } = list.current.getBoundingClientRect()
    const left = at.right != null ? at.right - width : at.left
    setPlace({ left: Math.max(6, Math.min(left, innerWidth - width - 6)), top: Math.max(6, Math.min(at.top, innerHeight - height - 6)) })
  }, [])
  const choices = () => [...list.current.querySelectorAll('[role=menuitem]:not(:disabled)')]
  useEffect(() => {
    choices()[0]?.focus()
    const away = event => { if (!list.current?.contains(event.target)) close.current() }
    // A press on the slide goes to its own page, and only takes the focus.
    const left = () => { if (document.activeElement?.tagName === 'IFRAME') close.current() }
    document.addEventListener('pointerdown', away, true)
    window.addEventListener('blur', left)
    return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('blur', left) }
  }, [])
  const done = action => { onClose(); before.current?.focus?.(); action?.() }
  const keys = event => {
    const all = choices(), now = all.indexOf(document.activeElement)
    // Among tiles, up and down go to the nearest one of another row.
    const rows = by => {
      const here = all[now].getBoundingClientRect(), away = tile => { const box = tile.getBoundingClientRect(); return [by * (box.top - here.top), Math.abs(box.left - here.left)] }
      const others = all.map((tile, i) => [i, ...away(tile)]).filter(([, down]) => down > 4).sort((a, b) => a[1] - b[1] || a[2] - b[2])
      return others[0]?.[0] ?? now
    }
    const go = { ArrowDown: tiles && now >= 0 ? rows(1) : now + 1, ArrowRight: now + 1, ArrowUp: tiles && now >= 0 ? rows(-1) : now - 1, ArrowLeft: now - 1, Home: 0, End: all.length - 1 }[event.key]
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); done() }
    else if (go != null) { event.preventDefault(); all.at(go % all.length)?.focus() }
    event.stopPropagation()
  }
  const row = (item, i) => {
    if (item === '-') return <hr key={i} />
    const inside = tiles && item.picture ? <>{item.picture}<span class="menu-label">{item.label}</span></> : <><Icon name={item.icon ?? 'blank'} size={15} style={item.icon ? undefined : { visibility: 'hidden' }} /><span class="menu-label">{item.label}{item.hint && <small>{item.hint}</small>}</span>{item.keys && <kbd>{item.keys}</kbd>}</>
    return item.href
      ? <a key={i} role="menuitem" href={item.href} target={item.target ?? '_blank'} rel="noopener" download={item.download} onClick={() => setTimeout(onClose)}>{inside}</a>
      : <button key={i} type="button" role="menuitem" class={tiles && item.picture ? 'is-tile' : undefined} title={tiles ? item.hint : undefined} disabled={item.disabled} onClick={() => done(item.run)}>{inside}</button>
  }
  const groups = [{ items: [] }]
  // A line only between two things.
  const given = items.filter(Boolean).filter((item, i, all) => item !== '-' || (i > 0 && i < all.length - 1 && all[i - 1] !== '-'))
  for (const item of given) { if (item.title) groups.push({ title: item.title, items: [] }); else groups.at(-1).items.push(item) }
  return <div class={`menu${columns ? ' is-columns' : ''}${tiles ? ' is-tiles' : ''}`} role="menu" aria-label={label} ref={list} style={place} onKeyDown={keys} onContextMenu={event => event.preventDefault()}>
    {groups.filter(group => group.items.length).map((group, g) => <div role="group" aria-label={group.title} key={g}>{group.title && <p>{group.title}</p>}{tiles ? <div class="menu-tiles">{group.items.map(row)}</div> : group.items.map(row)}</div>)}
  </div>
}

/** A button with a menu below it; `items` may be a function, asked as the menu opens, which `onOpen` hears of. */
export function MenuButton({ items, onOpen, label, columns, tiles, right = false, class: className = 'btn is-quiet', children, ...rest }) {
  const button = useRef(null)
  const [open, setOpen] = useState(null)
  const show = () => {
    if (open) return setOpen(null)
    onOpen?.()
    const box = button.current.getBoundingClientRect()
    setOpen({ top: box.bottom + 5, ...(right ? { right: box.right } : { left: box.left }) })
  }
  // The press that closes the menu must not open it again.
  return <>
    <button type="button" ref={button} class={className} aria-haspopup="menu" aria-expanded={!!open} aria-label={label} onPointerDown={event => { if (open) { event.stopPropagation() } }} onClick={show} {...rest}>{children}</button>
    {open && <Menu items={typeof items === 'function' ? items() : items} at={open} label={label ?? rest.title} columns={columns} tiles={tiles} onClose={() => setOpen(null)} />}
  </>
}
