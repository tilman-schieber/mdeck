// Writing text that comes from elsewhere (an outline, a PowerPoint file) as a
// slide's Markdown, and reading a line of Markdown as plain words.
import { SLIDE_KEYS, looksLikeMeta } from './parseSlides.js'

// A heading that ends in " #", such as "Learning C #": without the backslash
// Markdown takes the mark for the heading's end.
export const headingText = text => text.replace(/(^|\s)(#+)$/, '$1\\$2')

// A slide whose first words read like settings ("time: 9 to 10") keeps them as
// text: a backslash before the colon, which is not shown.
export function slideText(markdown) {
  if (/^:::meta\b/.test(markdown) || !looksLikeMeta(markdown, SLIDE_KEYS)) return markdown
  // looksLikeMeta skips blank lines and those that begin with #.
  return markdown.replace(/^(?!\s*(?:#|$))([\w-]+):/m, '$1\\:')
}

// The words of a heading for lists of slides, without Markdown's marks.
export const plainText = text => text.replace(/\\([!-/:-@[-`{-~])|[*_`]/g, '$1').replace(/&lt;/g, '<').replace(/&amp;/g, '&')
