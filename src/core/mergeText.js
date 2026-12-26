// Two changes made to the same text at the same time: one on the slide, one in
// a form beside it.

// What was changed, as one piece: `text` in place of [start, end) of `base`.
function changeOf(base, next) {
  const most = Math.min(base.length, next.length)
  let start = 0, tail = 0
  while (start < most && base[start] === next[start]) start++
  while (tail < most - start && base[base.length - 1 - tail] === next[next.length - 1 - tail]) tail++
  return { start, end: base.length - tail, text: next.slice(start, next.length - tail) }
}

/**
 * `base` with both changes, or null when they are at the same place, or when
 * `other` has so little left of `base` that it is rather another text.
 */
export function mergeText(base, one, other) {
  if (one === base || one === other) return other
  if (other === base) return one
  const now = changeOf(base, other)
  if (now.end - now.start > base.length / 2) return null
  const [first, second] = [changeOf(base, one), now].sort((a, b) => a.start - b.start || a.end - b.end)
  if (first.end > second.start || (first.start === second.start && first.end === second.end)) return null
  return base.slice(0, first.start) + first.text + base.slice(first.end, second.start) + second.text + base.slice(second.end)
}
