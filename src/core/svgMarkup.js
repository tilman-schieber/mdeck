// A drawing's <svg> element, without the lines in front of it in its file.
export const svgMarkup = text => text.replace(/^\s*<\?xml[^>]*>\s*/, '').replace(/<!DOCTYPE[^>]*>\s*/i, '')
