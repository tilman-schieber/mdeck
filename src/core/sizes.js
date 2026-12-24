// `![…](picture.png){width=60%}`: a picture's width in percent of the room for
// the text, as Pandoc and Quarto write it. Without it a picture has its own size.
import { marked } from 'marked'

const SIZED = /^(!\[(?:\\.|[^\]\\])*\]\((?:<[^>\n]*>|[^)\s]*)(?:\s+(?:"[^"]*"|'[^']*'))?\))\{\s*width\s*=\s*"?(\d{1,3})%"?\s*\}/

/** For `marked.use(...)`: an ordinary image token, with its `width`. */
export const pictureSizes = {
  extensions: [{
    name: 'sizedPicture',
    level: 'inline',
    start: src => src.match(/!\[/)?.index,
    tokenizer(src) {
      const [raw, picture, width] = SIZED.exec(src) ?? []
      if (!raw || !Number(width)) return
      const token = marked.Lexer.lexInline(picture)[0]
      if (token?.type === 'image') return { ...token, raw, width: Math.min(100, Number(width)) }
    },
  }],
}

/** Two shares of 100 in small numbers where there are any: 25 is [1, 3], 33 is [1, 2]. */
export function sharesOf(percent) {
  if (percent === 33) return [1, 2]
  if (percent === 67) return [2, 1]
  const by = [50, 25, 20, 10, 5].find(step => percent % step === 0) ?? 1
  return [percent / by, (100 - percent) / by]
}
