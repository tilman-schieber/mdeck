// Files of code from someone's computer: their text goes onto the slide.
import { textOf } from './dataImport.js'

const LANGUAGES = {
  py: 'python', js: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'typescript', jsx: 'jsx', tsx: 'jsx', sh: 'bash', bash: 'bash', zsh: 'bash',
  html: 'html', htm: 'html', xml: 'html', css: 'css', json: 'json', yaml: 'yaml', yml: 'yaml', sql: 'sql', java: 'java', c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp',
  r: 'r', rs: 'rust', go: 'go', txt: 'text', kt: 'kotlin', swift: 'swift', rb: 'ruby', php: 'php', cs: 'csharp', jl: 'julia', m: 'matlab', tex: 'latex', toml: 'toml', lua: 'lua', hs: 'haskell', scala: 'scala',
}
const endingOf = name => /\.([^.]+)$/.exec(name)?.[1].toLowerCase() ?? ''
const MOST = 60_000

export const CODE_ACCEPT = `${Object.keys(LANGUAGES).map(ending => `.${ending}`).join(',')},text/*`
/** The files of code in a drop. */
export const codeFilesIn = transfer => [...(transfer?.files ?? [])].filter(({ name }) => Object.hasOwn(LANGUAGES, endingOf(name)))

/** What a file holds, for a block of code: { language, code }. */
export async function readCodeFile(file) {
  const ending = endingOf(file.name)
  if (ending === 'ipynb') throw new Error('This is a notebook. Save it as a Python file (.py) and choose that one.')
  if (file.size > MOST) throw new Error('This file is too long for a slide. Copy the lines you want to show and paste them into the field.')
  const text = textOf(new Uint8Array(await file.arrayBuffer()))
  if (text.includes('\0')) throw new Error('This is not a file of text.')
  return { language: LANGUAGES[ending] ?? 'text', code: text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+|\s+$/g, '') }
}
